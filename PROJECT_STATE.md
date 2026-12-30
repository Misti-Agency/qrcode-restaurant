# Misti Orders — PROJECT_STATE.md

## Current Status
- Completed:
  - Phase 0–3: Foundation, 24-table RLS schema, Auth/Unique Usernames, Super Admin Oversight + Live Sales Charts, All-in-One English Owner Smart Menu Manager with Taste Tags, Unified Quantity/Pricing & Smart Excel Sync
  - Phase 4 + 4.5: Tables & Custom Branded QR Studio (4 templates, Center Cafe Name/Logo, fixed `Powered by Misti Agency` footer, PNG & A4 PDF sheets, instant QR revocation)
  - Phase 5: 52+ World Languages Customer QR Menu (`/r/[slug]/t/[token]`), DB-cached translation API, Taste/Dietary search, Dish customization modal & persistent GST cart
  - Phase 6 (Live Order Placement & Anti-Fake Security Engine): Migration `0010` (`table_sessions`, `orders` security/risk columns, `order_items` snapshots, `waiter_calls`, Realtime publication), strictly server-side price recalculation & stock check (`POST /api/public/orders`), 3 Anti-Fake Security Modes (`strict_otp` with 4-digit OTP & `POST /api/public/orders/verify-otp`, `smart_risk` with Haversine GPS radius + indoor drift buffer + WiFi IP match, `simple_manual`), `GET /api/public/orders/status` live tracker polling, `POST /api/public/waiter-call` with 60s anti-spam cooldown, and live OTP / Incoming Orders / Waiter Calls preview on `/cashier` & `/waiter`
- Next Up: Phase 7 (Real-Time Live Operations — Interactive Cashier Approve/Reject/Needs-Check Queue with Audio Alerts, Dark-Theme Kitchen Display Board with Preparing/Ready & Delay Timers, Interactive Waiter Ready-to-Serve & Call Resolve Board powered by Supabase Realtime)

## Key Architectural Decisions
- Prices, variants, and add-ons are ALWAYS recalculated strictly server-side from Supabase tables inside `POST /api/public/orders` — client-supplied prices are ignored.
- Mode 1 (`strict_otp`) generates cryptographically random 4-digit OTPs (`crypto.randomInt`) with 5-attempt lockout; verifying once unlocks the table session for follow-up orders.
- Mode 2 (`smart_risk`) never harshly rejects genuine indoor guests on GPS drift — uncertain scores (>35) route safely to `needs_check` for 1-tap staff verification.
- Delivery Preference: Direct terminal `cat << 'EOF' > ...` commands.
