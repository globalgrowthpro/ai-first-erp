import { useMemo } from "react";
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
  BarChart3,
  Banknote,
  CalendarDays,
  Clock,
  CreditCard,
  FileCheck2,
  ListOrdered,
  Package,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  TrendingUp,
  Wallet,
  Zap,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { PAYMENT_METHOD_NAMES_MAP, type AdminPosOrder } from "@/lib/pos-orders-store";

interface BranchManagerOverviewProps {
  branchOrders: AdminPosOrder[];
  todayBranchOrders: AdminPosOrder[];
  onNavigateTab: (
    tab:
      | "report"
      | "day_closing_report"
      | "cashier_monthly"
      | "orders"
      | "shifts"
      | "daily_closing"
      | "branch_inventory"
  ) => void;
  onScrollToItems?: () => void;
}

const CAIRO_HOUR_FMT = new Intl.DateTimeFormat("en-US", {
  timeZone: "Africa/Cairo",
  hour: "2-digit",
  hour12: false,
});

const CAIRO_TIME_FMT = new Intl.DateTimeFormat("en-US", {
  timeZone: "Africa/Cairo",
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
});

const BUSINESS_HOURS_ORDER = [
  9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 0, 1, 2, 3, 4, 5,
];

function getHourLabel(h: number, isAr: boolean): string {
  const hh = String(h).padStart(2, "0");
  if (!isAr) return `${hh}:00`;
  if (h === 0) return "12 ص";
  if (h < 12) return `${h} ص`;
  if (h === 12) return "12 م";
  return `${h - 12} م`;
}

function getEffectiveBucket(o: AdminPosOrder): string {
  if (o.paymentMethod === "talabat" || o.orderPlatform === "talabat") return "talabat";
  if (o.paymentMethod === "waffarha_voucher" || o.orderPlatform === "waffarha") return "waffarha_voucher";
  return String(o.paymentMethod || "cash").toLowerCase().trim();
}

const BUCKET_META: Record<
  string,
  { ar: string; en: string; color: string; pillCls: string; Icon: any }
> = {
  cash: {
    ar: "كاش",
    en: "Cash",
    color: "#10b981",
    pillCls: "bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60",
    Icon: Banknote,
  },
  card: {
    ar: "فيزا / بطاقة",
    en: "Card",
    color: "#e11d48",
    pillCls: "bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/60",
    Icon: CreditCard,
  },
  visa_bank_misr: {
    ar: "فيزا بنك مصر",
    en: "Visa Bank Misr",
    color: "#0284c7",
    pillCls: "bg-sky-50 text-sky-700 border-sky-200/80 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800/60",
    Icon: CreditCard,
  },
  visa_talabat: {
    ar: "فيزا طلبات",
    en: "Visa Talabat",
    color: "#f59e0b",
    pillCls: "bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/60",
    Icon: CreditCard,
  },
  wallet: {
    ar: "محفظة إلكترونية",
    en: "Wallet",
    color: "#9333ea",
    pillCls: "bg-purple-50 text-purple-700 border-purple-200/80 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800/60",
    Icon: Smartphone,
  },
  talabat: {
    ar: "تطبيق طلبات",
    en: "Talabat",
    color: "#ea580c",
    pillCls: "bg-orange-50 text-orange-700 border-orange-200/80 dark:bg-orange-950/40 dark:text-orange-300 dark:border-orange-800/60",
    Icon: Package,
  },
  waffarha_voucher: {
    ar: "قسيمة وفرها",
    en: "Waffarha",
    color: "#db2777",
    pillCls: "bg-pink-50 text-pink-700 border-pink-200/80 dark:bg-pink-950/40 dark:text-pink-300 dark:border-pink-800/60",
    Icon: ShoppingCart,
  },
  bank_transfer: {
    ar: "تحويل بنكي",
    en: "Bank Transfer",
    color: "#0d9488",
    pillCls: "bg-teal-50 text-teal-700 border-teal-200/80 dark:bg-teal-950/40 dark:text-teal-300 dark:border-teal-800/60",
    Icon: Wallet,
  },
  fawry: {
    ar: "فوري",
    en: "Fawry",
    color: "#ca8a04",
    pillCls: "bg-yellow-50 text-yellow-700 border-yellow-200/80 dark:bg-yellow-950/40 dark:text-yellow-300 dark:border-yellow-800/60",
    Icon: Smartphone,
  },
  voucher: {
    ar: "قسيمة / كوبون",
    en: "Voucher",
    color: "#ec4899",
    pillCls: "bg-pink-50 text-pink-700 border-pink-200/80 dark:bg-pink-950/40 dark:text-pink-300 dark:border-pink-800/60",
    Icon: ShoppingCart,
  },
  valu: {
    ar: "فاليو",
    en: "ValU",
    color: "#4f46e5",
    pillCls: "bg-indigo-50 text-indigo-700 border-indigo-200/80 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800/60",
    Icon: CreditCard,
  },
};

function getPaymentBadgeMeta(o: AdminPosOrder, isAr: boolean) {
  const bucket = getEffectiveBucket(o);
  const mapped = BUCKET_META[bucket];
  if (mapped) {
    return {
      label: isAr ? mapped.ar : mapped.en,
      color: mapped.color,
      pillCls: mapped.pillCls,
      Icon: mapped.Icon,
    };
  }
  const fallback = PAYMENT_METHOD_NAMES_MAP[bucket];
  return {
    label:
      (isAr ? fallback?.ar : fallback?.en) ||
      (o.paymentMethodLabel && !/^custom_\d+$/i.test(o.paymentMethodLabel)
        ? o.paymentMethodLabel
        : bucket === "custom_1798313018345"
        ? isAr
          ? "فيزا"
          : "Visa"
        : bucket === "custom_1798315874844"
        ? isAr
          ? "إنستاباي"
          : "InstaPay"
        : isAr
        ? "أخرى"
        : "Other"),
    color: "#64748b",
    pillCls: "bg-slate-50 text-slate-700 border-slate-200 dark:bg-slate-900/50 dark:text-slate-300 dark:border-slate-700",
    Icon: CreditCard,
  };
}

export function BranchManagerOverview({
  branchOrders,
  todayBranchOrders,
  onNavigateTab,
  onScrollToItems,
}: BranchManagerOverviewProps) {
  const { pick, money, n, lang } = useI18n();
  const isAr = lang === "ar";

  // 1. Today's Summary metrics (strictly live data)
  const todayStats = useMemo(() => {
    const totalOrders = todayBranchOrders.length;
    const totalSales = todayBranchOrders.reduce((s, o) => s + (Number(o.total) || 0), 0);
    const talabatOrders = todayBranchOrders.filter(
      (o) => getEffectiveBucket(o) === "talabat"
    ).length;
    const cashOrders = todayBranchOrders.filter(
      (o) => getEffectiveBucket(o) === "cash"
    ).length;
    const avgOrderValue = totalOrders > 0 ? totalSales / totalOrders : 0;
    return { totalOrders, totalSales, talabatOrders, cashOrders, avgOrderValue };
  }, [todayBranchOrders]);

  // 2. Payment Methods Donut Data (branch-wide live orders, hiding 0%)
  const donutData = useMemo(() => {
    const counts = new Map<string, { label: string; count: number; total: number; color: string }>();
    for (const o of branchOrders) {
      if (o.status === "cancelled") continue;
      const bucket = getEffectiveBucket(o);
      const meta = getPaymentBadgeMeta(o, isAr);
      const existing = counts.get(bucket) || {
        label: meta.label,
        count: 0,
        total: 0,
        color: meta.color,
      };
      existing.count += 1;
      existing.total += Number(o.total) || 0;
      counts.set(bucket, existing);
    }

    const active = Array.from(counts.values())
      .filter((x) => x.count > 0)
      .sort((a, b) => b.count - a.count);

    const totalCount = active.reduce((s, x) => s + x.count, 0);
    // Keep top 4 individually and roll rest into "Other" so legend stays clean
    const topSlices = active.slice(0, 4);
    const rest = active.slice(4);
    if (rest.length > 0) {
      const restCount = rest.reduce((s, x) => s + x.count, 0);
      const restTotal = rest.reduce((s, x) => s + x.total, 0);
      topSlices.push({
        label: isAr ? "أخرى" : "Other",
        count: restCount,
        total: restTotal,
        color: "#94a3b8",
      });
    }

    return {
      totalCount,
      slices: topSlices.map((sl) => ({
        ...sl,
        pct: totalCount > 0 ? Math.round((sl.count / totalCount) * 100) : 0,
      })),
    };
  }, [branchOrders, isAr]);

  // 3. Hourly Sales Distribution (business day 09:00 -> 05:00 Cairo)
  // Uses today's orders when available, otherwise falls back smoothly to all branch orders so chart stays informative
  const hourlySeries = useMemo(() => {
    const source = todayBranchOrders.length >= 3 ? todayBranchOrders : branchOrders;
    const isToday = todayBranchOrders.length >= 3;
    const byHour = new Map<number, { orders: number; sales: number }>();
    for (const h of BUSINESS_HOURS_ORDER) byHour.set(h, { orders: 0, sales: 0 });

    for (const o of source) {
      if (o.status === "cancelled" || !o.createdAt) continue;
      const d = new Date(o.createdAt);
      if (isNaN(d.getTime())) continue;
      const hStr = CAIRO_HOUR_FMT.format(d);
      const h = Number(hStr) % 24;
      const cur = byHour.get(h);
      if (cur) {
        cur.orders += 1;
        cur.sales += Number(o.total) || 0;
      }
    }

    return {
      isToday,
      points: BUSINESS_HOURS_ORDER.map((h) => ({
        hour: h,
        label: getHourLabel(h, isAr),
        shortHour: `${String(h).padStart(2, "0")}:00`,
        orders: byHour.get(h)?.orders || 0,
        sales: Math.round(byHour.get(h)?.sales || 0),
      })),
    };
  }, [todayBranchOrders, branchOrders, isAr]);

  // 4. Latest 5 Orders
  const recentOrders = useMemo(() => {
    return [...branchOrders]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 5);
  }, [branchOrders]);

  const formatOrderTime = (iso?: string) => {
    if (!iso) return "—";
    const d = new Date(iso);
    if (isNaN(d.getTime())) return "—";
    const raw = CAIRO_TIME_FMT.format(d);
    return isAr ? raw.replace("AM", "ص").replace("PM", "م") : raw;
  };

  return (
    <div className="space-y-4">
      {/* Middle Row: Today Summary + Payment Methods Donut + Hourly Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Today Summary (3 cols) */}
        <div className="lg:col-span-3 rounded-2xl border border-border/80 bg-card p-4 shadow-xs flex flex-col justify-between">
          <div className="flex items-center gap-2 mb-3">
            <div className="w-7 h-7 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <CalendarDays className="w-4 h-4" />
            </div>
            <h3 className="text-sm font-black text-foreground">
              {pick("ملخص اليوم", "Today's Summary")}
            </h3>
          </div>

          <div className="space-y-2.5 flex-1 flex flex-col justify-center">
            {[
              {
                label: pick("إجمالي الطلبات", "Total Orders"),
                value: n(todayStats.totalOrders),
                iconCls: "bg-primary/10 text-primary",
                Icon: ShoppingCart,
              },
              {
                label: pick("تطبيق طلبات", "Talabat Orders"),
                value: n(todayStats.talabatOrders),
                iconCls: "bg-orange-100/90 text-orange-600 dark:bg-orange-950/50 dark:text-orange-300",
                Icon: Package,
              },
              {
                label: pick("طلبات كاش", "Cash Orders"),
                value: n(todayStats.cashOrders),
                iconCls: "bg-emerald-100/90 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-300",
                Icon: Banknote,
              },
              {
                label: pick("متوسط قيمة الطلب", "Avg Order Value"),
                value: money(todayStats.avgOrderValue),
                iconCls: "bg-indigo-100/90 text-indigo-600 dark:bg-indigo-950/50 dark:text-indigo-300",
                Icon: TrendingUp,
              },
            ].map((item) => {
              const Icon = item.Icon;
              return (
                <div
                  key={item.label}
                  className="flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 bg-muted/40 hover:bg-muted/70 transition-colors"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${item.iconCls}`}>
                      <Icon className="w-3.5 h-3.5" />
                    </div>
                    <span className="text-xs font-bold text-muted-foreground truncate">
                      {item.label}
                    </span>
                  </div>
                  <span className="font-mono text-xs font-black text-foreground whitespace-nowrap">
                    {item.value}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Payment Methods Donut (4 cols) */}
        <div className="lg:col-span-4 rounded-2xl border border-border/80 bg-card p-4 shadow-xs flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                <Wallet className="w-4 h-4" />
              </div>
              <h3 className="text-sm font-black text-foreground">
                {pick("طرق الدفع", "Payment Methods")}
              </h3>
            </div>
            <span className="text-[11px] font-bold text-muted-foreground">
              {pick("إجمالي السجل", "All time")}
            </span>
          </div>

          {donutData.totalCount === 0 ? (
            <div className="flex-1 flex items-center justify-center py-8 text-xs text-muted-foreground">
              {pick("لا توجد بيانات", "No payment data")}
            </div>
          ) : (
            <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 items-center gap-2">
              <div className="relative h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={donutData.slices}
                      dataKey="count"
                      nameKey="label"
                      cx="50%"
                      cy="50%"
                      innerRadius={48}
                      outerRadius={70}
                      paddingAngle={2}
                      stroke="none"
                    >
                      {donutData.slices.map((sl) => (
                        <Cell key={sl.label} fill={sl.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val: any, _name: any, item: any) => [
                        `${n(Number(val) || 0)} ${pick("طلب", "ord")} (${money(item?.payload?.total || 0)})`,
                        item?.payload?.label || "",
                      ]}
                      contentStyle={{
                        borderRadius: "12px",
                        border: "1px solid hsl(var(--border))",
                        backgroundColor: "hsl(var(--card))",
                        fontSize: "11px",
                        fontWeight: 700,
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="font-mono text-lg font-black text-foreground leading-none">
                    {n(donutData.totalCount)}
                  </span>
                  <span className="text-[10px] font-bold text-muted-foreground mt-1">
                    {pick("طلب", "orders")}
                  </span>
                </div>
              </div>

              <div className="space-y-2">
                {donutData.slices.map((sl) => (
                  <div key={sl.label} className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: sl.color }}
                      />
                      <span className="font-bold text-foreground truncate">{sl.label}</span>
                    </div>
                    <span className="font-mono text-[11px] font-black text-muted-foreground shrink-0">
                      {sl.pct}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Hourly Distribution AreaChart (5 cols) */}
        <div className="lg:col-span-5 rounded-2xl border border-border/80 bg-card p-4 shadow-xs flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                <BarChart3 className="w-4 h-4" />
              </div>
              <h3 className="text-sm font-black text-foreground">
                {pick("توزيع المبيعات خلال اليوم", "Hourly Sales Distribution")}
              </h3>
            </div>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-primary/10 text-primary">
              {hourlySeries.isToday
                ? pick("اليوم", "Today")
                : pick("تراكمي الساعات", "All-time pattern")}
            </span>
          </div>

          <div className="h-44 w-full flex-1" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={hourlySeries.points} margin={{ top: 10, right: 10, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="bmSalesGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#e11d48" stopOpacity={0.32} />
                    <stop offset="95%" stopColor="#e11d48" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" opacity={0.5} />
                <XAxis
                  dataKey="shortHour"
                  tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
                  tickLine={false}
                  axisLine={false}
                  interval={2}
                />
                <YAxis
                  tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
                  tickLine={false}
                  axisLine={false}
                  allowDecimals={false}
                />
                <Tooltip
                  labelFormatter={(lbl) => `${pick("الساعة", "Hour")}: ${lbl}`}
                  formatter={(val: any, name: any) =>
                    name === "orders"
                      ? [`${n(Number(val) || 0)} ${pick("طلب", "ord")}`, pick("الطلبات", "Orders")]
                      : [money(Number(val) || 0), pick("المبيعات", "Sales")]
                  }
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
                  fill="url(#bmSalesGrad)"
                  dot={{ r: 2.5, fill: "#e11d48", strokeWidth: 0 }}
                  activeDot={{ r: 5, fill: "#e11d48", stroke: "#fff", strokeWidth: 2 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Bottom Row: Recent Orders Table + Quick Actions 2x2 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Recent Orders (8 cols) */}
        <div className="lg:col-span-8 rounded-2xl border border-border/80 bg-card p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                <ShoppingBag className="w-4 h-4" />
              </div>
              <h3 className="text-sm font-black text-foreground">
                {pick("آخر الطلبات", "Recent Orders")}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab("orders")}
              className="text-xs font-black text-primary hover:underline cursor-pointer"
            >
              {pick("عرض الكل", "View All")}
            </button>
          </div>

          {recentOrders.length === 0 ? (
            <div className="py-8 text-center text-xs text-muted-foreground">
              {pick("لا توجد طلبات مسجلة لهذا الفرع بعد", "No orders recorded for this branch yet")}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border/70 text-muted-foreground font-bold">
                    <th className="py-2 px-2 text-start">{pick("رقم الطلب", "Order #")}</th>
                    <th className="py-2 px-2 text-start">{pick("الوقت", "Time")}</th>
                    <th className="py-2 px-2 text-start">{pick("طريقة الدفع", "Payment")}</th>
                    <th className="py-2 px-2 text-start">{pick("الكاشير", "Cashier")}</th>
                    <th className="py-2 px-2 text-start">{pick("القيمة", "Total")}</th>
                    <th className="py-2 px-2 text-start">{pick("الحالة", "Status")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {recentOrders.map((o) => {
                    const pm = getPaymentBadgeMeta(o, isAr);
                    const PmIcon = pm.Icon;
                    const isCancelled = o.status === "cancelled";
                    const isPending = o.status === "pending" || o.status === "preparing";
                    return (
                      <tr key={o.id} className="hover:bg-muted/30 transition-colors">
                        <td className="py-2.5 px-2 font-mono font-black text-primary whitespace-nowrap">
                          {o.orderNumber}
                        </td>
                        <td className="py-2.5 px-2 text-muted-foreground whitespace-nowrap">
                          <span className="inline-flex items-center gap-1 font-mono">
                            <Clock className="w-3 h-3 opacity-70" />
                            {formatOrderTime(o.createdAt)}
                          </span>
                        </td>
                        <td className="py-2.5 px-2 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-bold ${pm.pillCls}`}
                          >
                            <PmIcon className="w-3 h-3" />
                            {pm.label}
                          </span>
                        </td>
                        <td className="py-2.5 px-2 font-semibold text-foreground max-w-[160px] truncate">
                          {o.cashierName || "—"}
                        </td>
                        <td className="py-2.5 px-2 font-mono font-black text-foreground whitespace-nowrap">
                          {money(Number(o.total) || 0)}
                        </td>
                        <td className="py-2.5 px-2 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                              isCancelled
                                ? "bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/60"
                                : isPending
                                ? "bg-sky-50 text-sky-700 border border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800/60"
                                : "bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60"
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                isCancelled
                                  ? "bg-rose-500"
                                  : isPending
                                  ? "bg-sky-500"
                                  : "bg-emerald-500"
                              }`}
                            />
                            {isCancelled
                              ? pick("ملغى", "Cancelled")
                              : isPending
                              ? pick("قيد التنفيذ", "In Progress")
                              : pick("مكتمل", "Completed")}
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

        {/* Quick Actions 2x2 (4 cols) */}
        <div className="lg:col-span-4 rounded-2xl border border-border/80 bg-card p-4 shadow-xs flex flex-col">
          <div className="flex items-center gap-2 mb-3">
            <div className="w-7 h-7 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <Zap className="w-4 h-4" />
            </div>
            <h3 className="text-sm font-black text-foreground">
              {pick("إجراءات سريعة", "Quick Actions")}
            </h3>
          </div>

          <div className="grid grid-cols-2 gap-3 flex-1">
            {[
              {
                label: pick("سجل طلبات الفرع", "Branch Orders"),
                cls: "bg-rose-50/90 hover:bg-rose-100/90 border-rose-200/80 text-rose-800 dark:bg-rose-950/30 dark:hover:bg-rose-950/50 dark:border-rose-800/60 dark:text-rose-200",
                iconCls: "text-rose-600 dark:text-rose-300",
                Icon: ListOrdered,
                onClick: () => onNavigateTab("orders"),
              },
              {
                label: pick("تقرير إغلاق اليوم", "Day Closing Report"),
                cls: "bg-emerald-50/90 hover:bg-emerald-100/90 border-emerald-200/80 text-emerald-800 dark:bg-emerald-950/30 dark:hover:bg-emerald-950/50 dark:border-emerald-800/60 dark:text-emerald-200",
                iconCls: "text-emerald-600 dark:text-emerald-300",
                Icon: FileCheck2,
                onClick: () => onNavigateTab("day_closing_report"),
              },
              {
                label: pick("مبيعات الكاشير الشهري", "Monthly Cashier Sales"),
                cls: "bg-amber-50/90 hover:bg-amber-100/90 border-amber-200/80 text-amber-800 dark:bg-amber-950/30 dark:hover:bg-amber-950/50 dark:border-amber-800/60 dark:text-amber-200",
                iconCls: "text-amber-600 dark:text-amber-300",
                Icon: BarChart3,
                onClick: () => onNavigateTab("cashier_monthly"),
              },
              {
                label: pick("تقرير الأصناف المباعة", "Sold Items Report"),
                cls: "bg-purple-50/90 hover:bg-purple-100/90 border-purple-200/80 text-purple-800 dark:bg-purple-950/30 dark:hover:bg-purple-950/50 dark:border-purple-800/60 dark:text-purple-200",
                iconCls: "text-purple-600 dark:text-purple-300",
                Icon: Package,
                onClick: () => {
                  onNavigateTab("report");
                  onScrollToItems?.();
                },
              },
            ].map((act) => {
              const Icon = act.Icon;
              return (
                <button
                  key={act.label}
                  type="button"
                  onClick={act.onClick}
                  className={`flex flex-col items-center justify-center gap-2 rounded-2xl border p-3.5 text-center transition-all hover:shadow-sm cursor-pointer ${act.cls}`}
                >
                  <Icon className={`w-6 h-6 ${act.iconCls}`} />
                  <span className="text-xs font-black leading-snug">{act.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
