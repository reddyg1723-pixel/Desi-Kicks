-- =============================================================================
-- FOOTWEAR SIZE & FIT GUIDE TABLE & POLICIES
-- =============================================================================
-- Creates a single `public.size_guides` table holding all sizing categories
-- (Men / India, Women, Youth / Petite, Small / Kids, EU), buffer rules,
-- cm ranges, notes, and ordering so admins can add, edit, reorder, hide/show,
-- and delete rows from /admin/size-guide without hardcoded charts.
--
-- How to run: Supabase Dashboard -> SQL Editor -> New query -> paste -> Run.
-- Safe to run more than once.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.size_guides (
    id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    category             TEXT NOT NULL,
    category_label       TEXT NOT NULL DEFAULT '',
    category_short_label TEXT NOT NULL DEFAULT '',
    category_subtitle    TEXT NOT NULL DEFAULT '',
    buffer_cm            NUMERIC(4,2) NOT NULL DEFAULT 0.50 CHECK (buffer_cm >= 0 AND buffer_cm <= 5),
    is_kids              BOOLEAN NOT NULL DEFAULT FALSE,
    size_label           TEXT NOT NULL,
    min_cm               NUMERIC(5,2) NOT NULL CHECK (min_cm > 0),
    max_cm               NUMERIC(5,2) NOT NULL CHECK (max_cm >= min_cm),
    notes                TEXT NOT NULL DEFAULT '',
    category_order       INTEGER NOT NULL DEFAULT 1,
    display_order        INTEGER NOT NULL DEFAULT 1,
    is_active            BOOLEAN NOT NULL DEFAULT TRUE,
    created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (category, size_label)
);

CREATE INDEX IF NOT EXISTS idx_size_guides_order
    ON public.size_guides (category_order, category, is_active, display_order, min_cm);

CREATE OR REPLACE FUNCTION public.size_guides_touch_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_size_guides_touch_updated_at ON public.size_guides;
CREATE TRIGGER trg_size_guides_touch_updated_at
    BEFORE UPDATE ON public.size_guides
    FOR EACH ROW EXECUTE FUNCTION public.size_guides_touch_updated_at();

ALTER TABLE public.size_guides ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
    r RECORD;
BEGIN
    FOR r IN
        SELECT policyname FROM pg_policies
         WHERE schemaname = 'public' AND tablename = 'size_guides'
    LOOP
        EXECUTE format('DROP POLICY IF EXISTS %I ON public.size_guides', r.policyname);
    END LOOP;
END $$;

-- Use RBAC policies when 20261202_01_admin_rbac.sql is installed; otherwise
-- fall back to open policies so fresh setups without RBAC do not error.
DO $$
BEGIN
    IF to_regprocedure('public.admin_has_permission(text)') IS NOT NULL THEN
        EXECUTE 'CREATE POLICY "size_guides_read" ON public.size_guides
            FOR SELECT USING (
                is_active
                OR public.admin_has_permission(''catalog.manage'')
                OR public.admin_has_permission(''footer.manage'')
            )';
        EXECUTE 'CREATE POLICY "size_guides_insert" ON public.size_guides
            FOR INSERT TO authenticated
            WITH CHECK (
                public.admin_has_permission(''catalog.manage'')
                OR public.admin_has_permission(''footer.manage'')
            )';
        EXECUTE 'CREATE POLICY "size_guides_update" ON public.size_guides
            FOR UPDATE TO authenticated
            USING (
                public.admin_has_permission(''catalog.manage'')
                OR public.admin_has_permission(''footer.manage'')
            )
            WITH CHECK (
                public.admin_has_permission(''catalog.manage'')
                OR public.admin_has_permission(''footer.manage'')
            )';
        EXECUTE 'CREATE POLICY "size_guides_delete" ON public.size_guides
            FOR DELETE TO authenticated
            USING (
                public.admin_has_permission(''catalog.manage'')
                OR public.admin_has_permission(''footer.manage'')
            )';
    ELSE
        EXECUTE 'CREATE POLICY "Allow public read on size_guides" ON public.size_guides
            FOR SELECT USING (true)';
        EXECUTE 'CREATE POLICY "Allow manage size_guides" ON public.size_guides
            FOR ALL USING (true) WITH CHECK (true)';
    END IF;
END $$;

-- Seed all 40 CraftYourSole footwear sizing rows if missing (idempotent)
INSERT INTO public.size_guides (
    category,
    category_label,
    category_short_label,
    category_subtitle,
    buffer_cm,
    is_kids,
    size_label,
    min_cm,
    max_cm,
    notes,
    category_order,
    display_order,
    is_active
)
VALUES
    -- MEN / INDIA (UK 6–18)
    ('men', 'Men / India (UK 6–18)', 'Men / India', 'Standard Indian & UK men’s sizing from UK 6 up to extended UK 18.', 0.50, FALSE, 'UK 6', 24.1, 25.0, '', 1, 1, TRUE),
    ('men', 'Men / India (UK 6–18)', 'Men / India', 'Standard Indian & UK men’s sizing from UK 6 up to extended UK 18.', 0.50, FALSE, 'UK 7', 25.0, 25.7, '', 1, 2, TRUE),
    ('men', 'Men / India (UK 6–18)', 'Men / India', 'Standard Indian & UK men’s sizing from UK 6 up to extended UK 18.', 0.50, FALSE, 'UK 8', 26.0, 26.4, '', 1, 3, TRUE),
    ('men', 'Men / India (UK 6–18)', 'Men / India', 'Standard Indian & UK men’s sizing from UK 6 up to extended UK 18.', 0.50, FALSE, 'UK 9', 26.7, 27.0, '', 1, 4, TRUE),
    ('men', 'Men / India (UK 6–18)', 'Men / India', 'Standard Indian & UK men’s sizing from UK 6 up to extended UK 18.', 0.50, FALSE, 'UK 10', 27.3, 27.9, '', 1, 5, TRUE),
    ('men', 'Men / India (UK 6–18)', 'Men / India', 'Standard Indian & UK men’s sizing from UK 6 up to extended UK 18.', 0.50, FALSE, 'UK 11', 28.3, 28.8, '', 1, 6, TRUE),
    ('men', 'Men / India (UK 6–18)', 'Men / India', 'Standard Indian & UK men’s sizing from UK 6 up to extended UK 18.', 0.50, FALSE, 'UK 12', 29.0, 29.6, '', 1, 7, TRUE),
    ('men', 'Men / India (UK 6–18)', 'Men / India', 'Standard Indian & UK men’s sizing from UK 6 up to extended UK 18.', 0.50, FALSE, 'UK 13', 29.7, 30.5, '', 1, 8, TRUE),
    ('men', 'Men / India (UK 6–18)', 'Men / India', 'Standard Indian & UK men’s sizing from UK 6 up to extended UK 18.', 0.50, FALSE, 'UK 14', 30.3, 31.0, '', 1, 9, TRUE),
    ('men', 'Men / India (UK 6–18)', 'Men / India', 'Standard Indian & UK men’s sizing from UK 6 up to extended UK 18.', 0.50, FALSE, 'UK 15', 31.0, 31.8, '', 1, 10, TRUE),
    ('men', 'Men / India (UK 6–18)', 'Men / India', 'Standard Indian & UK men’s sizing from UK 6 up to extended UK 18.', 0.50, FALSE, 'UK 16', 31.7, 32.0, '', 1, 11, TRUE),
    ('men', 'Men / India (UK 6–18)', 'Men / India', 'Standard Indian & UK men’s sizing from UK 6 up to extended UK 18.', 0.50, FALSE, 'UK 17', 32.3, 32.7, '', 1, 12, TRUE),
    ('men', 'Men / India (UK 6–18)', 'Men / India', 'Standard Indian & UK men’s sizing from UK 6 up to extended UK 18.', 0.50, FALSE, 'UK 18', 33.0, 33.3, '', 1, 13, TRUE),

    -- WOMEN (UK 6–12)
    ('women', 'Women (UK 6–12)', 'Women (6–12)', 'Women’s sizing from UK 6 to UK 12 (Extended). For UK 1–5, see Youth / Petite Women.', 0.50, FALSE, 'UK 6', 24.1, 24.6, '', 2, 1, TRUE),
    ('women', 'Women (UK 6–12)', 'Women (6–12)', 'Women’s sizing from UK 6 to UK 12 (Extended). For UK 1–5, see Youth / Petite Women.', 0.50, FALSE, 'UK 7', 25.1, 25.4, '', 2, 2, TRUE),
    ('women', 'Women (UK 6–12)', 'Women (6–12)', 'Women’s sizing from UK 6 to UK 12 (Extended). For UK 1–5, see Youth / Petite Women.', 0.50, FALSE, 'UK 8', 25.9, 26.2, '', 2, 3, TRUE),
    ('women', 'Women (UK 6–12)', 'Women (6–12)', 'Women’s sizing from UK 6 to UK 12 (Extended). For UK 1–5, see Youth / Petite Women.', 0.50, FALSE, 'UK 9', 26.7, 27.1, '', 2, 4, TRUE),
    ('women', 'Women (UK 6–12)', 'Women (6–12)', 'Women’s sizing from UK 6 to UK 12 (Extended). For UK 1–5, see Youth / Petite Women.', 0.50, FALSE, 'UK 10', 27.6, 27.9, '', 2, 5, TRUE),
    ('women', 'Women (UK 6–12)', 'Women (6–12)', 'Women’s sizing from UK 6 to UK 12 (Extended). For UK 1–5, see Youth / Petite Women.', 0.50, FALSE, 'UK 11 (Extended)', 28.3, 28.8, 'Extended women’s sizing', 2, 6, TRUE),
    ('women', 'Women (UK 6–12)', 'Women (6–12)', 'Women’s sizing from UK 6 to UK 12 (Extended). For UK 1–5, see Youth / Petite Women.', 0.50, FALSE, 'UK 12 (Extended)', 29.0, 29.6, 'Extended women’s sizing', 2, 7, TRUE),

    -- YOUTH / PETITE WOMEN (UK 1–5)
    ('youth', 'Youth / Petite Women (UK 1–5)', 'Youth / Petite (1–5)', 'Older girls, youth & petite women UK 1–5 (+1.0 cm growing room for kids, +0.5 cm for adults).', 1.00, TRUE, 'UK 1', 19.5, 20.0, '', 3, 1, TRUE),
    ('youth', 'Youth / Petite Women (UK 1–5)', 'Youth / Petite (1–5)', 'Older girls, youth & petite women UK 1–5 (+1.0 cm growing room for kids, +0.5 cm for adults).', 1.00, TRUE, 'UK 2', 20.8, 21.2, 'Some silhouettes fit 20.5–21.0 cm', 3, 2, TRUE),
    ('youth', 'Youth / Petite Women (UK 1–5)', 'Youth / Petite (1–5)', 'Older girls, youth & petite women UK 1–5 (+1.0 cm growing room for kids, +0.5 cm for adults).', 1.00, TRUE, 'UK 3', 21.6, 22.0, 'Some silhouettes fit 21.5–22.0 cm', 3, 3, TRUE),
    ('youth', 'Youth / Petite Women (UK 1–5)', 'Youth / Petite (1–5)', 'Older girls, youth & petite women UK 1–5 (+1.0 cm growing room for kids, +0.5 cm for adults).', 1.00, TRUE, 'UK 4', 22.5, 23.0, '', 3, 4, TRUE),
    ('youth', 'Youth / Petite Women (UK 1–5)', 'Youth / Petite (1–5)', 'Older girls, youth & petite women UK 1–5 (+1.0 cm growing room for kids, +0.5 cm for adults).', 1.00, TRUE, 'UK 5', 23.5, 24.0, '', 3, 5, TRUE),

    -- SMALL / KIDS (UK 5–13)
    ('kids', 'Small / Kids (UK 5–13)', 'Small / Kids', 'Younger kids & older kids small sizing (UK 5 Small – UK 13 Small).', 1.00, TRUE, 'UK 5 (Small)', 12.6, 13.0, '', 4, 1, TRUE),
    ('kids', 'Small / Kids (UK 5–13)', 'Small / Kids', 'Younger kids & older kids small sizing (UK 5 Small – UK 13 Small).', 1.00, TRUE, 'UK 6 (Small)', 13.4, 14.0, '', 4, 2, TRUE),
    ('kids', 'Small / Kids (UK 5–13)', 'Small / Kids', 'Younger kids & older kids small sizing (UK 5 Small – UK 13 Small).', 1.00, TRUE, 'UK 7 (Small)', 14.0, 14.7, '', 4, 3, TRUE),
    ('kids', 'Small / Kids (UK 5–13)', 'Small / Kids', 'Younger kids & older kids small sizing (UK 5 Small – UK 13 Small).', 1.00, TRUE, 'UK 8 (Small)', 15.0, 15.6, '', 4, 4, TRUE),
    ('kids', 'Small / Kids (UK 5–13)', 'Small / Kids', 'Younger kids & older kids small sizing (UK 5 Small – UK 13 Small).', 1.00, TRUE, 'UK 9 (Small)', 15.5, 16.7, '', 4, 5, TRUE),
    ('kids', 'Small / Kids (UK 5–13)', 'Small / Kids', 'Younger kids & older kids small sizing (UK 5 Small – UK 13 Small).', 1.00, TRUE, 'UK 10 (Small)', 16.5, 17.3, '', 4, 6, TRUE),
    ('kids', 'Small / Kids (UK 5–13)', 'Small / Kids', 'Younger kids & older kids small sizing (UK 5 Small – UK 13 Small).', 1.00, TRUE, 'UK 11 (Small)', 17.2, 18.0, 'Older Kids Small (UK 11–13)', 4, 7, TRUE),
    ('kids', 'Small / Kids (UK 5–13)', 'Small / Kids', 'Younger kids & older kids small sizing (UK 5 Small – UK 13 Small).', 1.00, TRUE, 'UK 12 (Small)', 18.0, 18.7, '', 4, 8, TRUE),
    ('kids', 'Small / Kids (UK 5–13)', 'Small / Kids', 'Younger kids & older kids small sizing (UK 5 Small – UK 13 Small).', 1.00, TRUE, 'UK 13 (Small)', 19.0, 19.3, '', 4, 9, TRUE),

    -- EU FOOTWEAR (EU 15–20)
    ('eu', 'EU Footwear (EU 15–20)', 'EU (15–20)', 'Infant & toddler European sizing (8.0 cm – 12.0 cm).', 1.00, TRUE, 'EU 15', 8.0, 8.0, 'Single value (8.0 cm)', 5, 1, TRUE),
    ('eu', 'EU Footwear (EU 15–20)', 'EU (15–20)', 'Infant & toddler European sizing (8.0 cm – 12.0 cm).', 1.00, TRUE, 'EU 16', 8.5, 9.0, '', 5, 2, TRUE),
    ('eu', 'EU Footwear (EU 15–20)', 'EU (15–20)', 'Infant & toddler European sizing (8.0 cm – 12.0 cm).', 1.00, TRUE, 'EU 17', 9.5, 10.0, '', 5, 3, TRUE),
    ('eu', 'EU Footwear (EU 15–20)', 'EU (15–20)', 'Infant & toddler European sizing (8.0 cm – 12.0 cm).', 1.00, TRUE, 'EU 18', 10.0, 10.7, '', 5, 4, TRUE),
    ('eu', 'EU Footwear (EU 15–20)', 'EU (15–20)', 'Infant & toddler European sizing (8.0 cm – 12.0 cm).', 1.00, TRUE, 'EU 19', 10.5, 11.4, '', 5, 5, TRUE),
    ('eu', 'EU Footwear (EU 15–20)', 'EU (15–20)', 'Infant & toddler European sizing (8.0 cm – 12.0 cm).', 1.00, TRUE, 'EU 20', 11.0, 12.0, '', 5, 6, TRUE)
ON CONFLICT (category, size_label) DO NOTHING;
