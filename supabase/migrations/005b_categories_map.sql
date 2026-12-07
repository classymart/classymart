-- Categories PART B: link products to categories with a foreign key.
-- Run AFTER 005_categories.sql, and AFTER you have created the categories in
-- /admin/categories and re-picked the category on every product by hand.
--
-- Step 1 stops with a clear error that lists the product slugs whose category is
-- not null and not in public.categories. Nothing is changed in that case: fix those
-- products in the admin, then run this file again. Safe to re-run.

do $$
declare
  bad text;
begin
  select string_agg(slug || ' (' || category || ')', ', ' order by slug)
    into bad
  from public.products p
  where p.category is not null
    and not exists (select 1 from public.categories c where c.slug = p.category);

  if bad is not null then
    raise exception 'Cannot add the category link. These products have a category that is not in public.categories: %. Open each in /admin/products and choose a category, then run this file again.', bad;
  end if;
end $$;

-- Step 2: the foreign key (NOT VALID first, then validate).
alter table public.products drop constraint if exists products_category_fk;
alter table public.products
  add constraint products_category_fk
  foreign key (category) references public.categories (slug)
  on update restrict on delete restrict
  not valid;
alter table public.products validate constraint products_category_fk;

-- Step 3: indexes for the collection pages (same as 005_categories.sql; safe to repeat).
create index if not exists products_category_created_idx on public.products (category, created_at desc);
create index if not exists products_created_idx on public.products (created_at desc);
create index if not exists products_price_idx on public.products (price);
