-- Categories as a single source of truth (PART A: safe to run now).
-- Review, then run manually in the Supabase SQL editor. Idempotent.
-- Does NOT touch products. Until part B runs, the site keeps working: if this
-- table is missing or empty, the app derives categories from products.category.
-- Slugs are immutable by design (renaming only changes "name"), so URLs never break.
-- RLS: public read; writes happen only through the service role (admin actions).

create table if not exists public.categories (
  slug        text primary key check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name        text not null check (length(trim(name)) between 1 and 60),
  sort_order  integer not null default 0,
  is_active   boolean not null default true,
  created_at  timestamptz not null default timezone('utc'::text, now()),
  updated_at  timestamptz not null default timezone('utc'::text, now())
);

alter table public.categories enable row level security;

drop policy if exists "categories public read" on public.categories;
create policy "categories public read" on public.categories for select using (true);

drop trigger if exists set_updated_at on public.categories;
create trigger set_updated_at before update on public.categories
  for each row execute function public.handle_updated_at();

-- Indexes for the collection pages (filter by category, sort by date or price).
create index if not exists products_category_created_idx on public.products (category, created_at desc);
create index if not exists products_created_idx on public.products (created_at desc);
create index if not exists products_price_idx on public.products (price);
