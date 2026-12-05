-- =============================================================================
-- PERSIST NIMBUSPOST COURIER / AWB TRACKING ON ORDERS
-- =============================================================================
-- Stores AWB number, courier name, and live tracking URL returned at checkout
-- (or later assigned) so tracking persists across devices and browsers.
--
-- How to run: Supabase Dashboard -> SQL Editor -> New query -> paste -> Run.
-- Safe to run more than once.
-- =============================================================================

ALTER TABLE public.orders
    ADD COLUMN IF NOT EXISTS awb_code     TEXT,
    ADD COLUMN IF NOT EXISTS courier_name TEXT,
    ADD COLUMN IF NOT EXISTS tracking_url TEXT;

CREATE INDEX IF NOT EXISTS idx_orders_awb_code
    ON public.orders (awb_code)
    WHERE awb_code IS NOT NULL;

NOTIFY pgrst, 'reload schema';
