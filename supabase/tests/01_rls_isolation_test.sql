-- ============================================================================
-- MISTI ORDERS — PHASE 1 AUTOMATED MULTI-TENANT RLS ISOLATION TEST SUITE
-- Run in Supabase SQL Editor AFTER running 0001 and 0002 migrations.
-- Automatically cleans up all test rows before finishing.
-- ============================================================================

CREATE TEMP TABLE IF NOT EXISTS rls_test_results (
  id serial PRIMARY KEY,
  test_name text NOT NULL,
  status text NOT NULL,
  detail text NOT NULL
);
TRUNCATE TABLE rls_test_results;

DO $$
DECLARE
  v_rest_a uuid := '11111111-1111-1111-1111-111111111111';
  v_rest_b uuid := '22222222-2222-2222-2222-222222222222';
  v_owner_a uuid := 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  v_owner_b uuid := 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
  v_kitchen_a uuid := 'cccccccc-cccc-cccc-cccc-cccccccccccc';
  v_cat_a uuid;
  v_cat_b uuid;
  v_table_a uuid;
  v_table_b uuid;
  v_sess_a uuid;
  v_sess_b uuid;
  v_count integer;
  v_blocked boolean;
  v_results jsonb := '[]'::jsonb;
BEGIN
  -- 0. Cleanup any previous interrupted test data
  DELETE FROM public.restaurants WHERE id IN (v_rest_a, v_rest_b);
  DELETE FROM auth.users WHERE id IN (v_owner_a, v_owner_b, v_kitchen_a);

  -- 1. Seed 2 restaurants
  INSERT INTO public.restaurants (id, name, slug) VALUES
    (v_rest_a, 'Test Spice Garden A', 'test-spice-a'),
    (v_rest_b, 'Test Royal Dhaba B', 'test-royal-b');

  -- 2. Seed 3 auth users (triggers automatically create profiles)
  INSERT INTO auth.users (
    id, instance_id, aud, role, email, encrypted_password,
    email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data
  ) VALUES
    (v_owner_a, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
     'owner_a@rls-test.local', crypt('TestPass123!', gen_salt('bf')),
     now(), now(), now(), '{"provider":"email"}'::jsonb, '{"full_name":"Owner A"}'::jsonb),
    (v_owner_b, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
     'owner_b@rls-test.local', crypt('TestPass123!', gen_salt('bf')),
     now(), now(), now(), '{"provider":"email"}'::jsonb, '{"full_name":"Owner B"}'::jsonb),
    (v_kitchen_a, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
     'kitchen_a@rls-test.local', crypt('TestPass123!', gen_salt('bf')),
     now(), now(), now(), '{"provider":"email"}'::jsonb, '{"full_name":"Chef A"}'::jsonb);

  -- 3. Assign roles
  INSERT INTO public.restaurant_members (restaurant_id, user_id, role_code) VALUES
    (v_rest_a, v_owner_a, 'owner'),
    (v_rest_b, v_owner_b, 'owner'),
    (v_rest_a, v_kitchen_a, 'kitchen');

  -- 4. Seed menu categories, tables, sessions, orders & bills for both restaurants
  INSERT INTO public.menu_categories (restaurant_id, name_en) VALUES (v_rest_a, 'Starters A') RETURNING id INTO v_cat_a;
  INSERT INTO public.menu_categories (restaurant_id, name_en) VALUES (v_rest_b, 'Starters B') RETURNING id INTO v_cat_b;

  INSERT INTO public.menu_items (restaurant_id, category_id, name_en, base_price) VALUES
    (v_rest_a, v_cat_a, 'Paneer Tikka A', 250.00),
    (v_rest_b, v_cat_b, 'Dal Makhani B', 220.00);

  INSERT INTO public.restaurant_tables (restaurant_id, table_number) VALUES (v_rest_a, 'T1') RETURNING id INTO v_table_a;
  INSERT INTO public.restaurant_tables (restaurant_id, table_number) VALUES (v_rest_b, 'T1') RETURNING id INTO v_table_b;

  INSERT INTO public.table_sessions (restaurant_id, table_id, status, expires_at)
    VALUES (v_rest_a, v_table_a, 'active', now() + interval '4 hours') RETURNING id INTO v_sess_a;
  INSERT INTO public.table_sessions (restaurant_id, table_id, status, expires_at)
    VALUES (v_rest_b, v_table_b, 'active', now() + interval '4 hours') RETURNING id INTO v_sess_b;

  -- Restaurant A gets 1 pending_approval order and 1 approved order; Restaurant B gets 1 approved order
  INSERT INTO public.orders (restaurant_id, table_session_id, table_id, order_number, status, idempotency_key, subtotal) VALUES
    (v_rest_a, v_sess_a, v_table_a, 1, 'pending_approval', 'test-key-a-1', 250.00),
    (v_rest_a, v_sess_a, v_table_a, 2, 'approved', 'test-key-a-2', 500.00),
    (v_rest_b, v_sess_b, v_table_b, 1, 'approved', 'test-key-b-1', 220.00);

  INSERT INTO public.bills (restaurant_id, table_session_id, bill_number, subtotal, grand_total) VALUES
    (v_rest_a, v_sess_a, 'BILL-A-1', 500.00, 525.00),
    (v_rest_b, v_sess_b, 'BILL-B-1', 220.00, 231.00);

  -- ==========================================================================
  -- SIMULATE OWNER A LOGIN
  -- ==========================================================================
  SET LOCAL ROLE authenticated;
  PERFORM set_config('request.jwt.claim.sub', v_owner_a::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner_a::text, 'role', 'authenticated')::text, true);

  -- Test 1: Owner A sees ONLY Restaurant A menu items
  SELECT count(*) INTO v_count FROM public.menu_items;
  v_results := v_results || jsonb_build_object(
    'test_name', '1. Owner A reads own menu only',
    'status', CASE WHEN v_count = 1 THEN 'PASS' ELSE 'FAIL' END,
    'detail', 'Expected 1 row, got ' || v_count
  );

  -- Test 2: Owner A sees ZERO Restaurant B bills
  SELECT count(*) INTO v_count FROM public.bills WHERE restaurant_id = v_rest_b;
  v_results := v_results || jsonb_build_object(
    'test_name', '2. Owner A cannot read Restaurant B bills',
    'status', CASE WHEN v_count = 0 THEN 'PASS' ELSE 'FAIL' END,
    'detail', 'Expected 0 rows, got ' || v_count
  );

  -- Test 3: Owner A cannot update Restaurant B menu items
  UPDATE public.menu_items SET base_price = 1.00 WHERE restaurant_id = v_rest_b;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  v_results := v_results || jsonb_build_object(
    'test_name', '3. Owner A cannot edit Restaurant B menu',
    'status', CASE WHEN v_count = 0 THEN 'PASS' ELSE 'FAIL' END,
    'detail', 'Expected 0 rows updated, got ' || v_count
  );

  -- Test 4: Owner A cannot insert a category into Restaurant B
  v_blocked := false;
  BEGIN
    INSERT INTO public.menu_categories (restaurant_id, name_en) VALUES (v_rest_b, 'Hacked Category');
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := true;
  END;
  v_results := v_results || jsonb_build_object(
    'test_name', '4. Owner A blocked from inserting into Restaurant B',
    'status', CASE WHEN v_blocked THEN 'PASS' ELSE 'FAIL' END,
    'detail', CASE WHEN v_blocked THEN 'RLS rejected cross-tenant INSERT' ELSE 'CRITICAL: INSERT succeeded!' END
  );

  -- Test 5: Owner A cannot escalate self to super_admin
  v_blocked := false;
  BEGIN
    UPDATE public.profiles SET is_super_admin = true WHERE id = v_owner_a;
  EXCEPTION WHEN others THEN
    v_blocked := true;
  END;
  v_results := v_results || jsonb_build_object(
    'test_name', '5. Owner A cannot self-escalate to super_admin',
    'status', CASE WHEN v_blocked THEN 'PASS' ELSE 'FAIL' END,
    'detail', CASE WHEN v_blocked THEN 'Trigger blocked privilege escalation' ELSE 'CRITICAL: Escalation succeeded!' END
  );

  -- ==========================================================================
  -- SIMULATE KITCHEN STAFF A LOGIN
  -- ==========================================================================
  PERFORM set_config('request.jwt.claim.sub', v_kitchen_a::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_kitchen_a::text, 'role', 'authenticated')::text, true);

  -- Test 6: Kitchen A sees ONLY approved order (not pending_approval, not Restaurant B)
  SELECT count(*) INTO v_count FROM public.orders;
  v_results := v_results || jsonb_build_object(
    'test_name', '6. Kitchen A sees ONLY approved own-restaurant orders',
    'status', CASE WHEN v_count = 1 THEN 'PASS' ELSE 'FAIL' END,
    'detail', 'Expected 1 approved order, got ' || v_count
  );

  -- Test 7: Kitchen A has ZERO access to bills (financial isolation)
  BEGIN
    SELECT count(*) INTO v_count FROM public.bills;
  EXCEPTION WHEN insufficient_privilege THEN
    v_count := 0;
  END;
  v_results := v_results || jsonb_build_object(
    'test_name', '7. Kitchen A blocked from reading financial bills',
    'status', CASE WHEN v_count = 0 THEN 'PASS' ELSE 'FAIL' END,
    'detail', 'Expected 0 bill rows, got ' || v_count
  );

  -- Test 8: Kitchen A cannot read OTP verifications
  BEGIN
    SELECT count(*) INTO v_count FROM public.otp_verifications;
  EXCEPTION WHEN insufficient_privilege THEN
    v_count := 0;
  END;
  v_results := v_results || jsonb_build_object(
    'test_name', '8. Kitchen A blocked from reading OTPs',
    'status', CASE WHEN v_count = 0 THEN 'PASS' ELSE 'FAIL' END,
    'detail', 'Expected 0 OTP rows, got ' || v_count
  );

  -- ==========================================================================
  -- SIMULATE ANONYMOUS VISITOR (`anon`)
  -- ==========================================================================
  SET LOCAL ROLE anon;
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claims', '{}', true);

  -- Test 9: Anonymous role sees ZERO restaurants/orders/bills directly
  BEGIN
    SELECT
      (SELECT count(*) FROM public.restaurants) +
      (SELECT count(*) FROM public.orders) +
      (SELECT count(*) FROM public.bills)
    INTO v_count;
  EXCEPTION WHEN insufficient_privilege THEN
    v_count := 0;
  END;
  v_results := v_results || jsonb_build_object(
    'test_name', '9. Anonymous browser blocked from raw DB tables',
    'status', CASE WHEN v_count = 0 THEN 'PASS' ELSE 'FAIL' END,
    'detail', 'Expected 0 total rows, got ' || v_count
  );

  -- Restore postgres role, write results, & cleanup all test rows cleanly
  RESET ROLE;

  INSERT INTO rls_test_results (test_name, status, detail)
  SELECT
    elem->>'test_name',
    elem->>'status',
    elem->>'detail'
  FROM jsonb_array_elements(v_results) AS elem;

  DELETE FROM public.restaurants WHERE id IN (v_rest_a, v_rest_b);
  DELETE FROM auth.users WHERE id IN (v_owner_a, v_owner_b, v_kitchen_a);
END;
$$;

SELECT id, test_name, status, detail FROM rls_test_results ORDER BY id;