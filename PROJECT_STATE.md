# Misti Orders — PROJECT_STATE.md

## Current Status
- Completed:
  - Phase 0–3: Foundation, 24-table RLS schema, Auth/Unique Usernames, Super Admin Oversight + Live Sales Charts, All-in-One English Owner Smart Menu Manager with Taste Tags, Unified Quantity/Pricing & Smart Excel Sync
  - Phase 4 + 4.5 (Custom QR Studio): Migration `0008` + `0009` (`qr_design`, `menu_translation_cache`), `/owner/tables` with 4 selectable QR Templates (`classic`, `dark_gold`, `minimal`, `warm_cafe`), QR Center Branding (Cafe Name badge OR Cafe Logo upload OR Plain QR), fixed non-removable `Powered by Misti Agency` footer on every table card / PNG / A4 PDF, automatic inheritance for all newly added tables, and real-time dynamic menu updates without ever reprinting QRs
  - Phase 5 (Customer Worldwide Multilingual QR Menu & Cart): Live `/r/[slug]/t/[token]` (`force-dynamic`), searchable 50+ Worldwide Languages picker (`src/lib/i18n/worldLanguages.ts`) backed by DB-cached on-demand translation API (`/api/public/translate-menu`), branded cafe welcome header, taste-tag & dietary search/filtering, dish customization modal (Half/Full/ml/g sizes, Zomato-style Extras, cooking notes), and persistent floating live cart with GST/Service Charge estimate
- Next Up: Phase 6 (Anti-Fake Order Security Modes — Mode 1 Staff OTP, Mode 2 Smart GPS + WiFi Risk Score, Mode 3 Simple Manual — plus live server-side Order Placement API & Table Session tracking)

## Key Architectural Decisions
- Every QR code embeds `errorCorrectionLevel: "H"` with center badge/logo strictly bounded to <= 22% area for reliable mobile scanning across Android & iOS cameras.
- `Powered by Misti Agency` is hardcoded in QR PNG, A4 PDF, and customer footer templates across all tenants.
- World language translations are cached in `menu_translation_cache` (SHA-256 hash + target_lang) so repeat scans load instantaneously.
- Delivery Preference: Direct terminal `cat << 'EOF' > ...` commands.
