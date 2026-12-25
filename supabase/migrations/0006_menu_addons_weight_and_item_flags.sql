-- ============================================================================
-- MISTI ORDERS — MIGRATION 0006: PORTION WEIGHTS + DISH EXTRAS/INSTRUCTIONS FLAGS
-- ============================================================================

ALTER TABLE public.add_ons
  ADD COLUMN IF NOT EXISTS portion_label text,
  ADD COLUMN IF NOT EXISTS auto_attach boolean NOT NULL DEFAULT true;

ALTER TABLE public.menu_items
  ADD COLUMN IF NOT EXISTS portion_label text,
  ADD COLUMN IF NOT EXISTS allow_addons boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS allow_instructions boolean NOT NULL DEFAULT true;
