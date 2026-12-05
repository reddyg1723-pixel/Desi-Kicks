-- =============================================================================
-- Migration: Editable SoleCoins Auto-Rate & Admin Product Reviews Moderation
-- =============================================================================

-- 1. Helper to read configured SoleCoins cashback percentage (default 5%)
CREATE OR REPLACE FUNCTION public.solecoins_earn_percent()
RETURNS NUMERIC
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE
    v_val     JSONB;
    v_percent NUMERIC;
BEGIN
    SELECT value INTO v_val
      FROM public.site_settings
     WHERE key = 'solecoins_earn_rate'
     LIMIT 1;

    IF v_val IS NULL THEN
        RETURN 5;
    END IF;

    v_percent := coalesce(
        NULLIF(v_val ->> 'percent', '')::NUMERIC,
        5
    );

    RETURN least(100, greatest(0, v_percent));
EXCEPTION WHEN others THEN
    RETURN 5;
END;
$$;

-- 2. Update rewards_eligible_earn to use configured SoleCoins earn percentage
CREATE OR REPLACE FUNCTION public.rewards_eligible_earn(
    p_total_amount NUMERIC,
    p_shipping_fee NUMERIC
)
RETURNS INTEGER
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
    SELECT greatest(
        0,
        round(
            greatest(0, coalesce(p_total_amount, 0) - coalesce(p_shipping_fee, 0))
            * (public.solecoins_earn_percent() / 100.0)
        )::INT
    )
$$;

-- 3. Update orders_rewards_after_write ledger label to reflect dynamic rate
CREATE OR REPLACE FUNCTION public.orders_rewards_after_write()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
    v_earned   INT;
    v_redeemed INT;
    v_pct      NUMERIC;
    v_pct_text TEXT;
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

    -- Credit dynamic % cashback once order is PAID and not CANCELLED
    IF NEW.order_status <> 'CANCELLED'
       AND NEW.payment_status = 'PAID'
       AND NEW.coins_earned > 0 THEN
        v_pct := public.solecoins_earn_percent();
        v_pct_text := trim(to_char(v_pct, 'FM990.##'));
        IF right(v_pct_text, 1) = '.' THEN
            v_pct_text := left(v_pct_text, length(v_pct_text) - 1);
        END IF;

        INSERT INTO public.reward_transactions (
            customer_email, customer_phone, order_number, type, coins, description, created_by
        )
        VALUES (
            lower(trim(NEW.customer_email)),
            NEW.customer_phone,
            NEW.order_number,
            'EARN',
            NEW.coins_earned,
            v_pct_text || '% Cashback on Order #' || NEW.order_number,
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

-- 4. Seed default solecoins_earn_rate setting if not already configured
INSERT INTO public.site_settings (key, value, updated_at)
VALUES ('solecoins_earn_rate', '{"percent": 5}'::jsonb, now())
ON CONFLICT (key) DO NOTHING;

-- 5. RLS policies for site_settings keys managed by Coupons & Reviews sections
DROP POLICY IF EXISTS "site_settings_solecoins_rate_write" ON public.site_settings;
CREATE POLICY "site_settings_solecoins_rate_write" ON public.site_settings
    FOR ALL TO authenticated
    USING (
        key = 'solecoins_earn_rate'
        AND public.admin_has_permission('coupons.manage')
    )
    WITH CHECK (
        key = 'solecoins_earn_rate'
        AND public.admin_has_permission('coupons.manage')
    );

DROP POLICY IF EXISTS "site_settings_reviews_write" ON public.site_settings;
CREATE POLICY "site_settings_reviews_write" ON public.site_settings
    FOR ALL TO authenticated
    USING (
        key = 'product_reviews_store'
        AND (
            public.admin_has_permission('catalog.manage')
            OR public.admin_has_permission('footer.manage')
        )
    )
    WITH CHECK (
        key = 'product_reviews_store'
        AND (
            public.admin_has_permission('catalog.manage')
            OR public.admin_has_permission('footer.manage')
        )
    );

-- 6. Public storefront RPCs for submitting product reviews & voting helpful
CREATE OR REPLACE FUNCTION public.submit_product_review(
    p_slug TEXT,
    p_review JSONB
)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
    v_store      JSONB;
    v_by_slug    JSONB;
    v_deleted    JSONB;
    v_existing   JSONB;
    v_clean_slug TEXT := trim(coalesce(p_slug, ''));
BEGIN
    IF v_clean_slug = '' OR p_review IS NULL OR coalesce(p_review ->> 'id', '') = '' THEN
        RETURN jsonb_build_object('ok', false);
    END IF;

    SELECT coalesce(value, '{}'::jsonb) INTO v_store
      FROM public.site_settings
     WHERE key = 'product_reviews_store'
     LIMIT 1;

    v_by_slug := coalesce(v_store -> 'reviewsBySlug', '{}'::jsonb);
    v_deleted := coalesce(v_store -> 'deletedIds', '[]'::jsonb);
    v_existing := coalesce(v_by_slug -> v_clean_slug, '[]'::jsonb);

    v_existing := jsonb_build_array(p_review) || v_existing;
    v_by_slug := jsonb_set(v_by_slug, ARRAY[v_clean_slug], v_existing, true);

    INSERT INTO public.site_settings (key, value, updated_at)
    VALUES (
        'product_reviews_store',
        jsonb_build_object('reviewsBySlug', v_by_slug, 'deletedIds', v_deleted),
        now()
    )
    ON CONFLICT (key) DO UPDATE
    SET value = EXCLUDED.value,
        updated_at = now();

    RETURN jsonb_build_object('ok', true);
END;
$$;

GRANT EXECUTE ON FUNCTION public.submit_product_review(TEXT, JSONB) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.vote_product_review_helpful(
    p_slug TEXT,
    p_review_id TEXT
)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
    v_store      JSONB;
    v_by_slug    JSONB;
    v_deleted    JSONB;
    v_list       JSONB;
    v_updated    JSONB := '[]'::jsonb;
    v_item       JSONB;
    v_clean_slug TEXT := trim(coalesce(p_slug, ''));
    v_clean_id   TEXT := trim(coalesce(p_review_id, ''));
BEGIN
    IF v_clean_slug = '' OR v_clean_id = '' THEN
        RETURN jsonb_build_object('ok', false);
    END IF;

    SELECT coalesce(value, '{}'::jsonb) INTO v_store
      FROM public.site_settings
     WHERE key = 'product_reviews_store'
     LIMIT 1;

    v_by_slug := coalesce(v_store -> 'reviewsBySlug', '{}'::jsonb);
    v_deleted := coalesce(v_store -> 'deletedIds', '[]'::jsonb);
    v_list := coalesce(v_by_slug -> v_clean_slug, '[]'::jsonb);

    FOR v_item IN SELECT * FROM jsonb_array_elements(v_list)
    LOOP
        IF (v_item ->> 'id') = v_clean_id THEN
            v_item := jsonb_set(
                v_item,
                '{helpfulCount}',
                to_jsonb(coalesce((v_item ->> 'helpfulCount')::INT, 0) + 1),
                true
            );
        END IF;
        v_updated := v_updated || jsonb_build_array(v_item);
    END LOOP;

    v_by_slug := jsonb_set(v_by_slug, ARRAY[v_clean_slug], v_updated, true);

    INSERT INTO public.site_settings (key, value, updated_at)
    VALUES (
        'product_reviews_store',
        jsonb_build_object('reviewsBySlug', v_by_slug, 'deletedIds', v_deleted),
        now()
    )
    ON CONFLICT (key) DO UPDATE
    SET value = EXCLUDED.value,
        updated_at = now();

    RETURN jsonb_build_object('ok', true);
END;
$$;

GRANT EXECUTE ON FUNCTION public.vote_product_review_helpful(TEXT, TEXT) TO anon, authenticated;
