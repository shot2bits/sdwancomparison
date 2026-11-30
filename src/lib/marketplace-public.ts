import {
  CLOUD_KEYS,
  CLOUD_LABELS,
  ORG_SIZE_KEYS,
  ORG_SIZE_LABELS,
  REGION_KEYS,
  REGION_LABELS,
  type CapabilityStatus,
  type CloudKey,
  type OrgSizeKey,
  type RegionKey,
  type ShortlistVendor,
} from "@/lib/shortlist-core";
import {
  RESEARCH,
  formatDate,
  money,
  pricingSource,
  providerName,
  researchProvider,
  type PriceLine,
} from "@/lib/workbook-research";
import { pricingModelNote, PRICING_MODEL_CHECKED } from "@/lib/pricing-model-notes";
export { PRICING_MODEL_CHECKED };
import { SHORTLIST_VIEWS, type ShortlistMarketView } from "@/lib/shortlist-market-views";

export const MARKETPLACE_ORIGIN = "https://netify.co.uk";
export const MARKETPLACE_HOME = `${MARKETPLACE_ORIGIN}/marketplace/`;

export const SECTOR_FILTERS = [
  ["financial_services", "Financial services"],
  ["manufacturing", "Manufacturing"],
  ["retail_ecommerce", "Retail"],
] as const;

export type SectorFilter = (typeof SECTOR_FILTERS)[number][0];

const SATISFIES = new Set<CapabilityStatus>(["yes", "partial", "partner_integrated", "managed_service_dependent"]);

export type MarketplaceFilters = {
  sector: SectorFilter | "";
  region: RegionKey | "";
  cloud: CloudKey | "";
  size: OrgSizeKey | "";
};

export function marketplacePath(view: ShortlistMarketView, query?: URLSearchParams): string {
  const path = view === "all" ? "/marketplace/" : `/marketplace/${view}/`;
  const text = query?.toString();
  return text ? `${path}?${text}` : path;
}

export function marketplaceCanonical(view: ShortlistMarketView): string {
  return view === "all" ? MARKETPLACE_HOME : `${MARKETPLACE_ORIGIN}/marketplace/${view}/`;
}

const RESELL_BY_SLUG: Record<string, string> = {
  bt: "/resell/bt-business-services/",
  "bt-business": "/resell/bt-business-services/",
  "virgin-media-o2": "/resell/virgin-media-business/",
  "virgin-media-business": "/resell/virgin-media-business/",
};

export function resellHref(slug?: string, view?: ShortlistMarketView): string {
  const path = (slug && RESELL_BY_SLUG[slug]) || "/resell/sase/";
  const query = new URLSearchParams();
  if (slug) query.set("provider", slug);
  if (view && view !== "all") query.set("view", view);
  const text = query.toString();
  return text ? `${path}?${text}` : path;
}

export function writtenPriceHref(input: { provider?: string; name?: string; view: ShortlistMarketView }): string {
  const query = new URLSearchParams();
  query.set("view", input.view);
  if (input.provider) query.set("provider", input.provider);
  if (input.name) query.set("name", input.name);
  return `/contact/?${query.toString()}`;
}

export function readFilters(query: Record<string, string | string[] | undefined>): MarketplaceFilters {
  const one = (value: string | string[] | undefined) => (typeof value === "string" ? value : "");
  const sector = one(query.sector);
  const region = one(query.region);
  const cloud = one(query.cloud);
  const size = one(query.size);
  return {
    sector: SECTOR_FILTERS.some(([id]) => id === sector) ? (sector as SectorFilter) : "",
    region: (REGION_KEYS as readonly string[]).includes(region) ? (region as RegionKey) : "",
    cloud: (CLOUD_KEYS as readonly string[]).includes(cloud) ? (cloud as CloudKey) : "",
    size: (ORG_SIZE_KEYS as readonly string[]).includes(size) ? (size as OrgSizeKey) : "",
  };
}

export function filtersToQuery(filters: MarketplaceFilters): URLSearchParams {
  const query = new URLSearchParams();
  if (filters.sector) query.set("sector", filters.sector);
  if (filters.region) query.set("region", filters.region);
  if (filters.cloud) query.set("cloud", filters.cloud);
  if (filters.size) query.set("size", filters.size);
  return query;
}

function meets(status: CapabilityStatus | undefined): boolean {
  return status !== undefined && SATISFIES.has(status);
}

export function providerMatchesFilters(provider: ShortlistVendor, filters: MarketplaceFilters): boolean {
  if (filters.sector && !meets(provider.sectors[filters.sector])) return false;
  if (filters.region && !meets(provider.regions[filters.region])) return false;
  if (filters.cloud && !meets(provider.supported_clouds[filters.cloud])) return false;
  if (filters.size && !meets(provider.organisation_fit[filters.size])) return false;
  return true;
}

export const REGION_OPTIONS = REGION_KEYS.map((id) => [id, REGION_LABELS[id]] as const);
export const CLOUD_OPTIONS = CLOUD_KEYS.map((id) => [id, CLOUD_LABELS[id]] as const);
export const SIZE_OPTIONS = ORG_SIZE_KEYS.map((id) => [id, ORG_SIZE_LABELS[id]] as const);

export type PriceBand = "gbp_uk" | "usd" | "non_uk" | "historical" | "other";

export function priceBand(line: PriceLine): PriceBand {
  if (line.currency === "GBP" && !line.non_uk && !line.historical) return "gbp_uk";
  if (!line.historical && line.currency === "USD") return "usd";
  if (!line.historical && line.non_uk) return "non_uk";
  if (line.historical) return "historical";
  return "other";
}

export const PRICE_BAND_LABEL: Record<PriceBand, string> = {
  gbp_uk: "GBP, current UK prices",
  usd: "USD prices",
  non_uk: "Non-UK prices",
  historical: "Historical prices",
  other: "Other published lines",
};

const BAND_ORDER: PriceBand[] = ["gbp_uk", "usd", "non_uk", "historical", "other"];

export type PublishedPriceRow = {
  id: string;
  slug: string;
  provider: string;
  product: string;
  component: string;
  amountLabel: string;
  unit: string;
  observed: string;
  observedIso: string;
  sourceUrl: string;
  sourceTitle: string;
  band: PriceBand;
  bandLabel: string;
  tags: string[];
  currency: string;
  amount: number | null;
};

export function publishedPriceRows(slugs?: Set<string>): PublishedPriceRow[] {
  const rows = RESEARCH.price_lines
    .filter((line) => !slugs || slugs.has(line.slug))
    .map((line) => {
      const source = pricingSource(line.source_id);
      const band = priceBand(line);
      const tags = [
        line.currency === "USD" ? "USD" : null,
        line.non_uk ? "Non-UK" : null,
        line.historical ? "Historical" : null,
        band === "gbp_uk" ? "GBP, UK" : null,
      ].filter((tag): tag is string => Boolean(tag));
      const period = line.period && !/^other/i.test(line.period) ? ` / ${line.period.toLowerCase()}` : "";
      return {
        id: line.id,
        slug: line.slug,
        provider: providerName(line.slug),
        product: line.product ?? "Published price",
        component: line.component ?? "",
        amountLabel: money(line.amount, line.currency),
        unit: line.amount !== null && line.charge_unit ? `per ${line.charge_unit}${period}` : "",
        observed: formatDate(line.observed_date),
        observedIso: line.observed_date ?? "",
        sourceUrl: source?.url ?? "",
        sourceTitle: source?.title || source?.publisher || "Source",
        band,
        bandLabel: PRICE_BAND_LABEL[band],
        tags,
        currency: line.currency ?? "",
        amount: line.amount,
      };
    });
  return rows.sort((a, b) => BAND_ORDER.indexOf(a.band) - BAND_ORDER.indexOf(b.band) || a.provider.localeCompare(b.provider, "en-GB") || a.product.localeCompare(b.product, "en-GB"));
}

export function pricingModelNotesFor(slugs: string[]) {
  const seen = new Set<string>();
  const notes: { slug: string; provider: string; text: string; disclosed: boolean }[] = [];
  for (const slug of slugs) {
    const provider = researchProvider(slug);
    const workbookId = provider?.workbook_id ?? slug;
    if (seen.has(workbookId)) continue;
    seen.add(workbookId);
    const note = pricingModelNote(workbookId);
    notes.push({ slug, provider: providerName(slug), text: note.text, disclosed: note.disclosed });
  }
  notes.sort((a, b) => Number(b.disclosed) - Number(a.disclosed) || a.provider.localeCompare(b.provider, "en-GB"));
  return { checked: PRICING_MODEL_CHECKED, notes };
}

export function viewTitle(view: ShortlistMarketView): string {
  if (view === "all") return "SD-WAN and SASE providers, with published prices";
  return SHORTLIST_VIEWS[view].title;
}

export function viewDescription(view: ShortlistMarketView, count: number): string {
  if (view === "all") {
    return `${count} researched SD-WAN and SASE providers, with published list prices, sources and dates. GBP and current UK prices are listed first. List prices are not quotes.`;
  }
  return `${count} providers. ${SHORTLIST_VIEWS[view].answer} Published list prices for this view are shown with their source and observed date.`;
}

export const PRICE_WINDOW = `Observed ${formatDate(RESEARCH.evidence_window.pricing_observed_from)} to ${formatDate(RESEARCH.evidence_window.pricing_observed_to)}.`;
