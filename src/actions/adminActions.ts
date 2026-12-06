"use server";

import { revalidatePath } from "next/cache";
import { supabaseAdmin } from "@/lib/supabase";
import { requireAdminAction } from "@/lib/auth/requireAdmin";
import { isAdminSettableStatus } from "@/lib/orderStatus";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Statuses that may appear in the list filter (includes legacy values in old rows).
const FILTERABLE_STATUSES = ["pending", "confirmed", "cancelled", "shipped", "delivered"];

export async function updateOrderStatus(formData: FormData): Promise<{ success: boolean; error?: string }> {
  const auth = await requireAdminAction();
  if (!auth.ok) return { success: false, error: auth.error };

  const orderId = formData.get("orderId");
  const status = formData.get("status");

  if (typeof orderId !== "string" || !UUID_RE.test(orderId) || !isAdminSettableStatus(status)) {
    return { success: false, error: "Invalid order or status" };
  }

  try {
    const { data: current, error: readError } = await supabaseAdmin
      .from("orders")
      .select("order_status")
      .eq("id", orderId)
      .single();
    if (readError || !current) return { success: false, error: "Order not found" };

    // "cancelled" is final: no change away from it.
    if (current.order_status === "cancelled") {
      return { success: false, error: "This order is cancelled and cannot be changed." };
    }

    if (status === "cancelled") {
      // One transaction: lock order, return items to stock, mark cancelled.
      const { error } = await supabaseAdmin.rpc("cancel_order_restock", { p_order_id: orderId });
      if (error) throw error;
    } else {
      // .neq guards against a cancel that happened since the read above.
      const { data, error } = await supabaseAdmin
        .from("orders")
        .update({ order_status: status })
        .eq("id", orderId)
        .neq("order_status", "cancelled")
        .select("id");
      if (error) throw error;
      if (!data || data.length === 0) {
        return { success: false, error: "This order is cancelled and cannot be changed." };
      }
    }

    revalidatePath("/admin");
    revalidatePath("/admin/orders");
    revalidatePath("/products");
    return { success: true };
  } catch (error: any) {
    console.error("Failed to update order status:", error?.message ?? error);
    return { success: false, error: "Failed to update the order. Please try again." };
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
    if (!FILTERABLE_STATUSES.includes(status)) {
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
