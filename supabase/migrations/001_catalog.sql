-- =============================================================================
-- 001_catalog.sql
-- Catalog tables migrated from Contentful: products, featured_offers,
-- lookbook, social_posts. Safe to re-run (IF NOT EXISTS / DROP ... IF EXISTS).
-- Reads are public (RLS SELECT); all writes go through the service role,
-- which bypasses RLS.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- updated_at helper. Same body as in supabase-setup.sql, so this file also
-- works on a database where that script was never run.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = TIMEZONE('utc'::text, NOW());
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- -----------------------------------------------------------------------------
-- products
-- contentful_id keeps the old Contentful entry id so existing carts/orders
-- (which store that id) can be mapped to the new uuid.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.products (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contentful_id        text UNIQUE,
  name                 text NOT NULL,
  slug                 text NOT NULL UNIQUE,
  price                numeric NOT NULL CHECK (price >= 0),
  original_price       numeric CHECK (original_price IS NULL OR original_price >= 0),
  main_image           text,
  gallery_images       text[] NOT NULL DEFAULT '{}',
  category             text,
  subcategory          text,
  sizes                text[] NOT NULL DEFAULT '{}',
  colors               text[] NOT NULL DEFAULT '{}',
  -- array of {"name": "...", "hex": "#rrggbb"}
  color_swatches       jsonb NOT NULL DEFAULT '[]'::jsonb,
  short_description    text,
  long_description     text,
  sizing_and_fit       text,
  materials_and_care   text,
  stock                integer NOT NULL DEFAULT 0 CHECK (stock >= 0),
  is_featured          boolean NOT NULL DEFAULT false,
  display_on_homepage  boolean NOT NULL DEFAULT false,
  rating               numeric NOT NULL DEFAULT 0,
  review_count         integer NOT NULL DEFAULT 0,
  created_at           timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at           timestamptz NOT NULL DEFAULT timezone('utc'::text, now())
);

-- -----------------------------------------------------------------------------
-- featured_offers (homepage offer banners)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.featured_offers (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contentful_id    text UNIQUE,
  title            text NOT NULL,
  cta_button_text  text,
  cta_link         text,
  image            text,
  created_at       timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at       timestamptz NOT NULL DEFAULT timezone('utc'::text, now())
);

-- -----------------------------------------------------------------------------
-- lookbook (homepage lookbook section; the app only ever reads one entry)
-- "singleton" is always true and UNIQUE, so a second row cannot be inserted.
-- Importers can upsert with ON CONFLICT (singleton).
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.lookbook (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  singleton         boolean NOT NULL DEFAULT true UNIQUE CHECK (singleton),
  contentful_id     text UNIQUE,
  title             text NOT NULL,
  subtitle          text,
  cta_button_text   text,
  cta_link          text,
  background_image  text,
  updated_at        timestamptz NOT NULL DEFAULT timezone('utc'::text, now())
);

-- -----------------------------------------------------------------------------
-- social_posts (homepage social proof grid, shown newest first)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.social_posts (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contentful_id  text UNIQUE,
  image          text,
  post_link      text,
  created_at     timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at     timestamptz NOT NULL DEFAULT timezone('utc'::text, now())
);

-- -----------------------------------------------------------------------------
-- Indexes for the storefront's query patterns (slug lookup, collection pages,
-- featured and homepage lists). The slug index overlaps the UNIQUE index but
-- is kept as requested.
-- -----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_products_slug                ON public.products (slug);
CREATE INDEX IF NOT EXISTS idx_products_category            ON public.products (category);
CREATE INDEX IF NOT EXISTS idx_products_is_featured         ON public.products (is_featured);
CREATE INDEX IF NOT EXISTS idx_products_display_on_homepage ON public.products (display_on_homepage);

-- -----------------------------------------------------------------------------
-- updated_at triggers
-- -----------------------------------------------------------------------------
DROP TRIGGER IF EXISTS set_updated_at ON public.products;
CREATE TRIGGER set_updated_at BEFORE UPDATE ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS set_updated_at ON public.featured_offers;
CREATE TRIGGER set_updated_at BEFORE UPDATE ON public.featured_offers
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS set_updated_at ON public.lookbook;
CREATE TRIGGER set_updated_at BEFORE UPDATE ON public.lookbook
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS set_updated_at ON public.social_posts;
CREATE TRIGGER set_updated_at BEFORE UPDATE ON public.social_posts
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- -----------------------------------------------------------------------------
-- Row Level Security: public read-only. No INSERT/UPDATE/DELETE policies are
-- created, so anon and authenticated users cannot write. The service role
-- bypasses RLS and is used for all admin writes.
-- -----------------------------------------------------------------------------
ALTER TABLE public.products        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.featured_offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lookbook        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_posts    ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read products" ON public.products;
CREATE POLICY "Public read products" ON public.products
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Public read featured_offers" ON public.featured_offers;
CREATE POLICY "Public read featured_offers" ON public.featured_offers
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Public read lookbook" ON public.lookbook;
CREATE POLICY "Public read lookbook" ON public.lookbook
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Public read social_posts" ON public.social_posts;
CREATE POLICY "Public read social_posts" ON public.social_posts
  FOR SELECT TO anon, authenticated USING (true);

-- -----------------------------------------------------------------------------
-- decrement_stock: atomic stock reservation for checkout.
-- A single UPDATE with "stock >= p_qty" in the WHERE clause means two
-- concurrent orders can never drive stock below zero. Returns true if stock
-- was decremented, false if the product doesn't exist, stock is insufficient,
-- or p_qty is not positive (a negative qty would otherwise ADD stock).
-- search_path is pinned to avoid search-path hijacking.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.decrement_stock(p_product_id uuid, p_qty integer)
RETURNS boolean
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  IF p_qty IS NULL OR p_qty <= 0 THEN
    RETURN false;
  END IF;

  UPDATE public.products
     SET stock = stock - p_qty
   WHERE id = p_product_id
     AND stock >= p_qty;

  RETURN FOUND;
END;
$$;

-- Only the server (service role) may call this; block direct client RPC.
REVOKE EXECUTE ON FUNCTION public.decrement_stock(uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT  EXECUTE ON FUNCTION public.decrement_stock(uuid, integer) TO service_role;
