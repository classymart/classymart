-- =============================================================================
-- 002_create_order.sql
-- 1) create_order: atomic order creation: decrement stock for every item AND insert the order
-- in ONE transaction. If any item lacks stock the function raises, and Postgres
-- rolls back every decrement made so far plus the (not yet made) insert.
-- Safe to re-run (CREATE OR REPLACE; REVOKE/GRANT are idempotent).
-- Called only by the server with the service role (see REVOKE/GRANT below).
-- =============================================================================

CREATE OR REPLACE FUNCTION public.create_order(p_order jsonb, p_items jsonb)
RETURNS TABLE (id uuid, order_number integer)
LANGUAGE plpgsql
SECURITY INVOKER
-- Pinned to avoid search-path hijacking.
SET search_path = public
AS $$
DECLARE
  v_item     record;
  v_name     text;
  v_stock    integer;
BEGIN
  -- ---------------------------------------------------------------------------
  -- 1. Sanity checks on the input shape.
  -- ---------------------------------------------------------------------------
  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'INVALID_ORDER|no items';
  END IF;
  IF p_order IS NULL OR jsonb_typeof(p_order) <> 'object' THEN
    RAISE EXCEPTION 'INVALID_ORDER|bad order';
  END IF;

  -- ---------------------------------------------------------------------------
  -- 2. Decrement stock. Quantities are summed per product first (so duplicate
  --    lines cannot slip past the check) and products are processed in id
  --    order, so two concurrent orders lock rows in the same order and cannot
  --    deadlock. "stock >= qty" in the WHERE makes each decrement atomic: stock
  --    can never go below zero, even under concurrency.
  -- ---------------------------------------------------------------------------
  FOR v_item IN
    SELECT (i->>'id')::uuid AS product_id,
           SUM((i->>'quantity')::integer)::integer AS qty
      FROM jsonb_array_elements(p_items) AS i
     GROUP BY (i->>'id')::uuid
     ORDER BY (i->>'id')::uuid
  LOOP
    IF v_item.qty IS NULL OR v_item.qty <= 0 THEN
      RAISE EXCEPTION 'INVALID_ORDER|bad quantity';
    END IF;

    UPDATE public.products AS p
       SET stock = p.stock - v_item.qty
     WHERE p.id = v_item.product_id
       AND p.stock >= v_item.qty;

    IF NOT FOUND THEN
      -- Not enough stock (or product gone). Report which product and how many
      -- are left; raising aborts the transaction, undoing earlier decrements.
      SELECT p.name, p.stock INTO v_name, v_stock
        FROM public.products AS p WHERE p.id = v_item.product_id;
      IF v_name IS NULL THEN
        RAISE EXCEPTION 'PRODUCT_NOT_FOUND|%', v_item.product_id;
      END IF;
      RAISE EXCEPTION 'INSUFFICIENT_STOCK|%|%|%', v_item.product_id, v_name, v_stock;
    END IF;
  END LOOP;

  -- ---------------------------------------------------------------------------
  -- 3. Insert the order. Explicit columns only; payment_method is forced to
  --    'manual_confirmation' and statuses to 'pending' here regardless of what
  --    the caller put in p_order.
  --    order_number comes from the table's sequence default.
  -- ---------------------------------------------------------------------------
  RETURN QUERY
  INSERT INTO public.orders AS o (
    user_id, customer_name, customer_phone, customer_address, customer_city,
    customer_email, ordered_products, subtotal, shipping_cost, total_amount,
    payment_method, payment_status, order_status
  )
  VALUES (
    NULLIF(p_order->>'user_id', '')::uuid,
    p_order->>'customer_name',
    p_order->>'customer_phone',
    p_order->>'customer_address',
    p_order->>'customer_city',
    NULLIF(p_order->>'customer_email', ''),
    p_items,
    (p_order->>'subtotal')::numeric,
    (p_order->>'shipping_cost')::numeric,
    (p_order->>'total_amount')::numeric,
    'manual_confirmation',
    'pending',
    'pending'
  )
  RETURNING o.id, o.order_number;
END;
$$;

-- -----------------------------------------------------------------------------
-- Only the server (service role) may call this; block direct client RPC.
-- -----------------------------------------------------------------------------
REVOKE EXECUTE ON FUNCTION public.create_order(jsonb, jsonb) FROM PUBLIC, anon, authenticated;
GRANT  EXECUTE ON FUNCTION public.create_order(jsonb, jsonb) TO service_role;

-- =============================================================================
-- cancel_order_restock: cancel an order and return its items to stock, in ONE
-- transaction. Called only by the admin server action (service role).
-- Returns true if the order was cancelled now, false if it was already
-- cancelled (no-op, so stock can never be restored twice).
-- =============================================================================
CREATE OR REPLACE FUNCTION public.cancel_order_restock(p_order_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_status text;
  v_item   record;
BEGIN
  -- ---------------------------------------------------------------------------
  -- 1. Lock the order row so two concurrent cancels (or a cancel and another
  --    status change) are serialized. The second caller sees the new status.
  -- ---------------------------------------------------------------------------
  SELECT o.order_status INTO v_status
    FROM public.orders AS o
   WHERE o.id = p_order_id
     FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'ORDER_NOT_FOUND|%', p_order_id;
  END IF;

  -- ---------------------------------------------------------------------------
  -- 2. Already cancelled: do nothing (idempotent, never double-restock).
  -- ---------------------------------------------------------------------------
  IF v_status = 'cancelled' THEN
    RETURN false;
  END IF;

  -- ---------------------------------------------------------------------------
  -- 3. Add each item's quantity back to its product. Quantities are summed per
  --    product and processed in id order (same lock order as create_order, so
  --    no deadlocks). Items are matched on the id TEXT, never cast to uuid:
  --    old orders store Contentful ids that are not uuids. Products that no
  --    longer exist (deleted) simply match no row and are skipped.
  -- ---------------------------------------------------------------------------
  FOR v_item IN
    SELECT i->>'id' AS product_id,
           SUM(COALESCE(NULLIF(i->>'quantity', '')::integer, 0))::integer AS qty
      FROM public.orders AS o,
           jsonb_array_elements(o.ordered_products) AS i
     WHERE o.id = p_order_id
       AND jsonb_typeof(o.ordered_products) = 'array'
     GROUP BY i->>'id'
     ORDER BY i->>'id'
  LOOP
    IF v_item.qty > 0 THEN
      UPDATE public.products AS p
         SET stock = p.stock + v_item.qty
       WHERE p.id::text = v_item.product_id;
    END IF;
  END LOOP;

  -- ---------------------------------------------------------------------------
  -- 4. Mark the order cancelled (final).
  -- ---------------------------------------------------------------------------
  UPDATE public.orders AS o
     SET order_status = 'cancelled'
   WHERE o.id = p_order_id;

  RETURN true;
END;
$$;

-- Only the server (service role) may call this; block direct client RPC.
REVOKE EXECUTE ON FUNCTION public.cancel_order_restock(uuid) FROM PUBLIC, anon, authenticated;
GRANT  EXECUTE ON FUNCTION public.cancel_order_restock(uuid) TO service_role;
