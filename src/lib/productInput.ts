// Pure, dependency-free normalization helpers for the admin product form.
// Used by the server action (the authority) and by the form (live preview).

export type NumberResult =
  | { ok: true; value: number | null }
  | { ok: false; error: string };

const BANGLA_DIGITS = "০১২৩৪৫৬৭৮৯";

function toAsciiDigits(s: string): string {
  return s.replace(/[০-৯]/g, (d) => String(BANGLA_DIGITS.indexOf(d)));
}

/**
 * Lenient whole-number parser. Accepts Bangla digits, thousand separators,
 * currency symbols/words and stray spaces. Rounds to a whole number.
 * Empty input -> value null (caller decides: stock => 0, original price => null).
 * Required + empty/unparseable/negative -> field-level error. Never NaN.
 */
export function parseWholeNumber(
  raw: unknown,
  opts: { required?: boolean; label?: string } = {}
): NumberResult {
  const label = opts.label ?? "This field";
  let s = typeof raw === "string" ? raw : raw == null ? "" : String(raw);
  s = toAsciiDigits(s)
    .replace(/৳|টাকা|bdt|taka|tk\.?/gi, "")
    .replace(/[\s,،٬_]/g, "");

  if (s === "") {
    return opts.required
      ? { ok: false, error: `${label} is required.` }
      : { ok: true, value: null };
  }
  if (!/^-?\d+(\.\d+)?$/.test(s)) {
    return { ok: false, error: `${label} must be a number, e.g. 1200.` };
  }
  const n = Math.round(Number(s));
  if (!Number.isFinite(n)) {
    return { ok: false, error: `${label} must be a number, e.g. 1200.` };
  }
  if (n < 0) {
    return { ok: false, error: `${label} cannot be negative.` };
  }
  return { ok: true, value: n === 0 ? 0 : n }; // avoid -0
}

/** Free-text sizes: split on , ; / newline; trim; collapse spaces; dedupe (case-insensitive). */
export function parseSizes(raw: unknown): string[] {
  const text = typeof raw === "string" ? raw : Array.isArray(raw) ? raw.join(",") : "";
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of text.split(/[,;/\r\n]+/)) {
    const v = part.trim().replace(/\s+/g, " ");
    if (!v) continue;
    const key = v.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(v);
  }
  return out;
}

/** Customers must choose a size to add a product to the cart, so every product needs one. */
export const SIZES_REQUIRED_MESSAGE =
  "Add at least one size (for example M, L, XL or Free size). Customers must choose a size to order.";

export const DEFAULT_SWATCH_HEX = "#9ca3af";

export interface Swatch {
  name: string;
  hex: string;
}

/** Returns a valid #rrggbb (lowercase) or null if the input is not a usable hex. */
export function normalizeHex(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  let h = raw.trim().replace(/^#/, "");
  if (/^[0-9a-f]{3}$/i.test(h)) h = h.split("").map((c) => c + c).join("");
  return /^[0-9a-f]{6}$/i.test(h) ? `#${h.toLowerCase()}` : null;
}

/** Name is enough; bad/missing hex falls back to a neutral default. Rows without a name are dropped. */
export function normalizeSwatches(input: unknown): { swatches: Swatch[]; colors: string[] } {
  const list = Array.isArray(input) ? input : [];
  const swatches: Swatch[] = [];
  const seen = new Set<string>();
  for (const item of list) {
    const name =
      typeof item?.name === "string" ? item.name.trim().replace(/\s+/g, " ") : "";
    if (!name) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    swatches.push({ name, hex: normalizeHex(item?.hex) ?? DEFAULT_SWATCH_HEX });
  }
  return { swatches, colors: swatches.map((s) => s.name) };
}

/** Trim; empty string -> null. */
export function cleanText(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const t = raw.trim();
  return t === "" ? null : t;
}

/** "T Shirts" and "t-shirts" -> "t-shirts". Unicode-letter aware. */
export function normalizeCategory(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "");
}

function randomSuffix(): string {
  const c = (globalThis as any).crypto;
  if (c?.randomUUID) return c.randomUUID().replace(/-/g, "").slice(0, 6);
  return Math.random().toString(36).slice(2, 8).padEnd(6, "0");
}

/** ASCII slug from the name; falls back to product-<random> when no ASCII letters/digits. */
export function makeSlug(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || `product-${randomSuffix()}`;
}

// ---------------------------------------------------------------------------
// Images
// ---------------------------------------------------------------------------
export const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
/**
 * Hard limit per image reaching the server. The browser compresses every image to
 * well under this first (see src/lib/imageCompress.ts), so anything bigger is a bypass.
 */
export const MAX_IMAGE_BYTES = 1.5 * 1024 * 1024;
export const MAX_GALLERY_IMAGES = 8;

export function validateImageFile(
  file: { type: string; size: number; name?: string },
  maxBytes: number = MAX_IMAGE_BYTES
): string | null {
  if (!(ALLOWED_IMAGE_TYPES as readonly string[]).includes(file.type)) {
    return "Only JPG, PNG or WebP images are allowed.";
  }
  if (file.size > maxBytes) {
    return "ছবি অনেক বড়। পেজ রিফ্রেশ করে আবার দিন।";
  }
  return null;
}

/** Checks the real file signature (JPEG / PNG / WebP) so a renamed file is rejected. */
export function hasImageSignature(bytes: Uint8Array): boolean {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return true;
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47
  )
    return true;
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  )
    return true;
  return false;
}
