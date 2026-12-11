/**
 * Custom next/image loader (next.config.js `images.loaderFile`).
 *
 * Cloudinary images are resized by Cloudinary itself, so the browser loads them
 * straight from res.cloudinary.com and no /_next/image request goes through the
 * host's image CDN. Local files (/public, /_next/static) are returned unchanged.
 *
 * Widths are rounded up to the fixed set below so each image only ever has a few
 * derived versions on Cloudinary. Keep it in step with deviceSizes + imageSizes
 * in next.config.js.
 */
export const CLOUDINARY_WIDTHS = [128, 256, 384, 640, 828, 1200, 1920] as const;

const UPLOAD_MARKER = "/image/upload/";

// Cloudinary transformation parameter keys (w_400, c_fill, f_auto, ...).
const TRANSFORM_KEYS = new Set([
  "a", "ac", "af", "ar", "b", "bl", "bo", "br", "c", "co", "cs", "d", "dl", "dn", "dpr",
  "du", "e", "eo", "f", "fl", "fn", "fps", "g", "h", "if", "ki", "l", "o", "p", "pg",
  "q", "r", "so", "sp", "t", "u", "vc", "vs", "w", "x", "y", "z",
]);

const isVersion = (segment: string) => /^v\d+$/.test(segment);

const isTransformation = (segment: string) =>
  segment.length > 0 &&
  segment.split(",").every((part) => {
    const underscore = part.indexOf("_");
    return underscore > 0 && TRANSFORM_KEYS.has(part.slice(0, underscore));
  });

export const roundCloudinaryWidth = (width: number): number =>
  CLOUDINARY_WIDTHS.find((w) => w >= width) ?? CLOUDINARY_WIDTHS[CLOUDINARY_WIDTHS.length - 1];

/**
 * f_auto,q_auto,w_<width> URL for a res.cloudinary.com image. Any transformation
 * already in the URL is replaced, not stacked. Other URLs are returned unchanged.
 */
export const cloudinaryImageUrl = (src: string, width: number): string => {
  let url: URL;
  try {
    url = new URL(src);
  } catch {
    return src; // relative path: a local file
  }
  if (url.hostname !== "res.cloudinary.com") return src;

  const markerAt = url.pathname.indexOf(UPLOAD_MARKER);
  if (markerAt === -1) return src;

  const prefix = url.pathname.slice(0, markerAt + UPLOAD_MARKER.length);
  const segments = url.pathname.slice(markerAt + UPLOAD_MARKER.length).split("/");

  // Everything before the version segment (v123) is transformations. Without a
  // version, drop leading segments that look like transformations.
  const versionAt = segments.findIndex(isVersion);
  let start = versionAt;
  if (start === -1) {
    start = 0;
    while (start < segments.length - 1 && isTransformation(segments[start])) start++;
  }
  const rest = segments.slice(start).join("/");

  return `https://res.cloudinary.com${prefix}f_auto,q_auto,w_${roundCloudinaryWidth(width)}/${rest}${url.search}`;
};

export default function cloudinaryLoader({ src, width }: { src: string; width: number; quality?: number }) {
  return cloudinaryImageUrl(src, width);
}
