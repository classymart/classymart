-- =====================================================================
-- Profiles: stop users from changing their own role, harden is_admin()
-- NOT YET APPLIED. Review, then run manually in the Supabase SQL editor.
--
-- Problem: the "users update own profile" policy lets any logged-in user
-- run UPDATE profiles SET role = 'admin' WHERE id = auth.uid() with the
-- public anon key, which defeats every admin check in the app.
-- =====================================================================

-- 1) Pin search_path on the SECURITY DEFINER helper so it cannot be
--    hijacked by objects in a schema earlier in the caller's search_path.
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  );
END;
$$;

-- 2) Block role changes coming from end-user sessions. Requests made with
--    the service role (or directly in the SQL editor / as postgres) have no
--    end-user JWT subject, so auth.uid() is NULL and they are allowed.
CREATE OR REPLACE FUNCTION public.prevent_role_self_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.role IS DISTINCT FROM OLD.role
     AND auth.uid() IS NOT NULL
     AND coalesce(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'Changing profiles.role is not permitted';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS profiles_prevent_role_change ON public.profiles;
CREATE TRIGGER profiles_prevent_role_change
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_role_self_change();

-- To promote someone to admin afterwards, run in the SQL editor (not from the app):
--   UPDATE public.profiles SET role = 'admin' WHERE id = '<user-uuid>';
