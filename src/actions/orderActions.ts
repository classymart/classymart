"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { supabaseAdmin } from "@/lib/supabase";
import { createClient } from "@/lib/supabase/server"; // Corrected import
import { cookies } from "next/headers";
import { validateCartLines, validateCustomer, priceOrder, ORDER_PAYMENT_METHOD, type DbProduct } from "@/lib/orderPricing";
import { sendOrderNotification } from "@/lib/orderEmail";

export type PlaceOrderResult =
  | { status: "error"; error: string; field?: string }
  | { status: "price_changed"; serverTotal: number; previousTotal: number };

/**
 * Creates an order. The client may send ONLY the cart lines
 * ({ productId, quantity, size, color }), the checkout form, and the total it
 * displayed (used solely to detect a price change, never stored). Prices,
 * shipping, totals, statuses and user_id are all computed/decided here.
 */
export async function placeOrder(
  rawLines: unknown,
  displayedTotal: number | null,
  confirmTotalChange: boolean,
  formData: FormData
): Promise<PlaceOrderResult> {
  const fail = (error: string, field?: string): PlaceOrderResult => ({ status: "error", error, field });

  if (!(formData instanceof FormData)) return fail("Invalid request.");

  const linesResult = validateCartLines(rawLines);
  if (!linesResult.ok) return fail(linesResult.error, linesResult.field);

  const customerResult = validateCustomer({
    firstName: formData.get("firstName"),
    lastName: formData.get("lastName"),
    phone: formData.get("phone"),
    address: formData.get("address"),
    upazila: formData.get("upazila"),
    district: formData.get("district"),
    email: formData.get("email"),
  });
  if (!customerResult.ok) return fail(customerResult.error, customerResult.field);
  const { customer } = customerResult;

  // Load authoritative product data (service role).
  const ids = Array.from(new Set(linesResult.lines.map((l) => l.productId)));
  const { data: products, error: productsError } = await supabaseAdmin
    .from("products")
    .select("id, name, price, main_image, sizes, colors, color_swatches, stock")
    .in("id", ids);
  if (productsError || !products) {
    console.error("placeOrder: failed to load products:", productsError?.message);
    return fail("We couldn't place your order right now. Please try again.");
  }

  const priced = priceOrder(linesResult.lines, products as DbProduct[]);
  if (!priced.ok) return fail(priced.error, priced.field);

  // If the customer saw a different total, make them confirm before anything is created.
  if (
    !confirmTotalChange &&
    typeof displayedTotal === "number" &&
    Math.round(displayedTotal * 100) !== Math.round(priced.totalAmount * 100)
  ) {
    return { status: "price_changed", serverTotal: priced.totalAmount, previousTotal: displayedTotal };
  }

  // user_id comes from the server-side session only (null for guests).
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const p_order = {
    user_id: user ? user.id : null,
    customer_name: customer.name,
    customer_phone: customer.phone,
    customer_address: customer.address,
    customer_city: customer.city,
    customer_email: customer.email,
    subtotal: priced.subtotal,
    shipping_cost: priced.shippingCost,
    total_amount: priced.totalAmount,
    payment_method: ORDER_PAYMENT_METHOD, // fixed by the server; any client value is ignored
  };

  // One transaction: decrement stock for every item + insert the order.
  const { data, error } = await supabaseAdmin.rpc("create_order", {
    p_order,
    p_items: priced.items,
  });

  if (error) {
    const msg = error.message || "";
    if (msg.includes("INSUFFICIENT_STOCK|")) {
      const [, , name, left] = msg.slice(msg.indexOf("INSUFFICIENT_STOCK|")).split("|");
      const remaining = Number.parseInt(left, 10);
      return fail(
        remaining > 0
          ? `Only ${remaining} left of "${name}". Please reduce the quantity.`
          : `"${name}" just went out of stock.`,
        "stock"
      );
    }
    if (msg.includes("PRODUCT_NOT_FOUND|")) {
      return fail("A product in your cart is no longer available.", "productId");
    }
    console.error("placeOrder: create_order failed:", error.code, msg);
    return fail("We couldn't place your order right now. Please try again.");
  }

  const row = Array.isArray(data) ? data[0] : data;
  if (!row?.id) {
    console.error("placeOrder: create_order returned no row");
    return fail("We couldn't place your order right now. Please try again.");
  }

  // Owner notification. Never throws; bounded by a 3s timeout inside.
  // Awaited on purpose: on serverless the function can be frozen right after redirect.
  await sendOrderNotification({
    orderId: row.id,
    orderNumber: row.order_number,
    customer,
    items: priced.items,
    subtotal: priced.subtotal,
    shippingCost: priced.shippingCost,
    totalAmount: priced.totalAmount,
  });

  revalidatePath("/admin/orders");
  revalidatePath("/products");
  revalidatePath("/");

  redirect(`/payment/success?order_id=${row.id}`);
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Used by the (guest-capable) payment success page. Looks up by the unguessable
 * UUID `id` only (never the sequential order_number). Orders owned by a user are
 * returned only to that user or an admin; guest orders (user_id null) are
 * returned to anyone holding the UUID. Returns only what the success page needs.
 */
export async function getOrderDetails(orderId: string) {
  try {
    if (typeof orderId !== "string" || !UUID_RE.test(orderId)) {
      return null;
    }

    const { data, error } = await supabaseAdmin
      .from("orders")
      .select("ordered_products, total_amount, order_number, user_id")
      .eq("id", orderId)
      .single();

    if (error) {
      throw error;
    }

    if (data.user_id) {
      const cookieStore = await cookies();
      const supabase = createClient(cookieStore);
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) return null;

      if (user.id !== data.user_id) {
        const { data: profile } = await supabase
          .from("profiles")
          .select("role")
          .eq("id", user.id)
          .single();
        if (profile?.role !== "admin") return null;
      }
    }

    return {
      cart: data.ordered_products,
      total: data.total_amount,
      order_number: data.order_number,
    };
  } catch (error) {
    console.error("Failed to fetch order details:", error);
    return null;
  }
}

export async function getUserOrders() {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);

  // Use secure getUser() method instead of getSession()
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return [];
  }

  console.log('🔵 getUserOrders: Fetching orders for user:', user.id);
  const { data: orders, error } = await supabase
    .from("orders")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("🔴 getUserOrders: Error fetching user orders:", error);
    return [];
  }

  console.log(`✅ getUserOrders: Found ${orders?.length || 0} orders`);
  return orders;
}

export async function getUserOrderById(orderId: string) {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);

  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Security check: user must be logged in
  if (!user) {

    return null;
  }



  // Critical security measure: filter by BOTH order ID AND user ID
  const { data: order, error } = await supabase
    .from("orders")
    .select("*")
    .eq("id", orderId)
    .eq("user_id", user.id) // Ensures user can only access their own orders
    .single();

  if (error) {
    console.error("getUserOrderById: Error fetching order:", error);
    return null;
  }


  return order;
}
