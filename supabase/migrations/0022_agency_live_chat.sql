CREATE TABLE IF NOT EXISTS public.agency_chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  sender_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  sender_role text NOT NULL CHECK (sender_role IN ('owner', 'super_admin')),
  sender_name text NOT NULL,
  message text NOT NULL,
  seen_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_agency_chat_rest_created
  ON public.agency_chat_messages (restaurant_id, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_agency_chat_unread
  ON public.agency_chat_messages (restaurant_id, sender_role, seen_at);

ALTER TABLE public.agency_chat_messages ENABLE ROW LEVEL SECURITY;
