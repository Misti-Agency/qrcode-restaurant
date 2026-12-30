-- ============================================================================
-- MISTI AGENCY — MIGRATION 0015: PHASE 2 DATA VAULT, HISTORY TRIGGERS & EXPORTS
-- ============================================================================

-- 1. TAMPER-RESISTANT AUDIT LOGS EXTENSION
ALTER TABLE public.audit_logs
  ADD COLUMN IF NOT EXISTS branch_id uuid REFERENCES public.restaurant_branches(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS previous_value jsonb,
  ADD COLUMN IF NOT EXISTS new_value jsonb,
  ADD COLUMN IF NOT EXISTS reason text;

CREATE OR REPLACE FUNCTION public.prevent_audit_log_mutation()
RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only and tamper-resistant; UPDATE and DELETE are prohibited.';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_audit_logs_immutable ON public.audit_logs;
CREATE TRIGGER trg_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_audit_log_mutation();

-- 2. MENU ITEM VERSIONS (PRICE & AVAILABILITY CHANGE HISTORY)
CREATE TABLE IF NOT EXISTS public.menu_item_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  menu_item_id uuid NOT NULL REFERENCES public.menu_items(id) ON DELETE CASCADE,
  change_type text NOT NULL CHECK (change_type IN ('created', 'price_changed', 'updated', 'availability_changed', 'archived')),
  item_name text NOT NULL,
  previous_price numeric(10,2),
  new_price numeric(10,2),
  is_available boolean,
  is_active boolean,
  snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_menu_item_versions_rest
  ON public.menu_item_versions (restaurant_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.log_menu_item_version()
RETURNS trigger AS $$
DECLARE
  v_change text := 'updated';
BEGIN
  IF TG_OP = 'INSERT' THEN
    v_change := 'created';
  ELSIF NEW.is_active = false AND COALESCE(OLD.is_active, true) = true THEN
    v_change := 'archived';
  ELSIF NEW.base_price IS DISTINCT FROM OLD.base_price THEN
    v_change := 'price_changed';
  ELSIF NEW.is_available IS DISTINCT FROM OLD.is_available THEN
    v_change := 'availability_changed';
  END IF;

  IF TG_OP = 'INSERT'
     OR NEW.base_price IS DISTINCT FROM OLD.base_price
     OR NEW.name_en IS DISTINCT FROM OLD.name_en
     OR NEW.is_available IS DISTINCT FROM OLD.is_available
     OR NEW.is_active IS DISTINCT FROM OLD.is_active THEN
    INSERT INTO public.menu_item_versions (
      restaurant_id, menu_item_id, change_type, item_name,
      previous_price, new_price, is_available, is_active, snapshot
    )
    VALUES (
      NEW.restaurant_id,
      NEW.id,
      v_change,
      COALESCE(NEW.name_en, 'Unnamed Item'),
      CASE WHEN TG_OP = 'UPDATE' THEN OLD.base_price ELSE NULL END,
      NEW.base_price,
      NEW.is_available,
      NEW.is_active,
      jsonb_build_object(
        'dietary_type', NEW.dietary_type,
        'category_id', NEW.category_id,
        'description_en', NEW.description_en
      )
    );
  END IF;

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_menu_item_version_log ON public.menu_items;
CREATE TRIGGER trg_menu_item_version_log
  AFTER INSERT OR UPDATE ON public.menu_items
  FOR EACH ROW
  EXECUTE FUNCTION public.log_menu_item_version();

-- 3. QR CODE GENERATION & ROTATION HISTORY
CREATE TABLE IF NOT EXISTS public.qr_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  table_id uuid NOT NULL REFERENCES public.restaurant_tables(id) ON DELETE CASCADE,
  table_number text NOT NULL,
  qr_token text,
  qr_version integer NOT NULL DEFAULT 1,
  event_type text NOT NULL CHECK (event_type IN ('generated', 'rotated', 'activated', 'deactivated')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_qr_history_rest
  ON public.qr_history (restaurant_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.log_table_qr_history()
RETURNS trigger AS $$
DECLARE
  v_event text := 'generated';
BEGIN
  IF TG_OP = 'INSERT' THEN
    v_event := 'generated';
  ELSIF NEW.qr_token IS DISTINCT FROM OLD.qr_token THEN
    v_event := 'rotated';
  ELSIF NEW.is_active IS DISTINCT FROM OLD.is_active THEN
    v_event := CASE WHEN NEW.is_active THEN 'activated' ELSE 'deactivated' END;
  ELSE
    RETURN NEW;
  END IF;

  INSERT INTO public.qr_history (
    restaurant_id, table_id, table_number, qr_token, qr_version, event_type
  )
  VALUES (
    NEW.restaurant_id,
    NEW.id,
    COALESCE(NEW.table_number, '-'),
    NEW.qr_token,
    COALESCE(NEW.qr_version, 1),
    v_event
  );

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_table_qr_history ON public.restaurant_tables;
CREATE TRIGGER trg_table_qr_history
  AFTER INSERT OR UPDATE ON public.restaurant_tables
  FOR EACH ROW
  EXECUTE FUNCTION public.log_table_qr_history();

-- 4. ORDER STATUS HISTORY TRIGGER (EXTENDS EXISTING TABLE SAFELY)
ALTER TABLE public.order_status_history
  ADD COLUMN IF NOT EXISTS restaurant_id uuid REFERENCES public.restaurants(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS previous_status text,
  ADD COLUMN IF NOT EXISTS new_status text,
  ADD COLUMN IF NOT EXISTS reason text;

CREATE OR REPLACE FUNCTION public.log_order_status_transition()
RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'INSERT' OR NEW.status IS DISTINCT FROM OLD.status THEN
    BEGIN
      INSERT INTO public.order_status_history (
        restaurant_id, order_id, previous_status, new_status, reason
      )
      VALUES (
        NEW.restaurant_id,
        NEW.id,
        CASE WHEN TG_OP = 'UPDATE' THEN OLD.status ELSE NULL END,
        NEW.status,
        NEW.rejection_reason
      );
    EXCEPTION WHEN OTHERS THEN
      -- Handle legacy column constraints silently without breaking live orders
      NULL;
    END;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_order_status_transition ON public.orders;
CREATE TRIGGER trg_order_status_transition
  AFTER INSERT OR UPDATE OF status ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.log_order_status_transition();

-- 5. REFUNDS TABLE (RESTAURANT BILL REFUNDS METADATA)
CREATE TABLE IF NOT EXISTS public.refunds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  bill_id uuid REFERENCES public.bills(id) ON DELETE SET NULL,
  order_id uuid REFERENCES public.orders(id) ON DELETE SET NULL,
  currency_code text NOT NULL DEFAULT 'INR',
  amount numeric(10,2) NOT NULL DEFAULT 0,
  reason text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processed', 'failed', 'cancelled')),
  gateway_reference text,
  processed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_refunds_rest ON public.refunds (restaurant_id, created_at DESC);

-- 6. SUPPORT TICKETS FOUNDATION (FOR VAULT SECTION J & PHASE 4 CRM)
CREATE SEQUENCE IF NOT EXISTS public.support_ticket_seq START 1;

CREATE TABLE IF NOT EXISTS public.support_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_code text UNIQUE DEFAULT ('MST-TKT-' || lpad(nextval('public.support_ticket_seq')::text, 6, '0')),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  subject text NOT NULL,
  category text NOT NULL DEFAULT 'general' CHECK (category IN ('general', 'billing', 'gateway', 'technical', 'qr_menu', 'account', 'compliance')),
  priority text NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'waiting_customer', 'resolved', 'closed')),
  description text,
  assigned_to uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  resolution_notes text,
  feedback_rating integer CHECK (feedback_rating IS NULL OR (feedback_rating >= 1 AND feedback_rating <= 5)),
  resolved_at timestamptz,
  closed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_support_tickets_rest
  ON public.support_tickets (restaurant_id, created_at DESC);

-- 7. AUTHORIZED DATA EXPORT JOBS & ACCESS LOGS
CREATE TABLE IF NOT EXISTS public.data_export_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  requested_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  requester_name text,
  requester_role text NOT NULL DEFAULT 'super_admin',
  report_type text NOT NULL,
  export_format text NOT NULL CHECK (export_format IN ('pdf', 'xlsx', 'csv', 'json')),
  export_reason text NOT NULL,
  filters jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'ready' CHECK (status IN ('queued', 'ready', 'expired', 'failed')),
  row_count integer NOT NULL DEFAULT 0,
  download_count integer NOT NULL DEFAULT 0,
  last_downloaded_at timestamptz,
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '24 hours'),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_export_jobs_rest
  ON public.data_export_jobs (restaurant_id, created_at DESC);

-- 8. ENABLE RLS ON NEW TABLES
ALTER TABLE public.menu_item_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.qr_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.refunds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.data_export_jobs ENABLE ROW LEVEL SECURITY;
