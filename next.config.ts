import type { NextConfig } from "next";
import { withBotId } from "botid/next/config";

const nextConfig: NextConfig = {
  // This app is served under netify.co.uk/sase/* via a rewrite from the main
  // site. basePath makes every route and asset resolve under /sase, so the
  // rewrite serves correct links and static files. Set NEXT_PUBLIC_SITE_URL
  // to https://netify.co.uk/sase in Vercel so canonicals, the sitemap, the
  // magic-link sign-in and structured data all use the new home.
  /* THE BUILD STAMP (Robert, 20 Aug 2026: "include a version number on
     the page so I can see whether the page is cached or not").

     `env` values are INLINED at build time, which is exactly the property
     needed: a cached page keeps the stamp of the build that produced it,
     so a stale page is visibly stale. A request-time value (a header, a
     runtime clock) would read fresh on months-old HTML and prove nothing.

     Git deployments provide VERCEL_GIT_COMMIT_SHA; CLI releases pass the
     verified commit as NETIFY_BUILD_SHA. Locally
     there is no build to identify and nothing is cached, so "dev" is the
     honest answer rather than a fabricated hash. */
  env: {
    NEXT_PUBLIC_BUILD_SHA: process.env.VERCEL_GIT_COMMIT_SHA || process.env.NETIFY_BUILD_SHA || "dev",
    NEXT_PUBLIC_BUILD_TIME: process.env.NETIFY_BUILD_TIME || "",
  },
  basePath: "/sase",
  // Keep pdf-parse outside the webpack server bundle. Its PDF.js worker and
  // native canvas binary are sibling runtime files; bundling only the JS entry
  // made valid PDF uploads fail on Vercel because that worker disappeared.
  serverExternalPackages: ["pdf-parse", "@napi-rs/canvas"],
  outputFileTracingIncludes: {
    "/marketplace{,/**}": ["./preview/context-space/**/*", "./data/**/*"],
    "/api/context-preview/**": ["./preview/context-space/**/*", "./data/**/*"],
    "/api/workspace/ingest-file": [
      "./node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs",
      "./node_modules/@napi-rs/canvas/**/*",
      "./node_modules/@napi-rs/canvas-linux-x64-gnu/**/*",
    ],
  },
  // Match the main netify.co.uk site (trailingSlash: true) so generated links,
  // the sitemap and canonicals all carry trailing slashes: /sase/<path>/.
  trailingSlash: true,
  // CRITICAL for the proxy: the main site rewrites netify.co.uk/sase/<path>/ to
  // this app, but Next forwards the path WITHOUT the trailing slash (it lands in
  // :path*). With trailingSlash:true this app would 308 /sase/<path> ->
  // /sase/<path>/, and because that redirect is relative it bounces back onto
  // netify.co.uk, re-enters the rewrite and loops until Vercel returns 503.
  // skipTrailingSlashRedirect disables that automatic 308 so the slash-less
  // proxied request is served 200 directly. The public URL still always carries
  // the slash (the parent site enforces it), so there is no duplicate exposure.
  skipTrailingSlashRedirect: true,
  // Vercel injects `X-Robots-Tag: noindex` on *.vercel.app hosts (its
  // deployment-URL anti-indexing measure). The main site's /sase/* rewrite
  // targets sasecomparison-netifymarketplace.vercel.app, so that header was
  // leaking through the proxy and noindexing EVERY page under
  // netify.co.uk/sase/* (found via Screaming Frog, 2026-07-02). Setting our
  // own X-Robots-Tag stops the platform injection. Pages that must stay out
  // of the index (opportunity rooms, admin, auth) set meta robots noindex,
  // which still wins: crawlers honour the most restrictive signal.
  // Duplicate-content exposure on the raw .vercel.app host is handled by the
  // canonicals, which all point at https://netify.co.uk/sase/*.
  async headers() {
    return [
      { source: "/api/:path*", headers: [{ key: "Cache-Control", value: "private, no-store" }] },
      ...["/home/:path*", "/studio-preview/:path*"].map(source=>({source,headers:[{key:"Access-Control-Allow-Origin",value:"https://netify.co.uk"}]})),
      { source: "/shortlist/:path*", headers: [{ key: "Cache-Control", value: "no-store" }] },
      { source: "/best/:path*", headers: [{ key: "Cache-Control", value: "no-store" }] },
      { source: "/alternatives/:path*", headers: [{ key: "Cache-Control", value: "no-store" }] },
      {
        source: "/:path*",
        headers: [
          {key:"X-Content-Type-Options",value:"nosniff"},
          {key:"X-Frame-Options",value:"SAMEORIGIN"},
          {key:"Referrer-Policy",value:"strict-origin-when-cross-origin"},
          {key:"Permissions-Policy",value:"camera=(), microphone=(), geolocation=()"},
          {key:"Content-Security-Policy",value:"frame-ancestors 'self'; object-src 'none'; base-uri 'self'"},
          { key: "X-Robots-Tag", value: process.env.VERCEL_ENV === "production" ? "index, follow" : "noindex, nofollow" }],
      },
    ];
  },
  async rewrites() {
    const workspaceQuery = ["core", "qa", "workspace", "cap"].flatMap((key) => [
      { source: "/marketplace", has: [{ type: "query" as const, key }], destination: "/marketplace/workspace" },
      { source: "/marketplace/", has: [{ type: "query" as const, key }], destination: "/marketplace/workspace/" },
    ]);
    return { beforeFiles: workspaceQuery };
  },
  async redirects() {
    const marketplaceRedirects = [
      ["/sase", "/marketplace/"],
      ["/sase/", "/marketplace/"],
      ["/sase/shortlist", "/marketplace/"],
      ["/sase/shortlist/", "/marketplace/"],
      ["/sase/shortlist/managed-sd-wan", "/marketplace/managed-sd-wan/"],
      ["/sase/shortlist/managed-sd-wan/", "/marketplace/managed-sd-wan/"],
      ["/sase/shortlist/sd-wan-vendors", "/marketplace/sd-wan-vendors/"],
      ["/sase/shortlist/sd-wan-vendors/", "/marketplace/sd-wan-vendors/"],
      ["/sase/shortlist/sase-vendors", "/marketplace/sase-vendors/"],
      ["/sase/shortlist/sase-vendors/", "/marketplace/sase-vendors/"],
      ["/sase/shortlist/print", "/marketplace/print/"],
      ["/sase/shortlist/print/", "/marketplace/print/"],
      ["/sase/shortlist/data.json", "/marketplace/data.json"],
      ["/sase/shortlist/data.json/", "/marketplace/data.json"],
      ["/sase/shortlist/data.csv", "/marketplace/data.csv"],
      ["/sase/shortlist/data.csv/", "/marketplace/data.csv"],
      ["/sase/shortlist/market-record.json", "/marketplace/market-record.json"],
      ["/sase/shortlist/market-record.json/", "/marketplace/market-record.json"],
      ["/sase/shortlist/cite.bib", "/marketplace/cite.bib"],
      ["/sase/shortlist/cite.bib/", "/marketplace/cite.bib"],
      ["/sase/shortlist/comparison-chart.png", "/marketplace/comparison-chart.png"],
      ["/sase/shortlist/comparison-chart.png/", "/marketplace/comparison-chart.png"],
    ].map(([source, destination]) => ({ source, destination, statusCode: 301 as const, basePath: false as const }));
    return [
      ...marketplaceRedirects,
      { source: "/sase/shortlist/outcomes/:id", destination: "/marketplace/outcomes/:id/", statusCode: 301, basePath: false },
      { source: "/sase/shortlist/outcomes/:id/", destination: "/marketplace/outcomes/:id/", statusCode: 301, basePath: false },
      // Phase A briefly published /connect/. The single connector page is /connector/.
      { source: "/connect", destination: "/connector/", permanent: true },
      { source: "/connect/", destination: "/connector/", permanent: true },
      // The old shortlist subdomain is present in Bing AI citation data.
      // Give both slash variants a direct permanent hop to the exact
      // canonical URL before the generic subdomain retirement rule.
      {
        source: "/shortlist",
        has: [{ type: "host", value: "sase.netify.co.uk" }],
        destination: "https://netify.co.uk/marketplace/",
        statusCode: 301,
        basePath: false,
      },
      {
        source: "/shortlist/",
        has: [{ type: "host", value: "sase.netify.co.uk" }],
        destination: "https://netify.co.uk/marketplace/",
        statusCode: 301,
        basePath: false,
      },
      // The retired subdomain's RFP builder entry (sase.netify.co.uk/rfp-builder)
      // is still linked and cited. Send it straight to the canonical builder
      // page in ONE hop (3 Sep 2026). Without this rule it took two hops and a
      // homepage detour: generic subdomain rule to netify.co.uk/sase/rfp-builder,
      // then the One Door rule below to the apex root.
      {
        source: "/rfp-builder",
        has: [{ type: "host", value: "sase.netify.co.uk" }],
        destination: "https://netify.co.uk/sase-sd-wan-rfp-builder/",
        statusCode: 301,
        basePath: false,
      },
      {
        source: "/rfp-builder/",
        has: [{ type: "host", value: "sase.netify.co.uk" }],
        destination: "https://netify.co.uk/sase-sd-wan-rfp-builder/",
        statusCode: 301,
        basePath: false,
      },
      // Cited public research pages go directly to the final slash URL.
      ...["best", "compare", "vendors", "alternatives"].map((section) => ({
        source: `/${section}/:slug`,
        has: [{ type: "host" as const, value: "sase.netify.co.uk" }],
        destination: `https://netify.co.uk/sase/${section}/:slug/`,
        permanent: true,
        basePath: false as const,
      })),
      // Retire the sase.netify.co.uk subdomain: 301 every path on the old host
      // to the new canonical home under the main domain. Host-scoped so it only
      // fires on the subdomain, never on netify.co.uk/sase/*. basePath:false
      // because the incoming subdomain request has no /sase prefix yet.
      {
        source: "/:path*",
        has: [{ type: "host", value: "sase.netify.co.uk" }],
        destination: "https://netify.co.uk/sase/:path*",
        permanent: true,
        basePath: false,
      },
      // app.netify.co.uk (the retired Base44 RFP app) forwards entirely to the
      // agentic builder under the main domain.
      {
        source: "/:path*",
        has: [{ type: "host", value: "app.netify.co.uk" }],
        // Straight to the apex (23 Jul 2026: the wizard's entries 301 there
        // too, so pointing at /sase/rfp-builder/ would chain two hops).
        destination: "https://netify.co.uk/",
        permanent: true,
        basePath: false,
      },
      // ================================================================
      // One Door completes (Robert's verdict, 23 Jul 2026 night): the
      // standalone wizard's ENTRY surfaces 301 to the apex, where the
      // desk derives SoR, RFI and full RFP from one description. Known
      // ?sector= arrivals carry their blessed prefill sentence into ?q=
      // (verbatim parity with SECTOR_PREFILL in continuation/derive.ts;
      // sector rules stand before the generic entries so they match
      // first). The wizard's WORKING surfaces keep serving untouched:
      // /rfp-builder/[id] records, /rfp-builder/supplier responses,
      // sample-rfp and questions (both Continuation research surfaces).
      // ================================================================
      { source: "/rfp-builder/new", has: [{ type: "query", key: "sector", value: "healthcare" }], destination: "https://netify.co.uk/sase-sd-wan-rfp-builder/?q=We%20are%20a%20healthcare%20provider%20replacing%20legacy%20connectivity%20with%20managed%20SD-WAN%20and%20SASE.", statusCode: 301 },
      { source: "/rfp-builder/new/", has: [{ type: "query", key: "sector", value: "healthcare" }], destination: "https://netify.co.uk/sase-sd-wan-rfp-builder/?q=We%20are%20a%20healthcare%20provider%20replacing%20legacy%20connectivity%20with%20managed%20SD-WAN%20and%20SASE.", statusCode: 301 },
      { source: "/rfp-builder/new", has: [{ type: "query", key: "sector", value: "financial_services" }], destination: "https://netify.co.uk/sase-sd-wan-rfp-builder/?q=We%20are%20a%20financial%20services%20firm%20consolidating%20network%20and%20security%20into%20SASE.", statusCode: 301 },
      { source: "/rfp-builder/new/", has: [{ type: "query", key: "sector", value: "financial_services" }], destination: "https://netify.co.uk/sase-sd-wan-rfp-builder/?q=We%20are%20a%20financial%20services%20firm%20consolidating%20network%20and%20security%20into%20SASE.", statusCode: 301 },
      { source: "/rfp-builder/new", has: [{ type: "query", key: "sector", value: "retail_ecommerce" }], destination: "https://netify.co.uk/sase-sd-wan-rfp-builder/?q=We%20are%20a%20retailer%20needing%20a%20PCI%20DSS%20compliant%20network.", statusCode: 301 },
      { source: "/rfp-builder/new/", has: [{ type: "query", key: "sector", value: "retail_ecommerce" }], destination: "https://netify.co.uk/sase-sd-wan-rfp-builder/?q=We%20are%20a%20retailer%20needing%20a%20PCI%20DSS%20compliant%20network.", statusCode: 301 },
      { source: "/rfp-builder/new", has: [{ type: "query", key: "sector", value: "manufacturing" }], destination: "https://netify.co.uk/sase-sd-wan-rfp-builder/?q=We%20are%20a%20manufacturer%20securing%20IT%20and%20OT%20with%20managed%20SASE.", statusCode: 301 },
      { source: "/rfp-builder/new/", has: [{ type: "query", key: "sector", value: "manufacturing" }], destination: "https://netify.co.uk/sase-sd-wan-rfp-builder/?q=We%20are%20a%20manufacturer%20securing%20IT%20and%20OT%20with%20managed%20SASE.", statusCode: 301 },
      { source: "/rfp-builder/new", has: [{ type: "query", key: "sector", value: "energy_utilities" }], destination: "https://netify.co.uk/sase-sd-wan-rfp-builder/?q=We%20are%20an%20energy%20and%20utilities%20operator%20needing%20resilient%2C%20secure%20networking%20for%20remote%20and%20critical%20locations.", statusCode: 301 },
      { source: "/rfp-builder/new/", has: [{ type: "query", key: "sector", value: "energy_utilities" }], destination: "https://netify.co.uk/sase-sd-wan-rfp-builder/?q=We%20are%20an%20energy%20and%20utilities%20operator%20needing%20resilient%2C%20secure%20networking%20for%20remote%20and%20critical%20locations.", statusCode: 301 },
      { source: "/rfp-builder/new", has: [{ type: "query", key: "sector", value: "government_public_sector" }], destination: "https://netify.co.uk/sase-sd-wan-rfp-builder/?q=We%20are%20a%20public%20sector%20organisation%20buying%20SD-WAN%20and%20SASE%20with%20UK%20data%20residency.", statusCode: 301 },
      { source: "/rfp-builder/new/", has: [{ type: "query", key: "sector", value: "government_public_sector" }], destination: "https://netify.co.uk/sase-sd-wan-rfp-builder/?q=We%20are%20a%20public%20sector%20organisation%20buying%20SD-WAN%20and%20SASE%20with%20UK%20data%20residency.", statusCode: 301 },
      { source: "/rfp-builder/new", has: [{ type: "query", key: "sector", value: "education" }], destination: "https://netify.co.uk/sase-sd-wan-rfp-builder/?q=We%20are%20an%20education%20provider%20connecting%20campuses%20with%20managed%20SD-WAN.", statusCode: 301 },
      { source: "/rfp-builder/new/", has: [{ type: "query", key: "sector", value: "education" }], destination: "https://netify.co.uk/sase-sd-wan-rfp-builder/?q=We%20are%20an%20education%20provider%20connecting%20campuses%20with%20managed%20SD-WAN.", statusCode: 301 },
      { source: "/rfp-builder/new", has: [{ type: "query", key: "sector", value: "transport_logistics" }], destination: "https://netify.co.uk/sase-sd-wan-rfp-builder/?q=We%20are%20a%20transport%20and%20logistics%20operator%20connecting%20depots%20with%20resilient%20SD-WAN.", statusCode: 301 },
      { source: "/rfp-builder/new/", has: [{ type: "query", key: "sector", value: "transport_logistics" }], destination: "https://netify.co.uk/sase-sd-wan-rfp-builder/?q=We%20are%20a%20transport%20and%20logistics%20operator%20connecting%20depots%20with%20resilient%20SD-WAN.", statusCode: 301 },
      { source: "/rfp-builder/new", has: [{ type: "query", key: "sector", value: "professional_services" }], destination: "https://netify.co.uk/sase-sd-wan-rfp-builder/?q=We%20are%20a%20professional%20services%20firm%20consolidating%20security%20into%20SASE%20for%20hybrid%20work.", statusCode: 301 },
      { source: "/rfp-builder/new/", has: [{ type: "query", key: "sector", value: "professional_services" }], destination: "https://netify.co.uk/sase-sd-wan-rfp-builder/?q=We%20are%20a%20professional%20services%20firm%20consolidating%20security%20into%20SASE%20for%20hybrid%20work.", statusCode: 301 },
      { source: "/rfp-builder/new", has: [{ type: "query", key: "sector", value: "hospitality_leisure" }], destination: "https://netify.co.uk/sase-sd-wan-rfp-builder/?q=We%20are%20a%20hospitality%20operator%20needing%20managed%20SD-WAN%20across%20the%20estate.", statusCode: 301 },
      { source: "/rfp-builder/new/", has: [{ type: "query", key: "sector", value: "hospitality_leisure" }], destination: "https://netify.co.uk/sase-sd-wan-rfp-builder/?q=We%20are%20a%20hospitality%20operator%20needing%20managed%20SD-WAN%20across%20the%20estate.", statusCode: 301 },
      // /sase/rfp-builder/ is the builder's own former home and is still
      // cited by AI search. It goes to the canonical builder page, not the
      // apex root (3 Sep 2026): one permanent hop, no homepage detour.
      { source: "/rfp-builder", destination: "https://netify.co.uk/sase-sd-wan-rfp-builder/", statusCode: 301 },
      { source: "/rfp-builder/", destination: "https://netify.co.uk/sase-sd-wan-rfp-builder/", statusCode: 301 },
      { source: "/rfp-builder/new", destination: "https://netify.co.uk/", statusCode: 301 },
      { source: "/rfp-builder/new/", destination: "https://netify.co.uk/", statusCode: 301 },
      { source: "/rfp-builder/start", destination: "https://netify.co.uk/", statusCode: 301 },
      { source: "/rfp-builder/start/", destination: "https://netify.co.uk/", statusCode: 301 },
      // R1, Robert's delegation 24 Jul (Harry's evidence: the bare paths
      // still served the legacy wizard, and the account launchpad had been
      // routing brand-new signups into it). The landing and the bare /new
      // close; the ?sector= prefill rules above keep first claim, and the
      // working surfaces ([id] records, supplier, questions, sample-rfp)
      // keep serving untouched.
      // /sase/rfp-builder/ is the builder's own former home and is still
      // cited by AI search. It goes to the canonical builder page, not the
      // apex root (3 Sep 2026): one permanent hop, no homepage detour.
      { source: "/rfp-builder", destination: "https://netify.co.uk/sase-sd-wan-rfp-builder/", statusCode: 301 },
      { source: "/rfp-builder/", destination: "https://netify.co.uk/sase-sd-wan-rfp-builder/", statusCode: 301 },
      { source: "/rfp-builder/new", destination: "https://netify.co.uk/", statusCode: 301 },
      { source: "/rfp-builder/new/", destination: "https://netify.co.uk/", statusCode: 301 },
      { source: "/rfp-builder/sase", destination: "https://netify.co.uk/", statusCode: 301 },
      { source: "/rfp-builder/sase/", destination: "https://netify.co.uk/", statusCode: 301 },
      { source: "/rfp-builder/sd-wan", destination: "https://netify.co.uk/", statusCode: 301 },
      { source: "/rfp-builder/sd-wan/", destination: "https://netify.co.uk/", statusCode: 301 },
      { source: "/rfp-builder/sse", destination: "https://netify.co.uk/", statusCode: 301 },
      { source: "/rfp-builder/sse/", destination: "https://netify.co.uk/", statusCode: 301 },
      // /shortlist is the flagship for the head terms; the standalone
      // best-of pages for those queries were retired 12 June 2026.
      { source: "/sase/best/sd-wan-providers", destination: "/marketplace/", statusCode: 301, basePath: false },
      { source: "/sase/best/sd-wan-providers/", destination: "/marketplace/", statusCode: 301, basePath: false },
      { source: "/sase/best/sase-providers", destination: "/marketplace/", statusCode: 301, basePath: false },
      { source: "/sase/best/sase-providers/", destination: "/marketplace/", statusCode: 301, basePath: false },
      { source: "/sase/best/managed-sd-wan-providers", destination: "/marketplace/", statusCode: 301, basePath: false },
      { source: "/sase/best/managed-sd-wan-providers/", destination: "/marketplace/", statusCode: 301, basePath: false },
    ];
  },
};

export default withBotId(nextConfig);
