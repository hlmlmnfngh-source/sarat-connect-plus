-- 1. Owner email on each new store order. place_store_order stays as is; the
--    store-order-notify function sends the email once and stamps the order.
ALTER TABLE public.store_orders
  ADD COLUMN IF NOT EXISTS owner_notified_at timestamptz;

-- 2. Keep the wholesale cost and supplier details private. store_products was
--    readable in full by anyone, so a visitor (or a competitor) could read the
--    Zambeel cost and SKU of every product from the network tab. Visitors now
--    read the public columns only; the owner reads everything through
--    admin_store_products().
-- Supabase's default privileges had also given anon and authenticated every
-- right on both store tables (RLS still guarded the rows); keep only what the
-- store uses.
REVOKE ALL ON public.store_products, public.store_orders FROM anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.store_products TO authenticated;
GRANT SELECT, UPDATE, DELETE ON public.store_orders TO authenticated;
GRANT SELECT (
  id, slug, name, description, category, images, video_url, price,
  compare_at_price, shipping_fee, stock, is_active, sort_order,
  created_at, updated_at
) ON public.store_products TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.admin_store_products()
RETURNS SETOF public.store_products
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'not_allowed';
  END IF;
  RETURN QUERY
    SELECT * FROM public.store_products
    ORDER BY sort_order, created_at DESC;
END $$;
REVOKE EXECUTE ON FUNCTION public.admin_store_products() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_store_products() TO authenticated;
