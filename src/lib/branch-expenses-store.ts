import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export type BranchExpenseStatus = "pending" | "approved" | "rejected";
export type BranchExpensePaymentSource = "cash_drawer" | "safe" | "bank" | "other";

export interface BranchExpense {
  id: string;
  branchId: string;
  branchNameAr: string;
  branchNameEn: string;
  businessDate: string; // YYYY-MM-DD
  category: string;
  title: string;
  amount: number;
  paymentSource: BranchExpensePaymentSource;
  notes?: string;
  receiptUrl?: string;
  status: BranchExpenseStatus;
  createdByName?: string;
  approvedByName?: string;
  approvedAt?: string;
  rejectionReason?: string;
  createdAt: string;
  updatedAt: string;
}

export const EXPENSE_CATEGORIES: Array<{ id: string; ar: string; en: string; icon: string }> = [
  { id: "utilities", ar: "كهرباء ومياه وغاز", en: "Utilities", icon: "💡" },
  { id: "maintenance", ar: "صيانة وإصلاحات", en: "Maintenance", icon: "🔧" },
  { id: "cleaning", ar: "نظافة ومطهرات", en: "Cleaning", icon: "🧹" },
  { id: "packaging", ar: "أكياس وتغليف وعبوات", en: "Packaging", icon: "📦" },
  { id: "transport", ar: "نقل ومواصلات", en: "Transport", icon: "🛵" },
  { id: "supplies", ar: "مستلزمات تشغيل سريعة", en: "Operating Supplies", icon: "🛒" },
  { id: "hospitality", ar: "ضيافة ونثريات", en: "Hospitality & Petty Cash", icon: "☕" },
  { id: "other", ar: "مصاريف أخرى", en: "Other", icon: "📝" },
];

export const PAYMENT_SOURCES: Array<{ id: BranchExpensePaymentSource; ar: string; en: string }> = [
  { id: "cash_drawer", ar: "درج الكاشير (يُخصم من تقفيل اليوم)", en: "Cash Drawer (Deducted from Daily Close)" },
  { id: "safe", ar: "خزنة الفرع", en: "Branch Safe" },
  { id: "bank", ar: "تحويل بنكي", en: "Bank Transfer" },
  { id: "other", ar: "أخرى", en: "Other" },
];

const STORAGE_KEY = "wazeer_erp_branch_expenses_v1";
const UPDATE_EVENT = "wazeer-branch-expenses-updated";

function mapRow(r: any): BranchExpense {
  return {
    id: String(r.id),
    branchId: String(r.branch_id || ""),
    branchNameAr: String(r.branch_name_ar || r.branch_id || ""),
    branchNameEn: String(r.branch_name_en || r.branch_name_ar || r.branch_id || ""),
    businessDate: String(r.business_date || "").slice(0, 10),
    category: String(r.category || "other"),
    title: String(r.title || ""),
    amount: Number(r.amount || 0),
    paymentSource: (r.payment_source || "cash_drawer") as BranchExpensePaymentSource,
    ...(r.notes ? { notes: String(r.notes) } : {}),
    ...(r.receipt_url ? { receiptUrl: String(r.receipt_url) } : {}),
    status: (r.status || "pending") as BranchExpenseStatus,
    ...(r.created_by_name ? { createdByName: String(r.created_by_name) } : {}),
    ...(r.approved_by_name ? { approvedByName: String(r.approved_by_name) } : {}),
    ...(r.approved_at ? { approvedAt: String(r.approved_at) } : {}),
    ...(r.rejection_reason ? { rejectionReason: String(r.rejection_reason) } : {}),
    createdAt: String(r.created_at || new Date().toISOString()),
    updatedAt: String(r.updated_at || r.created_at || new Date().toISOString()),
  };
}

let memoryCache: BranchExpense[] = (() => {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
})();

function saveCache(next: BranchExpense[]) {
  memoryCache = next;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(new CustomEvent(UPDATE_EVENT, { detail: next }));
    } catch {
      // ignore storage quota errors
    }
  }
}

export function expenseMatchesBranch(
  exp: Pick<BranchExpense, "branchId" | "branchNameAr" | "branchNameEn">,
  targetBranchId?: string | null,
  targetBranchCode?: string | null,
  targetBranchNameAr?: string | null
): boolean {
  const tKeys = [targetBranchId, targetBranchCode, targetBranchNameAr]
    .map((v) => String(v || "").trim().toLowerCase())
    .filter(Boolean);
  if (tKeys.length === 0 || tKeys.includes("all")) return true;

  const eKeys = [exp.branchId, exp.branchNameAr, exp.branchNameEn]
    .map((v) => String(v || "").trim().toLowerCase())
    .filter(Boolean);

  return eKeys.some((ek) => tKeys.includes(ek));
}

export function useBranchExpensesStore() {
  const [expenses, setExpenses] = useState<BranchExpense[]>(memoryCache);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await (supabase as any)
        .from("branch_expenses")
        .select("*")
        .order("business_date", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(500);

      if (!error && Array.isArray(data)) {
        const mapped = data.map(mapRow);
        saveCache(mapped);
        setExpenses(mapped);
      }
    } catch {
      // Table may not be migrated yet — keep local cache
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    const onUpdate = (e: Event) => {
      const detail = (e as CustomEvent<BranchExpense[]>).detail;
      if (Array.isArray(detail)) setExpenses(detail);
      else setExpenses([...memoryCache]);
    };
    window.addEventListener(UPDATE_EVENT, onUpdate);
    return () => {
      window.removeEventListener(UPDATE_EVENT, onUpdate);
    };
  }, [refresh]);

  const addExpense = useCallback(
    async (input: {
      branchId: string;
      branchNameAr: string;
      branchNameEn: string;
      businessDate: string;
      category: string;
      title: string;
      amount: number;
      paymentSource: BranchExpensePaymentSource;
      notes?: string;
      createdByName: string;
    }): Promise<{ ok: boolean; error?: string; item?: BranchExpense }> => {
      const now = new Date().toISOString();
      const localId =
        typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : `exp-${Date.now()}`;

      const optimistic: BranchExpense = {
        id: localId,
        branchId: input.branchId,
        branchNameAr: input.branchNameAr,
        branchNameEn: input.branchNameEn,
        businessDate: input.businessDate,
        category: input.category,
        title: input.title.trim(),
        amount: Math.round(Number(input.amount) * 100) / 100,
        paymentSource: input.paymentSource,
        ...(input.notes?.trim() ? { notes: input.notes.trim() } : {}),
        status: "pending",
        createdByName: input.createdByName,
        createdAt: now,
        updatedAt: now,
      };

      try {
        const { data: userData } = await supabase.auth.getUser();
        const { data, error } = await (supabase as any)
          .from("branch_expenses")
          .insert({
            branch_id: optimistic.branchId,
            branch_name_ar: optimistic.branchNameAr,
            branch_name_en: optimistic.branchNameEn,
            business_date: optimistic.businessDate,
            category: optimistic.category,
            title: optimistic.title,
            amount: optimistic.amount,
            payment_source: optimistic.paymentSource,
            notes: optimistic.notes || null,
            status: "pending",
            created_by: userData?.user?.id || null,
            created_by_name: optimistic.createdByName,
          })
          .select()
          .single();

        if (!error && data) {
          const saved = mapRow(data);
          saveCache([saved, ...memoryCache.filter((x) => x.id !== saved.id)]);
          return { ok: true, item: saved };
        }

        if (error) {
          // Table not yet created -> save locally and warn cleanly
          if (error.code === "PGRST205" || String(error.message || "").includes("branch_expenses")) {
            saveCache([optimistic, ...memoryCache]);
            return {
              ok: false,
              error: "جدول branch_expenses غير موجود بعد في قاعدة البيانات — تم الحفظ محلياً مؤقتاً",
              item: optimistic,
            };
          }
          return { ok: false, error: error.message };
        }
      } catch (err: any) {
        saveCache([optimistic, ...memoryCache]);
        return { ok: false, error: err?.message || "Saved locally only", item: optimistic };
      }

      saveCache([optimistic, ...memoryCache]);
      return { ok: true, item: optimistic };
    },
    []
  );

  const approveExpense = useCallback(
    async (id: string, approverName: string): Promise<{ ok: boolean; error?: string }> => {
      const now = new Date().toISOString();
      try {
        const { data: userData } = await supabase.auth.getUser();
        const { error } = await (supabase as any)
          .from("branch_expenses")
          .update({
            status: "approved",
            approved_by: userData?.user?.id || null,
            approved_by_name: approverName,
            approved_at: now,
            rejection_reason: null,
            updated_at: now,
          })
          .eq("id", id);

        if (error && error.code !== "PGRST205" && !String(error.message || "").includes("branch_expenses")) {
          return { ok: false, error: error.message };
        }

        try {
          await (supabase as any).from("audit_log").insert({
            action: "BRANCH_EXPENSE_APPROVED",
            actor_name: approverName,
            entity: "branch_expenses",
            entity_id: id,
            source: "human",
            payload: { approvedAt: now },
          });
        } catch {}
      } catch (err: any) {
        return { ok: false, error: err?.message || "Failed to approve expense" };
      }

      const next = memoryCache.map((e) =>
        e.id === id
          ? {
              ...e,
              status: "approved" as const,
              approvedByName: approverName,
              approvedAt: now,
              updatedAt: now,
            }
          : e
      );
      saveCache(next);
      return { ok: true };
    },
    []
  );

  const rejectExpense = useCallback(
    async (
      id: string,
      approverName: string,
      reason: string
    ): Promise<{ ok: boolean; error?: string }> => {
      const now = new Date().toISOString();
      try {
        const { data: userData } = await supabase.auth.getUser();
        const { error } = await (supabase as any)
          .from("branch_expenses")
          .update({
            status: "rejected",
            approved_by: userData?.user?.id || null,
            approved_by_name: approverName,
            approved_at: now,
            rejection_reason: reason.trim() || null,
            updated_at: now,
          })
          .eq("id", id);

        if (error && error.code !== "PGRST205" && !String(error.message || "").includes("branch_expenses")) {
          return { ok: false, error: error.message };
        }
      } catch (err: any) {
        return { ok: false, error: err?.message || "Failed to reject expense" };
      }

      const next = memoryCache.map((e) =>
        e.id === id
          ? {
              ...e,
              status: "rejected" as const,
              approvedByName: approverName,
              approvedAt: now,
              rejectionReason: reason.trim(),
              updatedAt: now,
            }
          : e
      );
      saveCache(next);
      return { ok: true };
    },
    []
  );

  const deleteExpense = useCallback(async (id: string): Promise<{ ok: boolean; error?: string }> => {
    try {
      const { error } = await (supabase as any)
        .from("branch_expenses")
        .delete()
        .eq("id", id);
      if (error && error.code !== "PGRST205" && !String(error.message || "").includes("branch_expenses")) {
        return { ok: false, error: error.message };
      }
    } catch (err: any) {
      return { ok: false, error: err?.message || "Failed to delete expense" };
    }
    saveCache(memoryCache.filter((e) => e.id !== id));
    return { ok: true };
  }, []);

  return {
    expenses,
    loading,
    refresh,
    addExpense,
    approveExpense,
    rejectExpense,
    deleteExpense,
  };
}
