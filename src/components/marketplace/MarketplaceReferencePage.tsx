import { Fragment } from "react";
import buyerProfiles from "@data/shortlist-buyer-profiles.json";
import { getLiveShortlistDataset } from "@/lib/live-shortlist";
import {
  CLOUD_OPTIONS,
  MARKETPLACE_HOME,
  PRICE_BAND_LABEL,
  PRICE_WINDOW,
  REGION_OPTIONS,
  SECTOR_FILTERS,
  SIZE_OPTIONS,
  filtersToQuery,
  marketplaceCanonical,
  marketplacePath,
  pricingModelNotesFor,
  providerMatchesFilters,
  publishedPriceRows,
  readFilters,
  resellHref,
  viewDescription,
  viewTitle,
  writtenPriceHref,
  type PriceBand,
} from "@/lib/marketplace-public";
import { PRICING_MODEL_CHECKED } from "@/lib/pricing-model-notes";
import { buildShortlistMarketView, SHORTLIST_VIEWS, type ShortlistMarketView } from "@/lib/shortlist-market-views";

type Query = Record<string, string | string[] | undefined>;

function plain(value: string): string {
  return value.replaceAll("\u2014", ", ").replaceAll("\u2013", "-");
}

function coverageLabel(value: number): string {
  const percent = value <= 1 ? Math.round(value * 100) : Math.round(value);
  return `${percent}%`;
}

function ActionLinks({ provider, name, view }: { provider?: string; name?: string; view: ShortlistMarketView }) {
  return (
    <span className="mp-actions">
      <a className="mp-button" href={writtenPriceHref({ provider, name, view })}>Get the price in writing</a>
      <a className="mp-button mp-button-quiet" href={resellHref(provider, view)}>Resell this</a>
    </span>
  );
}

export default async function MarketplaceReferencePage({
  view,
  searchParams,
  printable = false,
}: {
  view: ShortlistMarketView;
  searchParams: Promise<Query>;
  printable?: boolean;
}) {
  const query = await searchParams;
  const filters = readFilters(query);
  const live = await getLiveShortlistDataset();
  const providers = buildShortlistMarketView(live.vendors, view);
  const shown = providers.filter((provider) => providerMatchesFilters(provider, filters));
  const hidden = providers.length - shown.length;
  const slugs = new Set(providers.map((provider) => provider.slug));
  const prices = publishedPriceRows(view === "all" ? undefined : slugs);
  const models = pricingModelNotesFor(providers.map((provider) => provider.slug));
  const profiles = buyerProfiles.profiles.filter((profile) => slugs.has(profile.slug));
  const title = viewTitle(view);
  const description = viewDescription(view, providers.length);
  const canonical = marketplaceCanonical(view);
  const filterQuery = filtersToQuery(filters);
  const graph = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        "@id": `${canonical}#webpage`,
        url: canonical,
        name: title,
        description,
        inLanguage: "en-GB",
        isPartOf: { "@type": "WebSite", name: "Netify", url: "https://netify.co.uk/" },
      },
      {
        "@type": "Dataset",
        name: "Published SD-WAN and SASE list prices",
        description: "List and published prices with currency, observed date and source. Not quotes.",
        url: canonical,
        creator: { "@type": "Organization", name: "Netify", url: "https://netify.co.uk/" },
        license: "https://creativecommons.org/licenses/by/4.0/",
        distribution: [
          { "@type": "DataDownload", encodingFormat: "application/json", contentUrl: `${MARKETPLACE_HOME}data.json` },
          { "@type": "DataDownload", encodingFormat: "text/csv", contentUrl: `${MARKETPLACE_HOME}prices.csv` },
        ],
      },
    ],
  };
  let lastBand: PriceBand | "" = "";

  return (
    <main className={printable ? "mp mp-print" : "mp"} id="marketplace-record">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(graph).replace(/</g, "\\u003c") }} />
      <style>{CSS}</style>
      <header className="mp-top">
        <p className="mp-brand"><a href="https://netify.co.uk/">Netify</a> <span>UK BT Authorised Partner. B2B only.</span></p>
        <nav className="mp-views" aria-label="Provider views">
          <a href="/marketplace/" aria-current={view === "all" ? "page" : undefined}>All providers</a>
          <a href="/marketplace/managed-sd-wan/" aria-current={view === "managed-sd-wan" ? "page" : undefined}>Managed SD-WAN</a>
          <a href="/marketplace/sd-wan-vendors/" aria-current={view === "sd-wan-vendors" ? "page" : undefined}>SD-WAN vendors</a>
          <a href="/marketplace/sase-vendors/" aria-current={view === "sase-vendors" ? "page" : undefined}>SASE vendors</a>
        </nav>
      </header>
      <h1 id="page-h1">{title}</h1>
      <p id="page-subhead" className="mp-lead">{description}</p>
      <p className="mp-note">{view === "all" ? "Compare the researched market: technology platforms, managed service providers and connectivity carriers." : SHORTLIST_VIEWS[view].answer}</p>
      <ActionLinks view={view} />

      <section id="published-prices" aria-labelledby="prices-heading">
        <h2 id="prices-heading">Published prices</h2>
        <p>{PRICE_WINDOW} Each figure is a list or published price, copied in the currency the source states. GBP and current UK prices come first. USD, non-UK and historical lines are labelled in the row. This is not a quote. The full list is on the <a href="/sase/research/list-prices/">published list prices page</a>.</p>
        <div className="mp-scroll">
          <table>
            <caption>{prices.length} published price lines{view === "all" ? "" : " for providers in this view"}</caption>
            <thead>
              <tr>
                <th scope="col">Provider</th>
                <th scope="col">Product</th>
                <th scope="col">Price</th>
                <th scope="col">Labels</th>
                <th scope="col">Observed</th>
                <th scope="col">Source</th>
              </tr>
            </thead>
            <tbody>
              {prices.map((row) => {
                const heading = row.band !== lastBand;
                lastBand = row.band;
                return (
                  <Fragment key={row.id}>
                    {heading ? (
                      <tr className="mp-band">
                        <th scope="colgroup" colSpan={6}>{PRICE_BAND_LABEL[row.band]}</th>
                      </tr>
                    ) : null}
                    <tr>
                      <th scope="row">{row.provider}</th>
                      <td>{row.product}{row.component ? <span className="mp-sub">{row.component}</span> : null}</td>
                      <td>{row.amountLabel}{row.unit ? <span className="mp-sub">{row.unit}</span> : null}</td>
                      <td>{row.tags.join(", ") || "Published"}</td>
                      <td>{row.observed || "Date not stated"}</td>
                      <td>{row.sourceUrl ? <a href={row.sourceUrl}>{plain(row.sourceTitle)}</a> : "Source not stated"}</td>
                    </tr>
                  </Fragment>
                );
              })}
              {prices.length === 0 ? <tr><td colSpan={6}>No published price line in this view. The full list is on the research page.</td></tr> : null}
            </tbody>
          </table>
        </div>
        <h3>Pricing model</h3>
        <p>Checked {PRICING_MODEL_CHECKED}. These notes describe how the provider charges. They are not prices and they are not quotes. They come from the commercial record, which does not hold amounts.</p>
        <ul className="mp-models">
          {models.notes.filter((note) => note.disclosed).map((note) => (
            <li key={note.slug}><strong>{note.provider}.</strong> {note.text} <span>Checked {PRICING_MODEL_CHECKED}.</span></li>
          ))}
        </ul>
        <p className="mp-small">Where a provider is not listed above, the pricing model was not publicly disclosed. Checked {PRICING_MODEL_CHECKED}.</p>
      </section>

      <section id="providers" aria-labelledby="providers-heading">
        <h2 id="providers-heading">Providers</h2>
        <p>Ordered by evidence coverage, then name. Coverage is how much of the published capability record has a grade. It is not a ranking and it is not a recommendation. Sector filters are limited to financial services, manufacturing and retail, the sectors with a published requirement review.</p>
        <form className="mp-filters" method="get" action={marketplacePath(view)}>
          <label>Sector
            <select name="sector" defaultValue={filters.sector}>
              <option value="">Any sector</option>
              {SECTOR_FILTERS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>
          <label>Region
            <select name="region" defaultValue={filters.region}>
              <option value="">Any region</option>
              {REGION_OPTIONS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>
          <label>Cloud
            <select name="cloud" defaultValue={filters.cloud}>
              <option value="">Any cloud</option>
              {CLOUD_OPTIONS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>
          <label>Organisation size
            <select name="size" defaultValue={filters.size}>
              <option value="">Any size</option>
              {SIZE_OPTIONS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>
          <button type="submit">Apply filters</button>
          {filterQuery.toString() ? <a href={marketplacePath(view)}>Clear filters</a> : null}
        </form>
        <p className="mp-small" role="status">Showing {shown.length} of {providers.length}.{hidden ? ` ${hidden} hidden by these filters.` : ""} {live.source === "snapshot_fallback" ? "Saved research snapshot. A live source connection is not currently available." : ""}</p>
        <div className="mp-scroll">
          <table>
            <caption>Provider matrix for {title}</caption>
            <thead>
              <tr>
                <th scope="col">Provider</th>
                <th scope="col">Type</th>
                <th scope="col">Evidence coverage</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((provider) => (
                <tr key={provider.slug} id={`provider-${provider.slug}`}>
                  <th scope="row">
                    {provider.marketplace_url ? <a href={provider.marketplace_url}>{provider.name}</a> : provider.name}
                    <span className="mp-sub">{plain(provider.shortlist_summary)}</span>
                  </th>
                  <td>{provider.category}</td>
                  <td>{coverageLabel(provider.evidence_coverage_pct)} <span className="mp-sub">{provider.proven_evidence_count} evidenced items. {provider.evidence_source_count ?? 0} source references. Reviewed {provider.last_verified}.</span></td>
                  <td><ActionLinks provider={provider.slug} name={provider.name} view={view} /></td>
                </tr>
              ))}
              {shown.length === 0 ? <tr><td colSpan={4}>No provider in this view matches these filters.</td></tr> : null}
            </tbody>
          </table>
        </div>
      </section>

      <section id="buyer-profiles" aria-labelledby="profiles-heading">
        <h2 id="profiles-heading">Buyer profiles</h2>
        <p>Service descriptions for buyers: products, management and where to read the full profile. Profiles checked {buyerProfiles.checked_at}.</p>
        {profiles.map((profile) => (
          <details key={profile.slug} id={`profile-${profile.slug}`}>
            <summary>{profile.name}</summary>
            <p>{plain(profile.role)}. {plain(profile.management)}.</p>
            <p>{profile.products.map((product) => plain(product)).join(". ")}.</p>
            <p><a href={profile.profile}>Full profile</a></p>
            <ActionLinks provider={profile.slug} name={profile.name} view={view} />
          </details>
        ))}
      </section>

      <section id="evidence" aria-labelledby="evidence-heading">
        <h2 id="evidence-heading">Evidence coverage</h2>
        <p>Each provider is graded against the published SD-WAN and SASE capability record. A gap means the grade is not confirmed. It does not mean the provider cannot deliver. Source qualifications and review dates stay on the provider profile.</p>
        <p><a href="/sase/shortlist/research-methodology/">Research methodology</a></p>
      </section>

      <footer className="mp-foot">
        <p>Machine-readable record: <a href="/marketplace/data.json">data.json</a>, <a href="/marketplace/data.csv">data.csv</a>, <a href="/marketplace/prices.csv">prices.csv</a>, <a href="/marketplace/market-record.json">market-record.json</a>, <a href="/marketplace/cite.bib">cite.bib</a>, <a href="/marketplace/comparison-chart.png">comparison chart</a>.</p>
        <p><a href="/marketplace/print/">Print this record</a></p>
      </footer>
    </main>
  );
}

const CSS = `
.mp{max-width:1100px;margin:0 auto;padding:24px 16px 64px;color:#1c1917;font:16px/1.5 system-ui,sans-serif}
.mp a{color:#1f6b4a}
.mp h1{font-size:2rem;line-height:1.2;margin:12px 0}
.mp h2{font-size:1.4rem;margin:32px 0 8px}
.mp h3{font-size:1.1rem;margin:24px 0 8px}
.mp-lead{font-size:1.125rem}
.mp-note,.mp-small{color:#44403c}
.mp-brand{display:flex;flex-wrap:wrap;gap:8px 16px;margin:0}
.mp-brand span{color:#57534e}
.mp-views{display:flex;flex-wrap:wrap;gap:8px 16px;margin:8px 0 16px}
.mp-views a[aria-current="page"]{font-weight:700}
.mp-actions{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}
.mp-button{display:inline-block;background:#1f6b4a;color:#fff !important;text-decoration:none;padding:10px 12px;border-radius:6px;min-height:44px}
.mp-button-quiet{background:#fff;color:#1f6b4a !important;border:1px solid #1f6b4a}
.mp-filters{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px;align-items:end;margin:16px 0}
.mp-filters label{display:flex;flex-direction:column;gap:4px;font-size:.9rem}
.mp-filters select,.mp-filters button{min-height:44px;font:inherit}
.mp-scroll{overflow-x:auto}
.mp table{width:100%;border-collapse:collapse;font-size:.92rem}
.mp th,.mp td{text-align:left;vertical-align:top;padding:8px;border-bottom:1px solid #e7e5e4}
.mp caption{text-align:left;color:#57534e;margin-bottom:8px}
.mp-sub{display:block;color:#57534e;font-weight:400;font-size:.8rem;margin-top:4px}
.mp-band th{background:#f5f5f4;font-size:.95rem}
.mp-models{padding-left:1.2rem}
.mp details{border-top:1px solid #e7e5e4;padding:8px 0}
.mp summary{cursor:pointer;font-weight:650}
@media (max-width:720px){
  .mp h1{font-size:1.6rem}
  .mp-actions,.mp-button{width:100%}
  .mp-button{text-align:center}
}
@media print{
  .mp-filters,.mp-actions,.mp-views{display:none}
  .mp a{color:#000;text-decoration:none}
}
`;
