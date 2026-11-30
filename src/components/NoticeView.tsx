/**
 * NoticeView: the public project notice, laid out like a clear procurement
 * notice. Pure presentational and server-safe: used by the server-rendered
 * public opportunity page, the sample notice pages and the client-side wizard
 * preview, so what the buyer previews is exactly what gets published.
 */

import { VENDOR_INDEX_URL } from "@/lib/vendor-links";
import Link from "next/link";
import {noticeResponseWindow} from "@/lib/notice-presentation";
import { RESPONSE_MODE_LABELS, type PublicOpportunity } from "@/lib/opportunity-types";
import {
  SECTORS,
  SIZE_BANDS,
  USERS_BANDS,
  CLOUD_PLATFORMS,
  COMPLIANCE_OPTIONS,
  EVIDENCE_OPTIONS,
  EVALUATION_PRIORITIES,
  labelFor,
  labelsFor,
} from "@/lib/notice-options";
import { buyerLabel, formatDate, regionLabels, scopeLabels } from "@/lib/notice-schema";

function Chip({ children, tone = "neutral" }: { children: React.ReactNode; tone?: "neutral" | "amber" | "green" }) {
  const cls =
    tone === "amber"
      ? "bg-amber-50 text-amber-700"
      : tone === "green"
        ? "bg-emerald-50 text-emerald-700"
        : "bg-[var(--ink-100,#f0f0f0)] text-[var(--ink-600)]";
  return <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${cls}`}>{children}</span>;
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mb-8">
      <h2 className="text-base font-semibold mb-2">{title}</h2>
      {children}
    </section>
  );
}

function Fact({ label, value }: { label: string; value: React.ReactNode }) {
  if (!value) return null;
  return (
    <div className="flex justify-between gap-4 border-b border-[var(--ink-100,#f0f0f0)] py-1.5 text-sm">
      <span className="text-[var(--ink-500)]">{label}</span>
      <span className="text-right">{value}</span>
    </div>
  );
}

export default function NoticeView({
  notice,
  isSample = false,
  isPreview = false,
}: {
  notice: PublicOpportunity;
  isSample?: boolean;
  isPreview?: boolean;
}) {
  const o = notice;
  const window = noticeResponseWindow(o);
  const statusLabel = window === "deadline_passed" ? "Response deadline passed" : window === "open" ? "Open for responses" : window === "awarded" ? "Awarded" : "Closed";
  const sector = o.buyer_sector ? labelFor(SECTORS, o.buyer_sector) : "";
  const responseDeadline = formatDate(o.response_deadline ?? o.deadline);

  return (
    <article className="max-w-3xl">
      {isSample && (
        <p className="mb-4 rounded-sm border border-amber-300 bg-amber-50 px-4 py-2 text-sm text-amber-800">
          <strong>Sample RFI.</strong> A worked example showing what a published RFI looks like, not a live opportunity.{" "}
          <Link prefetch={false} href="/opportunities/new" className="underline">Post your own project</Link>.
        </p>
      )}
      {isPreview && (
        <p className="mb-4 rounded-sm border border-[var(--ink-300,#ccc)] bg-[var(--ink-50,#fafafa)] px-4 py-2 text-sm text-[var(--ink-700)]">
          <strong>Preview.</strong> This is exactly how your notice will appear on the public board. Nothing is published yet.
        </p>
      )}
      {/* Closed notices stay published forever (Robert's ruling, 28 Jul
          2026): the page states its status and close date plainly instead
          of vanishing. Wording provisional pending Harry's copy pass. */}
      {!isSample && o.status !== "open" && (
        <p className="mb-4 rounded-sm border border-[var(--ink-300,#ccc)] bg-[var(--ink-50,#fafafa)] px-4 py-2 text-sm text-[var(--ink-700)]">
          <strong>{o.status === "awarded" ? "Awarded." : "Closed."}</strong>{" "}
          This notice {o.status === "awarded" ? "was awarded" : "closed"}
          {o.closed_at ? ` on ${new Date(o.closed_at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}` : ""} and is no longer
          accepting responses. It stays published as a record of market demand.
        </p>
      )}

      {/* 1. Header */}
      <header className="mb-6">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <Chip tone={window === "open" ? "green" : "neutral"}>{statusLabel}</Chip>
          {/* One fact, one chip (Harry's Section 1 finding, 28 Jul 2026):
              response mode and attachment merge when both say full RFP. */}
          {o.privacy_contract === "opportunity-studio/1" ? <Chip>{o.studio_format==="rfp"?"Detailed RFP":"Statement of requirements · RFI"}</Chip> : o.response_mode === "full_rfp" && o.has_full_rfp ? (
            <Chip tone="amber">Full RFP · issued and attached</Chip>
          ) : (
            <>
              <Chip tone="amber">{RESPONSE_MODE_LABELS[o.response_mode] ?? o.response_mode}</Chip>
              {o.has_full_rfp && <Chip tone="amber">Full RFP included</Chip>}
              {!o.has_full_rfp && o.rfp_shape && <Chip>Short project brief</Chip>}
            </>
          )}
          {o.eligibility === "open" ? <Chip>Open to verified vendors</Chip> : <Chip>Invite-only</Chip>}
          {o.buyer_visibility === "anonymous" && <Chip>Anonymous buyer</Chip>}
        </div>
        <h1 id="page-h1" className="mb-3 text-2xl leading-snug">{o.title}</h1>
        <div className="flex flex-wrap gap-1.5">
          {scopeLabels(o).map((s) => (
            <span key={s} className="rounded-full border border-[var(--ink-200,#e5e5e5)] px-2.5 py-0.5 text-xs text-[var(--ink-700)]">{s}</span>
          ))}
        </div>
        {/* The honest supply-side line (Robert's ruling, 29 Jul 2026): how
            many vetted suppliers are matched, what happens next, by when.
            Every figure from the record; no queue implied that is not
            there. Renders only when suppliers were actually invited.
            WORDING PROVISIONAL pending Harry's status-language pass. */}
        {!isSample && o.status === "open" && o.invited_count > 0 && (
          <p className="mt-3 mb-0 text-sm text-[var(--ink-600)]">
            {o.invited_count} vetted vendor{o.invited_count === 1 ? " was" : "s were"} matched and invited when this
            notice published on {new Date(o.created).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}.
            Responses go privately to the buyer{o.response_deadline
              ? `; the response window closes on ${new Date(o.response_deadline).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}`
              : "; the notice stays open until the buyer closes it"}.
          </p>
        )}
      </header>

      {/* 2. AI-readable summary */}
      {o.ai_summary && (
        <section id="ai-summary" className="mb-8 rounded-sm border border-[var(--ink-200,#e5e5e5)] bg-[var(--ink-50,#fafafa)] p-4">
          <p className="eyebrow mb-1">Summary</p>
          <p className="text-sm text-[var(--ink-800)]">{o.ai_summary}</p>
        </section>
      )}

      {/* 3. Project overview */}
      <Section title="Project overview">
        <p className="text-sm text-[var(--ink-800)] whitespace-pre-line">{o.summary}</p>
        {o.current_environment && (
          <div className="mt-3">
            <p className="text-sm font-medium mb-1">Current environment</p>
            <p className="text-sm text-[var(--ink-700)] whitespace-pre-line">{o.current_environment}</p>
          </div>
        )}
        {o.desired_outcomes && (
          <div className="mt-3">
            <p className="text-sm font-medium mb-1">Desired outcome</p>
            <p className="text-sm text-[var(--ink-700)] whitespace-pre-line">{o.desired_outcomes}</p>
          </div>
        )}
      </Section>

      {/* 4-5. Scope and buyer context facts */}
      <Section title="Scope and buyer context">
        <div className="rounded-sm border border-[var(--ink-200,#e5e5e5)] p-4">
          <Fact label="Buyer" value={buyerLabel(o)} />
          {o.privacy_contract!=="opportunity-studio/1" && <Fact label="Sector" value={sector} />}
          <Fact label="Organisation size" value={o.buyer_size_band ? labelFor(SIZE_BANDS, o.buyer_size_band) : ""} />
          <Fact label="Regions" value={regionLabels(o).join(", ")} />
          {/* Always bands on the open surface (Robert's ruling, 28 Jul 2026):
              real notices carry site_band from the projection; exact counts
              render only for sample notices about invented organisations. */}
          <Fact label={o.privacy_contract==="opportunity-studio/1"?"Estate size":"Sites"} value={o.site_band ?? (o.sites != null ? String(o.sites) : "")} />
          <Fact label="Users" value={o.users_band ? labelFor(USERS_BANDS, o.users_band) : ""} />
          <Fact label="Remote users" value={o.remote_users_band ? labelFor(USERS_BANDS, o.remote_users_band) : ""} />
          <Fact label="Cloud platforms" value={labelsFor(CLOUD_PLATFORMS, o.cloud_platforms).join(", ")} />
          <Fact label="Compliance" value={labelsFor(COMPLIANCE_OPTIONS, o.compliance_requirements).join(", ")} />
          <Fact label="Budget note" value={o.budget_note} />
        </div>
      </Section>

      {/* 6. Timeline */}
      <Section title="Timeline">
        <div className="rounded-sm border border-[var(--ink-200,#e5e5e5)] p-4">
          <Fact label="Published" value={formatDate(o.created)} />
          <Fact label="Response deadline" value={responseDeadline ?? "None set, responses accepted while open"} />
          <Fact label="Decision target" value={formatDate(o.decision_target)} />
          <Fact label="Target go-live" value={formatDate(o.go_live_target)} />
          {o.timeline_note && <Fact label="Buying timescale" value={o.timeline_note} />}
        </div>
      </Section>

      {/* 7. Supplier response instructions */}
      {/* What suppliers answer (Robert's R8 ruling on Harry's Section 1
          finding "Where is the actual RFP/SoR", 28 Jul 2026): the issued
          document's true shape, section titles and counts only; the full
          question set opens to participating suppliers. Renders only when
          the notice carries a document, and only its real numbers. */}
      {o.rfp_shape && o.rfp_shape.sections.length > 0 && (
        <Section title="What vendors answer">
          <p className="mb-2 text-sm text-[var(--ink-700)]">
            The issued document holds {o.rfp_shape.total} question{o.rfp_shape.total === 1 ? "" : "s"} across {o.rfp_shape.sections.length} section{o.rfp_shape.sections.length === 1 ? "" : "s"}{o.methodology_version ? `, Netify methodology v${o.methodology_version}` : ""}. The full question set opens to participating vendors; pricing stays private to the buyer.
          </p>
          <ul className="list-disc space-y-1 pl-5 text-sm text-[var(--ink-700)]">
            {o.rfp_shape.sections.map((s) => (
              <li key={s.title}>{s.title}: {s.questions} question{s.questions === 1 ? "" : "s"}</li>
            ))}
          </ul>
        </Section>
      )}

      <Section title="How suppliers can reply">
        <ul className="list-disc space-y-1 pl-5 text-sm text-[var(--ink-700)]">
          {o.privacy_contract === "opportunity-studio/1" ? <li>Approved suppliers can review the requirement and request to bid. The buyer chooses which requests to approve before a private conversation begins.</li> : <li>
            Response mode: <strong>{RESPONSE_MODE_LABELS[o.response_mode] ?? o.response_mode}</strong>.
          </li>}
          <li>Browsing this opportunity is open to everyone. Responding requires an approved supplier profile and verified work email.</li>
          <li>Pricing submitted by vendors is private to the buyer and never shown publicly.</li>
          {o.eligibility === "invited" && <li>This opportunity is invite-only: the buyer selects which vendors may respond.</li>}
          {o.evidence_requested.length > 0 && (
            <li>
              Evidence requested: {labelsFor(EVIDENCE_OPTIONS, o.evidence_requested).join("; ")}.
            </li>
          )}
        </ul>
      </Section>

      {/* 8. Evaluation priorities */}
      {o.evaluation_priorities.length > 0 && (
        <Section title="Evaluation priorities">
          <div className="flex flex-wrap gap-1.5">
            {labelsFor(EVALUATION_PRIORITIES, o.evaluation_priorities).map((p) => (
              <span key={p} className="rounded-full border border-[var(--ink-200,#e5e5e5)] px-2.5 py-0.5 text-xs text-[var(--ink-700)]">{p}</span>
            ))}
          </div>
        </Section>
      )}

      {/* AI assumptions and gaps: published transparency */}
      {(o.ai_assumptions.length > 0 || o.ai_gap_flags.length > 0) && (
        <Section title="Assumptions and open questions">
          {o.ai_assumptions.length > 0 && (
            <ul className="mb-2 list-disc space-y-1 pl-5 text-sm text-[var(--ink-600)]">
              {o.ai_assumptions.map((a, i) => <li key={i}>{a}</li>)}
            </ul>
          )}
          {o.ai_gap_flags.length > 0 && (
            <p className="text-sm text-[var(--ink-600)]">Vendors may ask for clarification on: {o.ai_gap_flags.join("; ")}.</p>
          )}
        </Section>
      )}

      {/* 10. Related resources */}
      <Section title="Related Netify resources">
        <ul className="list-disc space-y-1 pl-5 text-sm">
          <li><Link prefetch={false} href="/rfp-builder/questions" className="underline">Netify RFP question bank</Link></li>
          <li><Link prefetch={false} href="/rfp-builder/sample-rfp" className="underline">Sample RFP</Link></li>
          <li><Link prefetch={false} href="/marketplace/" className="underline">Shortlist builder</Link></li>
          <li><Link prefetch={false} href={VENDOR_INDEX_URL} className="underline">Vendor profiles</Link></li>
          <li><a href="https://netify.co.uk/methodology/" className="underline">Netify research methodology</a></li>
        </ul>
      </Section>
    </article>
  );
}
