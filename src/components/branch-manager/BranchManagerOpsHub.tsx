import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Banknote,
  CalendarDays,
  CheckCircle2,
  Clock,
  LayoutGrid,
  Lock,
  Minus,
  Plus,
  Printer,
  Receipt,
  RefreshCw,
  Search,
  ShoppingBag,
  Trash2,
  Unlock,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import { useAuthStore } from "@/lib/auth-store";
import { EXPENSE_CATEGORIES, useBranchExpensesStore } from "@/lib/branch-expenses-store";
import { PAYMENT_METHOD_NAMES_MAP, type AdminPosOrder } from "@/lib/pos-orders-store";
import { DEFAULT_OPERATING_WINDOW, getBusinessDateKey } from "@/lib/pos-business-day-store";
import { BranchOpsDashboardPage } from "@/routes/branch-ops";
import { BranchMonthlyOrdersCalendar } from "@/components/branch-manager/BranchMonthlyOrdersCalendar";
import { LiveShiftClosingsFeed } from "@/components/reports/LiveShiftClosingsFeed";

type OpsTab = "overview" | "orders" | "calendar" | "shifts" | "daily_closing";

interface ShiftRowLike {
  id: string;
  shiftNumber: string;
  branchId: string;
  cashierId: string;
  cashierName: string;
  openedAt: string;
  closedAt?: string | null;
  ordersCount: number;
  status: "open" | "closed";
  notes?: string | null;
}

interface BranchManagerOpsHubProps {
  branchId: string;
  branchNameAr: string;
  branchNameEn: string;
  branchOrders: AdminPosOrder[];
  todayBranchOrders: AdminPosOrder[];
  shifts: ShiftRowLike[];
  onRefresh: () => void;
  onOpenNewShift: () => void;
  onRequestCloseShift: (shift: any) => void;
}

const DENOMINATIONS = [200, 100, 50, 20, 10, 5, 1] as const;

export function BranchManagerOpsHub({
  branchId,
  branchNameAr,
  branchNameEn,
  branchOrders,
  todayBranchOrders,
  shifts,
  onRefresh,
  onOpenNewShift,
  onRequestCloseShift,
}: BranchManagerOpsHubProps) {
  const { pick, n, lang } = useI18n();
  const isAr = lang === "ar";
  const { currentUser } = useAuthStore();
  const { expenses: allBranchExpenses, addExpense, deleteExpense } = useBranchExpensesStore();
  const [newExpTitle, setNewExpTitle] = useState("");
  const [newExpCategory, setNewExpCategory] = useState(EXPENSE_CATEGORIES[0]?.id || "utilities");
  const [newExpAmount, setNewExpAmount] = useState("");
  const [addingExp, setAddingExp] = useState(false);
  const [activeTab, setActiveTab] = useState<OpsTab>(() => {
    if (typeof window !== "undefined") {
      const t = new URLSearchParams(window.location.search).get("tab");
      if (t === "orders" || t === "calendar" || t === "shifts" || t === "daily_closing" || t === "overview") {
        return t;
      }
    }
    return "overview";
  });

  const handleSelectTab = (tab: OpsTab) => {
    setActiveTab(tab);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (tab === "overview") url.searchParams.delete("tab");
      else url.searchParams.set("tab", tab);
      window.history.replaceState({}, "", url.toString());
    }
  };

  // Orders list filters (ZERO money)
  const [orderSearch, setOrderSearch] = useState("");
  const [orderScope, setOrderScope] = useState<"today" | "all">("today");
  const [orderCashierFilter, setOrderCashierFilter] = useState("all");
  const [orderTimeFrom, setOrderTimeFrom] = useState("");
  const [orderTimeTo, setOrderTimeTo] = useState("");
  const [orderPage, setOrderPage] = useState(1);
  const PER_PAGE = 25;

  // Shifts filters (ZERO money)
  const [shiftSearch, setShiftSearch] = useState("");
  const [shiftFilter, setShiftFilter] = useState<"all" | "open" | "closed">("all");

  // Blind Cash Denominations Daily Closing
  const [counts, setCounts] = useState<Record<number, string>>(() =>
    Object.fromEntries(DENOMINATIONS.map((d) => [d, ""]))
  );
  const [closingNotes, setClosingNotes] = useState("");
  const [savingClosing, setSavingClosing] = useState(false);

  const todayKey = useMemo(() => getBusinessDateKey(new Date(), DEFAULT_OPERATING_WINDOW), []);

  // Live branch expenses for today (matched by branch code or Arabic name)
  const todayBranchExpenses = useMemo(() => {
    const selLower = branchId.trim().toLowerCase();
    const targetAr = branchNameAr.replace("فرع ", "").split("—")[0]?.trim().toLowerCase() || "";
    return (allBranchExpenses || []).filter((e) => {
      if (e.status === "rejected") return false;
      const eb = String(e.branchId || "").trim().toLowerCase();
      const ear = String(e.branchNameAr || "").trim().toLowerCase();
      const branchMatch =
        eb === selLower ||
        (targetAr.length >= 3 && (ear.includes(targetAr) || eb.includes(targetAr)));
      return branchMatch && (!e.businessDate || e.businessDate === todayKey);
    });
  }, [allBranchExpenses, branchId, branchNameAr, todayKey]);

  const totalBranchExpensesToday = useMemo(
    () => todayBranchExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0),
    [todayBranchExpenses]
  );

  // Detect any shift left OPEN for 12+ hours (re-evaluated every 60s)
  const [nowMs, setNowMs] = useState(() => Date.now());
  const notifiedOverdueRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);

  const overdueShifts = useMemo(() => {
    const TWELVE_HOURS_MS = 12 * 60 * 60 * 1000;
    return shifts
      .filter((sh) => sh.status === "open" && sh.openedAt)
      .map((sh) => {
        const openedMs = new Date(sh.openedAt).getTime();
        const elapsedMs = isNaN(openedMs) ? 0 : Math.max(0, nowMs - openedMs);
        return { shift: sh, elapsedMs, hoursOpen: Math.floor(elapsedMs / 3_600_000) };
      })
      .filter((x) => x.elapsedMs >= TWELVE_HOURS_MS)
      .sort((a, b) => b.elapsedMs - a.elapsedMs);
  }, [shifts, nowMs]);

  useEffect(() => {
    for (const item of overdueShifts) {
      const key = item.shift.id || item.shift.shiftNumber;
      if (notifiedOverdueRef.current.has(key)) continue;
      notifiedOverdueRef.current.add(key);
      toast.warning(
        pick(
          `تنبيه: الوردية ${item.shift.shiftNumber} (${item.shift.cashierName}) مفتوحة منذ ${item.hoursOpen} ساعة!`,
          `Alert: Shift ${item.shift.shiftNumber} (${item.shift.cashierName}) has been open for ${item.hoursOpen}h!`
        ),
        {
          duration: 10000,
          action: {
            label: pick("إغلاق الآن", "Close Now"),
            onClick: () => {
              handleSelectTab("shifts");
              onRequestCloseShift(item.shift);
            },
          },
        }
      );
    }
  }, [overdueShifts, pick, onRequestCloseShift]);

  const handleAddBranchExpense = async () => {
    const title = newExpTitle.trim();
    const amount = Number(newExpAmount);
    if (!title) {
      toast.error(pick("يرجى كتابة وصف المصروف", "Please enter expense description"));
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      toast.error(pick("يرجى إدخال مبلغ صحيح أكبر من 0", "Please enter a valid amount > 0"));
      return;
    }
    setAddingExp(true);
    try {
      const res = await addExpense({
        branchId,
        branchNameAr,
        branchNameEn,
        businessDate: todayKey,
        category: newExpCategory,
        title,
        amount,
        paymentSource: "cash_drawer",
        createdByName: currentUser.name?.ar || currentUser.name?.en || currentUser.email || "Branch Manager",
      });
      if (res.ok) {
        toast.success(pick("تم تسجيل المصروف وإرساله للاعتماد", "Expense recorded and sent for approval"));
        setNewExpTitle("");
        setNewExpAmount("");
      } else {
        toast.warning(res.error || pick("تم الحفظ محلياً", "Saved locally"));
        if (res.item) {
          setNewExpTitle("");
          setNewExpAmount("");
        }
      }
    } finally {
      setAddingExp(false);
    }
  };

  const shiftCountsForScope = useMemo(() => {
    const base = orderScope === "today" ? todayBranchOrders : branchOrders;
    const hmFmt = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Africa/Cairo",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
    let morning = 0;
    let night = 0;
    for (const o of base) {
      const d = new Date(o.createdAt);
      if (isNaN(d.getTime())) continue;
      const [h, m] = hmFmt.format(d).split(":").map(Number);
      const mins = (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
      if (mins >= 9 * 60 && mins < 18 * 60) morning += 1;
      else if (mins >= 18 * 60 || mins < 5 * 60) night += 1;
    }
    return { morning, night };
  }, [orderScope, todayBranchOrders, branchOrders]);

  const cashierFilterOptions = useMemo(() => {
    const set = new Set<string>();
    const base = orderScope === "today" ? todayBranchOrders : branchOrders;
    for (const o of base) {
      if (o.cashierName) set.add(o.cashierName.trim());
    }
    return Array.from(set).sort();
  }, [orderScope, todayBranchOrders, branchOrders]);

  const scopedOrders = useMemo(() => {
    const base = orderScope === "today" ? todayBranchOrders : branchOrders;
    const q = orderSearch.trim().toLowerCase();
    const hmFmt = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Africa/Cairo",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
    const toMins = (hm: string) => {
      const [h, m] = hm.split(":").map(Number);
      return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
    };
    const hasTimeRange = Boolean(orderTimeFrom || orderTimeTo);
    const fromM = orderTimeFrom ? toMins(orderTimeFrom) : 0;
    const toM = orderTimeTo ? toMins(orderTimeTo) : 23 * 60 + 59;
    const isOvernight = Boolean(orderTimeFrom && orderTimeTo && toM < fromM);

    const filtered = base.filter((o) => {
      if (orderCashierFilter !== "all" && (o.cashierName || "").trim() !== orderCashierFilter) {
        return false;
      }
      if (hasTimeRange) {
        const d = new Date(o.createdAt);
        if (isNaN(d.getTime())) return false;
        const hm = hmFmt.format(d);
        const curM = toMins(hm);
        if (isOvernight) {
          if (curM < fromM && curM > toM) return false;
        } else {
          if (orderTimeFrom && curM < fromM) return false;
          if (orderTimeTo && curM > toM) return false;
        }
      }
      if (q) {
        const itemNames = (o.items || [])
          .map((it) => `${it.name?.ar || ""} ${it.name?.en || ""} ${it.sku || ""}`)
          .join(" ");
        return `${o.orderNumber} ${o.cashierName} ${o.orderPlatform || ""} ${itemNames}`
          .toLowerCase()
          .includes(q);
      }
      return true;
    });
    return [...filtered].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }, [orderScope, todayBranchOrders, branchOrders, orderSearch, orderCashierFilter, orderTimeFrom, orderTimeTo]);

  const totalPages = Math.max(1, Math.ceil(scopedOrders.length / PER_PAGE));
  const safePage = Math.min(orderPage, totalPages);
  const pagedOrders = useMemo(
    () => scopedOrders.slice((safePage - 1) * PER_PAGE, safePage * PER_PAGE),
    [scopedOrders, safePage]
  );

  const filteredShifts = useMemo(() => {
    const q = shiftSearch.trim().toLowerCase();
    return shifts.filter((sh) => {
      if (shiftFilter === "open" && sh.status !== "open") return false;
      if (shiftFilter === "closed" && sh.status !== "closed") return false;
      if (q && !`${sh.shiftNumber} ${sh.cashierName}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [shifts, shiftFilter, shiftSearch]);

  const formatCairoParts = (iso?: string | null) => {
    if (!iso) return { date: "—", time: "" };
    const d = new Date(iso);
    if (isNaN(d.getTime())) return { date: "—", time: "" };
    const date = d.toLocaleDateString("en-GB", {
      timeZone: "Africa/Cairo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    const time = d
      .toLocaleTimeString("en-US", {
        timeZone: "Africa/Cairo",
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      })
      .toUpperCase();
    return { date, time };
  };

  const renderStackedCairoDt = (iso?: string | null) => {
    const { date, time } = formatCairoParts(iso);
    if (!time) return <span className="font-mono text-muted-foreground">{date}</span>;
    return (
      <div className="font-mono leading-tight text-center" dir="ltr">
        <div className="text-[11px] font-bold text-foreground">{date}</div>
        <div className="text-[10px] text-muted-foreground mt-0.5">{time}</div>
      </div>
    );
  };

  const totalNotesCount = useMemo(
    () => DENOMINATIONS.reduce((sum, d) => sum + (Math.max(0, Math.floor(Number(counts[d]) || 0))), 0),
    [counts]
  );

  const totalPhysicalCash = useMemo(
    () => DENOMINATIONS.reduce((sum, d) => sum + d * Math.max(0, Math.floor(Number(counts[d]) || 0)), 0),
    [counts]
  );

  const handleSaveDailyClosing = async () => {
    if (totalNotesCount === 0) {
      toast.error(pick("يرجى إدخال عدد الأوراق النقدية أولاً", "Please enter banknote counts first"));
      return;
    }
    setSavingClosing(true);
    try {
      const denomMap: Record<string, number> = {};
      for (const d of DENOMINATIONS) {
        denomMap[String(d)] = Math.max(0, Math.floor(Number(counts[d]) || 0));
      }
      const entityId = `${branchId}_${todayKey}`;
      const payload = {
        branch_id: branchId,
        branch_name_ar: branchNameAr,
        branch_name_en: branchNameEn,
        business_date: todayKey,
        denominations: denomMap,
        total_notes: totalNotesCount,
        actual_cash: totalPhysicalCash,
        branch_expenses_total: totalBranchExpensesToday,
        branch_expenses_count: todayBranchExpenses.length,
        total_with_expenses: totalPhysicalCash + totalBranchExpensesToday,
        notes: closingNotes.trim(),
        blind_count: true,
        submitted_by: currentUser.name?.ar || currentUser.name?.en || currentUser.email,
        submitted_by_id: currentUser.id,
        submitted_at: new Date().toISOString(),
      };

      const { error } = await supabase.from("audit_log").insert({
        entity: "pos_business_days",
        entity_id: entityId,
        action: "DAILY_CLOSING_CASH_DENOMINATIONS",
        actor_name: currentUser.name?.ar || currentUser.name?.en || currentUser.email || "Branch Manager",
        payload,
      });
      if (error) {
        toast.error(pick("تعذر حفظ الجرد في السيرفر", "Failed to save closing count"));
        return;
      }
      toast.success(
        pick(
          "تم حفظ جرد الفئات الورقية وإرساله للمراجعة والاعتماد",
          "Cash denominations count saved and sent for approval"
        )
      );
      setClosingNotes("");
    } finally {
      setSavingClosing(false);
    }
  };

  return (
    <div className="space-y-4 pb-10">
      {/* Overdue Shift Alert Banner (>= 12 hours open) */}
      {overdueShifts.length > 0 && (
        <div className="rounded-2xl border border-amber-300 dark:border-amber-700/70 bg-amber-50/95 dark:bg-amber-950/40 p-3.5 shadow-xs space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200">
              <div className="size-8 rounded-xl bg-amber-500/20 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-black">
                  {pick(
                    `تنبيه: يوجد ${n(overdueShifts.length)} وردية مفتوحة منذ أكثر من 12 ساعة!`,
                    `Alert: ${n(overdueShifts.length)} shift(s) have been open for more than 12 hours!`
                  )}
                </div>
                <div className="text-[11px] font-semibold text-amber-800/80 dark:text-amber-300/80">
                  {pick(
                    "يرجى مراجعة وإغلاق الورديات المتأخرة فوراً لضمان دقة الجرد.",
                    "Please review and close overdue shifts promptly."
                  )}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleSelectTab("shifts")}
              className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-black cursor-pointer"
            >
              {pick("عرض الورديات", "View Shifts")}
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {overdueShifts.slice(0, 4).map(({ shift, hoursOpen }) => (
              <div
                key={shift.id}
                className="inline-flex items-center gap-2 rounded-xl border border-amber-300/80 dark:border-amber-700/60 bg-white/90 dark:bg-card px-2.5 py-1.5 text-[11px]"
              >
                <span className="font-mono font-black text-foreground">{shift.shiftNumber}</span>
                <span className="font-bold text-muted-foreground">{shift.cashierName}</span>
                <span className="px-1.5 py-0.5 rounded-full bg-rose-500/15 text-rose-700 dark:text-rose-300 font-mono font-bold text-[10px]">
                  {pick(`${hoursOpen} ساعة`, `${hoursOpen}h`)}
                </span>
                <button
                  type="button"
                  onClick={() => onRequestCloseShift(shift)}
                  className="text-rose-600 hover:underline font-black cursor-pointer"
                >
                  {pick("إغلاق", "Close")}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Unified Navigation Tabs Bar (4 crisp tabs) */}
      <div className="surface-panel rounded-2xl border border-border/80 bg-card p-2 flex flex-wrap items-center justify-between gap-2 shadow-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: "overview" as const, label: pick("لوحة التحكم", "Dashboard"), Icon: LayoutGrid },
            {
              id: "orders" as const,
              label: pick("قائمة الطلبات", "Orders List"),
              badge: n(todayBranchOrders.length),
              Icon: ShoppingBag,
            },
            {
              id: "calendar" as const,
              label: pick("التقويم الشهري", "Monthly Calendar"),
              Icon: CalendarDays,
            },
            {
              id: "shifts" as const,
              label: pick("الورديات", "Shifts"),
              badge: n(shifts.filter((s) => s.status === "open").length),
              Icon: Clock,
            },
            {
              id: "daily_closing" as const,
              label: pick("تقفيل اليومية (جرد الفئات)", "Daily Closing Count"),
              Icon: Banknote,
            },
          ].map((t) => {
            const Icon = t.Icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => handleSelectTab(t.id)}
                className={`h-9 px-3.5 rounded-xl text-xs font-black inline-flex items-center gap-2 transition-all cursor-pointer ${
                  active
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted/70"
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{t.label}</span>
                {t.badge !== undefined && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                      active ? "bg-white/20 text-white" : "bg-muted text-foreground"
                    }`}
                  >
                    {t.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onRefresh}
          className="h-9 px-3 rounded-xl border border-border text-xs font-bold text-foreground hover:bg-muted inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>{pick("تحديث", "Refresh")}</span>
        </button>
      </div>

      {/* TAB 1: Zero-Money Operations Dashboard */}
      {activeTab === "overview" && (
        <div className="space-y-4">
          <BranchOpsDashboardPage
            branchId={branchId}
            onNavigateTab={(tab) => handleSelectTab(tab)}
          />
          <LiveShiftClosingsFeed
            branchId={branchId}
            branchNameAr={branchNameAr}
            hideSystemTotals
            limit={8}
          />
        </div>
      )}

      {/* TAB: Monthly Orders Count Calendar (ZERO money — counts by payment method per day) */}
      {activeTab === "calendar" && (
        <BranchMonthlyOrdersCalendar branchOrders={branchOrders} />
      )}

      {/* TAB 2: Zero-Money Orders List */}
      {activeTab === "orders" && (
        <div className="surface-panel rounded-2xl border border-border/80 bg-card p-4 space-y-4 shadow-xs">
          {/* Single-Row Title & Filters Toolbar */}
          <div className="flex flex-wrap xl:flex-nowrap items-center justify-between gap-2.5">
            <div className="shrink-0">
              <h2 className="text-sm font-black flex items-center gap-2 whitespace-nowrap">
                <ShoppingBag className="w-4 h-4 text-primary" />
                <span>{pick("قائمة طلبات الفرع", "Branch Orders List")}</span>
                <span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[11px] font-mono font-bold">
                  {n(scopedOrders.length)}
                </span>
              </h2>
            </div>

            <div className="flex flex-wrap xl:flex-nowrap items-center gap-1.5 flex-1 min-w-0">
              <div className="relative flex-1 min-w-[180px]">
                <Search className="w-3.5 h-3.5 text-muted-foreground absolute start-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={orderSearch}
                  onChange={(e) => {
                    setOrderSearch(e.target.value);
                    setOrderPage(1);
                  }}
                  placeholder={pick("بحث برقم الفاتورة أو الكاشير أو الصنف...", "Search invoice, cashier, item...")}
                  className="h-8 ps-8 pe-2.5 rounded-lg border border-border bg-background text-xs outline-none focus:border-primary w-full"
                />
              </div>

              <div className="inline-flex items-center gap-1 rounded-lg bg-muted/60 p-0.5 text-[11px] font-bold shrink-0">
                {[
                  {
                    id: "today" as const,
                    label: pick("اليوم", "Today"),
                    count: todayBranchOrders.length,
                    activeCls: "bg-emerald-600 text-white shadow-xs",
                    idleCls: "bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300",
                    badgeActiveCls: "bg-white/20 text-white",
                    badgeIdleCls: "bg-emerald-600/15 text-emerald-800 dark:text-emerald-200",
                  },
                  {
                    id: "all" as const,
                    label: pick("الكل", "All"),
                    count: branchOrders.length,
                    activeCls: "bg-blue-900 text-white shadow-xs",
                    idleCls: "bg-blue-50 text-blue-900 hover:bg-blue-100 dark:bg-blue-950/40 dark:text-blue-200",
                    badgeActiveCls: "bg-white/20 text-white",
                    badgeIdleCls: "bg-blue-900/15 text-blue-900 dark:text-blue-200",
                  },
                ].map((s) => {
                  const isActive = orderScope === s.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        setOrderScope(s.id);
                        setOrderPage(1);
                      }}
                      className={`px-2.5 py-1 rounded-md cursor-pointer inline-flex items-center gap-1 whitespace-nowrap transition-colors ${
                        isActive ? s.activeCls : s.idleCls
                      }`}
                    >
                      <span>{s.label}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded-full font-mono text-[10px] leading-none ${
                          isActive ? s.badgeActiveCls : s.badgeIdleCls
                        }`}
                      >
                        {n(s.count)}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Quick Morning & Night Shift Filters */}
              <div className="inline-flex items-center gap-1 rounded-lg bg-muted/60 p-0.5 text-[11px] font-bold shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    if (orderTimeFrom === "09:00" && orderTimeTo === "18:00") {
                      setOrderTimeFrom("");
                      setOrderTimeTo("");
                    } else {
                      setOrderTimeFrom("09:00");
                      setOrderTimeTo("18:00");
                    }
                    setOrderPage(1);
                  }}
                  className={`px-2 py-1 rounded-md cursor-pointer inline-flex items-center gap-1 whitespace-nowrap transition-colors ${
                    orderTimeFrom === "09:00" && orderTimeTo === "18:00"
                      ? "bg-amber-500 text-white shadow-xs"
                      : "bg-amber-50 text-amber-800 hover:bg-amber-100 dark:bg-amber-950/40 dark:text-amber-300"
                  }`}
                  title={pick("من 09:00 ص إلى 06:00 م", "09:00 AM – 06:00 PM")}
                >
                  <span>☀️ {pick("صباحية", "Morning")}</span>
                  <span className="font-mono text-[10px] opacity-90">{n(shiftCountsForScope.morning)}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (orderTimeFrom === "18:00" && orderTimeTo === "05:00") {
                      setOrderTimeFrom("");
                      setOrderTimeTo("");
                    } else {
                      setOrderTimeFrom("18:00");
                      setOrderTimeTo("05:00");
                    }
                    setOrderPage(1);
                  }}
                  className={`px-2 py-1 rounded-md cursor-pointer inline-flex items-center gap-1 whitespace-nowrap transition-colors ${
                    orderTimeFrom === "18:00" && orderTimeTo === "05:00"
                      ? "bg-indigo-700 text-white shadow-xs"
                      : "bg-indigo-50 text-indigo-800 hover:bg-indigo-100 dark:bg-indigo-950/40 dark:text-indigo-300"
                  }`}
                  title={pick("من 06:00 م إلى 05:00 ص", "06:00 PM – 05:00 AM")}
                >
                  <span>🌙 {pick("مسائية", "Night")}</span>
                  <span className="font-mono text-[10px] opacity-90">{n(shiftCountsForScope.night)}</span>
                </button>
              </div>

              <div className="inline-flex items-center gap-1 rounded-lg border border-border bg-background px-2 h-8 shrink-0">
                <span className="text-[10px] font-bold text-muted-foreground whitespace-nowrap">
                  {pick("من", "From")}
                </span>
                <input
                  type="time"
                  value={orderTimeFrom}
                  onChange={(e) => {
                    setOrderTimeFrom(e.target.value);
                    setOrderPage(1);
                  }}
                  className="bg-transparent font-mono text-[11px] font-bold text-foreground outline-none"
                />
              </div>

              <div className="inline-flex items-center gap-1 rounded-lg border border-border bg-background px-2 h-8 shrink-0">
                <span className="text-[10px] font-bold text-muted-foreground whitespace-nowrap">
                  {pick("إلى", "To")}
                </span>
                <input
                  type="time"
                  value={orderTimeTo}
                  onChange={(e) => {
                    setOrderTimeTo(e.target.value);
                    setOrderPage(1);
                  }}
                  className="bg-transparent font-mono text-[11px] font-bold text-foreground outline-none"
                />
              </div>

              <select
                value={orderCashierFilter}
                onChange={(e) => {
                  setOrderCashierFilter(e.target.value);
                  setOrderPage(1);
                }}
                className="h-8 rounded-lg border border-border bg-background px-2 text-[11px] font-bold text-foreground outline-none focus:border-primary cursor-pointer shrink-0 max-w-[160px]"
              >
                <option value="all">{pick("كل الكاشيرات", "All Cashiers")}</option>
                {cashierFilterOptions.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>

              {(orderTimeFrom || orderTimeTo || orderCashierFilter !== "all" || orderSearch) && (
                <button
                  type="button"
                  onClick={() => {
                    setOrderTimeFrom("");
                    setOrderTimeTo("");
                    setOrderCashierFilter("all");
                    setOrderSearch("");
                    setOrderPage(1);
                  }}
                  className="h-8 px-2 rounded-lg border border-rose-200 dark:border-rose-800/60 bg-rose-50/70 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 text-[11px] font-bold hover:bg-rose-100/80 cursor-pointer whitespace-nowrap shrink-0"
                >
                  {pick("مسح", "Reset")}
                </button>
              )}
            </div>
          </div>

          {pagedOrders.length === 0 ? (
            <div className="py-10 text-center text-xs text-muted-foreground">
              {pick("لا توجد طلبات مطابقة للبحث", "No orders match your search")}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border/70 text-muted-foreground font-bold">
                    <th className="py-2.5 px-2 text-start">{pick("رقم الفاتورة", "Invoice #")}</th>
                    <th className="py-2.5 px-2 text-center">{pick("التاريخ والوقت (القاهرة)", "Date & Time")}</th>
                    <th className="py-2.5 px-2 text-start">{pick("الكاشير", "Cashier")}</th>
                    <th className="py-2.5 px-2 text-start">{pick("القناة / النوع", "Channel")}</th>
                    <th className="py-2.5 px-2 text-start">{pick("طريقة الدفع", "Payment")}</th>
                    <th className="py-2.5 px-2 text-start">{pick("عدد القطع", "Qty")}</th>
                    <th className="py-2.5 px-2 text-start">{pick("الأصناف", "Items")}</th>
                    <th className="py-2.5 px-2 text-start">{pick("الحالة", "Status")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {pagedOrders.map((o) => {
                    const totalQty = (o.items || []).reduce(
                      (sum, it) => sum + (Number(it.quantity) || 0),
                      0
                    );
                    const itemsText = (o.items || [])
                      .map((it) => `${pick(it.name?.ar || "", it.name?.en || "")} (${it.quantity})`)
                      .filter(Boolean)
                      .join("، ");
                    const isCancelled = o.status === "cancelled";
                    return (
                      <tr key={o.id} className="hover:bg-muted/30">
                        <td className="py-2.5 px-2 font-mono font-black text-primary whitespace-nowrap">
                          {o.orderNumber}
                        </td>
                        <td className="py-2.5 px-2 text-center whitespace-nowrap">
                          {renderStackedCairoDt(o.createdAt)}
                        </td>
                        <td className="py-2.5 px-2 font-bold text-foreground whitespace-nowrap">
                          {o.cashierName || "—"}
                        </td>
                        <td className="py-2.5 px-2 whitespace-nowrap">
                          {(() => {
                            const ch = String(o.orderPlatform || "").toLowerCase().trim();
                            const tp = String(o.orderType || "").toLowerCase().trim();
                            const chLabel =
                              ch === "talabat"
                                ? pick("تطبيق طلبات", "Talabat")
                                : ch === "waffarha"
                                ? pick("وفرها", "Waffarha")
                                : ch === "elmenus"
                                ? pick("المنيوز", "Elmenus")
                                : ch === "call_center"
                                ? pick("كول سنتر", "Call Center")
                                : ch === "mrsool"
                                ? pick("مرسول", "Mrsool")
                                : ch === "noon"
                                ? pick("نون فود", "Noon Food")
                                : pick("مباشر / المعرض", "Direct");
                            const tpLabel =
                              tp === "takeaway"
                                ? pick("تيك أواي", "Takeaway")
                                : tp === "delivery"
                                ? pick("توصيل", "Delivery")
                                : tp === "dine_in" || tp === "dine-in"
                                ? pick("صالة", "Dine-in")
                                : "";
                            return (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-muted/70 border border-border/60 text-[11px] font-bold text-foreground">
                                {chLabel}
                                {tpLabel ? ` · ${tpLabel}` : ""}
                              </span>
                            );
                          })()}
                        </td>
                        <td className="py-2.5 px-2 whitespace-nowrap">
                          {(() => {
                            const key = String(o.paymentMethod || "cash").toLowerCase().trim();
                            const meta = PAYMENT_METHOD_NAMES_MAP[key];
                            const label = meta
                              ? pick(meta.ar, meta.en)
                              : o.paymentMethodLabel && !/^custom_\d+$/i.test(o.paymentMethodLabel)
                              ? o.paymentMethodLabel
                              : key;
                            const icon = meta?.icon || "💳";
                            return (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary/10 border border-primary/20 text-[11px] font-bold text-foreground">
                                <span>{icon}</span>
                                <span>{label}</span>
                              </span>
                            );
                          })()}
                        </td>
                        <td className="py-2.5 px-2 font-mono font-black text-foreground whitespace-nowrap">
                          {n(totalQty || 0)}
                        </td>
                        <td className="py-2.5 px-2 text-foreground leading-snug" title={itemsText}>
                          {itemsText
                            ? (() => {
                                const words = itemsText.split(/\s+/).filter(Boolean);
                                const lines: string[] = [];
                                for (let i = 0; i < words.length; i += 3) {
                                  lines.push(words.slice(i, i + 3).join(" "));
                                }
                                return lines.map((line, idx) => (
                                  <span key={idx} className="block whitespace-nowrap">
                                    {line}
                                  </span>
                                ));
                              })()
                            : "—"}
                        </td>
                        <td className="py-2.5 px-2 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              isCancelled
                                ? "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                                : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                            }`}
                          >
                            {isCancelled ? pick("ملغى", "Cancelled") : pick("مكتمل", "Completed")}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-2 text-xs">
              <span className="text-muted-foreground font-mono">
                {pick(`صفحة ${safePage} من ${totalPages}`, `Page ${safePage} of ${totalPages}`)}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setOrderPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1 rounded-lg border border-border hover:bg-muted disabled:opacity-40 cursor-pointer font-bold"
                >
                  {pick("السابق", "Prev")}
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setOrderPage((p) => Math.min(totalPages, p + 1))}
                  className="px-3 py-1 rounded-lg border border-border hover:bg-muted disabled:opacity-40 cursor-pointer font-bold"
                >
                  {pick("التالي", "Next")}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: Shifts Open / Close Control (ZERO money revealed) */}
      {activeTab === "shifts" && (
        <div className="surface-panel rounded-2xl border border-border/80 bg-card p-4 space-y-4 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-black flex items-center gap-2">
              <Clock className="w-4 h-4 text-primary" />
              <span>{pick("إدارة فتح وإغلاق الورديات", "Open & Close Shifts Control")}</span>
              <span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[11px] font-mono font-bold">
                {n(filteredShifts.length)}
              </span>
            </h2>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-muted-foreground absolute start-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={shiftSearch}
                  onChange={(e) => setShiftSearch(e.target.value)}
                  placeholder={pick("بحث برقم الوردية أو الكاشير...", "Search shift or cashier...")}
                  className="h-8 ps-8 pe-3 rounded-lg border border-border bg-background text-xs outline-none focus:border-primary w-52"
                />
              </div>

              <div className="flex items-center gap-1 rounded-lg bg-muted/60 p-0.5 text-[11px] font-bold">
                {[
                  { id: "all" as const, label: pick("الكل", "All") },
                  { id: "open" as const, label: pick("مفتوحة", "Open") },
                  { id: "closed" as const, label: pick("مغلقة", "Closed") },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setShiftFilter(f.id)}
                    className={`px-2.5 py-1 rounded-md cursor-pointer ${
                      shiftFilter === f.id
                        ? "bg-card text-foreground shadow-2xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={onOpenNewShift}
                className="h-8 px-3 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-black cursor-pointer"
              >
                {pick("+ فتح وردية جديدة", "+ Open New Shift")}
              </button>
            </div>
          </div>

          {filteredShifts.length === 0 ? (
            <div className="py-10 text-center text-xs text-muted-foreground">
              {pick("لا توجد ورديات مطابقة للعرض", "No matching shifts found")}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border/70 text-muted-foreground font-bold">
                    <th className="py-2.5 px-2 text-start">{pick("رقم الوردية", "Shift #")}</th>
                    <th className="py-2.5 px-2 text-start">{pick("الكاشير", "Cashier")}</th>
                    <th className="py-2.5 px-2 text-center">{pick("وقت الفتح", "Opened At")}</th>
                    <th className="py-2.5 px-2 text-center">{pick("وقت الإغلاق", "Closed At")}</th>
                    <th className="py-2.5 px-2 text-start">{pick("عدد الطلبات", "Orders")}</th>
                    <th className="py-2.5 px-2 text-start">{pick("الحالة", "Status")}</th>
                    <th className="py-2.5 px-2 text-start">{pick("إجراءات", "Actions")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {filteredShifts.map((sh) => (
                    <tr key={sh.id} className="hover:bg-muted/30">
                      <td className="py-2.5 px-2 font-mono font-black text-foreground whitespace-nowrap">
                        {sh.shiftNumber}
                      </td>
                      <td className="py-2.5 px-2 font-bold text-foreground whitespace-nowrap">
                        {sh.cashierName}
                      </td>
                      <td className="py-2.5 px-2 text-center whitespace-nowrap">
                        {renderStackedCairoDt(sh.openedAt)}
                      </td>
                      <td className="py-2.5 px-2 text-center whitespace-nowrap">
                        {sh.closedAt ? renderStackedCairoDt(sh.closedAt) : "—"}
                      </td>
                      <td className="py-2.5 px-2 font-mono font-black text-foreground whitespace-nowrap">
                        {n(sh.ordersCount)}
                      </td>
                      <td className="py-2.5 px-2 whitespace-nowrap">
                        {sh.status === "open" ? (
                          (() => {
                            const overdue = overdueShifts.find((x) => x.shift.id === sh.id);
                            return (
                              <div className="inline-flex items-center gap-1.5">
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                                  <Unlock className="w-3 h-3" />
                                  {pick("مفتوحة", "Open")}
                                </span>
                                {overdue && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-400/50">
                                    <AlertTriangle className="w-3 h-3" />
                                    {pick(`+${overdue.hoursOpen} س`, `+${overdue.hoursOpen}h`)}
                                  </span>
                                )}
                              </div>
                            );
                          })()
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-500/10 text-slate-600 dark:text-slate-400">
                            <Lock className="w-3 h-3" />
                            {pick("مغلقة", "Closed")}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-2 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          {sh.status === "open" && (
                            <button
                              type="button"
                              onClick={() => onRequestCloseShift(sh)}
                              className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer"
                            >
                              {pick("إغلاق الوردية", "Close Shift")}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: Upgraded Banknote Denominations UI/UX + Live Branch Expenses */}
      {activeTab === "daily_closing" && (() => {
        const DENOM_STYLES: Record<number, { card: string; badge: string; text: string; sub: string }> = {
          200: {
            card: "border-emerald-200/90 bg-gradient-to-br from-emerald-50 via-white to-teal-50/70 dark:border-emerald-800/60 dark:from-emerald-950/35 dark:via-card dark:to-teal-950/20",
            badge: "bg-emerald-600 text-white",
            text: "text-emerald-800 dark:text-emerald-200",
            sub: "text-emerald-700/80 dark:text-emerald-300/80",
          },
          100: {
            card: "border-rose-200/90 bg-gradient-to-br from-rose-50 via-white to-pink-50/70 dark:border-rose-800/60 dark:from-rose-950/35 dark:via-card dark:to-pink-950/20",
            badge: "bg-rose-600 text-white",
            text: "text-rose-800 dark:text-rose-200",
            sub: "text-rose-700/80 dark:text-rose-300/80",
          },
          50: {
            card: "border-amber-200/90 bg-gradient-to-br from-amber-50 via-white to-orange-50/70 dark:border-amber-800/60 dark:from-amber-950/35 dark:via-card dark:to-orange-950/20",
            badge: "bg-amber-600 text-white",
            text: "text-amber-800 dark:text-amber-200",
            sub: "text-amber-700/80 dark:text-amber-300/80",
          },
          20: {
            card: "border-teal-200/90 bg-gradient-to-br from-teal-50 via-white to-emerald-50/60 dark:border-teal-800/60 dark:from-teal-950/35 dark:via-card dark:to-emerald-950/20",
            badge: "bg-teal-600 text-white",
            text: "text-teal-800 dark:text-teal-200",
            sub: "text-teal-700/80 dark:text-teal-300/80",
          },
          10: {
            card: "border-indigo-200/90 bg-gradient-to-br from-indigo-50 via-white to-blue-50/70 dark:border-indigo-800/60 dark:from-indigo-950/35 dark:via-card dark:to-blue-950/20",
            badge: "bg-indigo-600 text-white",
            text: "text-indigo-800 dark:text-indigo-200",
            sub: "text-indigo-700/80 dark:text-indigo-300/80",
          },
          5: {
            card: "border-sky-200/90 bg-gradient-to-br from-sky-50 via-white to-cyan-50/70 dark:border-sky-800/60 dark:from-sky-950/35 dark:via-card dark:to-cyan-950/20",
            badge: "bg-sky-600 text-white",
            text: "text-sky-800 dark:text-sky-200",
            sub: "text-sky-700/80 dark:text-sky-300/80",
          },
          1: {
            card: "border-slate-200/90 bg-gradient-to-br from-slate-50 via-white to-slate-100/70 dark:border-slate-700/60 dark:from-slate-900/50 dark:via-card dark:to-slate-800/30",
            badge: "bg-slate-600 text-white",
            text: "text-slate-800 dark:text-slate-200",
            sub: "text-slate-600 dark:text-slate-400",
          },
        };
        const grandWithExpenses = totalPhysicalCash + totalBranchExpensesToday;
        const stepCount = (denom: number, delta: number) => {
          setCounts((prev) => {
            const cur = Math.max(0, Math.floor(Number(prev[denom]) || 0));
            const next = Math.max(0, cur + delta);
            return { ...prev, [denom]: next === 0 ? "" : String(next) };
          });
        };

        return (
          <div className="surface-panel rounded-2xl border border-border/80 bg-card p-5 space-y-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="size-11 rounded-2xl bg-primary/10 text-primary border border-primary/20 flex items-center justify-center shrink-0">
                  <Banknote className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-black text-foreground">
                    {pick("جرد الفئات الورقية ومصاريف الفرع", "Cash Denominations & Branch Expenses")}
                  </h2>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {pick(
                      "عدّ الفئات الورقية بالدرج مع عرض مصاريف الفرع اليومية (جرد أعمى بدون إظهار مبيعات النظام)",
                      "Count physical banknotes alongside today's branch expenses (blind count)"
                    )}{" "}
                    · <span className="font-mono font-bold text-foreground">{todayKey}</span>
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => window.print()}
                className="h-9 px-3.5 rounded-xl border border-border hover:bg-muted text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>{pick("طباعة الجرد", "Print")}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Left/Main 8 cols: Banknote Cards + Live Branch Expenses */}
              <div className="lg:col-span-8 space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {DENOMINATIONS.map((denom) => {
                    const qty = Math.max(0, Math.floor(Number(counts[denom]) || 0));
                    const lineVal = denom * qty;
                    const st = DENOM_STYLES[denom] ?? DENOM_STYLES[1]!;
                    const isLastSingle = denom === 1;
                    return (
                      <div
                        key={denom}
                        className={`rounded-2xl border p-3.5 flex items-center justify-between gap-3 transition-all hover:shadow-xs ${st.card} ${
                          isLastSingle ? "sm:col-span-2" : ""
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`min-w-[54px] h-12 rounded-xl flex flex-col items-center justify-center font-mono font-black shadow-xs shrink-0 ${st.badge}`}
                          >
                            <span className="text-base leading-none">{denom}</span>
                            <span className="text-[9px] font-bold opacity-90 mt-0.5">
                              {isAr ? "ج.م" : "EGP"}
                            </span>
                          </div>
                          <div className="min-w-0">
                            <div className={`text-sm font-black ${st.text}`}>
                              {pick(`فئة ${denom} جنيه`, `${denom} EGP Note`)}
                            </div>
                            <div className={`font-mono text-xs font-bold mt-0.5 ${st.sub}`}>
                              {pick("الإجمالي:", "Total:")}{" "}
                              <span className="font-black">{lineVal.toLocaleString("en-US")}</span>{" "}
                              {isAr ? "ج.م" : "EGP"}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => stepCount(denom, -1)}
                            className="size-9 rounded-xl border border-border/80 bg-white/90 dark:bg-card hover:bg-muted text-foreground flex items-center justify-center cursor-pointer transition-colors"
                            aria-label="decrease"
                          >
                            <Minus className="w-4 h-4" />
                          </button>
                          <input
                            type="number"
                            min={0}
                            step={1}
                            value={counts[denom]}
                            onChange={(e) => setCounts((prev) => ({ ...prev, [denom]: e.target.value }))}
                            placeholder="0"
                            className="w-16 h-9 rounded-xl border border-border bg-white dark:bg-background px-2 text-center font-mono text-base font-black text-foreground outline-none focus:border-primary"
                          />
                          <button
                            type="button"
                            onClick={() => stepCount(denom, 1)}
                            className="size-9 rounded-xl border border-border/80 bg-white/90 dark:bg-card hover:bg-muted text-foreground flex items-center justify-center cursor-pointer transition-colors"
                            aria-label="increase"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Live Branch Expenses Section */}
                <div className="rounded-2xl border border-amber-200/80 dark:border-amber-800/50 bg-amber-50/40 dark:bg-amber-950/20 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-black flex items-center gap-2 text-amber-900 dark:text-amber-200">
                      <Receipt className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                      <span>{pick("مصاريف الفرع اليوم", "Today's Branch Expenses")}</span>
                      <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-800 dark:text-amber-300 text-[11px] font-mono font-bold">
                        {n(todayBranchExpenses.length)}
                      </span>
                    </h3>
                    <div className="font-mono text-sm font-black text-amber-800 dark:text-amber-300">
                      {totalBranchExpensesToday.toLocaleString("en-US")} {isAr ? "ج.م" : "EGP"}
                    </div>
                  </div>

                  {/* Inline Add Expense Form */}
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-3 rounded-xl border border-amber-200/80 dark:border-amber-800/50 bg-card">
                    <div className="sm:col-span-5">
                      <label className="block text-[10px] font-bold text-muted-foreground mb-1">
                        {pick("وصف المصروف", "Description")}
                      </label>
                      <input
                        type="text"
                        value={newExpTitle}
                        onChange={(e) => setNewExpTitle(e.target.value)}
                        placeholder={pick("مثال: أكياس، نظافة، صيانة...", "e.g. bags, cleaning, repair...")}
                        className="w-full h-9 rounded-lg border border-border bg-background px-2.5 text-xs font-bold outline-none focus:border-amber-500"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="block text-[10px] font-bold text-muted-foreground mb-1">
                        {pick("الفئة", "Category")}
                      </label>
                      <select
                        value={newExpCategory}
                        onChange={(e) => setNewExpCategory(e.target.value)}
                        className="w-full h-9 rounded-lg border border-border bg-background px-2 text-xs font-bold outline-none focus:border-amber-500"
                      >
                        {EXPENSE_CATEGORIES.map((cat) => (
                          <option key={cat.id} value={cat.id}>
                            {cat.icon} {pick(cat.ar, cat.en)}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[10px] font-bold text-muted-foreground mb-1">
                        {pick("المبلغ (ج.م)", "Amount")}
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="0.5"
                        value={newExpAmount}
                        onChange={(e) => setNewExpAmount(e.target.value)}
                        placeholder="0"
                        className="w-full h-9 rounded-lg border border-border bg-background px-2 text-center font-mono text-xs font-black outline-none focus:border-amber-500"
                      />
                    </div>
                    <div className="sm:col-span-2 flex items-end">
                      <button
                        type="button"
                        disabled={addingExp}
                        onClick={handleAddBranchExpense}
                        className="w-full h-9 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-black inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-60"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{addingExp ? pick("حفظ...", "Saving...") : pick("إضافة", "Add")}</span>
                      </button>
                    </div>
                  </div>

                  {todayBranchExpenses.length === 0 ? (
                    <div className="py-5 text-center text-xs font-bold text-muted-foreground rounded-xl border border-dashed border-amber-300/70 dark:border-amber-800/50 bg-white/60 dark:bg-card/50">
                      {pick("لا توجد مصاريف مسجلة للفرع اليوم", "No branch expenses recorded today")}
                    </div>
                  ) : (
                    <div className="overflow-x-auto rounded-xl border border-amber-200/70 dark:border-amber-800/40 bg-card">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="border-b border-border/70 text-muted-foreground font-bold bg-muted/30">
                            <th className="py-2 px-3 text-start">{pick("البند", "Expense")}</th>
                            <th className="py-2 px-3 text-start">{pick("الفئة", "Category")}</th>
                            <th className="py-2 px-3 text-start">{pick("الحالة", "Status")}</th>
                            <th className="py-2 px-3 text-end">{pick("المبلغ", "Amount")}</th>
                            <th className="py-2 px-2 text-center w-10" />
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border/50">
                          {todayBranchExpenses.map((exp) => {
                            const catMeta = EXPENSE_CATEGORIES.find((c) => c.id === exp.category);
                            return (
                              <tr key={exp.id} className="hover:bg-muted/25">
                                <td className="py-2 px-3 font-bold text-foreground">{exp.title}</td>
                                <td className="py-2 px-3 text-muted-foreground whitespace-nowrap">
                                  {catMeta ? `${catMeta.icon} ${pick(catMeta.ar, catMeta.en)}` : exp.category}
                                </td>
                                <td className="py-2 px-3 whitespace-nowrap">
                                  <span
                                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                      exp.status === "approved"
                                        ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                        : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                                    }`}
                                  >
                                    {exp.status === "approved"
                                      ? pick("معتمد", "Approved")
                                      : pick("بانتظار الاعتماد", "Pending")}
                                  </span>
                                </td>
                                <td className="py-2 px-3 text-end font-mono font-black text-amber-700 dark:text-amber-300 whitespace-nowrap">
                                  {(Number(exp.amount) || 0).toLocaleString("en-US")} {isAr ? "ج.م" : "EGP"}
                                </td>
                                <td className="py-2 px-2 text-center">
                                  {exp.status === "pending" && (
                                    <button
                                      type="button"
                                      onClick={() => void deleteExpense(exp.id)}
                                      className="p-1 rounded-lg text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                                      title={pick("حذف المصروف", "Delete")}
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>

              {/* Right 4 cols: Summary Card + Notes + Submit */}
              <div className="lg:col-span-4 space-y-4">
                <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800/60 bg-gradient-to-br from-emerald-50 via-white to-emerald-100/60 dark:from-emerald-950/35 dark:via-card dark:to-emerald-900/20 p-4 space-y-3 shadow-xs">
                  <div className="text-center space-y-1">
                    <div className="text-xs font-black text-emerald-800 dark:text-emerald-300">
                      {pick("إجمالي الجرد الفعلي (الدرج)", "Total Physical Count")}
                    </div>
                    <div className="font-mono text-3xl font-black text-emerald-700 dark:text-emerald-300">
                      {totalPhysicalCash.toLocaleString("en-US")}{" "}
                      <span className="text-base">{isAr ? "ج.م" : "EGP"}</span>
                    </div>
                    <div className="text-[11px] font-bold text-emerald-700/80 dark:text-emerald-400">
                      {pick(`إجمالي عدد الأوراق: ${totalNotesCount} ورقة`, `Total notes: ${totalNotesCount}`)}
                    </div>
                  </div>

                  <div className="pt-2.5 border-t border-emerald-200/80 dark:border-emerald-800/50 space-y-2 text-xs">
                    <div className="flex items-center justify-between font-bold">
                      <span className="text-muted-foreground">{pick("مصاريف الفرع اليوم", "Branch Expenses")}</span>
                      <span className="font-mono text-amber-700 dark:text-amber-300">
                        + {totalBranchExpensesToday.toLocaleString("en-US")} {isAr ? "ج.م" : "EGP"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between font-black text-sm pt-1.5 border-t border-dashed border-emerald-300/70 dark:border-emerald-800/60">
                      <span className="text-foreground">{pick("الإجمالي (الدرج + المصاريف)", "Cash + Expenses")}</span>
                      <span className="font-mono text-primary">
                        {grandWithExpenses.toLocaleString("en-US")} {isAr ? "ج.م" : "EGP"}
                      </span>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-foreground mb-1.5">
                    {pick("ملاحظات مدير الفرع عند التقفيل", "Closing Notes")}
                  </label>
                  <textarea
                    value={closingNotes}
                    onChange={(e) => setClosingNotes(e.target.value)}
                    rows={3}
                    placeholder={pick("أضف أي ملاحظات حول العهدة أو المصاريف أو التقفيل...", "Add any closing notes...")}
                    className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs outline-none focus:border-primary"
                />
              </div>

              <button
                type="button"
                disabled={savingClosing}
                onClick={handleSaveDailyClosing}
                className="w-full h-11 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-sm font-black inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-60"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {savingClosing
                    ? pick("جاري الحفظ...", "Saving...")
                    : pick("اعتماد وإرسال جرد اليومية", "Submit Daily Closing Count")}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setCounts(Object.fromEntries(DENOMINATIONS.map((d) => [d, ""])));
                  setClosingNotes("");
                }}
                className="w-full h-9 rounded-xl border border-border hover:bg-muted text-xs font-bold text-muted-foreground cursor-pointer"
              >
                {pick("تفريغ العداد", "Clear Counter")}
              </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
