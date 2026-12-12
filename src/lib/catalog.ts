import { Product } from "@/types/product";
import { supabasePublic } from "@/lib/supabase/public";
import { supabaseAdmin } from "@/lib/supabase";
import { isAllowedImageUrl, sanitizeImageUrl } from "@/lib/utils";
import { unstable_cache } from "next/cache";
import { normalizeCategory } from "@/lib/productInput";

// Catalog data layer (replaces src/lib/contentful.ts). Reads go through the
// anon, cookie-less client so ISR pages stay static. Every function logs and
// returns an empty value on error, so empty or unavailable tables never crash
// a page.

/**
 * How long public catalog data may be served from cache. Admin product/category
 * saves clear it at once (tags "products" / "categories"). The cached loaders
 * THROW on a database error, so a failed read is never stored; the exported
 * functions catch it and return an empty value.
 */
const CATALOG_TTL = 300;

// ---------------------------------------------------------------------------
// Row types (snake_case, as stored in supabase/migrations/001_catalog.sql)
// ---------------------------------------------------------------------------
export interface ProductRow {
  id: string;
  contentful_id: string | null;
  name: string;
  slug: string;
  price: number | string;
  original_price: number | string | null;
  main_image: string | null;
  gallery_images: string[] | null;
  category: string | null;
  subcategory: string | null;
  sizes: string[] | null;
  colors: string[] | null;
  color_swatches: Array<{ name: string; hex: string }> | null;
  short_description: string | null;
  long_description: string | null;
  sizing_and_fit: string | null;
  materials_and_care: string | null;
  stock: number;
  is_featured: boolean;
  display_on_homepage: boolean;
  is_hero?: boolean;
  hero_order?: number | null;
  hero_image_desktop?: string | null;
  hero_image_mobile?: string | null;
  rating: number | string | null;
  review_count: number | null;
  created_at: string;
  updated_at: string;
}

export interface FeaturedOffer {
  id: string;
  title: string;
  ctaButtonText: string;
  ctaLink: string;
  image: string;
}

export interface SocialPost {
  id: string;
  image: string;
  postLink: string;
}

export interface Lookbook {
  id: string;
  title: string;
  subtitle: string;
  ctaButtonText: string;
  ctaLink: string;
  backgroundImage: string;
}

// ---------------------------------------------------------------------------
// Mapping
// ---------------------------------------------------------------------------
export function toProduct(row: ProductRow): Product {
  const price = Number(row.price) || 0;
  const originalPrice =
    row.original_price != null && Number(row.original_price) > 0
      ? Number(row.original_price)
      : undefined;

  return {
    id: row.id,
    name: row.name || "Unnamed Product",
    slug: row.slug || "",
    price,
    originalPrice,
    images: {
      main: sanitizeImageUrl(row.main_image),
      gallery: (row.gallery_images ?? []).filter(
        (img): img is string => typeof img === "string" && isAllowedImageUrl(img)
      ),
    },
    category: row.category || "uncategorized",
    subcategory: row.subcategory || "",
    sizes: row.sizes ?? [],
    colors: row.colors ?? [],
    colorSwatches: row.color_swatches ?? [],
    shortDescription: row.short_description || "",
    longDescription: row.long_description || "",
    sizingAndFit: row.sizing_and_fit || "",
    materialsAndCare: row.materials_and_care || "",
    stock: row.stock ?? 0,
    isFeatured: row.is_featured ?? false,
    displayOnHomepage: row.display_on_homepage ?? false,
    isHero: row.is_hero ?? false,
    heroOrder: row.hero_order ?? undefined,
    heroImageDesktop: row.hero_image_desktop || undefined,
    heroImageMobile: row.hero_image_mobile || undefined,
    rating: Number(row.rating) || 0,
    reviewCount: row.review_count ?? 0,
    salePercentage:
      originalPrice && price
        ? Math.round(((originalPrice - price) / originalPrice) * 100)
        : undefined,
  };
}

function toOffer(row: any): FeaturedOffer {
  return {
    id: row.id,
    title: row.title || "",
    ctaButtonText: row.cta_button_text || "",
    ctaLink: row.cta_link || "",
    image: sanitizeImageUrl(row.image),
  };
}

function toSocialPost(row: any): SocialPost {
  return {
    id: row.id,
    image: sanitizeImageUrl(row.image),
    postLink: row.post_link || "",
  };
}

function toLookbook(row: any): Lookbook {
  return {
    id: row.id,
    title: row.title || "",
    subtitle: row.subtitle || "",
    ctaButtonText: row.cta_button_text || "",
    ctaLink: row.cta_link || "",
    // Empty string when the stored URL is not an allowed image host.
    backgroundImage: isAllowedImageUrl(row.background_image) ? row.background_image.trim() : "",
  };
}

// ---------------------------------------------------------------------------
// Products
// ---------------------------------------------------------------------------
async function selectProducts(
  build: (q: ReturnType<ReturnType<typeof supabasePublic.from>["select"]>) => any,
  label: string
): Promise<Product[]> {
  try {
    const { data, error } = await build(supabasePublic.from("products").select("*"));
    if (error) throw error;
    return ((data ?? []) as ProductRow[]).map(toProduct);
  } catch (error) {
    console.error(`Error fetching products (${label}):`, error);
    return [];
  }
}

export async function getFeaturedProducts(): Promise<Product[]> {
  return selectProducts(
    (q) => q.eq("is_featured", true).order("created_at", { ascending: false }).limit(8),
    "featured"
  );
}

export interface HeroSlide {
  id: string;
  /** Used as the banner's alt text. */
  name: string;
  slug: string;
  desktopImage: string;
  /** Falls back to the desktop banner on small screens when null. */
  mobileImage: string | null;
}

const isRemoteImage = (u?: string | null): u is string =>
  !!u && isAllowedImageUrl(u) && !u.trim().startsWith("/");

/**
 * Homepage hero: ONLY products flagged is_hero that have a desktop banner,
 * are in stock, ordered by hero_order. Empty => the page shows a plain brand
 * panel. Also empty (never an error) if the hero migration has not been run.
 */
export async function getHeroProducts(limit = 5): Promise<HeroSlide[]> {
  try {
    const { data, error } = await supabasePublic
      .from("products")
      .select("id, name, slug, stock, hero_order, hero_image_desktop, hero_image_mobile, created_at")
      .eq("is_hero", true)
      .not("hero_image_desktop", "is", null)
      .gt("stock", 0)
      .order("hero_order", { ascending: true, nullsFirst: false })
      .order("created_at", { ascending: false })
      .limit(limit * 2);
    if (error) throw error;

    const slides: HeroSlide[] = [];
    for (const row of (data ?? []) as any[]) {
      if (!row.slug || !isRemoteImage(row.hero_image_desktop)) continue;
      slides.push({
        id: row.id,
        name: row.name || "Product",
        slug: row.slug,
        desktopImage: row.hero_image_desktop.trim(),
        mobileImage: isRemoteImage(row.hero_image_mobile) ? row.hero_image_mobile.trim() : null,
      });
      if (slides.length >= limit) break;
    }
    return slides;
  } catch (error) {
    console.error("Error fetching hero products:", error);
    return [];
  }
}

/**
 * Featured strip: products with is_featured, in stock, newest first,
 * skipping ids already shown (e.g. hero products).
 */
export async function getFeaturedSectionProducts(
  excludeIds: string[] = [],
  limit = 12
): Promise<Product[]> {
  const rows = await selectProducts(
    (q) =>
      q
        .eq("is_featured", true)
        .gt("stock", 0)
        .order("created_at", { ascending: false })
        .limit(limit + 12),
    "featured section"
  );
  const skip = new Set(excludeIds);
  return rows.filter((p) => !skip.has(p.id) && isRemoteImage(p.images.main)).slice(0, limit);
}

export async function getProductBySlug(slug: string): Promise<Product | null> {
  try {
    const { data, error } = await supabasePublic
      .from("products")
      .select("*")
      .eq("slug", slug)
      .maybeSingle();
    if (error) throw error;
    return data ? toProduct(data as ProductRow) : null;
  } catch (error) {
    console.error(`Error fetching product by slug ${slug}:`, error);
    return null;
  }
}

/**
 * Product page (ISR). Tagged "products" so an admin save refreshes it at once.
 * Unlike getProductBySlug it THROWS on a database error: the page then keeps its
 * last good version instead of caching a "not found".
 */
export const getProductForPage = unstable_cache(
  async (slug: string): Promise<Product | null> => {
    const { data, error } = await supabasePublic
      .from("products")
      .select("*")
      .eq("slug", slug)
      .maybeSingle();
    if (error) throw error;
    return data ? toProduct(data as ProductRow) : null;
  },
  ["product-page-v1"],
  { revalidate: CATALOG_TTL, tags: ["products"] }
);

export async function getAllProducts(): Promise<Product[]> {
  return selectProducts((q) => q.order("created_at", { ascending: false }), "all");
}

/** Only what the admin products list renders (no descriptions, galleries or variants). */
export interface AdminProductListRow {
  id: string;
  name: string;
  slug: string;
  category: string | null;
  price: number;
  originalPrice?: number;
  stock: number;
  isFeatured: boolean;
  isHero: boolean;
  heroImageDesktop?: string;
  images: { main: string };
}

/** Slim, newest-first product list for /admin/products. */
export async function getAdminProductList(): Promise<{ products: AdminProductListRow[]; error: string | null }> {
  const { data, error } = await supabasePublic
    .from("products")
    .select("id, name, slug, category, price, original_price, stock, is_featured, is_hero, hero_image_desktop, main_image")
    .order("created_at", { ascending: false });
  if (error || !data) {
    console.error("getAdminProductList failed:", error?.message);
    return { products: [], error: "Failed to load products" };
  }
  return {
    error: null,
    products: data.map((row) => ({
      id: row.id,
      name: row.name,
      slug: row.slug,
      category: row.category,
      price: Number(row.price),
      originalPrice: row.original_price == null ? undefined : Number(row.original_price),
      stock: row.stock,
      isFeatured: row.is_featured ?? false,
      isHero: row.is_hero ?? false,
      heroImageDesktop: row.hero_image_desktop || undefined,
      images: { main: row.main_image ?? "" },
    })),
  };
}

/** Number of products (head/count query: no rows are transferred). 0 on error. */
export async function getProductCount(): Promise<number> {
  const { count, error } = await supabasePublic
    .from("products")
    .select("id", { count: "exact", head: true });
  if (error) {
    console.error("getProductCount failed:", error.message);
    return 0;
  }
  return count ?? 0;
}

/** Escape LIKE/ILIKE wildcards (% _ \) so user input matches literally. */
function escapeLike(input: string): string {
  return input.replace(/[\\%_]/g, (c) => `\\${c}`);
}

export async function searchProducts(query: string): Promise<Product[]> {
  // Remove characters that are syntax in PostgREST's .or() filter string
  // (comma, parentheses, quotes, asterisk), then escape LIKE wildcards.
  const cleaned = query.replace(/[,()"*]/g, " ").trim().slice(0, 100);
  if (!cleaned) return [];
  const pattern = `%${escapeLike(cleaned)}%`;

  return selectProducts(
    (q) =>
      q
        .or(
          `name.ilike.${pattern},short_description.ilike.${pattern},category.ilike.${pattern}`
        )
        .order("created_at", { ascending: false })
        .limit(50),
    "search"
  );
}

/** Admin only: the flat DB row for the product edit form (no mapping). */
export async function getProductBySlugRow(slug: string): Promise<ProductRow | null> {
  try {
    const { data, error } = await supabaseAdmin
      .from("products")
      .select("*")
      .eq("slug", slug)
      .maybeSingle();
    if (error) throw error;
    return (data as ProductRow) ?? null;
  } catch (error) {
    console.error(`Error fetching product row by slug ${slug}:`, error);
    return null;
  }
}

// ---------------------------------------------------------------------------
// Categories
//
// Source of truth: public.categories (migration 005). While that table is missing
// or empty (migration not run yet) the list is derived from products.category so
// the storefront keeps working; `rawValues` then lists the stored spellings that
// belong to each derived category.
// ---------------------------------------------------------------------------
export interface Category {
  slug: string;
  name: string;
  sortOrder: number;
  isActive: boolean;
  /** Only set for derived categories: the raw products.category values to match. */
  rawValues?: string[];
}

function titleFromSlug(slug: string): string {
  return slug
    .split("-")
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

/** Group raw products.category values by their normalized key. */
function deriveCategories(rawCategories: Array<string | null>): Category[] {
  const groups = new Map<string, Set<string>>();
  for (const raw of rawCategories) {
    if (!raw) continue;
    const key = normalizeCategory(raw);
    if (!key) continue;
    if (!groups.has(key)) groups.set(key, new Set());
    groups.get(key)!.add(raw);
  }
  return Array.from(groups.entries())
    .map(([slug, raws]) => ({
      slug,
      name: titleFromSlug(slug),
      sortOrder: 0,
      isActive: true,
      rawValues: Array.from(raws),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

const loadCategories = unstable_cache(
  async (): Promise<Category[]> => {
    const { data, error } = await supabasePublic
      .from("categories")
      .select("slug, name, sort_order, is_active")
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true });
    if (!error && data && data.length > 0) {
      return data.map((r: any) => ({
        slug: r.slug,
        name: r.name,
        sortOrder: r.sort_order ?? 0,
        isActive: r.is_active ?? true,
      }));
    }
    // Table missing (error) or still empty: derive from the products.
    const { data: rows, error: prodError } = await supabasePublic.from("products").select("category");
    if (prodError) throw prodError;
    return deriveCategories((rows ?? []).map((r: { category: string | null }) => r.category));
  },
  ["categories-v1"],
  { revalidate: CATALOG_TTL, tags: ["categories"] }
);

export async function getAllCategories(): Promise<Category[]> {
  try {
    return await loadCategories();
  } catch (error) {
    console.error("Error fetching categories:", error);
    return [];
  }
}

export async function getActiveCategories(): Promise<Category[]> {
  return (await getAllCategories()).filter((c) => c.isActive);
}

export async function getCategoryBySlug(slug: string): Promise<Category | null> {
  return (await getAllCategories()).find((c) => c.slug === slug) ?? null;
}

export interface AdminCategory extends Category {
  productCount: number;
}

/**
 * Admin: categories with product counts. `tableReady` = the categories table
 * exists; `unlinked` = products whose category value is not a categories.slug yet
 * (migration 005b not run, or a stale value).
 */
export async function getAdminCategories(): Promise<{
  categories: AdminCategory[];
  tableReady: boolean;
  unlinked: number;
}> {
  const { data: prodRows } = await supabaseAdmin.from("products").select("category");
  const rawCategories = (prodRows ?? []).map((r: { category: string | null }) => r.category);
  try {
    const { data, error } = await supabaseAdmin
      .from("categories")
      .select("slug, name, sort_order, is_active")
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true });
    if (error) throw error;
    const counts = new Map<string, number>();
    let unlinked = 0;
    const slugs = new Set((data ?? []).map((r: any) => r.slug));
    for (const raw of rawCategories) {
      if (!raw) continue;
      if (slugs.has(raw)) counts.set(raw, (counts.get(raw) ?? 0) + 1);
      else unlinked += 1;
    }
    return {
      tableReady: true,
      unlinked,
      categories: (data ?? []).map((r: any) => ({
        slug: r.slug,
        name: r.name,
        sortOrder: r.sort_order ?? 0,
        isActive: r.is_active ?? true,
        productCount: counts.get(r.slug) ?? 0,
      })),
    };
  } catch {
    return { tableReady: false, unlinked: 0, categories: [] };
  }
}

/**
 * Categories offered in the product form (admin, uncached).
 * Table mode: the rows of public.categories. Fallback (table missing/empty):
 * distinct normalized values already on products.
 */
export async function getCategoryChoices(): Promise<{
  choices: Array<{ slug: string; name: string; isActive: boolean }>;
  tableMode: boolean;
}> {
  try {
    const { data, error } = await supabaseAdmin
      .from("categories")
      .select("slug, name, is_active")
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true });
    if (!error && data && data.length > 0) {
      return {
        tableMode: true,
        choices: data.map((r: any) => ({ slug: r.slug, name: r.name, isActive: r.is_active ?? true })),
      };
    }
    const { data: rows } = await supabaseAdmin.from("products").select("category");
    const derived = deriveCategories((rows ?? []).map((r: { category: string | null }) => r.category));
    return {
      tableMode: false,
      choices: derived.map((c) => ({ slug: c.slug, name: c.name, isActive: true })),
    };
  } catch (error) {
    console.error("Error fetching category choices:", error);
    return { tableMode: false, choices: [] };
  }
}

// ---------------------------------------------------------------------------
// Collection pages (server-side filtering) and homepage listing
// ---------------------------------------------------------------------------
export type CollectionSort = "newest" | "price-asc" | "price-desc";
export const COLLECTION_PAGE_SIZE = 24;

export interface CollectionQuery {
  /** "all" or a category slug. */
  slug: string;
  sort: CollectionSort;
  min: number | null;
  max: number | null;
  page: number;
}

function applyCategory(q: any, category: Category | null): any {
  if (!category) return q;
  const raws = category.rawValues && category.rawValues.length > 0 ? category.rawValues : [category.slug];
  return raws.length === 1 ? q.eq("category", raws[0]) : q.in("category", raws);
}

/** Category lookup for the cached loaders below: throws instead of "not found" on error. */
async function findCategory(slug: string): Promise<Category | null> {
  return (await loadCategories()).find((c) => c.slug === slug) ?? null;
}

const loadCollectionPage = unstable_cache(
  async (query: CollectionQuery): Promise<{ products: Product[]; total: number }> => {
    const category = query.slug === "all" ? null : await findCategory(query.slug);
    if (query.slug !== "all" && !category) return { products: [], total: 0 };

    let q: any = applyCategory(supabasePublic.from("products").select("*", { count: "exact" }), category);
    if (query.min !== null) q = q.gte("price", query.min);
    if (query.max !== null) q = q.lte("price", query.max);

    if (query.sort === "price-asc") q = q.order("price", { ascending: true });
    else if (query.sort === "price-desc") q = q.order("price", { ascending: false });
    q = q.order("created_at", { ascending: false });

    const from = (query.page - 1) * COLLECTION_PAGE_SIZE;
    const { data, count, error } = await q.range(from, from + COLLECTION_PAGE_SIZE - 1);
    if (error) throw error;
    return { products: ((data ?? []) as ProductRow[]).map(toProduct), total: count ?? 0 };
  },
  ["collection-page-v2"],
  { revalidate: CATALOG_TTL, tags: ["products", "categories"] }
);

export async function getCollectionPage(query: CollectionQuery): Promise<{ products: Product[]; total: number }> {
  try {
    return await loadCollectionPage(query);
  } catch (error) {
    console.error("Error fetching collection page:", error);
    return { products: [], total: 0 };
  }
}

export const HOME_BATCH = 12;

/**
 * Homepage "Just For You": newest in-stock products, optionally of one category.
 * Returns up to HOME_BATCH + 1 rows (the extra one only tells "there is more").
 * Long text fields are dropped: the cards do not use them.
 */
const loadHomeProducts = unstable_cache(
  async (slug: string | null): Promise<Product[]> => {
    const category = slug ? await findCategory(slug) : null;
    if (slug && !category) return [];
    const q: any = applyCategory(supabasePublic.from("products").select("*"), category)
      .gt("stock", 0)
      .order("created_at", { ascending: false })
      .limit(HOME_BATCH + 1);
    const { data, error } = await q;
    if (error) throw error;
    return ((data ?? []) as ProductRow[]).map(toProduct).map((p) => ({
      ...p,
      longDescription: "",
      sizingAndFit: "",
      materialsAndCare: "",
    }));
  },
  ["home-products-v1"],
  { revalidate: CATALOG_TTL, tags: ["products", "categories"] }
);

export async function getHomeProducts(slug: string | null): Promise<Product[]> {
  try {
    return await loadHomeProducts(slug);
  } catch (error) {
    console.error("Error fetching home products:", error);
    return [];
  }
}

// ---------------------------------------------------------------------------
// Featured offers
// ---------------------------------------------------------------------------
export async function getAllFeaturedOffers(): Promise<FeaturedOffer[]> {
  try {
    const { data, error } = await supabasePublic
      .from("featured_offers")
      .select("*")
      .order("created_at", { ascending: true });
    if (error) throw error;
    return (data ?? []).map(toOffer);
  } catch (error) {
    console.error("Error fetching featured offers:", error);
    return [];
  }
}

export async function getFeaturedOfferById(id: string): Promise<FeaturedOffer | null> {
  try {
    const { data, error } = await supabasePublic
      .from("featured_offers")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (error) throw error;
    return data ? toOffer(data) : null;
  } catch (error) {
    console.error(`Error fetching offer ${id}:`, error);
    return null;
  }
}

// ---------------------------------------------------------------------------
// Lookbook (single row)
// ---------------------------------------------------------------------------
export async function getLookbookData(): Promise<Lookbook | null> {
  try {
    const { data, error } = await supabasePublic
      .from("lookbook")
      .select("*")
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    return data ? toLookbook(data) : null;
  } catch (error) {
    console.error("Error fetching lookbook:", error);
    return null;
  }
}

// ---------------------------------------------------------------------------
// Social posts
// ---------------------------------------------------------------------------
export async function getAllSocialPosts(): Promise<SocialPost[]> {
  try {
    const { data, error } = await supabasePublic
      .from("social_posts")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) throw error;
    return (data ?? []).map(toSocialPost);
  } catch (error) {
    console.error("Error fetching social posts:", error);
    return [];
  }
}

export async function getSocialPostById(id: string): Promise<SocialPost | null> {
  try {
    const { data, error } = await supabasePublic
      .from("social_posts")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (error) throw error;
    return data ? toSocialPost(data) : null;
  } catch (error) {
    console.error(`Error fetching social post ${id}:`, error);
    return null;
  }
}
