import { randomInt } from "node:crypto";
import {authenticateMarketplaceProject} from '@/lib/marketplace-project-session';
import {isStudioProject} from '@/lib/studio-project';
import { recordPublicationIssue } from '@/lib/publication-issues';
import {recordAccess, accessEntry, type AccessStage} from "@/lib/auth-access-report";
import { confirmedSourcingOwner } from "@/lib/sourcing-access";
import { recordPublicationVerification } from "@/lib/publication-verification-events";
import {CircuitSignupIntentSchema} from "@/lib/circuit-schema";
import {prepareCircuitBuyer, circuitBuyerCanSignIn} from "@/lib/circuit-store";
import { authReturnPath, publicationProjectFromReturn } from "@/lib/auth-return";
import { analyticsReferrer, analyticsPath } from "@/lib/analytics-privacy";
import { corsHeaders, preflight } from "@/lib/cors";
import { createMagicToken, getProject, getProjectsBulk, kvConfigured, kvGetJson, kvSetJson, kvRaw, listAllRfpIds, recordPendingRequest, isBuyerAllowedDomain, recordRejectedAttempt } from "@/lib/rfp-store";
import { sendMagicLink } from "@/lib/auth";
import { getBounce, recordResendSend } from "@/lib/email-bounces";
import {
  isBlockedDomainLive,
  isAcademicDomain,
  vendorForEmailDomainLive,
  isNetifyDomainLive,
  isAdminEmail,
  emailDomain,
} from "@/lib/access-control";
import { verifyAuthChallenge } from "@/lib/auth-challenge";
import { isMarketUnlocked } from "@/lib/market-unlock";
import { createHash } from "node:crypto";

export const runtime = "nodejs";
export async function OPTIONS(req: Request) { return preflight(req); }

/**
 * Request a magic sign-in link.
 * Policy: business email only, every role, no exceptions beyond the admin
 * allowlist (which keeps the console reachable) and the buyer-allowlist
 * academic route below. Free webmail and disposable domains are rejected
 * outright; the LinkedIn lane that used to rescue them was removed on
 * Robert's ruling of 29 Jul 2026. Supplier sign-in resolves a vendor by
 * domain; an unrecognised business domain is queued as a pending access
 * request for an admin to approve.
 */
export async function POST(req: Request) {
  const cors = corsHeaders(req);
  if (!kvConfigured()) return Response.json({ error: "Storage not configured." }, { status: 503, headers: cors });
  let body: { project_session_token?: string; circuit_intent?: unknown; email?: string; role?: string; return_to?: string; marketing_opt_in?: boolean; attribution?: { ref?: unknown; landing?: unknown } | null; bot_proof?: { challenge?: unknown; website?: unknown } | null };
  try { body = await req.json(); } catch { return Response.json({ error: "Invalid JSON." }, { status: 400, headers: cors }); }
  const email = (body.email ?? "").trim().toLowerCase();
  const role = body.role === "supplier" ? "supplier" : "buyer";
  const domain = emailDomain(email);
  if (!domain) return Response.json({ error: "Enter a valid email." }, { status: 422, headers: cors });

  // Where the sign-in was requested from, carried through the magic link so
  // the verify page can send the person straight back afterwards. Same-app
  // absolute paths only (basePath /sase), so the link can never point off-site.
  const rawReturn = typeof body.return_to === "string" ? body.return_to : "";
  const returnTo = authReturnPath(rawReturn);

  const admin = isAdminEmail(email);
  const accessRole = admin ? "admin" : isNetifyDomainLive(domain) ? "internal" : role;
  const entry = accessEntry(rawReturn);
  const record = (stage: AccessStage) => recordAccess(stage, accessRole, entry);
  await record("attempted");
  const circuitIntent = body.circuit_intent === undefined ? null : CircuitSignupIntentSchema.safeParse(body.circuit_intent);
  if (circuitIntent && (!circuitIntent.success || role !== "buyer")) return Response.json({error:"Complete your connection requirements and approve the pricing request before verifying your work email."},{status:422,headers:cors});

  // Invisible browser proof: a signed, short-lived challenge must have
  // spent at least a moment in the page, may be used once, and carries a
  // honeypot field legitimate users never see. This is deliberately not a
  // domain-age check: new legitimate companies remain welcome.
  let proofNonce: string | null = null;
  if (role === "buyer" && !admin) {
    const website = typeof body.bot_proof?.website === "string" ? body.bot_proof.website.trim() : "";
    const proof = verifyAuthChallenge(typeof body.bot_proof?.challenge === "string" ? body.bot_proof.challenge : "");
    if (website || !proof.ok) { await record("challenge_rejected"); return Response.json({ error: "We could not verify this sign-in request. Refresh the page and try again." }, { status: 403, headers: cors }); }
    proofNonce = proof.nonce;
  }

  // Global application-level throttles protect the mail sender even when a
  // caller bypasses the UI. Values are hashed so rate-limit keys contain no
  // email address or IP address. Limits are intentionally generous for a
  // human retrying delivery, but stop scripted mailbox farms.
  const digest = (value: string) => createHash("sha256").update(value).digest("hex").slice(0, 24);
  const ip = (req.headers.get("x-forwarded-for")?.split(",")[0] || req.headers.get("x-real-ip") || "").trim();
  async function withinLimit(key: string, maximum: number, seconds: number) {
    const count = Number(await kvRaw(["INCR", key]));
    if (count === 1) await kvRaw(["EXPIRE", key, seconds]);
    return count <= maximum;
  }
  const allowedByRate = await Promise.all([
    ip ? withinLimit(`auth:rate:ip:${digest(ip)}`, 10, 900) : Promise.resolve(true),
    withinLimit(`auth:rate:email:${digest(email)}`, 5, 3600),
    withinLimit(`auth:rate:domain:${digest(domain)}`, 12, 3600),
  ]).then((checks) => checks.every(Boolean)).catch(() => true);
  if (!allowedByRate) { await record("rate_limited"); return Response.json({ error: "Too many sign-in requests. Please wait before trying again." }, { status: 429, headers: { ...cors, "retry-after": "900" } }); }

  // Business-only identity policy, enforced for every role. Admins are exempt.
  //
  // Academic and research domains queue for admin approval instead of hard
  // blocking (Harry's UEA point, decided 14 July 2026): a university IT team
  // is a legitimate SASE buyer, while student sign-ups get filtered by the
  // review. Approved domains land on the buyer allowlist and sign in freely.
  if (!admin && isAcademicDomain(domain) && !(await isBuyerAllowedDomain(domain))) {
    await record("academic_review");
    try { await recordPendingRequest(email, domain, role); } catch { /* best effort */ }
    return Response.json(
      { ok: true, access_pending: true, message: "Thanks. Academic and research addresses are reviewed before access, because the marketplace supports commercial procurement. The Netify team will check your request (usually within one working day) and email your sign-in link once approved. The question bank, methodology and sample RFP pages are open to read meanwhile." },
      { headers: cors },
    );
  }
  if (!admin && (await isBlockedDomainLive(domain))) {
    await record("personal_email_rejected");
    try { await recordRejectedAttempt(domain, "webmail"); } catch { /* best effort */ }
    // Business email only, no other door (Robert's ruling, 29 Jul 2026,
    // with the mockup review: the LinkedIn lane is removed). The mailbox
    // IS this lane's verification: the address that receives the link is
    // the address the session asserts, and a webmail address places
    // nobody. The refusal costs no work: drafts live client-side until
    // sign-in, so everything the person built stays exactly where it is.
    return Response.json(
      {
        error: "Please use your work email. Free and personal email addresses cannot sign in, and nothing you have built is lost while you switch address.",
        reason: "personal_email",
      },
      { status: 422, headers: cors },
    );
  }

  // A buyer account is not a standalone product. First access must be tied
  // to a real RFP carrying explicit board-publication intent; returning
  // buyers may sign in to their existing owned drafts as well as published RFPs.
  // Merely requesting a link can therefore never create an empty account.
  if (role === "buyer" && !admin) {
    const rfpId = publicationProjectFromReturn(returnTo);
    let publicationBound = Boolean(circuitIntent?.success);
    if (rfpId) {
      const project = await getProject(rfpId);
      if(project && isStudioProject(project) && !project.owner_email) {
        try {await authenticateMarketplaceProject(project.id,body.project_session_token??'');}
        catch{return Response.json({error:'Reopen the private project link before verifying this draft.'},{status:403,headers:cors});}
      }
      const belongsToEmail = Boolean(project && (!project.owner_email || project.owner_email.toLowerCase() === email));
      publicationBound = publicationBound || Boolean(
        project && belongsToEmail &&
        ((Boolean(project.owner_email && project.owner_email.toLowerCase() === email)) || (project.pending_submit?.list_on_board === true) || (await isMarketUnlocked(project.id)) || (await confirmedSourcingOwner(project, email)))
      );
    } else {
      const projects = await getProjectsBulk(await listAllRfpIds());
      for (const project of projects.filter((item) => (item.owner_email ?? "").toLowerCase() === email)) {
        if (project.owner_email.toLowerCase() === email || (await isMarketUnlocked(project.id)) || (await confirmedSourcingOwner(project, email))) { publicationBound = true; break; }
      }
    }
    if (!publicationBound) publicationBound = await circuitBuyerCanSignIn(email);
    if (!publicationBound) {
      await record("project_required");
      return Response.json(
        { error: "Prepare an RFP, short project brief or circuit-pricing request and approve its review before verifying your work email.", publish_required: true },
        { status: 403, headers: cors },
      );
    }
  }

  if (proofNonce) {
    const consumed = await kvRaw(["SET", `auth:challenge:${proofNonce}`, "1", "NX", "EX", "1800"]).catch(() => null);
    if (consumed !== "OK") return Response.json({ error: "That sign-in request has expired. Refresh the page and try again." }, { status: 403, headers: cors });
  }

  let resolvedRole: "supplier" | "buyer" | "netify" = admin ? "netify" : role;
  let vendor_slug: string | null = null;

  if (role === "supplier") {
    if (isNetifyDomainLive(domain)) {
      resolvedRole = "netify";
      vendor_slug = null;
    } else {
      vendor_slug = await vendorForEmailDomainLive(domain);
      if (!vendor_slug) {
        // Business domain not yet approved for any vendor: queue it for admin
        // review rather than silently blocking. Respond success-shaped so we
        // never confirm which domains map to vendors.
        if (!admin) {
          await record("supplier_review");
          try { await recordPendingRequest(email, domain); } catch { /* best effort */ }
          return Response.json(
            { ok: true, access_pending: true, message: "Thanks. Your registration request is queued. Your email domain isn't yet linked to a vendor profile, so the Netify team will review it (usually within one working day) and email your sign-in link once approved. No need to do anything else." },
            { headers: cors },
          );
        }
        // An admin on the supplier tab with no vendor match: treat as Netify relay.
        resolvedRole = "netify";
      }
    }
  }

  // If the sign-in was requested from a specific draft (the wizard's submit
  // step or a builder page), carry the RFP id inside the magic token so the
  // verify endpoint can claim the draft server-side. This makes ownership
  // survive the common cross-device pattern: build on the desktop, open the
  // sign-in email on the phone, where localStorage-based claiming cannot see
  // the draft.
  if (circuitIntent?.success) {
    try { await prepareCircuitBuyer(circuitIntent.data, email); }
    catch { return Response.json({error:"Could not prepare this pricing request. Reopen its original draft or start a new request; nothing has been published."},{status:409,headers:cors}); }
  }
  const rfpId = publicationProjectFromReturn(returnTo);

  // Known-bad address (11 Aug 2026): Resend accepts a send synchronously and
  // only discovers a bounce later, via the webhook that feeds this flag —
  // see src/lib/email-bounces.ts. A repeat attempt to an address that has
  // already bounced would otherwise silently fail again the same way,
  // wasting a send and telling the buyer nothing. Skip it outright and say
  // so plainly instead; typing any other address in the same box still
  // works normally, this only ever short-circuits the exact address that
  // already failed.
  const priorBounce = await getBounce(email).catch(() => null);
  if (priorBounce) {
    await record("known_bounce");
    return Response.json(
      {
        ok: true,
        emailed: false,
        bounced_before: true,
        message: `We could not deliver to ${email} last time (a ${priorBounce.type.toLowerCase()} delivery failure). Try a different work email, or email support@netify.co.uk and we will get you in.`,
      },
      { headers: cors },
    );
  }
  // Sign-up attribution, carried through the magic link so the new-sign-up
  // alert can say where the person came from: client-captured first touch
  // (original referrer + landing path, sessionStorage), the page hosting the
  // sign-in form (Referer header) and the country Vercel resolved. Strings
  // capped; everything optional and best effort.
  const cap = (v: unknown, n: number) => (typeof v === "string" ? v.slice(0, n) : "");
  const attr = {
    ref: analyticsReferrer(cap(body.attribution?.ref, 300)),
    landing: body.attribution?.landing ? analyticsPath(cap(body.attribution.landing, 300)) : "",
    page: req.headers.get("referer") ? analyticsPath(req.headers.get("referer")!) : "",
    country: cap(req.headers.get("x-vercel-ip-country"), 8),
  };
  const token = await createMagicToken({ role: resolvedRole, email, vendor_slug, rfp_id: rfpId, attr });
  // Optional marketing consent from the wizard agreement step: explicit,
  // unticked by default, recorded only when the sign-in link actually goes
  // out to a domain that passed the business-only policy.
  if (body.marketing_opt_in === true) {
    try {
      const key = "email:marketing_optin";
      const list = (await kvGetJson<string[]>(key)) ?? [];
      if (!list.includes(email)) { list.push(email); await kvSetJson(key, list); }
    } catch { /* best effort */ }
  }

  // Same-screen 6-digit code (18 July 2026): corporate link scanners and
  // cross-device email opening break magic links for real buyers (observed in
  // the stuck-at-email cohort). The code maps to the SAME magic token, so
  // consuming it inherits everything the link does — draft claim, pending
  // submit, session. 15 minute expiry, 5 attempts, one code per email.
  let code: string | undefined;
  try {
    code = String(randomInt(100000, 1000000));
    const codeKey = `auth:code:${email}`;
    await kvSetJson(codeKey, { token, code, attempts: 0, expires: Date.now() + 15 * 60 * 1000 });
    await kvRaw(["PEXPIRE", codeKey, 15 * 60 * 1000]);
  } catch { code = undefined; /* code is an enhancement; the link still works */ }

  // A requested verification is a contact attempt, not a verified buyer or sent email.
  if (rfpId && role === 'buyer') {
    try { await kvSetJson(`rfp:${rfpId}:contact_email`, email); } catch { /* Best effort private support context. */ }
  }
  const sent = await sendMagicLink(email, token, resolvedRole, returnTo, code);
  if (sent.ok && rfpId && role === "buyer") await recordPublicationVerification(rfpId, email, "verification_requested");
  // Correlate this send against Resend's own email id so the bounce webhook
  // (which only ever carries that id, never any of this app's own context)
  // can trace a later bounce back to this exact attempt. Best effort: see
  // email-bounces.ts, a failure here only means one send goes untraced.
  await recordResendSend(sent.emailId, { to: email, kind: "magic_link", ts: Date.now(), rfp_id: rfpId });
  // Authentication tokens are only available through delivery or the private
  // preview capture store. Missing delivery must never become an auth bypass.
  if (!sent.ok) { if (rfpId) await recordPublicationIssue(rfpId, 'verification', 'delivery_failed'); await record("delivery_failed"); return Response.json({error:"Sign-in delivery is unavailable. Please try again later."}, {status:503,headers:cors}); }
  await record("email_sent");
  return Response.json({ ok: true, emailed: true, role: resolvedRole, vendor_slug, code_available: Boolean(code) }, { headers: cors });
}
