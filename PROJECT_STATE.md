# Misti Orders — PROJECT_STATE.md

## Current Status
- Completed:
  - Phase 0: Next.js 16.5.3 (App Router, Turbopack), TypeScript, Tailwind CSS, Supabase clients, multilingual fonts, health check API
  - Phase 1: 24-table multi-tenant PostgreSQL schema, strict RLS policies, escalation guard fix, Storage bucket, Realtime publication, 9/9 PASS RLS isolation tests
  - Phase 2: Auth & server-side role guards, globally unique case-insensitive usernames (`0004_add_unique_username.sql`, `src/lib/auth/username.ts`), login via Username OR Email (`/login`), Super Admin onboarding (`/admin`), Owner profile/branding/security/GPS/GST settings & username-based staff management (`/owner`), role-protected `/cashier`, `/kitchen`, `/waiter` routes
- Next Up: Phase 3 (Owner Menu Management: categories, items, variants, add-ons, secure image uploads to Supabase Storage, veg/non-veg/egg tags, 1-tap out-of-stock toggle)

## Key Architectural Decisions
- Usernames are globally unique (case-insensitive DB index `idx_profiles_username_unique_lower`) and backed by synthetic auth emails (`<username>@users.mistiorders.local`) when no real email is supplied.
- `next.config.ts` preserves `@tailwindcss/turbopack` CSS rule and Supabase Storage `remotePatterns`, without `cacheComponents` prerender conflicts.