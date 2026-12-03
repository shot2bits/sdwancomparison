/** Curated natural pairings for the static /compare/[pair] pages. */

export type ComparePair = { slug: string; a: string; b: string };

function pair(a: string, b: string): ComparePair {
  return { slug: `${a}-vs-${b}`, a, b };
}

export const COMPARE_PAIRS: ComparePair[] = [
  // Single-vendor SASE rivalries
  pair("cato-networks", "zscaler"),
  pair("cato-networks", "fortinet"),
  pair("cato-networks", "versa-networks"),
  pair("cato-networks", "aryaka"),
  pair("cato-networks", "palo-alto-networks"),
  // SSE leaders
  pair("zscaler", "netskope"),
  pair("zscaler", "palo-alto-networks"),
  pair("zscaler", "cloudflare-one"),
  pair("netskope", "palo-alto-networks"),
  pair("netskope", "cloudflare-one"),
  // Security platform rivalries
  pair("fortinet", "cisco"),
  pair("fortinet", "palo-alto-networks"),
  pair("fortinet", "check-point"),
  pair("fortinet", "versa-networks"),
  // Network heritage
  pair("cisco", "juniper-networks"),
  pair("cisco", "hpe-aruba"),
  // hpe-aruba-vs-arista-velocloud 301s to arista-velocloud-vs-cisco on netify.co.uk.
  pair("arista-velocloud", "cisco"),
  // Managed providers
  pair("bt-business", "vodafone-business"),
  pair("bt-business", "verizon-business"),
  pair("orange-business", "ntt"),
  pair("gtt", "colt-technology-services"),
  // Wireless-first cradlepoint-ericsson vs peplink was listed here, but
  // neither vendor is in the published shortlist dataset, so the page
  // 404'd while the sitemap and related-pair links still pointed at it.
];

export function getComparePair(slug: string): ComparePair | undefined {
  return COMPARE_PAIRS.find((p) => p.slug === slug);
}

/** Every curated head-to-head involving the supplier (profile edge rule:
 *  a comparison is always reachable from both of its participants). */
export function getPairsFor(vendorSlug: string): ComparePair[] {
  return COMPARE_PAIRS.filter((p) => p.a === vendorSlug || p.b === vendorSlug);
}

/** Related pairs for a compare page: shared-participant pairs first, then
 *  the rest in curated order. Deterministic. */
export function getRelatedPairs(pairSlug: string, limit = 12): ComparePair[] {
  const cp = getComparePair(pairSlug);
  const rest = COMPARE_PAIRS.filter((p) => p.slug !== pairSlug);
  if (!cp) return rest.slice(0, limit);
  const shares = (p: ComparePair) =>
    p.a === cp.a || p.a === cp.b || p.b === cp.a || p.b === cp.b;
  return [...rest.filter(shares), ...rest.filter((p) => !shares(p))].slice(0, limit);
}
