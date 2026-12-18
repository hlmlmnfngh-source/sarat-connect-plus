-- Already applied to the live database on 2026-12-16; this file records it so
-- the repo's migration history matches the database.
DROP POLICY IF EXISTS "store_products_read_active" ON public.store_products;
CREATE POLICY "store_products_read_active" ON public.store_products
  FOR SELECT TO anon, authenticated USING (is_active);
