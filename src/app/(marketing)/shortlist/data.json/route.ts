import {SECTOR_PRIORITIES,SCENARIO_CHECKS} from '@/lib/sector-decision-config';
import {SECTOR_COMPARISON_INTRO,SECTOR_COMPARISON_VERSION,SECTOR_COMPARISON_EXAMPLE} from "@/lib/sector-comparison-config";
import btOverview from "@data/bt-harry-overview.json";
import buyerProfiles from "@data/shortlist-buyer-profiles.json";
import { approvedEditorialReview } from "@/lib/provider-editorial-review";
import { buyerDecisionGuide } from "@/lib/buyer-decision-guide";
import { RESEARCH_METRIC_METHOD } from "@/lib/research-metrics";
import { shortlistFaqs } from "@/lib/shortlist-faq";
import { shortlistEntity, bestFor, ukStatus } from "@/lib/shortlist-entity";
import {publicResponsePanel} from '@/lib/response-panel';
import {annotateResponsePanel,publicPanelMember} from '@/lib/response-panel-contract';
import { SOURCING_TARGET, SOURCING_DESCRIPTION, PUBLIC_SOURCING_TOOLS, COMMISSION_DESCRIPTION } from '@/lib/sourcing-contract';
import { publicEvidenceProviders, publicEvidenceOutput, PUBLIC_EVIDENCE_ORDER, PUBLIC_EVIDENCE_CONTRACT, PUBLIC_EVIDENCE_NOTICE } from "@/lib/public-provider-evidence";
import { UK_BUYING_SITUATIONS, PROVIDER_ROLE_GUIDE } from "@/lib/uk-shortlist";
import { FEATURES } from "@/lib/vendors";
import { SITE_URL } from "@/lib/structured-data";
import { RESEARCH } from "@/lib/workbook-research";
import { GOVERNED_SHORTLIST_CONTRACT_VERSION } from "@/lib/governed-provider-catalogue";
import { getLiveShortlistDataset, LIVE_SHORTLIST_CONTRACT_VERSION } from "@/lib/live-shortlist";
import { createHash } from "node:crypto";
import { publishedPriceRows, pricingModelNotesFor, MARKETPLACE_HOME, PRICING_MODEL_CHECKED } from "@/lib/marketplace-public";
import { buildShortlistMarketView, SHORTLIST_VIEW_CONTRACT_VERSION, SHORTLIST_VIEW_KEYS, SHORTLIST_VIEWS } from "@/lib/shortlist-market-views";

/**
 * JSON twin of /shortlist. Same content as the page, structured for machines.
 * AI agents can read the dataset and discover the callable tools here.
 */
export async function GET(request: Request) {
  const live = await getLiveShortlistDataset();
  const panel=await publicResponsePanel();
  const vendors = annotateResponsePanel(publicEvidenceProviders(live.vendors),panel);
  const entity = shortlistEntity(vendors);
  const lastModified = entity.reviewed_at;

  const generatedAt = new Date().toISOString();
  const payload = {
      page: MARKETPLACE_HOME,
      title: entity.h1,
      description: entity.count_sentence,
      publisher: "Netify Group Limited",
      workbook_research: { contract_version: RESEARCH.contract_version, dataset_version: RESEARCH.dataset_version, updated_date: RESEARCH.updated_date, evidence_window: RESEARCH.evidence_window, counts: RESEARCH.counts, publication_status: RESEARCH.publication_status, page: `${SITE_URL}/research/`, data: `${SITE_URL}/research/data.json`, list_prices: `${SITE_URL}/research/list-prices/` },
      sector_comparison: {introduction:SECTOR_COMPARISON_INTRO,worked_example:SECTOR_COMPARISON_EXAMPLE,version:SECTOR_COMPARISON_VERSION,sector_scenarios:SECTOR_PRIORITIES,scenario_capability_checks:SCENARIO_CHECKS,scenario_method:"Buying scenarios add advisory evidence checks and a supplier acceptance test. Feature evidence does not prove buyer-specific design or application suitability.", schema_url:`${SITE_URL}/api/sector-comparison/`, method:"POST", description:"Sector requirements, source-linked provider findings, Harry’s original buyer checklists with dated fact checks, and Word or Markdown decision packs. Research does not contact suppliers.", formats:["json","docx","markdown","research_json","research_archive"], full_research_appendix:"Set include_full_research to true for every published field and row of selected providers", brief_review_url:`${SITE_URL}/api/sector-comparison/review/`, export_requires:"Selected provider slugs and expected_revisions and expected_fingerprints from the comparison response"},
      buyer_profile_version: buyerProfiles.version,
      buyer_profiles_checked_at: buyerProfiles.checked_at,
      buyer_profiles: buyerProfiles.profiles.map(profile => profile.slug === btOverview.provider_slug ? { ...profile, original_overview: btOverview } : profile),
      license: "https://creativecommons.org/licenses/by/4.0/",
      contract_version: GOVERNED_SHORTLIST_CONTRACT_VERSION,
      market_view_contract_version: SHORTLIST_VIEW_CONTRACT_VERSION,
      source_contract_version: LIVE_SHORTLIST_CONTRACT_VERSION,
      provider_contract_version: live.providerContractVersion,
      runtime_provider_source: live.source,
      provider_dataset_versions: live.datasetVersions,
      provider_loaded_at: generatedAt,
      generated_at: generatedAt,
      last_reviewed: entity.reviewed_at,
      evidence: {
        research_completeness_method: RESEARCH_METRIC_METHOD,
        source_count_unit: "record references, not unique URLs",
        method:
          "Each public provider profile is a reviewed projection of the governed provider record. Capability states distinguish supported, partial, partner-delivered, unsupported, not-confirmed and requires-confirmation evidence.",
        sources_total: vendors.reduce((n, provider) => n + (provider.evidence_source_count ?? 0), 0),
      },
      buyer_decisions: buyerDecisionGuide(vendors),
      faqs: shortlistFaqs(vendors),
      uk_buyer_guidance: { situations: UK_BUYING_SITUATIONS, provider_roles: PROVIDER_ROLE_GUIDE, notice: "Buying guidance only. A situation does not certify coverage, filter providers or change evidence grades." },
      features: FEATURES,
      entity,
      vendors: vendors.map(v=>({...v,...bestFor(v),editorial:approvedEditorialReview(v),uk_status:ukStatus(v)})),
      governed_provider_profiles: vendors.map((provider) => ({
        comparison_slug: provider.slug,
        name: provider.name,
        provider_types: provider.category.split(" / "),
        summary: provider.shortlist_summary,
        reviewed_at: provider.last_verified,
        products: provider.product_focus?.split(", ") ?? [],
        evidence_source_count: provider.evidence_source_count ?? 0,
        url: provider.marketplace_url,
      })),
      public_evidence_contract: PUBLIC_EVIDENCE_CONTRACT,
      requires_publication: false,
      ordered_by: PUBLIC_EVIDENCE_ORDER,
      status_vocabulary: { not_confirmed: "Evidence has not been confirmed; not a negative grade." },
      notice: PUBLIC_EVIDENCE_NOTICE,
      market_views: Object.fromEntries(SHORTLIST_VIEW_KEYS.map((view) => [view, {
        ordered_by: PUBLIC_EVIDENCE_ORDER,
        label: SHORTLIST_VIEWS[view].label,
        title: SHORTLIST_VIEWS[view].title,
        answer: SHORTLIST_VIEWS[view].answer,
        url: view === "all" ? MARKETPLACE_HOME : `${MARKETPLACE_HOME}${view}/`,
        providers: buildShortlistMarketView(vendors, view).map(v=>({...v,...bestFor(v),editorial:approvedEditorialReview(v),uk_status:ukStatus(v)})),
      }])),
      service: {description:SOURCING_DESCRIPTION,commission:COMMISSION_DESCRIPTION, response_target:SOURCING_TARGET, response_panel:panel.map(publicPanelMember), research_requires_identity:false, supplier_disclosure_requires_recipient_consent:true},
      provider_catalogue_url: "https://netify.co.uk/marketplace/providers.json",
      published_prices: publishedPriceRows(),
      pricing_model_notes: pricingModelNotesFor(vendors.map((provider) => provider.slug)),
      pricing_model_checked: PRICING_MODEL_CHECKED,
      market_record:`${MARKETPLACE_HOME}market-record.json`,
      interactiveSurfaces: [{id:'published-prices',kind:'reference',url:MARKETPLACE_HOME,description:'Published list prices and the provider record.'}, {id:'mcp-server',kind:'mcp',url:`${SITE_URL}/api/mcp/`,tools:PUBLIC_SOURCING_TOOLS,description:'Open research tools. Supplier disclosure requires confirmed buyer identity and recipient consent.'}],
      distributions: {
        json: `${MARKETPLACE_HOME}data.json`,
        csv: `${MARKETPLACE_HOME}data.csv`,
        prices_csv: `${MARKETPLACE_HOME}prices.csv`,
        provider_catalogue: "https://netify.co.uk/marketplace/providers.json",
      },
  };
  const body = JSON.stringify(publicEvidenceOutput(payload));
  const etag = `"${createHash("sha256").update(body).digest("hex")}"`;
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Last-Modified": new Date(lastModified).toUTCString(),
    ETag: etag,
    "Cache-Control": "no-store",
  };
  if (request.headers.get("if-none-match") === etag) return new Response(null, { status: 304, headers });
  return new Response(body, { headers });
}
