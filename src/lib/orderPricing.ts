// Pure order validation + pricing logic. No imports on purpose: it runs on the
// server in placeOrder, is shared with the checkout UI for constants, and is
// executed directly by scripts/test-order-pricing.mjs without a bundler.

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** Flat shipping fee in BDT. Moved verbatim from the old client-side rule. */
export const SHIPPING_FLAT = 150;

/** Max units of one cart line (and of one product overall, see priceOrder). */
export const MAX_QTY_PER_LINE = 10;

export const MAX_CART_LINES = 50;

export const PAYMENT_METHODS = [
  { id: "cod", name: "Cash on Delivery", disabled: false },
  { id: "bkash", name: "bKash", disabled: true },
  { id: "nagad", name: "Nagad", disabled: true },
] as const;

/** Only enabled methods are accepted by the server. */
export const ALLOWED_PAYMENT_METHODS: string[] = PAYMENT_METHODS.filter(
  (m) => !m.disabled
).map((m) => m.id);

export function calculateShipping(_subtotal: number): number {
  return SHIPPING_FLAT;
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface CartLineInput {
  productId: string;
  quantity: number;
  size?: string;
  color?: string;
}

export interface DbProduct {
  id: string;
  name: string;
  price: number | string;
  main_image: string | null;
  sizes: string[] | null;
  colors: string[] | null;
  color_swatches: Array<{ name: string; hex: string }> | null;
  stock: number;
}

export interface OrderItemSnapshot {
  id: string;
  name: string;
  price: number;
  quantity: number;
  size?: string;
  color?: { name: string; hex: string } | string;
  images: { main: string };
}

export type Result<T> = ({ ok: true } & T) | { ok: false; error: string; field?: string };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// ---------------------------------------------------------------------------
// Customer validation
// ---------------------------------------------------------------------------

const BANGLA_DIGITS = "০১২৩৪৫৬৭৮৯";

/**
 * Lenient phone normalization: Bangla digits -> ASCII, drops spaces/dashes/
 * parens/dots, understands +88 / 88 / +880 prefixes. Returns null only when the
 * input is clearly not a phone number (letters, or fewer than 7 / more than 15
 * digits). Bangladeshi mobiles are returned as 01XXXXXXXXX.
 */
export function normalizePhone(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  let s = raw
    .trim()
    .replace(/[০-৯]/g, (d) => String(BANGLA_DIGITS.indexOf(d)))
    .replace(/[\s\-().]/g, "");
  if (!/^\+?\d+$/.test(s)) return null;
  const hadPlus = s.startsWith("+");
  s = s.replace(/^\+/, "");
  if (s.length < 7 || s.length > 15) return null;
  // +8801XXXXXXXXX / 8801XXXXXXXXX -> 01XXXXXXXXX
  if (/^8801\d{9}$/.test(s)) return s.slice(2);
  if (/^1\d{9}$/.test(s) && !hadPlus) return "0" + s; // leading 0 dropped
  return (hadPlus ? "+" : "") + s;
}

export interface CustomerInfo {
  name: string;
  phone: string;
  address: string;
  city: string;
  email: string | null;
  paymentMethod: string;
}

function str(v: unknown): string {
  return typeof v === "string" ? v.trim().replace(/\s+/g, " ") : "";
}

export function validateCustomer(input: {
  firstName?: unknown;
  lastName?: unknown;
  phone?: unknown;
  address?: unknown;
  upazila?: unknown;
  district?: unknown;
  email?: unknown;
  paymentMethod?: unknown;
}): Result<{ customer: CustomerInfo }> {
  const name = `${str(input.firstName)} ${str(input.lastName)}`.trim();
  if (!name) return { ok: false, error: "Please enter your name.", field: "name" };
  if (name.length > 100) return { ok: false, error: "Name is too long.", field: "name" };

  const phone = normalizePhone(input.phone);
  if (!phone) return { ok: false, error: "Please enter a valid phone number.", field: "phone" };

  const street = str(input.address);
  if (!street) return { ok: false, error: "Please enter your address.", field: "address" };
  const upazila = str(input.upazila);
  const city = str(input.district);
  if (!city) return { ok: false, error: "Please enter your district.", field: "city" };
  const address = [street, upazila, city].filter(Boolean).join(", ");
  if (address.length > 300) return { ok: false, error: "Address is too long.", field: "address" };
  if (city.length > 100) return { ok: false, error: "District is too long.", field: "city" };

  let email: string | null = null;
  const rawEmail = str(input.email);
  if (rawEmail) {
    if (rawEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
      return { ok: false, error: "Please enter a valid email or leave it blank.", field: "email" };
    }
    email = rawEmail;
  }

  const paymentMethod = typeof input.paymentMethod === "string" ? input.paymentMethod : "";
  if (!ALLOWED_PAYMENT_METHODS.includes(paymentMethod)) {
    return { ok: false, error: "This payment method is not available.", field: "paymentMethod" };
  }

  return { ok: true, customer: { name, phone, address, city, email, paymentMethod } };
}

// ---------------------------------------------------------------------------
// Cart line validation (shape only; no database access)
// ---------------------------------------------------------------------------

/**
 * Keeps ONLY productId/quantity/size/color from each client line. Anything else
 * the client sent (price, name, images, ...) is dropped here.
 */
export function validateCartLines(lines: unknown): Result<{ lines: CartLineInput[] }> {
  if (!Array.isArray(lines) || lines.length === 0) {
    return { ok: false, error: "Your cart is empty." };
  }
  if (lines.length > MAX_CART_LINES) {
    return { ok: false, error: "Your cart has too many items." };
  }
  const out: CartLineInput[] = [];
  for (const raw of lines) {
    if (!raw || typeof raw !== "object") return { ok: false, error: "Invalid cart item." };
    const l = raw as Record<string, unknown>;
    if (typeof l.productId !== "string" || !UUID_RE.test(l.productId)) {
      return { ok: false, error: "A product in your cart is no longer available.", field: "productId" };
    }
    const q = l.quantity;
    if (typeof q !== "number" || !Number.isInteger(q) || q < 1 || q > MAX_QTY_PER_LINE) {
      return {
        ok: false,
        error: `Quantity must be a whole number from 1 to ${MAX_QTY_PER_LINE}.`,
        field: "quantity",
      };
    }
    const size = l.size == null || l.size === "" ? undefined : l.size;
    const color = l.color == null || l.color === "" ? undefined : l.color;
    for (const v of [size, color]) {
      if (v !== undefined && (typeof v !== "string" || v.length > 50)) {
        return { ok: false, error: "Invalid size or color.", field: "variant" };
      }
    }
    out.push({
      productId: l.productId.toLowerCase(),
      quantity: q,
      size: size as string | undefined,
      color: color as string | undefined,
    });
  }
  return { ok: true, lines: out };
}

// ---------------------------------------------------------------------------
// Pricing (needs the products loaded from the database)
// ---------------------------------------------------------------------------

const toPaisa = (n: number) => Math.round(n * 100);
const fromPaisa = (p: number) => p / 100;

export function priceOrder(
  lines: CartLineInput[],
  products: DbProduct[]
): Result<{
  items: OrderItemSnapshot[];
  subtotal: number;
  shippingCost: number;
  totalAmount: number;
}> {
  const byId = new Map(products.map((p) => [p.id.toLowerCase(), p]));

  // Merge duplicate lines (same product + size + color) so that the stock and
  // quantity checks see the real total.
  const merged = new Map<string, CartLineInput>();
  for (const l of lines) {
    const key = `${l.productId}|${l.size ?? ""}|${(l.color ?? "").toLowerCase()}`;
    const prev = merged.get(key);
    if (prev) prev.quantity += l.quantity;
    else merged.set(key, { ...l });
  }

  const perProduct = new Map<string, number>();
  const items: OrderItemSnapshot[] = [];
  let subtotalPaisa = 0;

  for (const l of merged.values()) {
    const p = byId.get(l.productId);
    if (!p) {
      return { ok: false, error: "A product in your cart is no longer available.", field: "productId" };
    }
    if (l.quantity > MAX_QTY_PER_LINE) {
      return {
        ok: false,
        error: `You can order at most ${MAX_QTY_PER_LINE} of "${p.name}" per variant.`,
        field: "quantity",
      };
    }

    const sizes = p.sizes ?? [];
    let size: string | undefined;
    if (sizes.length > 0) {
      size = sizes.find((s) => s === l.size);
      if (!size) {
        return { ok: false, error: `Please choose a valid size for "${p.name}".`, field: "size" };
      }
    }

    const swatches = p.color_swatches ?? [];
    const colorNames = swatches.length > 0 ? swatches.map((s) => s.name) : p.colors ?? [];
    let color: OrderItemSnapshot["color"];
    if (colorNames.length > 0) {
      const wanted = (l.color ?? "").toLowerCase();
      const matchName = colorNames.find((c) => c.toLowerCase() === wanted);
      if (!matchName) {
        return { ok: false, error: `Please choose a valid color for "${p.name}".`, field: "color" };
      }
      const sw = swatches.find((s) => s.name === matchName);
      color = sw ? { name: sw.name, hex: sw.hex } : matchName;
    }

    const unit = Number(p.price);
    if (!Number.isFinite(unit) || unit < 0) {
      return { ok: false, error: `"${p.name}" is not available right now.`, field: "productId" };
    }

    perProduct.set(p.id, (perProduct.get(p.id) ?? 0) + l.quantity);
    subtotalPaisa += toPaisa(unit) * l.quantity;
    items.push({
      id: p.id,
      name: p.name,
      price: unit,
      quantity: l.quantity,
      ...(size ? { size } : {}),
      ...(color ? { color } : {}),
      images: { main: p.main_image ?? "" },
    });
  }

  // Friendly early stock check (the database re-checks atomically).
  for (const [id, qty] of perProduct) {
    const p = byId.get(id)!;
    if (qty > p.stock) {
      return {
        ok: false,
        error:
          p.stock > 0
            ? `Only ${p.stock} left of "${p.name}". Please reduce the quantity.`
            : `"${p.name}" is out of stock.`,
        field: "stock",
      };
    }
  }

  const subtotal = fromPaisa(subtotalPaisa);
  const shippingCost = calculateShipping(subtotal);
  const totalAmount = fromPaisa(subtotalPaisa + toPaisa(shippingCost));
  return { ok: true, items, subtotal, shippingCost, totalAmount };
}
