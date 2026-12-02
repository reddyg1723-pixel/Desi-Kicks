-- =============================================================================
-- PHASE 1: ADMIN ROLES (RBAC) + FINANCE EXPENSES
-- =============================================================================
-- Additive only: creates new tables/functions. Does NOT change products,
-- orders, coupons or any existing policy.
--
-- How to run: Supabase Dashboard -> SQL Editor -> New query -> paste -> Run.
-- Safe to run more than once.
--
-- BEFORE RUNNING: replace the e-mail in step 6 with the address the first
-- Super Admin will sign in with.
-- =============================================================================

-- 1. ADMIN MEMBERS --------------------------------------------------------------
-- One row per person allowed into /admin. Access is matched on the verified
-- e-mail of the Supabase Auth user, so a person must own the mailbox.
CREATE TABLE IF NOT EXISTS public.admin_members (
    email          TEXT PRIMARY KEY CHECK (email = lower(email)),
    user_id        UUID UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
    display_name   TEXT,
    role           TEXT NOT NULL CHECK (role IN ('super_admin', 'manager', 'finance')),
    permissions    TEXT[] NOT NULL DEFAULT '{}',
    is_active      BOOLEAN NOT NULL DEFAULT TRUE,
    invited_by     TEXT,
    last_login_at  TIMESTAMPTZ,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.admin_members ENABLE ROW LEVEL SECURITY;

-- 2. HELPER FUNCTIONS (used by RLS here and in Phase 3) ------------------------
CREATE OR REPLACE FUNCTION public.admin_current_email()
RETURNS TEXT
LANGUAGE sql STABLE
AS $$ SELECT lower(coalesce(auth.jwt() ->> 'email', '')) $$;

CREATE OR REPLACE FUNCTION public.admin_is_super()
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.admin_members
        WHERE email = public.admin_current_email()
          AND role = 'super_admin'
          AND is_active
    )
$$;

CREATE OR REPLACE FUNCTION public.admin_has_permission(p_permission TEXT)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.admin_members
        WHERE email = public.admin_current_email()
          AND is_active
          AND (role = 'super_admin' OR p_permission = ANY (permissions))
    )
$$;

-- Called by the admin panel right after sign-in: links the auth user to the
-- member row and stamps the last login time. Returns the caller's member row
-- (or nothing if they are not an active admin).
CREATE OR REPLACE FUNCTION public.admin_sign_in()
RETURNS SETOF public.admin_members
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
    UPDATE public.admin_members
       SET user_id = auth.uid(),
           last_login_at = now()
     WHERE email = public.admin_current_email()
       AND is_active;
    RETURN QUERY
        SELECT * FROM public.admin_members
         WHERE email = public.admin_current_email()
           AND is_active;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_sign_in() FROM anon;
GRANT EXECUTE ON FUNCTION public.admin_sign_in() TO authenticated;

-- 3. GUARDS: keep at least one active Super Admin, keep e-mails lower-case -----
CREATE OR REPLACE FUNCTION public.admin_members_guard()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
    remaining INT;
BEGIN
    IF TG_OP IN ('INSERT', 'UPDATE') THEN
        NEW.email := lower(trim(NEW.email));
        NEW.updated_at := now();
        IF NEW.role = 'super_admin' THEN
            NEW.permissions := '{}';
        END IF;
    END IF;

    IF TG_OP = 'DELETE'
       OR (TG_OP = 'UPDATE' AND (NEW.role <> 'super_admin' OR NOT NEW.is_active)) THEN
        IF OLD.role = 'super_admin' AND OLD.is_active THEN
            SELECT count(*) INTO remaining
              FROM public.admin_members
             WHERE role = 'super_admin' AND is_active AND email <> OLD.email;
            IF remaining = 0 THEN
                RAISE EXCEPTION 'At least one active Super Admin is required.';
            END IF;
        END IF;
    END IF;

    IF TG_OP = 'DELETE' THEN
        RETURN OLD;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_admin_members_guard ON public.admin_members;
CREATE TRIGGER trg_admin_members_guard
    BEFORE INSERT OR UPDATE OR DELETE ON public.admin_members
    FOR EACH ROW EXECUTE FUNCTION public.admin_members_guard();

-- 4. ADMIN MEMBERS POLICIES -----------------------------------------------------
-- Everyone signed in can read their own row; only Super Admins see/manage all.
DROP POLICY IF EXISTS "admin_members_select" ON public.admin_members;
CREATE POLICY "admin_members_select" ON public.admin_members
    FOR SELECT TO authenticated
    USING (email = public.admin_current_email() OR public.admin_is_super());

DROP POLICY IF EXISTS "admin_members_insert" ON public.admin_members;
CREATE POLICY "admin_members_insert" ON public.admin_members
    FOR INSERT TO authenticated
    WITH CHECK (public.admin_is_super());

DROP POLICY IF EXISTS "admin_members_update" ON public.admin_members;
CREATE POLICY "admin_members_update" ON public.admin_members
    FOR UPDATE TO authenticated
    USING (public.admin_is_super())
    WITH CHECK (public.admin_is_super());

DROP POLICY IF EXISTS "admin_members_delete" ON public.admin_members;
CREATE POLICY "admin_members_delete" ON public.admin_members
    FOR DELETE TO authenticated
    USING (public.admin_is_super());

-- 5. FINANCE: EXPENSE LOG -------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.expenses (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    expense_date  DATE NOT NULL DEFAULT current_date,
    category      TEXT NOT NULL,
    description   TEXT,
    amount        NUMERIC(12, 2) NOT NULL CHECK (amount >= 0),
    gst_amount    NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (gst_amount >= 0),
    payment_mode  TEXT,
    reference     TEXT,
    created_by    TEXT,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_expenses_date ON public.expenses(expense_date DESC);

ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "expenses_select" ON public.expenses;
CREATE POLICY "expenses_select" ON public.expenses
    FOR SELECT TO authenticated
    USING (public.admin_has_permission('finance.view'));

DROP POLICY IF EXISTS "expenses_insert" ON public.expenses;
CREATE POLICY "expenses_insert" ON public.expenses
    FOR INSERT TO authenticated
    WITH CHECK (public.admin_has_permission('finance.expenses'));

DROP POLICY IF EXISTS "expenses_update" ON public.expenses;
CREATE POLICY "expenses_update" ON public.expenses
    FOR UPDATE TO authenticated
    USING (public.admin_has_permission('finance.expenses'))
    WITH CHECK (public.admin_has_permission('finance.expenses'));

DROP POLICY IF EXISTS "expenses_delete" ON public.expenses;
CREATE POLICY "expenses_delete" ON public.expenses
    FOR DELETE TO authenticated
    USING (public.admin_has_permission('finance.expenses'));

-- 6. FIRST SUPER ADMIN ----------------------------------------------------------
-- >>> CHANGE THIS E-MAIL to the address the owner will sign in with. <<<
INSERT INTO public.admin_members (email, display_name, role, invited_by)
VALUES ('admin@craftyoursole.in', 'Owner', 'super_admin', 'setup-script')
ON CONFLICT (email) DO NOTHING;
