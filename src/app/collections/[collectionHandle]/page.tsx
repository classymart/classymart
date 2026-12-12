import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  COLLECTION_PAGE_SIZE,
  getActiveCategories,
  getCategoryBySlug,
  getCollectionPage,
} from "@/lib/catalog";
import {
  hasActiveFilters,
  parseCollectionQuery,
  toQueryString,
} from "@/lib/collectionQuery";
import { ProductGrid } from "@/components/collections/ProductGrid";
import { CollectionShell } from "@/components/collections/CollectionShell";
import { Pagination } from "@/components/collections/Pagination";
import { CategoryPillLinks } from "@/components/shared/CategoryPillLinks";
import { JsonLd } from "@/components/seo/JsonLd";
import { breadcrumbJsonLd, DEFAULT_OG_IMAGE, DEFAULT_TWITTER_IMAGE } from "@/lib/seo";

// This page reads searchParams, so it renders per request. The database reads
// inside getCollectionPage / getActiveCategories are cached
// (300 s, tagged), so repeated views do not hit Supabase every time.

type SearchParams = Record<string, string | string[] | undefined>;

interface CollectionPageProps {
  params: { collectionHandle: string };
  searchParams: SearchParams;
}

const DESCRIPTIONS: Record<string, string> = {
  all: "Browse our complete collection of premium men's clothing. From casual wear to formal attire, find everything you need at Classy Mart.",
  "t-shirts":
    "Discover our collection of men's t-shirts. Comfortable, stylish, and made with quality materials.",
  shirts:
    "Explore our exclusive range of men's shirts. From casual to formal, find the perfect shirt for any occasion.",
  pants: "Shop our collection of men's pants. Formal trousers, casual chinos, and comfortable everyday wear.",
  panjabis:
    "Traditional and modern panjabis for men. Perfect for festivals, weddings, and special occasions.",
};

async function resolveTitle(handle: string): Promise<{ name: string; known: boolean }> {
  if (handle === "all") return { name: "All Products", known: true };
  const category = await getCategoryBySlug(handle);
  if (!category || !category.isActive) return { name: "", known: false };
  return { name: category.name, known: true };
}

export async function generateMetadata({ params }: CollectionPageProps): Promise<Metadata> {
  const handle = params.collectionHandle;
  const { name, known } = await resolveTitle(handle);
  if (!known) return { title: "Collection not found", robots: { index: false } };

  const description =
    DESCRIPTIONS[handle] ??
    `Shop our exclusive collection of premium ${name.toLowerCase()} for men at Classy Mart. Online shopping in Bangladesh with cash on delivery.`;

  return {
    title: handle === "all" ? name : `${name} Collection`,
    description,
    openGraph: {
      title: name,
      description,
      siteName: "Classy Mart",
      locale: "en_BD",
      type: "website",
      images: DEFAULT_OG_IMAGE,
    },
    twitter: { card: "summary_large_image", title: name, description, images: DEFAULT_TWITTER_IMAGE },
    // ?sort / ?min / ?max / ?page variants (and old ?size links) all canonicalise to the clean
    // category URL. No noindex: canonical + noindex contradict each other.
    alternates: { canonical: `/collections/${handle}` },
  };
}

export default async function CollectionPage({ params, searchParams }: CollectionPageProps) {
  const handle = params.collectionHandle;
  const { name, known } = await resolveTitle(handle);
  if (!known) notFound();

  // Old links with ?size= still work: parseCollectionQuery ignores unknown params.
  const query = parseCollectionQuery(searchParams);
  const [{ products, total }, categories] = await Promise.all([
    getCollectionPage({ slug: handle, ...query }),
    getActiveCategories(),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / COLLECTION_PAGE_SIZE));
  const from = total === 0 ? 0 : (query.page - 1) * COLLECTION_PAGE_SIZE + 1;
  const to = Math.min(total, from + products.length - 1);
  const basePath = `/collections/${handle}`;
  // Keep sort and price when switching category.
  const pillSuffix = toQueryString({ sort: query.sort, min: query.min, max: query.max });

  return (
    <main className="min-h-screen bg-background font-sans">
      <JsonLd
        data={breadcrumbJsonLd([
          { name: "Home", path: "/" },
          ...(handle === "all" ? [] : [{ name: "All Products", path: "/collections/all" }]),
          { name: name, path: basePath },
        ])}
      />
      <div className="container mx-auto px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        <div className="-mx-4 mb-6 sm:mx-0">
          <CategoryPillLinks
            categories={categories}
            activeSlug={handle}
            includeAll
            querySuffix={pillSuffix}
            className="lg:[&_ul]:justify-start"
          />
        </div>

        <h1 className="mb-6 font-display text-3xl font-bold text-foreground sm:text-4xl lg:text-5xl">
          {name}
        </h1>

        <CollectionShell total={total} from={from} to={to}>
          {products.length > 0 ? (
            <ProductGrid products={products} />
          ) : (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-border bg-card px-6 py-16 text-center">
              <p className="font-display text-xl font-bold text-foreground">
                {hasActiveFilters(query) ? "No products match these filters" : "No products here yet"}
              </p>
              <p className="mt-2 max-w-sm text-sm text-muted-foreground">
                {hasActiveFilters(query)
                  ? "Try removing a filter or widening the price range."
                  : "New styles are added often. Check back soon or browse everything we have."}
              </p>
              <Link
                prefetch={false}
                href={hasActiveFilters(query) ? `${basePath}${toQueryString({ sort: query.sort })}` : "/collections/all"}
                className="mt-6 inline-flex h-12 items-center rounded-full bg-foreground px-7 text-sm font-semibold text-background"
              >
                {hasActiveFilters(query) ? "Clear all filters" : "Browse all products"}
              </Link>
            </div>
          )}
          <Pagination basePath={basePath} query={query} totalPages={totalPages} />
        </CollectionShell>
      </div>
    </main>
  );
}
