import { useState, useMemo } from "react";
import {
  ShoppingCart,
  Coins,
  Truck,
  Tag,
  XCircle,
  RotateCcw,
  Download,
  Printer,
  Calendar,
  Clock,
  Store,
  Headphones,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { Btn } from "@/components/kit";
import type { Branch } from "@/lib/inventory-store";
import type { CallCenterOrder } from "@/lib/call-center-store";
import { getBusinessDateKey, isWithinBusinessWindow } from "@/lib/pos-business-day-store";
import * as XLSX from "xlsx";

interface Props {
  orders: CallCenterOrder[];
  branches: Branch[];
}

const PM_COLORS: Record<string, { color: string; ar: string; en: string }> = {
  cash: { color: "#0ea5e9", ar: "كاش", en: "Cash" },
  visa: { color: "#10b981", ar: "فيزا", en: "Visa" },
  credit: { color: "#f59e0b", ar: "آجل", en: "Credit" },
  wallet: { color: "#8b5cf6", ar: "محفظة", en: "Wallet" },
};

export function CallCenterDailyClosingTab({ orders, branches }: Props) {
  const { pick, money, n } = useI18n();
  const [selectedDate, setSelectedDate] = useState<string>(() => getBusinessDateKey(new Date()));
  const [branchFilter, setBranchFilter] = useState("all");
  const [agentFilter, setAgentFilter] = useState("all");

  const agents = useMemo(() => {
    const set = new Set<string>();
    orders.forEach((o) => {
      if (o.agentName) set.add(o.agentName);
    });
    return Array.from(set);
  }, [orders]);

  // Filter by 9:00 AM -> 5:00 AM next day business window
  const dayOrders = useMemo(() => {
    return orders.filter((o) => {
      if (o.status === "draft") return false;
      if (branchFilter !== "all" && o.branchId !== branchFilter) return false;
      if (agentFilter !== "all" && o.agentName !== agentFilter) return false;
      return isWithinBusinessWindow(o.createdAt, selectedDate);
    });
  }, [orders, selectedDate, branchFilter, agentFilter]);

  const metrics = useMemo(() => {
    const valid = dayOrders.filter((o) => o.status !== "cancelled" && o.status !== "returned");
    const cancelled = dayOrders.filter((o) => o.status === "cancelled");
    const returned = dayOrders.filter((o) => o.status === "returned");

    const totalSales = valid.reduce((s, o) => s + o.totalAmount, 0);
    const totalDelivery = valid.reduce((s, o) => s + Math.max(0, o.deliveryFee - o.deliveryDiscount), 0);
    const totalDiscounts = valid.reduce((s, o) => s + o.discountAmount + o.deliveryDiscount, 0);
    const cancelledVal = cancelled.reduce((s, o) => s + o.totalAmount, 0);
    const returnedVal = returned.reduce((s, o) => s + o.totalAmount, 0);
    const avgOrder = valid.length > 0 ? totalSales / valid.length : 0;

    return {
      totalOrders: dayOrders.length,
      validCount: valid.length,
      totalSales,
      totalDelivery,
      totalDiscounts,
      cancelledCount: cancelled.length,
      cancelledVal,
      returnedCount: returned.length,
      returnedVal,
      avgOrder,
      cancelRate: dayOrders.length > 0 ? (cancelled.length / dayOrders.length) * 100 : 0,
      returnRate: dayOrders.length > 0 ? (returned.length / dayOrders.length) * 100 : 0,
    };
  }, [dayOrders]);

  // Payment method distribution
  const paymentBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    dayOrders
      .filter((o) => o.status !== "cancelled" && o.status !== "returned")
      .forEach((o) => {
        const key = o.paymentMethod || "cash";
        map.set(key, (map.get(key) || 0) + o.totalAmount);
      });
    const denom = Math.max(1, metrics.totalSales);
    return Array.from(map.entries()).map(([key, amount]) => {
      const meta = PM_COLORS[key] || { color: "#64748b", ar: key, en: key };
      return {
        key,
        ar: meta.ar,
        en: meta.en,
        color: meta.color,
        amount,
        pct: (amount / denom) * 100,
      };
    });
  }, [dayOrders, metrics.totalSales]);

  // Per-branch breakdown table
  const branchRows = useMemo(() => {
    const map = new Map<
      string,
      { id: string; ar: string; en: string; orders: number; sales: number; delivery: number; discounts: number; cancelled: number; returned: number }
    >();
    dayOrders.forEach((o) => {
      const cur = map.get(o.branchId) || {
        id: o.branchId,
        ar: o.branchNameAr,
        en: o.branchNameEn,
        orders: 0,
        sales: 0,
        delivery: 0,
        discounts: 0,
        cancelled: 0,
        returned: 0,
      };
      cur.orders += 1;
      if (o.status === "cancelled") {
        cur.cancelled += 1;
      } else if (o.status === "returned") {
        cur.returned += 1;
      } else {
        cur.sales += o.totalAmount;
        cur.delivery += Math.max(0, o.deliveryFee - o.deliveryDiscount);
        cur.discounts += o.discountAmount + o.deliveryDiscount;
      }
      map.set(o.branchId, cur);
    });
    return Array.from(map.values()).sort((a, b) => b.sales - a.sales);
  }, [dayOrders]);

  // Per-agent performance table
  const agentRows = useMemo(() => {
    const map = new Map<
      string,
      { name: string; orders: number; sales: number; cancelled: number; returned: number }
    >();
    dayOrders.forEach((o) => {
      const cur = map.get(o.agentName) || {
        name: o.agentName,
        orders: 0,
        sales: 0,
        cancelled: 0,
        returned: 0,
      };
      cur.orders += 1;
      if (o.status === "cancelled") cur.cancelled += 1;
      else if (o.status === "returned") cur.returned += 1;
      else cur.sales += o.totalAmount;
      map.set(o.agentName, cur);
    });
    return Array.from(map.values()).sort((a, b) => b.sales - a.sales);
  }, [dayOrders]);

  // Hourly sales buckets across 09:00 AM -> 05:00 AM (+1 day) business day
  const hourlyBuckets = useMemo(() => {
    const slots = [
      { label: "09:00 ص", hours: [9, 10] },
      { label: "11:00 ص", hours: [11, 12] },
      { label: "01:00 م", hours: [13, 14] },
      { label: "03:00 م", hours: [15, 16] },
      { label: "05:00 م", hours: [17, 18] },
      { label: "07:00 م", hours: [19, 20] },
      { label: "09:00 م", hours: [21, 22] },
      { label: "11:00 م", hours: [23, 0] },
      { label: "01:00 ص", hours: [1, 2] },
      { label: "03:00 ص", hours: [3, 4] },
      { label: "05:00 ص", hours: [5] },
    ];
    const totals = slots.map((s) => ({ ...s, value: 0 }));
    dayOrders
      .filter((o) => o.status !== "cancelled" && o.status !== "returned")
      .forEach((o) => {
        const h = new Date(o.createdAt).getHours();
        const found = totals.find((slot) => slot.hours.includes(h));
        if (found) found.value += o.totalAmount;
      });
    const maxVal = Math.max(100, ...totals.map((t) => t.value));
    return { totals, maxVal };
  }, [dayOrders]);

  const handleExportExcel = () => {
    const wb = XLSX.utils.book_new();
    const brSheet = XLSX.utils.json_to_sheet(
      branchRows.map((b) => ({
        [pick("الفرع", "Branch")]: pick(b.ar, b.en),
        [pick("الأوردرات", "Orders")]: b.orders,
        [pick("المبيعات", "Sales")]: b.sales,
        [pick("التوصيل", "Delivery")]: b.delivery,
        [pick("الخصومات", "Discounts")]: b.discounts,
        [pick("إلغاءات", "Cancelled")]: b.cancelled,
        [pick("مرتجعات", "Returned")]: b.returned,
      }))
    );
    const agSheet = XLSX.utils.json_to_sheet(
      agentRows.map((a) => ({
        [pick("الموظف", "Agent")]: a.name,
        [pick("عدد الأوردرات", "Orders")]: a.orders,
        [pick("المبيعات", "Sales")]: a.sales,
        [pick("الإلغاءات", "Cancelled")]: a.cancelled,
        [pick("المرتجعات", "Returned")]: a.returned,
      }))
    );
    XLSX.utils.book_append_sheet(wb, brSheet, "ByBranch");
    XLSX.utils.book_append_sheet(wb, agSheet, "ByAgent");
    XLSX.writeFile(wb, `CallCenter_DailyClosing_${selectedDate}.xlsx`);
  };

  return (
    <div className="space-y-5">
      {/* Dark Navy Header Banner (Matching Daily Closing Mockup) */}
      <div className="rounded-2xl bg-gradient-to-l from-slate-900 via-indigo-950 to-slate-900 text-white p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 shadow-md">
        <div className="flex items-center gap-3">
          <div className="size-11 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-center">
            <Headphones className="w-6 h-6 text-sky-300" />
          </div>
          <div>
            <h2 className="text-lg font-black tracking-tight">
              {pick("تقرير التقفيل اليومي - الكول سنتر", "Call Center Daily Closing Report")}
            </h2>
            <p className="text-xs text-slate-300">
              {pick("ملخص شامل للأوردرات والمبيعات والأداء وطرق الدفع", "Comprehensive summary of orders, sales, payments, and agent performance")}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow-sm cursor-pointer"
          >
            <Download className="w-4 h-4" />
            {pick("تصدير Excel", "Export Excel")}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-black shadow-sm cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            {pick("طباعة", "Print")}
          </button>
        </div>
      </div>

      {/* Top Filter Bar */}
      <div className="rounded-2xl border border-border/80 bg-card p-4 shadow-xs flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-3 text-xs">
          <div className="flex flex-col">
            <label className="h-4 mb-1.5 font-bold flex items-center gap-1 leading-none">
              <Calendar className="w-3.5 h-3.5 text-primary shrink-0" />
              <span>{pick("تاريخ يوم العمل", "Business Date")}</span>
            </label>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="h-10 rounded-xl border border-border bg-background px-3 font-mono font-bold text-xs outline-none focus:ring-2 focus:ring-primary/25"
            />
          </div>

          <div className="flex flex-col">
            <span className="h-4 mb-1.5 text-[11px] font-bold text-transparent select-none leading-none">
              {pick("فترة", "Window")}
            </span>
            <div className="h-10 rounded-xl border border-border/70 bg-muted/40 px-3 text-[11px] font-bold flex items-center gap-1.5 whitespace-nowrap">
              <Clock className="w-3.5 h-3.5 text-primary shrink-0" />
              <span>{pick("فترة العمل: 09:00 ص إلى 05:00 ص (اليوم التالي)", "Window: 09:00 AM → 05:00 AM (+1d)")}</span>
            </div>
          </div>

          <div className="flex flex-col">
            <label className="h-4 mb-1.5 font-bold flex items-center leading-none">
              {pick("الفرع", "Branch")}
            </label>
            <select
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              className="h-10 min-w-[160px] rounded-xl border border-border bg-background px-3 font-bold text-xs outline-none focus:ring-2 focus:ring-primary/25"
            >
              <option value="all">{pick("كل الفروع", "All Branches")}</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {pick(b.name.ar, b.name.en)}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col">
            <label className="h-4 mb-1.5 font-bold flex items-center leading-none">
              {pick("موظف الكول سنتر", "Call Center Agent")}
            </label>
            <select
              value={agentFilter}
              onChange={(e) => setAgentFilter(e.target.value)}
              className="h-10 min-w-[150px] rounded-xl border border-border bg-background px-3 font-bold text-xs outline-none focus:ring-2 focus:ring-primary/25"
            >
              <option value="all">{pick("كل الموظفين", "All Agents")}</option>
              {agents.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Btn variant="outline" size="sm" onClick={handleExportExcel} className="h-10 gap-1.5 text-xs px-4">
            <Download className="w-3.5 h-3.5 text-emerald-600" />
            {pick("تصدير Excel", "Export Excel")}
          </Btn>
          <Btn variant="solid" size="sm" onClick={() => window.print()} className="h-10 gap-1.5 text-xs px-4">
            <Printer className="w-3.5 h-3.5" />
            {pick("طباعة", "Print")}
          </Btn>
        </div>
      </div>

      {/* 6 Pastel KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="rounded-2xl border border-blue-200/80 bg-blue-50/70 dark:bg-blue-950/25 p-3.5 space-y-1">
          <div className="text-[11px] font-bold text-muted-foreground flex items-center gap-1">
            <ShoppingCart className="w-3.5 h-3.5 text-blue-600" />
            {pick("إجمالي الأوردرات", "Total Orders")}
          </div>
          <div className="text-xl font-black font-mono">{n(metrics.totalOrders)}</div>
        </div>

        <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/70 dark:bg-emerald-950/25 p-3.5 space-y-1">
          <div className="text-[11px] font-bold text-muted-foreground flex items-center gap-1">
            <Coins className="w-3.5 h-3.5 text-emerald-600" />
            {pick("إجمالي المبيعات", "Total Sales")}
          </div>
          <div className="text-xl font-black font-mono text-emerald-700 dark:text-emerald-300">
            {money(metrics.totalSales)}
          </div>
        </div>

        <div className="rounded-2xl border border-amber-200/80 bg-amber-50/70 dark:bg-amber-950/25 p-3.5 space-y-1">
          <div className="text-[11px] font-bold text-muted-foreground flex items-center gap-1">
            <Truck className="w-3.5 h-3.5 text-amber-600" />
            {pick("مصاريف التوصيل", "Delivery Fees")}
          </div>
          <div className="text-xl font-black font-mono">{money(metrics.totalDelivery)}</div>
        </div>

        <div className="rounded-2xl border border-purple-200/80 bg-purple-50/70 dark:bg-purple-950/25 p-3.5 space-y-1">
          <div className="text-[11px] font-bold text-muted-foreground flex items-center gap-1">
            <Tag className="w-3.5 h-3.5 text-purple-600" />
            {pick("الخصومات", "Discounts")}
          </div>
          <div className="text-xl font-black font-mono">{money(metrics.totalDiscounts)}</div>
        </div>

        <div className="rounded-2xl border border-rose-200/80 bg-rose-50/70 dark:bg-rose-950/25 p-3.5 space-y-1">
          <div className="text-[11px] font-bold text-muted-foreground flex items-center gap-1">
            <XCircle className="w-3.5 h-3.5 text-rose-600" />
            {pick("الإلغاءات", "Cancelled")}
          </div>
          <div className="text-xl font-black font-mono text-rose-700 dark:text-rose-300">
            {n(metrics.cancelledCount)}
          </div>
          <div className="text-[10px] font-mono text-rose-600">{money(metrics.cancelledVal)}</div>
        </div>

        <div className="rounded-2xl border border-pink-200/80 bg-pink-50/70 dark:bg-pink-950/25 p-3.5 space-y-1">
          <div className="text-[11px] font-bold text-muted-foreground flex items-center gap-1">
            <RotateCcw className="w-3.5 h-3.5 text-pink-600" />
            {pick("المرتجعات", "Returned")}
          </div>
          <div className="text-xl font-black font-mono text-pink-700 dark:text-pink-300">
            {n(metrics.returnedCount)}
          </div>
          <div className="text-[10px] font-mono text-pink-600">{money(metrics.returnedVal)}</div>
        </div>
      </div>

      {/* Middle 3-Column Row: Business Day Summary + Hourly Sales Area Chart + Payment Donut */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-3 rounded-2xl border border-border/80 bg-card p-4 space-y-2.5 text-xs">
          <h3 className="text-sm font-black">{pick("ملخص يوم العمل", "Business Day Summary")}</h3>
          <div className="divide-y divide-border/50">
            <div className="py-2 flex justify-between">
              <span className="text-muted-foreground">{pick("فترة العمل", "Operating Window")}</span>
              <span className="font-mono font-bold">09:00 ص – 05:00 ص</span>
            </div>
            <div className="py-2 flex justify-between">
              <span className="text-muted-foreground">{pick("عدد الفروع", "Active Branches")}</span>
              <span className="font-mono font-bold">{n(branchRows.length)}</span>
            </div>
            <div className="py-2 flex justify-between">
              <span className="text-muted-foreground">{pick("عدد الموظفين", "Agents")}</span>
              <span className="font-mono font-bold">{n(agentRows.length)}</span>
            </div>
            <div className="py-2 flex justify-between">
              <span className="text-muted-foreground">{pick("متوسط قيمة الأوردر", "Avg Order Value")}</span>
              <span className="font-mono font-bold">{money(metrics.avgOrder)}</span>
            </div>
            <div className="py-2 flex justify-between">
              <span className="text-muted-foreground">{pick("معدل الإلغاء", "Cancellation Rate")}</span>
              <span className="font-mono font-bold text-rose-600">{metrics.cancelRate.toFixed(1)}%</span>
            </div>
            <div className="py-2 flex justify-between">
              <span className="text-muted-foreground">{pick("معدل المرتجع", "Return Rate")}</span>
              <span className="font-mono font-bold text-purple-600">{metrics.returnRate.toFixed(1)}%</span>
            </div>
          </div>
        </div>

        {/* Hourly Sales Area Chart (09:00 AM -> 05:00 AM) */}
        <div className="lg:col-span-5 rounded-2xl border border-border/80 bg-card p-4 space-y-3 text-xs">
          <h3 className="text-sm font-black">{pick("حركة المبيعات خلال يوم العمل", "Sales Activity During Business Day")}</h3>
          <div className="w-full overflow-x-auto">
            <svg viewBox="0 0 440 175" className="w-full h-44">
              <defs>
                <linearGradient id="ccSalesGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0ea5e9" stopOpacity="0.35" />
                  <stop offset="100%" stopColor="#0ea5e9" stopOpacity="0.02" />
                </linearGradient>
              </defs>
              {[30, 70, 110, 145].map((y) => (
                <line key={y} x1="12" y1={y} x2="428" y2={y} stroke="currentColor" className="text-border" strokeDasharray="3 3" strokeWidth="1" />
              ))}
              {(() => {
                const pts = hourlyBuckets.totals.map((b, i) => {
                  const x = 20 + (i * 400) / Math.max(1, hourlyBuckets.totals.length - 1);
                  const y = 145 - (b.value / hourlyBuckets.maxVal) * 115;
                  return { x, y, ...b };
                });
                const linePath = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
                const areaPath = `${linePath} L${pts[pts.length - 1]!.x.toFixed(1)},145 L${pts[0]!.x.toFixed(1)},145 Z`;
                return (
                  <>
                    <path d={areaPath} fill="url(#ccSalesGrad)" />
                    <path d={linePath} fill="none" stroke="#0ea5e9" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                    {pts.map((p, i) => (
                      <g key={i}>
                        <circle cx={p.x} cy={p.y} r="3.5" fill="#0ea5e9" stroke="#fff" strokeWidth="1.5" />
                        {i % 2 === 0 && (
                          <text x={p.x} y="165" textAnchor="middle" className="fill-muted-foreground" fontSize="9">
                            {p.label}
                          </text>
                        )}
                      </g>
                    ))}
                  </>
                );
              })()}
            </svg>
          </div>
        </div>

        {/* Payment Methods Donut Chart */}
        <div className="lg:col-span-4 rounded-2xl border border-border/80 bg-card p-4 space-y-3 text-xs">
          <h3 className="text-sm font-black">{pick("توزيع طرق الدفع (حسب القيمة)", "Payment Methods Breakdown")}</h3>
          {paymentBreakdown.length === 0 ? (
            <div className="p-8 text-center text-muted-foreground">
              {pick("لا توجد مبيعات مسجلة في هذا اليوم", "No sales recorded for this date")}
            </div>
          ) : (
            <div className="flex items-center justify-between gap-3">
              <div className="relative size-32 shrink-0 flex items-center justify-center">
                <svg viewBox="0 0 36 36" className="size-32 -rotate-90">
                  <circle cx="18" cy="18" r="14" fill="none" stroke="currentColor" className="text-muted/40" strokeWidth="4.5" />
                  {(() => {
                    let acc = 0;
                    return paymentBreakdown.map((pm) => {
                      const dash = `${(pm.pct * 87.96) / 100} 87.96`;
                      const offset = -((acc * 87.96) / 100);
                      acc += pm.pct;
                      return (
                        <circle
                          key={pm.key}
                          cx="18"
                          cy="18"
                          r="14"
                          fill="none"
                          stroke={pm.color}
                          strokeWidth="4.5"
                          strokeDasharray={dash}
                          strokeDashoffset={offset}
                        />
                      );
                    });
                  })()}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2">
                  <span className="text-xs font-black font-mono leading-tight">{money(metrics.totalSales)}</span>
                  <span className="text-[9px] text-muted-foreground">{pick("الإجمالي", "Total")}</span>
                </div>
              </div>
              <div className="flex-1 space-y-2">
                {paymentBreakdown.map((pm) => (
                  <div key={pm.key} className="flex items-center justify-between gap-1 text-[11px] font-bold">
                    <div className="flex items-center gap-1.5">
                      <span className="size-2.5 rounded-full" style={{ backgroundColor: pm.color }} />
                      <span>{pick(pm.ar, pm.en)}</span>
                    </div>
                    <span className="font-mono">{pm.pct.toFixed(1)}%</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Bottom 2 Tables: Branch Breakdown + Agent Performance */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 rounded-2xl border border-border/80 bg-card p-4 space-y-3">
          <h3 className="text-sm font-black flex items-center gap-2">
            <Store className="w-4 h-4 text-primary" />
            {pick("تفصيل المبيعات حسب الفرع", "Sales Breakdown by Branch")}
          </h3>
          <div className="overflow-x-auto rounded-xl border border-border/60">
            <table className="w-full text-xs">
              <thead className="bg-muted/40 text-muted-foreground border-b border-border">
                <tr>
                  <th className="p-2.5 text-start">{pick("الفرع", "Branch")}</th>
                  <th className="p-2.5 text-center">{pick("الأوردرات", "Orders")}</th>
                  <th className="p-2.5 text-center">{pick("المبيعات", "Sales")}</th>
                  <th className="p-2.5 text-center">{pick("التوصيل", "Delivery")}</th>
                  <th className="p-2.5 text-center">{pick("الخصومات", "Discounts")}</th>
                  <th className="p-2.5 text-center">{pick("إلغاء", "Cancel")}</th>
                  <th className="p-2.5 text-center">{pick("مرتجع", "Return")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {branchRows.map((b) => (
                  <tr key={b.id}>
                    <td className="p-2.5 font-bold">{pick(b.ar, b.en)}</td>
                    <td className="p-2.5 text-center font-mono font-bold">{n(b.orders)}</td>
                    <td className="p-2.5 text-center font-mono font-black text-emerald-700 dark:text-emerald-300">
                      {money(b.sales)}
                    </td>
                    <td className="p-2.5 text-center font-mono">{money(b.delivery)}</td>
                    <td className="p-2.5 text-center font-mono">{money(b.discounts)}</td>
                    <td className="p-2.5 text-center font-mono text-rose-600">{n(b.cancelled)}</td>
                    <td className="p-2.5 text-center font-mono text-purple-600">{n(b.returned)}</td>
                  </tr>
                ))}
                {branchRows.length === 0 && (
                  <tr>
                    <td colSpan={7} className="p-6 text-center text-muted-foreground">
                      {pick("لا توجد بيانات لهذا اليوم", "No branch data for this date")}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-2xl border border-border/80 bg-card p-4 space-y-3">
          <h3 className="text-sm font-black flex items-center gap-2">
            <Headphones className="w-4 h-4 text-primary" />
            {pick("أداء موظفي الكول سنتر", "Call Center Agent Performance")}
          </h3>
          <div className="overflow-x-auto rounded-xl border border-border/60">
            <table className="w-full text-xs">
              <thead className="bg-muted/40 text-muted-foreground border-b border-border">
                <tr>
                  <th className="p-2.5 text-start">{pick("الموظف", "Agent")}</th>
                  <th className="p-2.5 text-center">{pick("الأوردرات", "Orders")}</th>
                  <th className="p-2.5 text-center">{pick("المبيعات", "Sales")}</th>
                  <th className="p-2.5 text-center">{pick("الإنجاز", "Rate")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {agentRows.map((a) => {
                  const rate =
                    a.orders > 0 ? ((a.orders - a.cancelled - a.returned) / a.orders) * 100 : 100;
                  return (
                    <tr key={a.name}>
                      <td className="p-2.5 font-bold">{a.name}</td>
                      <td className="p-2.5 text-center font-mono font-bold">{n(a.orders)}</td>
                      <td className="p-2.5 text-center font-mono font-black">{money(a.sales)}</td>
                      <td className="p-2.5 text-center">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                          {rate.toFixed(1)}%
                        </span>
                      </td>
                    </tr>
                  );
                })}
                {agentRows.length === 0 && (
                  <tr>
                    <td colSpan={4} className="p-6 text-center text-muted-foreground">
                      {pick("لا توجد بيانات", "No agent data")}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
