-- =============================================================================
-- PHASE 3: LOCK DOWN STORE DATA TO ADMIN ROLES
-- =============================================================================
-- Run ONLY AFTER:
--   1. 20261202_01_admin_rbac.sql and 20261202_02_admin_security.sql are run,
--   2. you have signed in to /admin with your own Super Admin account, and
--   3. the site has been redeployed with the matching code (place_order /
--      customer_orders / deduct_stock calls).
--
-- What changes:
--   * Customers (not signed in) can still: browse active products, banners,
--     coupons and footer; place orders; request size exchanges; look up THEIR
--     orders through customer_orders(); decrement stock through deduct_stock().
--   * Customers can NO LONGER: read everyone's orders (names, phones,
--     addresses), edit or delete products, prices, stock, coupons, banners,
--     footer, or upload/overwrite product images.
--   * Admins can only do what their role allows (admin_has_permission()).
--
-- Scripts or tools that write products with the public (anon) key will stop
-- working after this. Use a signed-in admin account or the service-role key.
--
-- Undo: 20261202_03_UNDO_lock_down_tables.sql restores the old open policies.
-- =============================================================================

-- 1. Remove every existing policy on these tables (whatever it is named) -------------
DO $$
DECLARE
    r RECORD;
BEGIN
    FOR r IN
        SELECT schemaname, tablename, policyname
          FROM pg_policies
         WHERE schemaname = 'public'
           AND tablename IN ('products', 'product_variants', 'orders', 'coupons',
                             'hero_slides', 'returns_exchanges', 'site_settings')
    LOOP
        EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I', r.policyname, r.schemaname, r.tablename);
    END LOOP;
END $$;

ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hero_slides ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.returns_exchanges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;

-- 2. PRODUCTS & VARIANTS -------------------------------------------------------------
CREATE POLICY "products_read" ON public.products
    FOR SELECT USING (is_active OR public.admin_has_permission('catalog.manage'));
CREATE POLICY "products_insert" ON public.products
    FOR INSERT TO authenticated WITH CHECK (public.admin_has_permission('catalog.manage'));
CREATE POLICY "products_update" ON public.products
    FOR UPDATE TO authenticated
    USING (public.admin_has_permission('catalog.manage'))
    WITH CHECK (public.admin_has_permission('catalog.manage'));
CREATE POLICY "products_delete" ON public.products
    FOR DELETE TO authenticated USING (public.admin_has_permission('catalog.delete'));

CREATE POLICY "variants_read" ON public.product_variants FOR SELECT USING (true);
CREATE POLICY "variants_insert" ON public.product_variants
    FOR INSERT TO authenticated WITH CHECK (public.admin_has_permission('catalog.manage'));
CREATE POLICY "variants_update" ON public.product_variants
    FOR UPDATE TO authenticated
    USING (public.admin_has_permission('catalog.manage'))
    WITH CHECK (public.admin_has_permission('catalog.manage'));
CREATE POLICY "variants_delete" ON public.product_variants
    FOR DELETE TO authenticated USING (public.admin_has_permission('catalog.manage'));

-- 3. ORDERS --------------------------------------------------------------------------
-- New orders: anyone may insert, but statuses are forced server-side.
CREATE OR REPLACE FUNCTION public.orders_sanitize_new()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
    IF public.admin_has_permission('orders.manage') THEN
        RETURN NEW; -- admins creating orders manually keep what they set
    END IF;
    NEW.order_status := 'PENDING';
    IF NEW.payment_method = 'COD' THEN
        NEW.payment_status := 'PENDING';
    ELSIF NEW.payment_status NOT IN ('PAID', 'PENDING') THEN
        NEW.payment_status := 'PENDING';
    END IF;
    NEW.created_at := now();
    IF jsonb_typeof(NEW.items) <> 'array' OR jsonb_array_length(NEW.items) = 0 OR jsonb_array_length(NEW.items) > 50 THEN
        RAISE EXCEPTION 'Order must contain 1-50 items';
    END IF;
    IF NEW.total_amount < 0 OR NEW.subtotal < 0 THEN
        RAISE EXCEPTION 'Invalid order amount';
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_orders_sanitize_new ON public.orders;
CREATE TRIGGER trg_orders_sanitize_new
    BEFORE INSERT ON public.orders
    FOR EACH ROW EXECUTE FUNCTION public.orders_sanitize_new();

CREATE POLICY "orders_insert_anyone" ON public.orders FOR INSERT WITH CHECK (true);
CREATE POLICY "orders_read_admin" ON public.orders
    FOR SELECT TO authenticated
    USING (
        public.admin_has_permission('orders.view')
        OR public.admin_has_permission('orders.manage')
        OR public.admin_has_permission('finance.view')
        OR public.admin_has_permission('security.manage')
    );
CREATE POLICY "orders_update_admin" ON public.orders
    FOR UPDATE TO authenticated
    USING (public.admin_has_permission('orders.manage') OR public.admin_has_permission('security.manage'))
    WITH CHECK (public.admin_has_permission('orders.manage') OR public.admin_has_permission('security.manage'));
CREATE POLICY "orders_delete_super" ON public.orders
    FOR DELETE TO authenticated USING (public.admin_is_super());

-- Customer order lookup (profile page). Returns only orders matching the given
-- e-mail or phone, instead of exposing the whole table.
CREATE OR REPLACE FUNCTION public.customer_orders(p_email TEXT DEFAULT NULL, p_phone TEXT DEFAULT NULL)
RETURNS SETOF public.orders
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
    SELECT o.*
      FROM public.orders o
     WHERE (nullif(trim(p_email), '') IS NOT NULL AND lower(o.customer_email) = lower(trim(p_email)))
        OR (length(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g')) >= 10
            AND right(regexp_replace(o.customer_phone, '\D', '', 'g'), 10)
                = right(regexp_replace(p_phone, '\D', '', 'g'), 10))
     ORDER BY o.created_at DESC
     LIMIT 100
$$;

GRANT EXECUTE ON FUNCTION public.customer_orders(TEXT, TEXT) TO anon, authenticated;

-- Stock decrement at checkout (customers can no longer edit variants directly).
-- p_items: [{"productId": "<uuid | slug | name>", "size": "UK 8", "quantity": 1}, ...]
CREATE OR REPLACE FUNCTION public.deduct_stock(p_items JSONB)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
    it JSONB;
    v_ref TEXT;
    v_qty INT;
    v_product UUID;
BEGIN
    IF jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) > 50 THEN
        RAISE EXCEPTION 'Invalid items';
    END IF;
    FOR it IN SELECT * FROM jsonb_array_elements(p_items) LOOP
        v_ref := it ->> 'productId';
        v_qty := least(greatest(coalesce((it ->> 'quantity')::INT, 0), 0), 20);
        CONTINUE WHEN v_ref IS NULL OR v_qty = 0;
        SELECT p.id INTO v_product
          FROM public.products p
         WHERE p.id::TEXT = v_ref OR p.slug = v_ref OR p.slug = split_part(v_ref, '-', 1) OR p.name = v_ref
         LIMIT 1;
        CONTINUE WHEN v_product IS NULL;
        UPDATE public.product_variants
           SET stock = greatest(0, stock - v_qty)
         WHERE product_id = v_product AND size = it ->> 'size';
        UPDATE public.products
           SET total_sold = coalesce(total_sold, 0) + v_qty
         WHERE id = v_product;
    END LOOP;
END;
$$;

GRANT EXECUTE ON FUNCTION public.deduct_stock(JSONB) TO anon, authenticated;

-- 4. COUPONS (codes stay readable so checkout can validate them) --------------------
CREATE POLICY "coupons_read" ON public.coupons FOR SELECT USING (true);
CREATE POLICY "coupons_write" ON public.coupons
    FOR ALL TO authenticated
    USING (public.admin_has_permission('coupons.manage'))
    WITH CHECK (public.admin_has_permission('coupons.manage'));

-- 5. HERO BANNERS -------------------------------------------------------------------
CREATE POLICY "hero_slides_read" ON public.hero_slides FOR SELECT USING (true);
CREATE POLICY "hero_slides_write" ON public.hero_slides
    FOR ALL TO authenticated
    USING (public.admin_has_permission('banners.manage'))
    WITH CHECK (public.admin_has_permission('banners.manage'));

-- 6. SIZE EXCHANGES -----------------------------------------------------------------
CREATE POLICY "returns_insert_anyone" ON public.returns_exchanges FOR INSERT WITH CHECK (true);
CREATE POLICY "returns_read_admin" ON public.returns_exchanges
    FOR SELECT TO authenticated
    USING (public.admin_has_permission('returns.manage') OR public.admin_has_permission('orders.view'));
CREATE POLICY "returns_update_admin" ON public.returns_exchanges
    FOR UPDATE TO authenticated
    USING (public.admin_has_permission('returns.manage'))
    WITH CHECK (public.admin_has_permission('returns.manage'));
CREATE POLICY "returns_delete_admin" ON public.returns_exchanges
    FOR DELETE TO authenticated USING (public.admin_has_permission('returns.manage'));

-- 7. SITE SETTINGS (footer etc.) ----------------------------------------------------
CREATE POLICY "site_settings_read" ON public.site_settings FOR SELECT USING (true);
CREATE POLICY "site_settings_write" ON public.site_settings
    FOR ALL TO authenticated
    USING (public.admin_has_permission('footer.manage') OR public.admin_is_super())
    WITH CHECK (public.admin_has_permission('footer.manage') OR public.admin_is_super());

-- 8. PRODUCT IMAGE UPLOADS ----------------------------------------------------------
-- Drop any existing write policy for this bucket, whatever it is named.
DO $$
DECLARE
    r RECORD;
BEGIN
    FOR r IN
        SELECT policyname FROM pg_policies
         WHERE schemaname = 'storage' AND tablename = 'objects'
           AND cmd <> 'SELECT'
           AND (coalesce(qual, '') || coalesce(with_check, '')) LIKE '%product-images%'
    LOOP
        EXECUTE format('DROP POLICY IF EXISTS %I ON storage.objects', r.policyname);
    END LOOP;
END $$;
DROP POLICY IF EXISTS "product_images_admin_insert" ON storage.objects;
DROP POLICY IF EXISTS "product_images_admin_update" ON storage.objects;
DROP POLICY IF EXISTS "product_images_admin_delete" ON storage.objects;

CREATE POLICY "product_images_admin_insert" ON storage.objects
    FOR INSERT TO authenticated
    WITH CHECK (bucket_id = 'product-images'
                AND (public.admin_has_permission('catalog.manage') OR public.admin_has_permission('banners.manage')));
CREATE POLICY "product_images_admin_update" ON storage.objects
    FOR UPDATE TO authenticated
    USING (bucket_id = 'product-images'
           AND (public.admin_has_permission('catalog.manage') OR public.admin_has_permission('banners.manage')));
CREATE POLICY "product_images_admin_delete" ON storage.objects
    FOR DELETE TO authenticated
    USING (bucket_id = 'product-images' AND public.admin_has_permission('catalog.delete'));
-- Public read of product-images ("Public Access to product-images") is unchanged.
