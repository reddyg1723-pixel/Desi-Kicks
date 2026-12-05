-- =============================================================================
-- STOREFRONT NAVIGATION CATEGORIES & SUBCATEGORIES
-- =============================================================================
-- Stores the hierarchical categories & subcategories shown in the Navbar
-- hover mega-menu, collection filters, and Admin product forms.
--
-- How to run: Supabase Dashboard -> SQL Editor -> New query -> paste -> Run.
-- Safe to run more than once.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.categories (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    section       TEXT NOT NULL CHECK (section IN ('men', 'women', 'kids', 'accessories')),
    group_name    TEXT NOT NULL,
    name          TEXT NOT NULL,
    group_order   INTEGER NOT NULL DEFAULT 1,
    display_order INTEGER NOT NULL DEFAULT 1,
    is_active     BOOLEAN NOT NULL DEFAULT TRUE,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (section, group_name, name)
);

CREATE INDEX IF NOT EXISTS idx_categories_section_order
    ON public.categories (section, is_active, group_order, display_order);

CREATE OR REPLACE FUNCTION public.categories_touch_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_categories_touch_updated_at ON public.categories;
CREATE TRIGGER trg_categories_touch_updated_at
    BEFORE UPDATE ON public.categories
    FOR EACH ROW EXECUTE FUNCTION public.categories_touch_updated_at();

ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
    r RECORD;
BEGIN
    FOR r IN
        SELECT policyname FROM pg_policies
         WHERE schemaname = 'public' AND tablename = 'categories'
    LOOP
        EXECUTE format('DROP POLICY IF EXISTS %I ON public.categories', r.policyname);
    END LOOP;
END $$;

-- Use RBAC policies when 20261202_01_admin_rbac.sql is installed; otherwise
-- fall back to legacy open policies so fresh setups without RBAC do not error.
DO $$
BEGIN
    IF to_regprocedure('public.admin_has_permission(text)') IS NOT NULL THEN
        EXECUTE 'CREATE POLICY "categories_read" ON public.categories
            FOR SELECT USING (
                is_active
                OR public.admin_has_permission(''catalog.manage'')
                OR public.admin_has_permission(''footer.manage'')
            )';
        EXECUTE 'CREATE POLICY "categories_insert" ON public.categories
            FOR INSERT TO authenticated
            WITH CHECK (
                public.admin_has_permission(''catalog.manage'')
                OR public.admin_has_permission(''footer.manage'')
            )';
        EXECUTE 'CREATE POLICY "categories_update" ON public.categories
            FOR UPDATE TO authenticated
            USING (
                public.admin_has_permission(''catalog.manage'')
                OR public.admin_has_permission(''footer.manage'')
            )
            WITH CHECK (
                public.admin_has_permission(''catalog.manage'')
                OR public.admin_has_permission(''footer.manage'')
            )';
        EXECUTE 'CREATE POLICY "categories_delete" ON public.categories
            FOR DELETE TO authenticated
            USING (
                public.admin_has_permission(''catalog.manage'')
                OR public.admin_has_permission(''footer.manage'')
            )';
    ELSE
        EXECUTE 'CREATE POLICY "Allow public read on categories" ON public.categories
            FOR SELECT USING (true)';
        EXECUTE 'CREATE POLICY "Allow manage categories" ON public.categories
            FOR ALL USING (true) WITH CHECK (true)';
    END IF;
END $$;

-- Seed Men, Women, Kids, and Other Products & Accessories categories
INSERT INTO public.categories (section, group_name, name, group_order, display_order, is_active)
VALUES
    -- MEN'S COLLECTION
    ('men', 'Slippers', 'Daily Wear', 1, 1, TRUE),
    ('men', 'Slippers', 'Casual', 1, 2, TRUE),
    ('men', 'Slippers', 'Comfort', 1, 3, TRUE),
    ('men', 'Slippers', 'House Slippers', 1, 4, TRUE),

    ('men', 'Shoes', 'Sneakers', 2, 1, TRUE),
    ('men', 'Shoes', 'Sports', 2, 2, TRUE),
    ('men', 'Shoes', 'Running & Walking', 2, 3, TRUE),
    ('men', 'Shoes', 'Formal', 2, 4, TRUE),
    ('men', 'Shoes', 'Loafers', 2, 5, TRUE),
    ('men', 'Shoes', 'Canvas', 2, 6, TRUE),
    ('men', 'Shoes', 'Boots', 2, 7, TRUE),

    ('men', 'Ethnic Footwear', 'Traditional', 3, 1, TRUE),
    ('men', 'Ethnic Footwear', 'Leather Ethnic', 3, 2, TRUE),
    ('men', 'Ethnic Footwear', 'Festive', 3, 3, TRUE),

    ('men', 'Flip-Flops & Clogs', 'Flip-Flops', 4, 1, TRUE),
    ('men', 'Flip-Flops & Clogs', 'Clogs', 4, 2, TRUE),

    ('men', 'Sandals & Ortho', 'Sandals', 5, 1, TRUE),
    ('men', 'Sandals & Ortho', 'Orthopaedic Casuals', 5, 2, TRUE),
    ('men', 'Sandals & Ortho', 'Orthopaedic Slippers', 5, 3, TRUE),
    ('men', 'Sandals & Ortho', 'Arch Support Footwear', 5, 4, TRUE),

    -- WOMEN'S COLLECTION
    ('women', 'Slippers & Sandals', 'Daily Wear Slippers', 1, 1, TRUE),
    ('women', 'Slippers & Sandals', 'Flat Slippers', 1, 2, TRUE),
    ('women', 'Slippers & Sandals', 'Heel Slippers', 1, 3, TRUE),
    ('women', 'Slippers & Sandals', 'Heel Sandals', 1, 4, TRUE),
    ('women', 'Slippers & Sandals', 'Flat Sandals', 1, 5, TRUE),
    ('women', 'Slippers & Sandals', 'House Slippers', 1, 6, TRUE),

    ('women', 'Fancy', 'Fancy Heels', 2, 1, TRUE),
    ('women', 'Fancy', 'Pencil & Point Heels', 2, 2, TRUE),
    ('women', 'Fancy', 'Wedding Footwear', 2, 3, TRUE),
    ('women', 'Fancy', 'Fancy Flats', 2, 4, TRUE),

    ('women', 'Shoes', 'Sneakers & Loafers', 3, 1, TRUE),
    ('women', 'Shoes', 'Casual Shoes', 3, 2, TRUE),
    ('women', 'Shoes', 'Sports Shoes', 3, 3, TRUE),
    ('women', 'Shoes', 'Canvas Shoes', 3, 4, TRUE),
    ('women', 'Shoes', 'Ballet Flats & Formal Shoes', 3, 5, TRUE),

    ('women', 'Ethnic Footwear & Ortho', 'Traditional Chappals', 4, 1, TRUE),
    ('women', 'Ethnic Footwear & Ortho', 'Orthopaedic Slippers', 4, 2, TRUE),
    ('women', 'Ethnic Footwear & Ortho', 'Orthopaedic Sandals', 4, 3, TRUE),

    ('women', 'Flip-Flops & Clogs', 'Flip-Flops', 5, 1, TRUE),
    ('women', 'Flip-Flops & Clogs', 'Casual Flip-Flops', 5, 2, TRUE),
    ('women', 'Flip-Flops & Clogs', 'Clogs', 5, 3, TRUE),

    -- KIDS' COLLECTION
    ('kids', 'Slippers & Sandals', 'Daily Wear Slippers', 1, 1, TRUE),
    ('kids', 'Slippers & Sandals', 'Casual Slippers', 1, 2, TRUE),
    ('kids', 'Slippers & Sandals', 'House Slippers', 1, 3, TRUE),
    ('kids', 'Slippers & Sandals', 'Sandals', 1, 4, TRUE),

    ('kids', 'Shoes', 'Casual Shoes', 2, 1, TRUE),
    ('kids', 'Shoes', 'Sports Shoes', 2, 2, TRUE),
    ('kids', 'Shoes', 'School Shoes', 2, 3, TRUE),
    ('kids', 'Shoes', 'Light-Shoes', 2, 4, TRUE),

    ('kids', 'Ethnic Footwear', 'Traditional Chappals', 3, 1, TRUE),
    ('kids', 'Ethnic Footwear', 'Festive Footwear', 3, 2, TRUE),

    ('kids', 'Flip-Flops & Clogs', 'Flip-Flops', 4, 1, TRUE),
    ('kids', 'Flip-Flops & Clogs', 'Clogs', 4, 2, TRUE),

    -- OTHER PRODUCTS & ACCESSORIES
    ('accessories', 'Socks', 'Regular Socks', 1, 1, TRUE),
    ('accessories', 'Socks', 'School Socks', 1, 2, TRUE),
    ('accessories', 'Socks', 'Ankle Socks', 1, 3, TRUE),
    ('accessories', 'Socks', 'Kids'' Socks', 1, 4, TRUE),
    ('accessories', 'Socks', 'Loafer Socks', 1, 5, TRUE),

    ('accessories', 'Belts', 'Leather Belts', 2, 1, TRUE),
    ('accessories', 'Belts', 'Normal Belts', 2, 2, TRUE),
    ('accessories', 'Belts', 'Kids'' Belts', 2, 3, TRUE),
    ('accessories', 'Belts', 'Women Belts', 2, 4, TRUE),

    ('accessories', 'Care, Bags & More', 'Shoe Care & Cleaning', 3, 1, TRUE),
    ('accessories', 'Care, Bags & More', 'Shoe & Footwear Accessories', 3, 2, TRUE),
    ('accessories', 'Care, Bags & More', 'Sports Equipment & Accessories', 3, 3, TRUE),
    ('accessories', 'Care, Bags & More', 'Bags', 3, 4, TRUE),
    ('accessories', 'Care, Bags & More', 'Other Accessories', 3, 5, TRUE)
ON CONFLICT (section, group_name, name) DO NOTHING;

NOTIFY pgrst, 'reload schema';
