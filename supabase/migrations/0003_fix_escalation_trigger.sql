-- ============================================================================
-- MISTI ORDERS — PHASE 1 MIGRATION 0003: FIX SUPER ADMIN ESCALATION GUARD
-- ============================================================================
-- Switches trigger function from SECURITY DEFINER to SECURITY INVOKER so
-- `current_user` reflects the real calling role (`authenticated` vs `service_role`).
-- ============================================================================

CREATE OR REPLACE FUNCTION public.prevent_super_admin_escalation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  IF NEW.is_super_admin IS DISTINCT FROM OLD.is_super_admin THEN
    IF current_user NOT IN ('postgres', 'service_role', 'supabase_admin') THEN
      IF auth.uid() IS NULL OR NOT public.is_super_admin() THEN
        RAISE EXCEPTION 'Forbidden: cannot modify is_super_admin flag';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;