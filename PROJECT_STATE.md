# Misti Orders — PROJECT_STATE.md

## Current Status
- Completed:
  - Phase 0: Next.js 16.5.3 (App Router, Turbopack, Cache Components), TypeScript, Tailwind CSS, Supabase clients, multilingual fonts, health check API, GitHub repo setup
  - Phase 1: Multi-tenant PostgreSQL schema (`0001_initial_schema.sql`), strict role & tenant RLS policies (`0002_rls_policies.sql`), super_admin escalation guard fix (`0003_fix_escalation_trigger.sql`), `menu-images` Storage bucket, Supabase Realtime publication, and 9/9 PASS automated RLS isolation tests (`01_rls_isolation_test.sql`)
- Next Up: Phase 2 (Authentication, Role-Based Middleware, Minimal Super Admin Panel to create/suspend/restore restaurants, and Owner Restaurant Settings)

## Key Architectural Decisions
- `anon` role has ZERO direct DB table access; all customer QR reads/writes go through validated Next.js Server API routes.
- OTPs and table join codes are NEVER stored in plain text (`otp_hash` for verification + `otp_encrypted` decrypted server-side only for Cashier/Waiter).
- Kitchen role is restricted at the database RLS level to see ONLY `approved`/`preparing`/`ready` orders and ZERO financial bills/OTPs.
- `prevent_super_admin_escalation()` uses `SECURITY INVOKER` + `public.is_super_admin()` so authenticated users cannot self-escalate.

## Folder Structure (Key Additions in Phase 1)
- `supabase/migrations/0001_initial_schema.sql`
- `supabase/migrations/0002_rls_policies.sql`
- `supabase/migrations/0003_fix_escalation_trigger.sql`
- `supabase/tests/01_rls_isolation_test.sql`