import { useMemo } from "react";
import { Link } from "@tanstack/react-router";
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
  Activity,
  Award,
  Clock,
  CreditCard,
  Flame,
  LayoutGrid,
  PieChart as PieChartIcon,
  Settings,
  ShoppingBag,
  Store,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { useInventoryStore } from "@/lib/inventory-store";
import { BRANCH_NAMES_MAP } from "@/lib/pos-orders-store";
import { Panel } from "@/components/kit";

interface PosOrderLike {
  id: string;
  total: number;
  status?: string;
  orderType?: string;
  orderPlatform?: string;
  paymentMethod?: string;
  createdAt?: string | number | Date;
  branchId?: string;
  branchName?: { ar: string; en: string };
}

interface PaymentSlice {
  key: string;
  ar: string;
  en: string;
  icon: string;
  count: number;
  total: number;
}

interface ExecutiveChartsSuiteProps {
  orders: PosOrderLike[];
  paymentBreakdown: PaymentSlice[];
  isBranchScoped: boolean;
}

const CHART_COLORS = [
  "#2563eb", // blue
  "#10b981", // emerald
  "#f59e0b", // amber
  "#8b5cf6", // violet
  "#ef4444", // rose
  "#06b6d4", // cyan
  "#ec4899", // pink
  "#64748b", // slate
];

const CAIRO_HOUR_FMT = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Africa/Cairo",
  hour: "2-digit",
  hour12: false,
});

export function ExecutiveChartsSuite({
  orders,
  paymentBreakdown,
  isBranchScoped,
}: ExecutiveChartsSuiteProps) {
  const { pick, money, n } = useI18n();
  const { branches: liveBranches } = useInventoryStore();

  // Build fast lookup map: branch id / code (lowercase) -> { ar, en }
  const branchNameLookup = useMemo(() => {
    const map = new Map<string, { ar: string; en: string }>();
    for (const [k, v] of Object.entries(BRANCH_NAMES_MAP || {})) {
      if (v?.ar || v?.en) {
        map.set(k.toLowerCase(), { ar: v.ar, en: v.en });
      }
    }
    for (const b of liveBranches || []) {
      const entry = { ar: b.name?.ar || b.code || b.id, en: b.name?.en || b.code || b.id };
      if (b.id) map.set(String(b.id).toLowerCase(), entry);
      if (b.code) map.set(String(b.code).toLowerCase(), entry);
    }
    return map;
  }, [liveBranches]);

  // 1) Payment Methods Pie Data
  const paymentPieData = useMemo(() => {
    const active = paymentBreakdown
      .filter((p) => p.total > 0)
      .map((p, idx) => ({
        name: pick(p.ar, p.en),
        value: Math.round(p.total * 100) / 100,
        count: p.count,
        color: CHART_COLORS[idx % CHART_COLORS.length]!,
      }));
    return active;
  }, [paymentBreakdown, pick]);

  const paymentGrandTotal = useMemo(
    () => paymentPieData.reduce((s, p) => s + p.value, 0),
    [paymentPieData]
  );

  // 2) Top Branches Leaderboard (Admin view)
  const topBranchesData = useMemo(() => {
    if (isBranchScoped) return [];
    const map = new Map<
      string,
      { name: string; total: number; count: number; avg: number }
    >();
    for (const o of orders) {
      if (o.status === "cancelled") continue;
      const rawId = String(o.branchId || "").trim();
      const key = (rawId || o.branchName?.ar || "other").toLowerCase();
      const resolved = branchNameLookup.get(key) || (rawId ? branchNameLookup.get(rawId.toLowerCase()) : undefined);
      const isCodeLike = (s?: string) => !s || /^br-\d+$/i.test(s.trim()) || s.trim().toLowerCase() === key;
      const arName =
        resolved?.ar || (!isCodeLike(o.branchName?.ar) ? o.branchName!.ar : o.branchName?.ar || rawId || "فرع");
      const enName =
        resolved?.en || (!isCodeLike(o.branchName?.en) ? o.branchName!.en : o.branchName?.en || rawId || "Branch");
      const label = pick(arName, enName)
        .replace(/^فرع\s+/i, "")
        .replace(/\s*Branch$/i, "");
      const curr = map.get(key) || { name: label, total: 0, count: 0, avg: 0 };
      curr.total += Number(o.total || 0);
      curr.count += 1;
      map.set(key, curr);
    }
    return Array.from(map.values())
      .map((b) => ({
        ...b,
        total: Math.round(b.total * 100) / 100,
        avg: b.count > 0 ? Math.round((b.total / b.count) * 100) / 100 : 0,
      }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 8);
  }, [orders, isBranchScoped, pick, branchNameLookup]);

  // 3) Hourly Sales Velocity (09:00 -> 04:00 Cairo business cycle)
  const hourlyData = useMemo(() => {
    const orderHours = [
      9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 0, 1, 2, 3, 4,
    ];
    const buckets = new Map<number, { sales: number; count: number }>();
    for (const h of orderHours) buckets.set(h, { sales: 0, count: 0 });

    for (const o of orders) {
      if (o.status === "cancelled" || !o.createdAt) continue;
      const d = new Date(o.createdAt);
      if (Number.isNaN(d.getTime())) continue;
      const rawH = Number(CAIRO_HOUR_FMT.format(d));
      const h = rawH === 24 ? 0 : rawH;
      const b = buckets.get(h);
      if (b) {
        b.sales += Number(o.total || 0);
        b.count += 1;
      }
    }

    return orderHours.map((h) => {
      const b = buckets.get(h)!;
      return {
        hour: `${String(h).padStart(2, "0")}:00`,
        sales: Math.round(b.sales * 100) / 100,
        orders: b.count,
      };
    });
  }, [orders]);

  // 4) Order Type / Channel Mix
  const channelMixData = useMemo(() => {
    const counts = new Map<string, { labelAr: string; labelEn: string; total: number; count: number }>();
    for (const o of orders) {
      if (o.status === "cancelled") continue;
      const plat = String(o.orderPlatform || "direct").toLowerCase();
      const type = String(o.orderType || "takeaway").toLowerCase();
      const key = plat !== "direct" && plat !== "" ? `plat:${plat}` : `type:${type}`;
      let labelAr = "تيك أواي";
      let labelEn = "Takeaway";
      if (key === "type:dine_in") {
        labelAr = "صالة (داخلي)";
        labelEn = "Dine-in";
      } else if (key === "type:delivery") {
        labelAr = "دليفري مباشر";
        labelEn = "Direct Delivery";
      } else if (key.startsWith("plat:")) {
        labelAr = plat === "talabat" ? "طلبات (Talabat)" : plat.toUpperCase();
        labelEn = plat.toUpperCase();
      }
      const curr = counts.get(key) || { labelAr, labelEn, total: 0, count: 0 };
      curr.total += Number(o.total || 0);
      curr.count += 1;
      counts.set(key, curr);
    }
    const grand = Array.from(counts.values()).reduce((s, c) => s + c.total, 0) || 1;
    return Array.from(counts.values())
      .map((c, idx) => ({
        name: pick(c.labelAr, c.labelEn),
        total: Math.round(c.total * 100) / 100,
        count: c.count,
        pct: Math.round((c.total / grand) * 100),
        color: CHART_COLORS[idx % CHART_COLORS.length]!,
      }))
      .sort((a, b) => b.total - a.total);
  }, [orders, pick]);

  // 5) Executive Smart Insights Strip
  const smartInsights = useMemo(() => {
    const peak = [...hourlyData].sort((a, b) => b.sales - a.sales)[0];
    const topBranch = topBranchesData[0];
    const cashSlice = paymentBreakdown.find((p) => p.key === "cash");
    const cashPct =
      paymentGrandTotal > 0 && cashSlice
        ? Math.round((cashSlice.total / paymentGrandTotal) * 100)
        : 0;
    const validOrders = orders.filter((o) => o.status !== "cancelled");
    const totalRev = validOrders.reduce((s, o) => s + Number(o.total || 0), 0);
    const avgBasket = validOrders.length > 0 ? totalRev / validOrders.length : 0;

    return { peak, topBranch, cashPct, avgBasket, orderCount: validOrders.length };
  }, [hourlyData, topBranchesData, paymentBreakdown, paymentGrandTotal, orders]);

  return (
    <div className="space-y-6 mt-6">
      {/* Quick Admin Command Bar */}
      {!isBranchScoped && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-border/80 bg-card/80 p-3 shadow-xs">
          <span className="inline-flex items-center gap-1.5 px-2 text-xs font-black text-muted-foreground">
            <LayoutGrid className="size-3.5 text-primary" />
            {pick("اختصارات سريعة:", "Quick Actions:")}
          </span>
          {[
            { to: "/approvals", label: pick("مركز الاعتمادات", "Approvals"), icon: Award },
            { to: "/pos", label: pick("نقطة البيع", "POS"), icon: Store },
            { to: "/branch-sales", label: pick("مبيعات الفروع", "Branch Sales"), icon: TrendingUp },
            { to: "/accounting", label: pick("المحاسبة والميزان", "Accounting"), icon: Wallet },
            { to: "/inventory", label: pick("المخزون والأصناف", "Inventory"), icon: ShoppingBag },
            { to: "/reports", label: pick("التقارير الذكية", "BI Reports"), icon: Activity },
            { to: "/settings", label: pick("الإعدادات ومواعيد الفروع", "Settings & Hours"), icon: Settings },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to as any}
                className="inline-flex items-center gap-1.5 rounded-xl border border-border/70 bg-background px-3 py-1.5 text-xs font-bold text-foreground hover:border-primary hover:bg-primary/5 hover:text-primary transition-all"
              >
                <Icon className="size-3.5" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      )}

      {/* Executive Live Insights Highlight Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-amber-500/25 bg-gradient-to-br from-amber-500/10 via-card to-card p-4 shadow-xs">
          <div className="flex items-center gap-2 text-xs font-bold text-amber-700 dark:text-amber-400">
            <Flame className="size-4" />
            <span>{pick("ساعة الذروة اليوم", "Peak Rush Hour")}</span>
          </div>
          <p className="mt-2 font-mono text-xl font-black text-foreground">
            {smartInsights.peak && smartInsights.peak.sales > 0 ? smartInsights.peak.hour : "—"}
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            {smartInsights.peak && smartInsights.peak.sales > 0
              ? `${money(smartInsights.peak.sales)} · ${n(smartInsights.peak.orders)} ${pick("طلب", "orders")}`
              : pick("لا توجد بيانات كافية", "No peak data yet")}
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-500/25 bg-gradient-to-br from-emerald-500/10 via-card to-card p-4 shadow-xs">
          <div className="flex items-center gap-2 text-xs font-bold text-emerald-700 dark:text-emerald-400">
            <Award className="size-4" />
            <span>{isBranchScoped ? pick("إجمالي طلبات اليوم", "Today's Orders") : pick("أعلى فرع اليوم", "Top Branch Today")}</span>
          </div>
          <p className="mt-2 text-lg font-black text-foreground truncate">
            {isBranchScoped
              ? `${n(smartInsights.orderCount)} ${pick("طلب", "orders")}`
              : smartInsights.topBranch
                ? smartInsights.topBranch.name
                : "—"}
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground font-mono">
            {isBranchScoped
              ? `${pick("متوسط السلة", "Avg")}: ${money(smartInsights.avgBasket)}`
              : smartInsights.topBranch
                ? `${money(smartInsights.topBranch.total)} · ${n(smartInsights.topBranch.count)} ${pick("طلب", "orders")}`
                : pick("لا توجد مبيعات اليوم", "No sales today")}
          </p>
        </div>

        <div className="rounded-2xl border border-blue-500/25 bg-gradient-to-br from-blue-500/10 via-card to-card p-4 shadow-xs">
          <div className="flex items-center gap-2 text-xs font-bold text-blue-700 dark:text-blue-400">
            <CreditCard className="size-4" />
            <span>{pick("نسبة الكاش اليوم", "Cash Payment Share")}</span>
          </div>
          <p className="mt-2 font-mono text-xl font-black text-foreground">
            {smartInsights.cashPct}%
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            {pick(`مقابل ${100 - smartInsights.cashPct}% مدفوعات إلكترونية`, `vs ${100 - smartInsights.cashPct}% digital payments`)}
          </p>
        </div>

        <div className="rounded-2xl border border-violet-500/25 bg-gradient-to-br from-violet-500/10 via-card to-card p-4 shadow-xs">
          <div className="flex items-center gap-2 text-xs font-bold text-violet-700 dark:text-violet-400">
            <Clock className="size-4" />
            <span>{pick("متوسط قيمة الفاتورة", "Average Basket Value")}</span>
          </div>
          <p className="mt-2 font-mono text-xl font-black text-foreground">
            {money(smartInsights.avgBasket)}
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            {n(smartInsights.orderCount)} {pick("طلب مكتمل اليوم", "completed orders today")}
          </p>
        </div>
      </div>

      {/* Row 1: Hourly Sales Velocity AreaChart + Payment Mix PieChart */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Panel
          title={pick("منحنى سرعة المبيعات بالساعة (اليوم)", "Hourly Sales Velocity (Today)")}
          className="lg:col-span-2"
          aside={<Activity className="size-4 text-primary" />}
        >
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={hourlyData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="execSalesGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2563eb" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#2563eb" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="hour" tick={{ fontSize: 10 }} stroke="var(--muted-foreground)" />
                <YAxis tick={{ fontSize: 10 }} stroke="var(--muted-foreground)" width={52} />
                <Tooltip
                  contentStyle={{
                    background: "var(--card)",
                    border: "1px solid var(--border)",
                    borderRadius: 12,
                    fontSize: 12,
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="sales"
                  name={pick("المبيعات", "Sales")}
                  stroke="#2563eb"
                  strokeWidth={2.5}
                  fill="url(#execSalesGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel
          title={pick("نسب طرق الدفع (مخطط دائري)", "Payment Share Diagram")}
          aside={<PieChartIcon className="size-4 text-emerald-600" />}
        >
          {paymentPieData.length > 0 ? (
            <div className="flex flex-col items-center">
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={paymentPieData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={44}
                      outerRadius={70}
                      paddingAngle={3}
                    >
                      {paymentPieData.map((entry, idx) => (
                        <Cell key={`cell-${idx}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val: any) => money(Number(val))}
                      contentStyle={{
                        background: "var(--card)",
                        border: "1px solid var(--border)",
                        borderRadius: 10,
                        fontSize: 12,
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-2 w-full space-y-1.5 text-xs">
                {paymentPieData.slice(0, 5).map((p) => {
                  const pct = paymentGrandTotal > 0 ? Math.round((p.value / paymentGrandTotal) * 100) : 0;
                  return (
                    <div key={p.name} className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 truncate font-semibold text-foreground">
                        <span className="size-2.5 rounded-full shrink-0" style={{ background: p.color }} />
                        <span className="truncate">{p.name}</span>
                      </span>
                      <span className="font-mono font-bold text-muted-foreground shrink-0">
                        {pct}% · {money(p.value)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="flex h-52 items-center justify-center text-xs text-muted-foreground">
              {pick("لا توجد مدفوعات مسجلة اليوم", "No payment data today")}
            </div>
          )}
        </Panel>
      </div>

      {/* Row 2: Top Performing Branches Chart (Admin) + Channel Mix Progress Bars */}
      <div className={`grid gap-6 ${isBranchScoped ? "lg:grid-cols-1" : "lg:grid-cols-3"}`}>
        {!isBranchScoped && (
          <Panel
            title={pick("ترتيب أعلى الفروع مبيعاً اليوم", "Top Performing Branches Today")}
            className="lg:col-span-2"
            aside={
              <Link to="/branch-sales" className="text-xs font-bold text-primary hover:underline">
                {pick("تفاصيل الفروع", "View All")}
              </Link>
            }
          >
            {topBranchesData.length > 0 ? (
              <div className="space-y-3 pt-1">
                {(() => {
                  const maxTotal = Math.max(...topBranchesData.map((b) => b.total), 1);
                  const grandTotal = topBranchesData.reduce((s, b) => s + b.total, 0) || 1;
                  return topBranchesData.map((b, i) => {
                    const widthPct = Math.max(Math.round((b.total / maxTotal) * 100), 4);
                    const sharePct = Math.round((b.total / grandTotal) * 100);
                    const color = CHART_COLORS[i % CHART_COLORS.length]!;
                    return (
                      <div key={b.name} className="space-y-1.5">
                        <div className="flex items-center justify-between gap-3 text-xs">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-[10px] font-black text-white"
                              style={{ background: color }}
                            >
                              {i + 1}
                            </span>
                            <span className="font-bold text-foreground truncate">{b.name}</span>
                            <span className="hidden sm:inline text-[10px] text-muted-foreground shrink-0">
                              ({n(b.count)} {pick("طلب", "orders")} · {pick("متوسط", "avg")} {money(b.avg)})
                            </span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0 font-mono">
                            <span className="text-[11px] font-semibold text-muted-foreground">{sharePct}%</span>
                            <span className="font-black text-foreground">{money(b.total)}</span>
                          </div>
                        </div>
                        <div className="h-3 w-full overflow-hidden rounded-full bg-muted/80">
                          <div
                            className="h-full rounded-full transition-all duration-500"
                            style={{ width: `${widthPct}%`, background: color }}
                          />
                        </div>
                      </div>
                    );
                  });
                })()}
              </div>
            ) : (
              <div className="flex h-52 items-center justify-center text-xs text-muted-foreground">
                {pick("لا توجد مبيعات فروع مسجلة اليوم", "No branch sales recorded today")}
              </div>
            )}
          </Panel>
        )}

        <Panel
          title={pick("توزيع قنوات البيع والمنصات", "Sales Channels & Platforms Mix")}
          aside={<ShoppingBag className="size-4 text-violet-600" />}
        >
          {channelMixData.length > 0 ? (
            <div className="space-y-3.5 pt-1">
              {channelMixData.map((ch) => (
                <div key={ch.name} className="space-y-1">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-foreground truncate">{ch.name}</span>
                    <span className="font-mono text-muted-foreground shrink-0">
                      {ch.pct}% · {money(ch.total)}
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{ width: `${Math.max(ch.pct, 3)}%`, background: ch.color }}
                    />
                  </div>
                  <div className="text-[10px] text-muted-foreground">
                    {n(ch.count)} {pick("طلب", "orders")}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex h-44 items-center justify-center text-xs text-muted-foreground">
              {pick("لا توجد طلبات اليوم بعد", "No orders today yet")}
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}
