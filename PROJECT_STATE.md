# Misti Orders — PROJECT_STATE.md

## Current Status
- Completed:
  - Phase 0: Next.js 16.5.3 (App Router, Turbopack), TypeScript, Tailwind CSS, Supabase clients, multilingual fonts, health check API
  - Phase 1: 24-table multi-tenant PostgreSQL schema, strict RLS policies, escalation guard fix, Storage bucket, Realtime publication, 9/9 PASS RLS isolation tests
  - Phase 2 + 2.5: Server-side auth & role guards, globally unique & permanently locked usernames (`0004` + `0005` migrations, `reserved_usernames` table + DB trigger), Owner staff Create/Edit(Name, Role, Username, Password)/Disable/Soft-Delete, Misti Agency Super Admin full oversight console (`/admin` + `/admin/restaurants/[id]` with active/deleted staff, A-to-Z orders, bills/GST ledger, audit logs, and CSV exports)
- Next Up: Phase 3 (Owner Menu Management: categories, items, variants, add-ons, secure image uploads to Supabase Storage, veg/non-veg/egg tags, 1-tap out-of-stock toggle)

## Key Architectural Decisions
- Usernames are permanently reserved in `reserved_usernames` (even after edit or staff delete) so no username can ever be reused across any cafe.
- Staff deletion is a soft-delete (`restaurant_members.deleted_at`) + permanent Supabase Auth ban (`ban_duration: 876000h`), preserving complete historical order/bill/audit records for Super Admin & GST compliance.
- Delivery Preference: Provide direct terminal commands (`cat << 'EOF' > ...`) so files are written automatically in Codespaces.
