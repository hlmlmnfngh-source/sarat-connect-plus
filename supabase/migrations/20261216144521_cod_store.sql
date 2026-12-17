-- ============== COD DROPSHIPPING STORE ==============
-- Additive only: the old marketplace tables are left in place.

CREATE TABLE IF NOT EXISTS public.store_products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'عام',
  images TEXT[] NOT NULL DEFAULT '{}',
  video_url TEXT,
  price NUMERIC(10,2) NOT NULL CHECK (price >= 0),
  compare_at_price NUMERIC(10,2) CHECK (compare_at_price IS NULL OR compare_at_price >= 0),
  cost_price NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (cost_price >= 0),
  shipping_fee NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (shipping_fee >= 0),
  supplier TEXT NOT NULL DEFAULT 'زنبيل',
  supplier_sku TEXT,
  stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  is_active BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.store_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number BIGINT GENERATED ALWAYS AS IDENTITY (START WITH 1001) UNIQUE,
  customer_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  country TEXT NOT NULL CHECK (country IN ('SA', 'AE')),
  city TEXT NOT NULL,
  address TEXT NOT NULL,
  notes TEXT,
  currency TEXT NOT NULL DEFAULT 'SAR',
  items JSONB NOT NULL,
  subtotal NUMERIC(10,2) NOT NULL,
  shipping_total NUMERIC(10,2) NOT NULL DEFAULT 0,
  total NUMERIC(10,2) NOT NULL,
  cost_total NUMERIC(10,2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'new'
    CHECK (status IN ('new', 'confirmed', 'shipped', 'delivered', 'refused', 'returned', 'cancelled')),
  admin_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS store_orders_created_idx ON public.store_orders (created_at DESC);
CREATE INDEX IF NOT EXISTS store_orders_status_idx ON public.store_orders (status);

GRANT SELECT ON public.store_products TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.store_products TO authenticated;
GRANT SELECT, UPDATE, DELETE ON public.store_orders TO authenticated;
GRANT ALL ON public.store_products, public.store_orders TO service_role;

ALTER TABLE public.store_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_orders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "store_products_read_active" ON public.store_products
  FOR SELECT TO anon, authenticated USING (is_active);
-- Admins see inactive products through store_products_admin_manage below.
-- (has_role is not executable by anon, so it must not appear in anon policies.)
CREATE POLICY "store_products_admin_manage" ON public.store_products
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "store_orders_admin_read" ON public.store_orders
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "store_orders_admin_update" ON public.store_orders
  FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "store_orders_admin_delete" ON public.store_orders
  FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));

CREATE OR REPLACE FUNCTION public.store_touch_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS store_products_touch ON public.store_products;
CREATE TRIGGER store_products_touch BEFORE UPDATE ON public.store_products
  FOR EACH ROW EXECUTE FUNCTION public.store_touch_updated_at();
DROP TRIGGER IF EXISTS store_orders_touch ON public.store_orders;
CREATE TRIGGER store_orders_touch BEFORE UPDATE ON public.store_orders
  FOR EACH ROW EXECUTE FUNCTION public.store_touch_updated_at();

-- Customers never write to store_orders directly. This function prices the
-- order from store_products, so a visitor cannot change prices in the browser.
-- p_items: [{"product_id": "<uuid>", "quantity": 1}, ...]
CREATE OR REPLACE FUNCTION public.place_store_order(
  p_customer_name TEXT,
  p_phone TEXT,
  p_country TEXT,
  p_city TEXT,
  p_address TEXT,
  p_notes TEXT,
  p_items JSONB
)
RETURNS TABLE (order_id UUID, order_number BIGINT, total NUMERIC)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
#variable_conflict use_column
DECLARE
  v_item JSONB;
  v_product public.store_products%ROWTYPE;
  v_qty INTEGER;
  v_lines JSONB := '[]'::jsonb;
  v_subtotal NUMERIC(10,2) := 0;
  v_shipping NUMERIC(10,2) := 0;
  v_cost NUMERIC(10,2) := 0;
  v_name TEXT := btrim(coalesce(p_customer_name, ''));
  v_phone TEXT := regexp_replace(coalesce(p_phone, ''), '[^0-9+]', '', 'g');
  v_id UUID;
  v_number BIGINT;
BEGIN
  IF char_length(v_name) < 2 OR char_length(v_name) > 100 THEN
    RAISE EXCEPTION 'invalid_name';
  END IF;
  IF p_country NOT IN ('SA', 'AE') THEN
    RAISE EXCEPTION 'invalid_country';
  END IF;
  IF p_country = 'SA' AND v_phone !~ '^(\+?966|0)?5[0-9]{8}$' THEN
    RAISE EXCEPTION 'invalid_phone';
  END IF;
  IF p_country = 'AE' AND v_phone !~ '^(\+?971|0)?5[0-9]{8}$' THEN
    RAISE EXCEPTION 'invalid_phone';
  END IF;
  IF char_length(btrim(coalesce(p_city, ''))) < 2 OR char_length(btrim(coalesce(p_address, ''))) < 5 THEN
    RAISE EXCEPTION 'invalid_address';
  END IF;
  IF jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 OR jsonb_array_length(p_items) > 20 THEN
    RAISE EXCEPTION 'invalid_items';
  END IF;

  -- Simple flood guard: at most 3 orders per phone in 10 minutes.
  IF (SELECT count(*) FROM public.store_orders o
      WHERE o.phone = v_phone AND o.created_at > now() - interval '10 minutes') >= 3 THEN
    RAISE EXCEPTION 'too_many_orders';
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    v_qty := coalesce((v_item->>'quantity')::int, 0);
    IF v_qty < 1 OR v_qty > 10 THEN
      RAISE EXCEPTION 'invalid_quantity';
    END IF;
    SELECT * INTO v_product FROM public.store_products
      WHERE id = (v_item->>'product_id')::uuid AND is_active
      FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'product_unavailable';
    END IF;
    IF v_product.stock < v_qty THEN
      RAISE EXCEPTION 'out_of_stock';
    END IF;
    UPDATE public.store_products SET stock = stock - v_qty WHERE id = v_product.id;

    v_subtotal := v_subtotal + v_product.price * v_qty;
    v_shipping := greatest(v_shipping, v_product.shipping_fee);
    v_cost := v_cost + v_product.cost_price * v_qty;
    v_lines := v_lines || jsonb_build_object(
      'product_id', v_product.id,
      'name', v_product.name,
      'supplier_sku', v_product.supplier_sku,
      'quantity', v_qty,
      'unit_price', v_product.price,
      'unit_cost', v_product.cost_price
    );
  END LOOP;

  INSERT INTO public.store_orders (
    customer_name, phone, country, city, address, notes, currency,
    items, subtotal, shipping_total, total, cost_total
  ) VALUES (
    v_name, v_phone, p_country, btrim(p_city), btrim(p_address),
    nullif(left(btrim(coalesce(p_notes, '')), 500), ''),
    CASE WHEN p_country = 'AE' THEN 'AED' ELSE 'SAR' END,
    v_lines, v_subtotal, v_shipping, v_subtotal + v_shipping, v_cost + v_shipping
  )
  RETURNING id, store_orders.order_number INTO v_id, v_number;

  RETURN QUERY SELECT v_id, v_number, v_subtotal + v_shipping;
END;
$$;

REVOKE ALL ON FUNCTION public.place_store_order(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.place_store_order(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB) TO anon, authenticated;

-- Product images bucket (public read, admin write).
INSERT INTO storage.buckets (id, name, public)
VALUES ('store-products', 'store-products', true)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "store_products_images_read" ON storage.objects
  FOR SELECT USING (bucket_id = 'store-products');
CREATE POLICY "store_products_images_admin_write" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'store-products' AND public.has_role(auth.uid(), 'admin'));
CREATE POLICY "store_products_images_admin_update" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'store-products' AND public.has_role(auth.uid(), 'admin'));
CREATE POLICY "store_products_images_admin_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'store-products' AND public.has_role(auth.uid(), 'admin'));
