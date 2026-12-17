-- Charge UAE orders in AED instead of reusing the SAR number.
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
  -- Prices are stored in SAR. UAE orders are charged in AED at the fixed
  -- SAR/AED peg (3.6725 / 3.75), rounded up to whole dirhams for selling prices.
  v_rate NUMERIC := CASE WHEN p_country = 'AE' THEN 0.9793 ELSE 1 END;
  v_unit NUMERIC(10,2);
  v_unit_cost NUMERIC(10,2);
  v_ship NUMERIC(10,2);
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

    v_unit := CASE WHEN v_rate = 1 THEN v_product.price ELSE ceil(v_product.price * v_rate) END;
    v_ship := CASE WHEN v_rate = 1 THEN v_product.shipping_fee ELSE ceil(v_product.shipping_fee * v_rate) END;
    v_unit_cost := round(v_product.cost_price * v_rate, 2);

    v_subtotal := v_subtotal + v_unit * v_qty;
    v_shipping := greatest(v_shipping, v_ship);
    v_cost := v_cost + v_unit_cost * v_qty;
    v_lines := v_lines || jsonb_build_object(
      'product_id', v_product.id,
      'name', v_product.name,
      'supplier_sku', v_product.supplier_sku,
      'quantity', v_qty,
      'unit_price', v_unit,
      'unit_cost', v_unit_cost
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

