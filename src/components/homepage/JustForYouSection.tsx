"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ProductCard } from "@/components/products/ProductCard";
import type { Product } from "@/types/product";

interface JustForYouSectionProps {
  /** Server-rendered first batch for "All" (HOME_BATCH + 1 rows). */
  initialProducts: Product[];
  categories: Array<{ slug: string; name: string }>;
}

// 12 cards on desktop (3 rows of 4), the first 8 on phones (4 rows of 2).
const DESKTOP_COUNT = 12;
const MOBILE_COUNT = 8;
const ALL = "all";

const pill =
  "flex h-11 shrink-0 items-center whitespace-nowrap rounded-full border px-5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2 focus-visible:ring-offset-background";

/**
 * Main product listing of the homepage. The category pills fetch the right
 * products from the server (not a filter over what is already loaded), so a
 * category with more products than the first batch still shows the correct ones.
 * Pills are real links to /collections/[slug], so they also work without JavaScript.
 */
export function JustForYouSection({ initialProducts, categories }: JustForYouSectionProps) {
  const [active, setActive] = useState<string>(ALL);
  // The category whose products are on screen. It trails `active` while a fetch is
  // in flight, so the old grid stays (dimmed) instead of collapsing.
  const [shownKey, setShownKey] = useState<string>(ALL);
  const [lists, setLists] = useState<Record<string, Product[]>>({ [ALL]: initialProducts });
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const inflight = useRef<AbortController | null>(null);
  // Bumped on every pill click; only the newest click may update the grid.
  const latestReq = useRef(0);
  const prefetched = useRef<Set<string>>(new Set());
  const listsRef = useRef(lists);
  listsRef.current = lists;

  useEffect(() => () => inflight.current?.abort(), []);

  /**
   * Products of one category. The category is in the path (a CDN may ignore the
   * query string) and the response must name the same category, so a response that
   * belongs to another pill can never end up in the grid.
   */
  async function load(slug: string, signal?: AbortSignal): Promise<Product[]> {
    const res = await fetch(`/api/home-products/${encodeURIComponent(slug)}`, { signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = (await res.json()) as { category?: string; products?: Product[] };
    if (json.category !== slug || !Array.isArray(json.products)) {
      throw new Error(`Response for "${json.category}" does not match "${slug}"`);
    }
    return json.products;
  }

  async function select(slug: string) {
    const req = ++latestReq.current;
    inflight.current?.abort();
    inflight.current = null;
    setFailed(false);
    setActive(slug);
    if (listsRef.current[slug]) {
      setShownKey(slug);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    inflight.current = controller;
    setLoading(true);
    try {
      const products = await load(slug, controller.signal);
      // Always keep the data under its own key; only show it if still the newest click.
      setLists((cur) => ({ ...cur, [slug]: products }));
      if (req !== latestReq.current || controller.signal.aborted) return;
      setShownKey(slug);
      setLoading(false);
    } catch (error) {
      if (req !== latestReq.current || (error as Error)?.name === "AbortError") return;
      setLoading(false);
      setFailed(true);
    }
  }

  // Warm the cache while the finger / pointer is on a pill. Never touches what is shown.
  function warm(slug: string) {
    if (listsRef.current[slug] || prefetched.current.has(slug)) return;
    prefetched.current.add(slug);
    load(slug)
      .then((products) => setLists((cur) => (cur[slug] ? cur : { ...cur, [slug]: products })))
      .catch(() => prefetched.current.delete(slug));
  }

  const activeCategory = categories.find((c) => c.slug === shownKey);
  const list = lists[shownKey] ?? [];
  const shown = list.slice(0, DESKTOP_COUNT);
  const viewAllHref = shownKey === ALL ? "/collections/all" : `/collections/${shownKey}`;
  const showMoreAlways = list.length > DESKTOP_COUNT;
  const showMoreMobileOnly = !showMoreAlways && list.length > MOBILE_COUNT;

  if (initialProducts.length === 0 && categories.length === 0) return null;

  const pillClass = (isActive: boolean) =>
    `${pill} ${
      isActive
        ? "border-foreground bg-foreground text-background"
        : "border-border bg-card text-foreground hover:bg-accent"
    }`;

  function onPillClick(e: React.MouseEvent, slug: string) {
    // Let ctrl/cmd/shift/middle clicks open the real page.
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    select(slug);
  }

  return (
    <section className="py-8 font-sans sm:py-12" aria-labelledby="just-for-you-title">
      <div className="container mx-auto px-4">
        <div className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-3 lg:grid-cols-[auto_1fr_auto]">
          <h2
            id="just-for-you-title"
            className="order-1 font-display text-3xl font-bold text-foreground sm:text-4xl"
          >
            Just For You
          </h2>

          <Link
            prefetch={false}
            href="/collections/all"
            className="order-2 inline-flex h-11 items-center gap-1 text-sm font-semibold text-foreground underline-offset-4 hover:underline lg:order-3"
          >
            All <ArrowRight size={16} aria-hidden />
          </Link>

          <nav
            aria-label="Filter products by category"
            className="order-3 col-span-2 -mx-4 lg:order-2 lg:col-span-1 lg:mx-0"
          >
            <ul className="flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] lg:justify-center lg:px-0 [&::-webkit-scrollbar]:hidden">
              <li className="shrink-0">
                <Link
                  href="/collections/all"
                  prefetch={false}
                  className={pillClass(active === ALL)}
                  aria-current={active === ALL ? "true" : undefined}
                  onClick={(e) => onPillClick(e, ALL)}
                >
                  All
                </Link>
              </li>
              {categories.map((c) => (
                <li key={c.slug} className="shrink-0">
                  <Link
                    href={`/collections/${c.slug}`}
                    prefetch={false}
                    className={pillClass(active === c.slug)}
                    aria-current={active === c.slug ? "true" : undefined}
                    onClick={(e) => onPillClick(e, c.slug)}
                    onMouseEnter={() => warm(c.slug)}
                    onTouchStart={() => warm(c.slug)}
                    onFocus={() => warm(c.slug)}
                  >
                    {c.name}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>

        <p className="sr-only" role="status" aria-live="polite">
          {loading
            ? "Loading products"
            : `Showing ${Math.min(list.length, DESKTOP_COUNT)} products${activeCategory ? ` in ${activeCategory.name}` : ""}`}
        </p>

        <div className="mt-6 min-h-[28rem] sm:mt-8" aria-busy={loading}>
          {failed ? (
            <div className="flex flex-col items-center rounded-2xl border border-border bg-card px-6 py-12 text-center">
              <p className="font-display text-lg font-bold text-foreground">Could not load products</p>
              <p className="mt-1 text-sm text-muted-foreground">Check your connection and try again.</p>
              <button
                type="button"
                onClick={() => select(active)}
                className="mt-5 h-11 rounded-full bg-foreground px-6 text-sm font-semibold text-background"
              >
                Try again
              </button>
            </div>
          ) : shown.length === 0 && !loading ? (
            <div className="flex flex-col items-center rounded-2xl border border-border bg-card px-6 py-12 text-center">
              <p className="font-display text-lg font-bold text-foreground">
                {activeCategory ? `Nothing in ${activeCategory.name} yet` : "No products yet"}
              </p>
              <p className="mt-1 text-sm text-muted-foreground">New styles are added often.</p>
              {shownKey !== ALL && (
                <button
                  type="button"
                  onClick={() => select(ALL)}
                  className="mt-5 h-11 rounded-full bg-foreground px-6 text-sm font-semibold text-background"
                >
                  See all products
                </button>
              )}
            </div>
          ) : (
            <div
              className={`grid grid-cols-2 gap-3 transition-opacity sm:gap-4 md:grid-cols-4 ${
                loading ? "opacity-50" : ""
              }`}
            >
              {shown.map((product, i) => (
                <div key={product.id} className={i >= MOBILE_COUNT ? "hidden md:block" : undefined}>
                  <ProductCard product={product} />
                </div>
              ))}
            </div>
          )}
        </div>

        {shownKey !== ALL && (showMoreAlways || showMoreMobileOnly) && !loading && (
          <div className={`mt-6 text-center ${showMoreMobileOnly ? "md:hidden" : ""}`}>
            <Link
              prefetch={false}
              href={viewAllHref}
              className="inline-flex h-11 items-center gap-1.5 text-sm font-semibold text-foreground underline underline-offset-4"
            >
              View all in {activeCategory?.name} <ArrowRight size={16} aria-hidden />
            </Link>
          </div>
        )}

        <div className="mt-10 flex justify-center">
          <Link
            prefetch={false}
            href="/collections/all"
            className="flex h-14 w-full max-w-md items-center justify-center gap-2 rounded-full bg-foreground px-8 text-base font-semibold text-background transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            Browse the full collection <ArrowRight size={20} aria-hidden />
          </Link>
        </div>
      </div>
    </section>
  );
}
