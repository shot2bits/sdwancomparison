import {activityMailFetch, activityMailKey} from "@/lib/activity-mail";
import { activityKvBinding } from "@/lib/activity-storage";
import { corsHeaders, preflight } from "@/lib/cors";
import { saveProject, newId, newSecretToken, kvConfigured, KvNotConfiguredError, kvSetJson } from "@/lib/rfp-store";
import { getAllVendorSlugs } from "@/lib/vendors";
import { BuyerContextSchema, PROJECT_JOURNEY_MODES, ProjectDetailsSchema, SectorProfileStateSchema, type ProjectJourneyMode } from "@/lib/rfp-types";
import { ProjectEntranceContextSchema } from "@/lib/project-entrance-contract";
import { rfpBuilderEntrance } from "@/lib/project-entrance";
import { recordProjectEvent } from "@/lib/project-machine";
import { synthesiseSections } from "@/lib/rfp-methodology";
import { deriveRfiQuestionSet, bankRfpSections } from "@/lib/workspace/instrument";
import { sessionFromRequest } from "@/lib/auth";
import { indexRfpForBuyer } from "@/lib/rfp-store";
import { isBlockedDomainLive, emailDomain } from "@/lib/access-control";
import { SITE_URL } from "@/lib/structured-data";
import { mergeSourceLedger, parseIncomingSourceTurns } from "@/lib/workspace/source-ledger";
import { mergeDecisionLedger, parseIncomingDecisionTurns } from "@/lib/workspace/decision-ledger";
import { buildEnvelopeUpdate } from "@/lib/workspace/envelope";
import {sanitiseAttribution} from '@/lib/measurement-contract';
import {kvRaw} from '@/lib/rfp-store';

/**
 * Early-capture contact email (the wizard's optional "get a link to this RFP
 * by email" field, 16 July 2026). Best effort and never blocks creation:
 * stores the address against the draft (rfp:{id}:contact_email, the same key
 * the builder's email-link endpoint uses), records the capture on the
 * existing draft-link leads list, and sends the private manage link
 * immediately so the address receives value the moment it is given. The
 * business-only email policy applies; webmail addresses are simply ignored.
 *
 * sendEmail is false on the wizard-submit path (Robert's concern, 16 July):
 * the "Confirm and submit" magic link must be the only email in the inbox at
 * that moment, so the courtesy draft link is stored but not sent. It goes
 * out only on the review-first path, where the buyer has already generated
 * and the risk is losing them entirely, not distracting them.
 */
async function attachContactEmail(p: { id: string; title: string; manage_token: string }, raw: string, sendEmail: boolean) {
  const email = raw.trim().toLowerCase();
  const domain = emailDomain(email);
  if (!domain || (await isBlockedDomainLive(domain))) return;
  try { await kvSetJson(`rfp:${p.id}:contact_email`, email); } catch { /* best effort */ }
  try {
    const url = activityKvBinding().url;
    const token = activityKvBinding().token;
    if (url && token) {
      await fetch(`${url}/lpush/rfp_draftlink_leads`, {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: JSON.stringify([JSON.stringify({ rfp_id: p.id, email, created: Date.now(), source: "wizard" })]),
      });
    }
  } catch { /* best effort */ }
  const key = activityMailKey();
  if (!key || !sendEmail) return;
  const from = process.env.AUTH_FROM_EMAIL ?? "no-reply@mail.netify.co.uk";
  const link = `${SITE_URL}/rfp-builder/${p.id}/?manage=${p.manage_token}#publish`;
  try {
    await activityMailFetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({
        from,
        to: email,
        reply_to: "support@netify.co.uk",
        subject: "Your Netify RFP is ready",
        html: `<p>Your RFP "${p.title}" is generated and ready to review. The link below works on any device and carries your private manage key, so keep it to yourself.</p><p><a href="${link}" style="display:inline-block;background:#f59e0b;color:#111;padding:10px 18px;border-radius:999px;text-decoration:none;font-weight:600;">Review and submit your RFP</a></p><p>Submitting sends it to your matched vendors and service providers, who respond through the app. Pricing stays private to you and there are no sales calls until you choose.</p><p>If you did not request this, ignore this email.</p>`,
      }),
    });
  } catch { /* best effort */ }
}

export const runtime = "nodejs";

export async function OPTIONS(req: Request) {
  return preflight(req);
}

/** Create a new RFP from optional buyer context. */
export async function POST(req: Request) {
  const cors = corsHeaders(req);
  if (!kvConfigured()) {
    return Response.json({ error: new KvNotConfiguredError().message }, { status: 503, headers: cors });
  }
  let body: {
    title?: string;
    buyer?: unknown;
    consent?: { version?: unknown; agreed_at?: unknown; flow?: unknown };
    pending_submit?: { shortlist_size?: unknown; list_on_board?: unknown; marketing_opt_in?: unknown };
    contact_email?: unknown;
    position?: unknown;
    /** Fourth amendment (13 Aug 2026): rfpPayload() (ProjectDesk.tsx) now
     *  sends this on the wizard/non-security create path too, via the same
     *  shared payload the security branches use — see
     *  workspace/source-ledger.ts. */
    source_turns?: unknown;
    /** Defects 3/4 (correction pass, 15 Aug 2026): the same parity
     *  treatment as source_turns immediately above -- decision_ledger is
     *  engine-independent Project state too, so it is sent (and never
     *  silently lost) on the wizard/non-security create path as well,
     *  even though today's resume only rehydrates it for a
     *  security_sourcing project (resumeDecisionsFromProject's own
     *  documented scope, matching resumeStateFromProject's). */
    decision_turns?: unknown;
    entrance_context?: unknown;
    journey_mode?: unknown;
    sector_profile?: unknown;
    measurement_attribution?: unknown;
  } = {};
  try {
    body = await req.json();
  } catch {
    // empty body is fine: starts a blank draft
  }
  const buyer = BuyerContextSchema.parse(body.buyer ?? {});
  // Pins must be real marketplace vendors; anything else is dropped, cap 5.
  if (buyer.pinned_vendors.length) {
    const valid = new Set(getAllVendorSlugs());
    buyer.pinned_vendors = buyer.pinned_vendors.filter((s) => valid.has(s)).slice(0, 5);
  }
  // Consent record from the wizard's agreement step: stored verbatim-shaped
  // (version, timestamp, flow) so there is always an answer to "what did
  // this buyer agree to and when". Only accepted in the expected shape.
  const consent =
    body.consent && typeof body.consent.version === "string" && typeof body.consent.agreed_at === "number" && typeof body.consent.flow === "string"
      ? { version: body.consent.version, agreed_at: body.consent.agreed_at, flow: body.consent.flow }
      : undefined;
  // Submit intent from the wizard's agreement step, stored on the draft so
  // the magic-link verify can complete the submission on any device. Only
  // accepted alongside a consent record: the intent is meaningless without
  // the agreement that authorised it.
  const pendingSubmit =
    consent && body.pending_submit && typeof body.pending_submit === "object"
      ? {
          shortlist_size: typeof body.pending_submit.shortlist_size === "number" ? body.pending_submit.shortlist_size : undefined,
          list_on_board: typeof body.pending_submit.list_on_board === "boolean" ? body.pending_submit.list_on_board : undefined,
          marketing_opt_in: typeof body.pending_submit.marketing_opt_in === "boolean" ? body.pending_submit.marketing_opt_in : undefined,
          requested_at: Date.now(),
        }
      : undefined;
  // The desk sends its position's covered sections at creation (Robert's
  // bank-set ruling, 28 Jul 2026). The server RE-DERIVES the earned bank
  // set through the same pure rulebook the desk's chip used, so the
  // published document carries exactly the questions the desk promised:
  // 142 means 142. Absent or empty, the wizard's synthesised sections
  // stand as before. The client is never trusted for question content;
  // it only names which of its sections hold standing claims.
  const rawPosition = body.position as { covered_sections?: unknown; sector?: unknown } | undefined;
  const position =
    rawPosition && typeof rawPosition === "object" && Array.isArray(rawPosition.covered_sections)
      ? {
          covered_sections: rawPosition.covered_sections.map(String).slice(0, 24),
          sector: typeof rawPosition.sector === "string" ? rawPosition.sector : null,
        }
      : null;
  const bankSet = position
    ? deriveRfiQuestionSet({ coveredSections: position.covered_sections, sector: position.sector ?? buyer.sector })
    : null;

  const id = newId("rfp");
  const session = await sessionFromRequest(req);
  const ownerEmail = session && (session.role === "buyer" || session.role === "netify") ? session.email : "";
  const createSourceLedger = mergeSourceLedger([], parseIncomingSourceTurns(body.source_turns));
  const createDecisionLedger = mergeDecisionLedger([], parseIncomingDecisionTurns(body.decision_turns));
  const suppliedEntrance = ProjectEntranceContextSchema.safeParse(body.entrance_context);
  const entranceContext = suppliedEntrance.success
    ? suppliedEntrance.data
    : rfpBuilderEntrance({ rawInput: body as Record<string, unknown>, sourceUrl: req.url });
  const journeyMode = PROJECT_JOURNEY_MODES.includes(body.journey_mode as ProjectJourneyMode)
    ? body.journey_mode as ProjectJourneyMode
    : entranceContext.source === "rfp_builder" ? "build_rfp" : "find_providers";
  const sectorProfile = SectorProfileStateSchema.safeParse(body.sector_profile);
  // Full-unification CLOSURE pass (17 Aug 2026): a first save can already
  // carry a canonical envelope (Living Procurement Canvas's own first
  // Save, via ProjectDesk.tsx) -- ONE shared verifier for every writer
  // route (envelope.ts), never a fourth divergent copy. `existing: null`
  // since this is a create; `participates: false` (no `facts` sent) means
  // an ordinary wizard create, completely unaffected.
  const envelopeOutcome = await buildEnvelopeUpdate({
    existing: null,
    body,
    mergedSourceLedger: createSourceLedger,
    mergedDecisionLedger: createDecisionLedger,
    coveredSections: position?.covered_sections ?? [],
    savedBy: ownerEmail || "unauthenticated",
  });
  if (envelopeOutcome.participates && !envelopeOutcome.ok) {
    return Response.json({ error: envelopeOutcome.error }, { status: envelopeOutcome.status, headers: cors });
  }
  let project = ProjectDetailsSchema.parse({
    id,
    created: Date.now(),
    updated: Date.now(),
    status: "draft",
    title: body.title || "Untitled SASE / SD-WAN RFP",
    buyer,
    rfp_sections: bankSet ? bankRfpSections(bankSet) : synthesiseSections(buyer),
    invited_vendors: [],
    share_token: newSecretToken("tok"),
    manage_token: newSecretToken("mtok"),
    source: "wizard",
    entrance_context: entranceContext,
    journey: {
      contract_version: "project-journey/1.0.0",
      source: entranceContext.source,
      mode: journeyMode,
      source_url: entranceContext.source_url,
      started_at: entranceContext.captured_at,
    },
    ...(sectorProfile.success ? { sector_profile: sectorProfile.data } : {}),
    owner_email: ownerEmail,
    methodology_version: "2026.1",
    consent,
    pending_submit: pendingSubmit,
    // Fourth amendment: same canonical top-level field the security-scope
    // path writes to (rfp-types.ts's source_ledger); `mergeSourceLedger([],
    // ...)` here is just "validate and de-dup within this one creation
    // batch", matching create-project.ts's own first-save construction.
    source_ledger: createSourceLedger,
    decision_ledger: createDecisionLedger,
    ...(envelopeOutcome.participates && envelopeOutcome.ok
      ? {
          facts: envelopeOutcome.facts,
          receipts: envelopeOutcome.receipts,
          procurement_document: envelopeOutcome.procurement_document,
          envelope_revision: envelopeOutcome.envelope_revision,
          envelope: envelopeOutcome.envelope,
        }
      : {}),
  });
  // The record starts at creation (Harry's Section 1 finding, 28 Jul 2026:
  // "Shows no recorded events despite it being created?". The 24 Jul fix
  // recorded publish events only, and the engine lane records its own
  // creation, so wizard and desk projects were born with empty histories).
  // The record must never block the create; failures fall through.
  try {
    project = recordProjectEvent(project, {
      at: Date.now(),
      actor: "buyer",
      actor_ref: ownerEmail || "unauthenticated",
      via: "web",
      event: "project.created",
      detail: bankSet ? { source: "desk", bank_questions: bankSet.total } : { source: "wizard" },
    });
  } catch { /* the history is a record, never a gate */ }
  const saved = await saveProject(project);
  // Private sidecar: never attach attribution to a project or public snapshot.
  const attribution=sanitiseAttribution(body.measurement_attribution);
  if(attribution)try{await kvRaw(['SET',`measurement:attribution:${saved.id}`,JSON.stringify(attribution),'EX',90*86400]);}catch{/* Attribution failure must not invalidate an already saved project. */}
  if (ownerEmail) {
    try { await indexRfpForBuyer(ownerEmail, saved.id); } catch { /* best effort */ }
  }
  // Optional early-capture email from the wizard: never blocks creation.
  // The courtesy email is skipped when a submit is pending, so the confirm
  // magic link is the only email in the inbox at that moment.
  if (typeof body.contact_email === "string" && body.contact_email.includes("@")) {
    try { await attachContactEmail({ id: saved.id, title: saved.title, manage_token: saved.manage_token }, body.contact_email, !pendingSubmit); } catch { /* best effort */ }
  }
  return Response.json(saved, { headers: cors });
}
