import { useMemo, useRef, useState } from "react";
import {
  X,
  Phone,
  MessageCircle,
  MapPin,
  Store,
  Edit3,
  XCircle,
  RotateCcw,
  CheckCircle2,
  Clock,
  CreditCard,
  Coins,
  Send,
  Package,
  Truck,
  Calendar,
  Headphones,
  FileText,
  User,
  Copy,
  Check,
  Search,
  Bell,
  AlertTriangle,
  Info,
  Calculator,
  StickyNote,
  Home,
  ChevronLeft,
  ChevronRight,
  Settings2,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { Btn } from "@/components/kit";
import {
  useCallCenterPaymentMethods,
  type CallCenterOrder,
  type CallCenterOrderStatus,
} from "@/lib/call-center-store";
import { getStatusMeta } from "./CallCenterDashboardTab";
import { toast } from "sonner";

interface Props {
  asPage?: boolean;
  order: CallCenterOrder;
  allOrders?: CallCenterOrder[];
  onSelectOrder?: (order: CallCenterOrder) => void;
  initialAction?: "cancelled" | "returned" | null;
  onClose: () => void;
  onEdit: (order: CallCenterOrder) => void;
  onChangeStatus: (
    order: CallCenterOrder,
    status: CallCenterOrderStatus,
    reason?: string
  ) => Promise<void>;
  onMarkCashed: (order: CallCenterOrder) => Promise<void>;
}

const TIMELINE_STEPS: { id: CallCenterOrderStatus; ar: string; en: string }[] = [
  { id: "new", ar: "تم الإرسال للفرع", en: "Sent to Branch" },
  { id: "preparing", ar: "قيد التجهيز", en: "Preparing" },
  { id: "out_for_delivery", ar: "خرج مع الطيار", en: "Out for Delivery" },
  { id: "delivered", ar: "تم التسليم", en: "Delivered" },
  { id: "returned", ar: "مرتجع", en: "Returned" },
  { id: "cancelled", ar: "ملغي", en: "Cancelled" },
];

const PAYMENT_LABELS: Record<string, { ar: string; en: string }> = {
  cod: { ar: "الدفع عند الاستلام (COD)", en: "Cash on Delivery (COD)" },
  cash: { ar: "كاش — الدفع عند الاستلام", en: "Cash on Delivery" },
  visa: { ar: "دفع إلكتروني (فيزا / ماستر)", en: "Card (Visa / Master)" },
  card: { ar: "دفع إلكتروني (فيزا / ماستر)", en: "Card (Visa / Master)" },
  bank_transfer: { ar: "تحويل بنكي", en: "Bank Transfer" },
  wallet: { ar: "محفظة إلكترونية", en: "E-Wallet" },
};

const LOG_TYPE_BADGE: Record<
  string,
  { ar: string; en: string; cls: string }
> = {
  create: {
    ar: "إنشاء",
    en: "Created",
    cls: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/25",
  },
  edit: {
    ar: "تعديل",
    en: "Edited",
    cls: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/25",
  },
  status: {
    ar: "تحديث حالة",
    en: "Status",
    cls: "bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-500/25",
  },
  cash: {
    ar: "تحصيل",
    en: "Cashed",
    cls: "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/25",
  },
  cancel: {
    ar: "إلغاء",
    en: "Cancelled",
    cls: "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/25",
  },
  return: {
    ar: "مرتجع",
    en: "Returned",
    cls: "bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/25",
  },
};

export function CallCenterOrderDetailsModal({
  asPage = false,
  order,
  allOrders = [],
  onSelectOrder,
  initialAction = null,
  onClose,
  onEdit,
  onChangeStatus,
  onMarkCashed,
}: Props) {
  const { pick, money, n, lang } = useI18n();
  const { getPaymentLabel } = useCallCenterPaymentMethods();
  const [actionType, setActionType] = useState<"cancelled" | "returned">(
    initialAction || "cancelled"
  );
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [orderSearch, setOrderSearch] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const reasonTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  const stMeta = getStatusMeta(order.status);
  const currentStepIdx =
    order.status === "new" || order.status === "accepted"
      ? 0
      : order.status === "preparing"
        ? 1
        : order.status === "out_for_delivery"
          ? 2
          : order.status === "delivered"
            ? 3
            : -1;

  const formatShortDateTime = (iso?: string) => {
    if (!iso) return "";
    const d = new Date(iso);
    if (isNaN(d.getTime())) return "";
    return d.toLocaleString("en-US", {
      timeZone: "Africa/Cairo",
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
  };

  const formatFullDateTime = (iso?: string) => {
    if (!iso) return "";
    const d = new Date(iso);
    if (isNaN(d.getTime())) return "";
    return d.toLocaleString("en-US", {
      timeZone: "Africa/Cairo",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
  };

  // Resolve timestamps for each timeline step from editHistory
  const stepTimestamps = useMemo(() => {
    const map: Partial<Record<CallCenterOrderStatus, string>> = {
      new: order.createdAt,
    };
    for (const log of order.editHistory || []) {
      const txt = (log.details || "").toLowerCase();
      if (log.type === "create" && !map.new) map.new = log.at;
      if (txt.includes("تجهيز") || txt.includes("prepar")) map.preparing = log.at;
      if (txt.includes("طيار") || txt.includes("delivery") || txt.includes("out_for_delivery"))
        map.out_for_delivery = log.at;
      if (txt.includes("تم التسليم") || txt.includes("deliver")) map.delivered = log.at;
      if (log.type === "return" || txt.includes("مرتجع") || txt.includes("return"))
        map.returned = log.at;
      if (log.type === "cancel" || txt.includes("إلغاء") || txt.includes("ملغ") || txt.includes("cancel"))
        map.cancelled = log.at;
    }
    if (order.status === "delivered" && !map.delivered) map.delivered = order.updatedAt;
    if (order.status === "out_for_delivery" && !map.out_for_delivery)
      map.out_for_delivery = order.updatedAt;
    if (order.status === "preparing" && !map.preparing) map.preparing = order.updatedAt;
    if (order.status === "returned" && !map.returned) map.returned = order.updatedAt;
    if (order.status === "cancelled" && !map.cancelled) map.cancelled = order.updatedAt;
    return map;
  }, [order]);

  // Quick order switcher matches
  const searchResults = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    if (!q || allOrders.length === 0) return [];
    return allOrders
      .filter(
        (o) =>
          o.orderNumber.toLowerCase().includes(q) ||
          o.customerName.toLowerCase().includes(q) ||
          o.phonePrimary.toLowerCase().includes(q) ||
          (o.phoneSecondary || "").toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [allOrders, orderSearch]);

  // Live notifications derived from order state & history
  const orderNotifications = useMemo(() => {
    const list: {
      tone: "success" | "warning" | "info" | "danger";
      title: string;
      time: string;
    }[] = [];

    if (order.status === "delivered") {
      list.push({
        tone: "success",
        title: pick("تم تسليم الأوردر للعميل بنجاح", "Order delivered to customer successfully"),
        time: formatShortDateTime(stepTimestamps.delivered || order.updatedAt),
      });
    } else if (order.status === "cancelled") {
      list.push({
        tone: "danger",
        title: pick(
          `تم إلغاء الأوردر${order.cancelReason ? `: ${order.cancelReason}` : ""}`,
          `Order cancelled${order.cancelReason ? `: ${order.cancelReason}` : ""}`
        ),
        time: formatShortDateTime(stepTimestamps.cancelled || order.updatedAt),
      });
    } else if (order.status === "returned") {
      list.push({
        tone: "warning",
        title: pick(
          `تم تسجيل مرتجع${order.returnReason ? `: ${order.returnReason}` : ""}`,
          `Order returned${order.returnReason ? `: ${order.returnReason}` : ""}`
        ),
        time: formatShortDateTime(stepTimestamps.returned || order.updatedAt),
      });
    }

    const ageMinutes = Math.floor((Date.now() - new Date(order.createdAt).getTime()) / 60000);
    if (
      ageMinutes >= 30 &&
      (order.status === "new" || order.status === "accepted" || order.status === "preparing")
    ) {
      list.push({
        tone: "warning",
        title: pick(
          `مرور أكثر من ${n(ageMinutes)} دقيقة على التجهيز`,
          `Over ${n(ageMinutes)} min since creation`
        ),
        time: formatShortDateTime(order.updatedAt),
      });
    }

    if (order.isCashed) {
      list.push({
        tone: "success",
        title: pick("تم تكييش وتحصيل مبلغ الأوردر", "Order payment cashed & settled"),
        time: formatShortDateTime(order.cashedAt || order.updatedAt),
      });
    }

    list.push({
      tone: "info",
      title: pick(
        `تم الإرسال إلى ${order.branchNameAr}`,
        `Sent to ${order.branchNameEn}`
      ),
      time: formatShortDateTime(order.createdAt),
    });

    return list;
  }, [order, stepTimestamps, lang]);

  const customerCode = order.customerId
    ? `CL-${order.customerId.slice(0, 6).toUpperCase()}`
    : `CL-${order.phonePrimary.slice(-5)}`;

  const handleCopyCustomerCode = () => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(customerCode);
      setCopiedCode(true);
      toast.success(pick("تم نسخ رقم العميل", "Customer ID copied"));
      setTimeout(() => setCopiedCode(false), 1500);
    }
  };

  const focusReasonBox = (mode: "cancelled" | "returned") => {
    setActionType(mode);
    setTimeout(() => {
      reasonTextareaRef.current?.focus();
    }, 50);
  };

  const handleSaveCancelReturn = async () => {
    if (!reason.trim()) return;
    setSubmitting(true);
    try {
      await onChangeStatus(order, actionType, reason.trim());
      setReason("");
    } finally {
      setSubmitting(false);
    }
  };

  const payMeta = getPaymentLabel(order.paymentMethod);

  const netDelivery = Math.max(0, (order.deliveryFee || 0) - (order.deliveryDiscount || 0));
  const totalDiscounts = (order.discountAmount || 0) + (order.deliveryDiscount || 0);
  const sortedHistory = useMemo(
    () =>
      [...(order.editHistory || [])].sort(
        (a, b) => new Date(b.at).getTime() - new Date(a.at).getTime()
      ),
    [order.editHistory]
  );

  const BreadcrumbArrow = lang === "ar" ? ChevronLeft : ChevronRight;

  const content = (
    <div
      className={
        asPage
          ? "w-full space-y-4"
          : "w-full max-w-7xl rounded-2xl border border-border bg-background shadow-2xl overflow-hidden my-auto max-h-[94vh] flex flex-col p-4 space-y-4"
      }
    >
      {/* Top Breadcrumb + Quick Order Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1 hover:text-primary transition-colors cursor-pointer"
            >
              <Home className="w-3.5 h-3.5" />
              <span>{pick("الطلبات", "Orders")}</span>
            </button>
            <BreadcrumbArrow className="w-3.5 h-3.5 opacity-60" />
            <span className="text-foreground font-bold">
              {pick("تفاصيل الأوردر", "Order Details")}
            </span>
          </div>
          <h2 className="text-xl font-black text-foreground tracking-tight">
            {pick("تفاصيل الأوردر", "Order Details")}
          </h2>
        </div>

        <div className="flex items-center gap-2 flex-1 sm:flex-initial justify-end">
          {allOrders.length > 0 && onSelectOrder && (
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 text-muted-foreground absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={orderSearch}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
                onChange={(e) => setOrderSearch(e.target.value)}
                placeholder={pick(
                  "بحث برقم الأوردر أو رقم الهاتف أو اسم العميل...",
                  "Search by order #, phone, or customer..."
                )}
                className="w-full rounded-xl border border-border bg-card ps-9 pe-3 py-2 text-xs font-medium outline-none focus:ring-2 focus:ring-primary/30"
              />
              {searchFocused && searchResults.length > 0 && (
                <div className="absolute z-40 mt-1 inset-x-0 rounded-xl border border-border bg-popover shadow-xl overflow-hidden divide-y divide-border/50">
                  {searchResults.map((cand) => {
                    const cMeta = getStatusMeta(cand.status);
                    return (
                      <button
                        key={cand.id}
                        type="button"
                        onMouseDown={() => {
                          onSelectOrder(cand);
                          setOrderSearch("");
                          setSearchFocused(false);
                        }}
                        className="w-full flex items-center justify-between gap-2 px-3 py-2 text-xs hover:bg-muted/60 text-start cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="font-mono font-black text-primary">
                            #{cand.orderNumber}
                          </div>
                          <div className="text-[11px] text-muted-foreground truncate">
                            {cand.customerName} • {cand.phonePrimary}
                          </div>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${cMeta.cls}`}
                        >
                          {pick(cMeta.ar, cMeta.en)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            className="px-3 py-2 rounded-xl border border-border bg-card hover:bg-muted text-xs font-bold text-foreground cursor-pointer inline-flex items-center gap-1.5 shrink-0"
          >
            <X className="w-3.5 h-3.5" />
            <span>{asPage ? pick("رجوع للطلبات", "Back") : pick("إغلاق", "Close")}</span>
          </button>
        </div>
      </div>

      {/* Top Metadata Strip (Matching Reference Mockup) */}
      <div className="rounded-2xl border border-border/80 bg-card px-5 py-4 shadow-xs">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 items-center">
          {/* Order Number */}
          <div className="flex items-start gap-2.5">
            <div className="size-9 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] text-muted-foreground font-semibold">
                {pick("رقم الأوردر", "Order Number")}
              </div>
              <div className="text-base font-black font-mono text-indigo-700 dark:text-indigo-300 truncate">
                {order.orderNumber}
              </div>
            </div>
          </div>

          {/* Created Date */}
          <div className="flex items-start gap-2.5">
            <div className="size-9 rounded-xl bg-slate-500/10 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0">
              <Calendar className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] text-muted-foreground font-semibold">
                {pick("تاريخ إنشاء الأوردر", "Created At")}
              </div>
              <div className="text-xs font-bold text-foreground truncate">
                {formatFullDateTime(order.createdAt)}
              </div>
            </div>
          </div>

          {/* Branch */}
          <div className="flex items-start gap-2.5">
            <div className="size-9 rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
              <Store className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] text-muted-foreground font-semibold">
                {pick("الفرع", "Branch")}
              </div>
              <div className="text-xs font-black text-foreground truncate">
                {pick(order.branchNameAr, order.branchNameEn)}
              </div>
            </div>
          </div>

          {/* Order Source */}
          <div className="flex items-start gap-2.5">
            <div className="size-9 rounded-xl bg-violet-500/10 text-violet-600 dark:text-violet-400 flex items-center justify-center shrink-0">
              <Headphones className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] text-muted-foreground font-semibold">
                {pick("مصدر الطلب", "Order Source")}
              </div>
              <div className="text-xs font-bold text-foreground">
                {pick("كول سنتر", "Call Center")}
              </div>
            </div>
          </div>

          {/* Status Pill */}
          <div className="flex flex-col sm:items-end gap-1 col-span-2 sm:col-span-1">
            <div className="text-[11px] text-muted-foreground font-semibold">
              {pick("حالة الأوردر", "Order Status")}
            </div>
            <span
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-black shadow-xs ${
                order.status === "delivered"
                  ? "bg-emerald-600 text-white"
                  : order.status === "cancelled"
                    ? "bg-rose-600 text-white"
                    : order.status === "returned"
                      ? "bg-purple-600 text-white"
                      : stMeta.cls
              }`}
            >
              {order.status === "delivered" && <Check className="w-3.5 h-3.5" />}
              {pick(stMeta.ar, stMeta.en)}
            </span>
          </div>
        </div>
      </div>

      {/* Horizontal Order Status Timeline */}
      <div className="rounded-2xl border border-border/80 bg-card p-4 sm:p-5 shadow-xs">
        <div className="text-xs font-black text-foreground mb-4">
          {pick("مسار حالة الأوردر (الخط الزمني)", "Order Status Timeline")}
        </div>
        <div className="flex items-start justify-between gap-1 overflow-x-auto pb-1">
          {TIMELINE_STEPS.map((step, idx) => {
            const isExceptionStep = step.id === "returned" || step.id === "cancelled";
            const isDone =
              (!isExceptionStep &&
                currentStepIdx >= idx &&
                order.status !== "cancelled" &&
                order.status !== "returned") ||
              (step.id === "returned" && order.status === "returned") ||
              (step.id === "cancelled" && order.status === "cancelled");
            const isCurrent =
              (!isExceptionStep && currentStepIdx === idx) ||
              (step.id === order.status);
            const circleCls =
              step.id === "cancelled" && isDone
                ? "bg-rose-600 text-white border-rose-600 ring-4 ring-rose-500/20"
                : step.id === "returned" && isDone
                  ? "bg-purple-600 text-white border-purple-600 ring-4 ring-purple-500/20"
                  : isDone
                    ? `bg-emerald-500 text-white border-emerald-500 shadow-sm ${
                        isCurrent ? "ring-4 ring-emerald-500/25" : ""
                      }`
                    : "bg-muted/70 text-muted-foreground border-border";
            const ts = isDone ? stepTimestamps[step.id] : undefined;
            const nextStepDone =
              !isExceptionStep &&
              idx < 3 &&
              currentStepIdx > idx &&
              order.status !== "cancelled" &&
              order.status !== "returned";

            return (
              <div
                key={step.id}
                className="flex items-start flex-1 min-w-[110px]"
              >
                <div className="flex flex-col items-center text-center gap-1.5 flex-1">
                  <div
                    className={`size-10 rounded-full flex items-center justify-center font-black border-2 transition-all ${circleCls}`}
                  >
                    {step.id === "new" ? (
                      <Send className="w-4 h-4" />
                    ) : step.id === "preparing" ? (
                      <Package className="w-4 h-4" />
                    ) : step.id === "out_for_delivery" ? (
                      <Truck className="w-4 h-4" />
                    ) : step.id === "delivered" ? (
                      <CheckCircle2 className="w-5 h-5" />
                    ) : step.id === "returned" ? (
                      <RotateCcw className="w-4 h-4" />
                    ) : (
                      <XCircle className="w-4 h-4" />
                    )}
                  </div>
                  <span
                    className={`text-xs font-black ${
                      isDone ? "text-foreground" : "text-muted-foreground"
                    }`}
                  >
                    {pick(step.ar, step.en)}
                  </span>
                  {ts && (
                    <span className="text-[10px] font-mono text-muted-foreground">
                      {formatShortDateTime(ts)}
                    </span>
                  )}
                </div>

                {idx < TIMELINE_STEPS.length - 1 && (
                  <div className="flex-1 pt-5 px-1">
                    <div
                      className={`h-1 w-full rounded-full ${
                        nextStepDone ? "bg-emerald-500" : "bg-muted"
                      }`}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Main 3-Column Layout (Matches Reference Mockup: Start=Customer/Delivery/Notes, Center=Products/Payment+Summary/AuditTable, End=Actions/CancelForm/Alerts) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Column 1 (Start / Right in RTL — 3 cols): Customer, Phones, Delivery, Notes */}
        <div className="lg:col-span-3 space-y-3.5 text-xs">
          {/* Customer Details */}
          <div className="rounded-2xl border border-border/80 bg-card p-4 space-y-3 shadow-xs">
            <h4 className="font-black text-foreground flex items-center gap-1.5 text-sm">
              <User className="w-4 h-4 text-indigo-600" />
              {pick("بيانات العميل", "Customer Details")}
            </h4>
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">{pick("اسم العميل", "Name")}</span>
                <span className="font-black text-foreground text-end">{order.customerName}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">{pick("رقم العميل", "Customer ID")}</span>
                <button
                  type="button"
                  onClick={handleCopyCustomerCode}
                  className="inline-flex items-center gap-1.5 font-mono font-bold text-foreground hover:text-primary cursor-pointer"
                  title={pick("نسخ رقم العميل", "Copy Customer ID")}
                >
                  <span>{customerCode}</span>
                  {copiedCode ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-muted-foreground" />
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Phone Numbers */}
          <div className="rounded-2xl border border-border/80 bg-card p-4 space-y-2.5 shadow-xs">
            <h4 className="font-black text-foreground flex items-center gap-1.5 text-sm">
              <Phone className="w-4 h-4 text-indigo-600" />
              {pick("أرقام الهاتف", "Phone Numbers")}
            </h4>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 rounded-xl bg-muted/40 px-2.5 py-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-bold shrink-0">
                    {pick("أساسي", "Primary")}
                  </span>
                  <span className="font-mono font-bold text-foreground truncate" dir="ltr">
                    {order.phonePrimary}
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <a
                    href={`tel:${order.phonePrimary}`}
                    className="size-7 rounded-lg bg-sky-600 text-white hover:bg-sky-700 flex items-center justify-center transition-colors"
                    title={pick("اتصال", "Call")}
                  >
                    <Phone className="w-3.5 h-3.5" />
                  </a>
                  <a
                    href={`https://wa.me/2${order.phonePrimary.replace(/^0/, "").replace(/\s+/g, "")}`}
                    target="_blank"
                    rel="noreferrer"
                    className="size-7 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 flex items-center justify-center transition-colors"
                    title={pick("واتساب", "WhatsApp")}
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>

              {order.phoneSecondary && (
                <div className="flex items-center justify-between gap-2 rounded-xl bg-muted/40 px-2.5 py-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-muted text-muted-foreground font-bold shrink-0">
                      {pick("إضافي", "Alt")}
                    </span>
                    <span className="font-mono font-bold text-foreground truncate" dir="ltr">
                      {order.phoneSecondary}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <a
                      href={`tel:${order.phoneSecondary}`}
                      className="size-7 rounded-lg bg-sky-600 text-white hover:bg-sky-700 flex items-center justify-center transition-colors"
                      title={pick("اتصال", "Call")}
                    >
                      <Phone className="w-3.5 h-3.5" />
                    </a>
                    <a
                      href={`https://wa.me/2${order.phoneSecondary.replace(/^0/, "").replace(/\s+/g, "")}`}
                      target="_blank"
                      rel="noreferrer"
                      className="size-7 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 flex items-center justify-center transition-colors"
                      title={pick("واتساب", "WhatsApp")}
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Delivery Details */}
          <div className="rounded-2xl border border-border/80 bg-card p-4 space-y-2.5 shadow-xs">
            <h4 className="font-black text-foreground flex items-center gap-1.5 text-sm">
              <MapPin className="w-4 h-4 text-indigo-600" />
              {pick("بيانات التوصيل", "Delivery Details")}
            </h4>
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-3">
                <span className="text-muted-foreground shrink-0">{pick("العنوان", "Address")}</span>
                <div className="font-bold text-foreground text-end">
                  <div>{order.address}</div>
                  {(order.building || order.floor || order.apartment) && (
                    <div className="text-[11px] font-medium text-muted-foreground mt-0.5">
                      {order.building && `${pick("عمارة", "Bldg")} ${order.building} `}
                      {order.floor && `• ${pick("دور", "Flr")} ${order.floor} `}
                      {order.apartment && `• ${pick("شقة", "Apt")} ${order.apartment}`}
                    </div>
                  )}
                  {order.landmark && (
                    <div className="text-[11px] font-medium text-muted-foreground">
                      {order.landmark}
                    </div>
                  )}
                </div>
              </div>
              <div className="flex items-center justify-between gap-2 pt-1 border-t border-border/50">
                <span className="text-muted-foreground">{pick("المنطقة", "Zone")}</span>
                <span className="font-bold text-foreground">
                  {order.zoneNameAr
                    ? pick(order.zoneNameAr, order.zoneNameEn || order.zoneNameAr)
                    : "—"}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 pt-1 border-t border-border/50">
                <span className="text-muted-foreground">{pick("الفرع", "Branch")}</span>
                <span className="font-bold text-foreground">
                  {pick(order.branchNameAr, order.branchNameEn)}
                </span>
              </div>
              {order.driverName && (
                <div className="flex items-center justify-between gap-2 pt-1 border-t border-border/50">
                  <span className="text-muted-foreground">{pick("الطيار / المندوب", "Driver")}</span>
                  <span className="font-black text-sky-700 dark:text-sky-300">
                    🛵 {order.driverName}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Order Notes */}
          <div className="rounded-2xl border border-border/80 bg-card p-4 space-y-2 shadow-xs">
            <h4 className="font-black text-foreground flex items-center gap-1.5 text-sm">
              <StickyNote className="w-4 h-4 text-indigo-600" />
              {pick("ملاحظات الأوردر", "Order Notes")}
            </h4>
            <div className="rounded-xl bg-muted/50 border border-border/60 p-3 text-xs text-foreground font-medium">
              {order.notes?.trim()
                ? order.notes
                : pick("لا توجد ملاحظات إضافية على هذا الأوردر.", "No additional notes on this order.")}
            </div>
          </div>
        </div>

        {/* Column 2 (Center — 6 cols): Products Table, Payment + Amounts Summary, Audit Log Table */}
        <div className="lg:col-span-6 space-y-3.5 text-xs">
          {/* Products Table */}
          <div className="rounded-2xl border border-border/80 bg-card p-4 space-y-3 shadow-xs">
            <h4 className="font-black text-foreground flex items-center gap-1.5 text-sm">
              <Package className="w-4 h-4 text-indigo-600" />
              {pick("المنتجات", "Products")}
            </h4>
            <div className="rounded-xl border border-border/60 overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-muted/50 text-muted-foreground border-b border-border/60">
                  <tr>
                    <th className="p-2.5 text-start font-bold">{pick("المنتج", "Product")}</th>
                    <th className="p-2.5 text-center font-bold">{pick("الكمية", "Qty")}</th>
                    <th className="p-2.5 text-center font-bold">{pick("سعر الوحدة", "Unit Price")}</th>
                    <th className="p-2.5 text-center font-bold">{pick("الخصم", "Discount")}</th>
                    <th className="p-2.5 text-end font-bold">{pick("الإجمالي", "Total")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {order.items.map((it) => (
                    <tr key={it.productId} className="hover:bg-muted/30 transition-colors">
                      <td className="p-2.5">
                        <div className="flex items-center gap-2.5">
                          <div className="size-9 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                            <Package className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="font-black text-foreground">
                              {lang === "ar" ? it.nameAr : it.nameEn}
                            </div>
                            {it.sku && (
                              <div className="text-[10px] font-mono text-muted-foreground">
                                {pick("كود:", "SKU:")} {it.sku}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="p-2.5 text-center">
                        <span className="inline-flex items-center justify-center min-w-[32px] px-2 py-1 rounded-lg border border-border bg-background font-mono font-black">
                          {n(it.qty)}
                        </span>
                      </td>
                      <td className="p-2.5 text-center font-mono font-bold">
                        {money(it.unitPrice)}
                      </td>
                      <td className="p-2.5 text-center font-mono text-rose-600 font-semibold">
                        {money(it.discount || 0)}
                      </td>
                      <td className="p-2.5 text-end font-mono font-black text-foreground">
                        {money(it.total)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Payment Details + Amounts Summary (2 cards side by side) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {/* Payment Details */}
            <div className="rounded-2xl border border-border/80 bg-card p-4 space-y-2.5 shadow-xs">
              <h4 className="font-black text-foreground flex items-center gap-1.5 text-sm">
                <CreditCard className="w-4 h-4 text-indigo-600" />
                {pick("بيانات الدفع", "Payment Details")}
              </h4>
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">{pick("طريقة الدفع", "Method")}</span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 font-bold text-[11px]">
                    {pick(payMeta.ar, payMeta.en)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">{pick("حالة الدفع", "Status")}</span>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg font-bold text-[11px] ${
                      order.isCashed
                        ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                        : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                    }`}
                  >
                    {order.isCashed
                      ? pick("✓ تم التحصيل", "✓ Collected")
                      : pick("بانتظار التحصيل", "Pending")}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">{pick("المبلغ المحصل", "Collected")}</span>
                  <span className="font-mono font-black text-foreground">
                    {money(order.isCashed ? order.totalAmount : 0)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">{pick("ملاحظات الدفع", "Payment Note")}</span>
                  <span className="font-medium text-muted-foreground">
                    {order.cashedBy
                      ? pick(`بواسطة ${order.cashedBy}`, `By ${order.cashedBy}`)
                      : "—"}
                  </span>
                </div>
              </div>
            </div>

            {/* Amounts Summary */}
            <div className="rounded-2xl border border-border/80 bg-card p-4 flex flex-col justify-between space-y-2.5 shadow-xs">
              <div className="space-y-2">
                <h4 className="font-black text-foreground flex items-center gap-1.5 text-sm">
                  <Calculator className="w-4 h-4 text-indigo-600" />
                  {pick("ملخص المبالغ", "Amounts Summary")}
                </h4>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">{pick("إجمالي المنتجات", "Items Subtotal")}</span>
                  <span className="font-mono font-bold text-foreground">{money(order.subtotal)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">{pick("إجمالي الخصومات", "Total Discounts")}</span>
                  <span className="font-mono font-bold text-rose-600">
                    {totalDiscounts > 0 ? `-${money(totalDiscounts)}` : money(0)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">{pick("مصاريف التوصيل", "Delivery Fee")}</span>
                  <span className="font-mono font-bold text-foreground">{money(netDelivery)}</span>
                </div>
              </div>

              <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/25 px-3 py-2.5 flex items-center justify-between">
                <span className="font-black text-emerald-800 dark:text-emerald-200 text-xs">
                  {pick("الإجمالي النهائي", "Grand Total")}
                </span>
                <span className="font-mono font-black text-base text-emerald-700 dark:text-emerald-300">
                  {money(order.totalAmount)}
                </span>
              </div>
            </div>
          </div>

          {/* Edit History / Audit Log Table (4 Columns Matching Mockup) */}
          <div className="rounded-2xl border border-border/80 bg-card p-4 space-y-3 shadow-xs">
            <h4 className="font-black text-foreground flex items-center gap-1.5 text-sm">
              <Clock className="w-4 h-4 text-indigo-600" />
              {pick("سجل التعديلات", "Edit History")}
            </h4>
            <div className="rounded-xl border border-border/60 overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-muted/50 text-muted-foreground border-b border-border/60">
                  <tr>
                    <th className="p-2 text-start font-bold">{pick("التاريخ والوقت", "Date & Time")}</th>
                    <th className="p-2 text-start font-bold">{pick("المستخدم", "User")}</th>
                    <th className="p-2 text-center font-bold">{pick("التعديل", "Action")}</th>
                    <th className="p-2 text-start font-bold">{pick("التفاصيل", "Details")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/40">
                  {sortedHistory.map((log, i) => {
                    const badge = LOG_TYPE_BADGE[log.type] || LOG_TYPE_BADGE.edit;
                    return (
                      <tr key={i} className="hover:bg-muted/30">
                        <td className="p-2 font-mono text-[11px] text-muted-foreground whitespace-nowrap">
                          {formatShortDateTime(log.at)}
                        </td>
                        <td className="p-2 font-bold text-foreground whitespace-nowrap">
                          {log.actor}
                        </td>
                        <td className="p-2 text-center whitespace-nowrap">
                          <span
                            className={`inline-flex px-2 py-0.5 rounded-md border text-[10px] font-bold ${badge.cls}`}
                          >
                            {pick(badge.ar, badge.en)}
                          </span>
                        </td>
                        <td className="p-2 text-foreground/90">{log.details}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Column 3 (End / Left in RTL — 3 cols): Order Actions, Cancel/Return Form, Notifications */}
        <div className="lg:col-span-3 space-y-3.5 text-xs">
          {/* Order Actions */}
          <div className="rounded-2xl border border-border/80 bg-card p-4 space-y-2 shadow-xs">
            <h4 className="font-black text-foreground flex items-center gap-1.5 text-sm mb-1">
              <Settings2 className="w-4 h-4 text-indigo-600" />
              {pick("إجراءات الأوردر", "Order Actions")}
            </h4>

            <button
              type="button"
              onClick={() => onEdit(order)}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-black py-2.5 px-3 text-xs transition-colors shadow-xs cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>{pick("تعديل الأوردر", "Edit Order")}</span>
            </button>

            <button
              type="button"
              onClick={() => focusReasonBox("cancelled")}
              className="w-full flex items-center justify-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 text-rose-700 dark:text-rose-300 font-black py-2 px-3 text-xs transition-colors cursor-pointer"
            >
              <XCircle className="w-3.5 h-3.5" />
              <span>{pick("إلغاء الأوردر", "Cancel Order")}</span>
            </button>

            <button
              type="button"
              onClick={() => focusReasonBox("returned")}
              className="w-full flex items-center justify-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-800 dark:text-amber-300 font-black py-2 px-3 text-xs transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{pick("تسجيل مرتجع", "Register Return")}</span>
            </button>

            {!order.isCashed &&
              order.status !== "cancelled" &&
              order.status !== "returned" && (
                <button
                  type="button"
                  onClick={() => onMarkCashed(order)}
                  className="w-full flex items-center justify-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-black py-2 px-3 text-xs transition-colors cursor-pointer"
                >
                  <Coins className="w-3.5 h-3.5" />
                  <span>{pick("تكييش وتحصيل الأوردر", "Mark Cashed")}</span>
                </button>
              )}

            {order.status !== "delivered" &&
              order.status !== "cancelled" &&
              order.status !== "returned" && (
                <Btn
                  variant="outline"
                  onClick={() => onChangeStatus(order, "delivered")}
                  className="w-full justify-center gap-1.5 text-xs"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  {pick("تأكيد التسليم", "Mark Delivered")}
                </Btn>
              )}
          </div>

          {/* Cancel / Return Reason Form (locked when order is completed/delivered) */}
          {order.status === "delivered" ? (
            <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-2 shadow-xs">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                {pick(
                  "الأوردر مكتمل (تم التسليم) — لا يمكن تغيير حالته أو إلغاؤه.",
                  "Order is completed (delivered) — status cannot be changed."
                )}
              </span>
            </div>
          ) : (
          <div className="rounded-2xl border border-border/80 bg-card p-4 space-y-2.5 shadow-xs">
            <h4 className="font-black text-foreground flex items-center gap-1.5 text-sm">
              <FileText className="w-4 h-4 text-slate-600 dark:text-slate-300" />
              {pick("تسجيل سبب الإلغاء / المرتجع", "Cancellation / Return Reason")}
            </h4>

            <div className="space-y-1">
              <label className="block text-[11px] font-bold text-foreground">
                {pick("نوع العملية", "Operation Type")} <span className="text-rose-600">*</span>
              </label>
              <select
                value={actionType}
                onChange={(e) => setActionType(e.target.value as "cancelled" | "returned")}
                className="w-full rounded-xl border border-border bg-background px-2.5 py-2 text-xs font-bold outline-none focus:ring-2 focus:ring-primary/30"
              >
                <option value="cancelled">{pick("إلغاء الأوردر", "Cancel Order")}</option>
                <option value="returned">
                  {pick("مرتجع — العميل لم يستلم", "Returned / Refused Delivery")}
                </option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-bold text-foreground">
                {pick("سبب الإلغاء / المرتجع", "Reason")} <span className="text-rose-600">*</span>
              </label>
              <textarea
                ref={reasonTextareaRef}
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={pick("اكتب السبب بوضوح...", "Write the reason clearly...")}
                className="w-full rounded-xl border border-border bg-background p-2.5 text-xs outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>

            <button
              type="button"
              disabled={submitting || !reason.trim()}
              onClick={handleSaveCancelReturn}
              className="w-full flex items-center justify-center gap-1.5 rounded-xl bg-slate-800 hover:bg-slate-900 dark:bg-indigo-600 dark:hover:bg-indigo-700 disabled:opacity-50 text-white font-black py-2.5 px-3 text-xs transition-colors cursor-pointer"
            >
              {actionType === "returned" ? (
                <RotateCcw className="w-3.5 h-3.5" />
              ) : (
                <Check className="w-3.5 h-3.5" />
              )}
              <span>{pick("حفظ", "Save")}</span>
            </button>
          </div>
          )}

          {/* Order Notifications Card */}
          <div className="rounded-2xl border border-border/80 bg-card p-4 space-y-2.5 shadow-xs">
            <h4 className="font-black text-foreground flex items-center gap-1.5 text-sm">
              <Bell className="w-4 h-4 text-indigo-600" />
              {pick("التنبيهات", "Notifications")}
            </h4>
            <div className="space-y-2">
              {orderNotifications.map((notif, idx) => {
                const cls =
                  notif.tone === "success"
                    ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-800 dark:text-emerald-200"
                    : notif.tone === "warning"
                      ? "bg-amber-500/10 border-amber-500/25 text-amber-800 dark:text-amber-200"
                      : notif.tone === "danger"
                        ? "bg-rose-500/10 border-rose-500/25 text-rose-800 dark:text-rose-200"
                        : "bg-sky-500/10 border-sky-500/25 text-sky-800 dark:text-sky-200";
                return (
                  <div
                    key={idx}
                    className={`rounded-xl border px-3 py-2 flex items-start gap-2 ${cls}`}
                  >
                    <div className="mt-0.5 shrink-0">
                      {notif.tone === "success" ? (
                        <CheckCircle2 className="w-4 h-4" />
                      ) : notif.tone === "warning" ? (
                        <AlertTriangle className="w-4 h-4" />
                      ) : notif.tone === "danger" ? (
                        <XCircle className="w-4 h-4" />
                      ) : (
                        <Info className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-[11px] leading-snug">{notif.title}</div>
                      {notif.time && (
                        <div className="text-[10px] opacity-75 font-mono mt-0.5">{notif.time}</div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  if (asPage) return content;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-5 overflow-y-auto">
      {content}
    </div>
  );
}
