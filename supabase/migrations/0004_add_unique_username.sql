-- ============================================================================
-- MISTI ORDERS — PHASE 2 MIGRATION 0004: GLOBALLY UNIQUE USERNAMES
-- ============================================================================
-- Allows staff & owners to log in with a simple unique username + password
-- (no email required), while keeping email login working for existing users.
-- ============================================================================

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS username text;

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_username_format_check;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_username_format_check
  CHECK (
    username IS NULL
    OR username ~ '^[a-z0-9][a-z0-9._-]{2,29}$'
  );

-- Globally unique across ALL restaurants (case-insensitive)
CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_username_unique_lower
  ON public.profiles (lower(username))
  WHERE username IS NOT NULL;

-- Update auth trigger so new users created with username metadata save it cleanly
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_username text;
BEGIN
  v_username := NULLIF(lower(trim(COALESCE(NEW.raw_user_meta_data->>'username', ''))), '');

  INSERT INTO public.profiles (id, full_name, email, username, is_super_admin)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
    NEW.email,
    v_username,
    false
  )
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    username = COALESCE(EXCLUDED.username, public.profiles.username);

  RETURN NEW;
END;
$$;