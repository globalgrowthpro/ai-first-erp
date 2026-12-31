import { useMemo, useState } from "react";
import {
  Banknote,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  ShoppingCart,
  Smartphone,
  Package,
  Ticket,
  Wallet,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";
import type { AdminPosOrder } from "@/lib/pos-orders-store";
import { DEFAULT_OPERATING_WINDOW, getBusinessDateKey } from "@/lib/pos-business-day-store";

interface BranchMonthlyOrdersCalendarProps {
  branchOrders: AdminPosOrder[];
}

const AR_MONTHS = [
  "يناير",
  "فبراير",
  "مارس",
  "أبريل",
  "مايو",
  "يونيو",
  "يوليو",
  "أغسطس",
  "سبتمبر",
  "أكتوبر",
  "نوفمبر",
  "ديسمبر",
];

const EN_MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

// Week starting Saturday (RTL Egyptian business week)
const WEEKDAYS_AR = ["السبت", "الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة"];
const WEEKDAYS_EN = ["Sat", "Sun", "Mon", "Tue", "Wed", "Thu", "Fri"];

interface DayCounts {
  total: number;
  cash: number;
  card: number;
  wallet: number;
  talabat: number;
  waffarha: number;
  other: number;
}

function classifyOrderBucket(o: AdminPosOrder): keyof Omit<DayCounts, "total"> {
  const pm = String(o.paymentMethod || "cash").toLowerCase().trim();
  const pl = String(o.orderPlatform || "").toLowerCase().trim();
  if (pm === "talabat" || pl === "talabat") return "talabat";
  if (pm === "waffarha_voucher" || pm === "waffarha" || pl === "waffarha") return "waffarha";
  if (pm === "cash") return "cash";
  if (
    pm === "card" ||
    pm === "visa" ||
    pm === "visa_bank_misr" ||
    pm === "visa_talabat" ||
    pm === "custom_1798313018345"
  ) {
    return "card";
  }
  if (
    pm === "wallet" ||
    pm === "instapay" ||
    pm === "vodafone_cash" ||
    pm === "custom_1798315874844"
  ) {
    return "wallet";
  }
  return "other";
}

export function BranchMonthlyOrdersCalendar({ branchOrders }: BranchMonthlyOrdersCalendarProps) {
  const { pick, n, lang } = useI18n();
  const isAr = lang === "ar";

  const initialToday = getBusinessDateKey(new Date(), DEFAULT_OPERATING_WINDOW);
  const [viewYear, setViewYear] = useState(() => Number(initialToday.slice(0, 4)) || 2026);
  const [viewMonth, setViewMonth] = useState(() => Number(initialToday.slice(5, 7)) || 12); // 1..12

  const daysInMonth = useMemo(() => new Date(Date.UTC(viewYear, viewMonth, 0)).getUTCDate(), [viewYear, viewMonth]);

  // JS getUTCDay(): 0=Sun..6=Sat -> map to Saturday-first index: Sat=0, Sun=1, ..., Fri=6
  const leadingEmptyCells = useMemo(() => {
    const jsDay = new Date(Date.UTC(viewYear, viewMonth - 1, 1)).getUTCDay();
    return (jsDay + 1) % 7;
  }, [viewYear, viewMonth]);

  const monthPrefix = `${viewYear}-${String(viewMonth).padStart(2, "0")}`;

  // Group ORDER COUNTS ONLY by business date (ZERO money!)
  const { dayMap, monthTotals } = useMemo(() => {
    const map = new Map<number, DayCounts>();
    const totals: DayCounts = {
      total: 0,
      cash: 0,
      card: 0,
      wallet: 0,
      talabat: 0,
      waffarha: 0,
      other: 0,
    };

    for (const o of branchOrders) {
      if (o.status === "cancelled" || !o.createdAt) continue;
      const bDay = getBusinessDateKey(o.createdAt, DEFAULT_OPERATING_WINDOW);
      if (!bDay.startsWith(monthPrefix)) continue;
      const dayNum = Number(bDay.slice(8, 10));
      if (!Number.isFinite(dayNum) || dayNum < 1 || dayNum > 31) continue;

      const cur = map.get(dayNum) || {
        total: 0,
        cash: 0,
        card: 0,
        wallet: 0,
        talabat: 0,
        waffarha: 0,
        other: 0,
      };
      const bucket = classifyOrderBucket(o);
      cur.total += 1;
      cur[bucket] += 1;
      map.set(dayNum, cur);

      totals.total += 1;
      totals[bucket] += 1;
    }

    return { dayMap: map, monthTotals: totals };
  }, [branchOrders, monthPrefix]);

  const goPrevMonth = () => {
    if (viewMonth === 1) {
      setViewYear((y) => y - 1);
      setViewMonth(12);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 12) {
      setViewYear((y) => y + 1);
      setViewMonth(1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const monthTitle = isAr
    ? `${AR_MONTHS[viewMonth - 1]} ${viewYear} (${daysInMonth} يوم)`
    : `${EN_MONTHS[viewMonth - 1]} ${viewYear} (${daysInMonth} days)`;

  const summaryItems = [
    { key: "total", label: pick("إجمالي الطلبات", "Total Orders"), value: monthTotals.total, cls: "bg-primary/10 text-primary border-primary/20", Icon: ShoppingCart },
    { key: "cash", label: pick("كاش", "Cash"), value: monthTotals.cash, cls: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-300 dark:border-emerald-800/50", Icon: Banknote },
    { key: "card", label: pick("فيزا / بطاقة", "Card"), value: monthTotals.card, cls: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/30 dark:text-blue-300 dark:border-blue-800/50", Icon: CreditCard },
    { key: "wallet", label: pick("إنستاباي / محفظة", "Wallet / IP"), value: monthTotals.wallet, cls: "bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/30 dark:text-purple-300 dark:border-purple-800/50", Icon: Smartphone },
    { key: "talabat", label: pick("طلبات", "Talabat"), value: monthTotals.talabat, cls: "bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/30 dark:text-orange-300 dark:border-orange-800/50", Icon: Package },
    { key: "waffarha", label: pick("وفرها", "Waffarha"), value: monthTotals.waffarha, cls: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/30 dark:text-rose-300 dark:border-rose-800/50", Icon: Ticket },
    { key: "other", label: pick("أخرى", "Other"), value: monthTotals.other, cls: "bg-slate-50 text-slate-700 border-slate-200 dark:bg-slate-900/40 dark:text-slate-300 dark:border-slate-700", Icon: Wallet },
  ].filter((item) => item.key === "total" || item.value > 0);

  return (
    <div className="surface-panel rounded-2xl border border-border/80 bg-card p-4 sm:p-5 space-y-4 shadow-xs">
      {/* Month Navigator Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="size-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <CalendarDays className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-black text-foreground">
              {pick("التقويم الشهري لأعداد الطلبات", "Monthly Orders Count Calendar")}
            </h2>
            <p className="text-[11px] text-muted-foreground">
              {pick("عدد الطلبات فقط حسب طريقة الدفع لكل يوم (بدون أي مبالغ مالية)", "Daily order counts by payment method (no financial amounts)")}
            </p>
          </div>
        </div>

        <div className="inline-flex items-center gap-2">
          <button
            type="button"
            onClick={goPrevMonth}
            className="size-8 rounded-lg border border-border hover:bg-muted flex items-center justify-center cursor-pointer"
            aria-label="prev month"
          >
            {isAr ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
          <span className="text-sm font-black text-foreground min-w-[165px] text-center">
            {monthTitle}
          </span>
          <button
            type="button"
            onClick={goNextMonth}
            className="size-8 rounded-lg border border-border hover:bg-muted flex items-center justify-center cursor-pointer"
            aria-label="next month"
          >
            {isAr ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Month Totals Strip (COUNTS ONLY, hides 0 methods) */}
      <div className="flex flex-wrap gap-2">
        {summaryItems.map((it) => {
          const Icon = it.Icon;
          return (
            <div
              key={it.key}
              className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-bold ${it.cls}`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{it.label}:</span>
              <span className="font-mono font-black">{n(it.value)}</span>
            </div>
          );
        })}
      </div>

      {/* Weekday Headers */}
      <div className="overflow-x-auto">
        <div className="min-w-[760px] space-y-2">
          <div className="grid grid-cols-7 gap-2">
            {(isAr ? WEEKDAYS_AR : WEEKDAYS_EN).map((dayLabel) => (
              <div
                key={dayLabel}
                className="rounded-lg bg-muted/60 py-1.5 text-center text-xs font-black text-muted-foreground"
              >
                {dayLabel}
              </div>
            ))}
          </div>

          {/* Calendar Grid */}
          <div className="grid grid-cols-7 gap-2">
            {Array.from({ length: leadingEmptyCells }).map((_, idx) => (
              <div
                key={`empty-${idx}`}
                className="rounded-xl border border-border/30 bg-muted/15 min-h-[116px]"
              />
            ))}

            {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((dayNum) => {
              const stats = dayMap.get(dayNum);
              const hasOrders = Boolean(stats && stats.total > 0);
              const rows = stats
                ? [
                    { key: "cash", label: pick("كاش", "Cash"), count: stats.cash, color: "text-emerald-600 dark:text-emerald-400", Icon: Banknote },
                    { key: "card", label: pick("فيزا", "Card"), count: stats.card, color: "text-blue-600 dark:text-blue-400", Icon: CreditCard },
                    { key: "wallet", label: pick("IP", "IP"), count: stats.wallet, color: "text-purple-600 dark:text-purple-400", isIp: true, Icon: Smartphone },
                    { key: "talabat", label: pick("طلبات", "Talabat"), count: stats.talabat, color: "text-orange-600 dark:text-orange-400", Icon: Package },
                    { key: "waffarha", label: pick("وفرها", "Waffarha"), count: stats.waffarha, color: "text-rose-600 dark:text-rose-400", Icon: Ticket },
                    { key: "other", label: pick("أخرى", "Other"), count: stats.other, color: "text-slate-600 dark:text-slate-400", Icon: Wallet },
                  ].filter((r) => r.count > 0)
                : [];

              return (
                <div
                  key={dayNum}
                  className={`rounded-xl border p-2.5 min-h-[116px] flex flex-col gap-1.5 transition-all ${
                    hasOrders
                      ? "border-border/80 bg-card hover:border-primary/40 shadow-2xs"
                      : "border-border/40 bg-muted/20"
                  }`}
                >
                  {/* Day badge + Total orders */}
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className={`size-6 rounded-full flex items-center justify-center text-[11px] font-mono font-black ${
                        hasOrders
                          ? "bg-emerald-700 text-white"
                          : "bg-muted text-muted-foreground"
                      }`}
                    >
                      {dayNum}
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono text-xs font-black text-foreground">
                      <ShoppingCart className="w-3 h-3 text-muted-foreground" />
                      {n(stats?.total || 0)}
                    </span>
                  </div>

                  {/* Per-payment-method order counts (zero rows hidden!) */}
                  {rows.length === 0 ? (
                    <div className="flex-1 flex items-center justify-center text-[10px] font-bold text-muted-foreground/60">
                      —
                    </div>
                  ) : (
                    <div className="space-y-1 pt-0.5 border-t border-border/40">
                      {rows.map((r) => {
                        const Icon = r.Icon;
                        return (
                          <div
                            key={r.key}
                            className="flex items-center justify-between text-[11px] font-bold"
                          >
                            <span className={`inline-flex items-center gap-1 ${r.color}`}>
                              {r.isIp ? (
                                <span className="font-mono font-black italic text-[10px]">IP</span>
                              ) : (
                                <Icon className="w-3 h-3" />
                              )}
                              <span className="text-[10px] text-muted-foreground">{r.isIp ? "" : r.label}</span>
                            </span>
                            <span className="font-mono font-black text-foreground">
                              {n(r.count)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
