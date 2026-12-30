# Misti Orders — PROJECT_STATE.md

## Current Status
- Completed:
  - Phase 0: Next.js 16.5.3 (App Router, Turbopack), TypeScript, Tailwind CSS, Supabase clients, multilingual fonts, health check API
  - Phase 1: 24-table multi-tenant PostgreSQL schema, strict RLS policies, escalation guard fix, `menu-images` Storage bucket, Realtime publication, 9/9 PASS RLS isolation tests
  - Phase 2 (incl. 2.5 & 2.6): Auth & server-side role guards, globally unique permanently locked usernames (`reserved_usernames`), Owner staff CRUD, Horizontal Nav Header, Super Admin full cafe edit & A-to-Z oversight + CSV exports, live sales charts (Super Admin & Owner only), strict Today-Only Cash/UPI/Card view for Cashier
  - Phase 3 (incl. 3.5–3.8): Clean English-only Owner Smart Menu Manager (`/owner/menu`), Migrations `0006` + `0007`, Worldwide Catalog, Taste Tags (`Hot`, `Cold`, `Spicy`, `Sweet`, etc.), unified dynamic Quantity & Pricing (`Half`, `Full`, `ml`, `L`, `g`, `kg`, `pcs`, `Custom`), Zomato-style Extras with grams & auto-attach, Customer Cooking Note toggle, sliding Available/Out-of-Stock switch, Smart Excel Menu Sync (live menu export + 160+ Worldwide Dishes copy-paste sheet + no-duplicate upsert + bulk multi-photo auto-match)
  - Phase 4 (Tables & QR Codes): Migration `0008` (`qr_token`, `qr_version`, `qr_rotated_at`, `zone`, `capacity`, `display_name`, `is_active`), `/owner/tables` manager in Owner Horizontal Header (`OWNER_NAV_ITEMS`), 1-click Bulk Table Creation (1 to N) & Single Custom Table Creation, cryptographically secure QR token generation & instant revocation (`regenerate_qr`), sliding Active/OFF table switch, branded single-table PNG download, printable A4 multi-table PDF sheet (4 standees/page or 6 stickers/page with dashed cut guides), and live QR verification route `/r/[slug]/t/[token]`
- Next Up: Phase 5 (Customer Multilingual QR Menu, Taste/Category Search, Cart, Variants, Extras, Cooking Notes & Table Session Launch)

## Key Architectural Decisions
- QR URLs follow `/r/<restaurant_slug>/t/<qr_token>` using 144-bit `crypto.randomBytes(18).toString("base64url")` tokens stored uniquely on `restaurant_tables.qr_token`.
- Regenerating a table QR atomically replaces `qr_token` and increments `qr_version`, immediately revoking the old printed sticker.
- Branded single-table PNGs (Canvas) and A4 multi-table PDF sheets (`jspdf` + `qrcode`) generate cleanly client-side with zero server timeout and auto-detected live domain URL.
- Delivery Preference: Direct terminal `cat << 'EOF' > ...` commands.
