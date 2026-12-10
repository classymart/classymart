import { NextResponse } from "next/server";
import { getHomeProducts } from "@/lib/catalog";

// Public, read-only. Used by the homepage "Just For You" category pills:
//   GET /api/home-products/{category}   ("all" = every category)
// The category is in the PATH, not the query string, on purpose: the Netlify CDN
// keys its cache by path and ignores the query string, so ?category=X made every
// category share one cached response. The body echoes the category so the client
// can reject a response that belongs to another one.
export const dynamic = "force-dynamic";

const SLUG_RE = /^[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*$/u;

export async function GET(_request: Request, { params }: { params: { category: string } }) {
  let raw: string;
  try {
    raw = decodeURIComponent(params.category);
  } catch {
    return NextResponse.json({ error: "Invalid category" }, { status: 400 });
  }

  if (raw !== "all" && (raw.length > 60 || !SLUG_RE.test(raw))) {
    return NextResponse.json({ error: "Invalid category" }, { status: 400 });
  }

  const products = await getHomeProducts(raw === "all" ? null : raw);
  return NextResponse.json(
    { category: raw, products },
    { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" } }
  );
}
