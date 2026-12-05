-- Allow admins with banners.manage or catalog.manage to update respective keys in site_settings
DROP POLICY IF EXISTS "site_settings_banners_write" ON public.site_settings;
CREATE POLICY "site_settings_banners_write" ON public.site_settings
    FOR ALL TO authenticated
    USING (
        key IN ('homepage_gender_cards', 'men_category_cards')
        AND public.admin_has_permission('banners.manage')
    )
    WITH CHECK (
        key IN ('homepage_gender_cards', 'men_category_cards')
        AND public.admin_has_permission('banners.manage')
    );

DROP POLICY IF EXISTS "site_settings_catalog_write" ON public.site_settings;
CREATE POLICY "site_settings_catalog_write" ON public.site_settings
    FOR ALL TO authenticated
    USING (
        key = 'product_details_overrides'
        AND public.admin_has_permission('catalog.manage')
    )
    WITH CHECK (
        key = 'product_details_overrides'
        AND public.admin_has_permission('catalog.manage')
    );
