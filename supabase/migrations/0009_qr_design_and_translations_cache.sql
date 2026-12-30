-- ============================================================================
-- MISTI ORDERS — MIGRATION 0009: CUSTOM QR DESIGN + WORLDWIDE TRANSLATION CACHE
-- ============================================================================

ALTER TABLE public.restaurant_settings
  ADD COLUMN IF NOT EXISTS qr_design jsonb NOT NULL DEFAULT '{"template":"classic","centerMode":"name","centerText":"","logoUrl":null}'::jsonb;

CREATE TABLE IF NOT EXISTS public.menu_translation_cache (
  source_hash text NOT NULL,
  target_lang text NOT NULL,
  source_text text NOT NULL,
  translated_text text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (source_hash, target_lang)
);

ALTER TABLE public.menu_translation_cache ENABLE ROW LEVEL SECURITY;
