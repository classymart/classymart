-- =====================================================================
-- Orders: Row Level Security
-- NOT YET APPLIED. Review, then run manually in the Supabase SQL editor.
-- Run supabase/security-profiles-role.sql as well (hardens is_admin()
-- and blocks users from promoting themselves to admin).
--
-- Access model after this script:
--   * Server actions use the service role (supabaseAdmin), which bypasses
--     RLS. That covers order INSERTs (placeOrder), admin listing/updating,
--     and the guest success-page lookup (getOrderDetails).
--   * Browser/anon/authenticated clients can only read their own orders;
--     admins can read and update all orders. Nobody but the service role
--     can INSERT or DELETE.
-- =====================================================================

ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;

-- Make re-running safe.
DROP POLICY IF EXISTS "orders_select_own"   ON public.orders;
DROP POLICY IF EXISTS "orders_select_admin" ON public.orders;
DROP POLICY IF EXISTS "orders_update_admin" ON public.orders;

-- 1) Logged-in customers may read only orders they own (user_id = their auth id).
--    Guest orders (user_id IS NULL) match nobody here, so they are never
--    readable from the client; guests see their order only via the server
--    action that checks the unguessable order UUID.
CREATE POLICY "orders_select_own"
  ON public.orders
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

-- 2) Admins (profiles.role = 'admin', via public.is_admin()) may read all orders.
CREATE POLICY "orders_select_admin"
  ON public.orders
  FOR SELECT
  TO authenticated
  USING (public.is_admin());

-- 3) Admins may update orders (e.g. order_status). WITH CHECK stops an
--    update from producing a row the admin policy would not allow.
CREATE POLICY "orders_update_admin"
  ON public.orders
  FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 4) Intentionally NO INSERT or DELETE policies. With RLS enabled and no
--    policy, anon and authenticated requests are denied. Inserts happen
--    only through the service role in server actions.

-- Defense in depth: also remove table-level write privileges for client roles.
REVOKE INSERT, DELETE ON public.orders FROM anon, authenticated;
REVOKE ALL ON public.orders FROM anon;
