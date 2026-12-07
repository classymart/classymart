// Single source for the public site URL. Used by metadataBase, canonical URLs,
// sitemap, robots and JSON-LD.
//
// Reads NEXT_PUBLIC_SITE_URL (referenced literally so Next inlines it at build
// time; changing it needs a rebuild). Missing or invalid: production falls back
// to the real domain with a warning, development uses localhost.

const PRODUCTION_FALLBACK = "https://classymart2024.com";

function resolveSiteUrl(): string {
  const raw = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (raw) {
    try {
      const url = new URL(raw);
      if (url.protocol === "http:" || url.protocol === "https:") {
        return url.origin;
      }
    } catch {
      // fall through to the warning below
    }
    console.warn("NEXT_PUBLIC_SITE_URL is not a valid http(s) URL; using the default.");
  } else if (process.env.NODE_ENV === "production") {
    console.warn("NEXT_PUBLIC_SITE_URL is not set; using the default production URL.");
  }
  return process.env.NODE_ENV === "production" ? PRODUCTION_FALLBACK : "http://localhost:3000";
}

export const SITE_URL = resolveSiteUrl();

/** Absolute URL for a site path ("/products/x"). Already-absolute URLs pass through. */
export function absoluteUrl(path = "/"): string {
  if (/^https?:\/\//i.test(path)) return path;
  return `${SITE_URL}${path.startsWith("/") ? path : `/${path}`}`;
}
