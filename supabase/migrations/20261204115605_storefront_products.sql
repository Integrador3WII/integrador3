create function public.storefront_products()
returns table(product_id uuid, product_name text, description text, category text,
  image_path text, min_quantity integer, max_quantity integer, allows_customization boolean, variants jsonb)
language sql stable security invoker set search_path = '' as $$
  select p.id, p.name, p.description, c.name, p.image_path, p.min_order_quantity,
         p.max_order_quantity, p.allows_customization,
         coalesce((select jsonb_agg(jsonb_build_object(
           'variant_id', v.id, 'color', v.color_name, 'size', v.size_code, 'base_price', v.base_price
         ) order by v.color_name, v.size_code, v.id)
         from public.product_variants v where v.product_id = p.id and v.status = 'active'), '[]'::jsonb)
  from public.products p join public.categories c on c.id = p.category_id
  where p.status = 'active' and c.is_active;
$$;
revoke all on function public.storefront_products() from public, anon, authenticated;
grant execute on function public.storefront_products() to anon, authenticated;
notify pgrst, 'reload schema';
