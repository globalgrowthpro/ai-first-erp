import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  Calendar,
  CalendarDays,
  CalendarRange,
  Clock,
  Layers,
  Lock,
  PlayCircle,
  RefreshCw,
  Store,
  Target,
  TrendingUp,
  Unlock,
  UserCheck,
  Users,
  Zap,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import { useAuthStore } from "@/lib/auth-store";
import { usePosOrdersStore } from "@/lib/pos-orders-store";
import {
  DEFAULT_OPERATING_WINDOW,
  getBusinessDateKey,
  isWithinBusinessWindow,
} from "@/lib/pos-business-day-store";

export const Route = createFileRoute("/branch-ops")({
  head: () => ({
    meta: [
      { title: "لوحة تحكم مدير الفرع (العمليات) — وزير الحلو" },
      {
        name: "description",
        content: "متابعة أداء الفرع، عدد الطلبات، الكاشيرات، والورديات بدون عرض أي بيانات مالية.",
      },
    ],
  }),
  component: BranchOpsDashboardPage,
});

interface BranchOption {
  uuid: string;
  id: string;
  ar: string;
  en: string;
}

interface ShiftRow {
  id: string;
  shiftNumber: string;
  branchId: string;
  cashierId: string;
  cashierName: string;
  openedAt: string;
  closedAt: string | null;
  status: "open" | "closed";
}

function addDays(ymd: string, delta: number): string {
  const d = new Date(`${ymd}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

function calcPctDelta(current: number, previous: number): number {
  if (previous === 0) return current > 0 ? 100 : 0;
  return ((current - previous) / previous) * 100;
}

function formatCairoShortTime(iso?: string | null, isAr = true): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "—";
  const raw = d.toLocaleTimeString("en-US", {
    timeZone: "Africa/Cairo",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
  return isAr ? raw.replace("AM", "ص").replace("PM", "م") : raw;
}

export interface BranchOpsDashboardProps {
  branchId?: string;
  onNavigateTab?: (tab: "overview" | "orders" | "shifts" | "daily_closing") => void;
}

export function BranchOpsDashboardPage({ branchId: propBranchId, onNavigateTab }: BranchOpsDashboardProps = {}) {
  const { pick, n, lang } = useI18n();
  const isAr = lang === "ar";
  const { currentUser } = useAuthStore();
  const isAdmin = currentUser.role === "admin" || currentUser.role === "superadmin";
  const { orders, refreshing, refresh: refreshOrders } = usePosOrdersStore();

  const [branches, setBranches] = useState<BranchOption[]>([]);
  const [selectedBranchId, setSelectedBranchId] = useState<string>(() => {
    if (propBranchId && propBranchId !== "all") return propBranchId;
    if (currentUser.branch && currentUser.branch !== "all") return currentUser.branch;
    return "";
  });

  useEffect(() => {
    if (propBranchId && propBranchId !== "all") {
      setSelectedBranchId(propBranchId);
    } else if (!isAdmin && currentUser.branch && currentUser.branch !== "all") {
      setSelectedBranchId(currentUser.branch);
    }
  }, [propBranchId, isAdmin, currentUser.branch]);
  const [dbUsers, setDbUsers] = useState<
    Array<{ id: string; nameAr: string; nameEn: string; branch: string }>
  >([]);
  const [shifts, setShifts] = useState<ShiftRow[]>([]);
  const [loadingShifts, setLoadingShifts] = useState(false);

  const selectedBranchInfo = useMemo<BranchOption>(() => {
    const sel = selectedBranchId.trim().toLowerCase();
    const matched = branches.find(
      (b) =>
        b.id.toLowerCase() === sel ||
        b.uuid.toLowerCase() === sel ||
        b.ar.toLowerCase() === sel ||
        b.en.toLowerCase() === sel
    );
    return (
      matched || {
        uuid: selectedBranchId,
        id: selectedBranchId,
        ar: selectedBranchId,
        en: selectedBranchId,
      }
    );
  }, [branches, selectedBranchId]);

  const fetchBranchesAndUsers = useCallback(async () => {
    try {
      const [{ data: brData }, { data: profData }] = await Promise.all([
        supabase
          .from("branches")
          .select("id, code, name_ar, name_en, is_active")
          .eq("is_active", true)
          .order("created_at", { ascending: true }),
        supabase
          .from("profiles")
          .select("id, email, full_name_ar, full_name_en, branch, is_active")
          .eq("is_active", true),
      ]);
      if (Array.isArray(brData) && brData.length > 0) {
        const mapped = brData.map((b: any) => ({
          uuid: String(b.id),
          id: String(b.code || b.id).toLowerCase(),
          ar: String(b.name_ar || b.code || "فرع").trim(),
          en: String(b.name_en || b.code || "Branch").trim(),
        }));
        setBranches(mapped);

        if (propBranchId && propBranchId !== "all") {
          const pb = propBranchId.trim().toLowerCase();
          const mine = mapped.find(
            (b) => b.id === pb || b.uuid.toLowerCase() === pb || b.ar.toLowerCase().includes(pb)
          );
          setSelectedBranchId(mine ? mine.id : propBranchId);
        } else if (!isAdmin) {
          let rawUserBranch = currentUser.branch || "";
          if (!rawUserBranch && Array.isArray(profData)) {
            const matchedProf = (profData as any[]).find(
              (p) =>
                (currentUser.id && String(p.id) === currentUser.id) ||
                (currentUser.email && String(p.email || "").toLowerCase() === currentUser.email.toLowerCase())
            );
            if (matchedProf?.branch) rawUserBranch = String(matchedProf.branch);
          }
          if (rawUserBranch && rawUserBranch !== "all") {
            const ub = rawUserBranch.trim().toLowerCase();
            const mine = mapped.find(
              (b) =>
                b.id === ub ||
                b.uuid.toLowerCase() === ub ||
                b.ar.toLowerCase().includes(ub) ||
                ub.includes(b.id)
            );
            setSelectedBranchId(mine ? mine.id : rawUserBranch);
          }
        } else if (!selectedBranchId && mapped[0]) {
          setSelectedBranchId(mapped[0].id);
        }
      }
      if (Array.isArray(profData)) {
        setDbUsers(
          profData.map((p: any) => ({
            id: String(p.id),
            nameAr: String(p.full_name_ar || p.full_name_en || "").trim(),
            nameEn: String(p.full_name_en || p.full_name_ar || "").trim(),
            branch: String(p.branch || "").trim(),
          }))
        );
      }
    } catch {}
  }, [isAdmin, currentUser.branch]);

  const fetchShifts = useCallback(async () => {
    setLoadingShifts(true);
    try {
      const ids = Array.from(
        new Set(
          [
            selectedBranchId,
            selectedBranchInfo.id,
            selectedBranchInfo.uuid,
            selectedBranchInfo.ar,
            selectedBranchInfo.en,
          ]
            .map((x) => String(x || "").trim())
            .filter(Boolean)
        )
      );
      const orFilter = ids.map((v) => `branch_id.eq."${v.replace(/"/g, "")}"`).join(",");

      const [{ data: brShifts }, { data: openData }] = await Promise.all([
        orFilter
          ? supabase
              .from("pos_shifts")
              .select("id, shift_number, branch_id, cashier_id, cashier_name, opened_at, closed_at, status, created_at")
              .or(orFilter)
              .order("opened_at", { ascending: false })
              .limit(100)
          : supabase
              .from("pos_shifts")
              .select("id, shift_number, branch_id, cashier_id, cashier_name, opened_at, closed_at, status, created_at")
              .order("opened_at", { ascending: false })
              .limit(100),
        supabase
          .from("pos_shifts")
          .select("id, shift_number, branch_id, cashier_id, cashier_name, opened_at, closed_at, status, created_at")
          .eq("status", "open")
          .order("opened_at", { ascending: false })
          .limit(300),
      ]);

      const selLower = selectedBranchId.trim().toLowerCase();
      const codeLower = selectedBranchInfo.id.trim().toLowerCase();
      const uuidLower = selectedBranchInfo.uuid.trim().toLowerCase();
      const targetAr = selectedBranchInfo.ar.replace("فرع ", "").split("—")[0]?.trim().toLowerCase() || "";

      const map = new Map<string, ShiftRow>();
      for (const r of [...(brShifts || []), ...(openData || [])] as any[]) {
        const rb = String(r.branch_id || "").trim().toLowerCase();
        const matches =
          rb === selLower ||
          (codeLower && rb === codeLower) ||
          (uuidLower && rb === uuidLower) ||
          (targetAr.length >= 3 && rb.includes(targetAr));
        if (!matches) continue;
        map.set(String(r.id), {
          id: String(r.id),
          shiftNumber: String(r.shift_number || r.id),
          branchId: String(r.branch_id || ""),
          cashierId: String(r.cashier_id || ""),
          cashierName: String(r.cashier_name || "كاشير"),
          openedAt: r.opened_at || r.created_at || new Date().toISOString(),
          closedAt: r.closed_at || null,
          status: r.status === "closed" ? "closed" : "open",
        });
      }
      setShifts(
        Array.from(map.values()).sort(
          (a, b) => new Date(b.openedAt).getTime() - new Date(a.openedAt).getTime()
        )
      );
    } finally {
      setLoadingShifts(false);
    }
  }, [selectedBranchId, selectedBranchInfo]);

  useEffect(() => {
    fetchBranchesAndUsers();
  }, [fetchBranchesAndUsers]);

  useEffect(() => {
    fetchShifts();
  }, [fetchShifts]);

  // Filter non-cancelled orders for this branch (NO financial fields used)
  const branchOrders = useMemo(() => {
    const selLower = selectedBranchId.trim().toLowerCase();
    const codeLower = selectedBranchInfo.id.trim().toLowerCase();
    const uuidLower = selectedBranchInfo.uuid.trim().toLowerCase();
    const arNorm = selectedBranchInfo.ar.trim().toLowerCase();
    const enNorm = selectedBranchInfo.en.trim().toLowerCase();
    const targetAr = arNorm.replace("فرع ", "").split("—")[0]?.trim() || "";
    const targetEn = enNorm.replace(" branch", "").split("—")[0]?.trim() || "";

    return (orders || []).filter((o) => {
      if (o.status === "cancelled") return false;
      const bId = (o.branchId || "").trim().toLowerCase();
      const oAr = (o.branchName?.ar || "").trim().toLowerCase();
      const oEn = (o.branchName?.en || "").trim().toLowerCase();
      if (bId && (bId === selLower || bId === codeLower || bId === uuidLower)) return true;
      if (oAr && (oAr === arNorm || (targetAr.length >= 3 && oAr.includes(targetAr)))) return true;
      if (oEn && (oEn === enNorm || (targetEn.length >= 3 && oEn.includes(targetEn)))) return true;
      return false;
    });
  }, [orders, selectedBranchId, selectedBranchInfo]);

  const todayKey = useMemo(() => getBusinessDateKey(new Date(), DEFAULT_OPERATING_WINDOW), []);
  const yesterdayKey = useMemo(() => addDays(todayKey, -1), [todayKey]);
  const dayBeforeKey = useMemo(() => addDays(todayKey, -2), [todayKey]);

  const countInRange = useCallback(
    (startDay: string, endDay: string) =>
      branchOrders.filter((o) =>
        isWithinBusinessWindow(
          o.createdAt,
          startDay,
          endDay,
          DEFAULT_OPERATING_WINDOW.opensAt,
          DEFAULT_OPERATING_WINDOW.closesAt
        )
      ).length,
    [branchOrders]
  );

  // Order-count KPIs & comparisons (ZERO money)
  const stats = useMemo(() => {
    const totalAll = branchOrders.length;
    const today = countInRange(todayKey, todayKey);
    const yesterday = countInRange(yesterdayKey, yesterdayKey);
    const dayBefore = countInRange(dayBeforeKey, dayBeforeKey);
    const last7 = countInRange(addDays(todayKey, -6), todayKey);
    const prev7 = countInRange(addDays(todayKey, -13), addDays(todayKey, -7));

    const monthStart = `${todayKey.slice(0, 7)}-01`;
    const thisMonth = countInRange(monthStart, todayKey);

    const prevMonthEnd = addDays(monthStart, -1);
    const prevMonthStart = `${prevMonthEnd.slice(0, 7)}-01`;
    const prevMonth = countInRange(prevMonthStart, prevMonthEnd);

    return {
      totalAll,
      today,
      yesterday,
      last7,
      thisMonth,
      todayVsYesterdayPct: calcPctDelta(today, yesterday),
      yesterdayVsBeforePct: calcPctDelta(yesterday, dayBefore),
      last7VsPrev7Pct: calcPctDelta(last7, prev7),
      monthVsPrevPct: calcPctDelta(thisMonth, prevMonth),
    };
  }, [branchOrders.length, countInRange, todayKey, yesterdayKey, dayBeforeKey]);

  // 7-day order count trend chart
  const trendData = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const day = addDays(todayKey, i - 6);
      const [, m, d] = day.split("-");
      return {
        date: `${d}/${m}`,
        orders: countInRange(day, day),
      };
    });
  }, [todayKey, countInRange]);

  // Cashiers (online on open shift vs offline)
  const cashiersSummary = useMemo(() => {
    const selLower = selectedBranchId.trim().toLowerCase();
    const codeLower = selectedBranchInfo.id.trim().toLowerCase();
    const uuidLower = selectedBranchInfo.uuid.trim().toLowerCase();
    const targetAr = selectedBranchInfo.ar.replace("فرع ", "").split("—")[0]?.trim().toLowerCase() || "";
    const norm = (s: string) => s.replace(/^كاشير\s+/, "").replace(/\s*\(\d+\)\s*$/, "").trim();

    const openShiftsList = shifts.filter((s) => s.status === "open");
    const staffMap = new Map<string, { name: string; online: boolean }>();

    for (const u of dbUsers) {
      const ub = u.branch.toLowerCase();
      const matches =
        ub === selLower ||
        (codeLower && ub === codeLower) ||
        (uuidLower && ub === uuidLower) ||
        (targetAr.length >= 3 && ub.includes(targetAr));
      if (!matches) continue;
      const name = (isAr ? u.nameAr || u.nameEn : u.nameEn || u.nameAr).trim();
      if (!name) continue;
      const core = norm(name);
      const online = openShiftsList.some(
        (s) => s.cashierId === u.id || (core && norm(s.cashierName).includes(core))
      );
      staffMap.set(u.id, { name, online });
    }

    for (const s of shifts) {
      const core = norm(s.cashierName);
      const exists = Array.from(staffMap.values()).some(
        (x) => norm(x.name).includes(core) || core.includes(norm(x.name))
      );
      if (!exists) {
        staffMap.set(s.cashierId || s.cashierName, {
          name: s.cashierName,
          online: s.status === "open",
        });
      }
    }

    const list = Array.from(staffMap.values());
    const onlineCount = list.filter((x) => x.online).length;
    const offlineCount = Math.max(0, list.length - onlineCount);
    return { total: list.length, onlineCount, offlineCount };
  }, [dbUsers, shifts, selectedBranchId, selectedBranchInfo, isAr]);

  // Shifts open/closed counts
  const openShiftsCount = useMemo(() => shifts.filter((s) => s.status === "open").length, [shifts]);
  const closedShiftsCount = useMemo(() => shifts.filter((s) => s.status === "closed").length, [shifts]);

  // Today's cashier leaderboard (ORDER COUNT ONLY — ZERO money)
  const todayCashierLeaderboard = useMemo(() => {
    const todayList = branchOrders.filter((o) =>
      isWithinBusinessWindow(
        o.createdAt,
        todayKey,
        todayKey,
        DEFAULT_OPERATING_WINDOW.opensAt,
        DEFAULT_OPERATING_WINDOW.closesAt
      )
    );
    const map = new Map<string, number>();
    for (const o of todayList) {
      const name = (o.cashierName || pick("كاشير", "Cashier")).trim();
      map.set(name, (map.get(name) || 0) + 1);
    }
    return Array.from(map.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);
  }, [branchOrders, todayKey, pick]);

  const recentShifts = useMemo(() => shifts.slice(0, 5), [shifts]);

  const renderDeltaBadge = (pct: number, subtitle: string) => {
    const isUp = pct >= 0;
    return (
      <div
        className={`flex-1 rounded-2xl border px-3 py-2.5 flex flex-col items-center justify-center text-center ${
          isUp
            ? "border-emerald-200/80 bg-emerald-50/75 text-emerald-700 dark:border-emerald-800/50 dark:bg-emerald-950/30 dark:text-emerald-300"
            : "border-rose-200/80 bg-rose-50/75 text-rose-700 dark:border-rose-800/50 dark:bg-rose-950/30 dark:text-rose-300"
        }`}
      >
        <div className="inline-flex items-center gap-1 font-mono text-sm sm:text-base font-black" dir="ltr">
          {isUp ? <ArrowUpRight className="w-4 h-4" /> : <ArrowDownRight className="w-4 h-4" />}
          <span>{isUp ? `+${pct.toFixed(1)}%` : `${pct.toFixed(1)}%`}</span>
        </div>
        <span className="text-[11px] font-bold opacity-85 mt-0.5">{subtitle}</span>
      </div>
    );
  };

  return (
    <div className="space-y-4 pb-10">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="size-11 rounded-2xl bg-primary text-primary-foreground shadow-sm flex items-center justify-center shrink-0">
            <Store className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-foreground">
              {pick("لوحة تحكم مدير الفرع", "Branch Manager Operations")}
            </h1>
            <p className="text-xs text-muted-foreground">
              {pick(
                "متابعة أداء الفرع، أعداد الطلبات، الكاشيرات، والورديات",
                "Track branch performance, order counts, cashiers, and shifts"
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && branches.length > 0 ? (
            <div className="relative">
              <Store className="w-3.5 h-3.5 text-primary absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                value={selectedBranchId}
                onChange={(e) => setSelectedBranchId(e.target.value)}
                className="h-9 ps-9 pe-7 rounded-xl border border-border bg-card text-xs font-black text-foreground outline-none focus:border-primary cursor-pointer"
              >
                {branches.map((b) => (
                  <option key={b.uuid} value={b.id}>
                    {pick(b.ar, b.en)}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="h-9 px-3 rounded-xl border border-border bg-card inline-flex items-center gap-2 text-xs font-black text-foreground">
              <Store className="w-3.5 h-3.5 text-primary" />
              <span>{pick(selectedBranchInfo.ar, selectedBranchInfo.en)}</span>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              void refreshOrders();
              void fetchShifts();
            }}
            disabled={refreshing || loadingShifts}
            className="h-9 px-3 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-black inline-flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing || loadingShifts ? "animate-spin" : ""}`} />
            <span>{pick("تحديث", "Refresh")}</span>
          </button>
        </div>
      </div>

      {/* Row 1: 5 Order-Count KPI Cards (NO MONEY) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {[
          {
            key: "all",
            title: pick("إجمالي الطلبات", "Total Orders"),
            value: n(stats.totalAll),
            sub: pick("منذ بداية التشغيل", "All time"),
            cardCls: "border-blue-200/80 bg-gradient-to-br from-blue-50/90 via-white to-blue-100/60 dark:border-blue-800/50 dark:from-blue-950/30 dark:via-card dark:to-blue-900/20",
            titleCls: "text-blue-700 dark:text-blue-300",
            iconCls: "bg-blue-100/90 text-blue-600 dark:bg-blue-900/40 dark:text-blue-300",
            wave: "#60a5fa",
            Icon: Layers,
          },
          {
            key: "today",
            title: pick("اليوم", "Today"),
            value: n(stats.today),
            sub: pick("إجمالي الطلبات", "Total orders"),
            cardCls: "border-amber-200/80 bg-gradient-to-br from-amber-50/90 via-white to-amber-100/60 dark:border-amber-800/50 dark:from-amber-950/30 dark:via-card dark:to-amber-900/20",
            titleCls: "text-amber-700 dark:text-amber-300",
            iconCls: "bg-amber-100/90 text-amber-600 dark:bg-amber-900/40 dark:text-amber-300",
            wave: "#fbbf24",
            Icon: Calendar,
          },
          {
            key: "yesterday",
            title: pick("أمس", "Yesterday"),
            value: n(stats.yesterday),
            sub: pick("إجمالي الطلبات", "Total orders"),
            cardCls: "border-emerald-200/80 bg-gradient-to-br from-emerald-50/90 via-white to-emerald-100/60 dark:border-emerald-800/50 dark:from-emerald-950/30 dark:via-card dark:to-emerald-900/20",
            titleCls: "text-emerald-700 dark:text-emerald-300",
            iconCls: "bg-emerald-100/90 text-emerald-600 dark:bg-emerald-900/40 dark:text-emerald-300",
            wave: "#34d399",
            Icon: CalendarDays,
          },
          {
            key: "last7",
            title: pick("آخر 7 أيام", "Last 7 Days"),
            value: n(stats.last7),
            sub: pick("إجمالي الطلبات", "Total orders"),
            cardCls: "border-sky-200/80 bg-gradient-to-br from-sky-50/90 via-white to-sky-100/60 dark:border-sky-800/50 dark:from-sky-950/30 dark:via-card dark:to-sky-900/20",
            titleCls: "text-sky-700 dark:text-sky-300",
            iconCls: "bg-sky-100/90 text-sky-600 dark:bg-sky-900/40 dark:text-sky-300",
            wave: "#38bdf8",
            Icon: CalendarRange,
          },
          {
            key: "month",
            title: pick("هذا الشهر", "This Month"),
            value: n(stats.thisMonth),
            sub: pick("إجمالي الطلبات", "Total orders"),
            cardCls: "border-purple-200/80 bg-gradient-to-br from-purple-50/90 via-white to-purple-100/60 dark:border-purple-800/50 dark:from-purple-950/30 dark:via-card dark:to-purple-900/20",
            titleCls: "text-purple-700 dark:text-purple-300",
            iconCls: "bg-purple-100/90 text-purple-600 dark:bg-purple-900/40 dark:text-purple-300",
            wave: "#c084fc",
            Icon: CalendarDays,
          },
        ].map((kpi) => {
          const Icon = kpi.Icon;
          return (
            <div
              key={kpi.key}
              className={`relative overflow-hidden rounded-2xl border p-3.5 shadow-xs ${kpi.cardCls}`}
            >
              <div className="flex items-start justify-between gap-2 relative z-10">
                <div className="min-w-0">
                  <div className={`text-xs font-black truncate ${kpi.titleCls}`}>{kpi.title}</div>
                  <div className="mt-1.5 font-mono text-2xl sm:text-3xl font-black text-foreground leading-none">
                    {kpi.value}
                  </div>
                  <div className="mt-1.5 text-[11px] font-bold text-muted-foreground">{kpi.sub}</div>
                </div>
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${kpi.iconCls}`}>
                  <Icon className="w-5 h-5" />
                </div>
              </div>
              <svg
                viewBox="0 0 120 44"
                fill="none"
                aria-hidden="true"
                className="pointer-events-none absolute bottom-0 end-0 w-28 h-10 opacity-65"
              >
                <path
                  d="M0 44 C 35 40, 52 18, 82 16 C 102 14, 112 5, 120 0 L 120 44 Z"
                  fill={kpi.wave}
                  fillOpacity="0.32"
                />
              </svg>
            </div>
          );
        })}
      </div>

      {/* Row 2: Cashiers + Shifts + Orders Trend */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Cashiers (3 cols) */}
        <div className="lg:col-span-3 rounded-2xl border border-border/80 bg-card p-4 shadow-xs flex flex-col justify-between gap-3">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-primary" />
            <h3 className="text-sm font-black text-foreground">{pick("الكاشيرات", "Cashiers")}</h3>
          </div>

          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="font-mono text-3xl font-black text-foreground leading-none">
                {n(cashiersSummary.total)}
              </div>
              <div className="text-[11px] font-bold text-muted-foreground mt-1">
                {pick("إجمالي الكاشيرات", "Total cashiers")}
              </div>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <UserCheck className="w-6 h-6" />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-800/50 px-2.5 py-2 text-center text-[11px] font-black text-emerald-700 dark:text-emerald-300">
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                {pick("متصل الآن", "Online")} {n(cashiersSummary.onlineCount)}
              </span>
            </div>
            <div className="rounded-xl bg-muted/60 border border-border/70 px-2.5 py-2 text-center text-[11px] font-black text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-slate-400" />
                {pick("غير متصل", "Offline")} {n(cashiersSummary.offlineCount)}
              </span>
            </div>
          </div>
        </div>

        {/* Shifts (4 cols) */}
        <div className="lg:col-span-4 rounded-2xl border border-border/80 bg-card p-4 shadow-xs flex flex-col justify-between gap-3">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-primary" />
            <h3 className="text-sm font-black text-foreground">{pick("الورديات", "Shifts")}</h3>
          </div>

          <div className="grid grid-cols-2 gap-3 flex-1">
            <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/70 dark:border-emerald-800/50 dark:bg-emerald-950/30 p-3 flex flex-col items-center justify-center text-center gap-1">
              <div className="inline-flex items-center gap-1 text-xs font-black text-emerald-700 dark:text-emerald-300">
                <Unlock className="w-3.5 h-3.5" />
                <span>{pick("الورديات المفتوحة", "Open Shifts")}</span>
              </div>
              <div className="font-mono text-3xl font-black text-foreground mt-1">
                {n(openShiftsCount)}
              </div>
            </div>

            <div className="rounded-2xl border border-rose-200/80 bg-rose-50/70 dark:border-rose-800/50 dark:bg-rose-950/30 p-3 flex flex-col items-center justify-center text-center gap-1">
              <div className="inline-flex items-center gap-1 text-xs font-black text-rose-700 dark:text-rose-300">
                <Lock className="w-3.5 h-3.5" />
                <span>{pick("الورديات المغلقة", "Closed Shifts")}</span>
              </div>
              <div className="font-mono text-3xl font-black text-foreground mt-1">
                {n(closedShiftsCount)}
              </div>
            </div>
          </div>
        </div>

        {/* Orders Trend AreaChart (5 cols) */}
        <div className="lg:col-span-5 rounded-2xl border border-border/80 bg-card p-4 shadow-xs flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-primary" />
              <h3 className="text-sm font-black text-foreground">
                {pick("اتجاه الطلبات", "Orders Trend")}
              </h3>
            </div>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-primary/10 text-primary">
              {pick("آخر 7 أيام", "Last 7 days")}
            </span>
          </div>

          <div className="h-36 w-full flex-1" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trendData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="opsOrdersGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#e11d48" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#e11d48" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" opacity={0.5} />
                <XAxis
                  dataKey="date"
                  tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
                  tickLine={false}
                  axisLine={false}
                  allowDecimals={false}
                />
                <Tooltip
                  formatter={(val: any) => [
                    `${n(Number(val) || 0)} ${pick("طلب", "orders")}`,
                    pick("عدد الطلبات", "Orders"),
                  ]}
                  contentStyle={{
                    borderRadius: "12px",
                    border: "1px solid hsl(var(--border))",
                    backgroundColor: "hsl(var(--card))",
                    fontSize: "11px",
                    fontWeight: 700,
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="orders"
                  stroke="#e11d48"
                  strokeWidth={2.5}
                  fill="url(#opsOrdersGrad)"
                  dot={{ r: 3, fill: "#e11d48", strokeWidth: 0 }}
                  activeDot={{ r: 5, fill: "#e11d48", stroke: "#fff", strokeWidth: 2 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Row 3: Performance Indicators Strip */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 rounded-2xl border border-border/80 bg-card p-3.5 shadow-xs flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 shrink-0">
            <Target className="w-4 h-4 text-primary" />
            <span className="text-sm font-black text-foreground">
              {pick("مؤشرات الأداء", "Performance")}
            </span>
          </div>
          <div className="flex-1 flex items-center gap-2.5 min-w-[200px]">
            {renderDeltaBadge(stats.yesterdayVsBeforePct, pick("أمس", "Yesterday"))}
            {renderDeltaBadge(stats.last7VsPrev7Pct, pick("آخر 7 أيام", "Last 7 days"))}
          </div>
        </div>

        <div className="lg:col-span-7 rounded-2xl border border-border/80 bg-card p-3.5 shadow-xs flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 shrink-0">
            <TrendingUp className="w-4 h-4 text-primary" />
            <span className="text-sm font-black text-foreground">
              {pick("تغير الأداء", "Performance Change")}
            </span>
          </div>
          <div className="flex-1 flex items-center gap-2.5 min-w-[240px]">
            {renderDeltaBadge(stats.todayVsYesterdayPct, pick("مقارنة بالأمس", "vs Yesterday"))}
            {renderDeltaBadge(stats.monthVsPrevPct, pick("مقارنة بالشهر السابق", "vs Last Month"))}
          </div>
        </div>
      </div>

      {/* Row 4: Quick Actions + Cashier Orders Today + Recent Shifts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Quick Actions (3 cols) */}
        <div className="lg:col-span-3 rounded-2xl border border-border/80 bg-card p-4 shadow-xs flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <Zap className="w-4 h-4 text-primary" />
            <h3 className="text-sm font-black text-foreground">
              {pick("إجراءات سريعة", "Quick Actions")}
            </h3>
          </div>
          <div className="grid grid-cols-2 gap-2.5 flex-1">
            {[
              {
                label: pick("فتح وردية جديدة", "Open Shift"),
                cls: "bg-sky-50/90 hover:bg-sky-100/90 border-sky-200/80 text-sky-800 dark:bg-sky-950/30 dark:border-sky-800/50 dark:text-sky-200",
                Icon: PlayCircle,
                tab: "shifts" as const,
                to: "/branch-manager?tab=shifts",
              },
              {
                label: pick("تقفيل اليومية (جرد)", "Daily Closing"),
                cls: "bg-purple-50/90 hover:bg-purple-100/90 border-purple-200/80 text-purple-800 dark:bg-purple-950/30 dark:border-purple-800/50 dark:text-purple-200",
                Icon: Layers,
                tab: "daily_closing" as const,
                to: "/branch-manager?tab=daily_closing",
              },
              {
                label: pick("سجل الورديات", "Shifts Log"),
                cls: "bg-amber-50/90 hover:bg-amber-100/90 border-amber-200/80 text-amber-800 dark:bg-amber-950/30 dark:border-amber-800/50 dark:text-amber-200",
                Icon: Clock,
                tab: "shifts" as const,
                to: "/branch-manager?tab=shifts",
              },
              {
                label: pick("قائمة الطلبات", "Orders List"),
                cls: "bg-rose-50/90 hover:bg-rose-100/90 border-rose-200/80 text-rose-800 dark:bg-rose-950/30 dark:border-rose-800/50 dark:text-rose-200",
                Icon: BarChart3,
                tab: "orders" as const,
                to: "/branch-manager?tab=orders",
              },
            ].map((act) => {
              const Icon = act.Icon;
              if (onNavigateTab) {
                return (
                  <button
                    key={act.label}
                    type="button"
                    onClick={() => onNavigateTab(act.tab)}
                    className={`flex flex-col items-center justify-center gap-2 rounded-2xl border p-3 text-center transition-all hover:shadow-sm cursor-pointer ${act.cls}`}
                  >
                    <Icon className="w-5 h-5" />
                    <span className="text-[11px] font-black leading-snug">{act.label}</span>
                  </button>
                );
              }
              return (
                <Link
                  key={act.label}
                  to={act.to as any}
                  className={`flex flex-col items-center justify-center gap-2 rounded-2xl border p-3 text-center transition-all hover:shadow-sm ${act.cls}`}
                >
                  <Icon className="w-5 h-5" />
                  <span className="text-[11px] font-black leading-snug">{act.label}</span>
                </Link>
              );
            })}
          </div>
        </div>

        {/* Cashier Performance Today (4 cols — COUNT ONLY, NO MONEY) */}
        <div className="lg:col-span-4 rounded-2xl border border-border/80 bg-card p-4 shadow-xs">
          <div className="flex items-center gap-2 mb-3">
            <Users className="w-4 h-4 text-primary" />
            <h3 className="text-sm font-black text-foreground">
              {pick("أداء الكاشيرات اليوم", "Cashier Activity Today")}
            </h3>
          </div>
          {todayCashierLeaderboard.length === 0 ? (
            <div className="py-8 text-center text-xs text-muted-foreground">
              {pick("لا توجد طلبات مسجلة اليوم", "No orders recorded today")}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border/70 text-muted-foreground font-bold">
                    <th className="py-2 px-2 text-start">{pick("الكاشير", "Cashier")}</th>
                    <th className="py-2 px-2 text-end">{pick("عدد الطلبات", "Orders")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {todayCashierLeaderboard.map((c) => (
                    <tr key={c.name} className="hover:bg-muted/30">
                      <td className="py-2.5 px-2 font-bold text-foreground flex items-center gap-2">
                        <span className="w-6 h-6 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0">
                          <UserCheck className="w-3.5 h-3.5" />
                        </span>
                        <span className="truncate max-w-[170px]">{c.name}</span>
                      </td>
                      <td className="py-2.5 px-2 text-end font-mono font-black text-foreground">
                        {n(c.count)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Recent Shifts Status (5 cols — STATUS & TIME ONLY, NO MONEY) */}
        <div className="lg:col-span-5 rounded-2xl border border-border/80 bg-card p-4 shadow-xs">
          <div className="flex items-center gap-2 mb-3">
            <Clock className="w-4 h-4 text-primary" />
            <h3 className="text-sm font-black text-foreground">
              {pick("حالة الورديات الأخيرة", "Recent Shifts Status")}
            </h3>
          </div>
          {recentShifts.length === 0 ? (
            <div className="py-8 text-center text-xs text-muted-foreground">
              {pick("لا توجد ورديات مسجلة لهذا الفرع", "No shifts recorded for this branch")}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border/70 text-muted-foreground font-bold">
                    <th className="py-2 px-2 text-start">{pick("رقم الوردية", "Shift #")}</th>
                    <th className="py-2 px-2 text-start">{pick("وقت الفتح", "Opened")}</th>
                    <th className="py-2 px-2 text-start">{pick("وقت الإغلاق", "Closed")}</th>
                    <th className="py-2 px-2 text-start">{pick("الحالة", "Status")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {recentShifts.map((sh) => (
                    <tr key={sh.id} className="hover:bg-muted/30">
                      <td className="py-2.5 px-2 font-mono font-black text-foreground whitespace-nowrap">
                        {sh.shiftNumber}
                      </td>
                      <td className="py-2.5 px-2 font-mono text-muted-foreground whitespace-nowrap">
                        {formatCairoShortTime(sh.openedAt, isAr)}
                      </td>
                      <td className="py-2.5 px-2 font-mono text-muted-foreground whitespace-nowrap">
                        {sh.closedAt ? formatCairoShortTime(sh.closedAt, isAr) : "—"}
                      </td>
                      <td className="py-2.5 px-2 whitespace-nowrap">
                        {sh.status === "open" ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-sky-50 text-sky-700 border border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800/60">
                            <Unlock className="w-3 h-3" />
                            {pick("مفتوحة", "Open")}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60">
                            <Lock className="w-3 h-3" />
                            {pick("مغلقة", "Closed")}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
