import type { Metadata } from "next";
import { notFound } from "next/navigation";
import MarketplaceReferencePage from "@/components/marketplace/MarketplaceReferencePage";
import { marketplaceCanonical, viewDescription, viewTitle } from "@/lib/marketplace-public";
import { type ShortlistMarketView } from "@/lib/shortlist-market-views";

export const dynamic = "force-dynamic";

const NAMED = ["managed-sd-wan", "sd-wan-vendors", "sase-vendors"] as const;

function namedView(value: string): ShortlistMarketView | null {
  return (NAMED as readonly string[]).includes(value) ? (value as ShortlistMarketView) : null;
}

export function generateStaticParams() {
  return NAMED.map((view) => ({ view }));
}

export async function generateMetadata({ params }: { params: Promise<{ view: string }> }): Promise<Metadata> {
  const view = namedView((await params).view);
  if (!view) return {};
  const title = viewTitle(view);
  const description = viewDescription(view, 30);
  const canonical = marketplaceCanonical(view);
  return {
    title: { absolute: `${title} | Netify` },
    description,
    alternates: { canonical },
    openGraph: { title, description, url: canonical, type: "website", locale: "en_GB" },
  };
}

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ view: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const view = namedView((await params).view);
  if (!view) notFound();
  return <MarketplaceReferencePage view={view} searchParams={searchParams} />;
}
