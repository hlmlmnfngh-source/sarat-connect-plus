-- Signed-in users cannot execute has_role(), so every RLS policy that called it
-- failed with "permission denied" and the store dashboard could not load orders.
-- Policies now call a no-argument SECURITY DEFINER helper that only answers for
-- the current user.

CREATE OR REPLACE FUNCTION public.is_current_user_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT public.has_role(auth.uid(), 'admin');
$$;
REVOKE ALL ON FUNCTION public.is_current_user_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_current_user_admin() TO authenticated;

DROP POLICY IF EXISTS "store_products_admin_manage" ON public.store_products;
CREATE POLICY "store_products_admin_manage" ON public.store_products
  FOR ALL TO authenticated
  USING (public.is_current_user_admin())
  WITH CHECK (public.is_current_user_admin());

DROP POLICY IF EXISTS "store_orders_admin_read" ON public.store_orders;
CREATE POLICY "store_orders_admin_read" ON public.store_orders
  FOR SELECT TO authenticated USING (public.is_current_user_admin());
DROP POLICY IF EXISTS "store_orders_admin_update" ON public.store_orders;
CREATE POLICY "store_orders_admin_update" ON public.store_orders
  FOR UPDATE TO authenticated
  USING (public.is_current_user_admin())
  WITH CHECK (public.is_current_user_admin());
DROP POLICY IF EXISTS "store_orders_admin_delete" ON public.store_orders;
CREATE POLICY "store_orders_admin_delete" ON public.store_orders
  FOR DELETE TO authenticated USING (public.is_current_user_admin());

DROP POLICY IF EXISTS "contact_messages_admin_read" ON public.contact_messages;
CREATE POLICY "contact_messages_admin_read" ON public.contact_messages
  FOR SELECT TO authenticated USING (public.is_current_user_admin());

DROP POLICY IF EXISTS "categories_admin_manage" ON public.categories;
CREATE POLICY "categories_admin_manage" ON public.categories
  FOR ALL TO authenticated
  USING (public.is_current_user_admin())
  WITH CHECK (public.is_current_user_admin());

DROP POLICY IF EXISTS "store_products_images_admin_write" ON storage.objects;
CREATE POLICY "store_products_images_admin_write" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'store-products' AND public.is_current_user_admin());
DROP POLICY IF EXISTS "store_products_images_admin_update" ON storage.objects;
CREATE POLICY "store_products_images_admin_update" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'store-products' AND public.is_current_user_admin());
DROP POLICY IF EXISTS "store_products_images_admin_delete" ON storage.objects;
CREATE POLICY "store_products_images_admin_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'store-products' AND public.is_current_user_admin());
