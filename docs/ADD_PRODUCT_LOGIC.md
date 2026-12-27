# Add Product Logic — AI-First ERP

This document explains the exact end-to-end logic executed when adding a new product in **AI-First ERP**, based on the live implementation in:

- **UI Form & Submit Handler:** [`src/components/inventory/ProductsTab.tsx`](../src/components/inventory/ProductsTab.tsx) (`handleSubmit`, lines 719–850)
- **Store & Supabase Persistence:** [`src/lib/inventory-store.ts`](../src/lib/inventory-store.ts) (`addProduct` → `upsertProductInternal`, lines 1433–1585)
- **Route Wiring:** [`src/routes/inventory.tsx`](../src/routes/inventory.tsx) (`onAddProduct={addProduct}`)

---

## 1. End-to-End Flow Diagram

```mermaid
flowchart TD
    A["User submits Add Product form (ProductsTab.tsx)"] --> B{"sku && nameAr present?"}
    B -- No --> Z1["Stop (early return)"]
    B -- Yes --> C["Trim & uppercase SKU"]
    C --> D{"Duplicate SKU in local products list?"}
    D -- Yes --> Z2["Show SKU error message & abort"]
    D -- No --> E["Derive flags: isRawMaterial, productType, isAssemblyProduct, trackInventory, branchIds"]
    E --> F["Call onAddProduct() -> upsertProductInternal()"]
    F --> G["Resolve valid UUIDs: categoryId, unitId, branchIds, branchId"]
    G --> H["Resolve image URL, show_on_pos, VAT (default 14%)"]
    H --> I{"Existing SKU in memory or DB (ilike)?"}
    I -- Yes --> J["UPDATE products row & upsert stock_levels"]
    I -- No --> K["INSERT into products & INSERT initial stock_levels"]
    J --> L["Cache VAT rule & VIP rule in localStorage"]
    K --> L
    L --> M["Sync branchIds to company_settings.branding.productBranchAssignments"]
    M --> N["Refresh DB state via fetchDatabaseState()"]
    N --> O{"Components (recipe) added?"}
    O -- Yes --> P["Create or update active BOM (BOM-<SKU>)"]
    O -- No --> Q["Close modal & show success toast"]
    P --> Q
```

---

## 2. Step-by-Step Logic

### Step 1: UI Form Validation (`ProductsTab.tsx`)
When `handleSubmit(e)` runs:
1. Prevents default form submission.
2. Requires both `sku` and `nameAr` to be non-empty; otherwise returns early.
3. Normalizes SKU:
   ```ts
   const skuTrimmed = sku.trim().toUpperCase();
   ```
4. **Duplicate SKU Guard (Client-Side):** Searches `products` for any item whose `sku.toUpperCase() === skuTrimmed` (excluding `editingProduct?.id` when editing).
   - If found, sets `skuError` with a bilingual message and stops submission.
   - If unique, clears `skuError`.

---

### Step 2: Derive Product Flags & Defaults (`ProductsTab.tsx`)
From the selected `technicalType` and form fields:

| Field | Logic |
| :--- | :--- |
| `isRawMaterial` | `technicalType === "RAW_MATERIAL"` |
| `productType` | `"factory"` if `SEMI_FINISHED` or `RAW_MATERIAL`, otherwise `"branch"` |
| `isAssemblyProduct` | `technicalType === "ON_DEMAND_ASSEMBLY" \|\| components.length > 0` |
| `trackInventory` | `technicalType !== "ON_DEMAND_ASSEMBLY"` |
| `name` | `{ ar: nameAr, en: nameEn \|\| nameAr }` |
| `vat` | Parsed number if valid, otherwise defaults to `14` |
| `warehouseId` | Selected `warehouseId`, else `warehouses[0]?.id \|\| ""` |
| `branchIds` | `[]` if `isAllBranches` is true, else `selectedWarehouseIds` |
| `branchId` | `branchIds[0]` if non-empty, else `"ALL"` |
| `vipPrice` | `vipPrice` if `> 0`, else `undefined` |
| `image` | Included if `imageUrl.trim()` is non-empty |

For a **new product** (`!editingProduct`), `onAddProduct(payload)` is called and the returned `created?.id` is saved as `targetProductId`.

---

### Step 3: Normalize References & Resolve Defaults (`inventory-store.ts`)
`addProduct` delegates to `upsertProductInternal(prod, skipRefresh = false)`:

1. **`resolvedCategoryId`**: `resolveValidCategoryId(prod.categoryId)` — validates UUID or matches by code/name against `dbCategories`.
2. **`resolvedUnitId`**: `resolveValidUnitId(prod.unitId)` — validates UUID or matches by code (including `"kg"` heuristic) or Arabic/English name against `dbUnits`; falls back to the first valid unit UUID.
3. **`resolvedBranchIds`**: Filters `prod.branchIds` to valid UUID strings excluding `"all"`. If `prod.branchIds` is not an array, uses `[prod.branchId]` if valid UUID.
4. **`resolvedBranchId`**: First UUID in `resolvedBranchIds`, else `prod.branchId` if valid UUID, else `null`.
5. **`resolvedImage`**: Keeps `prod.image` if provided and not an `images.unsplash.com` placeholder; otherwise falls back to `resolveProductImage(prod)`.
6. **`resolvedShowOnPos`**: Uses `Boolean(prod.showOnPos)` if explicitly provided; otherwise `!Boolean(prod.isRawMaterial)` (non-raw products default to visible on POS).
7. **`finalVat`**: `prod.vat !== undefined ? prod.vat : 14`.

---

### Step 4: Database SKU Check (Insert vs. Upsert)
Even when adding a product, `upsertProductInternal` performs a SKU match check:
1. Checks in-memory `dbProducts` (case-insensitive trimmed SKU match).
2. If not found in memory, queries Supabase:
   ```ts
   supabase.from("products").select("id").ilike("sku", cleanSku).limit(1).maybeSingle()
   ```
- If an existing UUID row is found → performs **`UPDATE`** on `products` and updates/inserts `stock_levels`.
- If no existing row is found → performs **`INSERT`** on `products`.

---

### Step 5: Database Payload Mapping (`products` Table)
Constructs `dbPayload` with only physical schema columns:

```ts
const dbPayload = {
  sku: cleanSku,
  name_ar: prod.name.ar,
  name_en: prod.name.en,
  category_id: resolvedCategoryId,
  unit_id: resolvedUnitId,
  cost_price: prod.costPrice || 0,
  sale_price: prod.sellingPrice || 0,
  reorder_level: prod.minStock || 10,
  is_raw_material: Boolean(prod.isRawMaterial),
  is_active: true,
  image_url: resolvedImage || null,
  product_group: prod.group || null,
  branch_id: resolvedBranchId,
  branch_ids: resolvedBranchIds,
  show_on_pos: resolvedShowOnPos,
  ...(prod.vipPrice !== undefined ? { vip_price: prod.vipPrice && prod.vipPrice > 0 ? prod.vipPrice : null } : {}),
  ...(prod.vipClientIds !== undefined ? { vip_client_ids: prod.vipClientIds } : {}),
  ...(prod.vipValidUntil !== undefined ? { vip_valid_until: prod.vipValidUntil || null } : {}),
};
```

> **Warning handling:** Supabase insert/update errors are logged via `console.warn` rather than thrown inside `upsertProductInternal`.

---

### Step 6: Initial Stock Level Insertion (`stock_levels` Table)
After a **new** product insert succeeds (`savedRow?.id`):
1. Resolves warehouse ID with `resolveValidWarehouseId(prod.warehouseId)`.
2. If valid `whId` exists, inserts the initial quantity row:
   ```ts
   await supabase.from("stock_levels").insert({
     product_id: savedRow.id,
     warehouse_id: whId,
     quantity: prod.qty || 0,
   });
   ```

*(If updating an existing SKU, it checks whether a `stock_levels` row already exists for `(product_id, warehouse_id)` and either updates its `quantity` or inserts a new row.)*

---

### Step 7: Local Rule Caching (VAT & VIP)
1. **VAT Rule:** Always caches `finalVat` in `localStorage` (`wazeer_erp_product_vat_rules_v1`) under both `prod.sku` and `savedRow.id`.
2. **VIP Rule:** If `prod.vipPrice > 0` or `hasAnyVipPricing(prod)` is true, caches `{ vipPrice, vipClientIds, vipValidUntil }` in `localStorage` (`wazeer_erp_product_vip_rules_v1`) under both `prod.sku` and `savedRow.id`.

---

### Step 8: Multi-Branch Assignment Sync
If `prod.branchIds` or `prod.branchId` is defined and SKU is non-empty:
- Filters valid branch UUIDs (excluding `"all"`).
- Persists the mapping via `queueBranchAssignmentSync(skuKey, cleanIds)` (serialized queue writing to `company_settings.branding.productBranchAssignments`).

---

### Step 9: Store Refresh
When `skipRefresh` is `false` (default for `addProduct`):
- Calls `await fetchDatabaseState()` to reload products, stock levels, and metadata from Supabase so UI lists update immediately.
- Returns `{ ...prod, image: resolvedImage, id: savedRow?.id || existing?.id }`.

---

### Step 10: Optional BOM / Recipe Persistence (`ProductsTab.tsx`)
Back in `handleSubmit`, if `targetProductId` exists:
1. Looks up an existing BOM (`boms.find(b => b.finishedProductId === targetProductId && b.status === "active")` or any BOM for that product).
2. If `components.length > 0`:
   - **Existing BOM:** calls `onUpdateBom(existingBom.id, { name, outputYield: 1, outputUnitId: unitId, components, status: "active" })`.
   - **No BOM:** calls `onAddBom({ code: "BOM-" + skuTrimmed, name, finishedProductId: targetProductId, outputYield: 1, outputUnitId: unitId, overheadCost: 0, components, status: "active" })`.
3. If `existingBom` exists and `components.length === 0`, clears `components: []`.

---

### Step 11: Completion & Feedback
1. Closes the form modal (`setIsFormModalOpen(false)`).
2. Displays a bilingual success toast notification (`تمت إضافة الصنف الجديد بنجاح` / `Product added successfully`).

---

## 3. Notable Implementation Details & Edge Cases

- **`technicalType` / `isAssemblyProduct` / `trackInventory`:** Computed in `ProductsTab.tsx` and passed to `addProduct`, but **not** included in the `products` table `dbPayload` inside `upsertProductInternal`. Only `is_raw_material` and `show_on_pos` are persisted directly to the `products` row.
- **`vat` Column:** Always cached locally in `localStorage` under `wazeer_erp_product_vat_rules_v1`, and **not** included in `dbPayload` in `upsertProductInternal`.
- **Upsert Behavior on Add:** Because `upsertProductInternal` checks existing SKUs in Supabase (`ilike`), adding a SKU that exists in the database but was missing from local state will **update** the existing row rather than throwing a duplicate key error.
- **Silent DB Warnings:** Insert errors from Supabase are logged with `console.warn` instead of blocking the UI success toast. Consider throwing on insert failure if strict error feedback is desired.
