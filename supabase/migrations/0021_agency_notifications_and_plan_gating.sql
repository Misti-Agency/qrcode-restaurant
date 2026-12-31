CREATE TABLE IF NOT EXISTS public.agency_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  target_restaurant_id uuid REFERENCES public.restaurants(id) ON DELETE CASCADE,
  title text NOT NULL,
  message text NOT NULL,
  severity text NOT NULL DEFAULT 'info' CHECK (severity IN ('info', 'success', 'warning', 'urgent')),
  action_label text,
  action_url text,
  is_pinned boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  sent_by_name text NOT NULL DEFAULT 'Misti Agency',
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_agency_notifications_target
  ON public.agency_notifications (target_restaurant_id, is_active, created_at DESC);

CREATE TABLE IF NOT EXISTS public.agency_notification_reads (
  notification_id uuid NOT NULL REFERENCES public.agency_notifications(id) ON DELETE CASCADE,
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  read_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (notification_id, restaurant_id)
);

CREATE INDEX IF NOT EXISTS idx_agency_notification_reads_rest
  ON public.agency_notification_reads (restaurant_id, read_at DESC);

ALTER TABLE public.agency_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agency_notification_reads ENABLE ROW LEVEL SECURITY;
