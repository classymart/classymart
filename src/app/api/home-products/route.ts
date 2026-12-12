import { NextResponse } from "next/server";
import { getHomeProducts } from "@/lib/catalog";

// LEGACY: only for browser tabs still running the old bundle. New code uses
// /api/home-products/[category]. This one must NOT be shared-cached: the Netlify
// CDN ignores the query string, so every ?category= would get the same cached body.
// The data itself is still cached server-side (300 s, tagged).
export const dynamic = "force-dynamic";

const SLUG_RE = /^[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*$/u;

export async function GET(request: Request) {
  const raw = new URL(request.url).searchParams.get("category");

  let slug: string | null = null;
  if (raw !== null && raw !== "" && raw !== "all") {
    if (raw.length > 60 || !SLUG_RE.test(raw)) {
      return NextResponse.json({ error: "Invalid category" }, { status: 400 });
    }
    slug = raw;
  }

  const products = await getHomeProducts(slug);
  return NextResponse.json(
    { category: slug ?? "all", products },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}
