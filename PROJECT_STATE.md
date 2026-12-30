# Misti Agency — Global SaaS Super Admin Control Center (PROJECT_STATE.md)

## Current Status
- Existing Restaurant SaaS (Phases 0–8.5): 100% Preserved & Operational.
- Enterprise Super Admin Control Center Rollout:
  - **PHASE 1 COMPLETED:** Enterprise Sidebar Shell, Global Dashboard (`/admin`), Restaurant Management (`MST-REST-000001`), Multi-Branch (`MST-BR-000001`), Documents, Secure One-Time Setup Link & 8-Step Wizard + Drafts.
  - **PHASE 2 COMPLETED:** Restaurant Data Vault (`/admin/vault`), Tamper-Resistant Audit Logs, History Triggers, Authorized PDF/Excel/CSV/JSON Export Center (`/admin/exports`) & Owner Self-Export (`/owner/exports`).
  - **PHASE 3 COMPLETED:** Global ISO 4217 Currencies & Exchange Rates (`/admin/countries-currencies`), Subscriptions/Plans/Coupons/SaaS PDF Invoices (`/admin/subscriptions`), and Dual Payment Gateways (`/admin/gateways`).
  - **PHASE 4 COMPLETED:**
    - Migration `0017`: Tax Inclusive/Exclusive & State Tax settings, `tax_records` (strictly separated into `restaurant_order_tax` vs `misti_subscription_tax`), `platform_languages` (12+ languages + Arabic RTL), `restaurant_domains` (Subdomains, Custom Domains, DNS TXT tokens, SSL status), `support_messages` (public vs internal notes), `support_access_logs` (logged read-only support access), and `notification_templates`.
    - **Tax & Invoice Center (`/admin/tax-invoices`):** Dual tax ledgers, per-restaurant tax rules & invoice prefix, and immutable tax filing history.
    - **Languages, Timezones & Global Branches (`/admin/languages-timezones`):** 12+ languages with live Arabic RTL preview, UTC/DST timezone clock, and cross-restaurant branch manager.
    - **Domains & White-Label (`/admin/domains`):** Live Node DNS TXT verification (`POST /api/admin/domains/verify-dns`), SSL status, and per-cafe white-label/theme controls.
    - **Support CRM & Controlled Read-Only Support Mode (`/admin/support`, `/admin/support/inspect/[id]`, Owner `/owner/support`):** SLA tracking, Escalation, Internal Notes hidden from owners, and audited read-only inspection (zero silent impersonation).
- **NEXT UP — PHASE 5:** 8-Role Admin RBAC & Granular Permissions, Security Center (2FA, Login/Device History, Suspicious Activity Alerts, Rate Limits), System Health & Developer Center (Webhooks, Error Logs, Maintenance Mode), Backup & Data Retention Center, and Growth CRM (Leads, Referrals, Announcements).
