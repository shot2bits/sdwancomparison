import { publishedPriceRows } from "@/lib/marketplace-public";

function cell(value: unknown): string {
  return `"${String(value ?? "").replaceAll('"', '""')}"`;
}

export function GET() {
  const headings = ["id", "provider_slug", "provider", "product", "component", "amount", "currency", "amount_label", "unit", "band", "labels", "observed_date", "source_url", "source_title"];
  const rows = publishedPriceRows().map((row) => [
    row.id, row.slug, row.provider, row.product, row.component, row.amount ?? "", row.currency, row.amountLabel, row.unit, row.band, row.tags.join(" | "), row.observedIso, row.sourceUrl, row.sourceTitle,
  ]);
  const body = [headings, ...rows].map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n";
  return new Response(body, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": 'inline; filename="netify-published-prices.csv"',
      "cache-control": "public, max-age=3600",
    },
  });
}
