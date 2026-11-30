import type { Metadata } from "next";
import MarketplaceReferencePage from "@/components/marketplace/MarketplaceReferencePage";
import { marketplaceCanonical, viewDescription, viewTitle } from "@/lib/marketplace-public";

export const dynamic = "force-dynamic";

const title = viewTitle("all");
const description = viewDescription("all", 30);

export const metadata: Metadata = {
  title: { absolute: `${title} | Netify` },
  description,
  alternates: { canonical: marketplaceCanonical("all") },
  openGraph: { title, description, url: marketplaceCanonical("all"), type: "website", locale: "en_GB" },
};

export default function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <MarketplaceReferencePage view="all" searchParams={searchParams} />;
}
