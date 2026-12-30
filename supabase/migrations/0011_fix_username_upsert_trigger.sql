-- ============================================================================
-- MISTI ORDERS — MIGRATION 0011: FIX USERNAME UPSERT TRIGGER + CLEAN ORPHANS
-- ============================================================================

-- 1. Free up usernames that got stuck when failed staff creation rolled back
DELETE FROM public.reserved_usernames ru
WHERE ru.status = 'active'
  AND ru.first_user_id IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM public.profiles p WHERE p.id = ru.first_user_id
  );

-- 2. Fix trigger so same-user upsert does not conflict with itself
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
  v_existing_owner uuid;
  v_existing_status text;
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
    SELECT first_user_id, status
    INTO v_existing_owner, v_existing_status
    FROM public.reserved_usernames
    WHERE username = v_new;

    IF FOUND THEN
      -- Allow same-user idempotent upsert when already active for this exact user
      IF TG_OP = 'INSERT' AND v_existing_owner = NEW.id AND v_existing_status = 'active' THEN
        RETURN NEW;
      END IF;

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
