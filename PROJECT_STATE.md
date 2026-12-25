# Misti Orders — PROJECT_STATE.md

## Current Status
- Completed:
  - Phase 0: Next.js 16.5.3 (App Router, Turbopack), TypeScript, Tailwind CSS, Supabase clients, multilingual fonts, health check API
  - Phase 1: 24-table multi-tenant PostgreSQL schema, strict RLS policies, escalation guard fix, `menu-images` Storage bucket, Realtime publication, 9/9 PASS RLS isolation tests
  - Phase 2 (incl. 2.5 & 2.6): Auth & server-side role guards, globally unique permanently locked usernames (`reserved_usernames`), Owner staff CRUD, Horizontal Nav Header, Super Admin full cafe edit & A-to-Z oversight + CSV exports, live sales charts (Super Admin & Owner only), strict Today-Only Cash/UPI/Card view for Cashier
  - Phase 3: Full Owner Menu Management (`/owner/menu`), CRUD APIs for Categories, Dishes (EN/GU/HI, Veg/Non-Veg/Egg), Variants/Sizes, Reusable Add-ons, 1-tap Out-of-Stock toggle, and server-side magic-byte validated image uploads to Supabase Storage (`<restaurant_id>/menu/<uuid>.<ext>`)
- Next Up: Phase 4 (Tables + QR Codes: create/edit/disable tables, generate/revoke/regenerate secure QR tokens, individual QR download, and printable PDF sheet of all table QRs)

## Key Architectural Decisions
- Shared Owner navigation defined in `src/lib/navigation/ownerNav.ts`.
- Image upload validates file size (<= 2 MB) AND actual JPEG/PNG/WebP magic bytes on the server before storing in `<restaurant_id>/menu/<uuid>.<ext>`.
- All menu writes run through `createServerSupabaseClient()` after `requireRestaurantRoleApi(["owner"])`, enforcing both server API auth AND PostgreSQL RLS tenant isolation.
- Delivery Preference: Direct terminal `cat << 'EOF' > ...` commands.
