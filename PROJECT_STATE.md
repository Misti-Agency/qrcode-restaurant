# Misti Orders — PROJECT_STATE.md

## Current Status
- Completed:
  - Phase 0: Next.js 16.5.3 (App Router, Turbopack), TypeScript, Tailwind CSS, Supabase clients, multilingual fonts, health check API
  - Phase 1: 24-table multi-tenant PostgreSQL schema, strict RLS policies, escalation guard fix, `menu-images` Storage bucket, Realtime publication, 9/9 PASS RLS isolation tests
  - Phase 2 (incl. 2.5 & 2.6): Auth & server-side role guards, globally unique permanently locked usernames (`reserved_usernames`), Owner staff CRUD, Horizontal Nav Header, Super Admin full cafe edit & A-to-Z oversight + CSV exports, live sales charts (Super Admin & Owner only), strict Today-Only Cash/UPI/Card view for Cashier
  - Phase 3 (Complete + 3.8 Smart Excel Sync): Clean English-only Owner Smart Menu Manager (`/owner/menu`), Migrations `0006` + `0007`, Category-first Worldwide Catalog with typo-tolerant search, Dish Taste Tags (`Hot`, `Cold`, `Spicy`, `Sweet`, etc.), unified dynamic Quantity & Pricing (`Half`, `Full`, `ml`, `L`, `g`, `kg`, `pcs`, `Custom`), Zomato-style Extras with grams & auto-attach, Customer Cooking Note toggle, sliding Available/Out-of-Stock switch, AND Smart Excel Menu Sync (`Menu_Items` auto-populated with saved menu + 160+ `Worldwide_Dishes_Catalog` copy-paste sheet + `How_To_Fill` guide + No-Duplicate Upsert preview/sync preserving existing photos + Multi-Photo Auto-Match)
- Next Up: Phase 4 (Tables + QR Codes: create/edit/disable tables, generate/revoke/regenerate secure QR tokens, individual QR download, and printable PDF sheet of all table QRs)

## Key Architectural Decisions
- `GET /api/owner/menu/bulk-template` exports the restaurant's live saved menu in `Menu_Items` (or 4 samples when empty) alongside a 160+ `Worldwide_Dishes_Catalog` sheet with identical columns for 1-click copy-paste.
- `POST /api/owner/menu/bulk-import` performs smart diffing (`new` / `update` / `unchanged` / `error`) by `(Category, Dish Name)` so re-uploading a master Excel file with new rows appended at the bottom never creates duplicates and never overwrites previously uploaded dish photos.
- Delivery Preference: Direct terminal `cat << 'EOF' > ...` commands.
