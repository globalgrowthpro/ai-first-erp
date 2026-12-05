import { useState, useMemo, useRef } from "react";
import { Link } from "@tanstack/react-router";
import { getBusinessDateKey, getCurrentBusinessDateKey, usePosBusinessDayStore } from "@/lib/pos-business-day-store";
import {
  Store,
  Calendar,
  Download,
  Printer,
  TrendingUp,
  CreditCard,
  Banknote,
  Receipt,
  RotateCcw,
  CheckCircle2,
  FileSpreadsheet,
  Building2,
  Clock,
  Layers,
  ChevronDown,
  Filter,
  DollarSign,
  ShoppingBag,
  Search,
  Eye,
  X,
  FileText,
  BadgePercent,
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  Award,
  BarChart3,
  Flame,
  Tag,
  Percent,
  Wallet,
  Scale,
  Coins,
  Bell,
} from "lucide-react";
import * as XLSX from "xlsx";
import { safeDownloadWorkbook } from "@/lib/excel-utils";
import { useI18n } from "@/lib/i18n";
import { Btn, StatusPill, TablePagination, usePagination } from "@/components/kit";
import { usePosOrdersStore, BRANCH_NAMES_MAP, type AdminPosOrder } from "@/lib/pos-orders-store";
import { useInventoryStore } from "@/lib/inventory-store";
import { useSalesStore, type BizDocument } from "@/lib/documents-store";
import { useReturnsStore } from "@/lib/returns-store";
import { useTreasuryStore } from "@/lib/treasury-store";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

interface DonutSegment {
  label: string;
  percent: number;
  color: string;
  dotClass: string;
}

function AnalyticsDonutCard({
  title,
  centerLabel,
  centerValue,
  segments,
}: {
  title: string;
  centerLabel: string;
  centerValue: string;
  segments: DonutSegment[];
}) {
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  const totalPct = segments.reduce((s, seg) => s + Math.max(0, seg.percent), 0);
  let cumulative = 0;

  return (
    <div className="bg-secondary/35 rounded-2xl p-4 border border-border/70 flex flex-col justify-between h-full">
      <div className="text-xs font-black text-foreground text-center mb-2">{title}</div>
      <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row items-center justify-center gap-4 my-auto">
        <div className="relative w-32 h-32 shrink-0 flex items-center justify-center">
          <svg viewBox="0 0 110 110" className="w-full h-full -rotate-90">
            <circle
              cx="55"
              cy="55"
              r={radius}
              fill="none"
              stroke="currentColor"
              strokeWidth="14"
              className="text-border/60"
            />
            {totalPct > 0 &&
              segments.map((seg) => {
                const pct = Math.max(0, seg.percent);
                if (pct <= 0) return null;
                const segLen = (pct / 100) * circumference;
                const offset = -(cumulative / 100) * circumference;
                cumulative += pct;
                return (
                  <circle
                    key={seg.label}
                    cx="55"
                    cy="55"
                    r={radius}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth="14"
                    strokeDasharray={`${segLen} ${circumference}`}
                    strokeDashoffset={offset}
                    strokeLinecap="butt"
                  />
                );
              })}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-2">
            <span className="text-[9px] font-bold text-muted-foreground leading-tight">{centerLabel}</span>
            <span className="text-xs font-black text-foreground font-mono mt-0.5">{centerValue}</span>
          </div>
        </div>

        <div className="w-full space-y-1.5 text-[11px]">
          {segments.map((seg) => (
            <div key={seg.label} className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className={`w-2 h-2 rounded-full shrink-0 ${seg.dotClass}`} />
                <span className="text-muted-foreground font-semibold truncate">{seg.label}</span>
              </div>
              <span className="font-mono font-bold text-foreground shrink-0">{seg.percent}%</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

interface SalesAnalysisReportViewProps {
  initialBranch?: string;
  onNavigateBack?: () => void;
}

export function SalesAnalysisReportView({
  initialBranch = "all",
  onNavigateBack,
}: SalesAnalysisReportViewProps) {
  const { lang, money, pick } = useI18n();
  const { orders: livePosOrders, refresh: refreshOrders, loading: posLoading } = usePosOrdersStore();
  const { branches: dbBranches = [] } = useInventoryStore();
  const { documents: salesDocuments } = useSalesStore();
  const { returnNotes } = useReturnsStore();
  const { safes, transactions: treasuryTransactions } = useTreasuryStore();

  const availableBranches = useMemo(() => {
    if (dbBranches.length > 0) {
      return dbBranches.map((b) => ({
        id: b.code || b.id,
        uuid: b.id,
        code: b.code,
        name: b.name,
        city: b.city || b.district || "منطقة تشغيل",
      }));
    }
    return Object.entries(BRANCH_NAMES_MAP).map(([code, name]) => ({
      id: code,
      uuid: code,
      code,
      name: { ar: name.ar, en: name.en },
      city: "منطقة تشغيل",
    }));
  }, [dbBranches]);

  const getBranchDisplayName = (branchKey: string, locale: "ar" | "en" = "ar") => {
    const found = availableBranches.find((b) => b.id === branchKey || b.uuid === branchKey || b.code === branchKey);
    if (found) return locale === "ar" ? found.name.ar : found.name.en;
    const mapped = BRANCH_NAMES_MAP[branchKey];
    if (mapped) return locale === "ar" ? mapped.ar : mapped.en;
    return branchKey;
  };

  // Filters State
  const [selectedChain, setSelectedChain] = useState<string>("wazeer_el_helw");
  const [selectedBranch, setSelectedBranch] = useState<string>(initialBranch);
  type DatePreset = "all" | "today" | "yesterday" | "last_7_days" | "this_month" | "last_month" | "all_time" | "custom";
  const [dateRangePreset, setDateRangePreset] = useState<DatePreset>("all");
  const [dateFrom, setDateFrom] = useState<string>("");
  const [dateTo, setDateTo] = useState<string>("");
  const [selectedShift, setSelectedShift] = useState<string>("all");
  const [viewTab, setViewTab] = useState<"summary" | "branches_matrix" | "daily_ledger" | "orders_list">("summary");

  // Search & Order Details Modal
  const [orderSearchQuery, setOrderSearchQuery] = useState<string>("");
  const [selectedOrderDetails, setSelectedOrderDetails] = useState<AdminPosOrder | null>(null);

  const reportPrintRef = useRef<HTMLDivElement>(null);

  const formatYmd = (dt: Date) => {
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, "0");
    const d = String(dt.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  };

  usePosBusinessDayStore();
  // Handle Preset Changes
  const handlePresetChange = (preset: DatePreset) => {
    setDateRangePreset(preset);
    const todayStr = getCurrentBusinessDateKey() || formatYmd(new Date());
    const baseDate = new Date(`${todayStr}T12:00:00Z`);
    if (preset === "all") {
      setDateFrom("");
      setDateTo("");
    } else if (preset === "today") {
      setDateFrom(todayStr);
      setDateTo(todayStr);
    } else if (preset === "yesterday") {
      const yest = new Date(baseDate);
      yest.setUTCDate(yest.getUTCDate() - 1);
      const yestStr = yest.toISOString().slice(0, 10);
      setDateFrom(yestStr);
      setDateTo(yestStr);
    } else if (preset === "last_7_days") {
      const start = new Date(baseDate);
      start.setUTCDate(start.getUTCDate() - 6);
      setDateFrom(start.toISOString().slice(0, 10));
      setDateTo(todayStr);
    } else if (preset === "this_month") {
      const y = baseDate.getUTCFullYear();
      const m = String(baseDate.getUTCMonth() + 1).padStart(2, "0");
      setDateFrom(`${y}-${m}-01`);
      setDateTo(`${y}-${m}-${String(new Date(Date.UTC(y, baseDate.getUTCMonth() + 1, 0)).getUTCDate()).padStart(2, "0")}`);
    } else if (preset === "last_month") {
      const prev = new Date(Date.UTC(baseDate.getUTCFullYear(), baseDate.getUTCMonth() - 1, 1));
      const y = prev.getUTCFullYear();
      const m = String(prev.getUTCMonth() + 1).padStart(2, "0");
      setDateFrom(`${y}-${m}-01`);
      setDateTo(`${y}-${m}-${String(new Date(Date.UTC(y, prev.getUTCMonth() + 1, 0)).getUTCDate()).padStart(2, "0")}`);
    } else if (preset === "all_time") {
      const y = baseDate.getUTCFullYear();
      setDateFrom(`${y}-01-01`);
      setDateTo(`${y}-12-31`);
    }
  };

  // Filtered orders matching branch (or all branches) & date range strictly from the live store
  const matchingOrders = useMemo(() => {
    const selectedObj = availableBranches.find(
      (b) => b.id === selectedBranch || b.uuid === selectedBranch || b.code === selectedBranch
    );
    return (livePosOrders || []).filter((ord) => {
      if (selectedBranch !== "all") {
        const matchesBranch =
          ord.branchId === selectedBranch ||
          (selectedObj && (ord.branchId === selectedObj.id || ord.branchId === selectedObj.uuid || ord.branchId === selectedObj.code));
        if (!matchesBranch) return false;
      }
      const orderDate = getBusinessDateKey(ord.createdAt || "", ord.branchId);
      if (dateFrom && orderDate < dateFrom) return false;
      if (dateTo && orderDate > dateTo) return false;
      return true;
    });
  }, [livePosOrders, selectedBranch, dateFrom, dateTo]);

  // Dynamic real calculations derived 100% from matching orders
  const reportData = useMemo(() => {
    const grossSales = matchingOrders.reduce((sum, o) => sum + (Number(o.subtotal) || Number(o.total) || 0), 0);
    const netSales = matchingOrders.reduce((sum, o) => sum + (Number(o.total) || 0), 0);
    const orderCount = matchingOrders.length;
    const averageTicket = orderCount > 0 ? netSales / orderCount : 0;
    const discount = matchingOrders.reduce((sum, o) => sum + (Number(o.discountAmount) || 0), 0);
    const tax = matchingOrders.reduce((sum, o) => sum + (Number(o.vatAmount) || 0), 0);
    const service = matchingOrders.reduce((sum, o) => sum + (Number(o.deliveryFee) || 0), 0);
    const rounding = 0;
    const tips = 0;

    // Real branch/treasury payment expenses within date range
    const selectedBranchObj = availableBranches.find(
      (b) => b.id === selectedBranch || b.uuid === selectedBranch || b.code === selectedBranch
    );
    const matchingExpenses = (treasuryTransactions || []).filter((tx) => {
      if (tx.txType !== "payment") return false;
      const dStr = (tx.txDate || tx.createdAt || "").slice(0, 10);
      if (dateFrom && dStr < dateFrom) return false;
      if (dateTo && dStr > dateTo) return false;
      if (selectedBranch !== "all") {
        const safe = (safes || []).find((s) => s.id === tx.safeId);
        if (!safe?.branchId) return false;
        const matchesBr =
          safe.branchId === selectedBranch ||
          (selectedBranchObj &&
            (safe.branchId === selectedBranchObj.id ||
              safe.branchId === selectedBranchObj.uuid ||
              safe.branchId === selectedBranchObj.code));
        if (!matchesBr) return false;
      }
      return true;
    });
    const expenses = matchingExpenses.reduce((sum, tx) => sum + (Number(tx.amount) || 0), 0);

    const received = 0;
    const advance = 0;
    const closedAdvance = 0;

    const cancelledOrders = matchingOrders.filter((o) => o.status === "cancelled" || o.status === "refunded");
    const matchingReturnNotes = (returnNotes || []).filter((rn) => {
      if (rn.noteType !== "credit_note") return false;
      const dStr = (rn.returnDate || rn.createdAt || "").slice(0, 10);
      if (dateFrom && dStr < dateFrom) return false;
      if (dateTo && dStr > dateTo) return false;
      if (selectedBranch !== "all" && rn.warehouseId) {
        const matchesBr =
          rn.warehouseId === selectedBranch ||
          (selectedBranchObj &&
            (rn.warehouseId === selectedBranchObj.id ||
              rn.warehouseId === selectedBranchObj.uuid ||
              rn.warehouseId === selectedBranchObj.code));
        if (!matchesBr) return false;
      }
      return true;
    });
    const returnsCount = cancelledOrders.length + matchingReturnNotes.length;
    const returnsAmount =
      cancelledOrders.reduce((s, o) => s + (Number(o.total) || 0), 0) +
      matchingReturnNotes.reduce((s, rn) => s + (Number(rn.totalAmount) || 0), 0);

    // Channels breakdown strictly calculated from actual orders
    const channels = {
      takeaway: { sales: 0, count: 0, avg: 0, percent: 0 },
      delivery: { sales: 0, count: 0, avg: 0, percent: 0 },
      dineIn: { sales: 0, count: 0, avg: 0, percent: 0 },
      aggregators: { sales: 0, count: 0, avg: 0, percent: 0 },
    };

    matchingOrders.forEach((ord) => {
      const type = (ord.orderType || "").toLowerCase();
      const plat = (ord.orderPlatform || "").toLowerCase();
      const amt = Number(ord.total) || 0;

      if (plat && plat !== "direct") {
        channels.aggregators.sales += amt;
        channels.aggregators.count += 1;
      } else if (type === "dine_in") {
        channels.dineIn.sales += amt;
        channels.dineIn.count += 1;
      } else if (type === "delivery") {
        channels.delivery.sales += amt;
        channels.delivery.count += 1;
      } else {
        channels.takeaway.sales += amt;
        channels.takeaway.count += 1;
      }
    });

    const totalChannelSales = netSales || 1;
    channels.takeaway.avg = channels.takeaway.count ? channels.takeaway.sales / channels.takeaway.count : 0;
    channels.takeaway.percent = Number(((channels.takeaway.sales / totalChannelSales) * 100).toFixed(1));

    channels.delivery.avg = channels.delivery.count ? channels.delivery.sales / channels.delivery.count : 0;
    channels.delivery.percent = Number(((channels.delivery.sales / totalChannelSales) * 100).toFixed(1));

    channels.dineIn.avg = channels.dineIn.count ? channels.dineIn.sales / channels.dineIn.count : 0;
    channels.dineIn.percent = Number(((channels.dineIn.sales / totalChannelSales) * 100).toFixed(1));

    channels.aggregators.avg = channels.aggregators.count ? channels.aggregators.sales / channels.aggregators.count : 0;
    channels.aggregators.percent = Number(((channels.aggregators.sales / totalChannelSales) * 100).toFixed(1));

    // Payments breakdown strictly calculated from actual orders
    const payments = {
      cash: { count: 0, total: 0, percent: 0 },
      visa: { count: 0, total: 0, percent: 0 },
      aggregatorCash: { count: 0, total: 0, percent: 0 },
      aggregatorVisa: { count: 0, total: 0, percent: 0 },
      other: { count: 0, total: 0, percent: 0 },
    };

    matchingOrders.forEach((ord) => {
      const m = (ord.paymentMethod || "").toLowerCase();
      const plat = (ord.orderPlatform || "").toLowerCase();
      const amt = Number(ord.total) || 0;

      if (plat && plat !== "direct") {
        if (m === "cash" || m === "نقداً") {
          payments.aggregatorCash.count += 1;
          payments.aggregatorCash.total += amt;
        } else {
          payments.aggregatorVisa.count += 1;
          payments.aggregatorVisa.total += amt;
        }
      } else if (m.includes("cash") || m === "نقداً") {
        payments.cash.count += 1;
        payments.cash.total += amt;
      } else if (m.includes("card") || m.includes("visa") || m === "فيزا") {
        payments.visa.count += 1;
        payments.visa.total += amt;
      } else {
        payments.other.count += 1;
        payments.other.total += amt;
      }
    });

    const totalCollected = netSales || 1;
    payments.cash.percent = Number(((payments.cash.total / totalCollected) * 100).toFixed(2));
    payments.visa.percent = Number(((payments.visa.total / totalCollected) * 100).toFixed(2));
    payments.aggregatorCash.percent = Number(((payments.aggregatorCash.total / totalCollected) * 100).toFixed(2));
    payments.aggregatorVisa.percent = Number(((payments.aggregatorVisa.total / totalCollected) * 100).toFixed(2));
    payments.other.percent = Number(((payments.other.total / totalCollected) * 100).toFixed(2));

    // Detailed breakdown across ALL POS payment methods (including custom methods)
    const BASE_METHODS: Array<{
      id: string;
      ar: string;
      en: string;
      icon: string;
      color: string;
      dotClass: string;
      cardCls: string;
      iconBg: string;
      pillCls: string;
      valCls: string;
      barCls: string;
    }> = [
      { id: "cash", ar: "نقدي (كاش)", en: "Cash", icon: "💵", color: "#10b981", dotClass: "bg-emerald-500", cardCls: "bg-emerald-500/5 border-emerald-500/30", iconBg: "bg-emerald-600 text-white", pillCls: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300", valCls: "text-emerald-700 dark:text-emerald-300", barCls: "bg-emerald-500/70" },
      { id: "card", ar: "فيزا / بطاقات", en: "Card / Visa", icon: "💳", color: "#3b82f6", dotClass: "bg-blue-500", cardCls: "bg-blue-500/5 border-blue-500/30", iconBg: "bg-blue-600 text-white", pillCls: "bg-blue-500/15 text-blue-700 dark:text-blue-300", valCls: "text-blue-700 dark:text-blue-300", barCls: "bg-blue-500/70" },
      { id: "wallet", ar: "محفظة / إنستاباي", en: "Wallet / InstaPay", icon: "📱", color: "#8b5cf6", dotClass: "bg-purple-500", cardCls: "bg-purple-500/5 border-purple-500/30", iconBg: "bg-purple-600 text-white", pillCls: "bg-purple-500/15 text-purple-700 dark:text-purple-300", valCls: "text-purple-700 dark:text-purple-300", barCls: "bg-purple-500/70" },
      { id: "waffarha_voucher", ar: "وفرها (Waffarha)", en: "Waffarha", icon: "🎟️", color: "#ef4444", dotClass: "bg-rose-500", cardCls: "bg-rose-500/5 border-rose-500/30", iconBg: "bg-rose-600 text-white", pillCls: "bg-rose-500/15 text-rose-700 dark:text-rose-300", valCls: "text-rose-700 dark:text-rose-300", barCls: "bg-rose-500/70" },
      { id: "talabat", ar: "طلبات (Talabat)", en: "Talabat", icon: "🛵", color: "#f97316", dotClass: "bg-orange-500", cardCls: "bg-orange-500/5 border-orange-500/30", iconBg: "bg-orange-600 text-white", pillCls: "bg-orange-500/15 text-orange-700 dark:text-orange-300", valCls: "text-orange-700 dark:text-orange-300", barCls: "bg-orange-500/70" },
      { id: "fawry", ar: "فوري / أمان", en: "Fawry / Aman", icon: "⚡", color: "#eab308", dotClass: "bg-yellow-500", cardCls: "bg-yellow-500/5 border-yellow-500/30", iconBg: "bg-yellow-600 text-white", pillCls: "bg-yellow-500/15 text-yellow-700 dark:text-yellow-300", valCls: "text-yellow-700 dark:text-yellow-300", barCls: "bg-yellow-500/70" },
      { id: "valu", ar: "تقسيط (ValU)", en: "ValU BNPL", icon: "🛍️", color: "#6366f1", dotClass: "bg-indigo-500", cardCls: "bg-indigo-500/5 border-indigo-500/30", iconBg: "bg-indigo-600 text-white", pillCls: "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300", valCls: "text-indigo-700 dark:text-indigo-300", barCls: "bg-indigo-500/70" },
      { id: "split", ar: "دفع مجزأ (Split)", en: "Split Pay", icon: "🔄", color: "#14b8a6", dotClass: "bg-teal-500", cardCls: "bg-teal-500/5 border-teal-500/30", iconBg: "bg-teal-600 text-white", pillCls: "bg-teal-500/15 text-teal-700 dark:text-teal-300", valCls: "text-teal-700 dark:text-teal-300", barCls: "bg-teal-500/70" },
      { id: "credit", ar: "آجل / حساب عميل", en: "On Account", icon: "🏢", color: "#f59e0b", dotClass: "bg-amber-500", cardCls: "bg-amber-500/5 border-amber-500/30", iconBg: "bg-amber-600 text-white", pillCls: "bg-amber-500/15 text-amber-700 dark:text-amber-300", valCls: "text-amber-700 dark:text-amber-300", barCls: "bg-amber-500/70" },
    ];

    const methodMap = new Map<string, (typeof BASE_METHODS)[number] & { count: number; total: number; percent: number }>();
    for (const bm of BASE_METHODS) {
      methodMap.set(bm.id, { ...bm, count: 0, total: 0, percent: 0 });
    }

    if (typeof window !== "undefined") {
      try {
        const raw = localStorage.getItem("wazeer_pos_payment_methods");
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            for (const cm of parsed) {
              const cid = String(cm?.id || "").trim().toLowerCase();
              if (cid && !methodMap.has(cid)) {
                methodMap.set(cid, {
                  id: cid,
                  ar: cm?.name?.ar || cm?.nameAr || cid,
                  en: cm?.name?.en || cm?.nameEn || cid,
                  icon: cm?.icon || "💳",
                  color: "#64748b",
                  dotClass: "bg-slate-500",
                  cardCls: "bg-secondary/40 border-border/70",
                  iconBg: "bg-slate-600 text-white",
                  pillCls: "bg-secondary text-muted-foreground",
                  valCls: "text-foreground",
                  barCls: "bg-slate-400/70",
                  count: 0,
                  total: 0,
                  percent: 0,
                });
              }
            }
          }
        }
      } catch {
        // ignore malformed localStorage
      }
    }

    const normalizeMethodId = (rawMethod: string, rawPlat: string): string => {
      const m = (rawMethod || "").trim().toLowerCase();
      const plat = (rawPlat || "").trim().toLowerCase();
      if (!m || m === "cash" || m === "نقداً" || m === "كاش") return "cash";
      if (m === "visa" || m === "card" || m === "فيزا" || m.includes("card")) return "card";
      if (m === "wallet" || m.includes("instapay") || m.includes("vodafone") || m.includes("محفظ")) return "wallet";
      if (m === "waffarha" || m === "waffarha_voucher" || m.includes("وفرها")) return "waffarha_voucher";
      if (m === "talabat" || plat === "talabat" || m.includes("طلبات")) return "talabat";
      if (m === "fawry" || m.includes("فوري") || m.includes("أمان")) return "fawry";
      if (m === "valu" || m.includes("فاليو")) return "valu";
      if (m === "split" || m.includes("مجزأ")) return "split";
      if (m === "credit" || m === "on_account" || m.includes("آجل")) return "credit";
      return m;
    };

    matchingOrders.forEach((ord) => {
      const amt = Number(ord.total) || 0;
      const key = normalizeMethodId(ord.paymentMethod || "", ord.orderPlatform || "");
      let entry = methodMap.get(key);
      if (!entry) {
        entry = {
          id: key,
          ar: ord.paymentMethodLabel || ord.paymentMethod || key,
          en: ord.paymentMethodLabel || ord.paymentMethod || key,
          icon: "💳",
          color: "#64748b",
          dotClass: "bg-slate-500",
          cardCls: "bg-secondary/40 border-border/70",
          iconBg: "bg-slate-600 text-white",
          pillCls: "bg-secondary text-muted-foreground",
          valCls: "text-foreground",
          barCls: "bg-slate-400/70",
          count: 0,
          total: 0,
          percent: 0,
        };
        methodMap.set(key, entry);
      }
      entry.count += 1;
      entry.total += amt;
    });

    const paymentMethodsBreakdown = Array.from(methodMap.values()).map((entry) => ({
      ...entry,
      percent: Number(((entry.total / totalCollected) * 100).toFixed(2)),
    }));

    return {
      grossSales,
      netSales,
      orderCount,
      averageTicket,
      discount,
      service,
      tax,
      rounding,
      tips,
      expenses,
      received,
      advance,
      closedAdvance,
      returnsCount,
      returnsAmount,
      channels,
      payments,
      paymentMethodsBreakdown,
    };
  }, [matchingOrders]);

  // All-Branches Comparative Ranking Matrix derived from actual orders in the selected period
  const branchComparisonRows = useMemo(() => {
    const branchMap: Record<
      string,
      {
        branchId: string;
        branchNameAr: string;
        branchNameEn: string;
        city: string;
        orderCount: number;
        cashSales: number;
        visaSales: number;
        takeawaySales: number;
        deliverySales: number;
        dineInSales: number;
        totalSales: number;
      }
    > = {};

    // Initialize with live network branches
    for (const b of availableBranches) {
      branchMap[b.id] = {
        branchId: b.id,
        branchNameAr: b.name.ar,
        branchNameEn: b.name.en,
        city: b.city,
        orderCount: 0,
        cashSales: 0,
        visaSales: 0,
        takeawaySales: 0,
        deliverySales: 0,
        dineInSales: 0,
        totalSales: 0,
      };
    }

    // Filter all orders in date range across all branches
    const dateFilteredOrders = (livePosOrders || []).filter((ord) => {
      const orderDate = getBusinessDateKey(ord.createdAt || "", ord.branchId);
      if (dateFrom && orderDate < dateFrom) return false;
      if (dateTo && orderDate > dateTo) return false;
      return true;
    });

    dateFilteredOrders.forEach((ord) => {
      const rawBrId = ord.branchId || "other";
      const matchedBr = availableBranches.find(
        (b) => b.id === rawBrId || b.uuid === rawBrId || b.code === rawBrId
      );
      const brId = matchedBr ? matchedBr.id : rawBrId;
      if (!branchMap[brId]) {
        branchMap[brId] = {
          branchId: brId,
          branchNameAr: ord.branchName?.ar || brId,
          branchNameEn: ord.branchName?.en || brId,
          city: "منطقة تشغيل",
          orderCount: 0,
          cashSales: 0,
          visaSales: 0,
          takeawaySales: 0,
          deliverySales: 0,
          dineInSales: 0,
          totalSales: 0,
        };
      }

      const amt = Number(ord.total) || 0;
      const type = (ord.orderType || "").toLowerCase();
      const m = (ord.paymentMethod || "").toLowerCase();

      branchMap[brId].orderCount += 1;
      branchMap[brId].totalSales += amt;

      if (type === "dine_in") branchMap[brId].dineInSales += amt;
      else if (type === "delivery") branchMap[brId].deliverySales += amt;
      else branchMap[brId].takeawaySales += amt;

      if (m.includes("card") || m.includes("visa")) {
        branchMap[brId].visaSales += amt;
      } else {
        branchMap[brId].cashSales += amt;
      }
    });

    const totalNetworkSales = Object.values(branchMap).reduce((s, r) => s + r.totalSales, 0) || 1;

    const rows = Object.values(branchMap).map((r) => ({
      ...r,
      percentShare: Number(((r.totalSales / totalNetworkSales) * 100).toFixed(1)),
      avgTicket: r.orderCount > 0 ? Number((r.totalSales / r.orderCount).toFixed(2)) : 0,
    }));

    // Sort descending by totalSales
    rows.sort((a, b) => b.totalSales - a.totalSales);
    return rows;
  }, [livePosOrders, dateFrom, dateTo, availableBranches]);

  const topBranch = branchComparisonRows[0] || null;

  // Real Daily Ledger aggregated strictly from actual orders grouped by date
  const dailyLedger = useMemo(() => {
    const arabicDays = ["الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
    const groups: Record<
      string,
      {
        date: string;
        dayName: string;
        orderCount: number;
        takeawaySales: number;
        deliverySales: number;
        dineInSales: number;
        cashSales: number;
        visaSales: number;
        totalSales: number;
      }
    > = {};

    matchingOrders.forEach((ord) => {
      const dStr = (ord.createdAt || "").slice(0, 10);
      if (!dStr) return;

      let entry = groups[dStr];
      if (!entry) {
        const dObj = new Date(dStr);
        const dayIdx = isNaN(dObj.getDay()) ? 0 : dObj.getDay();
        entry = {
          date: dStr,
          dayName: arabicDays[dayIdx] || "",
          orderCount: 0,
          takeawaySales: 0,
          deliverySales: 0,
          dineInSales: 0,
          cashSales: 0,
          visaSales: 0,
          totalSales: 0,
        };
        groups[dStr] = entry;
      }

      const amt = Number(ord.total) || 0;
      const type = (ord.orderType || "").toLowerCase();
      const m = (ord.paymentMethod || "").toLowerCase();

      entry.orderCount += 1;
      entry.totalSales += amt;

      if (type === "dine_in") {
        entry.dineInSales += amt;
      } else if (type === "delivery") {
        entry.deliverySales += amt;
      } else {
        entry.takeawaySales += amt;
      }

      if (m.includes("card") || m.includes("visa")) {
        entry.visaSales += amt;
      } else {
        entry.cashSales += amt;
      }
    });

    const list = Object.values(groups).map((row) => ({
      ...row,
      avgTicket: row.orderCount > 0 ? Number((row.totalSales / row.orderCount).toFixed(2)) : 0,
    }));

    // Sort ascending by date
    list.sort((a, b) => a.date.localeCompare(b.date));
    return list;
  }, [matchingOrders]);

  // Filtered orders for the "Individual Orders" view tab
  const filteredOrdersList = useMemo(() => {
    if (!orderSearchQuery.trim()) return matchingOrders;
    const q = orderSearchQuery.toLowerCase().trim();
    return matchingOrders.filter((o) => {
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        o.cashierName.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        (o.branchName?.ar || o.branchId).toLowerCase().includes(q) ||
        (o.paymentMethodLabel || o.paymentMethod || "").toLowerCase().includes(q)
      );
    });
  }, [matchingOrders, orderSearchQuery]);

  const {
    currentPage: ordersPage,
    setCurrentPage: setOrdersPage,
    paginatedItems: paginatedOrders,
    totalPages: totalOrdersPages,
  } = usePagination(filteredOrdersList, 25);

  // Excel Export Handler using real aggregated data
  const handleExportExcel = () => {
    try {
      const wb = XLSX.utils.book_new();

      // Sheet 1: الملخص المالي التنفيذي
      const summaryRows = [
        ["تقرير تحليل المبيعات — سلسلة حلويات وزير الحلو", ""],
        ["النطاق الجغرافي:", selectedBranch === "all" ? `كافة الفروع المجمعة (${availableBranches.length} فرع)` : getBranchDisplayName(selectedBranch, "ar")],
        ["الفترة الزمنية:", dateFrom && dateTo ? `من ${dateFrom} إلى ${dateTo}` : "كافة الفترات (سجل المبيعات التراكمي الكامل)"],
        ["إجمالي عدد الفواتير الفعلية:", reportData.orderCount],
        ["تاريخ استخراج التقرير:", new Date().toLocaleString("ar-EG")],
        [],
        ["المؤشر التحليلي", "القيمة (ج.م)"],
        ["إجمالي مبيعات الأصناف (Gross)", reportData.grossSales],
        ["صافي المبيعات الفعلي (Net)", reportData.netSales],
        ["عدد الفواتير المنفذة", reportData.orderCount],
        ["متوسط قيمة الفاتورة (Average Ticket)", reportData.averageTicket],
        ["الخصم الممنوح", reportData.discount],
        ["الخدمة", reportData.service],
        ["ضريبة القيمة المضافة", reportData.tax],
        ["التقريب", reportData.rounding],
        ["الإكرامية", reportData.tips],
        ["المصروفات من الدرج", reportData.expenses],
        ["المرتجع (عدد)", reportData.returnsCount],
        ["المرتجع (إجمالي)", reportData.returnsAmount],
      ];
      const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
      XLSX.utils.book_append_sheet(wb, wsSummary, "الملخص المالي");

      // Sheet 2: مقارنة كافة الفروع (Branch Matrix)
      const branchRows = [
        ["الترتيب", "كود الفرع", "اسم الفرع", "المدينة / المنطقة", "عدد الفواتير", "مبيعات الكاش (ج.م)", "مبيعات الفيزا (ج.م)", "إجمالي المبيعات (ج.م)", "المساهمة من السلسلة %", "متوسط الفاتورة (ج.م)"],
        ...branchComparisonRows.map((b, idx) => [
          idx + 1,
          b.branchId,
          b.branchNameAr,
          b.city,
          b.orderCount,
          b.cashSales,
          b.visaSales,
          b.totalSales,
          `${b.percentShare}%`,
          b.avgTicket,
        ]),
      ];
      const wsBranches = XLSX.utils.aoa_to_sheet(branchRows);
      XLSX.utils.book_append_sheet(wb, wsBranches, "مقارنة أداء الفروع");

      // Sheet 3: قنوات الطلب
      const channelRows = [
        ["نوع الطلب / القناة", "إجمالي المبيعات (ج.م)", "عدد الطلبات", "متوسط الفاتورة (ج.م)", "النسبة %"],
        ["تيك أواي (Takeaway)", reportData.channels.takeaway.sales, reportData.channels.takeaway.count, reportData.channels.takeaway.avg, `${reportData.channels.takeaway.percent}%`],
        ["التوصيل (Delivery)", reportData.channels.delivery.sales, reportData.channels.delivery.count, reportData.channels.delivery.avg, `${reportData.channels.delivery.percent}%`],
        ["الصالة (Dine-in)", reportData.channels.dineIn.sales, reportData.channels.dineIn.count, reportData.channels.dineIn.avg, `${reportData.channels.dineIn.percent}%`],
        ["المصادر والتطبيقات (Aggregators)", reportData.channels.aggregators.sales, reportData.channels.aggregators.count, reportData.channels.aggregators.avg, `${reportData.channels.aggregators.percent}%`],
      ];
      const wsChannels = XLSX.utils.aoa_to_sheet(channelRows);
      XLSX.utils.book_append_sheet(wb, wsChannels, "أنواع الطلب");

      // Sheet 4: طرق الدفع
      const paymentRows = [
        ["طريقة التحصيل والدفع", "عدد الحركات", "إجمالي المحصل (ج.م)", "النسبة %"],
        ...reportData.paymentMethodsBreakdown.map((pm) => [
          pm.ar,
          pm.count,
          pm.total,
          `${pm.percent}%`,
        ]),
      ];
      const wsPayments = XLSX.utils.aoa_to_sheet(paymentRows);
      XLSX.utils.book_append_sheet(wb, wsPayments, "طرق التحصيل");

      // Sheet 5: اليومية الفعلية
      const dailyRows = [
        ["التاريخ", "اليوم", "عدد الطلبات", "تيك أواي (ج.م)", "توصيل (ج.م)", "صالة (ج.م)", "كاش (ج.م)", "فيزا (ج.م)", "الإجمالي (ج.م)", "متوسط الطلب"],
        ...dailyLedger.map((d) => [
          d.date,
          d.dayName,
          d.orderCount,
          d.takeawaySales,
          d.deliverySales,
          d.dineInSales,
          d.cashSales,
          d.visaSales,
          d.totalSales,
          d.avgTicket,
        ]),
      ];
      const wsDaily = XLSX.utils.aoa_to_sheet(dailyRows);
      XLSX.utils.book_append_sheet(wb, wsDaily, "سجل اليوميات");

      const dateRangeSlug = dateFrom && dateTo ? `${dateFrom}_إلى_${dateTo}` : "كافة_الفترات";
      const fileName = `تقرير_تحليل_مبيعات_${selectedBranch === "all" ? "كافة_الفروع" : selectedBranch}_${dateRangeSlug}.xlsx`;
      safeDownloadWorkbook(wb, fileName);
      toast.success(lang === "ar" ? "تم تصدير ملف Excel الشامل بنجاح!" : "Real sales data exported to Excel successfully!");
    } catch (err) {
      console.error(err);
      toast.error(lang === "ar" ? "تعذر تصدير الملف" : "Failed to export Excel file");
    }
  };

  return (
    <div className="space-y-6" ref={reportPrintRef}>
      {/* Print-Only Header */}
      <div className="hidden print:block border-b-2 border-slate-900 pb-4 mb-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-black text-slate-950">سلسلة وزير الحلو للحلويات الشرقية والغربية</h1>
            <h2 className="text-xl font-bold text-slate-800 mt-1">
              {selectedBranch === "all" ? "تقرير تحليل مبيعات كافة الفروع المجمعة" : `تقرير تحليل مبيعات فرع ${selectedBranch}`}
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">
              النطاق: {selectedBranch === "all" ? `كافة الفروع المعتمدة (${availableBranches.length} فرع)` : getBranchDisplayName(selectedBranch, "ar")} | الفترة: {dateFrom && dateTo ? `من ${dateFrom} إلى ${dateTo}` : "كافة الفترات المسجلة (مطابق لسجل نقاط البيع POS)"} | عدد الفواتير: {reportData.orderCount.toLocaleString("en-US")}
            </p>
          </div>
          <div className="text-left text-xs font-mono text-slate-500">
            <div>تاريخ الاستخراج: {new Date().toLocaleDateString("ar-EG")}</div>
            <div>نظام AI-First ERP المعتمد</div>
          </div>
        </div>
      </div>

      {/* Single Branch Back Banner (When a specific branch is selected) */}
      {selectedBranch !== "all" && (
        <div className="print:hidden bg-gradient-to-r from-amber-500/10 via-amber-500/5 to-transparent border border-amber-500/30 rounded-2xl p-3 sm:p-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSelectedBranch("all")}
              className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs flex items-center gap-1.5 shadow-sm transition"
            >
              <ArrowRight className="size-4 rtl:rotate-0 ltr:rotate-180" />
              <span>{lang === "ar" ? "العودة لتقرير كافة الفروع المجمعة" : "Back to All Branches"}</span>
            </button>
            <div className="text-xs text-muted-foreground">
              {lang === "ar" ? "أنت تتصفح حالياً تقرير:" : "Currently viewing:"}{" "}
              <strong className="text-foreground text-sm font-black">
                {getBranchDisplayName(selectedBranch, lang === "ar" ? "ar" : "en")}
              </strong>
            </div>
          </div>

          <span className="text-xs font-bold text-amber-700 dark:text-amber-300 bg-amber-500/15 px-2.5 py-1 rounded-full border border-amber-500/20">
            {reportData.orderCount.toLocaleString("en-US")} {lang === "ar" ? "فاتورة للفرع" : "branch orders"}
          </span>
        </div>
      )}

      {/* Top Interactive Header & Filter Bar (Screen Only) */}
      <div className="print:hidden bg-card rounded-2xl p-4 sm:p-5 shadow-xs border border-border/80 flex flex-col gap-4">
        {/* Title and Badges */}
        <div className="flex items-start sm:items-center gap-3.5 min-w-0">
          <div className="w-11 h-11 shrink-0 rounded-xl bg-gradient-to-tr from-amber-500 to-rose-500 flex items-center justify-center text-white font-black text-lg shadow-md shadow-amber-500/20">
            وح
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-lg sm:text-2xl font-black text-foreground tracking-tight">
                {selectedBranch === "all"
                  ? lang === "ar"
                    ? "تقرير تحليل مبيعات كافة الفروع"
                    : "All Branches Sales Analysis Report"
                  : lang === "ar"
                    ? (() => {
                        const bName = getBranchDisplayName(selectedBranch, "ar");
                        return bName.startsWith("فرع ")
                          ? `تقرير تحليل مبيعات ${bName}`
                          : `تقرير تحليل مبيعات فرع ${bName}`;
                      })()
                    : `Branch Sales Report: ${getBranchDisplayName(selectedBranch, "en")}`}
              </h1>
              <span className="px-2.5 py-0.5 text-xs font-bold rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 whitespace-nowrap">
                {selectedBranch === "all"
                  ? lang === "ar"
                    ? `مجمع مركزي — ${availableBranches.length} فرع`
                    : `Consolidated — ${availableBranches.length} Branches`
                  : lang === "ar"
                    ? "فرع منفرد"
                    : "Single Branch"}
              </span>
              <span className="px-2 py-0.5 text-[11px] font-bold rounded-md bg-secondary text-muted-foreground font-mono whitespace-nowrap">
                {reportData.orderCount.toLocaleString("en-US")} {lang === "ar" ? "فاتورة" : "orders"}
              </span>
            </div>
            <p className="text-xs text-muted-foreground font-medium mt-1">
              {lang === "ar" ? "السلسلة: " : "Chain: "}
              <strong className="text-foreground">سلسلة وزير الحلو</strong> • {lang === "ar" ? "النطاق: " : "Scope: "}
              <strong className="text-foreground">
                {selectedBranch === "all"
                  ? lang === "ar"
                    ? "كافة الفروع المعتمدة"
                    : "All Network Branches"
                  : getBranchDisplayName(selectedBranch, lang === "ar" ? "ar" : "en")}
              </strong>
            </p>
          </div>
        </div>

        {/* Filter Controls Row */}
        <div className="flex items-center gap-2 flex-wrap pt-2 border-t border-border/50">
          {/* Branch Selector */}
          <div className="flex items-center gap-1.5 bg-secondary/80 px-2.5 py-1.5 rounded-xl border border-border/80 text-xs shrink-0 whitespace-nowrap">
            <Store className="size-3.5 text-muted-foreground shrink-0" />
            <select
              value={selectedBranch}
              onChange={(e) => setSelectedBranch(e.target.value)}
              className="bg-transparent text-foreground font-bold text-xs outline-none cursor-pointer"
            >
              <option value="all">
                {lang === "ar"
                  ? `كافة الفروع (${availableBranches.length} فرع)`
                  : `All Branches (${availableBranches.length})`}
              </option>
              {availableBranches.map((b) => (
                <option key={b.id} value={b.id}>
                  {lang === "ar" ? b.name.ar : b.name.en}
                </option>
              ))}
            </select>
          </div>

          {/* Date Presets Dropdown */}
          <div className="flex items-center gap-1.5 bg-secondary/80 px-2.5 py-1.5 rounded-xl border border-border/80 text-xs shrink-0 whitespace-nowrap">
            <Calendar className="size-3.5 text-muted-foreground shrink-0" />
            <select
              value={dateRangePreset}
              onChange={(e) => handlePresetChange(e.target.value as any)}
              className="bg-transparent text-foreground font-bold text-xs outline-none cursor-pointer"
            >
              <option value="all">{lang === "ar" ? "كافة الفترات (سجل POS الكامل)" : "All Periods (Full POS History)"}</option>
              <option value="today">{lang === "ar" ? "اليوم (Today)" : "Today"}</option>
              <option value="yesterday">{lang === "ar" ? "أمس (Yesterday)" : "Yesterday"}</option>
              <option value="last_7_days">{lang === "ar" ? "آخر 7 أيام (Last 7 Days)" : "Last 7 Days"}</option>
              <option value="this_month">{lang === "ar" ? "الشهر الحالي (This Month)" : "This Month"}</option>
              <option value="last_month">{lang === "ar" ? "الشهر السابق (Last Month)" : "Last Month"}</option>
              <option value="all_time">{lang === "ar" ? "كامل السنة (Full Year)" : "Full Year"}</option>
              <option value="custom">{lang === "ar" ? "تاريخ مخصص (Custom)" : "Custom Range"}</option>
            </select>
          </div>

          {/* Quick Date Filter Pills */}
          <div className="flex items-center gap-1 flex-wrap shrink-0">
            {(
              [
                { id: "today", ar: "اليوم", en: "Today" },
                { id: "yesterday", ar: "أمس", en: "Yesterday" },
                { id: "last_7_days", ar: "آخر 7 أيام", en: "7 Days" },
                { id: "this_month", ar: "هذا الشهر", en: "This Month" },
                { id: "all", ar: "الكل", en: "All" },
              ] as const
            ).map((pill) => {
              const active = dateRangePreset === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => handlePresetChange(pill.id)}
                  className={cn(
                    "px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition cursor-pointer whitespace-nowrap",
                    active
                      ? "bg-primary text-primary-foreground border-primary shadow-2xs"
                      : "bg-secondary/60 text-muted-foreground border-border/70 hover:text-foreground hover:bg-secondary"
                  )}
                >
                  {lang === "ar" ? pill.ar : pill.en}
                </button>
              );
            })}
          </div>

          {/* Custom Date Range Inputs */}
          {dateRangePreset === "custom" && (
            <div className="flex items-center gap-1.5 text-xs shrink-0 whitespace-nowrap">
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="bg-card border border-border rounded-lg px-2 py-1 text-xs text-foreground font-bold"
              />
              <span className="text-muted-foreground">إلى</span>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="bg-card border border-border rounded-lg px-2 py-1 text-xs text-foreground font-bold"
              />
            </div>
          )}

          {/* Refresh Real Data */}
          <button
            type="button"
            onClick={() => {
              refreshOrders();
              toast.success(lang === "ar" ? "تم تحديث البيانات المباشرة!" : "Live data refreshed!");
            }}
            className="p-2 rounded-xl bg-secondary/80 border border-border/80 text-muted-foreground hover:text-foreground transition shrink-0"
            title={lang === "ar" ? "تحديث البيانات الحية" : "Refresh live data"}
          >
            <RotateCcw className={`size-3.5 ${posLoading ? "animate-spin text-primary" : ""}`} />
          </button>

          {/* Action Buttons */}
          <Btn
            variant="solid"
            onClick={handleExportExcel}
            className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs gap-1.5 shadow-xs shrink-0 whitespace-nowrap"
          >
            <FileSpreadsheet className="size-3.5" />
            <span>{selectedBranch === "all" ? (lang === "ar" ? "تصدير مجمع EXCEL" : "Export Network EXCEL") : (lang === "ar" ? "تصدير الفرع EXCEL" : "Export Branch EXCEL")}</span>
          </Btn>

          <Btn
            variant="outline"
            onClick={() => window.print()}
            className="font-bold text-xs gap-1.5 border-border/80 hover:bg-secondary shrink-0 whitespace-nowrap"
          >
            <Printer className="size-3.5" />
            <span>{lang === "ar" ? "طباعة" : "Print"}</span>
          </Btn>

          {onNavigateBack && (
            <Btn variant="ghost" onClick={onNavigateBack} className="text-xs font-bold shrink-0 whitespace-nowrap">
              {lang === "ar" ? "رجوع" : "Back"}
            </Btn>
          )}
        </div>
      </div>

      {/* Internal Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-border/80 pb-3 overflow-x-auto">
        <button
          type="button"
          onClick={() => setViewTab("summary")}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black transition cursor-pointer whitespace-nowrap ${
            viewTab === "summary"
              ? "bg-primary text-primary-foreground shadow-sm"
              : "bg-card border border-border/70 text-muted-foreground hover:text-foreground"
          }`}
        >
          <Layers className="size-3.5" />
          <span>{lang === "ar" ? "ملخص التحليل المالي والأنواع" : "Executive Analysis & Breakdown"}</span>
        </button>

        {selectedBranch === "all" && (
          <button
            type="button"
            onClick={() => setViewTab("branches_matrix")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black transition cursor-pointer whitespace-nowrap ${
              viewTab === "branches_matrix"
                ? "bg-primary text-primary-foreground shadow-sm"
                : "bg-card border border-border/70 text-muted-foreground hover:text-foreground"
            }`}
          >
            <BarChart3 className="size-3.5 text-amber-500" />
            <span>{lang === "ar" ? "جدول مقارنة وترتيب الفروع" : "Branch Comparative Matrix"}</span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-700 dark:text-amber-300">
              10 {lang === "ar" ? "فروع" : "branches"}
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setViewTab("daily_ledger")}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black transition cursor-pointer whitespace-nowrap ${
            viewTab === "daily_ledger"
              ? "bg-primary text-primary-foreground shadow-sm"
              : "bg-card border border-border/70 text-muted-foreground hover:text-foreground"
          }`}
        >
          <Calendar className="size-3.5" />
          <span>{selectedBranch === "all" ? (lang === "ar" ? "اليومية المجمعة للسلسلة" : "Consolidated Daily Sales") : (lang === "ar" ? "سجل اليوميات الفعلية للفرع" : "Branch Daily Sales")}</span>
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-secondary text-foreground">
            {dailyLedger.length} {lang === "ar" ? "يوماً" : "days"}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setViewTab("orders_list")}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black transition cursor-pointer whitespace-nowrap ${
            viewTab === "orders_list"
              ? "bg-primary text-primary-foreground shadow-sm"
              : "bg-card border border-border/70 text-muted-foreground hover:text-foreground"
          }`}
        >
          <Receipt className="size-3.5" />
          <span>{lang === "ar" ? "سجل الفواتير الفردية (فحص الطلبات)" : "Individual Orders Audit"}</span>
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30">
            {matchingOrders.length.toLocaleString("en-US")} {lang === "ar" ? "فاتورة" : "bills"}
          </span>
        </button>
      </div>

      {/* TAB 1: EXECUTIVE SUMMARY */}
      {viewTab === "summary" && (
        <div className="space-y-6">
          {/* SECTION 1: إجمالي المبيعات (EXECUTIVE KPI GRID) */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-black text-foreground">
                  {selectedBranch === "all"
                    ? lang === "ar"
                      ? "إجمالي مبيعات السلسلة المجمعة ومؤشرات الأداء"
                      : "Consolidated Network Sales & KPIs"
                    : lang === "ar"
                      ? "إجمالي مبيعات الفرع ومؤشرات الأداء"
                      : "Branch Gross & Net Sales Overview"}
                </h2>
                <span className="text-[11px] font-bold text-muted-foreground bg-secondary px-2 py-0.5 rounded-md">
                  {selectedBranch === "all" ? `${availableBranches.length} فرع` : "القسم الأول"}
                </span>
              </div>
              <div className="text-xs font-mono text-muted-foreground">
                {dateFrom && dateTo ? `الفترة: ${dateFrom} — ${dateTo}` : "الفترة: كافة الفترات المسجلة (سجل POS التراكمي)"}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
              {/* Card 1: Gross Sales */}
              <div className="bg-card p-5 rounded-2xl border border-border/80 shadow-xs relative overflow-hidden group hover:border-amber-500/40 transition flex flex-col justify-between">
                <div className="flex items-center justify-between text-muted-foreground mb-2">
                  <span className="text-xs font-bold text-muted-foreground uppercase tracking-wide">
                    {selectedBranch === "all"
                      ? lang === "ar"
                        ? "إجمالي مبيعات السلسلة (Gross)"
                        : "Chain Gross Sales"
                      : lang === "ar"
                        ? "مبيعات الأصناف (Gross)"
                        : "Gross Item Sales"}
                  </span>
                  <div className="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                    <ShoppingBag className="size-4" />
                  </div>
                </div>
                <div className="flex items-end justify-between gap-2 my-1">
                  <div className="text-2xl sm:text-3xl font-black text-foreground tracking-tight">
                    {reportData.grossSales.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}{" "}
                    <span className="text-xs font-bold text-muted-foreground">ج.م</span>
                  </div>
                  <svg viewBox="0 0 80 28" className="w-20 h-7 shrink-0 text-amber-500/80">
                    <path d="M2 24 C14 20, 22 10, 34 15 C46 20, 56 6, 78 4" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
                  </svg>
                </div>
                <div className="mt-2 pt-2 border-t border-border/50 text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
                  <span className="px-1.5 py-0.5 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold text-[10px]">100%</span>
                  <span>{selectedBranch === "all" ? (lang === "ar" ? `مبيعات الـ ${availableBranches.length} فرع مجمعة` : `${availableBranches.length} branches total`) : (lang === "ar" ? "إجمالي حجم المبيعات المسجلة" : "Total gross volume")}</span>
                </div>
              </div>

              {/* Card 2: Net Sales */}
              <div className="bg-card p-5 rounded-2xl border-2 border-emerald-500/40 shadow-xs bg-gradient-to-br from-emerald-500/5 via-transparent to-transparent relative overflow-hidden group flex flex-col justify-between">
                <div className="flex items-center justify-between text-muted-foreground mb-2">
                  <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400 uppercase tracking-wide">
                    {selectedBranch === "all"
                      ? lang === "ar"
                        ? "صافي التحصيلات المجمعة"
                        : "Consolidated Net Sales"
                      : lang === "ar"
                        ? "صافي المبيعات (Net Sales)"
                        : "Net Sales"}
                  </span>
                  <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <DollarSign className="size-4" />
                  </div>
                </div>
                <div className="flex items-end justify-between gap-2 my-1">
                  <div className="text-2xl sm:text-3xl font-black text-emerald-600 dark:text-emerald-400 tracking-tight">
                    {reportData.netSales.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}{" "}
                    <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400">ج.م</span>
                  </div>
                  <svg viewBox="0 0 80 28" className="w-20 h-7 shrink-0 text-emerald-500">
                    <path d="M2 23 C16 18, 24 22, 38 12 C52 4, 64 9, 78 3" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
                  </svg>
                </div>
                <div className="mt-2 pt-2 border-t border-emerald-500/20 text-xs font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                  <CheckCircle2 className="size-3.5" />
                  <span>{lang === "ar" ? "صافي مستحق بعد التسويات" : "Audited net total"}</span>
                </div>
              </div>

              {/* Card 3: Orders Count */}
              <div className="bg-card p-5 rounded-2xl border border-border/80 shadow-xs relative overflow-hidden hover:border-blue-500/40 transition flex flex-col justify-between">
                <div className="flex items-center justify-between text-muted-foreground mb-2">
                  <span className="text-xs font-bold text-muted-foreground uppercase tracking-wide">
                    {selectedBranch === "all"
                      ? lang === "ar"
                        ? "إجمالي الطلبات / الفواتير"
                        : "Network Invoices Count"
                      : lang === "ar"
                        ? "عدد الفواتير (Orders)"
                        : "Invoices Count"}
                  </span>
                  <div className="w-9 h-9 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                    <Receipt className="size-4" />
                  </div>
                </div>
                <div className="flex items-end justify-between gap-2 my-1">
                  <div className="text-2xl sm:text-3xl font-black text-foreground tracking-tight">
                    {reportData.orderCount.toLocaleString("en-US")}{" "}
                    <span className="text-xs font-bold text-muted-foreground">{lang === "ar" ? "طلب" : "orders"}</span>
                  </div>
                  <div className="flex items-end gap-1 h-7 shrink-0">
                    {[35, 55, 45, 70, 60, 85, 100].map((h, i) => (
                      <span key={i} className="w-1.5 rounded-t bg-blue-500/70" style={{ height: `${h}%` }} />
                    ))}
                  </div>
                </div>
                <div className="mt-2 pt-2 border-t border-border/50 text-xs font-semibold text-muted-foreground">
                  {lang === "ar" ? "المعدل: " : "Pace: "}
                  <strong className="text-foreground">
                    ~{dailyLedger.length > 0 ? Math.round(reportData.orderCount / dailyLedger.length) : 0}{" "}
                    {lang === "ar" ? "طلب يومياً" : "orders/day"}
                  </strong>
                </div>
              </div>

              {/* Card 4: Average Ticket & Top Branch */}
              <div className="bg-card p-5 rounded-2xl border border-purple-500/30 shadow-xs bg-gradient-to-br from-purple-500/5 via-transparent to-transparent relative overflow-hidden flex flex-col justify-between">
                <div className="flex items-center justify-between text-muted-foreground mb-2">
                  <span className="text-xs font-bold text-purple-700 dark:text-purple-400 uppercase tracking-wide">
                    {selectedBranch === "all"
                      ? lang === "ar"
                        ? "متوسط الفاتورة والفرع الأول"
                        : "Avg Ticket & Top Branch"
                      : lang === "ar"
                        ? "متوسط الفاتورة (Ticket)"
                        : "Average Ticket"}
                  </span>
                  <div className="w-9 h-9 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
                    {selectedBranch === "all" ? <Award className="size-4" /> : <TrendingUp className="size-4" />}
                  </div>
                </div>
                <div className="flex items-end justify-between gap-2 my-1">
                  <div className="text-2xl sm:text-3xl font-black text-purple-600 dark:text-purple-400 tracking-tight">
                    {reportData.averageTicket.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}{" "}
                    <span className="text-xs font-bold text-muted-foreground">ج.م</span>
                  </div>
                  <svg viewBox="0 0 80 28" className="w-20 h-7 shrink-0 text-purple-500/80">
                    <path d="M2 22 C18 24, 28 14, 42 16 C56 18, 66 7, 78 5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
                  </svg>
                </div>
                <div className="mt-2 pt-2 border-t border-purple-500/20 text-xs font-semibold text-purple-700 dark:text-purple-300">
                  {selectedBranch === "all" && topBranch ? (
                    <span className="flex items-center gap-1 font-bold truncate">
                      👑 {lang === "ar" ? "الأول:" : "Top:"} {topBranch.branchNameAr} ({Math.round(topBranch.totalSales / 1000)}K ج.م)
                    </span>
                  ) : (
                    <span>{lang === "ar" ? "معدل قيمة السلة للعملية الواحدة" : "Average customer spending per order"}</span>
                  )}
                </div>
              </div>
            </div>

            {/* Deductions, Tips & Operational Strip */}
            <div className="bg-card rounded-2xl p-4 border border-border/80 shadow-xs">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <Layers className="size-4 text-primary" />
                  <span className="text-xs font-black text-foreground">
                    {lang === "ar" ? "التسويات والخصومات والمرتجعات التشغيلية" : "Operational Deductions & Adjustments"}
                  </span>
                </div>
                <span className="text-[11px] text-muted-foreground font-mono bg-secondary px-2 py-0.5 rounded-md">
                  {lang === "ar" ? `المرتجع: ${reportData.returnsCount} عمليات` : `Returns: ${reportData.returnsCount}`}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 text-center">
                {[
                  { label: lang === "ar" ? "الخصم" : "Discount", val: reportData.discount, icon: Tag },
                  { label: lang === "ar" ? "الخدمة" : "Service", val: reportData.service, icon: Bell },
                  { label: lang === "ar" ? "الضريبة" : "VAT / Tax", val: reportData.tax, icon: Percent },
                  { label: lang === "ar" ? "التقريب" : "Rounding", val: reportData.rounding, icon: Scale },
                  { label: lang === "ar" ? "الإكرامية" : "Tips", val: reportData.tips, icon: Coins },
                  { label: lang === "ar" ? "المصروفات" : "Expenses", val: reportData.expenses, icon: Wallet },
                ].map((item) => (
                  <div key={item.label} className="bg-secondary/50 p-2.5 rounded-xl border border-border/60 flex flex-col items-center justify-center">
                    <div className="flex items-center gap-1 text-[11px] text-muted-foreground font-bold">
                      <item.icon className="size-3 text-muted-foreground/80" />
                      <span>{item.label}</span>
                    </div>
                    <div className="text-sm font-black text-foreground mt-1 font-mono">
                      {item.val.toFixed(2)} <span className="text-[10px] font-bold text-muted-foreground">ج.م</span>
                    </div>
                  </div>
                ))}
                <div className="bg-rose-500/10 p-2.5 rounded-xl border border-rose-500/25 flex flex-col items-center justify-center">
                  <div className="flex items-center gap-1 text-[11px] text-rose-600 dark:text-rose-400 font-bold">
                    <RotateCcw className="size-3" />
                    <span>{lang === "ar" ? `المرتجع (${reportData.returnsCount})` : `Returns (${reportData.returnsCount})`}</span>
                  </div>
                  <div className="text-sm font-black text-rose-700 dark:text-rose-400 mt-1 font-mono">
                    {reportData.returnsAmount.toFixed(2)} <span className="text-[10px] font-bold">ج.م</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* SECTION 2: أنواع الطلب (ORDER CHANNELS + DONUT CHART) */}
          <div className="bg-card rounded-2xl p-5 sm:p-6 border border-border/80 shadow-xs space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                  <Store className="size-4" />
                </div>
                <div>
                  <h2 className="text-base sm:text-lg font-black text-foreground">
                    {lang === "ar" ? "أنواع الطلب وقنوات البيع" : "Order Types & Sales Channels"}
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    {lang === "ar"
                      ? "توزيع مبيعات التيك أواي والصالة والتوصيل والتطبيقات الخارجية"
                      : "Distribution of Takeaway, Dine-in, Delivery and Aggregator platforms"}
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/25 px-3 py-1 rounded-full">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                {lang === "ar" ? "4 قنوات بيع نشطة" : "4 active channels"}
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
              <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
                {[
                  {
                    key: "takeaway",
                    title: lang === "ar" ? "تيك أواي (Takeaway)" : "Takeaway",
                    data: reportData.channels.takeaway,
                    border: "border-amber-500/45 bg-gradient-to-br from-amber-500/10 via-amber-500/5 to-transparent",
                    pill: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
                    bar: "bg-amber-500",
                  },
                  {
                    key: "delivery",
                    title: lang === "ar" ? "التوصيل (Delivery)" : "Delivery",
                    data: reportData.channels.delivery,
                    border: "border-blue-500/30 bg-blue-500/5",
                    pill: "bg-blue-500/15 text-blue-700 dark:text-blue-300",
                    bar: "bg-blue-500",
                  },
                  {
                    key: "dineIn",
                    title: lang === "ar" ? "الصالة (Dine-in)" : "Dine-in",
                    data: reportData.channels.dineIn,
                    border: "border-emerald-500/30 bg-emerald-500/5",
                    pill: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
                    bar: "bg-emerald-500",
                  },
                  {
                    key: "aggregators",
                    title: lang === "ar" ? "المصادر (Aggregators)" : "Aggregators",
                    data: reportData.channels.aggregators,
                    border: "border-border/70 bg-secondary/40",
                    pill: "bg-secondary text-muted-foreground",
                    bar: "bg-purple-500",
                  },
                ].map((ch) => (
                  <div key={ch.key} className={`rounded-2xl p-4 border shadow-xs flex flex-col justify-between ${ch.border}`}>
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <span className="text-xs font-black text-foreground truncate">{ch.title}</span>
                      <span className={`text-[11px] font-black px-2 py-0.5 rounded-full shrink-0 ${ch.pill}`}>
                        {ch.data.percent}%
                      </span>
                    </div>
                    <div className="space-y-2">
                      <div className="text-[11px] text-muted-foreground">{lang === "ar" ? "المبيعات" : "Total Sales"}</div>
                      <div className="text-lg sm:text-xl font-black text-foreground font-mono">
                        {ch.data.sales.toLocaleString("en-US", { minimumFractionDigits: 2 })}{" "}
                        <span className="text-[10px] font-bold text-muted-foreground">ج.م</span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-border/60 overflow-hidden">
                        <div className={`h-full rounded-full ${ch.bar}`} style={{ width: `${Math.min(100, ch.data.percent)}%` }} />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2 mt-3 pt-2.5 border-t border-border/50 text-xs">
                      <div>
                        <span className="text-muted-foreground block text-[10px]">{lang === "ar" ? "العدد" : "Count"}</span>
                        <span className="font-bold text-foreground">
                          {ch.data.count.toLocaleString("en-US")} {lang === "ar" ? "طلب" : "orders"}
                        </span>
                      </div>
                      <div>
                        <span className="text-muted-foreground block text-[10px]">{lang === "ar" ? "المتوسط" : "Average"}</span>
                        <span className="font-bold text-foreground font-mono">
                          {ch.data.avg.toFixed(2)} ج.م
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="lg:col-span-4">
                <AnalyticsDonutCard
                  title={lang === "ar" ? "توزيع المبيعات حسب القنوات" : "Sales by Channel"}
                  centerLabel={lang === "ar" ? "إجمالي المبيعات" : "Total Sales"}
                  centerValue={reportData.netSales.toLocaleString("en-US", { minimumFractionDigits: 2 })}
                  segments={[
                    { label: lang === "ar" ? "تيك أواي" : "Takeaway", percent: reportData.channels.takeaway.percent, color: "#f59e0b", dotClass: "bg-amber-500" },
                    { label: lang === "ar" ? "التوصيل" : "Delivery", percent: reportData.channels.delivery.percent, color: "#3b82f6", dotClass: "bg-blue-500" },
                    { label: lang === "ar" ? "الصالة" : "Dine-in", percent: reportData.channels.dineIn.percent, color: "#10b981", dotClass: "bg-emerald-500" },
                    { label: lang === "ar" ? "المصادر" : "Aggregators", percent: reportData.channels.aggregators.percent, color: "#8b5cf6", dotClass: "bg-purple-500" },
                  ]}
                />
              </div>
            </div>
          </div>

          {/* SECTION 3: طرق الدفع والتحصيل (PAYMENT METHODS + DONUT CHART) */}
          <div className="bg-card rounded-2xl p-5 sm:p-6 border border-border/80 shadow-xs space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                  <CreditCard className="size-4" />
                </div>
                <div>
                  <h2 className="text-base sm:text-lg font-black text-foreground">
                    {lang === "ar" ? "أنواع الدفع والتحصيل المالي" : "Payment Methods & Tender Breakdown"}
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    {lang === "ar"
                      ? "تفصيل النقدية والبطاقات ومتحصلات التطبيقات الإلكترونية"
                      : "Cash, Card POS, and platform collections audit"}
                  </p>
                </div>
              </div>
              <div className="text-xs font-black text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-3 py-1 rounded-full border border-emerald-500/20">
                {lang === "ar" ? "إجمالي المحصل: " : "Collected: "}
                {reportData.netSales.toLocaleString("en-US", { minimumFractionDigits: 2 })} ج.م
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              <div className="lg:col-span-8 space-y-3">
                {(() => {
                  const sorted = [...reportData.paymentMethodsBreakdown].sort(
                    (a, b) => b.total - a.total || b.count - a.count
                  );
                  const activeMethods = sorted.filter((pm) => pm.total > 0 || pm.count > 0);
                  const inactiveMethods = sorted.filter((pm) => pm.total <= 0 && pm.count <= 0);
                  const featured = activeMethods.length > 0 ? activeMethods : sorted;
                  const secondary = activeMethods.length > 0 ? inactiveMethods : [];

                  return (
                    <>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {featured.map((pm) => (
                          <div
                            key={pm.id}
                            className={`rounded-2xl p-4 border transition-all hover:shadow-xs flex flex-col justify-between gap-2.5 ${pm.cardCls}`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div className={`w-8 h-8 rounded-xl flex items-center justify-center text-sm shrink-0 shadow-2xs ${pm.iconBg}`}>
                                  <span>{pm.icon}</span>
                                </div>
                                <div className="min-w-0">
                                  <div className="text-xs font-black text-foreground truncate">
                                    {lang === "ar" ? pm.ar : pm.en}
                                  </div>
                                  <div className="text-[10px] text-muted-foreground font-semibold">
                                    {pm.count.toLocaleString("en-US")} {lang === "ar" ? "فاتورة" : "bills"}
                                  </div>
                                </div>
                              </div>
                              <span className={`text-[11px] font-black px-2.5 py-0.5 rounded-full shrink-0 font-mono ${pm.pillCls}`}>
                                {pm.percent}%
                              </span>
                            </div>

                            <div className="flex items-baseline justify-between gap-2">
                              <div className={`text-lg font-black font-mono ${pm.valCls}`}>
                                {pm.total.toLocaleString("en-US", { minimumFractionDigits: 2 })}{" "}
                                <span className="text-[11px] font-bold">ج.م</span>
                              </div>
                            </div>

                            <div className="w-full h-1.5 rounded-full bg-border/50 overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all ${pm.barCls}`}
                                style={{ width: `${Math.min(100, Math.max(pm.total > 0 ? 4 : 0, pm.percent))}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>

                      {secondary.length > 0 && (
                        <div className="rounded-2xl border border-border/60 bg-secondary/20 p-3">
                          <div className="text-[11px] font-bold text-muted-foreground mb-2 flex items-center justify-between">
                            <span>{lang === "ar" ? "طرق دفع متاحة بدون حركات في هذه الفترة" : "Other Available Methods (No Activity)"}</span>
                            <span className="font-mono text-[10px]">{secondary.length}</span>
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                            {secondary.map((pm) => (
                              <div
                                key={pm.id}
                                className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-background/80 border border-border/60 text-[11px]"
                              >
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span className="text-sm shrink-0">{pm.icon}</span>
                                  <span className="font-bold text-muted-foreground truncate">
                                    {lang === "ar" ? pm.ar : pm.en}
                                  </span>
                                </div>
                                <span className="font-mono font-bold text-muted-foreground/70 text-[10px] shrink-0">
                                  0.00
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>

              <div className="lg:col-span-4">
                <AnalyticsDonutCard
                  title={lang === "ar" ? "توزيع التحصيل المالي" : "Tender Distribution"}
                  centerLabel={lang === "ar" ? "إجمالي التحصيل" : "Collected"}
                  centerValue={reportData.netSales.toLocaleString("en-US", { minimumFractionDigits: 2 })}
                  segments={[...reportData.paymentMethodsBreakdown]
                    .sort((a, b) => b.total - a.total)
                    .filter((pm, idx) => pm.total > 0 || idx < 5)
                    .map((pm) => ({
                      label: lang === "ar" ? pm.ar : pm.en,
                      percent: pm.percent,
                      color: pm.color,
                      dotClass: pm.dotClass,
                    }))}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB: ALL-BRANCHES COMPARATIVE RANKING MATRIX (Visible when selectedBranch === 'all' or via tab) */}
      {(viewTab === "branches_matrix" || (selectedBranch === "all" && viewTab === "summary")) && (
        <div className="bg-card rounded-2xl p-5 sm:p-6 border border-border/80 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-black text-foreground">
                  {lang === "ar" ? "جدول مقارنة وترتيب مبيعات كافة الفروع" : "All Branches Performance & Ranking Matrix"}
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                  {availableBranches.length} {lang === "ar" ? "فروع تشغيلية" : "branches"}
                </span>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                {lang === "ar"
                  ? "ترتيب الفروع حسب الإيرادات، وعدد الفواتير، ونسبة المساهمة في مبيعات السلسلة مع إمكانية فحص كل فرع"
                  : "Branch ranking by revenues, order volumes, and network share with 1-click drill-down"}
              </p>
            </div>
            <div className="text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-3 py-1 rounded-full border border-emerald-500/20">
              {lang === "ar" ? "إجمالي السلسلة: " : "Network Total: "}
              {branchComparisonRows.reduce((s, r) => s + r.totalSales, 0).toLocaleString("en-US", { minimumFractionDigits: 2 })} ج.م
            </div>
          </div>

          <div className="overflow-x-auto border border-border/80 rounded-xl">
            <table className="w-full text-xs text-right border-collapse">
              <thead>
                <tr className="bg-secondary/80 text-muted-foreground font-bold border-b border-border">
                  <th className="p-3 text-center">#</th>
                  <th className="p-3 text-right">{lang === "ar" ? "اسم الفرع والمنطقة" : "Branch & City"}</th>
                  <th className="p-3 text-center">{lang === "ar" ? "عدد الفواتير" : "Orders"}</th>
                  <th className="p-3 text-right">{lang === "ar" ? "مبيعات الكاش (ج.م)" : "Cash (EGP)"}</th>
                  <th className="p-3 text-right">{lang === "ar" ? "مبيعات الفيزا (ج.م)" : "Visa (EGP)"}</th>
                  <th className="p-3 text-right font-black text-foreground">{lang === "ar" ? "إجمالي المبيعات (ج.م)" : "Total (EGP)"}</th>
                  <th className="p-3 text-center">{lang === "ar" ? "المساهمة من السلسلة (%)" : "% Share"}</th>
                  <th className="p-3 text-center">{lang === "ar" ? "متوسط الفاتورة" : "Avg Ticket"}</th>
                  <th className="p-3 text-center">{lang === "ar" ? "تقرير الفرع" : "Action"}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {branchComparisonRows.map((row, idx) => (
                  <tr
                    key={row.branchId}
                    className={cn(
                      "hover:bg-muted/50 transition cursor-pointer group",
                      idx === 0 ? "bg-amber-500/5 font-semibold" : ""
                    )}
                    onClick={() => setSelectedBranch(row.branchId)}
                  >
                    <td className="p-3 text-center">
                      {idx === 0 ? (
                        <span className="w-6 h-6 rounded-full bg-amber-500 text-slate-950 font-black flex items-center justify-center mx-auto text-[11px] shadow-xs">
                          1
                        </span>
                      ) : (
                        <span className="font-bold text-muted-foreground">{idx + 1}</span>
                      )}
                    </td>
                    <td className="p-3 font-bold text-foreground">
                      <div className="flex items-center gap-2">
                        <span>{row.branchNameAr}</span>
                        {idx === 0 && (
                          <span className="px-1.5 py-0.2 bg-amber-500/20 text-amber-800 dark:text-amber-300 text-[10px] font-black rounded">
                            {lang === "ar" ? "الأول 👑" : "Rank #1 👑"}
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-muted-foreground font-normal">{row.city}</span>
                    </td>
                    <td className="p-3 text-center font-bold text-foreground">
                      {row.orderCount.toLocaleString("en-US")}
                    </td>
                    <td className="p-3 text-emerald-600 dark:text-emerald-400 font-bold">
                      {row.cashSales.toLocaleString("en-US", { minimumFractionDigits: 2 })}
                    </td>
                    <td className="p-3 text-blue-600 dark:text-blue-400 font-bold">
                      {row.visaSales.toLocaleString("en-US", { minimumFractionDigits: 2 })}
                    </td>
                    <td className="p-3 font-black text-foreground text-sm">
                      {row.totalSales.toLocaleString("en-US", { minimumFractionDigits: 2 })}
                    </td>
                    <td className="p-3 text-center">
                      <div className="flex items-center justify-center gap-2">
                        <div className="w-16 bg-secondary rounded-full h-2 overflow-hidden">
                          <div
                            className={cn(
                              "h-2 rounded-full",
                              idx === 0
                                ? "bg-amber-500"
                                : idx < 3
                                  ? "bg-emerald-500"
                                  : idx < 6
                                    ? "bg-blue-500"
                                    : "bg-slate-400"
                            )}
                            style={{ width: `${Math.min(100, row.percentShare * 5)}%` }}
                          />
                        </div>
                        <span className="font-bold text-foreground">{row.percentShare}%</span>
                      </div>
                    </td>
                    <td className="p-3 text-center font-mono font-bold text-purple-600 dark:text-purple-400">
                      {row.avgTicket.toFixed(2)} ج.م
                    </td>
                    <td className="p-3 text-center" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => setSelectedBranch(row.branchId)}
                        className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-secondary hover:bg-primary hover:text-primary-foreground text-foreground transition shadow-xs"
                      >
                        {lang === "ar" ? "فحص الفرع" : "Drill Down"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-secondary font-black text-foreground border-t-2 border-border">
                  <td className="p-3 text-center" colSpan={2}>
                    {lang === "ar" ? `المجموع المجمع للسلسلة (${availableBranches.length} فرع)` : "Consolidated Network Grand Total"}
                  </td>
                  <td className="p-3 text-center text-primary">
                    {branchComparisonRows.reduce((s, r) => s + r.orderCount, 0).toLocaleString("en-US")}
                  </td>
                  <td className="p-3 text-emerald-600 dark:text-emerald-400">
                    {branchComparisonRows.reduce((s, r) => s + r.cashSales, 0).toLocaleString("en-US", { minimumFractionDigits: 2 })}
                  </td>
                  <td className="p-3 text-blue-600 dark:text-blue-400">
                    {branchComparisonRows.reduce((s, r) => s + r.visaSales, 0).toLocaleString("en-US", { minimumFractionDigits: 2 })}
                  </td>
                  <td className="p-3 text-base text-foreground">
                    {branchComparisonRows.reduce((s, r) => s + r.totalSales, 0).toLocaleString("en-US", { minimumFractionDigits: 2 })}
                  </td>
                  <td className="p-3 text-center text-emerald-600 dark:text-emerald-400">100.0%</td>
                  <td className="p-3 text-center text-purple-600 dark:text-purple-400 font-mono">
                    {reportData.averageTicket.toFixed(2)} ج.م
                  </td>
                  <td className="p-3"></td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: DAILY LEDGER */}
      {viewTab === "daily_ledger" && (
        <div className="bg-card rounded-2xl p-5 sm:p-6 border border-border/80 shadow-xs space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <h3 className="text-base font-black text-foreground">
                {selectedBranch === "all"
                  ? lang === "ar"
                    ? "اليومية المجمعة لحركات مبيعات كافة الفروع"
                    : "Consolidated Network Daily Sales Ledger"
                  : lang === "ar"
                    ? `سجل اليوميات والورديات الفعلية — ${getBranchDisplayName(selectedBranch, "ar")}`
                    : `Actual Daily Sales Ledger: ${selectedBranch}`}
              </h3>
              <p className="text-xs text-muted-foreground">
                {lang === "ar"
                  ? "مجمعة مباشرة من الفواتير الحقيقية المنفذة في قاعدة البيانات"
                  : "Directly aggregated from actual orders executed in database"}
              </p>
            </div>
            <span className="text-xs font-mono text-muted-foreground bg-secondary px-3 py-1 rounded-full">
              {dailyLedger.length} {lang === "ar" ? "يوماً به حركات" : "active days"}
            </span>
          </div>

          <div className="overflow-x-auto border border-border/80 rounded-xl">
            <table className="w-full text-xs text-right border-collapse">
              <thead>
                <tr className="bg-secondary/80 text-muted-foreground font-bold border-b border-border">
                  <th className="p-3 text-right">{lang === "ar" ? "التاريخ" : "Date"}</th>
                  <th className="p-3 text-right">{lang === "ar" ? "اليوم" : "Day"}</th>
                  <th className="p-3 text-center">{lang === "ar" ? "عدد الطلبات" : "Orders"}</th>
                  <th className="p-3 text-right">{lang === "ar" ? "تيك أواي (ج.م)" : "Takeaway"}</th>
                  <th className="p-3 text-right">{lang === "ar" ? "كاش (ج.م)" : "Cash"}</th>
                  <th className="p-3 text-right">{lang === "ar" ? "فيزا (ج.م)" : "Visa"}</th>
                  <th className="p-3 text-right font-black text-foreground">{lang === "ar" ? "الإجمالي (ج.م)" : "Total"}</th>
                  <th className="p-3 text-center">{lang === "ar" ? "متوسط الطلب" : "Avg Ticket"}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {dailyLedger.map((row) => (
                  <tr key={row.date} className="hover:bg-muted/50 transition">
                    <td className="p-3 font-mono font-bold text-foreground">{row.date}</td>
                    <td className="p-3 text-muted-foreground font-medium">{row.dayName}</td>
                    <td className="p-3 text-center font-bold text-foreground">{row.orderCount}</td>
                    <td className="p-3 text-foreground font-semibold">
                      {row.takeawaySales.toLocaleString("en-US", { minimumFractionDigits: 2 })}
                    </td>
                    <td className="p-3 text-emerald-600 dark:text-emerald-400 font-bold">
                      {row.cashSales.toLocaleString("en-US", { minimumFractionDigits: 2 })}
                    </td>
                    <td className="p-3 text-blue-600 dark:text-blue-400 font-bold">
                      {row.visaSales.toLocaleString("en-US", { minimumFractionDigits: 2 })}
                    </td>
                    <td className="p-3 font-black text-foreground">
                      {row.totalSales.toLocaleString("en-US", { minimumFractionDigits: 2 })}
                    </td>
                    <td className="p-3 text-center font-mono text-purple-600 dark:text-purple-400 font-bold">
                      {row.avgTicket.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-secondary font-black text-foreground border-t-2 border-border">
                  <td className="p-3" colSpan={2}>{lang === "ar" ? "المجموع الكلي الفعلي" : "Grand Total"}</td>
                  <td className="p-3 text-center text-primary">{reportData.orderCount.toLocaleString("en-US")}</td>
                  <td className="p-3">{reportData.grossSales.toLocaleString("en-US", { minimumFractionDigits: 2 })}</td>
                  <td className="p-3 text-emerald-600 dark:text-emerald-400">{reportData.payments.cash.total.toLocaleString("en-US", { minimumFractionDigits: 2 })}</td>
                  <td className="p-3 text-blue-600 dark:text-blue-400">{reportData.payments.visa.total.toLocaleString("en-US", { minimumFractionDigits: 2 })}</td>
                  <td className="p-3 text-base text-emerald-600 dark:text-emerald-400">{reportData.netSales.toLocaleString("en-US", { minimumFractionDigits: 2 })}</td>
                  <td className="p-3 text-center text-purple-600 dark:text-purple-400">{reportData.averageTicket.toFixed(2)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: INDIVIDUAL ORDERS AUDIT */}
      {viewTab === "orders_list" && (
        <div className="bg-card rounded-2xl p-5 sm:p-6 border border-border/80 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-black text-foreground">
                {lang === "ar" ? "سجل فحص الفواتير الفردية المباشرة" : "Individual Real Orders Ledger"}
              </h3>
              <p className="text-xs text-muted-foreground">
                {lang === "ar"
                  ? "قائمة بكافة الفواتير الحقيقية المضمنة في حسابات هذا التقرير مع إمكانية البحث ومعاينة بنود كل فاتورة"
                  : "Complete list of individual orders with items drill-down inspection"}
              </p>
            </div>

            {/* Search Input */}
            <div className="relative w-full sm:w-72">
              <Search className="absolute right-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
              <input
                type="text"
                placeholder={lang === "ar" ? "بحث برقم الفاتورة، الكاشير، الفرع..." : "Search order #, cashier, branch..."}
                value={orderSearchQuery}
                onChange={(e) => {
                  setOrderSearchQuery(e.target.value);
                  setOrdersPage(1);
                }}
                className="w-full bg-secondary/70 border border-border rounded-xl pr-9 pl-3 py-1.5 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
              />
            </div>
          </div>

          <div className="overflow-x-auto border border-border/80 rounded-xl">
            <table className="w-full text-xs text-right border-collapse">
              <thead>
                <tr className="bg-secondary/80 text-muted-foreground font-bold border-b border-border">
                  <th className="p-3 text-right">{lang === "ar" ? "رقم الفاتورة" : "Order #"}</th>
                  <th className="p-3 text-right">{lang === "ar" ? "الفرع" : "Branch"}</th>
                  <th className="p-3 text-right">{lang === "ar" ? "التاريخ والوقت" : "Date & Time"}</th>
                  <th className="p-3 text-right">{lang === "ar" ? "الكاشير" : "Cashier"}</th>
                  <th className="p-3 text-center">{lang === "ar" ? "النوع والمنصة" : "Type & Platform"}</th>
                  <th className="p-3 text-center">{lang === "ar" ? "طريقة الدفع" : "Payment"}</th>
                  <th className="p-3 text-right font-black text-foreground">{lang === "ar" ? "القيمة (ج.م)" : "Amount"}</th>
                  <th className="p-3 text-center">{lang === "ar" ? "معاينة" : "Inspect"}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {paginatedOrders.map((ord) => (
                  <tr key={ord.id} className="hover:bg-muted/50 transition">
                    <td className="p-3 font-mono font-bold text-foreground">{ord.orderNumber}</td>
                    <td className="p-3 font-bold text-foreground">
                      <span className="px-2 py-0.5 rounded-md bg-secondary text-[11px]">
                        {ord.branchName?.ar || ord.branchId}
                      </span>
                    </td>
                    <td className="p-3 font-mono text-muted-foreground">{ord.formattedDate || ord.createdAt?.slice(0, 16)}</td>
                    <td className="p-3 font-medium text-foreground">{ord.cashierName}</td>
                    <td className="p-3 text-center">
                      <span className="px-2 py-0.5 rounded-md bg-secondary text-[11px] font-bold text-foreground">
                        {ord.orderPlatformName || ord.orderPlatform}
                      </span>
                    </td>
                    <td className="p-3 text-center">
                      <span
                        className={cn(
                          "px-2 py-0.5 rounded-md text-[11px] font-bold",
                          ord.paymentMethod === "cash"
                            ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20"
                            : "bg-blue-500/10 text-blue-700 dark:text-blue-400 border border-blue-500/20"
                        )}
                      >
                        {ord.paymentMethodLabel || ord.paymentMethod}
                      </span>
                    </td>
                    <td className="p-3 font-black text-foreground">
                      {ord.total.toLocaleString("en-US", { minimumFractionDigits: 2 })}
                    </td>
                    <td className="p-3 text-center">
                      <button
                        type="button"
                        onClick={() => setSelectedOrderDetails(ord)}
                        className="p-1 text-primary hover:bg-primary/10 rounded-lg transition"
                        title={lang === "ar" ? "عرض بنود الفاتورة" : "View receipt items"}
                      >
                        <Eye className="size-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <TablePagination
            currentPage={ordersPage}
            pageCount={totalOrdersPages}
            totalItems={filteredOrdersList.length}
            pageSize={25}
            onPageChange={setOrdersPage}
          />
        </div>
      )}

      {/* Order Items Modal */}
      {selectedOrderDetails && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-card w-full max-w-lg rounded-2xl border border-border shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <Receipt className="size-5 text-amber-500" />
                <h3 className="text-base font-black text-foreground">
                  {lang === "ar" ? "تفاصيل الفاتورة الفعلية:" : "Order Receipt:"} {selectedOrderDetails.orderNumber}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrderDetails(null)}
                className="p-1 hover:bg-secondary rounded-lg text-muted-foreground hover:text-foreground transition"
              >
                <X className="size-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs bg-secondary/50 p-3 rounded-xl border border-border">
              <div>
                <span className="text-muted-foreground block">{lang === "ar" ? "الفرع" : "Branch"}</span>
                <strong className="text-foreground">{selectedOrderDetails.branchName?.ar || selectedOrderDetails.branchId}</strong>
              </div>
              <div>
                <span className="text-muted-foreground block">{lang === "ar" ? "الكاشير" : "Cashier"}</span>
                <strong className="text-foreground">{selectedOrderDetails.cashierName}</strong>
              </div>
              <div>
                <span className="text-muted-foreground block">{lang === "ar" ? "التاريخ والوقت" : "Date & Time"}</span>
                <span className="font-mono text-foreground">{selectedOrderDetails.formattedDate || selectedOrderDetails.createdAt}</span>
              </div>
              <div>
                <span className="text-muted-foreground block">{lang === "ar" ? "طريقة الدفع" : "Payment"}</span>
                <strong className="text-emerald-600 dark:text-emerald-400">{selectedOrderDetails.paymentMethodLabel || selectedOrderDetails.paymentMethod}</strong>
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-bold text-muted-foreground uppercase">{lang === "ar" ? "الأصناف المحاسب عليها" : "Billed Items"}</div>
              <div className="divide-y divide-border border border-border rounded-xl max-h-52 overflow-y-auto">
                {selectedOrderDetails.items.map((it, idx) => (
                  <div key={idx} className="p-3 flex items-center justify-between text-xs hover:bg-secondary/30">
                    <div>
                      <div className="font-bold text-foreground">{it.name?.ar || (typeof it.name === "string" ? it.name : it.sku)}</div>
                      <div className="text-[11px] text-muted-foreground font-mono">
                        {it.quantity} × {it.unitPrice.toFixed(2)} ج.م
                      </div>
                    </div>
                    <div className="font-black text-foreground">
                      {it.totalPrice.toFixed(2)} ج.م
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-border text-sm">
              <span className="font-bold text-foreground">{lang === "ar" ? "صافي قيمة الفاتورة" : "Order Total"}</span>
              <span className="text-lg font-black text-emerald-600 dark:text-emerald-400">
                {selectedOrderDetails.total.toLocaleString("en-US", { minimumFractionDigits: 2 })} ج.م
              </span>
            </div>

            <div className="flex justify-end pt-2">
              <Btn variant="solid" onClick={() => setSelectedOrderDetails(null)} className="text-xs font-bold">
                {lang === "ar" ? "إغلاق" : "Close"}
              </Btn>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
