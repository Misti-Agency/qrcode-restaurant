# Misti Orders — PROJECT_STATE.md

## Current Status
- Completed:
  - Phase 0: Next.js 16.5.3 (App Router, Turbopack), TypeScript, Tailwind CSS, Supabase clients, multilingual fonts, health check API
  - Phase 1: 24-table multi-tenant PostgreSQL schema, strict RLS policies, escalation guard fix, Storage bucket, Realtime publication, 9/9 PASS RLS isolation tests
  - Phase 2 + 2.5 + 2.6: Server-side auth & role guards, globally unique permanently locked usernames (`reserved_usernames` + trigger), Staff Create/Edit/Disable/Soft-Delete, Horizontal Navigation Header ("aadi header") for Super Admin & Owner (with Cashier/Kitchen/Waiter monitor links for Owner), Super Admin Full Cafe Edit Controls (`PATCH /api/admin/restaurants/[id]`), IST Live Sales Charts (Today, Yesterday, Monthly, 7-Day & 6-Month Bar Charts, Payment Split) restricted strictly to Super Admin & Owner, and Today-Only Cash/UPI/Card Counter view for Cashier
- Next Up: Phase 3 (Owner Menu Management: categories, items, variants, add-ons, secure image uploads to Supabase Storage, veg/non-veg/egg tags, 1-tap out-of-stock toggle)

## Key Architectural Decisions
- Financial privacy enforced server-side: Cashier ONLY receives today's Cash/UPI/Card counter totals (zero yesterday/monthly/chart data); Waiter & Kitchen receive zero financial data; Owner sees their own cafe's full live charts; Super Admin sees platform-wide and per-cafe charts + full edit control + CSV exports.
- Delivery Preference: Direct terminal `cat << 'EOF' > ...` commands for all file updates.
