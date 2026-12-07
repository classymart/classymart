import { absoluteUrl } from "@/lib/siteUrl";

export const SITE_NAME = "Classy Mart";
export const SITE_DESCRIPTION =
  "Classy Mart sells t-shirts, shirts, pants and panjabis online. Order, confirm by phone, and pay cash on delivery anywhere in Bangladesh.";
/** Site-wide default share image (src/app/opengraph-image.tsx). Pages that set their own openGraph must list it. */
export const DEFAULT_OG_IMAGE = [
  { url: "/opengraph-image", width: 1200, height: 630, alt: SITE_NAME },
];
export const DEFAULT_TWITTER_IMAGE = ["/twitter-image"];
export const INSTAGRAM_URL = "https://www.instagram.com/classymart2024";

/** Trim to max chars on a word boundary, adding an ellipsis when cut. */
export function truncateAtWord(text: string, max = 160): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,.;:-]+$/, "")}…`;
}

/** Cloudinary image cropped to 1200x630 for social cards. Other URLs are returned unchanged. */
export function ogImageUrl(url: string | undefined | null): string | null {
  if (!url) return null;
  const marker = "/upload/";
  const i = url.indexOf(marker);
  if (!/^https?:\/\/res\.cloudinary\.com\//.test(url) || i === -1) return url;
  return `${url.slice(0, i + marker.length)}c_fill,g_auto,w_1200,h_630,f_jpg,q_auto/${url.slice(i + marker.length)}`;
}

export function organizationJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: SITE_NAME,
    url: absoluteUrl("/"),
    logo: absoluteUrl("/logo.png"),
    sameAs: [INSTAGRAM_URL],
  };
}

export function websiteJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: SITE_NAME,
    url: absoluteUrl("/"),
  };
}

export function breadcrumbJsonLd(items: Array<{ name: string; path: string }>) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: item.name,
      item: absoluteUrl(item.path),
    })),
  };
}

export function productJsonLd(p: {
  id: string;
  name: string;
  slug: string;
  description: string;
  price: number;
  stock: number;
  images: string[];
}) {
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: p.name,
    sku: p.id,
    url: absoluteUrl(`/products/${p.slug}`),
    ...(p.images.length ? { image: p.images.map(absoluteUrl) } : {}),
    ...(p.description ? { description: p.description } : {}),
    brand: { "@type": "Brand", name: SITE_NAME },
    offers: {
      "@type": "Offer",
      url: absoluteUrl(`/products/${p.slug}`),
      price: p.price.toFixed(2),
      priceCurrency: "BDT",
      itemCondition: "https://schema.org/NewCondition",
      availability: p.stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
    },
  };
}
