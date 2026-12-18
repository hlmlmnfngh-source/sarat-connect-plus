-- Store categories with one level of subcategories (e.g. إلكترونيات > سماعات).
-- Products point at a category with category_id; the old free-text
-- store_products.category column stays for now as a fallback label.

CREATE TABLE IF NOT EXISTS public.store_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  icon TEXT,
  image_url TEXT,
  parent_id UUID REFERENCES public.store_categories(id) ON DELETE CASCADE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (parent_id IS NULL OR parent_id <> id)
);
CREATE INDEX IF NOT EXISTS store_categories_parent_idx ON public.store_categories (parent_id, sort_order);

DROP TRIGGER IF EXISTS store_categories_touch ON public.store_categories;
CREATE TRIGGER store_categories_touch BEFORE UPDATE ON public.store_categories
  FOR EACH ROW EXECUTE FUNCTION public.store_touch_updated_at();

ALTER TABLE public.store_categories ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.store_categories FROM anon, authenticated;
GRANT SELECT ON public.store_categories TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.store_categories TO authenticated;
GRANT ALL ON public.store_categories TO service_role;

CREATE POLICY "store_categories_read_active" ON public.store_categories
  FOR SELECT TO anon, authenticated USING (is_active);
CREATE POLICY "store_categories_admin_manage" ON public.store_categories
  FOR ALL TO authenticated
  USING (public.is_current_user_admin())
  WITH CHECK (public.is_current_user_admin());

ALTER TABLE public.store_products
  ADD COLUMN IF NOT EXISTS category_id UUID REFERENCES public.store_categories(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS store_products_category_idx ON public.store_products (category_id);
GRANT SELECT (category_id) ON public.store_products TO anon, authenticated;

-- Starter categories, like a typical Gulf store. Edit or hide them from /admin/store.
WITH top(slug, name, icon, sort_order) AS (
  VALUES
    ('men', 'ملابس رجالية وشبابية', '👕', 10),
    ('women', 'ملابس نسائية', '👗', 20),
    ('kids', 'الأطفال', '🧸', 30),
    ('electronics', 'إلكترونيات', '🎧', 40),
    ('home-kitchen', 'البيت والمطبخ', '🏠', 50),
    ('beauty', 'العناية والجمال', '💄', 60),
    ('sports', 'الرياضة واللياقة', '🏋️', 70),
    ('car', 'إكسسوارات السيارات', '🚗', 80),
    ('gifts', 'هدايا ومجوهرات', '🎁', 90)
)
INSERT INTO public.store_categories (slug, name, icon, sort_order)
SELECT slug, name, icon, sort_order FROM top
ON CONFLICT (slug) DO NOTHING;

WITH sub(parent_slug, slug, name, sort_order) AS (
  VALUES
    ('men', 'men-tshirts', 'تيشيرتات', 1),
    ('men', 'men-pants', 'بناطيل وجينز', 2),
    ('men', 'men-hoodies', 'هوديز وجاكيتات', 3),
    ('men', 'men-shoes', 'أحذية رجالية', 4),
    ('men', 'men-accessories', 'إكسسوارات رجالية', 5),
    ('women', 'women-dresses', 'فساتين', 1),
    ('women', 'women-abayas', 'عبايات', 2),
    ('women', 'women-bags', 'شنط', 3),
    ('women', 'women-shoes', 'أحذية نسائية', 4),
    ('kids', 'kids-clothes', 'ملابس أطفال', 1),
    ('kids', 'kids-toys', 'ألعاب أطفال', 2),
    ('electronics', 'headphones', 'سماعات', 1),
    ('electronics', 'phone-accessories', 'إكسسوارات الجوال', 2),
    ('electronics', 'smart-watches', 'ساعات ذكية', 3),
    ('electronics', 'gaming', 'ألعاب إلكترونية', 4),
    ('home-kitchen', 'kitchen-tools', 'أدوات المطبخ', 1),
    ('home-kitchen', 'home-decor', 'ديكور وإضاءة', 2),
    ('home-kitchen', 'cleaning', 'تنظيف وتنظيم', 3),
    ('beauty', 'skin-care', 'العناية بالبشرة', 1),
    ('beauty', 'hair-care', 'العناية بالشعر', 2),
    ('beauty', 'perfumes', 'عطور', 3),
    ('sports', 'fitness', 'أدوات اللياقة', 1),
    ('sports', 'camping', 'رحلات وتخييم', 2),
    ('gifts', 'jewelry', 'مجوهرات وإكسسوارات', 1),
    ('gifts', 'gift-sets', 'هدايا جاهزة', 2)
)
INSERT INTO public.store_categories (slug, name, parent_id, sort_order)
SELECT sub.slug, sub.name, p.id, sub.sort_order
FROM sub JOIN public.store_categories p ON p.slug = sub.parent_slug
ON CONFLICT (slug) DO NOTHING;
