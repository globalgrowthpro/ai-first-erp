# Security Audit Report — AI-First ERP

**Audit Date:** 2026-12-05  
**Scope:** Web ERP (`src/`), Offline POS (`pos-offline/`), Supabase Migrations (`supabase/migrations/`), Deployment Configuration (`app.js`, `.htaccess`, `.env`)

---

## Executive Summary

| Severity | Count | Key Areas |
| :--- | :---: | :--- |
| **Critical** | 3 | Hardcoded passwords in client bundles, `.env` tracked in Git, unrestricted `anon` / `USING (true)` RLS policies |
| **High** | 3 | Client-side `VITE_GEMINI_API_KEY` exposure, DOM XSS via `innerHTML` in Offline POS, client-side-only shift approval & lock enforcement |
| **Medium** | 3 | Audit log spoofing & broad read access, missing CSP & Node server security headers, auth tokens in `localStorage` |

---

## Critical Findings

### 1. Hardcoded Production Admin & Branch Passwords in Client-Side Bundles
- **Locations:**
  - `src/lib/auth-store.ts` (lines 69–224)
  - `pos-offline/index.html` (lines 4986–5137)
- **Details:** Live administrator credentials (`wazeerAdmin@erp.org`) and 15+ branch/cashier passwords are stored in plaintext inside client-side JS/HTML shipped to every browser.
- **Impact:** Any user or visitor inspecting DevTools or page source can extract full system administrator and branch credentials.
- **Remediation:**
  1. Remove all hardcoded passwords from `src/lib/auth-store.ts` and `pos-offline/index.html`.
  2. Immediately rotate the administrator password and all branch/cashier passwords in Supabase Auth.
  3. Authenticate exclusively via Supabase Auth (and use per-device salted/hashed verifiers for offline POS PIN/login).

---

### 2. `.env` File Tracked in Git Repository
- **Location:** `.env` (confirmed tracked via `git ls-files .env`)
- **Details:** Environment configuration containing live keys (`SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, etc.) is tracked in Git.
- **Impact:** Any secret ever committed remains in Git history even after subsequent edits, enabling full database RLS bypass or API quota abuse if the repository is shared or leaked.
- **Remediation:**
  1. Add `.env` and `.env.*` (except `.env.example`) to `.gitignore`.
  2. Untrack `.env` with `git rm --cached .env`.
  3. Commit a `.env.example` containing placeholder keys only.
  4. Rotate any keys that were previously committed to Git history.

---

### 3. Unrestricted `anon` & `USING (true)` Row-Level Security (RLS) Policies
- **Locations:**
  - `treasury_safes`, `treasury_transactions`: `supabase/migrations/20261125000001_create_treasury_safes.sql` (lines 53–58)
  - `boms`, `bom_lines`: `supabase/migrations/20261121000001_seed_wazeer_2026_boms.sql` (lines 382–395)
  - `assets`, `asset_assignments`, `asset_maintenance`, `asset_history`: `supabase/migrations/20261123000001_create_assets_management.sql` (lines 103–117)
  - `todo_commitments`: `supabase/migrations/20261107000001_create_todo_commitments.sql` (lines 27–28)
  - `profiles`, `company_settings`, `departments`, `positions`: `supabase/migrations/20260928000007_profiles_rls_full_read.sql` (lines 15–23), `supabase/migrations/20260928000003_company_settings_branding.sql` (line 5)
- **Details:** Multiple migrations grant `FOR ALL USING (true) WITH CHECK (true)` and/or `GRANT ALL ... TO anon, authenticated`.
- **Impact:** Unauthenticated (`anon`) callers or low-privilege cashiers can read, alter, or delete financial treasury records, BOMs, company assets, company settings, or other users' profiles directly via the Supabase REST API.
- **Remediation:**
  1. `REVOKE ALL` from `anon` on all ERP operational and financial tables.
  2. Replace `USING (true)` / `WITH CHECK (true)` write policies with role-checked policies (`public.is_admin()`, `public.has_role(...)`, and branch-scoped rules).

---

## High Findings

### 4. Client-Side Exposure of `VITE_GEMINI_API_KEY`
- **Location:** `src/lib/ai-modules-store.ts` (line 19)
- **Details:** Vite inlines all `VITE_*` environment variables directly into the public client JavaScript bundle.
- **Impact:** Any browser user can extract the Gemini API key and incur unauthorized charges against the project's billing quota.
- **Remediation:** Move all Gemini API calls into a server-side endpoint / TanStack Start `createServerFn` reading a server-only `GEMINI_API_KEY`, protected by session authentication and rate limiting.

---

### 5. DOM XSS Risks via Unescaped `innerHTML` in Offline POS
- **Locations:**
  - `pos-offline/index.html` (lines 7890–7910 — `#my-orders-table-body`)
  - `pos-offline/index.html` (lines 8595–8645 — `#shift-modal`)
- **Details:** Dynamic fields (`itemsSummary`, `notes`, `cashierName`, `customerName`) are interpolated directly into `innerHTML` template strings without escaping.
- **Impact:** Malicious or malformed HTML/script characters in product names, customer names, or shift notes can execute arbitrary JavaScript in the POS origin and exfiltrate cached session tokens from `localStorage`.
- **Remediation:** Introduce an `escapeHtml()` utility for all dynamic values inserted via `innerHTML`, or construct DOM nodes with `textContent`.

---

### 6. Client-Side-Only Enforcement of Shift Locks & Opening Cash Approval
- **Locations:**
  - `src/routes/pos.tsx` (lines 1284–1375)
  - `src/routes/branch-manager.tsx` (lines 807–855)
  - `src/components/pos/BusinessDayPanel.tsx` (lines 480–560)
- **Details:** Opening-cash approval markers (`[OPENING_APPROVED ...]`) and financial lock guards are written from the browser into `pos_shifts.notes` and enforced in UI code.
- **Impact:** A cashier with a valid JWT could send direct REST `PATCH` requests to `pos_shifts` to self-approve opening cash or modify closed/approved shift records.
- **Remediation:** Store opening approval in dedicated columns (`opening_approved_by`, `opening_approved_at`) and enforce role checks and post-approval immutability via Postgres `BEFORE UPDATE` triggers and RLS policies limited to `branch_manager` and `admin`.

---

## Medium Findings

### 7. Audit Log Spoofing & Broad Read Access
- **Location:** `supabase/migrations/20260927190212_55bd8e8d-b42c-4c43-9ce3-6642fc0f9cc0.sql` (lines 627–628)
- **Details:** Any `authenticated` user can read all `audit_log` entries and insert arbitrary rows with any client-supplied `actor_name`.
- **Remediation:** Auto-populate `actor_id = auth.uid()` in a Postgres `BEFORE INSERT` trigger, deny `UPDATE`/`DELETE`, and restrict `SELECT` to `admin` / `auditor` roles.

---

### 8. Missing Content-Security-Policy (CSP) & Node Server Security Headers
- **Locations:** `.htaccess` (lines 28–45), `app.js`
- **Details:** `.htaccess` sets baseline headers (`X-Frame-Options`, `X-Content-Type-Options`, `HSTS`) but lacks a `Content-Security-Policy` header. `app.js` does not apply these security headers when serving via Node.js/Passenger.
- **Remediation:** Add a strict `Content-Security-Policy` header and apply the full security header set in both `app.js` and `.htaccess`.

---

### 9. Session Tokens & Operational Data in `localStorage` (`pos-offline`)
- **Location:** `pos-offline/index.html` (line 5160)
- **Details:** Cached Supabase JWTs and shift/order records in `localStorage` are accessible to any script running on the origin (amplified by Finding #5).
- **Remediation:** Eliminate all `innerHTML` XSS vectors, enforce short JWT lifetimes, and run POS terminals on locked-down OS accounts without untrusted browser extensions.

---

## Prioritized Remediation Checklist

- [x] **P0 (Immediate — Online):** Removed all hardcoded passwords from `src/lib/auth-store.ts`. *(Offline POS excluded per scope)*
- [ ] **P0 (Manual Action Required):** Rotate admin (`wazeerAdmin@erp.org`) and all branch/cashier passwords in Supabase Auth.
- [x] **P0 (Immediate):** Untracked `.env` (`git rm --cached .env`), added `.env` / `.env.*` to `.gitignore`, and created `.env.example`. *(Manual: rotate exposed keys in Supabase/Google Cloud)*
- [x] **P1 (High):** Created Supabase RLS & trigger hardening migration (`supabase/migrations/20261205000001_security_hardening_rls.sql`) revoking `anon` access and replacing `USING (true)` write policies with role checks. *(Run in Supabase SQL Editor to apply live)*
- [x] **P1 (High):** Enforced shift approval & financial lock immutability via Postgres `BEFORE UPDATE` trigger (`trg_enforce_pos_shift_security`).
- [x] **P1 (High):** Moved Gemini API calls behind authenticated server function (`src/lib/gemini.functions.ts`) using server-only `GEMINI_API_KEY`; removed `VITE_GEMINI_API_KEY` and hardcoded fallback key from `src/lib/ai-modules-store.ts`.
- [ ] **P1 (Offline POS — Excluded):** Sanitize `innerHTML` interpolations in `pos-offline/index.html`.
- [x] **P2 (Medium):** Hardened `audit_log` with `auth.uid()` trigger, revoked `UPDATE`/`DELETE`, and restricted `SELECT` to managers/admins/own actions in `20261205000001_security_hardening_rls.sql`.
- [x] **P2 (Medium):** Added `Content-Security-Policy` to `.htaccess` (matching `app.js`).
