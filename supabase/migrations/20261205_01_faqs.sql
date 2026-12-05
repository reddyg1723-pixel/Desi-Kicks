-- =============================================================================
-- STOREFRONT FAQS TABLE & POLICIES
-- =============================================================================
-- Creates public.faqs so admins can add, edit, reorder, publish/hide, and
-- delete storefront FAQ questions and answers, while customers read active FAQs.
--
-- How to run: Supabase Dashboard -> SQL Editor -> New query -> paste -> Run.
-- Safe to run more than once.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.faqs (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    question      TEXT NOT NULL,
    answer        TEXT NOT NULL,
    category      TEXT NOT NULL DEFAULT 'General',
    display_order INTEGER NOT NULL DEFAULT 1,
    is_active     BOOLEAN NOT NULL DEFAULT TRUE,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_faqs_active_order
    ON public.faqs (is_active, display_order, created_at);

CREATE INDEX IF NOT EXISTS idx_faqs_category
    ON public.faqs (category);

CREATE OR REPLACE FUNCTION public.faqs_touch_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_faqs_touch_updated_at ON public.faqs;
CREATE TRIGGER trg_faqs_touch_updated_at
    BEFORE UPDATE ON public.faqs
    FOR EACH ROW EXECUTE FUNCTION public.faqs_touch_updated_at();

ALTER TABLE public.faqs ENABLE ROW LEVEL SECURITY;

-- Drop any existing policies before re-creating
DO $$
DECLARE
    r RECORD;
BEGIN
    FOR r IN
        SELECT policyname FROM pg_policies
         WHERE schemaname = 'public' AND tablename = 'faqs'
    LOOP
        EXECUTE format('DROP POLICY IF EXISTS %I ON public.faqs', r.policyname);
    END LOOP;
END $$;

-- Use RBAC policies when 20261202_01_admin_rbac.sql is installed; otherwise
-- fall back to legacy open policies so fresh setups without RBAC do not error.
DO $$
BEGIN
    IF to_regprocedure('public.admin_has_permission(text)') IS NOT NULL THEN
        EXECUTE 'CREATE POLICY "faqs_read" ON public.faqs
            FOR SELECT USING (
                is_active
                OR public.admin_has_permission(''faqs.manage'')
                OR public.admin_has_permission(''footer.manage'')
            )';
        EXECUTE 'CREATE POLICY "faqs_insert" ON public.faqs
            FOR INSERT TO authenticated
            WITH CHECK (
                public.admin_has_permission(''faqs.manage'')
                OR public.admin_has_permission(''footer.manage'')
            )';
        EXECUTE 'CREATE POLICY "faqs_update" ON public.faqs
            FOR UPDATE TO authenticated
            USING (
                public.admin_has_permission(''faqs.manage'')
                OR public.admin_has_permission(''footer.manage'')
            )
            WITH CHECK (
                public.admin_has_permission(''faqs.manage'')
                OR public.admin_has_permission(''footer.manage'')
            )';
        EXECUTE 'CREATE POLICY "faqs_delete" ON public.faqs
            FOR DELETE TO authenticated
            USING (
                public.admin_has_permission(''faqs.manage'')
                OR public.admin_has_permission(''footer.manage'')
            )';
    ELSE
        EXECUTE 'CREATE POLICY "Allow public read on faqs" ON public.faqs
            FOR SELECT USING (true)';
        EXECUTE 'CREATE POLICY "Allow manage faqs" ON public.faqs
            FOR ALL USING (true) WITH CHECK (true)';
    END IF;
END $$;

-- Seed 3 initial FAQs only if the table is empty (safe to re-run)
INSERT INTO public.faqs (question, answer, category, display_order, is_active)
SELECT v.question, v.answer, v.category, v.display_order, v.is_active
FROM (
    VALUES
        (
            'How do I choose the right UK size for my feet?',
            'Measure your foot length in centimetres from heel to longest toe while standing on flat paper, then use our Size & Fit Guide (/size-guide). We automatically account for +0.5 cm comfort room for adults and +1.0 cm growing room for kids.',
            'Sizing & Fit',
            1,
            TRUE
        ),
        (
            'What is your 36-hour doorstep size exchange policy?',
            'CraftYourSole operates on an Exchange-Only policy (no monetary returns or refunds). If your pair does not fit, you can request a free adjacent-size doorstep exchange within 36 hours of delivery from My Profile -> Orders, provided the footwear is unworn outdoors and in original packaging.',
            '36h Exchange',
            2,
            TRUE
        ),
        (
            'How long does delivery take and is Cash on Delivery available?',
            'Ready-to-ship footwear dispatches within 24-48 business hours. Metro deliveries typically arrive in 2-4 days and rest of India in 4-7 business days. We accept UPI, cards, net banking, and Cash on Delivery (COD).',
            'Orders & Shipping',
            3,
            TRUE
        )
) AS v(question, answer, category, display_order, is_active)
WHERE NOT EXISTS (SELECT 1 FROM public.faqs);

NOTIFY pgrst, 'reload schema';
