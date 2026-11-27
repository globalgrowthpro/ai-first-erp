# AI-First ERP — Missing Features & Enterprise Gap Analysis

> **Date:** 2026-11-27  
> **Scope:** Wazeer El-Helw Confectionery & Central Kitchen ERP (`ai-first-erp` + `pos-offline`)  
> **Companion Audit:** [`docs/DATA_PERSISTENCE_AUDIT.md`](./DATA_PERSISTENCE_AUDIT.md)

---

## 1. Current Baseline (What Is Already Built)

The application already covers core operational modules backed by Supabase (`src/lib/*-store.ts` and `src/routes/*.tsx`):

- **POS & Branch Operations:** Web POS (`/pos`), Standalone Offline POS (`pos-offline/index.html`), POS Shifts & Reconciliation (`/pos-shifts`), Branch Manager Panel (`/branch-manager`), Branch Sales (`/branch-sales`), Admin Branch Assignment (`/branches-users`).
- **Commercial:** Sales & Invoices (`/sales`), Discounts (`/discounts`), Purchases (`/purchases`), Customers (`/customers`), Suppliers (`/suppliers`), Partners (`/partners`).
- **Supply Chain & Kitchen:** Inventory (`/inventory`), Manufacturing & BOM (`/manufacturing`), Dispatch & Fleet (`/dispatch`), Assets (`/assets`).
- **Finance & HR:** Accounting & COA (`/accounting`), Treasury & Safes (`/treasury`), HR & Payroll (`/hr`), BI Reports (`/reports`), Sales Analysis (`/sales-analysis`).
- **Governance & AI:** Audit Log (`/audit`), Tasks (`/todo`), Helpdesk (`/helpdesk`), AI Operations (`/ai`), AI Modules (`/ai-modules`), Settings & RBAC (`/settings`).

---

## 2. What Is Missing as a Complete ERP System

### Priority 0 — Critical Financial, Tax & Security Gaps

1. **Action-Level RBAC Enforcement Across UI & Database**
   - **Current state:** `src/lib/rbac.ts` (`canPerformAction`, `usePermission`) and `profiles.allowed_actions` exist, and permissions are configurable in `/settings`.
   - **Missing:** Most action buttons across routes (`invoice.delete`, `purchase.pay`, `accounting.edit`, `payment.approve`, `stock.adjust`, `stocktake.post`, `ai.configure`) are not yet gated by `canPerformAction()`, and Supabase RLS policies only enforce admin checks on `branches`, `user_roles`, `user_pages`, and `profiles` — not granular operation-level policies on `sales_invoices`, `journal_entries`, or `stock_levels`.

2. **Live Egyptian ETA E-Invoicing & E-Receipt Integration**
   - **Current state:** POS receipts (`src/routes/pos.tsx`, `pos-offline/index.html`) render a local QR code with Arabic text.
   - **Missing:** Real integration with the **Egyptian Tax Authority (ETA)** API:
     - OAuth2 token + digital signature (USB e-Signature Token / HSM) for B2B invoices (`sales_invoices`).
     - ETA E-Receipt POS integration (serial/POS registration, UUID, submission status, retry queue, ETA validation URL in QR).

3. **Accounting Period Locking & Fiscal Year Closing**
   - **Current state:** `journal_entries` and `journal_lines` support manual & automated postings.
   - **Missing:**
     - Fiscal periods table (`open` / `soft_closed` / `locked`) to block backdated entries, invoice edits, or stock adjustments in closed months.
     - Automated Year-End Closing wizard (zeroing revenue/expense accounts into Retained Earnings).

4. **Automated Costing (COGS / Weighted Average / FIFO) & 3-Way Matching**
   - **Current state:** Sales, purchases, and manufacturing work orders exist separately.
   - **Missing:**
     - Automatic **COGS (Cost of Goods Sold)** journal entry on every POS/Sales invoice based on Weighted Average or FIFO layer cost.
     - **3-Way Matching** (`Purchase Order ↔ Goods Receipt Note (GRN) ↔ Vendor Bill`) before approving supplier payment.

---

### Priority 1 — Core ERP Operational & Sweets/Bakery Domain Gaps

5. **Sales Returns (Credit Notes) & Purchase Returns (Debit Notes)**
   - **Missing:** Dedicated return/refund workflow that links to the original invoice, updates stock (restock vs. spoilage/damage), and posts reversing VAT + GL entries.

6. **Batch / Lot Tracking & Expiry Dates (FEFO) — Critical for Confectionery**
   - **Current state:** `stock_levels` tracks quantity per `(product_id, warehouse_id)`.
   - **Missing:** Production batch/lot numbers, production dates, expiry dates, **FEFO (First Expired, First Out)** picking, and near-expiry alerts for dairy, cream, and finished sweets.

7. **Branch Replenishment & Inter-Branch Transfer Workflow**
   - **Missing:** Formal workflow: Branch submits stock request → Central Kitchen/Warehouse approves & dispatches → Driver delivers → Branch confirms receipt (handling in-transit inventory and delivery variance).

8. **Wastage, Spoilage & Central Kitchen Variance**
   - **Missing:** Dedicated daily wastage/spoilage recording per branch & kitchen with reason codes and automatic GL write-off to wastage expense accounts.

9. **Treasury: Bank Reconciliation & Post-Dated Checks (PDC)**
   - **Current state:** `treasury.tsx` tracks safes, bank accounts, and receipts/payments.
   - **Missing:**
     - Bank statement import (CSV/Excel) and automated reconciliation matching.
     - Post-Dated Checks (PDC) lifecycle (`Received → Deposited → Cleared / Bounced`).
     - Automated settlement reconciliation for POS clearing accounts (`1125` Card Terminals, `1128` InstaPay).

10. **HR & Payroll Completeness**
    - **Missing:**
      - Biometric/fingerprint attendance device integration (e.g. ZKTeco import/sync).
      - Employee loans & advances with automatic monthly payroll deductions.
      - Egyptian social insurance & progressive income tax bracket calculation in `payroll_runs`.
      - Shift scheduling & overtime rules per branch.

11. **CRM, Customer Credit Limits & Loyalty**
    - **Missing:**
      - Hard/soft credit limit enforcement on B2B/hotel/corporate customer invoices.
      - Loyalty points / customer wallet / gift vouchers at POS.

---

### Priority 2 — POS Offline, Hardware & Reliability Gaps

12. **Web POS (`/pos`) Offline Queue**
    - **Current state:** `pos-offline/index.html` has local `localStorage` caching and sync queue, whereas the main web `/pos` route (`src/routes/pos.tsx`) only logs an error if `supabase.from("pos_orders").insert` fails while offline.
    - **Missing:** Unified IndexedDB/Service Worker offline queue for `/pos` so web cashiers never lose an order on internet drop.

13. **Direct POS Hardware Integration**
    - **Missing:**
      - Live ESC/POS USB/Network thermal printer + cash drawer kick bridge (`pos-offline/engine/hardware-bridge.ts` is not wired to a local print agent service).
      - **Weight-embedded barcode scale parsing** (EAN-13 `20/21` prefix barcodes for sweets sold by weight on scales).
      - Customer-facing pole/secondary display support.

14. **Automated Tests & CI/CD**
    - **Missing:** No unit/integration tests (Vitest) for accounting double-entry invariants, RBAC rules, or tax calculations, and no E2E tests (Playwright) or CI pipeline.

---

### Priority 3 — Enterprise Governance & External Integrations

15. **Multi-Level Approval Workflows**
    - **Missing:** Configurable approval matrix for high-risk actions (large POs, manual journal entries, high discounts, salary edits, stock write-offs).

16. **Centralized Document Storage (Supabase Storage)**
    - **Missing:** Attachment upload/preview for supplier invoices, delivery notes, employee contracts/IDs, and maintenance photos.

17. **Live Delivery Aggregator & Notification Gateways**
    - **Missing:**
      - Webhook/API integrations for **Talabat / Elmenus / Breadfast** (currently manual reference number entry at POS).
      - Live SMS / WhatsApp / SMTP credentials & template triggers (`gateways-store.ts` currently stores config without active dispatch workers).
