import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export type FiscalPeriodStatus = "open" | "soft_closed" | "locked";

export interface FiscalPeriod {
  id: string;
  code: string;
  nameAr: string;
  nameEn: string;
  startDate: string;
  endDate: string;
  status: FiscalPeriodStatus;
  closedBy?: string | undefined;
  closedAt?: string | undefined;
}

const STORAGE_KEY = "wazeer_fiscal_periods_v1";

function buildDefault2026Periods(): FiscalPeriod[] {
  const monthsAr = [
    "يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو",
    "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر",
  ];
  const monthsEn = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  ];
  return Array.from({ length: 12 }, (_, idx) => {
    const m = String(idx + 1).padStart(2, "0");
    const lastDay = new Date(2026, idx + 1, 0).getDate();
    return {
      id: `fp-2026-${m}`,
      code: `2026-${m}`,
      nameAr: `${monthsAr[idx]} 2026`,
      nameEn: `${monthsEn[idx]} 2026`,
      startDate: `2026-${m}-01`,
      endDate: `2026-${m}-${String(lastDay).padStart(2, "0")}`,
      status: "open",
    };
  });
}

let cachedPeriods: FiscalPeriod[] = (() => {
  if (typeof window !== "undefined") {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
  }
  return buildDefault2026Periods();
})();

function savePeriodsCache(list: FiscalPeriod[]) {
  cachedPeriods = list;
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    } catch {}
  }
}

export function checkFiscalPeriodLock(dateStr: string): {
  locked: boolean;
  period?: FiscalPeriod;
} {
  const clean = (dateStr || "").slice(0, 10);
  if (!clean) return { locked: false };
  const hit = cachedPeriods.find(
    (p) => clean >= p.startDate && clean <= p.endDate && p.status === "locked"
  );
  return hit ? { locked: true, period: hit } : { locked: false };
}

export function useFiscalPeriodsStore() {
  const [periods, setPeriods] = useState<FiscalPeriod[]>(cachedPeriods);
  const [loading, setLoading] = useState(false);

  const fetchPeriods = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await (supabase.from("fiscal_periods") as any)
        .select("*")
        .order("start_date", { ascending: true });
      if (!error && Array.isArray(data) && data.length > 0) {
        const mapped: FiscalPeriod[] = data.map((row: any) => ({
          id: String(row.id),
          code: String(row.code),
          nameAr: String(row.name_ar || row.code),
          nameEn: String(row.name_en || row.code),
          startDate: String(row.start_date),
          endDate: String(row.end_date),
          status: (row.status || "open") as FiscalPeriodStatus,
          closedBy: row.closed_by || undefined,
          closedAt: row.closed_at || undefined,
        }));
        savePeriodsCache(mapped);
        setPeriods(mapped);
      }
    } catch {
      // Fallback to cached periods when table is not yet migrated
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPeriods();
  }, [fetchPeriods]);

  const setPeriodStatus = useCallback(
    async (id: string, status: FiscalPeriodStatus, actorName?: string) => {
      const nowIso = new Date().toISOString();
      const next = cachedPeriods.map((p) =>
        p.id === id
          ? {
              ...p,
              status,
              closedBy: status === "open" ? undefined : actorName || "Admin",
              closedAt: status === "open" ? undefined : nowIso,
            }
          : p
      );
      savePeriodsCache(next);
      setPeriods(next);

      try {
        await (supabase.from("fiscal_periods") as any)
          .update({
            status,
            closed_by: status === "open" ? null : actorName || "Admin",
            closed_at: status === "open" ? null : nowIso,
          })
          .eq("id", id);
      } catch {}
    },
    []
  );

  const createPeriod = useCallback(
    async (input: Omit<FiscalPeriod, "id">) => {
      const tempId = `fp-${input.code}`;
      const newItem: FiscalPeriod = { ...input, id: tempId };
      const next = [...cachedPeriods, newItem].sort((a, b) =>
        a.startDate.localeCompare(b.startDate)
      );
      savePeriodsCache(next);
      setPeriods(next);

      try {
        const { data } = await (supabase.from("fiscal_periods") as any)
          .insert({
            code: input.code,
            name_ar: input.nameAr,
            name_en: input.nameEn,
            start_date: input.startDate,
            end_date: input.endDate,
            status: input.status,
          })
          .select()
          .maybeSingle();
        if (data?.id) {
          fetchPeriods();
        }
      } catch {}
    },
    [fetchPeriods]
  );

  return {
    periods,
    loading,
    fetchPeriods,
    setPeriodStatus,
    createPeriod,
    checkFiscalPeriodLock,
  };
}
