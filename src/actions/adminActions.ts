"use server";

import { revalidatePath } from "next/cache";
import { supabaseAdmin } from "@/lib/supabase";
import { requireAdminAction } from "@/lib/auth/requireAdmin";

// Must match the options in components/admin/OrderStatusSelector.tsx
const ALLOWED_ORDER_STATUSES = ["pending", "shipped", "delivered", "cancelled"];

export async function updateOrderStatus(formData: FormData) {
  const auth = await requireAdminAction();
  if (!auth.ok) return { success: false, error: auth.error };

  const orderId = formData.get("orderId") as string;
  const status = formData.get("status") as string;

  if (!orderId || !ALLOWED_ORDER_STATUSES.includes(status)) {
    return { success: false, error: "Invalid order or status" };
  }

  try {
    const { error } = await supabaseAdmin
      .from("orders")
      .update({ order_status: status })
      .eq("id", orderId);

    if (error) {
      throw error;
    }

    revalidatePath("/admin");
    revalidatePath("/admin/orders");

    return { success: true };
  } catch (error) {
    console.error("Failed to update order status:", error);
    return { success: false, error };
  }
}

/**
 * Admin-only orders list. Replaces the browser-side anon-client query so the
 * client never reads the orders table directly.
 */
export async function getAdminOrders(status?: string) {
  const auth = await requireAdminAction();
  if (!auth.ok) return { data: null, error: auth.error };

  let query = supabaseAdmin.from("orders").select("*");
  if (status && status !== "all") {
    if (!ALLOWED_ORDER_STATUSES.includes(status)) {
      return { data: null, error: "Invalid status filter" };
    }
    query = query.eq("order_status", status);
  }

  const { data, error } = await query.order("created_at", { ascending: false });
  if (error) {
    console.error("getAdminOrders failed:", error);
    return { data: null, error: "Failed to load orders" };
  }
  return { data: data ?? [], error: null };
}
