-- Homepage hero (image-only banners).
-- Review, then run manually in the Supabase SQL editor. Idempotent: safe to
-- re-run, and safe whether or not an earlier is_hero/hero_order migration ran.
-- RLS unchanged: products already has public SELECT; writes use the service role.

alter table public.products
  add column if not exists is_hero boolean not null default false,
  add column if not exists hero_order integer,
  add column if not exists hero_image_desktop text,
  add column if not exists hero_image_mobile text;

create index if not exists products_is_hero_idx
  on public.products (is_hero, hero_order)
  where is_hero;

-- Defense in depth: banner URLs must be Cloudinary URLs.
-- NOT VALID = existing rows are not re-checked; new and updated rows are.
alter table public.products drop constraint if exists products_hero_images_host_chk;
alter table public.products add constraint products_hero_images_host_chk check (
  (hero_image_desktop is null or hero_image_desktop like 'https://res.cloudinary.com/%')
  and
  (hero_image_mobile is null or hero_image_mobile like 'https://res.cloudinary.com/%')
) not valid;
