-- Allow admins with 'orders.manage' permission to update storefront delivery_settings in site_settings.
DROP POLICY IF EXISTS "site_settings_delivery_write" ON public.site_settings;

CREATE POLICY "site_settings_delivery_write" ON public.site_settings
    FOR ALL TO authenticated
    USING (key = 'delivery_settings' AND public.admin_has_permission('orders.manage'))
    WITH CHECK (key = 'delivery_settings' AND public.admin_has_permission('orders.manage'));
