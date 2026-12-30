# Misti Orders — PROJECT_STATE.md

## Current Status
- Completed:
  - Phase 0: Next.js 16.5.3 (App Router, Turbopack), TypeScript, Tailwind CSS, Supabase clients, multilingual fonts, health check API
  - Phase 1: 24-table multi-tenant PostgreSQL schema, strict RLS policies, escalation guard fix, `menu-images` Storage bucket, Realtime publication, 9/9 PASS RLS isolation tests
  - Phase 2 (incl. 2.5 & 2.6): Auth & server-side role guards, globally unique permanently locked usernames (`reserved_usernames`), Owner staff CRUD, Horizontal Nav Header, Super Admin full cafe edit & A-to-Z oversight + CSV exports, live sales charts (Super Admin & Owner only), strict Today-Only Cash/UPI/Card view for Cashier
  - Phase 3 (Complete + 3.7 Bulk Excel): Clean English-only Owner Smart Menu Manager (`/owner/menu`), Migrations `0006` + `0007`, Category-first Worldwide Catalog with accurate typo-tolerant search, Dish Taste Tags (`Hot`, `Cold`, `Spicy`, `Sweet`, etc.), unified dynamic Quantity & Pricing (`Half`, `Full`, `ml`, `L`, `g`, `kg`, `pcs`, `Custom`), Zomato-style Extras with grams & auto-attach, Customer Cooking Note toggle, sliding Available/Out-of-Stock switch, AND Bulk Excel Menu Importer (`GET /api/owner/menu/bulk-template`, `POST /api/owner/menu/bulk-import` with preview & validation, `POST /api/owner/menu/bulk-photos` with multi-photo auto-match by filename or dish name)
- Next Up: Phase 4 (Tables + QR Codes: create/edit/disable tables, generate/revoke/regenerate secure QR tokens, individual QR download, and printable PDF sheet of all table QRs)

## Key Architectural Decisions
- Bulk menu import uses SheetJS (`xlsx`) server-side with a custom 2-sheet template (`Menu_Items` with 4 pre-filled sample dishes + `How_To_Fill` guide), live preview & row validation before commit, automatic category creation, auto-attach restaurant extras, silent EN/GU/HI auto-translation, and bulk multi-photo auto-matching.
- Delivery Preference: Direct terminal `cat << 'EOF' > ...` commands.
