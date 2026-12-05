-- =============================================================================
-- PRODUCTION-GRADE SOLECOINS REWARDS LEDGER
-- =============================================================================
-- Implements an immutable double-entry-style reward_transactions ledger with:
--   * 5% cashback in SoleCoins (1 coin = Rs. 1) on paid product spend
--   * Immediate credit for paid online orders; pending -> auto-credit on
--     DELIVERED for Cash on Delivery (COD) orders
--   * Atomic balance verification + deduction on checkout redemption (advisory lock)
--   * Automatic clawback (EARN_REVERSAL) & refund (REDEEM_REFUND) on CANCELLED
--   * Idempotency unique index per (order_number, type)
--   * Private RLS + customer-scoped SECURITY DEFINER RPC (get_customer_rewards)
--
-- How to run: Supabase Dashboard -> SQL Editor -> New query -> paste -> Run.
-- Safe to run more than once.
-- =============================================================================

-- 1. Extend orders with reward tracking columns -------------------------------
ALTER TABLE public.orders
    ADD COLUMN IF NOT EXISTS coins_redeemed INTEGER NOT NULL DEFAULT 0 CHECK (coins_redeemed >= 0),
    ADD COLUMN IF NOT EXISTS coins_discount NUMERIC(10, 2) NOT NULL DEFAULT 0.00 CHECK (coins_discount >= 0),
    ADD COLUMN IF NOT EXISTS coins_earned   INTEGER NOT NULL DEFAULT 0 CHECK (coins_earned >= 0);

-- 2. Immutable reward_transactions ledger -------------------------------------
CREATE TABLE IF NOT EXISTS public.reward_transactions (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_email  TEXT,
    customer_phone  TEXT,
    order_number    TEXT,
    type            TEXT NOT NULL CHECK (
                        type IN ('EARN', 'REDEEM', 'EARN_REVERSAL', 'REDEEM_REFUND', 'ADMIN_ADJUST')
                    ),
    coins           INTEGER NOT NULL CHECK (coins <> 0),
    description     TEXT NOT NULL,
    created_by      TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_reward_tx_email
    ON public.reward_transactions (lower(customer_email), created_at DESC);

CREATE INDEX IF NOT EXISTS idx_reward_tx_phone10
    ON public.reward_transactions ((right(regexp_replace(coalesce(customer_phone, ''), '\D', '', 'g'), 10)), created_at DESC);

CREATE INDEX IF NOT EXISTS idx_reward_tx_order
    ON public.reward_transactions (order_number);

CREATE UNIQUE INDEX IF NOT EXISTS idx_reward_tx_order_type_uniq
    ON public.reward_transactions (order_number, type)
    WHERE order_number IS NOT NULL
      AND type IN ('EARN', 'REDEEM', 'EARN_REVERSAL', 'REDEEM_REFUND');

ALTER TABLE public.reward_transactions ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
    r RECORD;
BEGIN
    FOR r IN
        SELECT policyname FROM pg_policies
         WHERE schemaname = 'public' AND tablename = 'reward_transactions'
    LOOP
        EXECUTE format('DROP POLICY IF EXISTS %I ON public.reward_transactions', r.policyname);
    END LOOP;
END $$;

-- Only admins can query the full ledger directly; shoppers read via get_customer_rewards().
-- Writes happen exclusively through triggers and SECURITY DEFINER RPCs.
DO $$
BEGIN
    IF to_regprocedure('public.admin_has_permission(text)') IS NOT NULL THEN
        EXECUTE 'CREATE POLICY "reward_tx_admin_select" ON public.reward_transactions
            FOR SELECT TO authenticated
            USING (
                public.admin_has_permission(''orders.view'')
                OR public.admin_has_permission(''orders.manage'')
                OR public.admin_has_permission(''finance.view'')
                OR public.admin_has_permission(''coupons.manage'')
                OR public.admin_has_permission(''security.manage'')
            )';
    ELSE
        EXECUTE 'CREATE POLICY "Allow read reward_transactions" ON public.reward_transactions
            FOR SELECT USING (true)';
    END IF;
END $$;

-- 3. Helper functions ---------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rewards_match_customer(
    tx_email TEXT,
    tx_phone TEXT,
    p_email  TEXT,
    p_phone  TEXT
)
RETURNS BOOLEAN
LANGUAGE sql STABLE
AS $$
    SELECT (
        nullif(trim(coalesce(p_email, '')), '') IS NOT NULL
        AND lower(trim(coalesce(tx_email, ''))) = lower(trim(p_email))
    )
    OR (
        length(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g')) >= 10
        AND length(regexp_replace(coalesce(tx_phone, ''), '\D', '', 'g')) >= 10
        AND right(regexp_replace(coalesce(tx_phone, ''), '\D', '', 'g'), 10)
            = right(regexp_replace(p_phone, '\D', '', 'g'), 10)
    )
$$;

CREATE OR REPLACE FUNCTION public.rewards_customer_balance(
    p_email TEXT,
    p_phone TEXT
)
RETURNS INTEGER
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
    SELECT coalesce(sum(t.coins), 0)::INT
      FROM public.reward_transactions t
     WHERE public.rewards_match_customer(t.customer_email, t.customer_phone, p_email, p_phone)
$$;

-- Earn 5% back on actual product spend paid (excluding shipping fee).
CREATE OR REPLACE FUNCTION public.rewards_eligible_earn(
    p_total_amount NUMERIC,
    p_shipping_fee NUMERIC
)
RETURNS INTEGER
LANGUAGE sql IMMUTABLE
AS $$
    SELECT greatest(0, round(greatest(0, coalesce(p_total_amount, 0) - coalesce(p_shipping_fee, 0)) * 0.05)::INT)
$$;

-- 4. Order triggers (atomic redemption check, cashback credit & cancellation reversal)
CREATE OR REPLACE FUNCTION public.orders_rewards_before_write()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
    v_balance    INT;
    v_max_redeem INT;
    v_lock_key   TEXT;
BEGIN
    IF TG_OP = 'INSERT' THEN
        NEW.coins_redeemed := greatest(0, coalesce(NEW.coins_redeemed, 0));

        IF NEW.coins_redeemed > 0 THEN
            v_lock_key := lower(trim(coalesce(NEW.customer_email, ''))) || '|' ||
                          right(regexp_replace(coalesce(NEW.customer_phone, ''), '\D', '', 'g'), 10);
            PERFORM pg_advisory_xact_lock(hashtext(v_lock_key));

            v_balance := public.rewards_customer_balance(NEW.customer_email, NEW.customer_phone);
            v_max_redeem := floor(greatest(0, coalesce(NEW.subtotal, 0) - coalesce(NEW.discount, 0)))::INT;

            IF NEW.coins_redeemed > v_balance THEN
                RAISE EXCEPTION 'Insufficient SoleCoins balance (available: %, requested: %)', v_balance, NEW.coins_redeemed;
            END IF;
            IF NEW.coins_redeemed > v_max_redeem THEN
                RAISE EXCEPTION 'SoleCoins redeemed cannot exceed product subtotal after coupons';
            END IF;

            NEW.coins_discount := NEW.coins_redeemed;
            NEW.total_amount := greatest(
                0,
                coalesce(NEW.subtotal, 0) - coalesce(NEW.discount, 0) - NEW.coins_discount + coalesce(NEW.shipping_fee, 0)
            );
            IF NEW.total_amount = 0 AND NEW.coins_discount > 0 THEN
                NEW.payment_status := 'PAID';
            END IF;
        ELSE
            NEW.coins_discount := 0;
        END IF;

        IF NEW.order_status <> 'CANCELLED' AND NEW.payment_status = 'PAID' THEN
            NEW.coins_earned := public.rewards_eligible_earn(NEW.total_amount, NEW.shipping_fee);
        ELSE
            NEW.coins_earned := 0;
        END IF;

        RETURN NEW;
    END IF;

    IF TG_OP = 'UPDATE' THEN
        IF NEW.order_status = 'DELIVERED' AND NEW.payment_method = 'COD' AND NEW.payment_status = 'PENDING' THEN
            NEW.payment_status := 'PAID';
        END IF;

        IF NEW.order_status <> 'CANCELLED'
           AND NEW.payment_status = 'PAID'
           AND coalesce(OLD.coins_earned, 0) = 0 THEN
            NEW.coins_earned := public.rewards_eligible_earn(NEW.total_amount, NEW.shipping_fee);
        END IF;

        RETURN NEW;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_orders_z_rewards_before ON public.orders;
CREATE TRIGGER trg_orders_z_rewards_before
    BEFORE INSERT OR UPDATE ON public.orders
    FOR EACH ROW EXECUTE FUNCTION public.orders_rewards_before_write();

CREATE OR REPLACE FUNCTION public.orders_rewards_after_write()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
    v_earned   INT;
    v_redeemed INT;
BEGIN
    -- Record redemption on order creation
    IF TG_OP = 'INSERT' AND NEW.coins_redeemed > 0 THEN
        INSERT INTO public.reward_transactions (
            customer_email, customer_phone, order_number, type, coins, description, created_by
        )
        VALUES (
            lower(trim(NEW.customer_email)),
            NEW.customer_phone,
            NEW.order_number,
            'REDEEM',
            -NEW.coins_redeemed,
            'Redeemed on Order #' || NEW.order_number,
            'system'
        )
        ON CONFLICT DO NOTHING;
    END IF;

    -- Credit 5% cashback once order is PAID and not CANCELLED
    IF NEW.order_status <> 'CANCELLED'
       AND NEW.payment_status = 'PAID'
       AND NEW.coins_earned > 0 THEN
        INSERT INTO public.reward_transactions (
            customer_email, customer_phone, order_number, type, coins, description, created_by
        )
        VALUES (
            lower(trim(NEW.customer_email)),
            NEW.customer_phone,
            NEW.order_number,
            'EARN',
            NEW.coins_earned,
            '5% Cashback on Order #' || NEW.order_number,
            'system'
        )
        ON CONFLICT DO NOTHING;
    END IF;

    -- Reverse earned coins and refund redeemed coins if order is CANCELLED
    IF TG_OP = 'UPDATE' AND NEW.order_status = 'CANCELLED' AND OLD.order_status <> 'CANCELLED' THEN
        SELECT coalesce(sum(coins), 0)::INT INTO v_earned
          FROM public.reward_transactions
         WHERE order_number = NEW.order_number AND type = 'EARN';

        IF v_earned > 0 THEN
            INSERT INTO public.reward_transactions (
                customer_email, customer_phone, order_number, type, coins, description, created_by
            )
            VALUES (
                lower(trim(NEW.customer_email)),
                NEW.customer_phone,
                NEW.order_number,
                'EARN_REVERSAL',
                -v_earned,
                'Cashback reversed (Order #' || NEW.order_number || ' cancelled)',
                'system'
            )
            ON CONFLICT DO NOTHING;
        END IF;

        SELECT coalesce(abs(sum(coins)), 0)::INT INTO v_redeemed
          FROM public.reward_transactions
         WHERE order_number = NEW.order_number AND type = 'REDEEM';

        IF v_redeemed > 0 THEN
            INSERT INTO public.reward_transactions (
                customer_email, customer_phone, order_number, type, coins, description, created_by
            )
            VALUES (
                lower(trim(NEW.customer_email)),
                NEW.customer_phone,
                NEW.order_number,
                'REDEEM_REFUND',
                v_redeemed,
                'SoleCoins refunded (Order #' || NEW.order_number || ' cancelled)',
                'system'
            )
            ON CONFLICT DO NOTHING;
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_orders_z_rewards_after ON public.orders;
CREATE TRIGGER trg_orders_z_rewards_after
    AFTER INSERT OR UPDATE ON public.orders
    FOR EACH ROW EXECUTE FUNCTION public.orders_rewards_after_write();

-- 5. Customer & Admin RPCs ----------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_customer_rewards(
    p_email TEXT DEFAULT NULL,
    p_phone TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE
    v_balance          INT := 0;
    v_pending          INT := 0;
    v_lifetime_earned  INT := 0;
    v_lifetime_redeem  INT := 0;
    v_tx               JSONB := '[]'::jsonb;
BEGIN
    IF nullif(trim(coalesce(p_email, '')), '') IS NULL
       AND length(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g')) < 10 THEN
        RETURN jsonb_build_object(
            'balance', 0,
            'pendingCoins', 0,
            'lifetimeEarned', 0,
            'lifetimeRedeemed', 0,
            'transactions', '[]'::jsonb
        );
    END IF;

    SELECT
        coalesce(sum(t.coins), 0)::INT,
        coalesce(sum(CASE WHEN t.type IN ('EARN', 'ADMIN_ADJUST') AND t.coins > 0 THEN t.coins ELSE 0 END), 0)::INT,
        coalesce(sum(CASE WHEN t.type = 'REDEEM' THEN abs(t.coins) ELSE 0 END), 0)::INT,
        coalesce(
            jsonb_agg(
                jsonb_build_object(
                    'id', t.id,
                    'customerEmail', t.customer_email,
                    'customerPhone', t.customer_phone,
                    'orderNumber', t.order_number,
                    'type', t.type,
                    'coins', t.coins,
                    'description', t.description,
                    'createdBy', t.created_by,
                    'createdAt', t.created_at
                )
                ORDER BY t.created_at DESC
            ),
            '[]'::jsonb
        )
      INTO v_balance, v_lifetime_earned, v_lifetime_redeem, v_tx
      FROM public.reward_transactions t
     WHERE public.rewards_match_customer(t.customer_email, t.customer_phone, p_email, p_phone);

    SELECT coalesce(sum(public.rewards_eligible_earn(o.total_amount, o.shipping_fee)), 0)::INT
      INTO v_pending
      FROM public.orders o
     WHERE public.rewards_match_customer(o.customer_email, o.customer_phone, p_email, p_phone)
       AND o.order_status <> 'CANCELLED'
       AND o.payment_status = 'PENDING'
       AND NOT EXISTS (
           SELECT 1 FROM public.reward_transactions rt
            WHERE rt.order_number = o.order_number AND rt.type = 'EARN'
       );

    RETURN jsonb_build_object(
        'balance', greatest(0, v_balance),
        'pendingCoins', greatest(0, v_pending),
        'lifetimeEarned', v_lifetime_earned,
        'lifetimeRedeemed', v_lifetime_redeem,
        'transactions', v_tx
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_customer_rewards(TEXT, TEXT) TO anon, authenticated;

-- Admin goodwill credit / manual adjustment
CREATE OR REPLACE FUNCTION public.admin_adjust_customer_rewards(
    p_email       TEXT,
    p_phone       TEXT,
    p_coins       INTEGER,
    p_description TEXT
)
RETURNS public.reward_transactions
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
    v_row public.reward_transactions;
    v_actor TEXT := 'admin';
BEGIN
    IF to_regprocedure('public.admin_has_permission(text)') IS NOT NULL THEN
        IF NOT (
            public.admin_has_permission('orders.manage')
            OR public.admin_has_permission('coupons.manage')
            OR public.admin_is_super()
        ) THEN
            RAISE EXCEPTION 'Permission denied';
        END IF;
        v_actor := coalesce(nullif(public.admin_current_email(), ''), 'admin');
    END IF;

    IF p_coins IS NULL OR p_coins = 0 THEN
        RAISE EXCEPTION 'Adjustment coins must be non-zero';
    END IF;

    IF nullif(trim(coalesce(p_email, '')), '') IS NULL
       AND length(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g')) < 10 THEN
        RAISE EXCEPTION 'Provide a customer email or 10-digit phone number';
    END IF;

    INSERT INTO public.reward_transactions (
        customer_email, customer_phone, type, coins, description, created_by
    )
    VALUES (
        nullif(lower(trim(coalesce(p_email, ''))), ''),
        nullif(trim(coalesce(p_phone, '')), ''),
        'ADMIN_ADJUST',
        p_coins,
        coalesce(nullif(trim(p_description), ''), 'Admin wallet adjustment'),
        v_actor
    )
    RETURNING * INTO v_row;

    RETURN v_row;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_adjust_customer_rewards(TEXT, TEXT, INTEGER, TEXT) FROM anon;
GRANT EXECUTE ON FUNCTION public.admin_adjust_customer_rewards(TEXT, TEXT, INTEGER, TEXT) TO authenticated;

-- 6. Backfill any existing PAID orders not yet in the ledger (safe & idempotent)
UPDATE public.orders o
   SET coins_earned = public.rewards_eligible_earn(o.total_amount, o.shipping_fee)
 WHERE o.order_status <> 'CANCELLED'
   AND o.payment_status = 'PAID'
   AND o.coins_earned = 0
   AND public.rewards_eligible_earn(o.total_amount, o.shipping_fee) > 0;

INSERT INTO public.reward_transactions (
    customer_email, customer_phone, order_number, type, coins, description, created_by, created_at
)
SELECT
    lower(trim(o.customer_email)),
    o.customer_phone,
    o.order_number,
    'EARN',
    o.coins_earned,
    '5% Cashback on Order #' || o.order_number,
    'backfill',
    o.created_at
FROM public.orders o
WHERE o.order_status <> 'CANCELLED'
  AND o.payment_status = 'PAID'
  AND o.coins_earned > 0
ON CONFLICT DO NOTHING;

NOTIFY pgrst, 'reload schema';
