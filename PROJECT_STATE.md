# Misti Agency — Global SaaS Super Admin Control Center (PROJECT_STATE.md)

## Current Status
- Existing Restaurant SaaS (Phases 0–8.5): 100% Preserved & Operational.
- Enterprise Super Admin Control Center Rollout:
  - **PHASE 1 COMPLETED:** Enterprise MISTI AGENCY Sidebar Shell, Real-DB Global Dashboard (`/admin`), Complete Restaurant Management (`MST-REST-000001`, Multi-Branch `MST-BR-000001`, Owner Details, Documents, Secure One-Time Setup Link) & 8-Step Add Restaurant Wizard with Drafts + Public Self-Registration API.
  - **PHASE 2 COMPLETED:** Migration `0015` (Tamper-resistant `audit_logs`, `menu_item_versions`, `qr_history`, `order_status_history`, `refunds`, `support_tickets`, `data_export_jobs`), Restaurant Data Vault (`/admin/vault`), Authorized PDF/Excel/CSV/JSON Export Center (`/admin/exports`), and Tenant-Isolated Owner Self-Export (`/owner/exports`).
  - **PHASE 3 COMPLETED:**
    - Migration `0016`: `currencies` (14 ISO 4217 seeded), `countries` (15 international countries seeded), `exchange_rates` (auto sync + manual override history), `currency_change_history`, `system_settings` (Super Admin Reporting Currency), `subscription_plans` (Free Trial, Monthly, Yearly, Custom + Country Pricing), `coupons`, `subscription_history`, and `platform_payment_gateways` (Domain A: Stripe, Razorpay, PayPal, Adyen).
    - **Global Country, ISO 4217 Currency & Exchange Rates (`/admin/countries-currencies`):** 3 separate currency layers, live USD rate sync (`POST /api/admin/currencies/sync`), manual override, quick converter, and immutable restaurant currency change history.
    - **Subscriptions, Plans, Coupons & Misti Agency SaaS Invoices (`/admin/subscriptions`):** Plan builder, coupons, restaurant plan assignment/upgrade/downgrade/renewal/grace/cancellation with immutable `agreement_snapshot`, subscription payment status management, and downloadable **Misti Agency SaaS Invoice PDF**.
    - **Dual Payment Gateways (`/admin/gateways`):** Strict separation of Domain A (Misti Agency Subscription Gateways with AES-256 encrypted secrets & pending-credentials state) vs Domain B (Restaurant Direct-to-Bank Gateways monitor & online/refund reconciliation).
- **NEXT UP — PHASE 4:** Tax & Invoice Center, Multi-Language / RTL / DST Timezone Controls, Domains & White-Label Management (Subdomains, Custom Domains, DNS/SSL status), and Support & CRM Desk (Tickets, Priority, SLA, Internal Notes & Logged Read-Only Support Access).
