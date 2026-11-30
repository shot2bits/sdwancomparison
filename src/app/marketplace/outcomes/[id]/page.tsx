import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { publicOutcome } from "@/lib/market-outcomes";
import MarketOutcomeView from "@/components/MarketOutcomeView";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  return {
    title: "Anonymous sourcing outcome | Netify Market Record",
    alternates: { canonical: `https://netify.co.uk/marketplace/outcomes/${id}/` },
  };
}

export default async function OutcomePage({ params }: { params: Promise<{ id: string }> }) {
  const record = await publicOutcome((await params).id);
  if (!record) notFound();
  return (
    <main className="mx-auto max-w-4xl px-6 py-12">
      <p>Netify Market Record</p>
      <h1 className="my-4 text-3xl font-semibold">Anonymous sourcing outcome</h1>
      <MarketOutcomeView record={record} />
      <p className="mt-5"><a className="underline" href="/marketplace/">Provider record and published prices</a></p>
    </main>
  );
}
