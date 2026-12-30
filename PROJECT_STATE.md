# Misti Agency — Global SaaS Super Admin Control Center (PROJECT_STATE.md)

## Current Status
- Existing Restaurant SaaS (Phases 0–8.5): 100% Preserved & Operational.
- Enterprise Super Admin Control Center Rollout:
  - **PHASE 1 COMPLETED:** Enterprise MISTI AGENCY Sidebar Shell, Real-DB Global Dashboard (`/admin`) with 8 date filters & live health, Complete Restaurant Management (`MST-REST-000001`, Multi-Branch `MST-BR-000001`, Owner Details, Documents, Secure Password Setup Link), and 8-Step Add Restaurant Wizard with draft persistence + public self-registration API.
  - **PHASE 2 COMPLETED:**
    - Migration `0015`: Tamper-resistant append-only trigger on `audit_logs`, automatic `menu_item_versions` (price/availability/archive history), automatic `qr_history` (QR generation/rotation/activation), `order_status_history` trigger, `refunds`, `support_tickets` (`MST-TKT-000001`), and `data_export_jobs`.
    - **MISTI AGENCY — Restaurant Data Vault (`/admin/vault` + `GET /api/admin/vault/[id]`):** Complete searchable A–Z digital business history across Timeline + all 11 modules (Profile/Docs, Orders, Financials strictly separated from subscriptions, Menu/Price History, Branches, Tables & QR History, Staff, Customers, Subscriptions, Support, Tamper-Resistant Audit Logs).
    - **Authorized Export Center (`/admin/exports` + `/api/admin/exports` + `/api/admin/exports/[jobId]/download`):** Real server-generated **PDF, Excel (`.xlsx`), CSV, and JSON** exports across 14 report types with mandatory audit reason, 24-hour expiring download links, download counter, and export access logs.
    - **Tenant-Isolated Owner Self-Export (`/owner/exports` + `/api/owner/exports`):** Owners can export their own orders, sales, tax invoices, payments, menu, and staff records with strict restaurant isolation.
- **NEXT UP — PHASE 3:** Subscriptions & Plan Management (Free Trial, Monthly, Yearly, Custom Plans, Country Pricing, Coupons, Renewals, Failed Payments & Subscription Invoices), Dual Payment Gateways (Misti Agency Subscription Gateway vs Restaurant Customer Gateways: Stripe/Razorpay/PayPal/Adyen), and Full Global Country, ISO 4217 Currency & Exchange Rate Engine (3 separate currencies).
