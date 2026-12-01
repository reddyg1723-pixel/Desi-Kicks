-- =============================================================================
-- PHASE 2: SECURITY & AUDIT (audit trail, login history, 2FA, fraud blocklist)
-- =============================================================================
-- Run AFTER 20261202_01_admin_rbac.sql. Additive only: creates tables and
-- functions; does not change products, orders or their policies.
--
-- How to run: Supabase Dashboard -> SQL Editor -> New query -> paste -> Run.
-- Safe to run more than once.
-- =============================================================================

-- Caller's IP as seen by Supabase (first hop of X-Forwarded-For).
CREATE OR REPLACE FUNCTION public.request_ip()
RETURNS TEXT
LANGUAGE sql STABLE
AS $$
    SELECT nullif(trim(split_part(
        coalesce(current_setting('request.headers', true)::json ->> 'x-forwarded-for', ''), ',', 1)), '')
$$;

CREATE OR REPLACE FUNCTION public.request_user_agent()
RETURNS TEXT
LANGUAGE sql STABLE
AS $$
    SELECT left(coalesce(current_setting('request.headers', true)::json ->> 'user-agent', ''), 400)
$$;

-- 1. 2FA-AWARE PERMISSION CHECKS --------------------------------------------------
-- An admin who has an authenticator app enrolled only gets their permissions
-- after completing the 2FA step (session at assurance level aal2). Admins with
-- no authenticator keep working with password only, unless 2FA is required
-- for everyone (see admin_security_settings below).
CREATE TABLE IF NOT EXISTS public.admin_security_settings (
    id                 BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (id),
    require_2fa        BOOLEAN NOT NULL DEFAULT FALSE,
    max_failed_logins  INT NOT NULL DEFAULT 5 CHECK (max_failed_logins BETWEEN 3 AND 20),
    lockout_minutes    INT NOT NULL DEFAULT 15 CHECK (lockout_minutes BETWEEN 5 AND 1440),
    updated_by         TEXT,
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO public.admin_security_settings (id) VALUES (TRUE) ON CONFLICT (id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.admin_session_is_verified()
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, auth
AS $$
    SELECT coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
        OR (
            NOT EXISTS (
                SELECT 1 FROM auth.mfa_factors f
                WHERE f.user_id = auth.uid() AND f.status = 'verified'
            )
            AND NOT coalesce((SELECT require_2fa FROM public.admin_security_settings LIMIT 1), FALSE)
        )
$$;

CREATE OR REPLACE FUNCTION public.admin_is_super()
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
    SELECT public.admin_session_is_verified() AND EXISTS (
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
    SELECT public.admin_session_is_verified() AND EXISTS (
        SELECT 1 FROM public.admin_members
        WHERE email = public.admin_current_email()
          AND is_active
          AND (role = 'super_admin' OR p_permission = ANY (permissions))
    )
$$;

-- Any active admin (any role) with a verified session.
CREATE OR REPLACE FUNCTION public.admin_is_member()
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
    SELECT public.admin_session_is_verified() AND EXISTS (
        SELECT 1 FROM public.admin_members
        WHERE email = public.admin_current_email() AND is_active
    )
$$;

ALTER TABLE public.admin_security_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "admin_security_settings_select" ON public.admin_security_settings;
CREATE POLICY "admin_security_settings_select" ON public.admin_security_settings
    FOR SELECT TO authenticated
    USING (EXISTS (SELECT 1 FROM public.admin_members m WHERE m.email = public.admin_current_email() AND m.is_active));

DROP POLICY IF EXISTS "admin_security_settings_update" ON public.admin_security_settings;
CREATE POLICY "admin_security_settings_update" ON public.admin_security_settings
    FOR UPDATE TO authenticated
    USING (public.admin_is_super())
    WITH CHECK (public.admin_is_super());

-- 2. AUDIT TRAIL (append-only) ----------------------------------------------------
CREATE TABLE IF NOT EXISTS public.audit_logs (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_email     TEXT NOT NULL,
    action_type     TEXT NOT NULL,
    entity_type     TEXT NOT NULL,
    entity_id       TEXT,
    action_summary  TEXT NOT NULL,
    details         JSONB DEFAULT '{}'::jsonb,
    ip_address      TEXT,
    user_agent      TEXT,
    status          TEXT DEFAULT 'SUCCESS',
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS actor_role TEXT;
ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS user_id UUID;

CREATE INDEX IF NOT EXISTS idx_audit_logs_actor ON public.audit_logs(actor_email);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON public.audit_logs(action_type);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON public.audit_logs(created_at DESC);

-- Server stamps who/where/when; the browser can't fake them.
CREATE OR REPLACE FUNCTION public.audit_logs_stamp()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
    NEW.actor_email := public.admin_current_email();
    NEW.user_id     := auth.uid();
    NEW.actor_role  := (SELECT role FROM public.admin_members WHERE email = NEW.actor_email);
    NEW.ip_address  := public.request_ip();
    NEW.user_agent  := public.request_user_agent();
    NEW.created_at  := now();
    NEW.action_summary := left(NEW.action_summary, 1000);
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_logs_stamp ON public.audit_logs;
CREATE TRIGGER trg_audit_logs_stamp
    BEFORE INSERT ON public.audit_logs
    FOR EACH ROW EXECUTE FUNCTION public.audit_logs_stamp();

ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow manage audit_logs" ON public.audit_logs;

DROP POLICY IF EXISTS "audit_logs_insert" ON public.audit_logs;
CREATE POLICY "audit_logs_insert" ON public.audit_logs
    FOR INSERT TO authenticated
    WITH CHECK (public.admin_is_member());

DROP POLICY IF EXISTS "audit_logs_select" ON public.audit_logs;
CREATE POLICY "audit_logs_select" ON public.audit_logs
    FOR SELECT TO authenticated
    USING (public.admin_has_permission('security.view') OR public.admin_has_permission('security.manage'));
-- No UPDATE / DELETE policies: entries cannot be edited or purged from the app.

-- 3. LOGIN HISTORY ----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.login_history (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_email     TEXT NOT NULL,
    device_info    TEXT NOT NULL,
    ip_address     TEXT,
    location_city  TEXT,
    status         TEXT NOT NULL,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.login_history ADD COLUMN IF NOT EXISTS user_id UUID;
ALTER TABLE public.login_history ADD COLUMN IF NOT EXISTS browser TEXT;
ALTER TABLE public.login_history ADD COLUMN IF NOT EXISTS os TEXT;
ALTER TABLE public.login_history ADD COLUMN IF NOT EXISTS user_agent TEXT;
ALTER TABLE public.login_history ADD COLUMN IF NOT EXISTS reason TEXT;

CREATE INDEX IF NOT EXISTS idx_login_history_user ON public.login_history(user_email);
CREATE INDEX IF NOT EXISTS idx_login_history_created ON public.login_history(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_login_history_ip ON public.login_history(ip_address, created_at DESC);

ALTER TABLE public.login_history ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow manage login_history" ON public.login_history;

DROP POLICY IF EXISTS "login_history_select" ON public.login_history;
CREATE POLICY "login_history_select" ON public.login_history
    FOR SELECT TO authenticated
    USING (
        user_email = public.admin_current_email()
        OR public.admin_has_permission('security.view')
        OR public.admin_has_permission('security.manage')
    );
-- Rows are only written through admin_record_login() below.

-- Records a sign-in attempt. Callable before sign-in (failed attempts), so it
-- validates input and stamps IP/time on the server. A SUCCESS row is only
-- accepted for the account that is actually signed in.
CREATE OR REPLACE FUNCTION public.admin_record_login(
    p_email   TEXT,
    p_status  TEXT,
    p_device  TEXT DEFAULT NULL,
    p_browser TEXT DEFAULT NULL,
    p_os      TEXT DEFAULT NULL,
    p_reason  TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
    v_email TEXT := lower(left(trim(coalesce(p_email, '')), 254));
BEGIN
    IF p_status NOT IN ('SUCCESS', 'FAILED', 'LOCKED', 'CHALLENGE_2FA', 'FAILED_2FA', 'SIGNED_OUT') THEN
        RAISE EXCEPTION 'invalid status';
    END IF;
    IF v_email = '' THEN
        v_email := 'unknown';
    END IF;
    IF p_status IN ('SUCCESS', 'CHALLENGE_2FA', 'FAILED_2FA', 'SIGNED_OUT')
       AND v_email <> public.admin_current_email() THEN
        RAISE EXCEPTION 'status requires a signed-in session for this e-mail';
    END IF;
    -- Throttle anonymous writes: at most 30 rows per IP per 10 minutes.
    IF (SELECT count(*) FROM public.login_history
         WHERE ip_address IS NOT DISTINCT FROM public.request_ip()
           AND created_at > now() - interval '10 minutes') >= 30 THEN
        RETURN;
    END IF;
    INSERT INTO public.login_history (user_email, user_id, device_info, browser, os, user_agent, ip_address, status, reason)
    VALUES (
        v_email,
        CASE WHEN v_email = public.admin_current_email() THEN auth.uid() END,
        left(coalesce(p_device, 'Unknown device'), 120),
        left(p_browser, 60),
        left(p_os, 60),
        public.request_user_agent(),
        public.request_ip(),
        p_status,
        left(p_reason, 200)
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_record_login(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) TO anon, authenticated;

-- Lockout check used by the login page (counts failures for this e-mail or IP).
CREATE OR REPLACE FUNCTION public.admin_login_lockout(p_email TEXT)
RETURNS TABLE (locked BOOLEAN, failed_count INT, retry_after_minutes INT)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE
    v_max INT;
    v_minutes INT;
    v_count INT;
    v_last TIMESTAMPTZ;
BEGIN
    SELECT max_failed_logins, lockout_minutes INTO v_max, v_minutes FROM public.admin_security_settings LIMIT 1;
    v_max := coalesce(v_max, 5);
    v_minutes := coalesce(v_minutes, 15);
    SELECT count(*), max(created_at) INTO v_count, v_last
      FROM public.login_history
     WHERE status IN ('FAILED', 'FAILED_2FA')
       AND created_at > now() - make_interval(mins => v_minutes)
       AND (user_email = lower(trim(coalesce(p_email, ''))) OR ip_address IS NOT DISTINCT FROM public.request_ip());
    RETURN QUERY SELECT
        v_count >= v_max,
        v_count,
        CASE WHEN v_count >= v_max
             THEN greatest(1, ceil(extract(epoch FROM (v_last + make_interval(mins => v_minutes) - now())) / 60)::INT)
             ELSE 0 END;
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_login_lockout(TEXT) TO anon, authenticated;

-- 4. TEAM 2FA STATUS & RESET (Super Admin) ------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_team_mfa_status()
RETURNS TABLE (email TEXT, has_2fa BOOLEAN)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, auth
AS $$
    SELECT m.email,
           EXISTS (SELECT 1 FROM auth.mfa_factors f WHERE f.user_id = m.user_id AND f.status = 'verified')
      FROM public.admin_members m
     WHERE public.admin_is_super()
$$;

GRANT EXECUTE ON FUNCTION public.admin_team_mfa_status() TO authenticated;

-- Removes another admin's authenticator so they can set it up again (lost phone).
CREATE OR REPLACE FUNCTION public.admin_reset_member_2fa(p_email TEXT)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth
AS $$
DECLARE
    v_user UUID;
BEGIN
    IF NOT public.admin_is_super() THEN
        RAISE EXCEPTION 'Only a Super Admin can reset 2FA.';
    END IF;
    IF lower(p_email) = public.admin_current_email() THEN
        RAISE EXCEPTION 'You cannot reset your own 2FA here. Remove it from your 2FA settings instead.';
    END IF;
    SELECT user_id INTO v_user FROM public.admin_members WHERE email = lower(p_email);
    IF v_user IS NULL THEN
        RETURN;
    END IF;
    DELETE FROM auth.mfa_factors WHERE user_id = v_user;
    INSERT INTO public.audit_logs (actor_email, action_type, entity_type, entity_id, action_summary, status)
    VALUES ('', 'SECURITY_SETTINGS', 'auth', lower(p_email), 'Reset 2FA for ' || lower(p_email), 'WARNING');
END;
$$;

REVOKE ALL ON FUNCTION public.admin_reset_member_2fa(TEXT) FROM anon;
GRANT EXECUTE ON FUNCTION public.admin_reset_member_2fa(TEXT) TO authenticated;

-- 5. FRAUD BLOCKLIST --------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.fraud_blocklist (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    type        TEXT NOT NULL CHECK (type IN ('PHONE', 'EMAIL', 'IP', 'PINCODE')),
    value       TEXT NOT NULL,
    reason      TEXT,
    added_by    TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (type, value)
);
CREATE INDEX IF NOT EXISTS idx_fraud_blocklist_type_val ON public.fraud_blocklist(type, value);

ALTER TABLE public.fraud_blocklist ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow manage fraud_blocklist" ON public.fraud_blocklist;

DROP POLICY IF EXISTS "fraud_blocklist_select" ON public.fraud_blocklist;
CREATE POLICY "fraud_blocklist_select" ON public.fraud_blocklist
    FOR SELECT TO authenticated
    USING (
        public.admin_has_permission('security.view')
        OR public.admin_has_permission('security.manage')
        OR public.admin_has_permission('orders.manage')
    );

DROP POLICY IF EXISTS "fraud_blocklist_write" ON public.fraud_blocklist;
CREATE POLICY "fraud_blocklist_write" ON public.fraud_blocklist
    FOR ALL TO authenticated
    USING (public.admin_has_permission('security.manage'))
    WITH CHECK (public.admin_has_permission('security.manage'));

-- Lets checkout ask "is this phone / e-mail / pincode blocked?" without exposing the list.
CREATE OR REPLACE FUNCTION public.is_blocked_customer(p_phone TEXT, p_email TEXT, p_pincode TEXT)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.fraud_blocklist b
        WHERE (b.type = 'PHONE'   AND right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 10)
                                     = right(regexp_replace(b.value, '\D', '', 'g'), 10)
                                  AND length(regexp_replace(b.value, '\D', '', 'g')) >= 10)
           OR (b.type = 'EMAIL'   AND lower(trim(b.value)) = lower(trim(coalesce(p_email, ''))))
           OR (b.type = 'PINCODE' AND trim(b.value) = trim(coalesce(p_pincode, '')))
           OR (b.type = 'IP'      AND b.value = public.request_ip())
    )
$$;

GRANT EXECUTE ON FUNCTION public.is_blocked_customer(TEXT, TEXT, TEXT) TO anon, authenticated;
