import { useMemo, useState } from "react";
import {
  Banknote,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Coins,
  CreditCard,
  Download,
  Printer,
  ShoppingCart,
  User,
  Wallet,
} from "lucide-react";
import * as XLSX from "xlsx";
import { toast } from "sonner";
import { useI18n } from "@/lib/i18n";
import { safeDownloadWorkbook } from "@/lib/excel-utils";

export interface MonthlySalesOrder {
  id: string;
  orderNumber?: string;
  cashierId?: string;
  cashierName?: string;
  paymentMethod?: string;
  orderPlatform?: string;
  status: string;
  total: number;
  createdAt: string;
}

export interface MonthlySalesStaff {
  id: string;
  name: string;
}

export interface CashierMonthlySalesReportProps {
  branchLabel: string;
  branchOrders: MonthlySalesOrder[];
  branchStaff?: MonthlySalesStaff[];
}

type PeriodMode = "this_month" | "last_month" | "last_30d" | "custom_month";

interface DayBucket {
  dateKey: string; // YYYY-MM-DD (Cairo)
  dayNum: number;
  ordersCount: number;
  cash: number;
  visa: number;
  instapay: number;
  other: number;
  total: number;
}

function getCairoDateKey(dateLike: string | Date): string {
  const d = typeof dateLike === "string" ? new Date(dateLike) : dateLike;
  if (Number.isNaN(d.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Cairo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(d);
  const y = parts.find((p) => p.type === "year")?.value ?? "2026";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${m}-${day}`;
}

function classifyPayment(order: MonthlySalesOrder): "cash" | "visa" | "instapay" | "other" {
  const pm = String(order.paymentMethod || "").toLowerCase().trim();
  const plat = String(order.orderPlatform || "").toLowerCase().trim();
  if (plat === "talabat" || plat === "waffarha" || plat === "elmenus" || pm === "talabat" || pm === "waffarha" || pm === "voucher") {
    return "other";
  }
  if (pm === "cash" || pm === "كاش" || pm === "نقدي") return "cash";
  if (pm === "card" || pm === "visa" || pm === "credit" || pm === "mastercard" || pm === "فيزا") return "visa";
  if (pm === "instapay" || pm === "wallet" || pm === "إنستا باي" || pm === "محفظة") return "instapay";
  return "other";
}

function fmtAmount(n: number): string {
  return n.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

function fmtEgp(n: number): string {
  return `EGP ${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
}

const WEEKDAYS_AR = ["السبت", "الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة"];
const WEEKDAYS_EN = ["Sat", "Sun", "Mon", "Tue", "Wed", "Thu", "Fri"];

const MONTHS_AR = [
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
const MONTHS_EN = [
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

export function CashierMonthlySalesReport({
  branchLabel,
  branchOrders,
  branchStaff = [],
}: CashierMonthlySalesReportProps) {
  const { lang } = useI18n();
  const isAr = lang === "ar";
  const pick = (ar: string, en: string) => (isAr ? ar : en);

  const todayCairo = useMemo(() => getCairoDateKey(new Date()), []);
  const [initYear, initMonth] = useMemo(() => {
    const [y, m] = todayCairo.split("-").map(Number);
    return [y || 2026, (m || 12) - 1];
  }, [todayCairo]);

  const [selectedCashier, setSelectedCashier] = useState<string>("all");
  const [periodMode, setPeriodMode] = useState<PeriodMode>("this_month");
  const [viewYear, setViewYear] = useState<number>(initYear);
  const [viewMonth, setViewMonth] = useState<number>(initMonth); // 0-indexed
  const [selectedDateKey, setSelectedDateKey] = useState<string>(todayCairo);

  // Build cashier dropdown options from orders + branchStaff
  const cashierOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const st of branchStaff) {
      if (st.name) map.set(st.name.trim(), st.name.trim());
    }
    for (const o of branchOrders) {
      if (o.cashierName) {
        const clean = o.cashierName.trim();
        if (clean) map.set(clean, clean);
      }
    }
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
  }, [branchOrders, branchStaff]);

  // Compute active date range keys
  const { daysList, leadingEmptyCells, headerTitle } = useMemo(() => {
    if (periodMode === "last_30d") {
      const days: Array<{ dateKey: string; dayNum: number; dateObj: Date }> = [];
      const base = new Date(`${todayCairo}T12:00:00Z`);
      for (let i = 29; i >= 0; i--) {
        const d = new Date(base);
        d.setUTCDate(base.getUTCDate() - i);
        const key = d.toISOString().slice(0, 10);
        days.push({ dateKey: key, dayNum: d.getUTCDate(), dateObj: d });
      }
      const firstDow = days[0] ? (days[0].dateObj.getUTCDay() + 1) % 7 : 0; // Sat=0 .. Fri=6
      return {
        daysList: days,
        leadingEmptyCells: firstDow,
        headerTitle: pick("آخر 30 يوم (30 يوم)", "Last 30 Days (30 days)"),
      };
    }

    const totalDays = new Date(Date.UTC(viewYear, viewMonth + 1, 0)).getUTCDate();
    const days: Array<{ dateKey: string; dayNum: number; dateObj: Date }> = [];
    for (let day = 1; day <= totalDays; day++) {
      const d = new Date(Date.UTC(viewYear, viewMonth, day, 12, 0, 0));
      const key = `${viewYear}-${String(viewMonth + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      days.push({ dateKey: key, dayNum: day, dateObj: d });
    }
    const firstDow = days[0] ? (days[0].dateObj.getUTCDay() + 1) % 7 : 0; // Sat=0 .. Fri=6
    const monthLabel = `${isAr ? MONTHS_AR[viewMonth] : MONTHS_EN[viewMonth]} ${viewYear}`;
    return {
      daysList: days,
      leadingEmptyCells: firstDow,
      headerTitle: `${monthLabel} (${totalDays} ${pick("يوم", "days")})`,
    };
  }, [periodMode, viewYear, viewMonth, todayCairo, isAr]);

  const activeKeySet = useMemo(() => new Set(daysList.map((d) => d.dateKey)), [daysList]);

  // Bucket orders per day for selected cashier & range
  const { dayBucketsMap, summaryTotals } = useMemo(() => {
    const map = new Map<string, DayBucket>();
    for (const d of daysList) {
      map.set(d.dateKey, {
        dateKey: d.dateKey,
        dayNum: d.dayNum,
        ordersCount: 0,
        cash: 0,
        visa: 0,
        instapay: 0,
        other: 0,
        total: 0,
      });
    }

    let ordersCount = 0;
    let cash = 0;
    let visa = 0;
    let instapay = 0;
    let other = 0;
    let total = 0;

    for (const o of branchOrders) {
      if (o.status === "cancelled") continue;
      if (selectedCashier !== "all" && (o.cashierName || "").trim() !== selectedCashier) continue;
      const key = getCairoDateKey(o.createdAt);
      if (!activeKeySet.has(key)) continue;

      const bucket = map.get(key);
      if (!bucket) continue;
      const amt = Number(o.total) || 0;
      const kind = classifyPayment(o);

      bucket.ordersCount += 1;
      bucket.total += amt;
      bucket[kind] += amt;

      ordersCount += 1;
      total += amt;
      if (kind === "cash") cash += amt;
      else if (kind === "visa") visa += amt;
      else if (kind === "instapay") instapay += amt;
      else other += amt;
    }

    return {
      dayBucketsMap: map,
      summaryTotals: { ordersCount, cash, visa, instapay, other, total },
    };
  }, [branchOrders, selectedCashier, daysList, activeKeySet]);

  // Resolve currently selected day details
  const activeDayBucket: DayBucket = useMemo(() => {
    if (dayBucketsMap.has(selectedDateKey)) {
      return dayBucketsMap.get(selectedDateKey)!;
    }
    // Fallback to latest day with orders or last day in period
    const withOrders = [...dayBucketsMap.values()].filter((b) => b.ordersCount > 0);
    if (withOrders.length > 0) return withOrders[withOrders.length - 1]!;
    const fallback = daysList[daysList.length - 1];
    return (
      (fallback && dayBucketsMap.get(fallback.dateKey)) || {
        dateKey: todayCairo,
        dayNum: 1,
        ordersCount: 0,
        cash: 0,
        visa: 0,
        instapay: 0,
        other: 0,
        total: 0,
      }
    );
  }, [dayBucketsMap, selectedDateKey, daysList, todayCairo]);

  const selectedDayFormatted = useMemo(() => {
    try {
      const d = new Date(`${activeDayBucket.dateKey}T12:00:00Z`);
      return d.toLocaleDateString(isAr ? "ar-EG" : "en-GB", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      });
    } catch {
      return activeDayBucket.dateKey;
    }
  }, [activeDayBucket.dateKey, isAr]);

  const pct = (part: number, whole: number) =>
    whole > 0 ? `${((part / whole) * 100).toFixed(1)}%` : "0.0%";

  const shiftMonth = (delta: number) => {
    const d = new Date(Date.UTC(viewYear, viewMonth + delta, 1));
    setViewYear(d.getUTCFullYear());
    setViewMonth(d.getUTCMonth());
    setPeriodMode("custom_month");
  };

  const selectThisMonth = () => {
    setViewYear(initYear);
    setViewMonth(initMonth);
    setPeriodMode("this_month");
    setSelectedDateKey(todayCairo);
  };

  const selectLastMonth = () => {
    const d = new Date(Date.UTC(initYear, initMonth - 1, 1));
    setViewYear(d.getUTCFullYear());
    setViewMonth(d.getUTCMonth());
    setPeriodMode("last_month");
  };

  const handleExportExcel = () => {
    try {
      const rows = daysList.map((d) => {
        const b = dayBucketsMap.get(d.dateKey);
        return {
          [pick("التاريخ", "Date")]: d.dateKey,
          [pick("الكاشير", "Cashier")]:
            selectedCashier === "all" ? pick("الكل", "All") : selectedCashier,
          [pick("عدد الطلبات", "Orders")]: b?.ordersCount ?? 0,
          [pick("الكاش (ج.م)", "Cash (EGP)")]: b?.cash ?? 0,
          [pick("الفيزا (ج.م)", "Visa (EGP)")]: b?.visa ?? 0,
          [pick("إنستا باي (ج.م)", "InstaPay (EGP)")]: b?.instapay ?? 0,
          [pick("طرق دفع أخرى (ج.م)", "Other (EGP)")]: b?.other ?? 0,
          [pick("إجمالي المبيعات (ج.م)", "Total Sales (EGP)")]: b?.total ?? 0,
        };
      });
      const ws = XLSX.utils.json_to_sheet(rows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Monthly Cashier Sales");
      safeDownloadWorkbook(wb, `cashier-monthly-sales-${viewYear}-${viewMonth + 1}.xlsx`);
      toast.success(pick("تم تصدير التقرير الشهري إلى Excel", "Monthly report exported to Excel"));
    } catch {
      toast.error(pick("تعذر تصدير الملف", "Failed to export Excel"));
    }
  };

  const monthSelectLabel = `${isAr ? MONTHS_AR[viewMonth] : MONTHS_EN[viewMonth]} ${viewYear}`;
  const weekdays = isAr ? WEEKDAYS_AR : WEEKDAYS_EN;

  return (
    <div className="space-y-4" dir={isAr ? "rtl" : "ltr"}>
      {/* Header + Toolbar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-black text-slate-900">
              {pick("مبيعات الكاشير – عرض شهري", "Cashier Sales – Monthly View")}
            </h2>
            <p className="text-xs text-slate-500">
              {pick("التقارير / مبيعات الكاشير", "Reports / Cashier Sales")} • {branchLabel}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Download className="h-4 w-4 text-slate-500" />
              {pick("تصدير", "Export")}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Printer className="h-4 w-4 text-slate-500" />
              {pick("طباعة", "Print")}
            </button>
          </div>
        </div>

        {/* Filters Row */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Cashier Dropdown */}
            <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1.5">
              <User className="h-4 w-4 text-slate-500 shrink-0" />
              <div className="flex flex-col">
                <span className="text-[10px] font-semibold text-slate-400">
                  {pick("الكاشير", "Cashier")}
                </span>
                <select
                  value={selectedCashier}
                  onChange={(e) => setSelectedCashier(e.target.value)}
                  className="bg-transparent text-xs font-bold text-slate-800 focus:outline-none cursor-pointer min-w-[140px]"
                >
                  <option value="all">{pick("جميع الكاشيرية", "All Cashiers")}</option>
                  {cashierOptions.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Month Picker */}
            <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1.5">
              <Calendar className="h-4 w-4 text-slate-500 shrink-0" />
              <div className="flex flex-col">
                <span className="text-[10px] font-semibold text-slate-400">
                  {pick("الشهر", "Month")}
                </span>
                <span className="text-xs font-bold text-slate-800">{monthSelectLabel}</span>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50 cursor-pointer"
                title={pick("الشهر السابق", "Previous Month")}
              >
                {isAr ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={() => shiftMonth(1)}
                className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50 cursor-pointer"
                title={pick("الشهر التالي", "Next Month")}
              >
                {isAr ? <ChevronLeft className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {/* Quick Period Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPeriodMode("last_30d")}
              className={`rounded-xl px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
                periodMode === "last_30d"
                  ? "bg-purple-700 text-white shadow-sm"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              {pick("آخر 30 يوم", "Last 30 Days")}
            </button>
            <button
              type="button"
              onClick={selectThisMonth}
              className={`rounded-xl px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
                periodMode === "this_month"
                  ? "bg-purple-700 text-white shadow-sm"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              {pick("هذا الشهر", "This Month")}
            </button>
            <button
              type="button"
              onClick={selectLastMonth}
              className={`rounded-xl px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
                periodMode === "last_month"
                  ? "bg-purple-700 text-white shadow-sm"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              {pick("الشهر الماضي", "Last Month")}
            </button>
          </div>
        </div>
      </div>

      {/* 6 KPI Summary Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {/* Total Sales (Deep Purple Gradient) */}
        <div className="flex items-center justify-between rounded-2xl bg-gradient-to-br from-purple-900 via-purple-800 to-indigo-900 p-4 text-white shadow-sm">
          <div>
            <div className="text-[11px] font-semibold text-purple-200">
              {pick("إجمالي المبيعات", "Total Sales")}
            </div>
            <div className="mt-1 text-lg font-black tracking-tight" dir="ltr">
              {fmtEgp(summaryTotals.total)}
            </div>
          </div>
          <Coins className="h-6 w-6 text-purple-200 shrink-0" />
        </div>

        {/* Other Payments */}
        <div className="flex items-center justify-between rounded-2xl border border-amber-200/80 bg-amber-50/70 p-4 shadow-xs">
          <div>
            <div className="text-[11px] font-semibold text-amber-900/70">
              {pick("طرق دفع أخرى", "Other Payments")}
            </div>
            <div className="mt-1 text-base font-black text-slate-900" dir="ltr">
              {fmtEgp(summaryTotals.other)}
            </div>
          </div>
          <Wallet className="h-5 w-5 text-amber-600 shrink-0" />
        </div>

        {/* InstaPay */}
        <div className="flex items-center justify-between rounded-2xl border border-fuchsia-200/80 bg-fuchsia-50/70 p-4 shadow-xs">
          <div>
            <div className="text-[11px] font-semibold text-fuchsia-900/70">
              {pick("إجمالي إنستا باي", "Total InstaPay")}
            </div>
            <div className="mt-1 text-base font-black text-slate-900" dir="ltr">
              {fmtEgp(summaryTotals.instapay)}
            </div>
          </div>
          <span className="text-base font-black italic text-purple-700 shrink-0">IP</span>
        </div>

        {/* Visa */}
        <div className="flex items-center justify-between rounded-2xl border border-blue-200/80 bg-blue-50/70 p-4 shadow-xs">
          <div>
            <div className="text-[11px] font-semibold text-blue-900/70">
              {pick("إجمالي الفيزا", "Total Visa")}
            </div>
            <div className="mt-1 text-base font-black text-slate-900" dir="ltr">
              {fmtEgp(summaryTotals.visa)}
            </div>
          </div>
          <CreditCard className="h-5 w-5 text-blue-600 shrink-0" />
        </div>

        {/* Cash */}
        <div className="flex items-center justify-between rounded-2xl border border-emerald-200/80 bg-emerald-50/70 p-4 shadow-xs">
          <div>
            <div className="text-[11px] font-semibold text-emerald-900/70">
              {pick("إجمالي الكاش", "Total Cash")}
            </div>
            <div className="mt-1 text-base font-black text-slate-900" dir="ltr">
              {fmtEgp(summaryTotals.cash)}
            </div>
          </div>
          <Banknote className="h-5 w-5 text-emerald-600 shrink-0" />
        </div>

        {/* Total Orders */}
        <div className="flex items-center justify-between rounded-2xl border border-purple-200/80 bg-purple-50/70 p-4 shadow-xs">
          <div>
            <div className="text-[11px] font-semibold text-purple-900/70">
              {pick("إجمالي الطلبات", "Total Orders")}
            </div>
            <div className="mt-1 text-lg font-black text-purple-900">
              {summaryTotals.ordersCount.toLocaleString("en-US")}
            </div>
          </div>
          <ShoppingCart className="h-5 w-5 text-purple-700 shrink-0" />
        </div>
      </div>

      {/* Main Split: Calendar Grid + Selected Day Details Sidebar */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 items-start">
        {/* Selected Day Details Sidebar (shows on start/right in RTL, or top on mobile) */}
        <div className="lg:col-span-3 lg:order-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
          {/* Header */}
          <div className="rounded-xl bg-purple-100/80 p-3.5">
            <div className="flex items-center gap-2 text-purple-900 font-black text-base">
              <Calendar className="h-5 w-5 text-purple-700" />
              <span>{pick("تفاصيل اليوم", "Day Details")}</span>
            </div>
            <div className="mt-1 text-xs font-semibold text-purple-800/80">
              {selectedDayFormatted}
            </div>
          </div>

          {/* Orders count */}
          <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/80 p-3.5">
            <div>
              <div className="text-xs font-semibold text-slate-500">
                {pick("إجمالي الطلبات", "Total Orders")}
              </div>
              <div className="mt-0.5 text-2xl font-black text-purple-900">
                {activeDayBucket.ordersCount.toLocaleString("en-US")}
              </div>
            </div>
            <ShoppingCart className="h-6 w-6 text-purple-700" />
          </div>

          {/* Payment Breakdown Rows */}
          <div className="space-y-2">
            {/* Cash */}
            <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/60 px-3 py-2.5">
              <div className="flex items-center gap-2">
                <Banknote className="h-4 w-4 text-emerald-600 shrink-0" />
                <span className="text-xs font-bold text-slate-700">{pick("الكاش", "Cash")}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-black text-slate-900" dir="ltr">
                  {fmtEgp(activeDayBucket.cash)}
                </span>
                <span className="rounded-md bg-slate-200/70 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
                  {pct(activeDayBucket.cash, activeDayBucket.total)}
                </span>
              </div>
            </div>

            {/* Visa */}
            <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/60 px-3 py-2.5">
              <div className="flex items-center gap-2">
                <CreditCard className="h-4 w-4 text-blue-600 shrink-0" />
                <span className="text-xs font-bold text-slate-700">{pick("الفيزا", "Visa")}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-black text-slate-900" dir="ltr">
                  {fmtEgp(activeDayBucket.visa)}
                </span>
                <span className="rounded-md bg-slate-200/70 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
                  {pct(activeDayBucket.visa, activeDayBucket.total)}
                </span>
              </div>
            </div>

            {/* InstaPay */}
            <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/60 px-3 py-2.5">
              <div className="flex items-center gap-2">
                <span className="text-xs font-black italic text-purple-700 w-4 text-center">IP</span>
                <span className="text-xs font-bold text-slate-700">
                  {pick("إنستا باي", "InstaPay")}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-black text-slate-900" dir="ltr">
                  {fmtEgp(activeDayBucket.instapay)}
                </span>
                <span className="rounded-md bg-slate-200/70 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
                  {pct(activeDayBucket.instapay, activeDayBucket.total)}
                </span>
              </div>
            </div>

            {/* Other */}
            <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/60 px-3 py-2.5">
              <div className="flex items-center gap-2">
                <Wallet className="h-4 w-4 text-amber-600 shrink-0" />
                <span className="text-xs font-bold text-slate-700">
                  {pick("طرق دفع أخرى", "Other")}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-black text-slate-900" dir="ltr">
                  {fmtEgp(activeDayBucket.other)}
                </span>
                <span className="rounded-md bg-slate-200/70 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
                  {pct(activeDayBucket.other, activeDayBucket.total)}
                </span>
              </div>
            </div>
          </div>

          {/* Day Total Sales */}
          <div className="flex items-center justify-between rounded-xl bg-purple-100/90 p-4 border border-purple-200">
            <div>
              <div className="text-xs font-bold text-purple-800">
                {pick("إجمالي المبيعات", "Total Sales")}
              </div>
              <div className="mt-1 text-xl font-black text-purple-950" dir="ltr">
                {fmtEgp(activeDayBucket.total)}
              </div>
            </div>
            <Coins className="h-6 w-6 text-purple-700" />
          </div>
        </div>

        {/* Monthly Calendar Grid */}
        <div className="lg:col-span-9 lg:order-1 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
          {/* Calendar Header */}
          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              {isAr ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
            </button>
            <h3 className="text-sm font-black text-slate-900">{headerTitle}</h3>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              {isAr ? <ChevronLeft className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
            </button>
          </div>

          {/* Weekday Headers */}
          <div className="grid grid-cols-7 gap-2">
            {weekdays.map((day) => (
              <div
                key={day}
                className="rounded-lg bg-slate-100/90 py-1.5 text-center text-xs font-bold text-slate-600"
              >
                {day}
              </div>
            ))}
          </div>

          {/* Calendar Cells */}
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2">
            {Array.from({ length: leadingEmptyCells }).map((_, idx) => (
              <div
                key={`empty-${idx}`}
                className="hidden md:block min-h-[104px] rounded-xl border border-slate-100 bg-slate-50/40"
              />
            ))}

            {daysList.map((d) => {
              const bucket = dayBucketsMap.get(d.dateKey)!;
              const isSelected = activeDayBucket.dateKey === d.dateKey;
              const hasActivity = bucket.ordersCount > 0;

              return (
                <button
                  key={d.dateKey}
                  type="button"
                  onClick={() => setSelectedDateKey(d.dateKey)}
                  className={`min-h-[104px] rounded-xl border p-2.5 text-start transition-all cursor-pointer flex flex-col justify-between ${
                    isSelected
                      ? "border-purple-500 bg-purple-100/70 ring-2 ring-purple-300 shadow-xs"
                      : hasActivity
                        ? "border-slate-200 bg-white hover:border-purple-300 hover:bg-purple-50/30"
                        : "border-slate-100 bg-slate-50/50 hover:border-slate-200"
                  }`}
                >
                  {/* Day # + Orders count */}
                  <div className="flex items-center justify-between gap-1 w-full">
                    <span
                      className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-black shrink-0 ${
                        isSelected
                          ? "bg-emerald-900 text-white shadow-xs ring-2 ring-emerald-300"
                          : hasActivity
                            ? "bg-emerald-800 text-white"
                            : "bg-emerald-900/60 text-white"
                      }`}
                    >
                      {d.dayNum}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-bold ${
                        hasActivity ? "text-slate-700" : "text-slate-300"
                      }`}
                    >
                      <ShoppingCart className="h-3 w-3" />
                      {bucket.ordersCount}
                    </span>
                  </div>

                  {/* 3 Payment Lines */}
                  <div className="mt-2 space-y-1 text-[11px] font-mono w-full">
                    <div className="flex items-center justify-between gap-1">
                      <Banknote
                        className={`h-3 w-3 shrink-0 ${
                          bucket.cash > 0 ? "text-emerald-600" : "text-slate-300"
                        }`}
                      />
                      <span
                        className={`font-bold truncate ${
                          bucket.cash > 0 ? "text-slate-800" : "text-slate-300"
                        }`}
                      >
                        {fmtAmount(bucket.cash)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-1">
                      <CreditCard
                        className={`h-3 w-3 shrink-0 ${
                          bucket.visa > 0 ? "text-blue-600" : "text-slate-300"
                        }`}
                      />
                      <span
                        className={`font-bold truncate ${
                          bucket.visa > 0 ? "text-slate-800" : "text-slate-300"
                        }`}
                      >
                        {fmtAmount(bucket.visa)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={`text-[10px] font-black italic shrink-0 ${
                          bucket.instapay > 0 ? "text-purple-700" : "text-slate-300"
                        }`}
                      >
                        IP
                      </span>
                      <span
                        className={`font-bold truncate ${
                          bucket.instapay > 0 ? "text-slate-800" : "text-slate-300"
                        }`}
                      >
                        {fmtAmount(bucket.instapay)}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
