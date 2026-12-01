-- =============================================================================
-- HERO BANNERS PER PAGE
-- =============================================================================
-- Lets the admin panel keep a separate hero banner carousel for each storefront
-- page (Homepage, All collections, Men, Women, Kids and
-- the Login page).
--
-- Additive only: adds columns to public.hero_slides and relaxes NOT NULL on the
-- text columns so image-only banners can be saved. Existing rows become
-- homepage banners. No data is deleted and no policy is changed.
--
-- How to run: Supabase Dashboard -> SQL Editor -> New query -> paste -> Run.
-- Safe to run more than once.
-- =============================================================================

-- 1. Make sure the table exists (it does on the live project; kept for fresh setups)
CREATE TABLE IF NOT EXISTS public.hero_slides (
    id            TEXT PRIMARY KEY,
    title         TEXT,
    subtitle      TEXT,
    tag           TEXT,
    desktop_img   TEXT NOT NULL,
    mobile_img    TEXT,
    target_path   TEXT NOT NULL DEFAULT '/collections',
    button_label  TEXT DEFAULT 'Explore Collection',
    is_active     BOOLEAN DEFAULT TRUE,
    display_order INTEGER DEFAULT 1,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Which page a slide belongs to, plus fields the admin form already edits
ALTER TABLE public.hero_slides ADD COLUMN IF NOT EXISTS page             TEXT NOT NULL DEFAULT 'home';
ALTER TABLE public.hero_slides ADD COLUMN IF NOT EXISTS alt_text         TEXT;
ALTER TABLE public.hero_slides ADD COLUMN IF NOT EXISTS is_full_banner   BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE public.hero_slides ADD COLUMN IF NOT EXISTS desktop_img_webp TEXT;
ALTER TABLE public.hero_slides ADD COLUMN IF NOT EXISTS mobile_img_webp  TEXT;
ALTER TABLE public.hero_slides ADD COLUMN IF NOT EXISTS updated_at       TIMESTAMPTZ NOT NULL DEFAULT now();

-- 3. Image-only banners (Men / Women / Kids) have no headline text
ALTER TABLE public.hero_slides ALTER COLUMN title      DROP NOT NULL;
ALTER TABLE public.hero_slides ALTER COLUMN subtitle   DROP NOT NULL;
ALTER TABLE public.hero_slides ALTER COLUMN mobile_img DROP NOT NULL;

-- 4. Fast lookup of one page's carousel in order
CREATE INDEX IF NOT EXISTS hero_slides_page_order_idx
    ON public.hero_slides (page, display_order);

-- 5. Keep updated_at current
CREATE OR REPLACE FUNCTION public.hero_slides_touch_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS hero_slides_touch_updated_at ON public.hero_slides;
CREATE TRIGGER hero_slides_touch_updated_at
    BEFORE UPDATE ON public.hero_slides
    FOR EACH ROW EXECUTE FUNCTION public.hero_slides_touch_updated_at();

-- 6. Access: this script does not touch policies. Reads stay public. Writes
--    follow whatever policy is in place: today the open "Allow manage
--    hero_slides" policy, and after 20261202_03_lock_down_tables.sql only a
--    signed-in admin with the 'banners.manage' permission. Run order between
--    the two scripts does not matter.

-- Ask PostgREST to pick up the new columns right away
NOTIFY pgrst, 'reload schema';
