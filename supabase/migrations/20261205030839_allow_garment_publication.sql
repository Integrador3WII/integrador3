-- A garment can be published before individual sizes and colors are offered.
drop trigger if exists products_check_publication on public.products;
drop function if exists private.check_catalog_publication();
