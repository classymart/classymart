"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { supabaseAdmin } from "@/lib/supabase";
import { createClient } from "@/lib/supabase/server"; // Corrected import
import { cookies } from "next/headers";

interface CartItem {
  id: string;
  name: string;
  price: number;
  quantity: number;
  images?: {
    main: string;
  };
}

interface CartDetails {
  items: CartItem[];
  subtotal: number;
  shippingCost: number;
  totalAmount: number;
}

export async function placeOrder(
  cartDetails: CartDetails,
  formData: FormData
) {
  let orderId = null;
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);

  const { data: { user } } = await supabase.auth.getUser();


  try {
    // Extract form data
    const firstName = formData.get("firstName") as string;
    const lastName = formData.get("lastName") as string;
    const customerName = `${firstName} ${lastName}`.trim();
    const customerPhone = formData.get("phone") as string;
    const streetAddress = formData.get("address") as string;
    const upazila = formData.get("upazila") as string;
    const district = formData.get("district") as string;

    const customerAddress = `${streetAddress}, ${upazila}, ${district}`.trim();
    const customerCity = district;
    const customerEmail = (formData.get("email") as string) || null;
    const paymentMethod = formData.get("paymentMethod") as string;

    // Construct the order payload according to Supabase schema
    const orderPayload = {
      user_id: user ? user.id : null, // This is the key line
      customer_name: customerName,
      customer_phone: customerPhone,
      customer_address: customerAddress,
      customer_city: customerCity,
      customer_email: customerEmail,
      ordered_products: cartDetails.items,
      subtotal: cartDetails.subtotal,
      shipping_cost: cartDetails.shippingCost,
      total_amount: cartDetails.totalAmount,
      payment_method: paymentMethod,
      payment_status: "pending",
      order_status: "pending",
    };

    // Insert order into Supabase
    console.log('🔵 Inserting order to Supabase...');
    const { data, error } = await supabaseAdmin
      .from("orders")
      .insert(orderPayload)
      .select("id")
      .single();

    if (error) {
      console.error('🔴 Supabase insert failed:', error);
      throw error;
    }
    
    if (!data) {
      console.error('🔴 No data returned from insert');
      throw new Error('Failed to create order - no data returned');
    }
    
    orderId = data.id;
    console.log('✅ Order inserted successfully. ID:', orderId);

    // --- AUTOMATED STOCK REDUCTION LOGIC ---
    // Atomically decrement stock per ordered item via the decrement_stock RPC.
    // The order is already saved, so failures are logged (product id + quantity
    // only, no customer data) and never fail the order.
    for (const item of cartDetails.items) {
      if (!item.id) {
        console.warn("Skipping stock decrement for item without ID");
        continue;
      }
      try {
        const { data: decremented, error: stockError } = await supabaseAdmin.rpc("decrement_stock", {
          p_product_id: item.id,
          p_qty: item.quantity,
        });
        if (stockError || decremented !== true) {
          console.error(
            `Stock decrement failed: product=${item.id} quantity=${item.quantity}`,
            stockError ? stockError.message : "insufficient stock or product not found"
          );
        }
      } catch (rpcError) {
        console.error(`Stock decrement error: product=${item.id} quantity=${item.quantity}`, rpcError);
      }
    }
    // --- END OF STOCK REDUCTION LOGIC ---

    // Revalidate admin orders page and products
    revalidatePath("/admin/orders");
    revalidatePath("/products");
    revalidatePath("/");

  } catch (error: any) {
    // This will now only catch REAL errors (database connection, etc.)
    console.error('Error in placeOrder:', error);
    return redirect(`/payment/fail?error=${encodeURIComponent(error.message)}`);
  }

  // Redirect to success page
  redirect(`/payment/success?order_id=${orderId}`);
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
