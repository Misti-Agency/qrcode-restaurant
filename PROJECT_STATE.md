# Misti Orders — PROJECT_STATE.md

## Current Status
- Completed:
  - Phase 0: Next.js 16.5.3 (App Router, Turbopack), TypeScript, Tailwind CSS, Supabase clients, multilingual fonts, health check API
  - Phase 1: 24-table multi-tenant PostgreSQL schema, strict RLS policies, escalation guard fix, `menu-images` Storage bucket, Realtime publication, 9/9 PASS RLS isolation tests
  - Phase 2 (incl. 2.5 & 2.6): Auth & server-side role guards, globally unique permanently locked usernames (`reserved_usernames`), Owner staff CRUD, Horizontal Nav Header, Super Admin full cafe edit & A-to-Z oversight + CSV exports, live sales charts (Super Admin & Owner only), strict Today-Only Cash/UPI/Card view for Cashier
  - Phase 3 (Complete): Clean English-only Owner Smart Menu Manager (`/owner/menu`), Migrations `0006` + `0007`, Category-first Worldwide Catalog with accurate typo-tolerant search, Dish Taste & Serving Style Tags (`Hot`, `Cold`, `Spicy`, `Sweet`, `Mild`, `Tangy`, `Crispy`, `Cheesy`, `Creamy`, `Healthy`, `Jain`, `Bestseller`) with GIN index for fast customer search, 1-tap Single / Half & Full / Custom pricing, Zomato-style Extras with optional grams & auto-attach, Customer Cooking Note toggle, sliding Available / Out-of-Stock ON-OFF switch on every dish card, and silent background auto-translation for QR customers
- Next Up: Phase 4 (Tables + QR Codes: create/edit/disable tables, generate/revoke/regenerate secure QR tokens, individual QR download, and printable PDF sheet of all table QRs)

## Key Architectural Decisions
- Owner Dashboard stays strictly clean worldwide English (no cluttered multi-script text on owner cards), while EN/GU/HI translations are stored silently in DB for customer QR language switching.
- Every dish supports multi-select `taste_tags` (`hot`, `cold`, `spicy`, `sweet`, etc.) indexed in PostgreSQL so Phase 5 QR customers can search/filter by taste or temperature instantly.
- Delivery Preference: Direct terminal `cat << 'EOF' > ...` commands.
