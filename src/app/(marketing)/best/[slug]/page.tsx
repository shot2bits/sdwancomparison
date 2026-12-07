import { vendorProfileHref, VENDOR_INDEX_URL } from "@/lib/vendor-links";
import { getLiveShortlistDataset } from "@/lib/live-shortlist";
import { shortlistEntity, bestFor } from "@/lib/shortlist-entity";
import ShortlistEntityBlock from "@/components/ShortlistEntityBlock";
import SourcingActions from "@/components/SourcingActions";
import { SOURCING_DESCRIPTION } from "@/lib/sourcing-contract";
import { publicProviderEvidence } from "@/lib/public-provider-evidence";
import type { Metadata } from "next";
import Continuation from "@/components/Continuation";
import { deriveContinuationSector } from "@/lib/continuation/derive";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BEST_PAGES, bestPageHref, getBestPage } from "@/lib/best-pages";
import bestEditorial from "@data/best-editorial.json";

type EditorialPage = { intro?: string; faqs?: { q: string; a: string }[] };
type EditorialVendor = { commentary: string[]; watch_out?: string };
type Editorial = Record<string, Record<string, EditorialVendor> & { _page?: EditorialPage }>;
const EDITORIAL = bestEditorial as unknown as Editorial;
import { getAllVendors } from "@/lib/vendors";
import { encodeScenario, SECTOR_LABELS } from "@/lib/shortlist-core";
import {
  SITE_URL,
  getBreadcrumbSchema,
  getOrganizationSchema,
  getShortlistFaqSchema,
  getSpeakableSchema,
} from "@/lib/structured-data";
import SourcedTable from "@/components/SourcedTable";
import { SaseResellerNote } from "@/components/SaseResellerNote";
import { SECTORS, formatDate, sectorResearch } from "@/lib/workbook-research";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return BEST_PAGES.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const page = getBestPage(slug);
  if (!page) return {};
  return {
    title: page.metaTitle,
    description: page.metaDescription,
    alternates: { canonical: page.canonicalOverride ?? `${SITE_URL}/best/${page.slug}/` },
    openGraph: {
      title: page.metaTitle,
      description: page.metaDescription,
      url: page.canonicalOverride ?? `${SITE_URL}/best/${page.slug}/`,
      type: "article",
      locale: "en_GB",
    },
  };
}

export default async function BestPage({ params }: Props) {
  const { slug } = await params;
  const base = getBestPage(slug);
  if (!base) notFound();
  // Writer-authored page copy (Harry, June 2026): intro and FAQ answers
  // override the template text where a rewrite exists, so the visible prose
  // and the FAQPage JSON-LD stay in step.
  const pageOverride = base.evidenceCopyReviewed ? undefined : EDITORIAL[base.slug]?._page;
  const page = {
    ...base,
    intro: pageOverride?.intro ?? base.intro,
    faqs: pageOverride?.faqs && pageOverride.faqs.length >= 3 ? pageOverride.faqs : base.faqs,
  };
  // Visible review date. Pages carrying the writer's editorial were applied
  // 16 July 2026; the 10 June date is the ranking dataset alone. Harry's
  // audit (17 July) read the stale date as proof his rewrite never landed,
  // so the date must reflect the editorial, not just the scores.
  // Two dates, deliberately not conflated: when the writer last touched the
  // prose, and when the ranking dataset was last verified. The visible date is
  // the later of the two, because either one going stale misleads. Derived, so
  // a data refresh can never leave a hardcoded month behind again (29 Jul 2026).
  const hasEditorial = Boolean(EDITORIAL[base.slug]);
  const dataVerified =
    getAllVendors()
      .map((v) => v.last_verified)
      .sort()
      .slice(-1)[0] ?? "2026-06-10";
  const editorialIso = hasEditorial ? "2026-07-16" : "";
  const reviewedIso = [dataVerified, editorialIso].filter(Boolean).sort().slice(-1)[0]!;
  const reviewedOn = new Date(`${reviewedIso}T00:00:00Z`);
  const reviewedDate = reviewedOn.toLocaleDateString("en-GB", {
    day: "numeric", month: "long", year: "numeric", timeZone: "UTC",
  });
  const reviewedMonth = reviewedOn.toLocaleDateString("en-GB", {
    month: "long", year: "numeric", timeZone: "UTC",
  });

  const result = publicProviderEvidence((await getLiveShortlistDataset()).vendors, page.input);
  const entity = shortlistEntity(result.shortlist,page.h1);
  const publicUrl = page.canonicalOverride ?? `${SITE_URL}/best/${page.slug}/`;
  const builderUrl = `/marketplace/?${encodeScenario(result.input)}`;
  const itemListSchema = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    "@id": `${publicUrl}#ranking`,
    name: page.title,
    description: page.metaDescription,
    itemListOrder: "https://schema.org/ItemListOrderDescending",
    numberOfItems: result.shortlist.length,
    itemListElement: result.shortlist.map((v) => ({
      "@type": "ListItem",
      position: v.position,

      name: v.name,
      url: vendorProfileHref(v.slug),
      item: {
        "@type": "Service",
        name: `${v.name} SD-WAN / SASE`,
        url: vendorProfileHref(v.slug),
        description: v.key_differentiators[0],
        provider: { "@type": "Organization", name: v.name, url: v.website },
        potentialAction: {
          "@type": "ContactAction",
          target: v.marketplace_url ?? "https://netify.co.uk/marketplace/",
          name: `Contact ${v.name} via the Netify marketplace`,
        },
      },
    })),
  };

  const articleSchema = {
    "@context": "https://schema.org",
    "@type": "Article",
    "@id": `${publicUrl}#article`,
    headline: page.title,
    description: page.metaDescription,
    author: { "@type": "Organization", name: "Netify research team", url: "https://netify.co.uk/about-netify/" },
    ...(entity.reviewer.name ? {reviewedBy:{"@type":"Person",name:entity.reviewer.name}} : {}),
    publisher: { "@id": `${SITE_URL}/#organization` },
    dateModified: reviewedIso,
    mainEntityOfPage: publicUrl,
  };

  const schemas = [
    ...(entity.reviewer.name ? [{"@context":"https://schema.org","@type":"Person",name:entity.reviewer.name,jobTitle:entity.reviewer.role}] : []),
    getOrganizationSchema(),
    getBreadcrumbSchema(page.title, publicUrl),
    getSpeakableSchema(publicUrl),
    articleSchema,
    itemListSchema,
    getShortlistFaqSchema(page.faqs),
  ];

  return (
    <div className="max-w-4xl mx-auto px-6 py-16">
      {schemas.map((s, i) => (
        <script
          key={i}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(s) }}
        />
      ))}

      <div className="mb-10 fade-rise">
        <p className="eyebrow mb-3">Provider evidence · Updated {reviewedMonth}</p>
        <h1 id="page-h1" className="mb-4">{page.h1}</h1>
        <ShortlistEntityBlock entity={entity}/>
        <p id="page-subhead" className="text-lg text-[var(--ink-700)]">{page.intro}</p>
        {(() => {
          const sector = SECTORS.find((x) => slug === `sd-wan-sase-providers-for-${x.slug}`);
          if (!sector) return null;
          const r = sectorResearch(sector.slug);
          return (
            <p className="mt-3 text-sm" data-research-sector>
              Desk research updated {formatDate(r.updated)}: {r.cases.length} providers publish a {sector.name.toLowerCase()} customer case.{" "}
              <Link href={`/research/sectors/${sector.slug}/`} className="underline">See the cited {sector.name.toLowerCase()} cases table</Link>
            </p>
          );
        })()}
        {page.input.sector === "healthcare" && <p className="mt-3">For the BT/NHS route, see <a className="underline" href="https://netify.co.uk/sd-wan-for-healthcare/">BT SD-WAN and SASE for healthcare</a>.</p>}
        <p className="mt-4 text-[var(--ink-700)]" id="ranked-summary">
          {`Netify's ${reviewedMonth} evidence directory, by proven capability count, verification date and name: `}
          {result.shortlist
            .map((v) => v.name)
            .join("; ")}
          {`. Positions are evidence order, not recommendations. Describe your project at `}
          <a href="https://netify.co.uk/" className="underline">netify.co.uk</a>
          {". "}{SOURCING_DESCRIPTION}
        </p>
        <SaseResellerNote kind="best" className="mt-4 text-[var(--ink-700)]" />

        <div className="mt-5 flex gap-3 flex-wrap">
          <Link
            href={builderUrl}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-amber-500 text-zinc-950 font-medium no-underline hover:bg-amber-400 transition-colors rounded-full text-sm"
          >
            Explore provider evidence
            <span aria-hidden="true">→</span>
          </Link>
          <Link
            href={VENDOR_INDEX_URL}
            className="inline-flex items-center px-4 py-2.5 border border-[var(--ink-900)] no-underline hover:bg-zinc-900 hover:text-white transition-colors rounded-full text-sm"
          >
            All 30 vendors
          </Link>
        </div>
      </div>

      {/* The Continuation (DEF wave one): the shipped Sector Bridge,
          rebuilt as the derived component. Same prefill law, same healthcare
          deep-claim rule, and this page's own ranked vendors arrive
          pinned. No derivation, no rendering. */}
      <div className="mb-10">
        <Continuation
          c={deriveContinuationSector({
            sectorKey: page.input.sector as string | undefined,
            sectorLabel: page.input.sector ? SECTOR_LABELS[page.input.sector] : undefined,
            pageTitle: page.title,
            pins: [],
          })}
          pageUrl={publicUrl}
        />
      </div>

      {page.canonicalOverride && (
        <section className="mb-10 border border-[var(--ink-300,#ccc)] rounded-sm p-5">
          <p className="eyebrow mb-2">Full buyer guide</p>
          <p className="text-sm text-[var(--ink-700)]">
            This provider evidence also supports the full buyer guide, which adds an
            interactive shortlist tool, procurement guidance and FAQs:{" "}
            <a
              href={page.canonicalOverride}
              className="underline underline-offset-2 hover:text-[var(--accent)]"
            >
              {page.canonicalOverride.replace(/^https:\/\//, "").replace(/\/$/, "")}
            </a>
          </p>
        </section>
      )}

      {/* The legacy "Issue this shortlist as a real RFP" editorial box is
          retired (DEF wave one, One Door): the Continuation above carries
          this page's vendors and sector into the Workspace, which
          recommends the formal RFP path when the position warrants it. */}

      {/* The extractable form of the evidence above. Added 29 July 2026: the
          qualified cuts are where Netify's citation share actually sits (17 to
          43 per cent measured on Bing AI), and every one of these pages was
          rendering scored cards with no table for an engine to lift. */}
      <SourcedTable
        slugs={result.shortlist.map((v) => v.slug)}
        caption={`${page.h1.replace(/\s*\(\d{4}\)\s*$/, "")}: the evidence`}
        intro={SOURCING_DESCRIPTION}
        ranked={false}
        id="evidence-table"
      />

      <ol className="space-y-6 list-none p-0">
        {result.shortlist.map((v) => {
          // Writer-authored sector commentary (Harry, June 2026, applied July
          // 2026): keyed by vendor within each page so rankings stay live.
          // Falls back to the vendor dataset one-liner where absent.
          const ed = EDITORIAL[page.slug]?.[v.slug] as EditorialVendor | undefined;
          return (
          <li
            key={v.slug}
            id={`provider-${v.slug}`}
            className="border border-[var(--ink-300,#ccc)] rounded-sm p-5"
          >
            <p className="eyebrow mb-1">Source evidence</p>
            <h2 className="text-xl mb-1">
              <Link href={vendorProfileHref(v.slug)} className="no-underline hover:text-[var(--accent)]">
                {v.position}. {v.name}
              </Link>
            </h2>
            <p data-best-for={v.slug}><strong>Best for:</strong> {bestFor(v).best_for}</p>
            <SourcingActions slug={v.slug}/>
            <p className="text-sm text-[var(--ink-500)] mb-2">
              {v.category} · Typical deployment: {v.deployment_speed}
            </p>
            {ed && ed.commentary.length > 0 ? (
              ed.commentary.map((para, pi) => (
                <p key={pi} className="text-sm text-[var(--ink-700)] mb-2">{para}</p>
              ))
            ) : (
              <p className="text-sm text-[var(--ink-700)] mb-2">{v.key_differentiators[0] || v.product_focus || v.shortlist_summary}</p>
            )}
            <p className="text-sm text-[var(--ink-500)]">Proven capability items: {v.proven_evidence_count} · Verification: {v.last_verified || "Not recorded"}</p>
            {v.gaps.length > 0 && (
              <p className="text-sm text-[var(--ink-500)]">Evidence caveats: {v.gaps.join("; ")}</p>
            )}
            <p className="text-sm text-[var(--ink-700)] mt-1">Watch out: {ed?.watch_out ?? v.watch_outs[0]}</p>
            <a
              href={v.marketplace_url ?? "https://netify.co.uk/marketplace/"}
              target="_blank"
              rel="noopener"
              className="inline-block mt-3 px-3.5 py-1.5 text-sm border border-[var(--ink-900)] rounded-full no-underline hover:bg-zinc-900 hover:text-white transition-colors"
            >
              Contact {v.name} via Netify ↗
            </a>
          </li>
          );
        })}
      </ol>

      <p className="mt-8 text-xs text-[var(--ink-500)]">{result.methodology_note}</p>

      <section className="mt-10 border border-[var(--ink-300,#ccc)] rounded-sm p-5 max-w-3xl">
        <p className="eyebrow mb-2">Cite this research</p>
        <p className="text-sm text-[var(--ink-700)]">
          {`Netify, "${page.title} (2026)", Netify SASE and SD-WAN comparison, updated ${reviewedDate}: `}
          <span className="break-all">{publicUrl}</span>
        </p>
        <p className="text-xs text-[var(--ink-500)] mt-2">
          Machine-readable version: {`${SITE_URL}/best/${page.slug}/data.json`} ·
          Programmatic access: POST {`${SITE_URL}/api/mcp/`} (tool: build_sase_shortlist)
        </p>
      </section>

      <section className="mt-14">
        <p className="eyebrow mb-3">Questions</p>
        <h2 className="mb-6">About this evidence</h2>
        <div className="space-y-6">
          {page.faqs.map((f) => (
            <div key={f.q}>
              <h3 className="text-base font-medium mb-1">{f.q}</h3>
              <p className="text-sm text-[var(--ink-700)]">{f.a}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-14 border-t border-[var(--ink-300,#ccc)] pt-8">
        <p className="eyebrow mb-3">More provider research</p>
        <div className="flex flex-wrap gap-2">
          {BEST_PAGES.filter((p) => p.slug !== page.slug).slice(0, 12).map((p) => (
            <Link
              key={p.slug}
              href={bestPageHref(p)}
              className="px-3.5 py-1.5 text-sm rounded-full border border-[var(--ink-300,#ccc)] no-underline hover:border-[var(--ink-900)]"
            >
              {p.title.replace("Best SD-WAN and SASE providers for ", "")}
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
