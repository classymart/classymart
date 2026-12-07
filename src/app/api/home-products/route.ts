import { NextResponse } from "next/server";
import { getHomeProducts } from "@/lib/catalog";

// Public, read-only. Used by the homepage "Just For You" category pills.
// The category must match an existing categories row (checked inside
// getHomeProducts); anything else returns an empty list. GET + Cache-Control
// so the CDN can cache it; the data itself is also cached (60 s, tagged).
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
    { products },
    { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" } }
  );
}
