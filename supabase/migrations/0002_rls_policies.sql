-- ============================================================================
-- MISTI ORDERS — PHASE 1 MIGRATION 0002: ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================
-- Security Rules:
--   1. RLS enabled on 100% of public tables.
--   2. Anonymous users (`anon`) have ZERO direct table read/write access.
--      All customer QR flows run through validated Next.js Server API routes.
--   3. Staff users can ONLY access rows belonging to their own active restaurant.
--   4. Kitchen staff can ONLY read approved/preparing/ready orders (ZERO access to bills/settings/OTPs).
--   5. OTP table is strictly server-side (no direct client reads for restaurant staff).
--   6. Audit logs are immutable (no UPDATE/DELETE policies).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- SECURITY DEFINER HELPER FUNCTIONS (Prevents RLS infinite recursion)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND is_super_admin = true
  );
$$;

CREATE OR REPLACE FUNCTION public.is_restaurant_member(p_restaurant_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.restaurant_members rm
    WHERE rm.restaurant_id = p_restaurant_id
      AND rm.user_id = auth.uid()
      AND rm.is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION public.has_restaurant_role(p_restaurant_id uuid, p_roles text[])
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.restaurant_members rm
    WHERE rm.restaurant_id = p_restaurant_id
      AND rm.user_id = auth.uid()
      AND rm.is_active = true
      AND rm.role_code = ANY(p_roles)
  );
$$;

REVOKE ALL ON FUNCTION public.is_super_admin() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_restaurant_member(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.has_restaurant_role(uuid, text[]) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.is_super_admin() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_restaurant_member(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.has_restaurant_role(uuid, text[]) TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- ENABLE RLS ON ALL MVP TABLES
-- ----------------------------------------------------------------------------
ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.restaurants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.restaurant_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.restaurant_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.restaurant_tables ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.qr_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menu_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menu_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.item_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.add_ons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menu_item_add_ons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.device_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.table_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.session_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.otp_verifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bills ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bill_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.waiter_calls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.security_events ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- 1. ROLES (Read-only for logged-in staff)
-- ----------------------------------------------------------------------------
CREATE POLICY "roles_select_authenticated" ON public.roles
  FOR SELECT TO authenticated
  USING (true);

-- ----------------------------------------------------------------------------
-- 2. PROFILES
-- ----------------------------------------------------------------------------
CREATE POLICY "profiles_select_self_or_colleague_or_admin" ON public.profiles
  FOR SELECT TO authenticated
  USING (
    id = auth.uid()
    OR public.is_super_admin()
    OR EXISTS (
      SELECT 1
      FROM public.restaurant_members rm_me
      JOIN public.restaurant_members rm_other
        ON rm_me.restaurant_id = rm_other.restaurant_id
      WHERE rm_me.user_id = auth.uid()
        AND rm_me.is_active = true
        AND rm_me.role_code = 'owner'
        AND rm_other.user_id = profiles.id
    )
  );

CREATE POLICY "profiles_update_self" ON public.profiles
  FOR UPDATE TO authenticated
  USING (id = auth.uid() OR public.is_super_admin())
  WITH CHECK (id = auth.uid() OR public.is_super_admin());

-- ----------------------------------------------------------------------------
-- 3. RESTAURANTS
-- ----------------------------------------------------------------------------
CREATE POLICY "restaurants_select_member_or_admin" ON public.restaurants
  FOR SELECT TO authenticated
  USING (public.is_super_admin() OR public.is_restaurant_member(id));

CREATE POLICY "restaurants_insert_admin_only" ON public.restaurants
  FOR INSERT TO authenticated
  WITH CHECK (public.is_super_admin());

CREATE POLICY "restaurants_update_owner_or_admin" ON public.restaurants
  FOR UPDATE TO authenticated
  USING (public.is_super_admin() OR public.has_restaurant_role(id, ARRAY['owner']))
  WITH CHECK (public.is_super_admin() OR public.has_restaurant_role(id, ARRAY['owner']));

CREATE POLICY "restaurants_delete_admin_only" ON public.restaurants
  FOR DELETE TO authenticated
  USING (public.is_super_admin());

-- ----------------------------------------------------------------------------
-- 4. RESTAURANT_MEMBERS
-- ----------------------------------------------------------------------------
CREATE POLICY "members_select_own_restaurant_or_admin" ON public.restaurant_members
  FOR SELECT TO authenticated
  USING (
    public.is_super_admin()
    OR user_id = auth.uid()
    OR public.has_restaurant_role(restaurant_id, ARRAY['owner'])
  );

CREATE POLICY "members_manage_owner_or_admin" ON public.restaurant_members
  FOR ALL TO authenticated
  USING (public.is_super_admin() OR public.has_restaurant_role(restaurant_id, ARRAY['owner']))
  WITH CHECK (public.is_super_admin() OR public.has_restaurant_role(restaurant_id, ARRAY['owner']));

-- ----------------------------------------------------------------------------
-- 5. RESTAURANT_SETTINGS (Owner/Cashier read; Owner/Admin edit; Kitchen NO access)
-- ----------------------------------------------------------------------------
CREATE POLICY "settings_select_owner_cashier_waiter" ON public.restaurant_settings
  FOR SELECT TO authenticated
  USING (
    public.is_super_admin()
    OR public.has_restaurant_role(restaurant_id, ARRAY['owner', 'cashier', 'waiter'])
  );

CREATE POLICY "settings_update_owner_or_admin" ON public.restaurant_settings
  FOR UPDATE TO authenticated
  USING (public.is_super_admin() OR public.has_restaurant_role(restaurant_id, ARRAY['owner']))
  WITH CHECK (public.is_super_admin() OR public.has_restaurant_role(restaurant_id, ARRAY['owner']));

-- ----------------------------------------------------------------------------
-- 6. RESTAURANT_TABLES & QR_CODES
-- ----------------------------------------------------------------------------
CREATE POLICY "tables_select_members" ON public.restaurant_tables
  FOR SELECT TO authenticated
  USING (public.is_super_admin() OR public.is_restaurant_member(restaurant_id));

CREATE POLICY "tables_insert_delete_owner" ON public.restaurant_tables
  FOR INSERT TO authenticated
  WITH CHECK (public.is_super_admin() OR public.has_restaurant_role(restaurant_id, ARRAY['owner']));

CREATE POLICY "tables_delete_owner" ON public.restaurant_tables
  FOR DELETE TO authenticated
  USING (public.is_super_admin() OR public.has_restaurant_role(restaurant_id, ARRAY['owner']));

CREATE POLICY "tables_update_owner_cashier_waiter" ON public.restaurant_tables
  FOR UPDATE TO authenticated
  USING (
    public.is_super_admin()
    OR public.has_restaurant_role(restaurant_id, ARRAY['owner', 'cashier', 'waiter'])
  )
  WITH CHECK (
    public.is_super_admin()
    OR public.has_restaurant_role(restaurant_id, ARRAY['owner', 'cashier', 'waiter'])
  );

CREATE POLICY "qr_codes_select_owner_cashier_waiter" ON public.qr_codes
  FOR SELECT TO authenticated
  USING (
    public.is_super_admin()
    OR public.has_restaurant_role(restaurant_id, ARRAY['owner', 'cashier', 'waiter'])
  );

CREATE POLICY "qr_codes_manage_owner" ON public.qr_codes
  FOR ALL TO authenticated
  USING (public.is_super_admin() OR public.has_restaurant_role(restaurant_id, ARRAY['owner']))
  WITH CHECK (public.is_super_admin() OR public.has_restaurant_role(restaurant_id, ARRAY['owner']));

-- ----------------------------------------------------------------------------
-- 7. MENU TABLES (Categories, Items, Variants, Add-ons)
-- ----------------------------------------------------------------------------
CREATE POLICY "menu_categories_select_members" ON public.menu_categories
  FOR SELECT TO authenticated
  USING (public.is_super_admin() OR public.is_restaurant_member(restaurant_id));

CREATE POLICY "menu_categories_manage_owner" ON public.menu_categories
  FOR ALL TO authenticated
  USING (public.is_super_admin() OR public.has_restaurant_role(restaurant_id, ARRAY['owner']))
  WITH CHECK (public.is_super_admin() OR public.has_restaurant_role(restaurant_id, ARRAY['owner']));

CREATE POLICY "menu_items_select_members" ON public.menu_items
  FOR SELECT TO authenticated
  USING (public.is_super_admin() OR public.is_restaurant_member(restaurant_id));

CREATE POLICY "menu_items_manage_owner" ON public.menu_items
  FOR ALL TO authenticated
  USING (public.is_super_admin() OR public.has_restaurant_role(restaurant_id, ARRAY['owner']))
  WITH CHECK (public.is_super_admin() OR public.has_restaurant_role(restaurant_id, ARRAY['owner']));

CREATE POLICY "item_variants_select_members" ON public.item_variants
  FOR SELECT TO authenticated
  USING (public.is_super_admin() OR public.is_restaurant_member(restaurant_id));

CREATE POLICY "item_variants_manage_owner" ON public.item_variants
  FOR ALL TO authenticated
  USING (public.is_super_admin() OR public.has_restaurant_role(restaurant_id, ARRAY['owner']))
  WITH CHECK (public.is_super_admin() OR public.has_restaurant_role(restaurant_id, ARRAY['owner']));

CREATE POLICY "add_ons_select_members" ON public.add_ons
  FOR SELECT TO authenticated
  USING (public.is_super_admin() OR public.is_restaurant_member(restaurant_id));

CREATE POLICY "add_ons_manage_owner" ON public.add_ons
  FOR ALL TO authenticated
  USING (public.is_super_admin() OR public.has_restaurant_role(restaurant_id, ARRAY['owner']))
  WITH CHECK (public.is_super_admin() OR public.has_restaurant_role(restaurant_id, ARRAY['owner']));

CREATE POLICY "menu_item_add_ons_select_members" ON public.menu_item_add_ons
  FOR SELECT TO authenticated
  USING (public.is_super_admin() OR public.is_restaurant_member(restaurant_id));

CREATE POLICY "menu_item_add_ons_manage_owner" ON public.menu_item_add_ons
  FOR ALL TO authenticated
  USING (public.is_super_admin() OR public.has_restaurant_role(restaurant_id, ARRAY['owner']))
  WITH CHECK (public.is_super_admin() OR public.has_restaurant_role(restaurant_id, ARRAY['owner']));

-- ----------------------------------------------------------------------------
-- 8. SESSIONS, DEVICES & OTPs
-- ----------------------------------------------------------------------------
CREATE POLICY "device_sessions_select_owner_cashier" ON public.device_sessions
  FOR SELECT TO authenticated
  USING (
    public.is_super_admin()
    OR public.has_restaurant_role(restaurant_id, ARRAY['owner', 'cashier'])
  );

CREATE POLICY "device_sessions_update_owner_cashier" ON public.device_sessions
  FOR UPDATE TO authenticated
  USING (
    public.is_super_admin()
    OR public.has_restaurant_role(restaurant_id, ARRAY['owner', 'cashier'])
  )
  WITH CHECK (
    public.is_super_admin()
    OR public.has_restaurant_role(restaurant_id, ARRAY['owner', 'cashier'])
  );

CREATE POLICY "table_sessions_select_members" ON public.table_sessions
  FOR SELECT TO authenticated
  USING (public.is_super_admin() OR public.is_restaurant_member(restaurant_id));

CREATE POLICY "table_sessions_update_owner_cashier_waiter" ON public.table_sessions
  FOR UPDATE TO authenticated
  USING (
    public.is_super_admin()
    OR public.has_restaurant_role(restaurant_id, ARRAY['owner', 'cashier', 'waiter'])
  )
  WITH CHECK (
    public.is_super_admin()
    OR public.has_restaurant_role(restaurant_id, ARRAY['owner', 'cashier', 'waiter'])
  );

CREATE POLICY "session_members_select_owner_cashier_waiter" ON public.session_members
  FOR SELECT TO authenticated
  USING (
    public.is_super_admin()
    OR public.has_restaurant_role(restaurant_id, ARRAY['owner', 'cashier', 'waiter'])
  );

-- OTP table: strictly server-managed via service_role (no direct staff/client reads)
CREATE POLICY "otp_select_super_admin_only" ON public.otp_verifications
  FOR SELECT TO authenticated
  USING (public.is_super_admin());

-- ----------------------------------------------------------------------------
-- 9. ORDERS, ORDER_ITEMS & STATUS HISTORY
-- ----------------------------------------------------------------------------
-- Owner, Cashier, Waiter see all orders in their restaurant;
-- Kitchen ONLY sees approved, preparing, ready orders!
CREATE POLICY "orders_select_by_role" ON public.orders
  FOR SELECT TO authenticated
  USING (
    public.is_super_admin()
    OR public.has_restaurant_role(restaurant_id, ARRAY['owner', 'cashier', 'waiter'])
    OR (
      public.has_restaurant_role(restaurant_id, ARRAY['kitchen'])
      AND status IN ('approved', 'preparing', 'ready')
    )
  );

CREATE POLICY "orders_update_owner_cashier" ON public.orders
  FOR UPDATE TO authenticated
  USING (
    public.is_super_admin()
    OR public.has_restaurant_role(restaurant_id, ARRAY['owner', 'cashier'])
  )
  WITH CHECK (
    public.is_super_admin()
    OR public.has_restaurant_role(restaurant_id, ARRAY['owner', 'cashier'])
  );

CREATE POLICY "orders_update_kitchen" ON public.orders
  FOR UPDATE TO authenticated
  USING (
    public.has_restaurant_role(restaurant_id, ARRAY['kitchen'])
    AND status IN ('approved', 'preparing')
  )
  WITH CHECK (
    public.has_restaurant_role(restaurant_id, ARRAY['kitchen'])
    AND status IN ('preparing', 'ready')
  );

CREATE POLICY "orders_update_waiter" ON public.orders
  FOR UPDATE TO authenticated
  USING (
    public.has_restaurant_role(restaurant_id, ARRAY['waiter'])
    AND status = 'ready'
  )
  WITH CHECK (
    public.has_restaurant_role(restaurant_id, ARRAY['waiter'])
    AND status = 'served'
  );

CREATE POLICY "order_items_select_by_role" ON public.order_items
  FOR SELECT TO authenticated
  USING (
    public.is_super_admin()
    OR public.has_restaurant_role(restaurant_id, ARRAY['owner', 'cashier', 'waiter'])
    OR (
      public.has_restaurant_role(restaurant_id, ARRAY['kitchen'])
      AND EXISTS (
        SELECT 1 FROM public.orders o
        WHERE o.id = order_items.order_id
          AND o.status IN ('approved', 'preparing', 'ready')
      )
    )
  );

CREATE POLICY "order_items_update_owner_cashier" ON public.order_items
  FOR UPDATE TO authenticated
  USING (
    public.is_super_admin()
    OR public.has_restaurant_role(restaurant_id, ARRAY['owner', 'cashier'])
  )
  WITH CHECK (
    public.is_super_admin()
    OR public.has_restaurant_role(restaurant_id, ARRAY['owner', 'cashier'])
  );

CREATE POLICY "order_status_history_select_members" ON public.order_status_history
  FOR SELECT TO authenticated
  USING (public.is_super_admin() OR public.is_restaurant_member(restaurant_id));

CREATE POLICY "order_status_history_insert_members" ON public.order_status_history
  FOR INSERT TO authenticated
  WITH CHECK (public.is_super_admin() OR public.is_restaurant_member(restaurant_id));

-- ----------------------------------------------------------------------------
-- 10. BILLS & BILL_ITEMS (Owner & Cashier ONLY — ZERO Kitchen/Waiter financial access)
-- ----------------------------------------------------------------------------
CREATE POLICY "bills_select_owner_cashier" ON public.bills
  FOR SELECT TO authenticated
  USING (
    public.is_super_admin()
    OR public.has_restaurant_role(restaurant_id, ARRAY['owner', 'cashier'])
  );

CREATE POLICY "bills_manage_owner_cashier" ON public.bills
  FOR ALL TO authenticated
  USING (
    public.is_super_admin()
    OR public.has_restaurant_role(restaurant_id, ARRAY['owner', 'cashier'])
  )
  WITH CHECK (
    public.is_super_admin()
    OR public.has_restaurant_role(restaurant_id, ARRAY['owner', 'cashier'])
  );

CREATE POLICY "bill_items_select_owner_cashier" ON public.bill_items
  FOR SELECT TO authenticated
  USING (
    public.is_super_admin()
    OR public.has_restaurant_role(restaurant_id, ARRAY['owner', 'cashier'])
  );

CREATE POLICY "bill_items_insert_owner_cashier" ON public.bill_items
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_super_admin()
    OR public.has_restaurant_role(restaurant_id, ARRAY['owner', 'cashier'])
  );

-- ----------------------------------------------------------------------------
-- 11. WAITER CALLS & NOTIFICATIONS
-- ----------------------------------------------------------------------------
CREATE POLICY "waiter_calls_select_owner_cashier_waiter" ON public.waiter_calls
  FOR SELECT TO authenticated
  USING (
    public.is_super_admin()
    OR public.has_restaurant_role(restaurant_id, ARRAY['owner', 'cashier', 'waiter'])
  );

CREATE POLICY "waiter_calls_update_owner_cashier_waiter" ON public.waiter_calls
  FOR UPDATE TO authenticated
  USING (
    public.is_super_admin()
    OR public.has_restaurant_role(restaurant_id, ARRAY['owner', 'cashier', 'waiter'])
  )
  WITH CHECK (
    public.is_super_admin()
    OR public.has_restaurant_role(restaurant_id, ARRAY['owner', 'cashier', 'waiter'])
  );

CREATE POLICY "notifications_select_members" ON public.notifications
  FOR SELECT TO authenticated
  USING (public.is_super_admin() OR public.is_restaurant_member(restaurant_id));

CREATE POLICY "notifications_update_members" ON public.notifications
  FOR UPDATE TO authenticated
  USING (public.is_super_admin() OR public.is_restaurant_member(restaurant_id))
  WITH CHECK (public.is_super_admin() OR public.is_restaurant_member(restaurant_id));

-- ----------------------------------------------------------------------------
-- 12. AUDIT_LOGS (Immutable: SELECT only for Owner/Admin; no UPDATE/DELETE)
-- ----------------------------------------------------------------------------
CREATE POLICY "audit_logs_select_owner_or_admin" ON public.audit_logs
  FOR SELECT TO authenticated
  USING (
    public.is_super_admin()
    OR (restaurant_id IS NOT NULL AND public.has_restaurant_role(restaurant_id, ARRAY['owner']))
  );

CREATE POLICY "audit_logs_insert_authenticated" ON public.audit_logs
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_super_admin()
    OR (restaurant_id IS NOT NULL AND public.is_restaurant_member(restaurant_id))
  );

-- ----------------------------------------------------------------------------
-- 13. SECURITY_EVENTS
-- ----------------------------------------------------------------------------
CREATE POLICY "security_events_select_owner_cashier" ON public.security_events
  FOR SELECT TO authenticated
  USING (
    public.is_super_admin()
    OR public.has_restaurant_role(restaurant_id, ARRAY['owner', 'cashier'])
  );

CREATE POLICY "security_events_insert_owner_cashier_waiter" ON public.security_events
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_super_admin()
    OR public.has_restaurant_role(restaurant_id, ARRAY['owner', 'cashier', 'waiter'])
  );

-- ----------------------------------------------------------------------------
-- 14. STORAGE POLICIES FOR `menu-images` BUCKET
-- Folder convention: <restaurant_id>/<filename>
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "menu_images_public_read" ON storage.objects;
CREATE POLICY "menu_images_public_read" ON storage.objects
  FOR SELECT TO public
  USING (bucket_id = 'menu-images');

DROP POLICY IF EXISTS "menu_images_owner_upload" ON storage.objects;
CREATE POLICY "menu_images_owner_upload" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'menu-images'
    AND (
      public.is_super_admin()
      OR EXISTS (
        SELECT 1
        FROM public.restaurant_members rm
        WHERE rm.user_id = auth.uid()
          AND rm.is_active = true
          AND rm.role_code = 'owner'
          AND rm.restaurant_id::text = (storage.foldername(name))[1]
      )
    )
  );

DROP POLICY IF EXISTS "menu_images_owner_delete" ON storage.objects;
CREATE POLICY "menu_images_owner_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'menu-images'
    AND (
      public.is_super_admin()
      OR EXISTS (
        SELECT 1
        FROM public.restaurant_members rm
        WHERE rm.user_id = auth.uid()
          AND rm.is_active = true
          AND rm.role_code = 'owner'
          AND rm.restaurant_id::text = (storage.foldername(name))[1]
      )
    )
  );