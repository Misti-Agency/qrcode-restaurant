-- ============================================================================
-- MISTI ORDERS — MIGRATION 0007: DISH TASTE & SERVING STYLE TAGS
-- ============================================================================
-- Enables tags like Hot, Cold, Spicy, Sweet, Mild, Crispy, Cheesy, Jain, etc.
-- so customers can search & filter dishes by mood/taste on the QR menu.
-- ============================================================================

ALTER TABLE public.menu_items
  ADD COLUMN IF NOT EXISTS taste_tags text[] NOT NULL DEFAULT '{}';

CREATE INDEX IF NOT EXISTS idx_menu_items_taste_tags
  ON public.menu_items USING gin (taste_tags);
