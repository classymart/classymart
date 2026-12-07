-- Supabase schema export, pasted here for reference (last synced after running
-- migrations 004, 005_categories.sql and 005b_categories_map.sql).
-- WARNING: This file is for context only and is not meant to be run.
-- Table order and constraints may not be valid for execution.
-- It does not include indexes, RLS policies, triggers or sequences. Those live in
-- supabase/migrations/. Types shown as ARRAY are text[] columns.
-- products.category -> categories.slug is ON UPDATE/DELETE RESTRICT (see 005b).

CREATE TABLE public.orders (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  customer_name text NOT NULL,
  customer_phone text NOT NULL,
  customer_address text NOT NULL,
  customer_city text NOT NULL,
  customer_email text,
  ordered_products jsonb NOT NULL,
  subtotal numeric NOT NULL,
  shipping_cost numeric NOT NULL DEFAULT '0'::numeric,
  total_amount numeric NOT NULL,
  payment_method text NOT NULL,
  payment_status text NOT NULL,
  order_status text NOT NULL,
  user_id uuid,
  order_number integer NOT NULL DEFAULT nextval('order_number_seq'::regclass) UNIQUE,
  CONSTRAINT orders_pkey PRIMARY KEY (id),
  CONSTRAINT orders_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id)
);
CREATE TABLE public.profiles (
  id uuid NOT NULL,
  role text NOT NULL DEFAULT 'customer'::text CHECK (role = ANY (ARRAY['customer'::text, 'admin'::text])),
  full_name text,
  created_at timestamp with time zone NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at timestamp with time zone NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT profiles_pkey PRIMARY KEY (id),
  CONSTRAINT profiles_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id)
);
CREATE TABLE public.products (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  contentful_id text UNIQUE,
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  price numeric NOT NULL CHECK (price >= 0::numeric),
  original_price numeric CHECK (original_price IS NULL OR original_price >= 0::numeric),
  main_image text,
  gallery_images ARRAY NOT NULL DEFAULT '{}'::text[],
  category text,
  subcategory text,
  sizes ARRAY NOT NULL DEFAULT '{}'::text[],
  colors ARRAY NOT NULL DEFAULT '{}'::text[],
  color_swatches jsonb NOT NULL DEFAULT '[]'::jsonb,
  short_description text,
  long_description text,
  sizing_and_fit text,
  materials_and_care text,
  stock integer NOT NULL DEFAULT 0 CHECK (stock >= 0),
  is_featured boolean NOT NULL DEFAULT false,
  display_on_homepage boolean NOT NULL DEFAULT false,
  rating numeric NOT NULL DEFAULT 0,
  review_count integer NOT NULL DEFAULT 0,
  created_at timestamp with time zone NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at timestamp with time zone NOT NULL DEFAULT timezone('utc'::text, now()),
  is_hero boolean NOT NULL DEFAULT false,
  hero_order integer,
  hero_image_desktop text,
  hero_image_mobile text,
  CONSTRAINT products_pkey PRIMARY KEY (id),
  CONSTRAINT products_category_fk FOREIGN KEY (category) REFERENCES public.categories(slug)
);
CREATE TABLE public.featured_offers (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  contentful_id text UNIQUE,
  title text NOT NULL,
  cta_button_text text,
  cta_link text,
  image text,
  created_at timestamp with time zone NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at timestamp with time zone NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT featured_offers_pkey PRIMARY KEY (id)
);
CREATE TABLE public.lookbook (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  singleton boolean NOT NULL DEFAULT true UNIQUE CHECK (singleton),
  contentful_id text UNIQUE,
  title text NOT NULL,
  subtitle text,
  cta_button_text text,
  cta_link text,
  background_image text,
  updated_at timestamp with time zone NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT lookbook_pkey PRIMARY KEY (id)
);
CREATE TABLE public.social_posts (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  contentful_id text UNIQUE,
  image text,
  post_link text,
  created_at timestamp with time zone NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at timestamp with time zone NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT social_posts_pkey PRIMARY KEY (id)
);
CREATE TABLE public.categories (
  slug text NOT NULL CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::text),
  name text NOT NULL CHECK (length(TRIM(BOTH FROM name)) >= 1 AND length(TRIM(BOTH FROM name)) <= 60),
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamp with time zone NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at timestamp with time zone NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT categories_pkey PRIMARY KEY (slug)
);