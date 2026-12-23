-- ============================================================================
-- MISTI ORDERS — MIGRATION 0005: PERMANENT USERNAME LOCK + STAFF SOFT DELETE
-- ============================================================================
-- 1. `reserved_usernames` permanently remembers every username EVER used across
--    all restaurants (even after username edit or staff deletion).
-- 2. `restaurant_members.deleted_at` soft-deletes staff so Owner sees a clean
--    team list while Super Admin keeps full A-to-Z audit/order/bill history.
-- ============================================================================

ALTER TABLE public.restaurant_members
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz;

CREATE TABLE IF NOT EXISTS public.reserved_usernames (
  username text PRIMARY KEY CHECK (username ~ '^[a-z0-9][a-z0-9._-]{2,29}$'),
  first_user_id uuid,
  restaurant_id uuid REFERENCES public.restaurants(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'changed', 'deleted')),
  reserved_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.reserved_usernames ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "reserved_usernames_super_admin_select" ON public.reserved_usernames;
CREATE POLICY "reserved_usernames_super_admin_select" ON public.reserved_usernames
  FOR SELECT TO authenticated
  USING (public.is_super_admin());

-- Backfill all existing usernames into reserved_usernames
INSERT INTO public.reserved_usernames (username, first_user_id, restaurant_id, status)
SELECT
  lower(p.username),
  p.id,
  (SELECT rm.restaurant_id FROM public.restaurant_members rm WHERE rm.user_id = p.id LIMIT 1),
  'active'
FROM public.profiles p
WHERE p.username IS NOT NULL
ON CONFLICT (username) DO NOTHING;

-- Database-level guard: once a username is ever used, nobody can reuse it
CREATE OR REPLACE FUNCTION public.enforce_permanent_username_reservation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_new text;
  v_old text;
  v_rest_id uuid;
BEGIN
  v_new := NULLIF(lower(trim(COALESCE(NEW.username, ''))), '');
  NEW.username := v_new;

  IF TG_OP = 'UPDATE' THEN
    v_old := NULLIF(lower(trim(COALESCE(OLD.username, ''))), '');
    IF v_old IS NOT NULL AND v_old IS DISTINCT FROM v_new THEN
      UPDATE public.reserved_usernames
      SET status = 'changed', updated_at = now()
      WHERE username = v_old;
    END IF;
  END IF;

  IF v_new IS NOT NULL AND (TG_OP = 'INSERT' OR v_new IS DISTINCT FROM OLD.username) THEN
    IF EXISTS (SELECT 1 FROM public.reserved_usernames WHERE username = v_new) THEN
      RAISE EXCEPTION 'Username "%" was already used earlier and can never be reused.', v_new
        USING ERRCODE = '23505';
    END IF;

    SELECT rm.restaurant_id INTO v_rest_id
    FROM public.restaurant_members rm
    WHERE rm.user_id = NEW.id
    LIMIT 1;

    INSERT INTO public.reserved_usernames (username, first_user_id, restaurant_id, status)
    VALUES (v_new, NEW.id, v_rest_id, 'active');
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_reserve_profile_username ON public.profiles;
CREATE TRIGGER trg_reserve_profile_username
  BEFORE INSERT OR UPDATE OF username ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.enforce_permanent_username_reservation();
