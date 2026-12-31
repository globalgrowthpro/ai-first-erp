import { useState, useEffect, useMemo, Component, type ErrorInfo, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Link } from "@tanstack/react-router";
import {
  Store,
  Search,
  RefreshCw,
  Printer,
  Eye,
  ChevronDown,
  Layers,
  Receipt,
  AlertTriangle,
  FileSpreadsheet,
  Calendar,
  Clock,
  RotateCcw,
  Filter,
} from "lucide-react";
import * as XLSX from "xlsx";
import { safeDownloadWorkbook } from "@/lib/excel-utils";
import { useI18n } from "@/lib/i18n";
import { useAuthStore } from "@/lib/auth-store";
import {
  DEFAULT_OPERATING_WINDOW,
  formatBusinessWindowLabel,
  getBusinessDateKey,
  getCurrentBusinessDateKey,
  usePosBusinessDayStore,
} from "@/lib/pos-business-day-store";
import { DataTable, KpiCard, Panel, Td, TablePagination, usePagination } from "@/components/kit";
import {
  usePosOrdersStore,
  type AdminPosOrder,
  formatOrderDateTimeEnglish,
  BRANCH_NAMES_MAP,
  PLATFORM_NAMES_MAP,
  PAYMENT_METHOD_NAMES_MAP,
} from "@/lib/pos-orders-store";
import { useInventoryStore } from "@/lib/inventory-store";
import { toast } from "sonner";
import { documentMatchesCategory, getMergedSalesCategories } from "@/lib/sales-categories";
import { useCompanySettings } from "@/lib/settings-store";
import { RealQrCode } from "@/components/ui/qr-code";

function safePickItemName(name: any, lang: "ar" | "en" = "ar"): string {
  if (!name) return lang === "ar" ? "صنف حلوى" : "Sweet Item";
  if (typeof name === "string") return name;
  if (typeof name === "object") {
    return (lang === "ar" ? name.ar : name.en) || name.ar || name.en || "صنف حلوى";
  }
  return String(name);
}

function safePickBranchName(
  branch: any,
  lang: "ar" | "en" = "ar",
  branchId?: string,
  dbBranches?: Array<{ id: string; code?: string; name?: { ar?: string; en?: string } }>
): string {
  if (branchId && Array.isArray(dbBranches) && dbBranches.length > 0) {
    const needle = String(branchId).trim().toLowerCase();
    const found = dbBranches.find(
      (b) =>
        (b.code && b.code.trim().toLowerCase() === needle) ||
        (b.id && b.id.trim().toLowerCase() === needle)
    );
    if (found?.name) {
      return (lang === "ar" ? found.name.ar : found.name.en) || found.name.ar || found.name.en || String(branchId);
    }
  }
  if (!branch) return lang === "ar" ? "الفرع الرئيسي" : "Main Branch";
  if (typeof branch === "string") return branch;
  if (typeof branch === "object") {
    return (lang === "ar" ? branch.ar : branch.en) || branch.ar || branch.en || "الفرع الرئيسي";
  }
  return String(branch);
}

// Date helper functions for POS orders (Business-Day aware: e.g. 10:00 AM -> 03:00 AM next day)
function getOrderDateOnly(dateStr?: string, branchId?: string): string {
  if (!dateStr) return "";
  return getBusinessDateKey(dateStr, branchId);
}

function extractOrderDate(order: AdminPosOrder): string {
  if (order.createdAt) {
    const parsed = getOrderDateOnly(order.createdAt, order.branchId);
    if (parsed) return parsed;
  }
  if (order.formattedDate) {
    const parsed = getOrderDateOnly(order.formattedDate, order.branchId);
    if (parsed) return parsed;
  }
  const dateStr = formatOrderDateTimeEnglish(order.createdAt || order.formattedDate);
  if (dateStr) {
    const match = dateStr.match(/(\d{4})[/-](\d{1,2})[/-](\d{1,2})/);
    if (match && match[1] && match[2] && match[3]) {
      return `${match[1]}-${match[2].padStart(2, "0")}-${match[3].padStart(2, "0")}`;
    }
  }
  return "";
}

// Cached Cairo YYYY-MM-DD & HH:MM formatters (24h) for instant date+time filtering
const CAIRO_TIME_HM_FORMATTER = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Africa/Cairo",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

const CAIRO_DATE_YMD_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Africa/Cairo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function addDaysYmd(ymd: string, deltaDays: number): string {
  const [y = 2026, m = 1, d = 1] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays, 12, 0, 0));
  return dt.toISOString().slice(0, 10);
}

function extractOrderCairoYmdHm(order: AdminPosOrder): { ymd: string; hm: string } | null {
  const raw = order.createdAt || order.formattedDate;
  if (!raw) return null;
  try {
    const d = new Date(raw);
    if (!Number.isNaN(d.getTime())) {
      const ymd = CAIRO_DATE_YMD_FORMATTER.format(d);
      const rawHm = CAIRO_TIME_HM_FORMATTER.format(d);
      const hm = rawHm.startsWith("24:") ? `00:${rawHm.slice(3)}` : rawHm;
      return { ymd, hm };
    }
  } catch {}
  return null;
}

function extractOrderTime(order: AdminPosOrder): string {
  return extractOrderCairoYmdHm(order)?.hm || "";
}

const DEFAULT_FILTER_TIME_FROM = DEFAULT_OPERATING_WINDOW.opensAt;
const DEFAULT_FILTER_TIME_TO = DEFAULT_OPERATING_WINDOW.closesAt;

function getTodayStr(): string {
  return getCurrentBusinessDateKey();
}

function getYesterdayStr(): string {
  const todayKey = getTodayStr();
  const d = new Date(`${todayKey}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

function getDaysAgoStr(days: number): string {
  const todayKey = getTodayStr();
  const d = new Date(`${todayKey}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
}

function getStartOfMonthStr(): string {
  const todayKey = getTodayStr();
  return `${todayKey.slice(0, 7)}-01`;
}

// Internal Error Boundary to prevent any POS table render crash from taking down the page
interface ErrorBoundaryProps {
  children: ReactNode;
  fallback?: ReactNode;
}
interface ErrorBoundaryState {
  hasError: boolean;
  error?: Error;
}

class PosErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  override state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("[PosOrdersView ErrorBoundary caught error]:", error, info);
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="p-6 rounded-2xl bg-destructive/10 border border-destructive/20 text-center space-y-3">
          <AlertTriangle className="w-10 h-10 text-destructive mx-auto" />
          <h3 className="font-bold text-sm text-foreground">
            حدث خطأ أثناء تحميل جدول طلبات نقاط البيع
          </h3>
          <p className="text-xs text-muted-foreground font-mono">
            {this.state.error?.message || "An unexpected error occurred while rendering POS orders"}
          </p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false })}
            className="px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-bold"
          >
            إعادة المحاولة
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

function AdminPosOrdersInner() {
  const { pick, money, lang } = useI18n();
  const { currentUser } = useAuthStore();
  const isAdmin = currentUser.role === "admin";
  const { settings } = useCompanySettings();
  const [autoRefresh, setAutoRefresh] = useState(true);
  const { orders = [], loading, refreshing, lastSyncedAt, metrics, refresh, updateOrderPaymentMethod } = usePosOrdersStore({ autoRefresh });
  const [updatingPayOrderId, setUpdatingPayOrderId] = useState<string | null>(null);
  const [livePaymentMethods, setLivePaymentMethods] = useState<Record<string, { ar: string; en: string; icon: string }>>({});

  useEffect(() => {
    (supabase as any)
      .from("pos_payment_methods")
      .select("id, name_ar, name_en")
      .then(({ data }: any) => {
        if (Array.isArray(data)) {
          const map: Record<string, { ar: string; en: string; icon: string }> = {};
          for (const m of data) {
            if (m?.id) {
              map[m.id] = {
                ar: m.name_ar || m.name_en || m.id,
                en: m.name_en || m.name_ar || m.id,
                icon: PAYMENT_METHOD_NAMES_MAP[m.id]?.icon || "💳",
              };
            }
          }
          setLivePaymentMethods(map);
        }
      })
      .catch(() => {});
  }, []);

  const effectivePaymentMap = useMemo(
    () => ({ ...PAYMENT_METHOD_NAMES_MAP, ...livePaymentMethods }),
    [livePaymentMethods]
  );

  const handlePaymentMethodChange = async (orderId: string, newMethod: string) => {
    if (!isAdmin) return;
    const confirmed = window.confirm(
      pick(
        "هل أنت متأكد من تغيير طريقة الدفع؟ مسموح بالتعديل مرة واحدة فقط.",
        "Confirm changing payment method? This can only be changed once."
      )
    );
    if (!confirmed) return;
    setUpdatingPayOrderId(orderId);
    const res = await updateOrderPaymentMethod(orderId, newMethod);
    setUpdatingPayOrderId(null);
    if (res.ok) {
      toast.success(pick("تم تحديث طريقة الدفع بنجاح", "Payment method updated"));
    } else {
      toast.error(pick("تعذر تحديث طريقة الدفع: ", "Failed to update payment method: ") + (res.error || ""));
    }
  };
  const { categories: inventoryCategories, products: inventoryProducts, branches: dbBranches = [] } = useInventoryStore();

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedBranch, setSelectedBranch] = useState("all");
  const [selectedCashier, setSelectedCashier] = useState("all");
  const [selectedPlatform, setSelectedPlatform] = useState("all");
  const [selectedPayment, setSelectedPayment] = useState("all");
  const [selectedOrderType, setSelectedOrderType] = useState("all");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [selectedProduct, setSelectedProduct] = useState("all");
  const [selectedStatus, setSelectedStatus] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [timeFrom, setTimeFrom] = useState("");
  const [timeTo, setTimeTo] = useState("");
  usePosBusinessDayStore();
  const [datePreset, setDatePreset] = useState<"all" | "today" | "yesterday" | "week" | "month" | "custom">("all");

  // Extract unique cashiers from the orders ledger for isolated per-cashier filtering
  const cashierOptions = useMemo(() => {
    const map = new Map<string, string>();
    (orders || []).forEach((o) => {
      if (o.cashierName) {
        const idKey = o.cashierId || o.cashierName;
        map.set(idKey, o.cashierName);
      }
    });
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [orders]);

  // Extract unique products / items from the orders
  const productFilterOptions = useMemo(() => {
    const map = new Map<string, { id: string; nameAr: string; nameEn: string; sku: string }>();
    (orders || []).forEach((o) => {
      (o.items || []).forEach((it) => {
        const nameAr = safePickItemName(it.name, "ar");
        const nameEn = safePickItemName(it.name, "en");
        const key = (it.sku || nameAr || "").trim();
        if (key && !map.has(key)) {
          map.set(key, {
            id: key,
            nameAr,
            nameEn,
            sku: it.sku || "",
          });
        }
      });
    });
    return Array.from(map.values()).sort((a, b) => a.nameAr.localeCompare(b.nameAr, "ar"));
  }, [orders]);

  // Dynamic & Standard categories options
  const categoryFilterOptions = useMemo(() => {
    return getMergedSalesCategories(inventoryCategories);
  }, [inventoryCategories]);

  // Selected order for thermal receipt preview modal
  const [activeReceiptOrder, setActiveReceiptOrder] = useState<AdminPosOrder | null>(null);
  // Selected order for detailed itemized modal
  const [activeDetailsOrder, setActiveDetailsOrder] = useState<AdminPosOrder | null>(null);

  // Quick date presets applicator
  const handleApplyPreset = (preset: "all" | "today" | "yesterday" | "week" | "month") => {
    setDatePreset(preset);
    const today = getTodayStr();
    if (preset === "all") {
      setDateFrom("");
      setDateTo("");
      setTimeFrom("");
      setTimeTo("");
    } else {
      if (!timeFrom && !timeTo) {
        setTimeFrom(DEFAULT_FILTER_TIME_FROM);
        setTimeTo(DEFAULT_FILTER_TIME_TO);
      }
      if (preset === "today") {
        setDateFrom(today);
        setDateTo(today);
      } else if (preset === "yesterday") {
        const yest = getYesterdayStr();
        setDateFrom(yest);
        setDateTo(yest);
      } else if (preset === "week") {
        setDateFrom(getDaysAgoStr(7));
        setDateTo(today);
      } else if (preset === "month") {
        setDateFrom(getStartOfMonthStr());
        setDateTo(today);
      }
    }
  };

  const handleCustomDateChange = (fromVal: string, toVal: string) => {
    if (!fromVal && !toVal) {
      setDatePreset("all");
      setDateFrom("");
      setDateTo("");
      setTimeFrom("");
      setTimeTo("");
      return;
    }
    setDatePreset("custom");
    setDateFrom(fromVal);
    setDateTo(toVal);
    if (!timeFrom && !timeTo) {
      setTimeFrom(DEFAULT_FILTER_TIME_FROM);
      setTimeTo(DEFAULT_FILTER_TIME_TO);
    }
  };

  const handleResetFilters = () => {
    setSearchQuery("");
    setSelectedBranch("all");
    setSelectedCashier("all");
    setSelectedPlatform("all");
    setSelectedPayment("all");
    setSelectedOrderType("all");
    setSelectedCategory("all");
    setSelectedProduct("all");
    setSelectedStatus("all");
    setDateFrom("");
    setDateTo("");
    setTimeFrom("");
    setTimeTo("");
    setDatePreset("all");
  };

  const isFiltered = Boolean(
    searchQuery.trim() ||
    selectedBranch !== "all" ||
    selectedCashier !== "all" ||
    selectedPlatform !== "all" ||
    selectedPayment !== "all" ||
    selectedOrderType !== "all" ||
    selectedCategory !== "all" ||
    selectedProduct !== "all" ||
    selectedStatus !== "all" ||
    dateFrom ||
    dateTo ||
    timeFrom ||
    timeTo
  );

  const activeFiltersCount = [
    Boolean(searchQuery.trim()),
    selectedBranch !== "all",
    selectedCashier !== "all",
    selectedPlatform !== "all",
    selectedPayment !== "all",
    selectedOrderType !== "all",
    selectedCategory !== "all",
    selectedProduct !== "all",
    selectedStatus !== "all",
    Boolean(dateFrom || dateTo),
    Boolean(timeFrom || timeTo),
  ].filter(Boolean).length;

  // Filtered orders list with safe fallbacks and date from/to matching
  const filteredOrders = useMemo(() => {
    return (orders || []).filter((o) => {
      if (!o) return false;

      // 1. Search filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchId = String(o.orderNumber || "").toLowerCase().includes(q);
        const matchCashier = String(o.cashierName || "").toLowerCase().includes(q);
        const matchCustomer = String(o.customerName || "").toLowerCase().includes(q);
        const matchRef = String(o.orderRefNumber || "").toLowerCase().includes(q);
        const matchItems = (o.items || []).some((it) => {
          const ar = safePickItemName(it?.name, "ar").toLowerCase();
          const en = safePickItemName(it?.name, "en").toLowerCase();
          return ar.includes(q) || en.includes(q);
        });
        if (!matchId && !matchCashier && !matchCustomer && !matchRef && !matchItems) return false;
      }

      // 2. Branch filter
      if (selectedBranch !== "all" && o.branchId !== selectedBranch) return false;

      // 2.1 Cashier filter (Per-Cashier Ledger & Metrics Isolation)
      if (selectedCashier !== "all") {
        const matchCashier = o.cashierId === selectedCashier || o.cashierName === selectedCashier;
        if (!matchCashier) return false;
      }

      // 3. Platform filter
      if (selectedPlatform !== "all" && o.orderPlatform !== selectedPlatform) return false;

      // 4. Payment method filter
      if (selectedPayment !== "all" && o.paymentMethod !== selectedPayment) return false;

      // 5. Order Type filter (takeaway, dine_in, delivery)
      if (selectedOrderType !== "all" && o.orderType !== selectedOrderType) return false;

      // 5.0 Category filter
      if (selectedCategory !== "all") {
        const matchesCategory = documentMatchesCategory(o, selectedCategory, inventoryProducts, inventoryCategories);
        if (!matchesCategory) return false;
      }

      // 5.1 Product / Item filter
      if (selectedProduct !== "all") {
        const selNorm = selectedProduct.toLowerCase().trim();
        const hasProd = (o.items || []).some((it) => {
          const itSku = (it.sku || "").toLowerCase().trim();
          const ar = safePickItemName(it.name, "ar").toLowerCase().trim();
          const en = safePickItemName(it.name, "en").toLowerCase().trim();
          return (
            itSku === selNorm ||
            ar === selNorm ||
            en === selNorm ||
            ar.includes(selNorm) ||
            selNorm.includes(ar)
          );
        });
        if (!hasProd) return false;
      }

      // 6. Status filter (completed, paid, parked, cancelled)
      if (selectedStatus !== "all" && o.status !== selectedStatus) return false;

      // 7 & 8. Combined Date + Time range filter (Africa/Cairo; overnight e.g. 09:00 -> 05:00 ends next calendar day)
      if (dateFrom || dateTo) {
        const ymdHm = extractOrderCairoYmdHm(o);
        if (ymdHm) {
          const orderStamp = `${ymdHm.ymd} ${ymdHm.hm}`;
          const startDate = dateFrom;
          const endBaseDate = dateTo || dateFrom;
          const isOvernightWindow = Boolean(timeFrom && timeTo && timeTo <= timeFrom);
          const endDate = endBaseDate ? (isOvernightWindow ? addDaysYmd(endBaseDate, 1) : endBaseDate) : "";

          if (startDate) {
            const startStamp = `${startDate} ${timeFrom || "00:00"}`;
            if (orderStamp < startStamp) return false;
          }
          if (endDate) {
            const endStamp = `${endDate} ${timeTo || "23:59"}`;
            if (orderStamp > endStamp) return false;
          }
        } else {
          const orderDate = extractOrderDate(o);
          if (orderDate) {
            if (dateFrom && orderDate < dateFrom) return false;
            if (dateTo && orderDate > dateTo) return false;
          }
        }
      } else if (timeFrom || timeTo) {
        // Time-of-day only filter when no date is selected
        const orderTime = extractOrderTime(o);
        if (!orderTime) return false;
        if (timeFrom && timeTo) {
          if (timeFrom <= timeTo) {
            if (orderTime < timeFrom || orderTime > timeTo) return false;
          } else {
            if (orderTime < timeFrom && orderTime > timeTo) return false;
          }
        } else if (timeFrom && orderTime < timeFrom) {
          return false;
        } else if (timeTo && orderTime > timeTo) {
          return false;
        }
      }

      return true;
    }).sort((a, b) => {
      const timeA = new Date(a.createdAt || a.formattedDate || 0).getTime();
      const timeB = new Date(b.createdAt || b.formattedDate || 0).getTime();
      return timeB - timeA;
    });
  }, [
    orders,
    searchQuery,
    selectedBranch,
    selectedCashier,
    selectedPlatform,
    selectedPayment,
    selectedOrderType,
    selectedCategory,
    selectedProduct,
    selectedStatus,
    dateFrom,
    dateTo,
    timeFrom,
    timeTo,
    inventoryProducts,
    inventoryCategories,
  ]);

  const [isMobileView, setIsMobileView] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(max-width: 767px)");
    const update = () => setIsMobileView(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  const ordersPageSize = isMobileView ? 10 : 30;

  const {
    currentPage: posPage,
    setCurrentPage: setPosPage,
    paginatedItems: paginatedOrders,
  } = usePagination(filteredOrders, ordersPageSize);

  // Recalculate KPIs dynamically for filtered result set (excluding cancelled unless explicitly viewing cancelled)
  const filteredMetrics = useMemo(() => {
    const activeOrders =
      selectedStatus === "cancelled"
        ? filteredOrders
        : filteredOrders.filter((o) => o.status !== "cancelled");
    const totalCount = activeOrders.length;
    const totalSales = activeOrders.reduce((sum, o) => sum + (Number(o.total) || 0), 0);
    const avgTicket = totalCount > 0 ? Math.round(totalSales / totalCount) : 0;
    const aggregatorOrders = activeOrders.filter(
      (o) => o.orderPlatform && o.orderPlatform !== "direct"
    ).length;
    const cashSales = activeOrders
      .filter((o) => o.paymentMethod === "cash")
      .reduce((s, o) => s + (Number(o.total) || 0), 0);
    const cardSales = activeOrders
      .filter((o) => o.paymentMethod === "card" || o.paymentMethod === "wallet")
      .reduce((s, o) => s + (Number(o.total) || 0), 0);

    return {
      totalCount,
      totalSales,
      avgTicket,
      aggregatorOrders,
      cashSales,
      cardSales,
    };
  }, [filteredOrders, selectedStatus]);

  const activeKpis = isFiltered ? filteredMetrics : (metrics || filteredMetrics);

  // Full Export to Excel with 2 detailed worksheets
  const handleExportToExcel = () => {
    if (!filteredOrders.length) {
      alert(pick("لا توجد طلبات لتصديرها وفق الفلاتر المحددة", "No orders to export matching current filters"));
      return;
    }

    // Sheet 1: Orders summary ledger
    const ordersData = filteredOrders.map((ord, idx) => {
      const branchLabel = safePickBranchName(ord.branchName, lang, ord.branchId, dbBranches);
      const plat = PLATFORM_NAMES_MAP[ord.orderPlatform]?.ar || ord.orderPlatform;
      const pay = effectivePaymentMap[ord.paymentMethod]?.ar || ord.paymentMethod;
      const itemsCount = (ord.items || []).reduce((s, it) => s + (Number(it.quantity) || 1), 0);
      const itemsSummary = (ord.items || [])
        .map((it) => `${safePickItemName(it.name, lang)} (${it.quantity})`)
        .join("، ");
      const orderTypeLabel =
        ord.orderType === "takeaway"
          ? "تيك أواي / سفري"
          : ord.orderType === "dine_in"
            ? `صالة محلي ${ord.tableNumber ? `(طاولة ${ord.tableNumber})` : ""}`
            : ord.orderType === "delivery"
              ? "توصيل منزلي"
              : ord.orderType;

      const orderDate = extractOrderDate(ord);
      const formatted = formatOrderDateTimeEnglish(ord.createdAt || ord.formattedDate);
      const timeStr = formatted.includes(",") ? formatted.split(",")[1]?.trim() || "" : "";

      return {
        "م": idx + 1,
        "رقم الفاتورة": ord.orderNumber,
        "رقم المرجع": ord.orderRefNumber || "-",
        "التاريخ": orderDate || new Date().toISOString().slice(0, 10),
        "الوقت": timeStr,
        "الفرع": branchLabel,
        "الكاشير": ord.cashierName || "كاشير مناوب",
        "اسم العميل": ord.customerName || "عميل نقدي",
        "هاتف العميل": ord.customerPhone || "-",
        "المنصة / القناة": plat,
        "نوع الطلب": orderTypeLabel,
        "طريقة السداد": pay,
        "عدد الأصناف": itemsCount,
        "بيان الأصناف": itemsSummary,
        "المجموع الفرعي (ج.م)": Number(ord.subtotal) || 0,
        "قيمة الخصم (ج.م)": Number(ord.discountAmount) || 0,
        "ضريبة القيمة المضافة (ج.م)": Number(ord.vatAmount) || 0,
        "رسوم التوصيل (ج.م)": Number(ord.deliveryFee) || 0,
        "الإجمالي النهائي (ج.م)": Number(ord.total) || 0,
        "المبلغ المستلم (ج.م)": Number(ord.tenderAmount || ord.total || 0),
        "المتبقي (ج.م)": Number(ord.changeAmount || 0),
        "حالة الطلب":
          ord.status === "completed"
            ? "مكتمل"
            : ord.status === "paid"
              ? "مسدد"
              : ord.status === "cancelled"
                ? "ملغي"
                : ord.status === "parked"
                  ? "معلق"
                  : ord.status,
      };
    });

    // Sheet 2: Itemized breakdown for deep audit & analytics
    const itemsData: any[] = [];
    filteredOrders.forEach((ord) => {
      const branchLabel = safePickBranchName(ord.branchName, lang, ord.branchId, dbBranches);
      const orderDate = extractOrderDate(ord) || new Date().toISOString().slice(0, 10);

      (ord.items || []).forEach((it) => {
        itemsData.push({
          "رقم الفاتورة": ord.orderNumber,
          "التاريخ": orderDate,
          "الفرع": branchLabel,
          "كود الصنف (SKU)": it.sku || "-",
          "اسم الصنف": safePickItemName(it.name, lang),
          "الكمية": it.quantity,
          "سعر الوحدة (ج.م)": it.unitPrice,
          "إجمالي الصنف (ج.م)": it.totalPrice,
          "ملاحظات": it.notes || "-",
        });
      });
    });

    const wb = XLSX.utils.book_new();

    const wsOrders = XLSX.utils.json_to_sheet(ordersData);
    wsOrders["!cols"] = [
      { wch: 5 },  // م
      { wch: 14 }, // رقم الفاتورة
      { wch: 12 }, // رقم المرجع
      { wch: 12 }, // التاريخ
      { wch: 10 }, // الوقت
      { wch: 22 }, // الفرع
      { wch: 16 }, // الكاشير
      { wch: 18 }, // العميل
      { wch: 14 }, // الهاتف
      { wch: 18 }, // المنصة
      { wch: 18 }, // نوع الطلب
      { wch: 16 }, // طريقة السداد
      { wch: 12 }, // عدد الأصناف
      { wch: 38 }, // بيان الأصناف
      { wch: 14 }, // المجموع الفرعي
      { wch: 12 }, // الخصم
      { wch: 16 }, // الضريبة
      { wch: 14 }, // التوصيل
      { wch: 18 }, // الإجمالي
      { wch: 14 }, // المستلم
      { wch: 12 }, // المتبقي
      { wch: 12 }, // الحالة
    ];
    XLSX.utils.book_append_sheet(wb, wsOrders, "فواتير_نقاط_البيع");

    if (itemsData.length > 0) {
      const wsItems = XLSX.utils.json_to_sheet(itemsData);
      wsItems["!cols"] = [
        { wch: 14 }, // رقم الفاتورة
        { wch: 12 }, // التاريخ
        { wch: 22 }, // الفرع
        { wch: 14 }, // SKU
        { wch: 28 }, // اسم الصنف
        { wch: 10 }, // الكمية
        { wch: 14 }, // سعر الوحدة
        { wch: 16 }, // إجمالي الصنف
        { wch: 20 }, // ملاحظات
      ];
      XLSX.utils.book_append_sheet(wb, wsItems, "تفاصيل_الأصناف_المباعة");
    }

    const dateSuffix =
      dateFrom || dateTo
        ? `_من_${dateFrom || "البداية"}_إلى_${dateTo || "اليوم"}`
        : `_${new Date().toISOString().slice(0, 10)}`;

    const filename = `مبيعات_نقاط_البيع_POS${dateSuffix}.xlsx`;
    safeDownloadWorkbook(wb, filename);
  };

  return (
    <div className="space-y-4">
      {/* Data Source & Active Date/Time Window Label */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-xl border border-border/70 bg-muted/30 text-[11px] font-bold text-muted-foreground">
        <span>
          {pick("مصدر البيانات: طلبات نقاط البيع (POS)", "Data Source: Live POS Orders")}
        </span>
        <span>
          {dateFrom || dateTo
            ? formatBusinessWindowLabel(
                dateFrom || dateTo,
                dateTo || dateFrom,
                timeFrom || "00:00",
                timeTo || "23:59",
                lang === "ar"
              )
            : pick("النطاق: كل التواريخ · توقيت القاهرة", "Range: All Dates · Africa/Cairo")}
        </span>
      </div>

      {/* 1. POS Retail Performance KPIs (Updates dynamically with active date range & filters) */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
        <KpiCard
          label={
            isFiltered
              ? pick("إجمالي مبيعات الفترة المحددة", "Filtered POS Revenue")
              : pick("إجمالي مبيعات نقاط البيع", "Total POS Revenue")
          }
          value={money(activeKpis?.totalSales || 0)}
          accent="brand"
        />
        <KpiCard
          label={
            isFiltered
              ? pick("الطلبات المنفذة في الفترة", "Filtered Completed Orders")
              : pick("عدد الطلبات المنفذة", "Completed POS Orders")
          }
          value={`${activeKpis?.totalCount || 0} ${pick("طلب", "Orders")}`}
          accent="primary"
        />
        <KpiCard
          label={pick("متوسط الفاتورة (Average Ticket)", "Average Ticket")}
          value={money(activeKpis?.avgTicket || 0)}
          accent="gold"
        />
        <KpiCard
          label={pick("طلبات تطبيقات التوصيل", "Aggregator Orders")}
          value={`${activeKpis?.aggregatorOrders || 0} ${pick("طلب", "Orders")}`}
          accent="ink"
        />
      </div>

      {/* 2. Comprehensive Filter & Controls Bar */}
      <div className="p-3.5 bg-card rounded-2xl border border-border/80 shadow-xs space-y-3">
        {/* Row 1: Search & Categorical Dropdowns */}
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap sm:items-center gap-2 w-full">
          {/* Search Input */}
          <div className="relative col-span-2 sm:flex-1 sm:min-w-[220px]">
            <Search className="w-4 h-4 absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={pick(
                "ابحث برقم الطلب، الكاشير، العميل أو الصنف...",
                "Search order #, cashier, customer or sweet item..."
              )}
              className="w-full ps-9 pe-8 py-2 text-xs font-semibold rounded-xl border border-border/70 bg-background text-foreground focus:outline-none focus:border-primary shadow-xs"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute end-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground text-xs"
              >
                ✕
              </button>
            )}
          </div>

          {/* Branch Filter */}
          <div className="relative w-full sm:w-auto">
            <select
              value={selectedBranch}
              onChange={(e) => setSelectedBranch(e.target.value)}
              className="w-full sm:w-auto text-[11px] sm:text-xs font-bold py-2 px-2.5 sm:px-3 pe-7 rounded-xl border border-border/70 bg-background text-foreground focus:outline-none cursor-pointer appearance-none shadow-xs truncate"
            >
              <option value="all">📍 {pick("كل الفروع", "All Branches")}</option>
              {(dbBranches.length > 0
                ? dbBranches.map((b) => ({ id: b.code || b.id, ar: b.name?.ar || b.code || b.id, en: b.name?.en || b.name?.ar || b.code || b.id }))
                : Object.entries(BRANCH_NAMES_MAP)
                    .filter(([k]) => !k.includes("-"))
                    .map(([id, info]) => ({ id, ar: info.ar, en: info.en }))
              ).map((b) => (
                <option key={b.id} value={b.id}>
                  {pick(b.ar, b.en)}
                </option>
              ))}
            </select>
            <ChevronDown className="w-3.5 h-3.5 absolute end-2 top-1/2 -translate-y-1/2 pointer-events-none opacity-50" />
          </div>

          {/* Cashier Filter (Isolate Orders & Reports by Specific Cashier) */}
          <div className="relative w-full sm:w-auto">
            <select
              value={selectedCashier}
              onChange={(e) => setSelectedCashier(e.target.value)}
              className="w-full sm:w-auto text-[11px] sm:text-xs font-bold py-2 px-2.5 sm:px-3 pe-7 rounded-xl border border-border/70 bg-background text-foreground focus:outline-none cursor-pointer appearance-none shadow-xs truncate"
            >
              <option value="all">👨‍🍳 {pick("كل الكاشيرات والمشغلين", "All Cashiers")}</option>
              {cashierOptions.map((c) => (
                <option key={c.id} value={c.id}>
                  👤 {c.name}
                </option>
              ))}
            </select>
            <ChevronDown className="w-3.5 h-3.5 absolute end-2 top-1/2 -translate-y-1/2 pointer-events-none opacity-50" />
          </div>

          {/* Platform Filter */}
          <div className="relative w-full sm:w-auto">
            <select
              value={selectedPlatform}
              onChange={(e) => setSelectedPlatform(e.target.value)}
              className="w-full sm:w-auto text-[11px] sm:text-xs font-bold py-2 px-2.5 sm:px-3 pe-7 rounded-xl border border-border/70 bg-background text-foreground focus:outline-none cursor-pointer appearance-none shadow-xs truncate"
            >
              <option value="all">🛵 {pick("كل القنوات والمنصات", "All Platforms")}</option>
              {Object.entries(PLATFORM_NAMES_MAP).map(([id, info]) => (
                <option key={id} value={id}>
                  {info.icon} {pick(info.ar, info.en)}
                </option>
              ))}
            </select>
            <ChevronDown className="w-3.5 h-3.5 absolute end-2 top-1/2 -translate-y-1/2 pointer-events-none opacity-50" />
          </div>

          {/* Payment Method Filter */}
          <div className="relative w-full sm:w-auto">
            <select
              value={selectedPayment}
              onChange={(e) => setSelectedPayment(e.target.value)}
              className="w-full sm:w-auto text-[11px] sm:text-xs font-bold py-2 px-2.5 sm:px-3 pe-7 rounded-xl border border-border/70 bg-background text-foreground focus:outline-none cursor-pointer appearance-none shadow-xs truncate"
            >
              <option value="all">💳 {pick("كل طرق السداد", "All Payment Methods")}</option>
              {Object.entries(effectivePaymentMap).map(([id, info]) => (
                <option key={id} value={id}>
                  {info.icon} {pick(info.ar, info.en)}
                </option>
              ))}
            </select>
            <ChevronDown className="w-3.5 h-3.5 absolute end-2 top-1/2 -translate-y-1/2 pointer-events-none opacity-50" />
          </div>

          {/* Order Type Filter (Takeaway / Dine-in / Delivery) */}
          <div className="relative w-full sm:w-auto">
            <select
              value={selectedOrderType}
              onChange={(e) => setSelectedOrderType(e.target.value)}
              className="w-full sm:w-auto text-[11px] sm:text-xs font-bold py-2 px-2.5 sm:px-3 pe-7 rounded-xl border border-border/70 bg-background text-foreground focus:outline-none cursor-pointer appearance-none shadow-xs truncate"
            >
              <option value="all">🛍️ {pick("كل أنواع الطلبات", "All Order Types")}</option>
              <option value="takeaway">🛍️ {pick("سفري وتيك أواي", "Takeaway")}</option>
              <option value="dine_in">🍽️ {pick("صالة ومحلي", "Dine-in")}</option>
              <option value="delivery">🛵 {pick("توصيل منزلي", "Delivery")}</option>
            </select>
            <ChevronDown className="w-3.5 h-3.5 absolute end-2 top-1/2 -translate-y-1/2 pointer-events-none opacity-50" />
          </div>

          {/* Category Filter */}
          <div className="relative w-full sm:w-auto">
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="w-full sm:w-auto text-[11px] sm:text-xs font-bold py-2 px-2.5 sm:px-3 pe-7 rounded-xl border border-border/70 bg-background text-foreground focus:outline-none cursor-pointer appearance-none shadow-xs truncate"
            >
              <option value="all">📂 {pick("جميع الفئات والأقسام", "All Categories")}</option>
              {categoryFilterOptions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.icon} {pick(c.nameAr, c.nameEn)}
                </option>
              ))}
            </select>
            <ChevronDown className="w-3.5 h-3.5 absolute end-2 top-1/2 -translate-y-1/2 pointer-events-none opacity-50" />
          </div>

          {/* Product Filter */}
          <div className="relative w-full sm:w-auto">
            <select
              value={selectedProduct}
              onChange={(e) => setSelectedProduct(e.target.value)}
              className="w-full sm:w-auto text-[11px] sm:text-xs font-bold py-2 px-2.5 sm:px-3 pe-7 rounded-xl border border-border/70 bg-background text-foreground focus:outline-none cursor-pointer appearance-none shadow-xs truncate"
            >
              <option value="all">🍰 {pick("جميع الأصناف والمنتجات", "All Products / Items")}</option>
              {productFilterOptions.map((p) => (
                <option key={p.id} value={p.id}>
                  {pick(p.nameAr, p.nameEn)} {p.sku ? `(${p.sku})` : ""}
                </option>
              ))}
            </select>
            <ChevronDown className="w-3.5 h-3.5 absolute end-2 top-1/2 -translate-y-1/2 pointer-events-none opacity-50" />
          </div>

          {/* Status Filter */}
          <div className="relative w-full sm:w-auto">
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="w-full sm:w-auto text-[11px] sm:text-xs font-bold py-2 px-2.5 sm:px-3 pe-7 rounded-xl border border-border/70 bg-background text-foreground focus:outline-none cursor-pointer appearance-none shadow-xs truncate"
            >
              <option value="all">⚡ {pick("كل الحالات", "All Statuses")}</option>
              <option value="completed">✅ {pick("مكتمل ومسدد", "Completed / Paid")}</option>
              <option value="parked">⏳ {pick("معلق بالدرج", "Parked")}</option>
              <option value="cancelled">❌ {pick("ملغي", "Cancelled")}</option>
            </select>
            <ChevronDown className="w-3.5 h-3.5 absolute end-2 top-1/2 -translate-y-1/2 pointer-events-none opacity-50" />
          </div>
        </div>

        {/* Row 2: Date Filters (From / To + Quick Presets) & Export to Excel */}
        <div className="pt-2.5 border-t border-border/60 flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
          {/* Date Range Inputs & Presets */}
          <div className="flex items-center gap-2 flex-wrap text-xs">
            <div className="flex items-center gap-1.5 font-bold text-muted-foreground shrink-0">
              <Calendar className="w-3.5 h-3.5 text-primary" />
              <span>{pick("الفترة:", "Date:")}</span>
            </div>

            {/* Quick Presets Pills */}
            <div className="inline-flex items-center bg-muted/60 p-0.5 rounded-xl border border-border/60">
              <button
                type="button"
                onClick={() => handleApplyPreset("today")}
                className={`px-2.5 py-1 rounded-lg text-[11px] transition-all cursor-pointer ${datePreset === "today"
                    ? "bg-[#0f2744] text-white font-black shadow-xs dark:bg-blue-800 dark:text-white"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted/80 font-bold"
                  }`}
              >
                {pick("اليوم", "Today")}
              </button>
              <button
                type="button"
                onClick={() => handleApplyPreset("yesterday")}
                className={`px-2.5 py-1 rounded-lg text-[11px] transition-all cursor-pointer ${datePreset === "yesterday"
                    ? "bg-[#0f2744] text-white font-black shadow-xs dark:bg-blue-800 dark:text-white"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted/80 font-bold"
                  }`}
              >
                {pick("أمس", "Yesterday")}
              </button>
              <button
                type="button"
                onClick={() => handleApplyPreset("week")}
                className={`px-2.5 py-1 rounded-lg text-[11px] transition-all cursor-pointer ${datePreset === "week"
                    ? "bg-[#0f2744] text-white font-black shadow-xs dark:bg-blue-800 dark:text-white"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted/80 font-bold"
                  }`}
              >
                {pick("آخر 7 أيام", "Last 7 Days")}
              </button>
              <button
                type="button"
                onClick={() => handleApplyPreset("month")}
                className={`px-2.5 py-1 rounded-lg text-[11px] transition-all cursor-pointer ${datePreset === "month"
                    ? "bg-[#0f2744] text-white font-black shadow-xs dark:bg-blue-800 dark:text-white"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted/80 font-bold"
                  }`}
              >
                {pick("هذا الشهر", "This Month")}
              </button>
              <button
                type="button"
                onClick={() => handleApplyPreset("all")}
                className={`px-2.5 py-1 rounded-lg text-[11px] transition-all cursor-pointer ${datePreset === "all" && !dateFrom && !dateTo
                    ? "bg-[#0f2744] text-white font-black shadow-xs dark:bg-blue-800 dark:text-white"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted/80 font-bold"
                  }`}
              >
                {pick("كل التواريخ", "All Dates")}
              </button>
            </div>

            {/* Custom From & To Pickers */}
            <div className="flex items-center gap-1.5 bg-background border border-border/70 rounded-xl px-2.5 py-1 shadow-xs">
              <span className="text-[11px] font-bold text-muted-foreground">{pick("من", "From")}:</span>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => handleCustomDateChange(e.target.value, dateTo)}
                className="bg-transparent text-foreground text-xs font-mono font-bold focus:outline-none cursor-pointer"
              />
              <span className="text-muted-foreground/40 font-bold">|</span>
              <span className="text-[11px] font-bold text-muted-foreground">{pick("إلى", "To")}:</span>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => handleCustomDateChange(dateFrom, e.target.value)}
                className="bg-transparent text-foreground text-xs font-mono font-bold focus:outline-none cursor-pointer"
              />
              {(dateFrom || dateTo) && (
                <button
                  type="button"
                  onClick={() => {
                    setDateFrom("");
                    setDateTo("");
                    setTimeFrom("");
                    setTimeTo("");
                    setDatePreset("all");
                  }}
                  className="text-muted-foreground hover:text-foreground text-xs px-1"
                  title={pick("إلغاء تحديد التاريخ", "Clear date")}
                >
                  ✕
                </button>
              )}
            </div>

            {/* Custom From & To Time Pickers */}
            <div className="flex items-center gap-1.5 bg-background border border-border/70 rounded-xl px-2.5 py-1 shadow-xs">
              <Clock className="w-3.5 h-3.5 text-primary shrink-0" />
              <span className="text-[11px] font-bold text-muted-foreground">{pick("من", "From")}:</span>
              <input
                type="time"
                value={timeFrom}
                onChange={(e) => setTimeFrom(e.target.value)}
                aria-label={pick("من الساعة", "From time")}
                className="bg-transparent text-foreground text-xs font-mono font-bold focus:outline-none cursor-pointer"
              />
              <span className="text-muted-foreground/40 font-bold">|</span>
              <span className="text-[11px] font-bold text-muted-foreground">{pick("إلى", "To")}:</span>
              <input
                type="time"
                value={timeTo}
                onChange={(e) => setTimeTo(e.target.value)}
                aria-label={pick("إلى الساعة", "To time")}
                className="bg-transparent text-foreground text-xs font-mono font-bold focus:outline-none cursor-pointer"
              />
              {(dateFrom || dateTo) && timeFrom && timeTo && timeTo <= timeFrom && (
                <span className="px-1.5 py-0.5 rounded-md bg-blue-500/10 text-blue-700 dark:text-blue-300 text-[10px] font-bold whitespace-nowrap">
                  {pick("اليوم التالي", "Next day")}
                </span>
              )}
              {(timeFrom || timeTo) && (
                <button
                  type="button"
                  onClick={() => {
                    setTimeFrom("");
                    setTimeTo("");
                  }}
                  className="text-muted-foreground hover:text-foreground text-xs px-1 cursor-pointer"
                  title={pick("إلغاء تحديد الوقت", "Clear time")}
                >
                  ✕
                </button>
              )}
            </div>

            {/* Reset Filters Button */}
            {isFiltered && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-destructive/10 hover:bg-destructive/20 text-destructive text-xs font-bold transition-colors cursor-pointer"
                title={pick("إعادة ضبط جميع الفلاتر", "Reset all filters")}
              >
                <RotateCcw className="w-3 h-3" />
                <span>{pick("إعادة ضبط", "Reset")}</span>
                <span className="px-1.5 py-0.2 rounded-full bg-destructive/20 text-[10px] font-mono">
                  {activeFiltersCount}
                </span>
              </button>
            )}
          </div>

          {/* Prominent Export to Excel & Refresh Buttons */}
          <div className="flex items-center gap-2 shrink-0 ms-auto">
            <button
              type="button"
              onClick={() => setAutoRefresh((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl border text-[11px] font-bold transition-colors cursor-pointer shadow-xs ${
                autoRefresh
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                  : "border-border/70 bg-background text-muted-foreground hover:bg-muted"
              }`}
              title={pick(
                autoRefresh ? "التحديث التلقائي مفعل (كل 3 ثوانٍ) — اضغط للإيقاف" : "التحديث التلقائي متوقف — اضغط للتفعيل",
                autoRefresh ? "Auto-refresh ON (every 3s) — click to pause" : "Auto-refresh PAUSED — click to enable"
              )}
            >
              <span className={`w-2 h-2 rounded-full ${autoRefresh ? "bg-emerald-500 animate-pulse" : "bg-slate-400"}`} />
              <span>{pick(autoRefresh ? "تحديث تلقائي" : "يدوي", autoRefresh ? "Auto" : "Manual")}</span>
            </button>

            <button
              type="button"
              onClick={refresh}
              className="relative p-2 rounded-xl border border-border/70 hover:bg-muted text-foreground transition-colors cursor-pointer shadow-xs bg-background"
              title={
                lastSyncedAt
                  ? pick(`تحديث البيانات (آخر مزامنة: ${lastSyncedAt.toLocaleTimeString()})`, `Refresh data (Last sync: ${lastSyncedAt.toLocaleTimeString()})`)
                  : pick("تحديث البيانات", "Refresh data")
              }
            >
              <RefreshCw className={`w-4 h-4 ${loading || refreshing ? "animate-spin text-emerald-600 dark:text-emerald-400" : ""}`} />
            </button>

            <button
              type="button"
              onClick={handleExportToExcel}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-xs shadow-sm hover:shadow transition-all cursor-pointer active:scale-98"
              title={pick(
                "تصدير جميع الفواتير المطابقة للبحث والفلاتر إلى ملف إكسيل شامل",
                "Export all filtered orders to a multi-sheet Excel file"
              )}
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>{pick("تصدير إلى Excel", "Export to Excel")}</span>
              <span className="px-1.5 py-0.5 rounded-md bg-white/20 text-[10px] font-mono font-black">
                {filteredOrders.length}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* 3. Orders Table */}
      <Panel
        title={pick("سجل فواتير وطلبات نقاط البيع", "POS Terminal Orders Ledger")}
        aside={
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground font-semibold hidden sm:inline">
              {pick(
                `المعروض: ${filteredOrders.length} طلب (${money(activeKpis?.totalSales || 0)})`,
                `Showing: ${filteredOrders.length} orders (${money(activeKpis?.totalSales || 0)})`
              )}
            </span>
            <button
              type="button"
              onClick={refresh}
              className="relative inline-flex items-center gap-1 p-1.5 rounded-lg border border-border/70 hover:bg-muted text-foreground transition-colors cursor-pointer"
              title={
                lastSyncedAt
                  ? pick(`تحديث تلقائي مفعل (آخر مزامنة: ${lastSyncedAt.toLocaleTimeString()})`, `Auto-refresh active (Last sync: ${lastSyncedAt.toLocaleTimeString()})`)
                  : pick("تحديث البيانات", "Refresh data")
              }
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading || refreshing ? "animate-spin text-emerald-600 dark:text-emerald-400" : ""}`} />
              {autoRefresh && (
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              )}
            </button>
            <button
              type="button"
              onClick={handleExportToExcel}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20 font-bold text-xs transition-colors cursor-pointer"
              title={pick("تصدير إلى ملف إكسيل", "Export to Excel")}
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Excel</span>
            </button>
          </div>
        }
      >
        {/* Mobile Card View (10 orders per page) */}
        <div className="md:hidden space-y-2.5">
          {paginatedOrders.length === 0 ? (
            <div className="py-10 text-center text-xs text-muted-foreground font-semibold">
              {pick("لا توجد طلبات مطابقة", "No matching orders")}
            </div>
          ) : (
            paginatedOrders.map((ord) => {
              const plat = PLATFORM_NAMES_MAP[ord.orderPlatform] || { ar: ord.orderPlatform, en: ord.orderPlatform, icon: "📱" };
              const pay = effectivePaymentMap[ord.paymentMethod] || { ar: ord.paymentMethodLabel || ord.paymentMethod, en: ord.paymentMethodLabel || ord.paymentMethod, icon: "💳" };
              const itemsList = ord.items || [];
              const totalQty = itemsList.reduce((s, it) => s + (Number(it.quantity) || 1), 0);
              const branchLabel = safePickBranchName(ord.branchName, lang, ord.branchId, dbBranches);
              const dtStr = formatOrderDateTimeEnglish(ord.createdAt || ord.formattedDate);

              return (
                <div
                  key={ord.id}
                  className="rounded-2xl border border-border/80 bg-card p-3.5 shadow-2xs space-y-2.5"
                >
                  {/* Header: Order # & Total */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-mono text-primary font-black text-xs">
                          {ord.orderNumber}
                        </span>
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300 font-black text-[9px] border border-amber-500/30">
                          POS
                        </span>
                      </div>
                      <div className="text-[10px] font-mono text-muted-foreground mt-0.5" dir="ltr">
                        {dtStr}
                      </div>
                    </div>
                    <span className="font-black text-sm text-[#16A34A] dark:text-emerald-400 font-mono shrink-0">
                      {money(Number(ord.total) || 0)}
                    </span>
                  </div>

                  {/* Branch, Cashier & Badges */}
                  <div className="flex items-center justify-between gap-2 flex-wrap text-[11px]">
                    <div className="min-w-0 space-y-0.5">
                      <div className="font-bold text-foreground truncate">📍 {branchLabel}</div>
                      <div className="text-[10px] text-muted-foreground truncate">
                        👨‍🍳 {ord.cashierName || "كاشير"} • 👤 {ord.customerName || "عميل نقدي"}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {!isAdmin || ord.paymentMethodLocked ? (
                        <span
                          title={
                            !isAdmin
                              ? pick("عرض طريقة الدفع فقط (التعديل متاح لمسؤول النظام)", "Read-only payment method")
                              : pick("تم تغيير طريقة الدفع مسبقاً (مسموح مرة واحدة فقط)", "Payment method already changed (one-time only)")
                          }
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-muted/70 border border-border/60 text-[10px] font-bold text-muted-foreground"
                        >
                          <span>{pay.icon}</span>
                          <span>{pick(pay.ar, pay.en)}</span>
                        </span>
                      ) : (
                        <select
                          value={ord.paymentMethod || "cash"}
                          disabled={updatingPayOrderId === ord.id}
                          onChange={(e) => handlePaymentMethodChange(ord.id, e.target.value)}
                          aria-label={pick("تغيير طريقة الدفع", "Change payment method")}
                          className="px-2 py-0.5 rounded-lg bg-muted border border-border/70 text-[10px] font-bold text-foreground cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/30 disabled:opacity-50"
                        >
                          {Object.entries(effectivePaymentMap).map(([key, meta]) => (
                            <option key={key} value={key}>
                              {meta.icon} {pick(meta.ar, meta.en)}
                            </option>
                          ))}
                          {!effectivePaymentMap[ord.paymentMethod] && ord.paymentMethod && (
                            <option value={ord.paymentMethod}>
                              {ord.paymentMethodLabel || ord.paymentMethod}
                            </option>
                          )}
                        </select>
                      )}
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-secondary border border-border/70 text-[10px] font-bold text-foreground">
                        <span>{plat.icon}</span>
                        <span>{pick(plat.ar, plat.en)}</span>
                      </span>
                    </div>
                  </div>

                  {/* Footer: Items & Actions */}
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-border/60">
                    <button
                      type="button"
                      onClick={() => setActiveDetailsOrder(ord)}
                      className="flex items-center gap-1.5 min-w-0 text-start cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-primary/15 text-primary font-black text-[11px] shrink-0">
                        <Layers className="w-3 h-3" />
                        <span>{totalQty}</span>
                      </span>
                      <span className="text-[11px] font-semibold text-foreground/85 truncate">
                        {itemsList.map((i) => `${safePickItemName(i.name, lang)} (${i.quantity || 1})`).join("، ") || pick("لا توجد بنود", "No items")}
                      </span>
                    </button>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setActiveReceiptOrder(ord)}
                        className="p-1.5 rounded-lg bg-primary/10 hover:bg-primary/20 text-primary transition-colors cursor-pointer"
                        title={pick("معاينة وطباعة الإيصال الحراري 80mm", "Preview & Print Thermal Receipt")}
                      >
                        <Receipt className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveDetailsOrder(ord)}
                        className="p-1.5 rounded-lg bg-secondary hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                        title={pick("عرض تفاصيل الفاتورة وبنودها", "View invoice breakdown")}
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Desktop Table View */}
        <div className="hidden md:block">
        <DataTable
          head={[
            pick("رقم الفاتورة", "Order #"),
            pick("الفرع والكاشير", "Branch & Cashier"),
            pick("العميل", "Customer"),
            pick("القناة والنوع", "Platform & Type"),
            pick("الأصناف", "Items"),
            pick("طريقة السداد", "Payment"),
            pick("الإجمالي", "Total Amount"),
            pick("التاريخ والوقت", "Date & Time (Cairo)"),
            pick("إجراءات", "Actions"),
          ]}
        >
          {paginatedOrders.map((ord) => {
            const plat = PLATFORM_NAMES_MAP[ord.orderPlatform] || { ar: ord.orderPlatform, en: ord.orderPlatform, icon: "📱" };
            const pay = effectivePaymentMap[ord.paymentMethod] || { ar: ord.paymentMethodLabel || ord.paymentMethod, en: ord.paymentMethodLabel || ord.paymentMethod, icon: "💳" };
            const itemsList = ord.items || [];
            const totalQty = itemsList.reduce((s, it) => s + (Number(it.quantity) || 1), 0);
            const branchLabel = safePickBranchName(ord.branchName, lang, ord.branchId, dbBranches);

            return (
              <tr key={ord.id} className="hover:bg-secondary/70 transition-colors">
                {/* Order ID with POS Badge */}
                <Td className="num font-bold">
                  <div className="space-y-0.5">
                    <span className="font-mono text-primary font-black text-xs block">
                      {ord.orderNumber}
                    </span>
                    <span className="inline-flex items-center px-1.5 py-0.2 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300 font-black text-[9px] border border-amber-500/30">
                      POS RETAIL
                    </span>
                  </div>
                </Td>

                {/* Branch & Cashier */}
                <Td>
                  <div className="space-y-0.5">
                    <span className="font-bold text-foreground text-xs block truncate max-w-[150px]">
                      📍 {branchLabel}
                    </span>
                    <span className="text-[10px] text-muted-foreground block truncate">
                      👨‍🍳 {ord.cashierName || "كاشير"}
                    </span>
                  </div>
                </Td>

                {/* Customer */}
                <Td>
                  <div className="space-y-0.5">
                    <span className="font-semibold text-foreground text-xs block truncate max-w-[130px]">
                      👤 {ord.customerName || "عميل نقدي"}
                    </span>
                    {ord.customerPhone && (
                      <span className="text-[10px] font-mono text-muted-foreground block">
                        {ord.customerPhone}
                      </span>
                    )}
                  </div>
                </Td>

                {/* Platform & Order Type */}
                <Td>
                  <div className="space-y-0.5">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-card border border-border/80 text-[10px] font-bold text-foreground">
                      <span>{plat.icon}</span>
                      <span>{pick(plat.ar, plat.en)}</span>
                    </span>
                    <div className="text-[10px] text-muted-foreground font-medium">
                      {ord.orderType === "dine_in" && (
                        <span>🍽️ {pick(`صالة ${ord.tableNumber ? `(${ord.tableNumber})` : ""}`, `Dine-in ${ord.tableNumber || ""}`)}</span>
                      )}
                      {ord.orderType === "takeaway" && (
                        <span>🛍️ {pick("سفري / تيك أواي", "Takeaway")}</span>
                      )}
                      {ord.orderType === "delivery" && (
                        <span>🛵 {pick("توصيل / دليفري", "Delivery")}</span>
                      )}
                    </div>
                  </div>
                </Td>

                {/* Items */}
                <Td>
                  <button
                    type="button"
                    onClick={() => setActiveDetailsOrder(ord)}
                    className="text-start hover:opacity-80 transition-opacity cursor-pointer group block"
                    title={pick("انقر لعرض تفاصيل الأصناف", "Click to view full items list")}
                  >
                    <div className="flex items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-primary/15 text-primary font-black text-xs group-hover:bg-primary group-hover:text-primary-foreground transition-colors border border-primary/20">
                        <Layers className="w-3.5 h-3.5" />
                        <span>{totalQty} {pick("قطع", "items")}</span>
                      </span>
                    </div>
                    <span
                      className="text-[11px] font-semibold text-foreground/90 block truncate max-w-[180px] mt-1"
                      title={itemsList.map((i) => `${safePickItemName(i.name, lang)} × ${i.quantity || 1}`).join(", ")}
                    >
                      {itemsList.map((i) => `${safePickItemName(i.name, lang)} (${i.quantity || 1})`).join("، ") || pick("لا توجد بنود", "No items")}
                    </span>
                  </button>
                </Td>

                {/* Payment Method */}
                <Td>
                  {!isAdmin || ord.paymentMethodLocked ? (
                    <span
                      title={
                        !isAdmin
                          ? pick("عرض طريقة الدفع فقط (التعديل متاح لمسؤول النظام)", "Read-only payment method")
                          : pick("تم تغيير طريقة الدفع مسبقاً (مسموح مرة واحدة فقط)", "Payment method already changed (one-time only)")
                      }
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-muted/70 border border-border/60 text-[11px] font-bold text-muted-foreground"
                    >
                      <span>{pay.icon}</span>
                      <span>{pick(pay.ar, pay.en)}</span>
                    </span>
                  ) : (
                    <select
                      value={ord.paymentMethod || "cash"}
                      disabled={updatingPayOrderId === ord.id}
                      onChange={(e) => handlePaymentMethodChange(ord.id, e.target.value)}
                      aria-label={pick("تغيير طريقة الدفع", "Change payment method")}
                      className="px-2 py-1 rounded-lg bg-muted hover:bg-muted/80 border border-border/70 text-[11px] font-bold text-foreground cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/30 disabled:opacity-50"
                    >
                      {Object.entries(effectivePaymentMap).map(([key, meta]) => (
                        <option key={key} value={key}>
                          {meta.icon} {pick(meta.ar, meta.en)}
                        </option>
                      ))}
                      {!effectivePaymentMap[ord.paymentMethod] && ord.paymentMethod && (
                        <option value={ord.paymentMethod}>
                          {ord.paymentMethodLabel || ord.paymentMethod}
                        </option>
                      )}
                    </select>
                  )}
                </Td>

                {/* Total Net */}
                <Td className="num">
                  <span className="font-black text-sm text-[#16A34A] dark:text-emerald-400 font-mono">
                    {money(Number(ord.total) || 0)}
                  </span>
                </Td>

                {/* Date & Time */}
                <Td>
                  {(() => {
                    const dtStr = formatOrderDateTimeEnglish(ord.createdAt || ord.formattedDate);
                    const [dPart, tPart] = dtStr.includes(",")
                      ? dtStr.split(",").map((s) => s.trim())
                      : [dtStr, ""];
                    return (
                      <div className="flex flex-col font-mono text-start leading-tight" dir="ltr">
                        <span className="font-semibold text-foreground text-[11px] whitespace-nowrap">
                          {dPart}
                        </span>
                        {tPart && (
                          <span className="text-[10px] text-muted-foreground font-medium whitespace-nowrap mt-0.5">
                            {tPart}
                          </span>
                        )}
                      </div>
                    );
                  })()}
                </Td>

                {/* Actions: Thermal Receipt & Details */}
                <Td>
                  <div className="flex items-center gap-1.5">
                    {/* Thermal Receipt Preview */}
                    <button
                      type="button"
                      onClick={() => setActiveReceiptOrder(ord)}
                      className="p-1.5 rounded-lg bg-primary/10 hover:bg-primary/20 text-primary transition-colors cursor-pointer"
                      title={pick("معاينة وطباعة الإيصال الحراري 80mm", "Preview & Print Thermal Receipt")}
                    >
                      <Receipt className="w-4 h-4" />
                    </button>

                    {/* Details modal */}
                    <button
                      type="button"
                      onClick={() => setActiveDetailsOrder(ord)}
                      className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                      title={pick("عرض تفاصيل الفاتورة وبنودها", "View invoice breakdown")}
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                  </div>
                </Td>
              </tr>
            );
          })}
        </DataTable>
        </div>

        <TablePagination
          currentPage={posPage}
          totalItems={filteredOrders.length}
          pageSize={ordersPageSize}
          onPageChange={setPosPage}
          itemLabel={{ ar: "طلب نقاط بيع", en: "POS Orders" }}
        />

        {filteredOrders.length === 0 && (
          <div className="p-8 text-center text-muted-foreground space-y-2">
            <Store className="w-12 h-12 mx-auto stroke-[1.2] opacity-40 mb-1" />
            <h4 className="font-bold text-sm text-foreground">
              {pick("لا توجد طلبات نقاط بيع مطابقة للبحث", "No POS orders matching filters")}
            </h4>
            <p className="text-xs">
              {pick(
                "أي طلب يتم إتمامه من شاشة الكاشير سيظهر هنا فوراً وبشكل لحظي.",
                "Orders processed on the POS terminal will appear here in real-time."
              )}
            </p>
          </div>
        )}
      </Panel>

      {/* ========================================================================= */}
      {/* 4. MODAL: THERMAL RECEIPT 80MM (WITH OFFICIAL LOGO & REAL QR CODE) */}
      {/* ========================================================================= */}
      {activeReceiptOrder && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-card rounded-3xl border border-border/80 shadow-2xl w-full max-w-sm overflow-hidden flex flex-col max-h-[90vh]">
            <div className="bg-primary text-primary-foreground p-3.5 flex items-center justify-between print:hidden">
              <div className="flex items-center gap-2">
                <Printer className="w-4 h-4" />
                <h3 className="font-bold text-xs">
                  {pick("معاينة الفاتورة الحرارية (80mm)", "Thermal Receipt Preview")}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveReceiptOrder(null)}
                className="hover:opacity-80 p-1"
              >
                ✕
              </button>
            </div>

            {/* Authentic 80mm Xprinter Receipt Content */}
            <div id="printable-receipt" className="flex-1 overflow-y-auto p-3.5 font-sans font-bold text-black bg-white select-text space-y-2.5 text-xs leading-relaxed">
              {/* Receipt Header with Official Logo */}
              <div className="text-center space-y-1.5 border-b border-dashed border-zinc-400 pb-3">
                {settings.logoUrl && (
                  <div className="flex justify-center mb-1">
                    <img
                      src={settings.logoUrl}
                      alt={lang === "ar" ? settings.nameAr : settings.nameEn}
                      className="h-12 w-auto max-w-[160px] object-contain"
                    />
                  </div>
                )}
                <h2 className="text-base font-black tracking-tight font-sans">
                  {settings.nameAr || "شركة وزير الحلو للحلويات والمواد الغذائية"}
                </h2>
                <p className="text-[11px] font-sans font-bold">
                  {settings.nameEn || "Wazeer El-Helw Pastry & Desserts"}
                </p>
                <p className="text-[10px]">{safePickBranchName(activeReceiptOrder.branchName, lang, activeReceiptOrder.branchId, dbBranches)}</p>
                <p className="text-[10px] font-mono">
                  Tel: {BRANCH_NAMES_MAP[activeReceiptOrder.branchId]?.phone || settings.phone || "+20 100 112 0000"}
                </p>
                <p className="text-[9px] text-zinc-700">
                  ب.ض: {settings.taxNumber || "492-810-332"} • س.ت: {settings.commercialRegister || "89412"}
                </p>
              </div>

              {/* Order Meta */}
              <div className="text-[10px] space-y-0.5 border-b border-dashed border-zinc-400 pb-2">
                <div className="flex justify-between">
                  <span>رقم الفاتورة:</span>
                  <span className="font-bold">{activeReceiptOrder.orderNumber}</span>
                </div>
                <div className="flex justify-between items-start">
                  <span>التاريخ والوقت:</span>
                  {(() => {
                    const dtStr = formatOrderDateTimeEnglish(activeReceiptOrder.createdAt || activeReceiptOrder.formattedDate);
                    const [dPart, tPart] = dtStr.includes(",")
                      ? dtStr.split(",").map((s) => s.trim())
                      : [dtStr, ""];
                    return (
                      <div className="font-mono text-end" dir="ltr">
                        <span className="font-semibold block">{dPart}</span>
                        {tPart && <span className="text-zinc-600 text-[9px] block">{tPart}</span>}
                      </div>
                    );
                  })()}
                </div>
                <div className="flex justify-between">
                  <span>الكاشير:</span>
                  <span>{activeReceiptOrder.cashierName}</span>
                </div>
                <div className="flex justify-between">
                  <span>العميل:</span>
                  <span>{activeReceiptOrder.customerName}</span>
                </div>
                <div className="flex justify-between">
                  <span>نوع الطلب:</span>
                  <span className="font-bold uppercase">{activeReceiptOrder.orderType}</span>
                </div>
                {activeReceiptOrder.orderPlatform !== "direct" && (
                  <div className="border-t border-dashed border-zinc-400 pt-1 mt-1 space-y-0.5">
                    <div className="flex justify-between font-bold">
                      <span>منصة الطلب:</span>
                      <span className="text-black">{activeReceiptOrder.orderPlatformName || activeReceiptOrder.orderPlatform}</span>
                    </div>
                    {activeReceiptOrder.orderRefNumber && (
                      <div className="flex justify-between font-black bg-zinc-200 px-1.5 py-0.5 rounded text-black text-xs">
                        <span>مرجع الطلب (Ref #):</span>
                        <span className="font-mono">{activeReceiptOrder.orderRefNumber}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Items Table with exact aligned columns */}
              <div className="space-y-1.5 border-b border-dashed border-zinc-400 pb-3">
                <div className="flex items-center justify-between text-[10px] font-bold border-b border-zinc-300 pb-1">
                  <span className="flex-1 text-start">الصنف</span>
                  <span className="w-10 text-center shrink-0">الكمية</span>
                  <span className="w-14 text-center shrink-0">الضريبة</span>
                  <span className="w-16 text-end shrink-0">الإجمالي</span>
                </div>

                {(activeReceiptOrder.items || []).map((item) => {
                  const lineTotal = Number(item.totalPrice) || 0;
                  const orderVat = Number(activeReceiptOrder.vatAmount) || 0;
                  const orderSub = Number(activeReceiptOrder.subtotal) || 0;
                  const rowTax = orderVat > 0 && orderSub > 0 ? (lineTotal / orderSub) * orderVat : 0;
                  return (
                    <div key={item.id} className="flex items-center justify-between text-[10px]">
                      <span className="flex-1 text-start truncate pe-2 font-sans font-bold">
                        {safePickItemName(item.name, lang)}
                      </span>
                      <span className="w-10 text-center font-mono shrink-0">
                        {item.quantity}
                      </span>
                      <span className="w-14 text-center font-mono shrink-0">
                        {rowTax.toFixed(2)}
                      </span>
                      <span className="w-16 text-end font-bold font-mono shrink-0">
                        {lineTotal.toFixed(2)}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Totals Breakdown */}
              <div className="space-y-1 text-[11px] border-b border-dashed border-zinc-400 pb-3">
                <div className="flex justify-between">
                  <span>المجموع الفرعي:</span>
                  <span>{(Number(activeReceiptOrder.subtotal) || 0).toFixed(2)} ج.م</span>
                </div>
                {activeReceiptOrder.discountAmount > 0 && (
                  <div className="flex justify-between font-bold">
                    <span>الخصم:</span>
                    <span>-{(Number(activeReceiptOrder.discountAmount) || 0).toFixed(2)} ج.م</span>
                  </div>
                )}
                {activeReceiptOrder.vatAmount > 0 && (
                  <div className="flex justify-between">
                    <span>ضريبة القيمة المضافة (14%):</span>
                    <span>+{(Number(activeReceiptOrder.vatAmount) || 0).toFixed(2)} ج.م</span>
                  </div>
                )}
                {activeReceiptOrder.deliveryFee > 0 && (
                  <div className="flex justify-between">
                    <span>خدمة التوصيل:</span>
                    <span>+{(Number(activeReceiptOrder.deliveryFee) || 0).toFixed(2)} ج.م</span>
                  </div>
                )}
                <div className="flex justify-between text-sm font-black pt-1 border-t border-zinc-400">
                  <span>الصافي الإجمالي:</span>
                  <span>{(Number(activeReceiptOrder.total) || 0).toFixed(2)} ج.م</span>
                </div>
              </div>

              {/* Payment Details */}
              <div className="text-[10px] space-y-0.5 border-b border-dashed border-zinc-400 pb-2">
                <div className="flex justify-between">
                  <span>طريقة الدفع:</span>
                  <span className="font-bold uppercase">
                    {activeReceiptOrder.paymentMethodLabel || activeReceiptOrder.paymentMethod}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>المدفوع:</span>
                  <span>{(Number(activeReceiptOrder.tenderAmount) || 0).toFixed(2)} ج.م</span>
                </div>
                <div className="flex justify-between font-bold">
                  <span>المتبقي:</span>
                  <span>{(Number(activeReceiptOrder.changeAmount) || 0).toFixed(2)} ج.م</span>
                </div>
              </div>

              {/* ZATCA / ETA Real Scannable QR Code & Footer */}
              <div className="text-center pt-2 space-y-2">
                <div className="flex justify-center">
                  <div className="p-2 border border-zinc-400 rounded-xl inline-block bg-white shadow-2xs">
                    <RealQrCode
                      value={`مصلحة الضرائب المصرية | الفاتورة الإلكترونية\nالمورد: ${settings.nameAr || "شركة وزير الحلو للحلويات والمواد الغذائية"}\nرقم التسجيل: 492-810-332\nفاتورة: ${activeReceiptOrder.orderNumber}\nالتاريخ: ${formatOrderDateTimeEnglish(activeReceiptOrder.createdAt || activeReceiptOrder.formattedDate)}\nالإجمالي: ${(Number(activeReceiptOrder.total) || 0).toFixed(2)} ج.م\nالضريبة: ${(Number(activeReceiptOrder.vatAmount) || 0).toFixed(2)} ج.م\nالفرع: ${safePickBranchName(activeReceiptOrder.branchName, lang, activeReceiptOrder.branchId, dbBranches)}`}
                      size={110}
                      level="M"
                      bordered={false}
                      title={`فاتورة ضريبية إلكترونية معتمدة ${activeReceiptOrder.orderNumber}`}
                    />
                  </div>
                </div>
                <div className="space-y-0.5">
                  <p className="text-[10px] font-sans font-black">
                    شكراً لزيارتكم — وزير الحلو أصل الطعم الملكي!
                  </p>
                  <p className="text-[9px] text-zinc-600 font-mono">
                    *** فاتورة ضريبية إلكترونية معتمدة (ETA E-Receipt) ***
                  </p>
                  <p className="text-[8px] text-zinc-400 font-mono">
                    امسح الرمز للتحقق من صحة الفاتورة الضريبية
                  </p>
                </div>
              </div>
            </div>

            {/* Modal Actions */}
            <div className="p-3 bg-muted/30 border-t border-border/70 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="flex-1 py-2 rounded-xl bg-primary text-primary-foreground font-black text-xs flex items-center justify-center gap-1.5 shadow-sm hover:opacity-95 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>{pick("طباعة الإيصال", "Print Receipt")}</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveReceiptOrder(null)}
                className="py-2 px-4 rounded-xl border border-border/70 bg-card hover:bg-muted text-xs font-bold cursor-pointer"
              >
                {pick("إغلاق", "Close")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 5. MODAL: ITEMIZED ORDER DETAILS */}
      {/* ========================================================================= */}
      {activeDetailsOrder && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-card rounded-3xl border border-border/80 shadow-2xl w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95">
            <div className="bg-primary text-primary-foreground p-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Store className="w-4 h-4" />
                <h3 className="font-bold text-sm">
                  {pick("تفاصيل طلب نقطة البيع", "POS Order Details")} — {activeDetailsOrder.orderNumber}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveDetailsOrder(null)}
                className="hover:opacity-80 p-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-4 space-y-4 max-h-[80vh] overflow-y-auto">
              {/* Meta Grid */}
              <div className="grid grid-cols-2 gap-3 p-3 rounded-2xl bg-muted/30 border border-border/60 text-xs">
                <div>
                  <span className="text-[10px] text-muted-foreground font-bold block">{pick("الفرع", "Branch")}:</span>
                  <span className="font-bold text-foreground">📍 {safePickBranchName(activeDetailsOrder.branchName, lang, activeDetailsOrder.branchId, dbBranches)}</span>
                </div>
                <div>
                  <span className="text-[10px] text-muted-foreground font-bold block">{pick("الكاشير", "Cashier")}:</span>
                  <span className="font-bold text-foreground">👨‍🍳 {activeDetailsOrder.cashierName}</span>
                </div>
                <div>
                  <span className="text-[10px] text-muted-foreground font-bold block">{pick("العميل", "Customer")}:</span>
                  <span className="font-bold text-foreground">👤 {activeDetailsOrder.customerName}</span>
                </div>
                <div>
                  <span className="text-[10px] text-muted-foreground font-bold block">{pick("طريقة السداد", "Payment")}:</span>
                  <span className="font-bold text-foreground">{activeDetailsOrder.paymentMethodLabel}</span>
                </div>
              </div>

              {/* Items List */}
              <div className="space-y-2">
                <h4 className="text-xs font-black text-foreground">
                  {pick("قائمة أصناف الفاتورة", "Ordered Items")} ({(activeDetailsOrder.items || []).length})
                </h4>
                <div className="space-y-1.5">
                  {(activeDetailsOrder.items || []).map((it) => (
                    <div
                      key={it.id}
                      className="p-2.5 rounded-xl border border-border/70 bg-card flex items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <span className="font-black text-foreground block">
                          {safePickItemName(it.name, lang)}
                        </span>
                        <span className="text-[10px] text-muted-foreground font-mono">
                          {money(Number(it.unitPrice) || 0)} × {it.quantity || 1}
                        </span>
                      </div>
                      <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                        {money(Number(it.totalPrice) || 0)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Totals Summary */}
              <div className="p-3 rounded-2xl bg-muted/40 space-y-1 text-xs border border-border/60">
                <div className="flex justify-between text-muted-foreground">
                  <span>{pick("المجموع الفرعي", "Subtotal")}:</span>
                  <span className="font-mono">{money(Number(activeDetailsOrder.subtotal) || 0)}</span>
                </div>
                {(activeDetailsOrder.discountAmount || 0) > 0 && (
                  <div className="flex justify-between text-rose-600 font-bold">
                    <span>{pick("الخصم", "Discount")}:</span>
                    <span className="font-mono">-{money(Number(activeDetailsOrder.discountAmount) || 0)}</span>
                  </div>
                )}
                {(activeDetailsOrder.vatAmount || 0) > 0 && (
                  <div className="flex justify-between text-muted-foreground">
                    <span>{pick("ضريبة القيمة المضافة (14%)", "VAT (14%)")}:</span>
                    <span className="font-mono">+{money(Number(activeDetailsOrder.vatAmount) || 0)}</span>
                  </div>
                )}
                <div className="flex justify-between font-black text-sm text-foreground pt-1 border-t border-border">
                  <span>{pick("الإجمالي الصافي", "Total Net")}:</span>
                  <span className="font-mono text-emerald-600 dark:text-emerald-400">
                    {money(Number(activeDetailsOrder.total) || 0)}
                  </span>
                </div>
              </div>
            </div>

            <div className="p-3 bg-muted/30 border-t border-border/70 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setActiveReceiptOrder(activeDetailsOrder);
                  setActiveDetailsOrder(null);
                }}
                className="py-2 px-3 rounded-xl bg-primary text-primary-foreground font-bold text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Receipt className="w-3.5 h-3.5" />
                <span>{pick("معاينة الإيصال الحراري", "Thermal Receipt")}</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveDetailsOrder(null)}
                className="py-2 px-4 rounded-xl border border-border/70 bg-card hover:bg-muted text-xs font-bold cursor-pointer"
              >
                {pick("إغلاق", "Close")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function AdminPosOrdersView() {
  return (
    <PosErrorBoundary>
      <AdminPosOrdersInner />
    </PosErrorBoundary>
  );
}
