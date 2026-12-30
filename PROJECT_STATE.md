# Misti Orders — PROJECT_STATE.md

## Current Status
- Completed:
  - Phase 0–3: Foundation, 24-table RLS schema, Auth/Unique Usernames, Super Admin Oversight + Live Sales Charts, All-in-One English Owner Smart Menu Manager with Taste Tags, Unified Quantity/Pricing & Smart Excel Sync
  - Phase 4 + 4.5: Tables & Custom Branded QR Studio (4 templates, Center Cafe Name/Logo, fixed `Powered by Misti Agency` footer, PNG & A4 PDF sheets, instant QR revocation)
  - Phase 5: 52+ World Languages Customer QR Menu (`/r/[slug]/t/[token]`), DB-cached translation API, Taste/Dietary search, Dish customization modal & persistent GST cart
  - Phase 6: Live server-side Order Placement (`POST /api/public/orders`) with idempotency guard, 3 Anti-Fake Security Modes (`strict_otp`, `smart_risk`, `simple_manual`), live order status polling, and Call Waiter integration
  - Phase 7 (Real-Time Live Operations): `GET /api/staff/live-feed`, `PATCH /api/staff/orders/status` (role-enforced lifecycle transitions + audit logging), `PATCH /api/staff/waiter-calls`, Web Audio chime synthesizer (`src/lib/audio/alertSound.ts`), Supabase Realtime + 5s safety sync hook (`useLiveOperations`), interactive Cashier Counter Queue (`/cashier`) with Accept/Verify/Reject & GPS distance/Google Maps Pin, Dark-Theme Kitchen Display System (`/kitchen`) with elapsed delay timers & Start Preparing / Mark Ready controls, and Waiter Floor Board (`/waiter`) with Ready-to-Serve, Resolve Waiter Calls, Active OTPs, and Needs-Check verification
- Next Up: Phase 8 (Table Billing, GST/Service Charge Invoice Generation, Cash/UPI/Card Counter Settlement, Thermal Receipt / Printable Bill & Table Session Reset)

## Key Architectural Decisions
- Web Audio API synthesizes role-distinct alert chimes client-side with zero external MP3 dependencies and a 1-tap Sound ON/OFF + Test Bell bar.
- Live operational boards combine Supabase Realtime `postgres_changes` subscriptions filtered by `restaurant_id` with a 5-second safety sync interval for rock-solid updates.
- Role-based transition guards strictly isolate actions: Cashier/Owner approve/reject, Kitchen/Owner prepare/ready, Waiter/Owner/Cashier serve & resolve calls.
- Delivery Preference: Direct terminal `cat << 'EOF' > ...` commands.
