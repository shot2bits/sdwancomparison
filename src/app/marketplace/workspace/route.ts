import { platformWeb } from "@/lib/platform-web";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function asMarketplace(request: Request): Request {
  const url = new URL(request.url);
  url.pathname = url.pathname.replace(/\/workspace\/?$/, "/") || "/marketplace/";
  return new Request(url, request);
}

export function GET(request: Request) {
  return platformWeb(asMarketplace(request));
}

export function HEAD(request: Request) {
  return platformWeb(asMarketplace(request));
}
