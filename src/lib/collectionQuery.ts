// Pure helpers for the collection page URL contract:
//   ?sort=price-asc&min=500&max=2000&size=M,L&page=2
// Every value is validated and clamped, so unknown or hostile input is ignored.

import type { CollectionSort } from "@/lib/catalog";

export const SORT_OPTIONS: Array<{ value: CollectionSort; label: string }> = [
  { value: "newest", label: "Newest" },
  { value: "price-asc", label: "Price: low to high" },
  { value: "price-desc", label: "Price: high to low" },
];

const MAX_PRICE = 10_000_000;
const MAX_PAGE = 500;
const MAX_SIZES = 12;

export interface ParsedCollectionQuery {
  sort: CollectionSort;
  min: number | null;
  max: number | null;
  sizes: string[];
  page: number;
}

type Raw = Record<string, string | string[] | undefined> | URLSearchParams;

function first(raw: Raw, key: string): string | undefined {
  if (raw instanceof URLSearchParams) return raw.get(key) ?? undefined;
  const v = raw[key];
  return Array.isArray(v) ? v[0] : v;
}

function parsePrice(value: string | undefined): number | null {
  if (!value || !/^\d{1,8}$/.test(value.trim())) return null;
  const n = Number(value.trim());
  return n >= 0 && n <= MAX_PRICE ? n : null;
}

export function parseCollectionQuery(raw: Raw): ParsedCollectionQuery {
  const sortRaw = first(raw, "sort");
  const sort: CollectionSort =
    sortRaw === "price-asc" || sortRaw === "price-desc" ? sortRaw : "newest";

  let min = parsePrice(first(raw, "min"));
  let max = parsePrice(first(raw, "max"));
  if (min !== null && max !== null && min > max) [min, max] = [max, min];

  const sizes = Array.from(
    new Set(
      (first(raw, "size") ?? "")
        .split(",")
        .map((s) => s.trim())
        .filter((s) => s.length > 0 && s.length <= 20)
    )
  ).slice(0, MAX_SIZES);

  const pageNum = Number(first(raw, "page"));
  const page = Number.isInteger(pageNum) && pageNum >= 1 ? Math.min(pageNum, MAX_PAGE) : 1;

  return { sort, min, max, sizes, page };
}

/** Query string for a parsed query (omits defaults). Returns "" or "?a=b". */
export function toQueryString(q: Partial<ParsedCollectionQuery>): string {
  const p = new URLSearchParams();
  if (q.sort && q.sort !== "newest") p.set("sort", q.sort);
  if (q.min !== null && q.min !== undefined) p.set("min", String(q.min));
  if (q.max !== null && q.max !== undefined) p.set("max", String(q.max));
  if (q.sizes && q.sizes.length > 0) p.set("size", q.sizes.join(","));
  if (q.page && q.page > 1) p.set("page", String(q.page));
  const s = p.toString();
  return s ? `?${s}` : "";
}

export function hasActiveFilters(q: ParsedCollectionQuery): boolean {
  return q.min !== null || q.max !== null || q.sizes.length > 0;
}

export function formatPriceRange(min: number | null, max: number | null): string {
  const f = (n: number) => `৳${n.toLocaleString("en-US")}`;
  if (min !== null && max !== null) return `${f(min)} – ${f(max)}`;
  if (min !== null) return `Over ${f(min)}`;
  if (max !== null) return `Under ${f(max)}`;
  return "";
}
