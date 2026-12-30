-- ============================================================================
-- MISTI ORDERS — MIGRATION 0008: TABLES & SECURE QR TOKENS
-- ============================================================================

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'restaurant_tables'
      AND column_name = 'qr_token'
      AND data_type <> 'text'
  ) THEN
    ALTER TABLE public.restaurant_tables ALTER COLUMN qr_token DROP DEFAULT;
    ALTER TABLE public.restaurant_tables ALTER COLUMN qr_token TYPE text USING qr_token::text;
  END IF;
END $$;

ALTER TABLE public.restaurant_tables
  ADD COLUMN IF NOT EXISTS display_name text,
  ADD COLUMN IF NOT EXISTS zone text DEFAULT 'Main Hall',
  ADD COLUMN IF NOT EXISTS capacity integer NOT NULL DEFAULT 4,
  ADD COLUMN IF NOT EXISTS qr_token text,
  ADD COLUMN IF NOT EXISTS qr_version integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS qr_rotated_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS sort_order integer NOT NULL DEFAULT 0;

UPDATE public.restaurant_tables
SET qr_token = replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')
WHERE qr_token IS NULL OR trim(qr_token) = '';

ALTER TABLE public.restaurant_tables
  ALTER COLUMN qr_token SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_restaurant_tables_qr_token_unique
  ON public.restaurant_tables (qr_token);

CREATE UNIQUE INDEX IF NOT EXISTS idx_restaurant_tables_rest_number_unique
  ON public.restaurant_tables (restaurant_id, lower(table_number));
