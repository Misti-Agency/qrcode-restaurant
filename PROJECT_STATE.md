# Misti Orders — PROJECT_STATE.md

## Current Status
- Completed:
  - Phase 0: Next.js 16.5.3 (App Router, Turbopack), TypeScript, Tailwind CSS, Supabase clients, multilingual fonts, health check API
  - Phase 1: 24-table multi-tenant PostgreSQL schema, strict RLS policies, escalation guard fix, `menu-images` Storage bucket, Realtime publication, 9/9 PASS RLS isolation tests
  - Phase 2 (incl. 2.5 & 2.6): Auth & server-side role guards, globally unique permanently locked usernames (`reserved_usernames`), Owner staff CRUD, Horizontal Nav Header, Super Admin full cafe edit & A-to-Z oversight + CSV exports, live sales charts (Super Admin & Owner only), strict Today-Only Cash/UPI/Card view for Cashier
  - Phase 3 (incl. 3.5 UX Upgrade): Clean English Owner Menu Manager (`/owner/menu`) with single-box input (accepts EN/GU/HI) + server-side auto-translation (`src/lib/i18n/autoTranslate.ts`) into all 3 languages for QR customers, 1-tap `Single Price` / `Half & Full` / `Custom Sizes` pricing modes, reusable Add-ons, 1-tap Out-of-Stock toggle, and prominent dish photo upload (add now or anytime later via `Add Photo` / `Edit / Photo`)
- Next Up: Phase 4 (Tables + QR Codes: create/edit/disable tables, generate/revoke/regenerate secure QR tokens, individual QR download, and printable PDF sheet of all table QRs)

## Key Architectural Decisions
- Auto-translation (`src/lib/i18n/autoTranslate.ts`): Built-in instant portion dictionary (Half/Full/Small/Medium/Large) + optional `GOOGLE_TRANSLATE_API_KEY` for production + free MyMemory API fallback for MVP dev, with graceful fallback so menu saves never fail.
- Owner types only once in any language; Phase 5 customer QR menu will prompt language selection (English / Gujarati / Hindi) and switch the entire menu automatically.
- Delivery Preference: Direct terminal `cat << 'EOF' > ...` commands.
