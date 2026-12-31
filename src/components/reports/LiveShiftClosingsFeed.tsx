import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowDownCircle,
  ArrowUpCircle,
  CheckCircle2,
  Clock,
  Moon,
  RefreshCw,
  Sun,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import { BRANCH_NAMES_MAP } from "@/lib/pos-orders-store";

interface ShiftClosingEvent {
  id: string;
  shiftNumber: string;
  action: "SHIFT_CLOSE_SHORTAGE" | "SHIFT_CLOSE_SURPLUS" | "SHIFT_CLOSE_BALANCED";
  cashierName: string;
  branchId: string;
  branchLabel: string;
  shiftPeriod: "morning" | "night";
  variance: number;
  expectedCash?: number | undefined;
  actualCash?: number | undefined;
  totalSales?: number | undefined;
  closedAt: string;
}

interface LiveShiftClosingsFeedProps {
  /** If provided, scopes the feed and alerts to this branch only (Branch Manager mode). */
  branchId?: string;
  branchNameAr?: string;
  /** If true, hides expected/actual/total system cash and only shows the Shortage/Over variance (Branch Manager mode). */
  hideSystemTotals?: boolean;
  /** Maximum rows to display. */
  limit?: number;
}

const CAIRO_HOUR_FMT = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Africa/Cairo",
  hour: "2-digit",
  hour12: false,
});

function detectShiftPeriod(iso?: string): "morning" | "night" {
  if (!iso) return "morning";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "morning";
  const h = Number(CAIRO_HOUR_FMT.format(d)) % 24;
  // Morning shift closes roughly between 14:00 and 20:59 Cairo; night closes 21:00–13:59
  return h >= 14 && h < 21 ? "morning" : "night";
}

function formatCairoDt(iso?: string) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-GB", {
    timeZone: "Africa/Cairo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

function resolveBranchLabel(rawBranch: string, isAr: boolean): string {
  const key = rawBranch.trim();
  const mapped = BRANCH_NAMES_MAP[key] || BRANCH_NAMES_MAP[key.toLowerCase()];
  if (mapped) return isAr ? mapped.ar : mapped.en;
  return key || (isAr ? "فرع" : "Branch");
}

export function LiveShiftClosingsFeed({
  branchId,
  branchNameAr,
  hideSystemTotals = false,
  limit = 12,
}: LiveShiftClosingsFeedProps) {
  const { pick, money, n, lang } = useI18n();
  const isAr = lang === "ar";
  const [events, setEvents] = useState<ShiftClosingEvent[]>([]);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState<"all" | "shortage" | "surplus" | "balanced">("all");
  const seenIdsRef = useRef<Set<string>>(new Set());
  const initializedRef = useRef(false);

  const matchesScope = useCallback(
    (rawBr: string) => {
      if (!branchId) return true;
      const b = rawBr.trim().toLowerCase();
      const sel = branchId.trim().toLowerCase();
      const targetAr = (branchNameAr || "").replace("فرع ", "").split("—")[0]?.trim().toLowerCase() || "";
      if (!b) return false;
      return b === sel || b.includes(sel) || (targetAr.length >= 3 && b.includes(targetAr));
    },
    [branchId, branchNameAr]
  );

  const mapRow = useCallback(
    (row: any): ShiftClosingEvent | null => {
      const p = row?.payload || {};
      const rawBr = String(p.branch_id || "").trim();
      if (!matchesScope(rawBr)) return null;
      const action = String(row.action || "SHIFT_CLOSE_BALANCED") as ShiftClosingEvent["action"];
      const variance = Number(p.variance ?? 0);
      const closedAt = String(p.closed_at || row.created_at || "");
      return {
        id: String(row.id),
        shiftNumber: String(row.entity_id || p.shift_number || "—"),
        action,
        cashierName: String(row.actor_name || p.cashier_name || (isAr ? "كاشير" : "Cashier")),
        branchId: rawBr,
        branchLabel: resolveBranchLabel(rawBr, isAr),
        shiftPeriod: detectShiftPeriod(closedAt),
        variance,
        expectedCash: p.expected_cash !== undefined ? Number(p.expected_cash) : undefined,
        actualCash: p.actual_cash !== undefined ? Number(p.actual_cash) : undefined,
        totalSales: p.total_sales !== undefined ? Number(p.total_sales) : undefined,
        closedAt,
      };
    },
    [matchesScope, isAr]
  );

  const fetchClosings = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from("audit_log")
        .select("id, entity_id, action, actor_name, payload, created_at")
        .eq("entity", "pos_shifts")
        .in("action", ["SHIFT_CLOSE_SHORTAGE", "SHIFT_CLOSE_SURPLUS", "SHIFT_CLOSE_BALANCED"])
        .order("created_at", { ascending: false })
        .limit(60);

      if (!error && Array.isArray(data)) {
        const mapped = data
          .map(mapRow)
          .filter((x): x is ShiftClosingEvent => Boolean(x))
          .slice(0, limit);
        if (!initializedRef.current) {
          mapped.forEach((ev) => seenIdsRef.current.add(ev.id));
          initializedRef.current = true;
        }
        setEvents(mapped);
      }
    } finally {
      setLoading(false);
    }
  }, [mapRow, limit]);

  useEffect(() => {
    void fetchClosings();

    const channel = supabase
      .channel(`live_shift_closings_${branchId || "all"}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "audit_log",
          filter: "entity=eq.pos_shifts",
        },
        (payload: any) => {
          const newRow = payload?.new;
          if (!newRow) return;
          if (
            newRow.action !== "SHIFT_CLOSE_SHORTAGE" &&
            newRow.action !== "SHIFT_CLOSE_SURPLUS" &&
            newRow.action !== "SHIFT_CLOSE_BALANCED"
          ) {
            return;
          }
          const ev = mapRow(newRow);
          if (!ev) return;
          if (!seenIdsRef.current.has(ev.id)) {
            seenIdsRef.current.add(ev.id);
            const periodText =
              ev.shiftPeriod === "morning"
                ? pick("صباحية", "Morning")
                : pick("مسائية", "Night");
            const varText =
              ev.action === "SHIFT_CLOSE_SHORTAGE"
                ? pick(`عجز ${money(Math.abs(ev.variance))}`, `Shortage ${money(Math.abs(ev.variance))}`)
                : ev.action === "SHIFT_CLOSE_SURPLUS"
                ? pick(`زيادة (Over) ${money(Math.abs(ev.variance))}`, `Over ${money(Math.abs(ev.variance))}`)
                : pick("متطابقة", "Balanced");
            const msg = pick(
              `إغلاق وردية ${periodText} — ${ev.branchLabel} | الكاشير: ${ev.cashierName} (${varText})`,
              `${periodText} shift closed — ${ev.branchLabel} | ${ev.cashierName} (${varText})`
            );
            if (ev.action === "SHIFT_CLOSE_SHORTAGE") toast.error(msg, { duration: 10000 });
            else if (ev.action === "SHIFT_CLOSE_SURPLUS") toast.warning(msg, { duration: 9000 });
            else toast.success(msg, { duration: 6000 });
          }
          setEvents((prev) => [ev, ...prev.filter((x) => x.id !== ev.id)].slice(0, limit));
        }
      )
      .subscribe();

    return () => {
      try {
        void supabase.removeChannel(channel);
      } catch {}
    };
  }, [fetchClosings, branchId, mapRow, limit, pick, money]);

  const counts = useMemo(
    () => ({
      all: events.length,
      shortage: events.filter((e) => e.action === "SHIFT_CLOSE_SHORTAGE").length,
      surplus: events.filter((e) => e.action === "SHIFT_CLOSE_SURPLUS").length,
      balanced: events.filter((e) => e.action === "SHIFT_CLOSE_BALANCED").length,
    }),
    [events]
  );

  const visibleEvents = useMemo(() => {
    if (filter === "shortage") return events.filter((e) => e.action === "SHIFT_CLOSE_SHORTAGE");
    if (filter === "surplus") return events.filter((e) => e.action === "SHIFT_CLOSE_SURPLUS");
    if (filter === "balanced") return events.filter((e) => e.action === "SHIFT_CLOSE_BALANCED");
    return events;
  }, [events, filter]);

  return (
    <div className="surface-panel rounded-2xl border border-border/80 bg-card p-4 space-y-3 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="size-8 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <AlertTriangle className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-black text-foreground flex items-center gap-2">
              <span>
                {branchId
                  ? pick("إشعارات إغلاق الورديات (العجز / الزيادة)", "Shift Closing Alerts (Shortage / Over)")
                  : pick("متابعة إغلاق الورديات اللحظي — كل الفروع", "Live Shift Closings — All Branches")}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[11px] font-mono font-bold">
                {n(events.length)}
              </span>
            </h3>
            <p className="text-[11px] text-muted-foreground">
              {pick(
                "تحديث لحظي فور إغلاق أي وردية صباحية أو مسائية مع بيان العجز أو الزيادة (Over)",
                "Real-time alerts whenever a morning or night shift closes with shortage or over"
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div className="inline-flex items-center gap-1 rounded-lg bg-muted/60 p-0.5 text-[11px] font-bold">
            {[
              { id: "all" as const, label: pick("الكل", "All"), count: counts.all },
              { id: "shortage" as const, label: pick("عجز", "Shortage"), count: counts.shortage },
              { id: "surplus" as const, label: pick("زيادة Over", "Over"), count: counts.surplus },
              { id: "balanced" as const, label: pick("متطابقة", "Balanced"), count: counts.balanced },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-2 py-1 rounded-md cursor-pointer inline-flex items-center gap-1 transition-colors ${
                  filter === tab.id
                    ? "bg-card text-foreground shadow-2xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <span>{tab.label}</span>
                <span className="font-mono text-[10px]">{n(tab.count)}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => void fetchClosings()}
            className="h-7 px-2 rounded-lg border border-border hover:bg-muted text-muted-foreground cursor-pointer"
            title={pick("تحديث", "Refresh")}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {visibleEvents.length === 0 ? (
        <div className="py-6 text-center text-xs font-bold text-muted-foreground rounded-xl border border-dashed border-border/70">
          {pick("لا توجد إغلاقات ورديات مسجلة مطابقة للفلتر", "No shift closings match this filter")}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-border/70 text-muted-foreground font-bold">
                {!branchId && <th className="py-2 px-2 text-start">{pick("الفرع", "Branch")}</th>}
                <th className="py-2 px-2 text-start">{pick("الفترة", "Shift")}</th>
                <th className="py-2 px-2 text-start">{pick("رقم الوردية", "Shift #")}</th>
                <th className="py-2 px-2 text-start">{pick("الكاشير", "Cashier")}</th>
                <th className="py-2 px-2 text-start">{pick("النتيجة (عجز / Over)", "Variance")}</th>
                {!hideSystemTotals && (
                  <>
                    <th className="py-2 px-2 text-start">{pick("المتوقع", "Expected")}</th>
                    <th className="py-2 px-2 text-start">{pick("الفعلي", "Actual")}</th>
                  </>
                )}
                <th className="py-2 px-2 text-center">{pick("وقت الإغلاق", "Closed At")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {visibleEvents.map((ev) => {
                const isShort = ev.action === "SHIFT_CLOSE_SHORTAGE";
                const isOver = ev.action === "SHIFT_CLOSE_SURPLUS";
                return (
                  <tr key={ev.id} className="hover:bg-muted/30">
                    {!branchId && (
                      <td className="py-2 px-2 font-black text-foreground whitespace-nowrap">
                        {ev.branchLabel}
                      </td>
                    )}
                    <td className="py-2 px-2 whitespace-nowrap">
                      {ev.shiftPeriod === "morning" ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-800 dark:text-amber-300 text-[10px] font-bold">
                          <Sun className="w-3 h-3" />
                          {pick("صباحية", "Morning")}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-800 dark:text-indigo-300 text-[10px] font-bold">
                          <Moon className="w-3 h-3" />
                          {pick("مسائية", "Night")}
                        </span>
                      )}
                    </td>
                    <td className="py-2 px-2 font-mono font-bold text-primary whitespace-nowrap">
                      {ev.shiftNumber}
                    </td>
                    <td className="py-2 px-2 font-bold text-foreground whitespace-nowrap">
                      {ev.cashierName}
                    </td>
                    <td className="py-2 px-2 whitespace-nowrap">
                      {isShort ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30 font-mono text-[11px] font-black">
                          <ArrowDownCircle className="w-3.5 h-3.5" />
                          {pick("عجز:", "Shortage:")} -{money(Math.abs(ev.variance))}
                        </span>
                      ) : isOver ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30 font-mono text-[11px] font-black">
                          <ArrowUpCircle className="w-3.5 h-3.5" />
                          {pick("زيادة (Over):", "Over:")} +{money(Math.abs(ev.variance))}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-[11px] font-bold">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {pick("متطابقة", "Balanced")}
                        </span>
                      )}
                    </td>
                    {!hideSystemTotals && (
                      <>
                        <td className="py-2 px-2 font-mono text-muted-foreground whitespace-nowrap">
                          {ev.expectedCash !== undefined ? money(ev.expectedCash) : "—"}
                        </td>
                        <td className="py-2 px-2 font-mono font-bold text-foreground whitespace-nowrap">
                          {ev.actualCash !== undefined ? money(ev.actualCash) : "—"}
                        </td>
                      </>
                    )}
                    <td className="py-2 px-2 font-mono text-[11px] text-muted-foreground text-center whitespace-nowrap">
                      <span className="inline-flex items-center gap-1" dir="ltr">
                        <Clock className="w-3 h-3 opacity-70" />
                        {formatCairoDt(ev.closedAt)}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
