import { Product } from "@/types/product";
import { supabasePublic } from "@/lib/supabase/public";
import { supabaseAdmin } from "@/lib/supabase";
import { isAllowedImageUrl, sanitizeImageUrl } from "@/lib/utils";

// Catalog data layer (replaces src/lib/contentful.ts). Reads go through the
// anon, cookie-less client so ISR pages stay static. Every function logs and
// returns an empty value on error, so empty or unavailable tables never crash
// a page.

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
function toProduct(row: ProductRow): Product {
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

/** Newest in-stock products, skipping ids already shown higher on the page. */
export async function getNewArrivalsProducts(
  excludeIds: string[] = [],
  limit = 8
): Promise<Product[]> {
  const rows = await selectProducts(
    (q) =>
      q
        .gt("stock", 0)
        .order("created_at", { ascending: false })
        .limit(limit + 24),
    "new arrivals"
  );
  const skip = new Set(excludeIds);
  return rows.filter((p) => !skip.has(p.id) && isRemoteImage(p.images.main)).slice(0, limit);
}

export async function getJustForYouProducts(): Promise<Product[]> {
  return selectProducts(
    (q) => q.eq("display_on_homepage", true).order("created_at", { ascending: false }),
    "just for you"
  );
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

export async function getAllProducts(): Promise<Product[]> {
  return selectProducts((q) => q.order("created_at", { ascending: false }), "all");
}

export async function getProductsByCollection(collectionHandle: string): Promise<Product[]> {
  const handle = collectionHandle.toLowerCase();
  return selectProducts((q) => {
    const ordered = q.order("created_at", { ascending: false });
    // Escape LIKE wildcards so the handle is matched literally (case-insensitive).
    return handle === "all" ? ordered : ordered.ilike("category", escapeLike(handle));
  }, `collection ${handle}`);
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

export async function getAllCollections(): Promise<string[]> {
  const products = await getAllProducts();
  const categories = new Set<string>();
  products.forEach((p) => {
    if (p.category) categories.add(p.category.toLowerCase());
  });
  return Array.from(categories);
}

/** Distinct raw category values currently stored on products (admin form dropdown). */
export async function getCategoryList(): Promise<string[]> {
  try {
    const { data, error } = await supabaseAdmin.from("products").select("category");
    if (error) throw error;
    const set = new Set<string>();
    (data ?? []).forEach((r: { category: string | null }) => {
      if (r.category && r.category.trim()) set.add(r.category.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  } catch (error) {
    console.error("Error fetching category list:", error);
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
