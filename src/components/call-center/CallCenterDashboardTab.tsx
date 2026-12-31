import { useState, useMemo } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ShoppingCart,
  Coins,
  Truck,
  XCircle,
  RotateCcw,
  Store,
  Search,
  Download,
  Eye,
  Edit3,
  MoreHorizontal,
  Copy,
  Check,
  RefreshCw,
  MapPin,
  BarChart3,
  PieChart as PieChartIcon,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { Btn } from "@/components/kit";
import type { Branch } from "@/lib/inventory-store";
import type { CallCenterOrder, CallCenterOrderStatus } from "@/lib/call-center-store";
import * as XLSX from "xlsx";

interface Props {
  orders: CallCenterOrder[];
  branches: Branch[];
  selectedBranchFilter: string;
  onBranchFilterChange: (branchId: string) => void;
  onViewOrder: (order: CallCenterOrder) => void;
  onEditOrder: (order: CallCenterOrder) => void;
  onChangeStatus: (order: CallCenterOrder, status: CallCenterOrderStatus) => void;
  onCancelOrReturn: (order: CallCenterOrder, mode: "cancelled" | "returned") => void;
  onRefresh: () => void;
}

const PAYMENT_LABELS: Record<string, { ar: string; en: string }> = {
  cash: { ar: "كاش", en: "Cash" },
  visa: { ar: "فيزا", en: "Visa" },
  card: { ar: "فيزا / بطاقة", en: "Card" },
  credit: { ar: "آجل", en: "Credit" },
  wallet: { ar: "محفظة", en: "Wallet" },
  bank_transfer: { ar: "تحويل بنكي", en: "Bank Transfer" },
  instapay: { ar: "إنستاباي", en: "InstaPay" },
};

export function getStatusMeta(status: CallCenterOrderStatus) {
  switch (status) {
    case "draft":
      return { ar: "مسودة", en: "Draft", cls: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300" };
    case "new":
      return { ar: "جديد", en: "New", cls: "bg-rose-500/15 text-rose-700 dark:text-rose-300" };
    case "accepted":
      return { ar: "مقبول", en: "Accepted", cls: "bg-sky-500/15 text-sky-700 dark:text-sky-300" };
    case "preparing":
      return { ar: "قيد التجهيز", en: "Preparing", cls: "bg-amber-500/15 text-amber-700 dark:text-amber-300" };
    case "out_for_delivery":
      return { ar: "قيد التوصيل", en: "Out for Delivery", cls: "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300" };
    case "delivered":
      return { ar: "مكتمل", en: "Delivered", cls: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" };
    case "cancelled":
      return { ar: "ملغي", en: "Cancelled", cls: "bg-rose-500/15 text-rose-700 dark:text-rose-300" };
    case "returned":
      return { ar: "مرتجع", en: "Returned", cls: "bg-purple-500/15 text-purple-700 dark:text-purple-300" };
  }
}

export function CallCenterDashboardTab({
  orders,
  branches,
  selectedBranchFilter,
  onBranchFilterChange,
  onViewOrder,
  onEditOrder,
  onChangeStatus,
  onCancelOrReturn,
  onRefresh,
}: Props) {
  const { pick, money, n } = useI18n();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [paymentFilter, setPaymentFilter] = useState<string>("all");
  const [periodFilter, setPeriodFilter] = useState<"all" | "today" | "week">("all");
  const [page, setPage] = useState(1);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [copiedPhone, setCopiedPhone] = useState<string | null>(null);
  const PER_PAGE = 10;

  // Period + branch filtered orders for KPIs
  const scopedOrders = useMemo(() => {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const weekStart = todayStart - 6 * 86400000;

    return orders.filter((o) => {
      if (selectedBranchFilter !== "all" && o.branchId !== selectedBranchFilter) return false;
      const ts = new Date(o.createdAt).getTime();
      if (periodFilter === "today" && ts < todayStart) return false;
      if (periodFilter === "week" && ts < weekStart) return false;
      return true;
    });
  }, [orders, selectedBranchFilter, periodFilter]);

  const kpis = useMemo(() => {
    const total = scopedOrders.length;
    const activeSales = scopedOrders
      .filter((o) => o.status !== "cancelled" && o.status !== "returned" && o.status !== "draft")
      .reduce((s, o) => s + o.totalAmount, 0);
    const inDelivery = scopedOrders.filter(
      (o) => o.status === "new" || o.status === "accepted" || o.status === "preparing" || o.status === "out_for_delivery"
    ).length;
    const delivered = scopedOrders.filter((o) => o.status === "delivered").length;
    const cancelled = scopedOrders.filter((o) => o.status === "cancelled").length;
    const returned = scopedOrders.filter((o) => o.status === "returned").length;
    return { total, activeSales, inDelivery, delivered, cancelled, returned };
  }, [scopedOrders]);

  // Branch performance cards
  const branchPerf = useMemo(() => {
    const map = new Map<string, { id: string; ar: string; en: string; count: number; sales: number }>();
    branches.forEach((b) => {
      map.set(b.id, { id: b.id, ar: b.name.ar, en: b.name.en, count: 0, sales: 0 });
    });
    orders.forEach((o) => {
      const cur = map.get(o.branchId) || {
        id: o.branchId,
        ar: o.branchNameAr,
        en: o.branchNameEn,
        count: 0,
        sales: 0,
      };
      cur.count += 1;
      if (o.status !== "cancelled" && o.status !== "returned" && o.status !== "draft") {
        cur.sales += o.totalAmount;
      }
      map.set(o.branchId, cur);
    });
    return Array.from(map.values())
      .filter((b) => b.count > 0)
      .sort((a, b) => b.sales - a.sales || b.count - a.count)
      .slice(0, 8);
  }, [orders, branches]);

  // Table filtered orders
  const tableOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopedOrders.filter((o) => {
      if (statusFilter !== "all" && o.status !== statusFilter) return false;
      if (paymentFilter !== "all" && o.paymentMethod !== paymentFilter) return false;
      if (!q) return true;
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.phonePrimary.includes(q) ||
        (o.phoneSecondary && o.phoneSecondary.includes(q)) ||
        o.branchNameAr.toLowerCase().includes(q)
      );
    });
  }, [scopedOrders, search, statusFilter, paymentFilter]);

  const totalPages = Math.max(1, Math.ceil(tableOrders.length / PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const pagedOrders = tableOrders.slice((safePage - 1) * PER_PAGE, safePage * PER_PAGE);

  // Donut chart percentages
  const donutData = useMemo(() => {
    const denom = Math.max(1, kpis.delivered + kpis.inDelivery + kpis.cancelled + kpis.returned);
    const items = [
      { key: "delivered", ar: "مكتمل", en: "Delivered", count: kpis.delivered, pct: (kpis.delivered / denom) * 100, color: "#10b981" },
      { key: "in_delivery", ar: "قيد التوصيل", en: "In Progress", count: kpis.inDelivery, pct: (kpis.inDelivery / denom) * 100, color: "#f59e0b" },
      { key: "cancelled", ar: "ملغي", en: "Cancelled", count: kpis.cancelled, pct: (kpis.cancelled / denom) * 100, color: "#e11d48" },
      { key: "returned", ar: "مرتجع", en: "Returned", count: kpis.returned, pct: (kpis.returned / denom) * 100, color: "#8b5cf6" },
    ];
    return items;
  }, [kpis]);

  // Hourly Call Center Orders Trend (10:00 -> 05:00 Cairo)
  const hourlyTrend = useMemo(() => {
    const hours = [10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 0, 1, 2, 3, 4, 5];
    const fmt = new Intl.DateTimeFormat("en-US", {
      timeZone: "Africa/Cairo",
      hour: "2-digit",
      hour12: false,
    });
    const map = new Map<number, number>();
    hours.forEach((h) => map.set(h, 0));
    scopedOrders.forEach((o) => {
      if (!o.createdAt) return;
      const d = new Date(o.createdAt);
      if (isNaN(d.getTime())) return;
      const h = Number(fmt.format(d)) % 24;
      if (map.has(h)) map.set(h, (map.get(h) || 0) + 1);
    });
    return hours.map((h) => ({
      hour: `${String(h).padStart(2, "0")}:00`,
      orders: map.get(h) || 0,
    }));
  }, [scopedOrders]);

  const handleExportExcel = () => {
    const rows = tableOrders.map((o) => ({
      [pick("رقم الأوردر", "Order #")]: o.orderNumber,
      [pick("الوقت", "Time")]: new Date(o.createdAt).toLocaleString("en-US", {
        timeZone: "Africa/Cairo",
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      }),
      [pick("العميل", "Customer")]: o.customerName,
      [pick("الهاتف", "Phone")]: o.phonePrimary,
      [pick("الفرع", "Branch")]: pick(o.branchNameAr, o.branchNameEn),
      [pick("المنطقة", "Zone")]: pick(o.zoneNameAr || "—", o.zoneNameEn || "—"),
      [pick("الإجمالي", "Total")]: o.totalAmount,
      [pick("طريقة الدفع", "Payment")]: PAYMENT_LABELS[o.paymentMethod]?.ar || o.paymentMethod,
      [pick("الحالة", "Status")]: getStatusMeta(o.status).ar,
      [pick("الموظف", "Agent")]: o.agentName,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "CallCenterOrders");
    XLSX.writeFile(wb, `CallCenter_Orders_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  return (
    <div className="space-y-5">
      {/* 5 Pastel KPI Cards (Matching Reference UI/UX) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="rounded-2xl border border-blue-200/80 dark:border-blue-800/40 bg-blue-50/70 dark:bg-blue-950/25 p-4 flex items-start justify-between">
          <div className="space-y-1">
            <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
              {pick("إجمالي الأوردرات", "Total Orders")}
            </p>
            <p className="text-2xl font-black font-mono text-slate-900 dark:text-white">{n(kpis.total)}</p>
            <p className="text-[11px] font-bold text-blue-700 dark:text-blue-300">
              {pick(`${n(kpis.delivered)} تم تسليمها`, `${n(kpis.delivered)} delivered`)}
            </p>
          </div>
          <div className="size-10 rounded-xl bg-blue-500/15 text-blue-600 flex items-center justify-center">
            <ShoppingCart className="w-5 h-5" />
          </div>
        </div>

        <div className="rounded-2xl border border-emerald-200/80 dark:border-emerald-800/40 bg-emerald-50/70 dark:bg-emerald-950/25 p-4 flex items-start justify-between">
          <div className="space-y-1">
            <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
              {pick("إجمالي المبيعات", "Total Sales")}
            </p>
            <p className="text-2xl font-black font-mono text-slate-900 dark:text-white">
              {money(kpis.activeSales)}
            </p>
            <p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
              {pick("صافي الطلبات النشطة", "Active net sales")}
            </p>
          </div>
          <div className="size-10 rounded-xl bg-emerald-500/15 text-emerald-600 flex items-center justify-center">
            <Coins className="w-5 h-5" />
          </div>
        </div>

        <div className="rounded-2xl border border-amber-200/80 dark:border-amber-800/40 bg-amber-50/70 dark:bg-amber-950/25 p-4 flex items-start justify-between">
          <div className="space-y-1">
            <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
              {pick("قيد التوصيل والتجهيز", "In Progress")}
            </p>
            <p className="text-2xl font-black font-mono text-slate-900 dark:text-white">{n(kpis.inDelivery)}</p>
            <p className="text-[11px] font-bold text-amber-700 dark:text-amber-300">
              {kpis.total > 0 ? `${((kpis.inDelivery / kpis.total) * 100).toFixed(1)}%` : "0%"}{" "}
              {pick("من الإجمالي", "of total")}
            </p>
          </div>
          <div className="size-10 rounded-xl bg-amber-500/15 text-amber-600 flex items-center justify-center">
            <Truck className="w-5 h-5" />
          </div>
        </div>

        <div className="rounded-2xl border border-rose-200/80 dark:border-rose-800/40 bg-rose-50/70 dark:bg-rose-950/25 p-4 flex items-start justify-between">
          <div className="space-y-1">
            <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
              {pick("الملغاة", "Cancelled")}
            </p>
            <p className="text-2xl font-black font-mono text-rose-700 dark:text-rose-300">{n(kpis.cancelled)}</p>
            <p className="text-[11px] font-bold text-rose-600/90">
              {kpis.total > 0 ? `${((kpis.cancelled / kpis.total) * 100).toFixed(1)}%` : "0%"}{" "}
              {pick("من الإجمالي", "of total")}
            </p>
          </div>
          <div className="size-10 rounded-xl bg-rose-500/15 text-rose-600 flex items-center justify-center">
            <XCircle className="w-5 h-5" />
          </div>
        </div>

        <div className="rounded-2xl border border-purple-200/80 dark:border-purple-800/40 bg-purple-50/70 dark:bg-purple-950/25 p-4 flex items-start justify-between col-span-2 sm:col-span-1">
          <div className="space-y-1">
            <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
              {pick("المرتجعة", "Returned")}
            </p>
            <p className="text-2xl font-black font-mono text-purple-700 dark:text-purple-300">{n(kpis.returned)}</p>
            <p className="text-[11px] font-bold text-purple-600/90">
              {kpis.total > 0 ? `${((kpis.returned / kpis.total) * 100).toFixed(1)}%` : "0%"}{" "}
              {pick("من الإجمالي", "of total")}
            </p>
          </div>
          <div className="size-10 rounded-xl bg-purple-500/15 text-purple-600 flex items-center justify-center">
            <RotateCcw className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Middle Row: 3-Column Executive Analytics (Branch Performance + Hourly Trend + Status Donut) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Branch Performance (4 cols) */}
        <div className="lg:col-span-4 rounded-2xl border border-border/80 bg-card p-4 shadow-xs space-y-3 flex flex-col">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-black flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                <Store className="w-4 h-4" />
              </div>
              <span>{pick("أداء الفروع اليوم", "Branch Performance")}</span>
            </h3>
            {selectedBranchFilter !== "all" && (
              <button
                type="button"
                onClick={() => onBranchFilterChange("all")}
                className="text-xs font-bold text-primary hover:underline cursor-pointer"
              >
                {pick("الكل", "All")}
              </button>
            )}
          </div>

          {branchPerf.length === 0 ? (
            <div className="flex-1 flex items-center justify-center rounded-xl border border-dashed border-border/70 bg-muted/20 p-6 text-center text-xs font-bold text-muted-foreground">
              {pick("لا توجد فروع بها أوردرات حالياً", "No branches with orders yet")}
            </div>
          ) : (
            <div className="space-y-2 max-h-48 overflow-y-auto pe-1">
              {branchPerf.map((b) => {
                const isSelected = selectedBranchFilter === b.id;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => onBranchFilterChange(isSelected ? "all" : b.id)}
                    className={`w-full text-start rounded-xl border px-3 py-2.5 transition-all cursor-pointer flex items-center justify-between gap-2 ${
                      isSelected
                        ? "border-primary bg-primary/5 ring-1 ring-primary/20"
                        : "border-border/60 bg-muted/25 hover:border-primary/40 hover:bg-muted/40"
                    }`}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-1.5 text-xs font-black text-foreground truncate">
                        <MapPin className="w-3.5 h-3.5 text-primary shrink-0" />
                        <span className="truncate">{pick(b.ar, b.en)}</span>
                      </div>
                      <div className="flex items-center gap-2 text-[11px] font-mono">
                        <span className="font-bold text-foreground">
                          {n(b.count)} {pick("أوردرات", "orders")}
                        </span>
                        <span className="text-muted-foreground">|</span>
                        <span className="font-black text-primary">{money(b.sales)}</span>
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 shrink-0">
                      {pick("مفتوح", "Open")}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Hourly Orders Performance AreaChart (4 cols) */}
        <div className="lg:col-span-4 rounded-2xl border border-border/80 bg-card p-4 shadow-xs flex flex-col space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-black flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                <BarChart3 className="w-4 h-4" />
              </div>
              <span>{pick("أداء الأوردرات خلال اليوم", "Hourly Orders Trend")}</span>
            </h3>
          </div>

          <div className="h-44 w-full flex-1" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={hourlyTrend} margin={{ top: 10, right: 8, left: -22, bottom: 0 }}>
                <defs>
                  <linearGradient id="ccOrdersGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#e11d48" stopOpacity={0.32} />
                    <stop offset="95%" stopColor="#e11d48" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" opacity={0.5} />
                <XAxis
                  dataKey="hour"
                  tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
                  tickLine={false}
                  axisLine={false}
                  interval={3}
                />
                <YAxis
                  tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
                  tickLine={false}
                  axisLine={false}
                  allowDecimals={false}
                />
                <Tooltip
                  labelFormatter={(lbl) => `${pick("الساعة", "Hour")}: ${lbl}`}
                  formatter={(val: any) => [
                    `${n(Number(val) || 0)} ${pick("أوردر", "orders")}`,
                    pick("الطلبات", "Orders"),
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
                  fill="url(#ccOrdersGrad)"
                  dot={{ r: 2.5, fill: "#e11d48", strokeWidth: 0 }}
                  activeDot={{ r: 5, fill: "#e11d48", stroke: "#fff", strokeWidth: 2 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Status Distribution Interactive Donut (4 cols) */}
        <div className="lg:col-span-4 rounded-2xl border border-border/80 bg-card p-4 shadow-xs flex flex-col space-y-2">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <PieChartIcon className="w-4 h-4" />
            </div>
            <h3 className="text-sm font-black">
              {pick("توزيع الأوردرات حسب الحالة", "Order Status Distribution")}
            </h3>
          </div>

          <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 items-center gap-2">
            <div className="relative h-40 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={
                      donutData.some((d) => d.count > 0)
                        ? donutData.filter((d) => d.count > 0)
                        : [{ key: "empty", ar: "لا يوجد", en: "None", count: 1, pct: 100, color: "#e2e8f0" }]
                    }
                    dataKey="count"
                    nameKey="ar"
                    cx="50%"
                    cy="50%"
                    innerRadius={44}
                    outerRadius={66}
                    paddingAngle={2}
                    stroke="none"
                  >
                    {(donutData.some((d) => d.count > 0)
                      ? donutData.filter((d) => d.count > 0)
                      : [{ key: "empty", ar: "لا يوجد", en: "None", count: 1, pct: 100, color: "#e2e8f0" }]
                    ).map((d) => (
                      <Cell key={d.key} fill={d.color} />
                    ))}
                  </Pie>
                  {donutData.some((d) => d.count > 0) && (
                    <Tooltip
                      formatter={(val: any, _name: any, item: any) => [
                        `${n(Number(val) || 0)} ${pick("أوردر", "ord")} (${(item?.payload?.pct || 0).toFixed(1)}%)`,
                        pick(item?.payload?.ar || "", item?.payload?.en || ""),
                      ]}
                      contentStyle={{
                        borderRadius: "12px",
                        border: "1px solid hsl(var(--border))",
                        backgroundColor: "hsl(var(--card))",
                        fontSize: "11px",
                        fontWeight: 700,
                      }}
                    />
                  )}
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-lg font-black font-mono text-foreground leading-none">{n(kpis.total)}</span>
                <span className="text-[10px] text-muted-foreground font-bold mt-1">
                  {pick("أوردر", "Orders")}
                </span>
              </div>
            </div>

            <div className="space-y-2 text-xs">
              {donutData.map((d) => (
                <div key={d.key} className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="size-2.5 rounded-full shrink-0" style={{ backgroundColor: d.color }} />
                    <span className="font-bold text-foreground truncate">{pick(d.ar, d.en)}</span>
                  </div>
                  <span className="font-mono font-bold text-muted-foreground text-[11px] shrink-0">
                    {n(d.count)} ({d.pct.toFixed(1)}%)
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Live Orders Table */}
      <div className="rounded-2xl border border-border/80 bg-card p-4 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-black flex items-center gap-2">
              <ShoppingCart className="w-4 h-4 text-primary" />
              <span>{pick("الأوردرات المباشرة", "Live Call Center Orders")}</span>
            </h3>
            <p className="text-[11px] text-muted-foreground">
              {pick("عرض ومتابعة وتعديل جميع الطلبات لحظياً", "Real-time tracking and editing of all branch orders")}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRefresh}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 cursor-pointer"
            >
              <span className="size-2 rounded-full bg-emerald-500 animate-pulse" />
              <RefreshCw className="w-3 h-3" />
              <span>{pick("تحديث مباشر", "Live Sync")}</span>
            </button>
            <Btn variant="outline" size="sm" onClick={handleExportExcel} className="gap-1.5 text-xs">
              <Download className="w-3.5 h-3.5" />
              {pick("تصدير", "Export")}
            </Btn>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder={pick("بحث برقم الأوردر أو اسم العميل أو الهاتف...", "Search order #, customer, or phone...")}
              className="w-full ps-9 pe-3 py-2 rounded-xl border border-border bg-background text-xs"
            />
          </div>

          <select
            value={selectedBranchFilter}
            onChange={(e) => {
              onBranchFilterChange(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-border bg-background px-3 py-2 text-xs font-bold"
          >
            <option value="all">{pick("الفرع: جميع الفروع", "Branch: All")}</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {pick(b.name.ar, b.name.en)}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-border bg-background px-3 py-2 text-xs font-bold"
          >
            <option value="all">{pick("الحالة: جميع الحالات", "Status: All")}</option>
            <option value="new">{pick("جديد", "New")}</option>
            <option value="accepted">{pick("مقبول", "Accepted")}</option>
            <option value="preparing">{pick("قيد التجهيز", "Preparing")}</option>
            <option value="out_for_delivery">{pick("قيد التوصيل", "Out for Delivery")}</option>
            <option value="delivered">{pick("مكتمل", "Delivered")}</option>
            <option value="cancelled">{pick("ملغي", "Cancelled")}</option>
            <option value="returned">{pick("مرتجع", "Returned")}</option>
          </select>

          <div className="grid grid-cols-2 gap-1.5">
            <select
              value={paymentFilter}
              onChange={(e) => {
                setPaymentFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-xl border border-border bg-background px-2 py-2 text-xs font-bold"
            >
              <option value="all">{pick("الدفع: الكل", "Pay: All")}</option>
              <option value="cash">{pick("كاش", "Cash")}</option>
              <option value="visa">{pick("فيزا", "Visa")}</option>
              <option value="credit">{pick("آجل", "Credit")}</option>
              <option value="wallet">{pick("محفظة", "Wallet")}</option>
            </select>
            <select
              value={periodFilter}
              onChange={(e) => {
                setPeriodFilter(e.target.value as any);
                setPage(1);
              }}
              className="rounded-xl border border-border bg-background px-2 py-2 text-xs font-bold"
            >
              <option value="all">{pick("الفترة: الكل", "All Time")}</option>
              <option value="today">{pick("اليوم", "Today")}</option>
              <option value="week">{pick("آخر 7 أيام", "7 Days")}</option>
            </select>
          </div>
        </div>

        {/* Orders Table */}
        <div className="overflow-x-auto rounded-xl border border-border/70">
          <table className="w-full text-xs">
            <thead className="bg-muted/40 text-muted-foreground border-b border-border">
              <tr>
                <th className="p-3 text-start font-bold">#</th>
                <th className="p-3 text-start font-bold">{pick("وقت الطلب", "Time")}</th>
                <th className="p-3 text-start font-bold">{pick("العميل", "Customer")}</th>
                <th className="p-3 text-start font-bold">{pick("الهاتف", "Phone")}</th>
                <th className="p-3 text-start font-bold">{pick("الفرع / المنطقة", "Branch / Zone")}</th>
                <th className="p-3 text-center font-bold">{pick("قيمة الطلب", "Total")}</th>
                <th className="p-3 text-center font-bold">{pick("طريقة الدفع", "Payment")}</th>
                <th className="p-3 text-center font-bold">{pick("الحالة", "Status")}</th>
                <th className="p-3 text-end font-bold">{pick("إجراءات", "Actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {pagedOrders.map((ord) => {
                const st = getStatusMeta(ord.status);
                const pm = PAYMENT_LABELS[ord.paymentMethod] || { ar: ord.paymentMethod, en: ord.paymentMethod };
                return (
                  <tr key={ord.id} className="hover:bg-muted/30 transition">
                    <td className="p-3 font-mono font-black text-primary">
                      <button
                        type="button"
                        onClick={() => onViewOrder(ord)}
                        className="hover:underline cursor-pointer"
                      >
                        #{ord.orderNumber}
                      </button>
                    </td>
                    <td className="p-3 font-mono whitespace-nowrap" dir="ltr">
                      {(() => {
                        const d = new Date(ord.createdAt);
                        if (isNaN(d.getTime())) return "—";
                        const dateStr = new Intl.DateTimeFormat("en-CA", {
                          timeZone: "Africa/Cairo",
                          year: "numeric",
                          month: "2-digit",
                          day: "2-digit",
                        }).format(d);
                        const timeStr = d.toLocaleTimeString("en-US", {
                          timeZone: "Africa/Cairo",
                          hour: "2-digit",
                          minute: "2-digit",
                          hour12: true,
                        });
                        return (
                          <div className="leading-tight">
                            <div className="text-[11px] font-bold text-foreground">{dateStr}</div>
                            <div className="text-[10px] text-muted-foreground mt-0.5">{timeStr}</div>
                          </div>
                        );
                      })()}
                    </td>
                    <td className="p-3 font-bold text-foreground">{ord.customerName}</td>
                    <td className="p-3 font-mono">
                      <div className="inline-flex items-center gap-1.5">
                        <span>{ord.phonePrimary}</span>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(ord.phonePrimary);
                            setCopiedPhone(ord.id);
                            setTimeout(() => setCopiedPhone(null), 1500);
                          }}
                          className="text-muted-foreground hover:text-primary cursor-pointer"
                          title={pick("نسخ الرقم", "Copy phone")}
                        >
                          {copiedPhone === ord.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </td>
                    <td className="p-3">
                      <div className="font-bold text-foreground">
                        {pick(ord.branchNameAr, ord.branchNameEn)}
                      </div>
                      {ord.zoneNameAr && (
                        <div className="text-[10px] text-muted-foreground">
                          {pick(ord.zoneNameAr, ord.zoneNameEn || ord.zoneNameAr)}
                        </div>
                      )}
                    </td>
                    <td className="p-3 text-center font-mono font-black">{money(ord.totalAmount)}</td>
                    <td className="p-3 text-center">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-muted text-foreground font-bold text-[11px]">
                        {pick(pm.ar, pm.en)}
                      </span>
                    </td>
                    <td className="p-3 text-center">
                      <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold ${st.cls}`}>
                        {pick(st.ar, st.en)}
                      </span>
                    </td>
                    <td className="p-3 text-end relative">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onViewOrder(ord)}
                          className="p-1.5 rounded-lg hover:bg-muted text-foreground cursor-pointer"
                          title={pick("عرض التفاصيل", "View Details")}
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onEditOrder(ord)}
                          className="p-1.5 rounded-lg hover:bg-muted text-primary cursor-pointer"
                          title={pick("تعديل الأوردر", "Edit Order")}
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setOpenMenuId(openMenuId === ord.id ? null : ord.id)}
                          className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground cursor-pointer"
                        >
                          <MoreHorizontal className="w-4 h-4" />
                        </button>
                      </div>

                      {openMenuId === ord.id && (
                        <div className="absolute z-40 end-3 top-11 w-48 rounded-xl border border-border bg-card shadow-2xl p-1.5 text-start space-y-0.5">
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuId(null);
                              onViewOrder(ord);
                            }}
                            className="w-full px-2.5 py-1.5 rounded-lg text-xs font-bold hover:bg-muted flex items-center gap-2 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            {pick("عرض التفاصيل", "View Details")}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuId(null);
                              onEditOrder(ord);
                            }}
                            className="w-full px-2.5 py-1.5 rounded-lg text-xs font-bold hover:bg-muted flex items-center gap-2 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            {pick("تعديل الأوردر", "Edit Order")}
                          </button>
                          {ord.status !== "delivered" && ord.status !== "cancelled" && (
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null);
                                const next: CallCenterOrderStatus =
                                  ord.status === "new"
                                    ? "accepted"
                                    : ord.status === "accepted"
                                      ? "preparing"
                                      : ord.status === "preparing"
                                        ? "out_for_delivery"
                                        : "delivered";
                                onChangeStatus(ord, next);
                              }}
                              className="w-full px-2.5 py-1.5 rounded-lg text-xs font-bold hover:bg-muted text-emerald-700 dark:text-emerald-300 flex items-center gap-2 cursor-pointer"
                            >
                              <Truck className="w-3.5 h-3.5" />
                              {pick("تقدم للمرحلة التالية", "Advance Stage")}
                            </button>
                          )}
                          {ord.status !== "delivered" && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuId(null);
                                  onCancelOrReturn(ord, "cancelled");
                                }}
                                className="w-full px-2.5 py-1.5 rounded-lg text-xs font-bold hover:bg-rose-500/10 text-rose-600 flex items-center gap-2 cursor-pointer"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                {pick("إلغاء الأوردر", "Cancel Order")}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuId(null);
                                  onCancelOrReturn(ord, "returned");
                                }}
                                className="w-full px-2.5 py-1.5 rounded-lg text-xs font-bold hover:bg-purple-500/10 text-purple-600 flex items-center gap-2 cursor-pointer"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                {pick("إضافة مرتجع", "Mark Returned")}
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}

              {pagedOrders.length === 0 && (
                <tr>
                  <td colSpan={9} className="p-10 text-center text-muted-foreground">
                    {pick(
                      "لا توجد أوردرات حالياً — اضغط على «تسجيل أوردر جديد» لبدء استقبال طلبات العملاء.",
                      "No call center orders yet — click «New Order» to create one."
                    )}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {tableOrders.length > PER_PAGE && (
          <div className="flex items-center justify-between text-xs text-muted-foreground pt-1">
            <span>
              {pick(
                `عرض ${(safePage - 1) * PER_PAGE + 1} – ${Math.min(safePage * PER_PAGE, tableOrders.length)} من ${tableOrders.length}`,
                `Showing ${(safePage - 1) * PER_PAGE + 1}–${Math.min(safePage * PER_PAGE, tableOrders.length)} of ${tableOrders.length}`
              )}
            </span>
            <div className="flex items-center gap-1">
              <Btn
                size="sm"
                variant="outline"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                {pick("السابق", "Prev")}
              </Btn>
              <span className="px-2.5 font-mono font-bold text-foreground">
                {safePage} / {totalPages}
              </span>
              <Btn
                size="sm"
                variant="outline"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                {pick("التالي", "Next")}
              </Btn>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
