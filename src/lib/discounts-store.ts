import { useState, useEffect, useCallback, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";

export type DiscountType = "percentage" | "fixed_amount";
export type DiscountScope = "all_products" | "categories" | "products";
export type DiscountStatus = "active" | "scheduled" | "expired" | "paused";

export interface DiscountRule {
  id: string;
  code: string;
  name: { ar: string; en: string };
  description?: { ar: string; en: string };
  type: DiscountType;
  value: number;
  scope: DiscountScope;
  categoryIds?: string[];
  categoryNames?: { ar: string; en: string }[];
  productIds?: string[];
  productNames?: { ar: string; en: string }[];
  branchIds?: string[];
  startDate: string;
  endDate: string;
  minOrderAmount?: number;
  maxDiscountAmount?: number;
  couponCode?: string;
  isActive: boolean;
  priority: number;
  usageCount: number;
  createdAt: string;
  updatedAt?: string;
}

const STORAGE_KEY = "wazeer_erp_discounts_v1";

// ---------------------------------------------------------------------------
// DB MAPPERS
// ---------------------------------------------------------------------------
function mapDbRowToDiscount(row: any): DiscountRule {
  return {
    id: String(row.id),
    code: String(row.code || ""),
    name: {
      ar: String(row.name_ar || row.name_en || ""),
      en: String(row.name_en || row.name_ar || ""),
    },
    description:
      row.description_ar || row.description_en
        ? {
            ar: String(row.description_ar || ""),
            en: String(row.description_en || ""),
          }
        : undefined,
    type: row.type === "fixed_amount" ? "fixed_amount" : "percentage",
    value: Number(row.value) || 0,
    scope:
      row.scope === "categories" || row.scope === "products"
        ? row.scope
        : "all_products",
    categoryIds: Array.isArray(row.category_ids) ? row.category_ids : undefined,
    categoryNames: Array.isArray(row.category_names) ? row.category_names : undefined,
    productIds: Array.isArray(row.product_ids) ? row.product_ids : undefined,
    productNames: Array.isArray(row.product_names) ? row.product_names : undefined,
    branchIds:
      Array.isArray(row.branch_ids) && row.branch_ids.length > 0
        ? row.branch_ids
        : ["all"],
    startDate: String(row.start_date || ""),
    endDate: String(row.end_date || ""),
    minOrderAmount: row.min_order_amount ? Number(row.min_order_amount) : undefined,
    maxDiscountAmount: row.max_discount_amount ? Number(row.max_discount_amount) : undefined,
    couponCode: row.coupon_code ? String(row.coupon_code) : undefined,
    isActive: row.is_active !== false,
    priority: Number(row.priority) || 1,
    usageCount: Number(row.usage_count) || 0,
    createdAt: String(row.created_at || new Date().toISOString()),
    updatedAt: row.updated_at ? String(row.updated_at) : undefined,
  };
}

function mapDiscountToDbRow(rule: DiscountRule) {
  return {
    id: rule.id,
    code: rule.code,
    name_ar: rule.name.ar,
    name_en: rule.name.en,
    description_ar: rule.description?.ar || "",
    description_en: rule.description?.en || "",
    type: rule.type,
    value: Number(rule.value) || 0,
    scope: rule.scope,
    category_ids: rule.categoryIds || [],
    category_names: rule.categoryNames || [],
    product_ids: rule.productIds || [],
    product_names: rule.productNames || [],
    branch_ids:
      Array.isArray(rule.branchIds) && rule.branchIds.length > 0
        ? rule.branchIds
        : ["all"],
    start_date: rule.startDate,
    end_date: rule.endDate,
    min_order_amount: Number(rule.minOrderAmount) || 0,
    max_discount_amount: Number(rule.maxDiscountAmount) || 0,
    coupon_code: rule.couponCode || null,
    is_active: rule.isActive,
    priority: Number(rule.priority) || 1,
    usage_count: Number(rule.usageCount) || 0,
    created_at: rule.createdAt,
    updated_at: rule.updatedAt || new Date().toISOString(),
  };
}

// Helper to determine the status of a discount rule based on dates/times & isActive
export function computeDiscountStatus(discount: DiscountRule, targetDate?: string | Date): DiscountStatus {
  if (!discount.isActive) return "paused";

  const now = targetDate ? new Date(targetDate) : new Date();
  const pad2 = (n: number) => String(n).padStart(2, "0");
  const todayStr = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
  const nowStamp = `${todayStr} ${pad2(now.getHours())}:${pad2(now.getMinutes())}`;

  const startRaw = String(discount.startDate || "").trim().replace("T", " ");
  if (startRaw) {
    const startCmp = startRaw.length <= 10 ? `${startRaw} 00:00` : startRaw.slice(0, 16);
    if (nowStamp < startCmp) {
      return "scheduled";
    }
  }

  const endRaw = String(discount.endDate || "").trim().replace("T", " ");
  if (endRaw) {
    const endCmp = endRaw.length <= 10 ? `${endRaw} 23:59` : endRaw.slice(0, 16);
    if (nowStamp > endCmp) {
      return "expired";
    }
  }
  return "active";
}

// ---------------------------------------------------------------------------
// MODULE-LEVEL SINGLETON CACHE + SUPABASE REALTIME SYNC
// ---------------------------------------------------------------------------
let dbDiscounts: DiscountRule[] = [];
let initialized = false;
let realtimeSubscribed = false;
const listeners = new Set<() => void>();

function notify() {
  listeners.forEach((fn) => fn());
}

function loadLocalCache(): DiscountRule[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore cache errors
  }
  return [];
}

function saveLocalCache(items: DiscountRule[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    window.dispatchEvent(new Event("wazeer_erp_discounts_updated"));
  } catch {
    // ignore cache errors
  }
}

async function fetchDiscountsFromDb() {
  try {
    const { data, error } = await (supabase as any)
      .from("discounts")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      console.warn("[Discounts Store] Supabase fetch failed, using cache:", error.message);
      if (dbDiscounts.length === 0) {
        dbDiscounts = loadLocalCache();
        notify();
      }
      return;
    }

    dbDiscounts = Array.isArray(data) ? data.map(mapDbRowToDiscount) : [];
    saveLocalCache(dbDiscounts);
    notify();
  } catch (err) {
    console.warn("[Discounts Store] Unexpected fetch error:", err);
  }
}

function ensureInitialized() {
  if (initialized || typeof window === "undefined") return;
  initialized = true;
  dbDiscounts = loadLocalCache();
  void fetchDiscountsFromDb();

  if (!realtimeSubscribed) {
    realtimeSubscribed = true;
    (supabase as any)
      .channel("discounts_live_sync")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "discounts" },
        () => {
          void fetchDiscountsFromDb();
        }
      )
      .subscribe();
  }
}

// ---------------------------------------------------------------------------
// DISCOUNTS HOOK & STORE
// ---------------------------------------------------------------------------
export function useDiscountsStore() {
  const [discounts, setDiscounts] = useState<DiscountRule[]>(() => {
    if (typeof window === "undefined") return [];
    ensureInitialized();
    return dbDiscounts;
  });

  useEffect(() => {
    ensureInitialized();
    setDiscounts(dbDiscounts);
    const handler = () => setDiscounts([...dbDiscounts]);
    listeners.add(handler);
    return () => {
      listeners.delete(handler);
    };
  }, []);

  const addDiscount = useCallback(
    async (rule: Omit<DiscountRule, "id" | "createdAt" | "usageCount">) => {
      const newRule: DiscountRule = {
        ...rule,
        id: `disc-${Date.now()}-${Math.floor(100 + Math.random() * 899)}`,
        usageCount: 0,
        createdAt: new Date().toISOString(),
      };
      dbDiscounts = [newRule, ...dbDiscounts];
      saveLocalCache(dbDiscounts);
      notify();

      try {
        const { error } = await (supabase as any)
          .from("discounts")
          .insert(mapDiscountToDbRow(newRule));
        if (error) {
          console.error("[Discounts Store] Insert failed:", error.message);
        }
      } catch (err) {
        console.error("[Discounts Store] Insert error:", err);
      }

      return newRule;
    },
    []
  );

  const updateDiscount = useCallback(
    async (id: string, updates: Partial<DiscountRule>) => {
      const updatedAt = new Date().toISOString();
      let updatedRule: DiscountRule | null = null;
      dbDiscounts = dbDiscounts.map((d) => {
        if (d.id === id) {
          updatedRule = { ...d, ...updates, updatedAt };
          return updatedRule;
        }
        return d;
      });
      saveLocalCache(dbDiscounts);
      notify();

      if (updatedRule) {
        try {
          const { error } = await (supabase as any)
            .from("discounts")
            .update(mapDiscountToDbRow(updatedRule))
            .eq("id", id);
          if (error) {
            console.error("[Discounts Store] Update failed:", error.message);
          }
        } catch (err) {
          console.error("[Discounts Store] Update error:", err);
        }
      }
    },
    []
  );

  const deleteDiscount = useCallback(async (id: string) => {
    dbDiscounts = dbDiscounts.filter((d) => d.id !== id);
    saveLocalCache(dbDiscounts);
    notify();

    try {
      const { error } = await (supabase as any)
        .from("discounts")
        .delete()
        .eq("id", id);
      if (error) {
        console.error("[Discounts Store] Delete failed:", error.message);
      }
    } catch (err) {
      console.error("[Discounts Store] Delete error:", err);
    }
  }, []);

  const toggleDiscountStatus = useCallback(async (id: string) => {
    const updatedAt = new Date().toISOString();
    let nextActive = true;
    dbDiscounts = dbDiscounts.map((d) => {
      if (d.id === id) {
        nextActive = !d.isActive;
        return { ...d, isActive: nextActive, updatedAt };
      }
      return d;
    });
    saveLocalCache(dbDiscounts);
    notify();

    try {
      const { error } = await (supabase as any)
        .from("discounts")
        .update({ is_active: nextActive, updated_at: updatedAt })
        .eq("id", id);
      if (error) {
        console.error("[Discounts Store] Status toggle failed:", error.message);
      }
    } catch (err) {
      console.error("[Discounts Store] Status toggle error:", err);
    }
  }, []);

  const resetToSeedDiscounts = useCallback(() => {
    void fetchDiscountsFromDb();
  }, []);

  const incrementDiscountUsage = useCallback(async (discountIds: string[]) => {
    const uniqueIds = Array.from(new Set(discountIds.filter(Boolean)));
    if (uniqueIds.length === 0) return;
    const idSet = new Set(uniqueIds);
    const updatedAt = new Date().toISOString();

    dbDiscounts = dbDiscounts.map((d) =>
      idSet.has(d.id) ? { ...d, usageCount: (Number(d.usageCount) || 0) + 1, updatedAt } : d
    );
    saveLocalCache(dbDiscounts);
    notify();

    for (const id of uniqueIds) {
      try {
        const { data: row } = await (supabase as any)
          .from("discounts")
          .select("usage_count")
          .eq("id", id)
          .maybeSingle();
        if (row) {
          const nextCount = (Number(row.usage_count) || 0) + 1;
          await (supabase as any)
            .from("discounts")
            .update({ usage_count: nextCount, updated_at: updatedAt })
            .eq("id", id);
        }
      } catch (err) {
        console.warn("[Discounts Store] Increment usage_count warning:", err);
      }
    }
  }, []);

  const activeDiscounts = useMemo(() => {
    return discounts.filter((d) => computeDiscountStatus(d) === "active");
  }, [discounts]);

  const calculateProductDiscount = useCallback(
    (params: {
      productId: string;
      productSku?: string;
      categoryId?: string;
      categoryCode?: string;
      categoryName?: string;
      productGroup?: string;
      unitPrice: number;
      branchId?: string;
      branchCode?: string;
      targetDate?: string;
    }) => {
      const {
        productId,
        productSku,
        categoryId,
        categoryCode,
        categoryName,
        productGroup,
        unitPrice,
        branchId,
        branchCode,
        targetDate,
      } = params;
      if (unitPrice <= 0) {
        return { originalPrice: unitPrice, discountedPrice: unitPrice, discountAmount: 0, appliedRule: null };
      }

      const norm = (v?: string) => String(v || "").trim().toLowerCase();
      const prodCatNameNorm = norm(categoryName);
      const prodGroupNorm = norm(productGroup);

      const candidates = discounts.filter((rule) => {
        if (computeDiscountStatus(rule, targetDate) !== "active") return false;

        if (rule.branchIds && rule.branchIds.length > 0 && !rule.branchIds.includes("all")) {
          const matchesId = branchId && rule.branchIds.includes(branchId);
          const matchesCode = branchCode && rule.branchIds.includes(branchCode);
          if (!matchesId && !matchesCode) return false;
        }

        if (rule.scope === "all_products") return true;

        if (rule.scope === "categories") {
          const rIds = rule.categoryIds || [];
          const rNames = rule.categoryNames || [];
          if (rIds.length === 0 && rNames.length === 0) return false;

          const matchCatId = Boolean(categoryId && rIds.includes(categoryId));
          const matchCatCode = Boolean(categoryCode && rIds.includes(categoryCode));
          const matchGrpId = rIds.some((raw) => {
            const clean = String(raw || "").trim();
            const unprefixed = norm(clean.startsWith("grp:") ? clean.slice(4) : clean);
            if (!unprefixed) return false;
            return (
              (prodGroupNorm && unprefixed === prodGroupNorm) ||
              (prodCatNameNorm && unprefixed === prodCatNameNorm)
            );
          });
          const matchName = rNames.some((n) => {
            const ar = norm(n?.ar);
            const en = norm(n?.en);
            return (
              (prodCatNameNorm && (ar === prodCatNameNorm || en === prodCatNameNorm)) ||
              (prodGroupNorm && (ar === prodGroupNorm || en === prodGroupNorm))
            );
          });

          return matchCatId || matchCatCode || matchGrpId || matchName;
        }

        if (rule.scope === "products") {
          if (!rule.productIds || rule.productIds.length === 0) return false;
          const matchProdId = productId && rule.productIds.includes(productId);
          const matchProdSku = productSku && rule.productIds.includes(productSku);
          return Boolean(matchProdId || matchProdSku);
        }

        return false;
      });

      if (candidates.length === 0) {
        return { originalPrice: unitPrice, discountedPrice: unitPrice, discountAmount: 0, appliedRule: null };
      }

      let bestRule: DiscountRule | null = null;
      let maxDiscountSaving = 0;

      for (const rule of candidates) {
        let saving = 0;
        if (rule.type === "percentage") {
          saving = (unitPrice * rule.value) / 100;
          if (rule.maxDiscountAmount && rule.maxDiscountAmount > 0) {
            saving = Math.min(saving, rule.maxDiscountAmount);
          }
        } else if (rule.type === "fixed_amount") {
          saving = Math.min(rule.value, unitPrice);
        }

        if (saving > maxDiscountSaving) {
          maxDiscountSaving = saving;
          bestRule = rule;
        }
      }

      const finalPrice = Math.max(0, unitPrice - maxDiscountSaving);

      return {
        originalPrice: unitPrice,
        discountedPrice: Math.round(finalPrice * 100) / 100,
        discountAmount: Math.round(maxDiscountSaving * 100) / 100,
        appliedRule: bestRule,
      };
    },
    [discounts]
  );

  return {
    discounts,
    activeDiscounts,
    addDiscount,
    updateDiscount,
    deleteDiscount,
    toggleDiscountStatus,
    resetToSeedDiscounts,
    incrementDiscountUsage,
    calculateProductDiscount,
  };
}
