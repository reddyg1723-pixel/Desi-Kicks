-- =============================================================================
-- UNDO PHASE 3 — emergency only.
-- Restores the old OPEN policies (anyone with the public key can read all
-- orders and edit products). Use only if Phase 3 broke something urgent, then
-- fix and re-run 20261202_03_lock_down_tables.sql.
-- =============================================================================

DO $$
DECLARE
    r RECORD;
BEGIN
    FOR r IN
        SELECT schemaname, tablename, policyname FROM pg_policies
         WHERE schemaname = 'public'
           AND tablename IN ('products', 'product_variants', 'orders', 'coupons',
                             'hero_slides', 'returns_exchanges', 'site_settings')
    LOOP
        EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I', r.policyname, r.schemaname, r.tablename);
    END LOOP;
END $$;

DROP TRIGGER IF EXISTS trg_orders_sanitize_new ON public.orders;

CREATE POLICY "open_all" ON public.products FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "open_all" ON public.product_variants FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "open_all" ON public.orders FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "open_read" ON public.coupons FOR SELECT USING (true);
CREATE POLICY "admin_write" ON public.coupons FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "open_all" ON public.hero_slides FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "open_all" ON public.returns_exchanges FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "open_all" ON public.site_settings FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "product_images_admin_insert" ON storage.objects;
DROP POLICY IF EXISTS "product_images_admin_update" ON storage.objects;
DROP POLICY IF EXISTS "product_images_admin_delete" ON storage.objects;
DROP POLICY IF EXISTS "Allow uploads to product-images" ON storage.objects;
CREATE POLICY "Allow uploads to product-images" ON storage.objects
    FOR INSERT WITH CHECK (bucket_id = 'product-images');
