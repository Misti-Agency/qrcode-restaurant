# Misti Orders — PROJECT_STATE.md

## Current Status
- Completed:
  - Phase 0: Next.js 16.5.3 (App Router, Turbopack), TypeScript, Tailwind CSS, Supabase clients, multilingual fonts, health check API
  - Phase 1: 24-table multi-tenant PostgreSQL schema, strict RLS policies, escalation guard fix, `menu-images` Storage bucket, Realtime publication, 9/9 PASS RLS isolation tests
  - Phase 2 (incl. 2.5 & 2.6): Auth & server-side role guards, globally unique permanently locked usernames (`reserved_usernames`), Owner staff CRUD, Horizontal Nav Header, Super Admin full cafe edit & A-to-Z oversight + CSV exports, live sales charts (Super Admin & Owner only), strict Today-Only Cash/UPI/Card view for Cashier
  - Phase 3 (incl. 3.6 Worldwide All-in-One Upgrade): Single-page step-by-step Smart Menu Builder (`/owner/menu`), Migration `0006` (`portion_label`, `auto_attach`, `allow_addons`, `allow_instructions`), built-in Worldwide Catalog (`src/lib/catalog/worldwideMenu.ts`) with phonetic fuzzy search (e.g., "nudools" -> "Noodles"), auto-create & auto-translate categories/dishes/extras into EN/GU/HI, 1-tap Single / Half & Full / Custom pricing, Zomato-style Extras master checkbox + optional grams + auto-attach to future dishes, Customer Cooking Note toggle, and secure photo upload
- Next Up: Phase 4 (Tables + QR Codes: create/edit/disable tables, generate/revoke/regenerate secure QR tokens, individual QR download, and printable PDF sheet of all table QRs)

## Key Architectural Decisions
- Single-page menu workflow: Owner never needs to switch tabs or pre-create categories; selecting/typing any worldwide or custom category auto-creates and auto-translates it server-side.
- Extras created once with optional weight/grams (e.g., Extra Onion 50g — ₹40) automatically attach to eligible dishes and pre-select for all future dishes unless the owner unchecks "Allow Extra Items" for a dish.
- Delivery Preference: Direct terminal `cat << 'EOF' > ...` commands.
