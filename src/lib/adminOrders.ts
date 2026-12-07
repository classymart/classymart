import { supabaseAdmin } from "@/lib/supabase";

// Read-only loader for /admin/orders/[id]. Not a server action: it is called
// only from the page, which runs requireAdminPage() first.

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface OrderItemView {
  id: string | null;
  name: string;
  price: number;
  quantity: number;
  size: string | null;
  colorName: string | null;
  colorHex: string | null;
  /** Snapshot image, else the product's current image, else null (placeholder). */
  image: string | null;
  /** Public product page slug; null when the product no longer exists. */
  slug: string | null;
  productMissing: boolean;
}

export interface AdminOrderDetails {
  id: string;
  orderNumber: number;
  createdAt: string;
  status: string;
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  customerCity: string;
  customerEmail: string | null;
  subtotal: number;
  shippingCost: number;
  totalAmount: number;
  items: OrderItemView[];
}

const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const text = (v: unknown): string => (typeof v === "string" ? v : "");

export async function getAdminOrderDetails(id: string): Promise<AdminOrderDetails | null> {
  if (typeof id !== "string" || !UUID_RE.test(id)) return null;

  const { data: order, error } = await supabaseAdmin.from("orders").select("*").eq("id", id).maybeSingle();
  if (error) {
    console.error("getAdminOrderDetails failed:", error.message);
    return null;
  }
  if (!order) return null;

  const raw: any[] = Array.isArray(order.ordered_products) ? order.ordered_products : [];
  const ids = Array.from(
    new Set(raw.map((i) => i?.id).filter((v): v is string => typeof v === "string" && UUID_RE.test(v)))
  );

  const products = new Map<string, { slug: string; main_image: string | null }>();
  if (ids.length > 0) {
    const { data, error: pErr } = await supabaseAdmin.from("products").select("id, slug, main_image").in("id", ids);
    if (pErr) console.error("getAdminOrderDetails products lookup failed:", pErr.message);
    for (const p of data ?? []) products.set(p.id, { slug: p.slug, main_image: p.main_image });
  }

  const items: OrderItemView[] = raw.map((i) => {
    const product = typeof i?.id === "string" ? products.get(i.id) : undefined;
    const snapshotImage = text(i?.images?.main).trim();
    const color = i?.color;
    return {
      id: typeof i?.id === "string" ? i.id : null,
      name: text(i?.name) || "—",
      price: num(i?.price),
      quantity: num(i?.quantity) || 1,
      size: text(i?.size) || null,
      colorName: typeof color === "string" ? color || null : text(color?.name) || null,
      colorHex: typeof color === "object" && color ? text(color.hex) || null : null,
      image: snapshotImage || product?.main_image || null,
      slug: product?.slug ?? null,
      productMissing: !product,
    };
  });

  return {
    id: order.id,
    orderNumber: order.order_number,
    createdAt: order.created_at,
    status: order.order_status,
    customerName: text(order.customer_name),
    customerPhone: text(order.customer_phone),
    customerAddress: text(order.customer_address),
    customerCity: text(order.customer_city),
    customerEmail: order.customer_email ?? null,
    subtotal: num(order.subtotal),
    shippingCost: num(order.shipping_cost),
    totalAmount: num(order.total_amount),
    items,
  };
}
