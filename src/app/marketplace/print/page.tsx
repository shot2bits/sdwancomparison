import type { Metadata } from "next";
import MarketplaceReferencePage from "@/components/marketplace/MarketplaceReferencePage";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: { absolute: "Print: SD-WAN and SASE providers, with published prices | Netify" },
  robots: { index: false, follow: true },
  alternates: { canonical: "https://netify.co.uk/marketplace/print/" },
};

export default function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <MarketplaceReferencePage view="all" searchParams={searchParams} printable />;
}
