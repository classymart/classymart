// Client-side image compression for admin uploads (browser APIs only, no dependencies).
// Never upscales, never crops, fixes EXIF rotation, and drops all metadata (including GPS)
// because the pixels are re-encoded through a canvas.

export type PresetName = "product" | "heroDesktop" | "heroMobile" | "content";

export interface Preset {
  /** Limit applies to the long edge, or to the width (banners). */
  edge: "long" | "width";
  maxEdge: number;
  targetBytes: number;
  /** Anything above this after all attempts is refused, never uploaded. */
  hardCapBytes: number;
  qualityStart: number;
  qualityFloor: number;
}

const KB = 1024;

export const PRESETS: Record<PresetName, Preset> = {
  product: { edge: "long", maxEdge: 1600, targetBytes: 250 * KB, hardCapBytes: 600 * KB, qualityStart: 0.82, qualityFloor: 0.62 },
  // Banners contain text, so the quality floor is higher.
  heroDesktop: { edge: "width", maxEdge: 1920, targetBytes: 300 * KB, hardCapBytes: 700 * KB, qualityStart: 0.82, qualityFloor: 0.72 },
  heroMobile: { edge: "width", maxEdge: 1080, targetBytes: 200 * KB, hardCapBytes: 450 * KB, qualityStart: 0.82, qualityFloor: 0.72 },
  content: { edge: "long", maxEdge: 1600, targetBytes: 220 * KB, hardCapBytes: 500 * KB, qualityStart: 0.82, qualityFloor: 0.65 },
};

/** Largest original we will try to decode (phones rarely exceed 25 MB). */
export const MAX_ORIGINAL_BYTES = 40 * 1024 * 1024;
/** Keep a transparent PNG as PNG only if it ends up this small. */
const PNG_KEEP_MAX_BYTES = 400 * KB;
/** A JPEG this small and within the size limit is left untouched. */
const SMALL_JPEG_BYTES = 150 * KB;
const QUALITY_STEP = 0.06;

export type CompressErrorCode = "DECODE" | "TOO_BIG_AFTER" | "TOO_BIG_ORIGINAL" | "ENCODE";

export class ImageCompressError extends Error {
  code: CompressErrorCode;
  constructor(code: CompressErrorCode, message: string) {
    super(message);
    this.name = "ImageCompressError";
    this.code = code;
  }
}

export const MSG_DECODE =
  "এই ছবিটি খোলা যাচ্ছে না। ছবিটি JPG করে আবার দিন। iPhone হলে: Settings → Camera → Formats → Most Compatible দিন।";
export const MSG_TOO_BIG_AFTER =
  "ছবিটি ছোট করেও আপলোডের জন্য খুব বড় থাকছে। অন্য একটি ছবি দিন।";
export const MSG_TOO_BIG_ORIGINAL = "ছবিটি অনেক বড় (৪০ MB-এর বেশি)। ছোট ছবি দিন।";
export const MSG_ENCODE = "ছবি ছোট করা যায়নি। আবার চেষ্টা করুন বা অন্য ছবি দিন।";

export interface CompressResult {
  file: File;
  width: number;
  height: number;
  before: number;
  after: number;
  /** false when the file was already small and left as is. */
  changed: boolean;
  notes: string[];
}

// ---------------------------------------------------------------------------
// Bangla formatting
// ---------------------------------------------------------------------------

const bnNumber = (n: number, digits: number) =>
  new Intl.NumberFormat("bn-BD", { maximumFractionDigits: digits }).format(n);

/** 4404019 → "৪.২ MB", 215040 → "২১০ KB" */
export function formatBytesBn(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${bnNumber(bytes / 1024 / 1024, 1)} MB`;
  return `${bnNumber(Math.max(1, Math.round(bytes / 1024)), 0)} KB`;
}

/** "৪.২ MB থেকে ২১০ KB (৯৫% ছোট)" or the "already small" line. */
export function describeResultBn(r: Pick<CompressResult, "before" | "after" | "changed">): string {
  if (!r.changed) return `ছবিটি আগে থেকেই ছোট ছিল (${formatBytesBn(r.after)})`;
  const saved = r.before > 0 ? Math.round((1 - r.after / r.before) * 100) : 0;
  const base = `${formatBytesBn(r.before)} থেকে ${formatBytesBn(r.after)}`;
  return saved > 0 ? `${base} (${bnNumber(saved, 0)}% ছোট)` : base;
}

/** Non-blocking Bangla advice about a banner's shape and size. */
export function bannerAdviceBn(
  size: { width: number; height: number },
  spec: { ratio: number; minWidth: number; label: string }
): string {
  const notes: string[] = [];
  const ratio = size.width / size.height;
  if (Math.abs(ratio / spec.ratio - 1) > 0.15) {
    notes.push(
      `ছবিটি ${size.width}×${size.height}। সাইটে এটি ${spec.label} মাপে দেখায়, তাই ${
        ratio > spec.ratio ? "দুই পাশ" : "উপর-নিচ"
      } কেটে যাবে।`
    );
  }
  if (size.width < spec.minWidth) notes.push("ব্যানারটি ছোট, ঝাপসা দেখাতে পারে।");
  return notes.join(" ");
}

// ---------------------------------------------------------------------------
// Decode
// ---------------------------------------------------------------------------

interface Decoded {
  source: CanvasImageSource;
  width: number;
  height: number;
  close: () => void;
}

async function decodeWithImageElement(file: Blob): Promise<Decoded> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    // Modern browsers apply EXIF orientation when drawing an <img>.
    return {
      source: img,
      width: img.naturalWidth,
      height: img.naturalHeight,
      close: () => {
        img.src = "";
      },
    };
  } finally {
    // The decoded image stays usable after the URL is revoked.
    URL.revokeObjectURL(url);
  }
}

async function decode(file: Blob): Promise<Decoded> {
  if (typeof createImageBitmap === "function") {
    try {
      let bmp: ImageBitmap;
      try {
        bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
      } catch {
        bmp = await createImageBitmap(file);
      }
      return { source: bmp, width: bmp.width, height: bmp.height, close: () => bmp.close?.() };
    } catch {
      /* try the <img> route below (e.g. Safari can decode HEIC this way) */
    }
  }
  return decodeWithImageElement(file);
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function toBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

function targetSize(w: number, h: number, preset: Preset): { w: number; h: number } {
  const edge = preset.edge === "width" ? w : Math.max(w, h);
  const scale = Math.min(1, preset.maxEdge / edge); // never upscale
  return { w: Math.max(1, Math.round(w * scale)), h: Math.max(1, Math.round(h * scale)) };
}

/** True if the image has real (not fully opaque) pixels. Checks a tiny copy. */
function hasTransparency(source: CanvasImageSource, w: number, h: number): boolean {
  const scale = Math.min(1, 96 / Math.max(w, h));
  const sw = Math.max(1, Math.round(w * scale));
  const sh = Math.max(1, Math.round(h * scale));
  const c = document.createElement("canvas");
  c.width = sw;
  c.height = sh;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) return false;
  ctx.drawImage(source, 0, 0, sw, sh);
  const data = ctx.getImageData(0, 0, sw, sh).data;
  c.width = c.height = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] < 250) return true;
  return false;
}

function outName(name: string, ext: string): string {
  const base = name.replace(/\.[^.]+$/, "").replace(/[^\w.-]+/g, "-").slice(0, 60) || "image";
  return `${base}.${ext}`;
}

function sniffType(file: File): "jpeg" | "png" | "webp" | "other" {
  const t = file.type.toLowerCase();
  if (t === "image/jpeg" || t === "image/jpg") return "jpeg";
  if (t === "image/png") return "png";
  if (t === "image/webp") return "webp";
  return "other";
}

// ---------------------------------------------------------------------------
// Main entry
// ---------------------------------------------------------------------------

export async function compressImage(file: File, presetName: PresetName): Promise<CompressResult> {
  const preset = PRESETS[presetName];
  if (file.size > MAX_ORIGINAL_BYTES) throw new ImageCompressError("TOO_BIG_ORIGINAL", MSG_TOO_BIG_ORIGINAL);

  let decoded: Decoded;
  try {
    decoded = await decode(file);
  } catch {
    throw new ImageCompressError("DECODE", MSG_DECODE);
  }

  const canvas = document.createElement("canvas");
  try {
    const { width: sw, height: sh } = decoded;
    if (!sw || !sh) throw new ImageCompressError("DECODE", MSG_DECODE);

    const kind = sniffType(file);
    const size = targetSize(sw, sh, preset);
    const withinLimit = size.w === sw && size.h === sh;

    // Tiny JPEG already within the limit: leave it alone.
    if (kind === "jpeg" && withinLimit && file.size <= SMALL_JPEG_BYTES) {
      return { file, width: sw, height: sh, before: file.size, after: file.size, changed: false, notes: [] };
    }

    const notes: string[] = [];
    const ctx = (w: number, h: number) => {
      canvas.width = w;
      canvas.height = h;
      const c = canvas.getContext("2d");
      if (!c) throw new ImageCompressError("ENCODE", MSG_ENCODE);
      c.imageSmoothingEnabled = true;
      c.imageSmoothingQuality = "high";
      c.clearRect(0, 0, w, h);
      c.drawImage(decoded.source, 0, 0, w, h);
      return c;
    };

    // Transparent PNG/WebP: keep as PNG only when it stays small.
    let transparent = false;
    if (kind === "png" || kind === "webp") {
      try {
        transparent = hasTransparency(decoded.source, sw, sh);
      } catch {
        transparent = false;
      }
    }
    let w = size.w;
    let h = size.h;
    let c2d = ctx(w, h);
    if (transparent) {
      const png = await toBlob(canvas, "image/png");
      if (png && png.size <= PNG_KEEP_MAX_BYTES) {
        const out = new File([png], outName(file.name, "png"), { type: "image/png" });
        return { file: out, width: w, height: h, before: file.size, after: out.size, changed: true, notes };
      }
      notes.push("স্বচ্ছ (transparent) ছবি বড় হওয়ায় সাদা ব্যাকগ্রাউন্ডসহ JPG করা হয়েছে।");
    }
    // Flatten on white (transparent areas would otherwise turn black in JPEG).
    const flatten = (c: CanvasRenderingContext2D, cw: number, ch: number) => {
      c.globalCompositeOperation = "destination-over";
      c.fillStyle = "#ffffff";
      c.fillRect(0, 0, cw, ch);
      c.globalCompositeOperation = "source-over";
    };
    flatten(c2d, w, h);

    // Step the JPEG quality down until the target size is reached.
    const encodeLoop = async (): Promise<Blob | null> => {
      let best: Blob | null = null;
      let q = preset.qualityStart;
      for (let i = 0; i < 7; i++) {
        const blob = await toBlob(canvas, "image/jpeg", q);
        if (!blob) return best;
        if (!best || blob.size < best.size) best = blob;
        if (blob.size <= preset.targetBytes) return blob;
        if (q <= preset.qualityFloor) break;
        q = Math.max(preset.qualityFloor, q - QUALITY_STEP);
      }
      return best;
    };

    let blob = await encodeLoop();
    if (!blob) throw new ImageCompressError("ENCODE", MSG_ENCODE);

    // Still over target at the quality floor: shrink the dimensions once (still no crop).
    if (blob.size > preset.targetBytes) {
      w = Math.max(1, Math.round(w * 0.85));
      h = Math.max(1, Math.round(h * 0.85));
      c2d = ctx(w, h);
      flatten(c2d, w, h);
      const smaller = await encodeLoop();
      if (smaller && smaller.size < blob.size) blob = smaller;
    }
    if (blob.size > preset.hardCapBytes) throw new ImageCompressError("TOO_BIG_AFTER", MSG_TOO_BIG_AFTER);

    const out = new File([blob], outName(file.name, "jpg"), { type: "image/jpeg" });
    return { file: out, width: w, height: h, before: file.size, after: out.size, changed: true, notes };
  } finally {
    decoded.close();
    canvas.width = canvas.height = 0; // release the canvas memory (important on phones)
  }
}
