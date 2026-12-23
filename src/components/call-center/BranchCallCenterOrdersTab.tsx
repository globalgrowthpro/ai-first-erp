import { useState, useMemo } from "react";
import {
  Headphones,
  Phone,
  MessageCircle,
  MapPin,
  CheckCircle2,
  ChefHat,
  Truck,
  Coins,
  Printer,
  Clock,
  Search,
  RefreshCw,
  Bell,
  XCircle,
  Edit3,
  ShoppingCart,
  User,
  CreditCard,
  ArrowUpDown,
  Filter,
  FileText,
  ExternalLink,
  PlusCircle,
  AlertTriangle,
  Check,
  X,
  Bike,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";
import {
  useCallCenterStore,
  useCallCenterPaymentMethods,
  useDeliveryDrivers,
  resolveDriverBranch,
  orderMatchesBranch,
  type CallCenterOrder,
  type CallCenterOrderStatus,
} from "@/lib/call-center-store";
import { useInventoryStore } from "@/lib/inventory-store";
import { getStatusMeta } from "./CallCenterDashboardTab";
import { toast } from "sonner";

interface Props {
  branchId: string;
  branchName: { ar: string; en: string };
  actorName: string;
  onEditOrder?: (order: CallCenterOrder) => void;
}

const PAYMENT_LABELS: Record<string, { ar: string; en: string }> = {
  cod: { ar: "الدفع عند الاستلام (كاش)", en: "Cash on Delivery (COD)" },
  cash: { ar: "الدفع عند الاستلام (كاش)", en: "Cash on Delivery" },
  visa: { ar: "دفع إلكتروني (فيزا / ماستر)", en: "Card (Visa / Master)" },
  card: { ar: "دفع إلكتروني (فيزا / ماستر)", en: "Card (Visa / Master)" },
  bank_transfer: { ar: "تحويل بنكي", en: "Bank Transfer" },
  wallet: { ar: "محفظة إلكترونية", en: "E-Wallet" },
};

export function BranchCallCenterOrdersTab({
  branchId,
  branchName,
  actorName,
  onEditOrder,
}: Props) {
  const { pick, money, n, lang } = useI18n();
  const { orders, refresh, updateOrderStatus, markOrderCashed } = useCallCenterStore();
  const { getPaymentLabel } = useCallCenterPaymentMethods();
  const { drivers } = useDeliveryDrivers();
  const { branches } = useInventoryStore();

  const [assignModalOrder, setAssignModalOrder] = useState<CallCenterOrder | null>(null);
  const [selectedDriverName, setSelectedDriverName] = useState("");
  const [customDriverName, setCustomDriverName] = useState("");

  const availableDrivers = useMemo(() => {
    const target = branchId.trim().toLowerCase();
    return drivers.filter((d) => {
      if (!d.isActive) return false;
      if (target === "all") return true;
      const resolved = resolveDriverBranch(d, branches);
      if (resolved) {
        if (resolved.id.toLowerCase() === target) return true;
        if ((resolved.code || "").toLowerCase() === target) return true;
      }
      return (d.branchId || "").trim().toLowerCase() === target;
    });
  }, [drivers, branchId, branches]);

  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [sortOrder, setSortOrder] = useState<"newest" | "oldest">("newest");
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [showCancelBox, setShowCancelBox] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [busyAction, setBusyAction] = useState(false);

  const branchOrders = useMemo(
    () =>
      orders.filter(
        (o) => orderMatchesBranch(o, branchId, branches) && o.status !== "draft"
      ),
    [orders, branchId, branches]
  );

  const counts = useMemo(() => {
    const map: Record<string, number> = {
      new: 0,
      accepted: 0,
      preparing: 0,
      out_for_delivery: 0,
      delivered: 0,
      cancelled: 0,
    };
    branchOrders.forEach((o) => {
      if (map[o.status] !== undefined) map[o.status] += 1;
    });
    return map;
  }, [branchOrders]);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = branchOrders.filter((o) => {
      if (statusFilter !== "all" && o.status !== statusFilter) return false;
      if (!q) return true;
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.phonePrimary.includes(q) ||
        (o.phoneSecondary || "").includes(q)
      );
    });
    return [...list].sort((a, b) => {
      const ta = new Date(a.createdAt).getTime();
      const tb = new Date(b.createdAt).getTime();
      return sortOrder === "newest" ? tb - ta : ta - tb;
    });
  }, [branchOrders, statusFilter, search, sortOrder]);

  const selectedOrder: CallCenterOrder | undefined = useMemo(() => {
    if (selectedOrderId) {
      const found = filteredOrders.find((o) => o.id === selectedOrderId);
      if (found) return found;
    }
    return filteredOrders[0];
  }, [filteredOrders, selectedOrderId]);

  const formatTimeOnly = (iso?: string) => {
    if (!iso) return "";
    const d = new Date(iso);
    if (isNaN(d.getTime())) return "";
    return d.toLocaleTimeString("en-US", {
      timeZone: "Africa/Cairo",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
  };

  const handleStageUpdate = async (ord: CallCenterOrder, next: CallCenterOrderStatus, driverName?: string) => {
    if (ord.status === "delivered") {
      toast.error(
        pick(
          "لا يمكن تغيير حالة أوردر مكتمل (تم التسليم)",
          "Cannot change status of a completed (delivered) order"
        )
      );
      return;
    }
    if (next === "out_for_delivery" && !driverName) {
      setAssignModalOrder(ord);
      setSelectedDriverName(ord.driverName || availableDrivers[0]?.name || "");
      setCustomDriverName("");
      return;
    }
    setBusyAction(true);
    try {
      await updateOrderStatus(ord.id, next, actorName, driverName ? { driverName } : undefined);
      toast.success(
        driverName
          ? pick(
              `تم تسليم الأوردر #${ord.orderNumber} للطيار ${driverName}`,
              `Order #${ord.orderNumber} dispatched with ${driverName}`
            )
          : pick(
              `تم تحديث حالة الأوردر #${ord.orderNumber}`,
              `Updated status for #${ord.orderNumber}`
            )
      );
    } finally {
      setBusyAction(false);
    }
  };

  const handleConfirmCancel = async (ord: CallCenterOrder) => {
    if (ord.status === "delivered") {
      toast.error(
        pick(
          "لا يمكن إلغاء أوردر مكتمل (تم التسليم)",
          "Cannot cancel a completed (delivered) order"
        )
      );
      return;
    }
    if (!cancelReason.trim()) return;
    setBusyAction(true);
    try {
      await updateOrderStatus(ord.id, "cancelled", actorName, { reason: cancelReason.trim() });
      toast.success(pick(`تم إلغاء الأوردر #${ord.orderNumber}`, `Order #${ord.orderNumber} cancelled`));
      setCancelReason("");
      setShowCancelBox(false);
    } finally {
      setBusyAction(false);
    }
  };

  const handleMarkCashed = async (ord: CallCenterOrder) => {
    setBusyAction(true);
    try {
      await markOrderCashed(ord.id, actorName);
      toast.success(pick(`تم تكييش الأوردر #${ord.orderNumber}`, `Order #${ord.orderNumber} cashed`));
    } finally {
      setBusyAction(false);
    }
  };

  const handlePrintSlip = (ord: CallCenterOrder) => {
    const win = window.open("", "_blank", "width=340,height=600");
    if (!win) return;
    const rowsHtml = ord.items
      .map(
        (it) =>
          `<tr><td>${lang === "ar" ? it.nameAr : it.nameEn}</td><td style="text-align:center">${it.qty}</td><td style="text-align:end">${it.total.toFixed(2)}</td></tr>`
      )
      .join("");
    win.document.write(`<!DOCTYPE html><html dir="rtl"><head><meta charset="utf-8"><title>#${ord.orderNumber}</title><style>body{font-family:Cairo,Tahoma,sans-serif;width:74mm;margin:0 auto;font-size:12px}table{width:100%;border-collapse:collapse}td,th{padding:4px 2px;border-bottom:1px dashed #ccc}</style></head><body>
      <h3 style="text-align:center;margin:4px 0">${branchName.ar}</h3>
      <p style="text-align:center;margin:2px 0"><strong>بون توصيل كول سنتر #${ord.orderNumber}</strong></p>
      <p style="margin:4px 0">العميل: <strong>${ord.customerName}</strong><br/>الهاتف: ${ord.phonePrimary}${ord.phoneSecondary ? " / " + ord.phoneSecondary : ""}<br/>العنوان: ${ord.address} ${ord.building ? "عمارة " + ord.building : ""} ${ord.floor ? "دور " + ord.floor : ""} ${ord.apartment ? "شقة " + ord.apartment : ""}</p>
      <table><thead><tr><th>الصنف</th><th>الكمية</th><th>الإجمالي</th></tr></thead><tbody>${rowsHtml}</tbody></table>
      <p style="margin:6px 0">التوصيل: ${Math.max(0, ord.deliveryFee - ord.deliveryDiscount).toFixed(2)} ج.م<br/><strong>الإجمالي المطلوب: ${ord.totalAmount.toFixed(2)} ج.م (${ord.paymentMethod})</strong></p>
      ${ord.driverName ? `<p>الطيار: <strong>${ord.driverName}</strong></p>` : ""}
      ${ord.notes ? `<p>ملاحظات: ${ord.notes}</p>` : ""}
    </body></html>`);
    win.document.close();
    win.focus();
    setTimeout(() => {
      win.print();
      win.close();
    }, 200);
  };

  const netDelivery = selectedOrder
    ? Math.max(0, (selectedOrder.deliveryFee || 0) - (selectedOrder.deliveryDiscount || 0))
    : 0;

  const payMeta = selectedOrder
    ? getPaymentLabel(selectedOrder.paymentMethod)
    : { ar: "كاش", en: "Cash", icon: "💵" };

  return (
    <div className="space-y-4">
      {/* Top Status Filter Strip (Matching POS Incoming Queue Mockup) */}
      <div className="rounded-2xl border border-border/80 bg-card p-2.5 shadow-xs flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              {
                id: "new",
                ar: "جديدة",
                en: "New",
                count: counts.new,
                icon: <Bell className="w-4 h-4 text-rose-600" />,
                idleCls:
                  counts.new > 0
                    ? "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/50 shadow-xs"
                    : "bg-rose-500/5 text-rose-700 dark:text-rose-300 border-rose-500/25",
                badgeCls: "bg-rose-600 text-white",
              },
              {
                id: "accepted",
                ar: "مقبولة",
                en: "Accepted",
                count: counts.accepted,
                icon: null,
                idleCls: "bg-sky-500/10 text-sky-800 dark:text-sky-300 border-sky-500/25",
                badgeCls: "bg-sky-600 text-white",
              },
              {
                id: "preparing",
                ar: "قيد التجهيز",
                en: "Preparing",
                count: counts.preparing,
                icon: <ChefHat className="w-4 h-4 text-amber-600" />,
                idleCls: "bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/25",
                badgeCls: "bg-amber-500 text-white",
              },
              {
                id: "out_for_delivery",
                ar: "خرج مع الطيار",
                en: "Out for Delivery",
                count: counts.out_for_delivery,
                icon: <Truck className="w-4 h-4 text-blue-600" />,
                idleCls: "bg-blue-500/10 text-blue-800 dark:text-blue-300 border-blue-500/25",
                badgeCls: "bg-blue-600 text-white",
              },
              {
                id: "delivered",
                ar: "تم التسليم",
                en: "Delivered",
                count: counts.delivered,
                icon: null,
                idleCls: "bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border-emerald-500/25",
                badgeCls: "bg-emerald-600 text-white",
              },
              {
                id: "cancelled",
                ar: "ملغاة",
                en: "Cancelled",
                count: counts.cancelled,
                icon: <XCircle className="w-4 h-4 text-slate-500" />,
                idleCls: "bg-muted/70 text-muted-foreground border-border",
                badgeCls: "bg-slate-600 text-white",
              },
            ] as const
          ).map((pill) => {
            const active = statusFilter === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                onClick={() => setStatusFilter(active ? "all" : pill.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-black border transition flex items-center gap-2 cursor-pointer ${
                  active
                    ? "ring-2 ring-primary border-primary bg-primary text-primary-foreground shadow-sm"
                    : pill.idleCls
                }`}
              >
                {pill.icon}
                <span>{pick(pill.ar, pill.en)}</span>
                <span
                  className={`min-w-[22px] px-1.5 py-0.5 rounded-full text-[10px] font-mono text-center ${
                    active ? "bg-white/25 text-white" : pill.badgeCls
                  }`}
                >
                  {n(pill.count)}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">
            <span className="size-2 rounded-full bg-emerald-500 animate-pulse" />
            {pick("تحديث تلقائي كل 10 ثواني", "Auto-refresh every 10s")}
          </span>
          <button
            type="button"
            onClick={refresh}
            className="size-8 rounded-xl border border-border bg-background hover:bg-muted flex items-center justify-center text-foreground cursor-pointer transition-colors"
            title={pick("تحديث الآن", "Refresh now")}
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Split Master-Detail Layout (Start/Right in RTL = Order Details 8 cols, End/Left in RTL = Orders Queue 4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Main Order Details Panel (8 cols — first in RTL so it sits on the right, matching mockup) */}
        <div className="lg:col-span-8 rounded-2xl border border-border/80 bg-card p-4 sm:p-5 space-y-4 shadow-xs">
          {!selectedOrder ? (
            <div className="p-14 text-center text-muted-foreground space-y-2">
              <Headphones className="w-10 h-10 mx-auto opacity-35" />
              <div className="text-xs font-bold">
                {pick(
                  "اختر أوردر من القائمة لعرض التفاصيل وإدارته",
                  "Select an order from the queue to view and process"
                )}
              </div>
            </div>
          ) : (
            <>
              {/* Panel Top Bar: Title + Center Order Tag + Status Pill */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-border/80">
                <div className="flex items-center gap-2">
                  <FileText className="w-5 h-5 text-indigo-600" />
                  <h3 className="text-base font-black text-foreground">
                    {pick("تفاصيل الأوردر", "Order Details")}
                  </h3>
                </div>

                <div className="inline-flex items-center gap-2 rounded-xl bg-muted/60 border border-border/70 px-3 py-1.5">
                  <Headphones className="w-4 h-4 text-indigo-600" />
                  <span className="text-xs font-bold text-foreground">
                    {pick("أوردر كول سنتر", "Call Center Order")}
                  </span>
                  <span className="px-2 py-0.5 rounded-lg bg-rose-500/15 text-rose-700 dark:text-rose-300 font-mono font-black text-xs">
                    #{selectedOrder.orderNumber}
                  </span>
                </div>

                <span
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-black shadow-xs ${
                    selectedOrder.status === "new"
                      ? "bg-rose-600 text-white"
                      : selectedOrder.status === "delivered"
                        ? "bg-emerald-600 text-white"
                        : getStatusMeta(selectedOrder.status).cls
                  }`}
                >
                  {selectedOrder.status === "new" && <Bell className="w-3.5 h-3.5" />}
                  {pick(
                    getStatusMeta(selectedOrder.status).ar,
                    getStatusMeta(selectedOrder.status).en
                  )}
                </span>
              </div>

              {/* 3-Column Inner Details Grid */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-3.5 text-xs">
                {/* 1. Vertical Order Stage Stepper (3 cols) */}
                <div className="xl:col-span-3 rounded-2xl border border-border/70 bg-muted/20 p-3.5 space-y-3">
                  <div className="font-black text-foreground flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-indigo-600" />
                    {pick("حالة الأوردر", "Order Stage")}
                  </div>
                  <div className="relative space-y-3.5 ps-1">
                    {(
                      [
                        { id: "new", ar: "جديد", en: "New" },
                        { id: "accepted", ar: "مقبول", en: "Accepted" },
                        { id: "preparing", ar: "قيد التجهيز", en: "Preparing" },
                        { id: "out_for_delivery", ar: "خرج مع الطيار", en: "Out for Delivery" },
                        { id: "delivered", ar: "تم التسليم", en: "Delivered" },
                      ] as const
                    ).map((st, idx, arr) => {
                      const orderRank = [
                        "new",
                        "accepted",
                        "preparing",
                        "out_for_delivery",
                        "delivered",
                      ].indexOf(selectedOrder.status);
                      const isDone = orderRank >= idx;
                      const isCurrent = orderRank === idx;
                      return (
                        <div key={st.id} className="relative flex items-start gap-2.5">
                          {idx < arr.length - 1 && (
                            <span
                              className={`absolute start-[7px] top-4 h-6 w-0.5 ${
                                orderRank > idx ? "bg-emerald-500" : "bg-border"
                              }`}
                            />
                          )}
                          <span
                            className={`mt-0.5 size-4 rounded-full border-2 shrink-0 flex items-center justify-center z-10 ${
                              isCurrent
                                ? "bg-rose-600 border-rose-200 ring-4 ring-rose-500/20"
                                : isDone
                                  ? "bg-emerald-500 border-emerald-500"
                                  : "bg-background border-muted-foreground/35"
                            }`}
                          >
                            {isCurrent && <span className="size-1.5 rounded-full bg-white" />}
                          </span>
                          <div className="min-w-0">
                            <div
                              className={`text-xs ${
                                isCurrent
                                  ? "font-black text-rose-600 dark:text-rose-400"
                                  : isDone
                                    ? "font-bold text-foreground"
                                    : "text-muted-foreground font-medium"
                              }`}
                            >
                              {pick(st.ar, st.en)}
                            </div>
                            {st.id === "new" && (
                              <div className="text-[10px] text-muted-foreground leading-tight mt-0.5">
                                {pick("من الكول سنتر", "From Call Center")} •{" "}
                                <span className="font-mono">{formatTimeOnly(selectedOrder.createdAt)}</span>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* 2. Products Table + Totals (5 cols) */}
                <div className="xl:col-span-5 rounded-2xl border border-border/70 bg-background overflow-hidden flex flex-col justify-between">
                  <div>
                    <div className="px-3.5 py-2.5 border-b border-border/60 bg-muted/30 font-black text-foreground flex items-center gap-1.5">
                      <ShoppingCart className="w-3.5 h-3.5 text-indigo-600" />
                      {pick("المنتجات", "Products")}
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead className="bg-muted/40 text-muted-foreground border-b border-border/60">
                          <tr>
                            <th className="p-2 text-center font-bold w-7">#</th>
                            <th className="p-2 text-start font-bold">{pick("الصنف", "Item")}</th>
                            <th className="p-2 text-center font-bold">{pick("الكمية", "Qty")}</th>
                            <th className="p-2 text-center font-bold">{pick("السعر", "Price")}</th>
                            <th className="p-2 text-end font-bold">{pick("الإجمالي", "Total")}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border/50">
                          {selectedOrder.items.map((it, idx) => (
                            <tr key={`${it.productId}-${idx}`} className="hover:bg-muted/20">
                              <td className="p-2 text-center font-mono text-muted-foreground">
                                {n(idx + 1)}
                              </td>
                              <td className="p-2 font-bold text-foreground">
                                {lang === "ar" ? it.nameAr : it.nameEn}
                              </td>
                              <td className="p-2 text-center font-mono font-black">
                                {n(it.qty)}
                              </td>
                              <td className="p-2 text-center font-mono text-muted-foreground">
                                {it.unitPrice.toFixed(2)}
                              </td>
                              <td className="p-2 text-end font-mono font-black text-foreground">
                                {it.total.toFixed(2)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Totals Block */}
                  <div className="border-t border-border/70 bg-muted/20 p-3 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-muted-foreground font-semibold">
                        {pick("إجمالي المنتجات", "Items Subtotal")}
                      </span>
                      <span className="font-mono font-bold text-foreground">
                        {money(selectedOrder.subtotal)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-muted-foreground font-semibold">
                        {pick("رسوم التوصيل", "Delivery Fee")}
                      </span>
                      <span className="font-mono font-bold text-foreground">
                        {money(netDelivery)}
                      </span>
                    </div>
                    <div className="rounded-xl bg-rose-500/15 border border-rose-500/25 px-3 py-2 flex items-center justify-between font-black text-sm text-rose-700 dark:text-rose-300 mt-1">
                      <span>{pick("الإجمالي النهائي", "Grand Total")}</span>
                      <span className="font-mono">{money(selectedOrder.totalAmount)}</span>
                    </div>
                  </div>
                </div>

                {/* 3. Customer + Delivery Address + Payment (4 cols) */}
                <div className="xl:col-span-4 space-y-2.5">
                  {/* Customer */}
                  <div className="rounded-2xl border border-border/70 bg-background p-3.5 space-y-2">
                    <div className="font-black text-foreground flex items-center gap-1.5">
                      <User className="w-3.5 h-3.5 text-indigo-600" />
                      {pick("بيانات العميل", "Customer")}
                    </div>
                    <div className="font-black text-sm text-foreground">
                      {selectedOrder.customerName}
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <span className="font-mono font-bold text-foreground" dir="ltr">
                        {selectedOrder.phonePrimary}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <a
                          href={`tel:${selectedOrder.phonePrimary}`}
                          className="size-7 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 flex items-center justify-center transition-colors"
                          title={pick("اتصال", "Call")}
                        >
                          <Phone className="w-3.5 h-3.5" />
                        </a>
                        <a
                          href={`https://wa.me/2${selectedOrder.phonePrimary.replace(/^0/, "").replace(/\s+/g, "")}`}
                          target="_blank"
                          rel="noreferrer"
                          className="size-7 rounded-lg bg-emerald-500 text-white hover:bg-emerald-600 flex items-center justify-center transition-colors"
                          title={pick("واتساب", "WhatsApp")}
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    </div>
                  </div>

                  {/* Delivery Address */}
                  <div className="rounded-2xl border border-border/70 bg-background p-3.5 space-y-2">
                    <div className="font-black text-foreground flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-indigo-600" />
                      {pick("عنوان التوصيل", "Delivery Address")}
                    </div>
                    <div className="text-foreground/90 leading-relaxed font-medium">
                      {selectedOrder.zoneNameAr && (
                        <div className="font-bold">
                          {pick(
                            selectedOrder.zoneNameAr,
                            selectedOrder.zoneNameEn || selectedOrder.zoneNameAr
                          )}
                        </div>
                      )}
                      <div>
                        {selectedOrder.address}
                        {selectedOrder.building ? ` — ${pick("عمارة", "Bldg")} ${selectedOrder.building}` : ""}
                        {selectedOrder.floor ? ` — ${pick("الدور", "Flr")} ${selectedOrder.floor}` : ""}
                        {selectedOrder.apartment ? ` — ${pick("شقة", "Apt")} ${selectedOrder.apartment}` : ""}
                      </div>
                    </div>
                    <a
                      href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                        `${selectedOrder.zoneNameAr || ""} ${selectedOrder.address}`
                      )}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/35 bg-sky-500/10 hover:bg-sky-500/20 text-sky-700 dark:text-sky-300 px-2.5 py-1 text-[11px] font-bold transition-colors"
                    >
                      <MapPin className="w-3 h-3" />
                      <span>{pick("عرض على الخريطة", "View on Map")}</span>
                      <ExternalLink className="w-3 h-3 opacity-70" />
                    </a>
                  </div>

                  {/* Payment Method */}
                  <div className="rounded-2xl border border-border/70 bg-background p-3 space-y-1.5">
                    <div className="font-black text-foreground flex items-center gap-1.5">
                      <CreditCard className="w-3.5 h-3.5 text-indigo-600" />
                      {pick("طريقة الدفع", "Payment Method")}
                    </div>
                    <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-1.5 font-bold text-amber-800 dark:text-amber-200 text-center">
                      {pick(payMeta.ar, payMeta.en)}
                    </div>
                  </div>

                  {/* Assigned Driver */}
                  {selectedOrder.driverName && (
                    <div className="rounded-2xl border border-sky-500/35 bg-sky-500/10 p-3 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 font-bold text-sky-800 dark:text-sky-200">
                        <Bike className="w-4 h-4 shrink-0" />
                        <span>{pick("الطيار:", "Driver:")}</span>
                      </div>
                      <span className="font-black text-foreground">{selectedOrder.driverName}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Secondary Action Row (Edit, Cancel, Print Delivery Slip, Cash Order) */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (onEditOrder) {
                      onEditOrder(selectedOrder);
                    } else {
                      toast.info(
                        pick(
                          "لتعديل تفاصيل الأصناف، افتح الأوردر من شاشة الكول سنتر",
                          "Open order from Call Center to edit line items"
                        )
                      );
                    }
                  }}
                  className="py-2 px-3 rounded-xl border border-rose-500/35 bg-rose-500/5 hover:bg-rose-500/15 text-rose-700 dark:text-rose-300 text-xs font-black flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>{pick("تعديل الأوردر", "Edit Order")}</span>
                </button>

                <button
                  type="button"
                  disabled={
                    selectedOrder.status === "cancelled" ||
                    selectedOrder.status === "delivered" ||
                    busyAction
                  }
                  onClick={() => setShowCancelBox((v) => !v)}
                  className="py-2 px-3 rounded-xl border border-rose-500/35 bg-rose-500/5 hover:bg-rose-500/15 text-rose-700 dark:text-rose-300 text-xs font-black flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-45"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>{pick("إلغاء الأوردر", "Cancel Order")}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handlePrintSlip(selectedOrder)}
                  className="py-2 px-3 rounded-xl border border-indigo-500/35 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 text-xs font-black flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>{pick("طباعة بون التوصيل", "Print Delivery Slip")}</span>
                </button>

                <button
                  type="button"
                  disabled={selectedOrder.isCashed || selectedOrder.status === "cancelled" || busyAction}
                  onClick={() => void handleMarkCashed(selectedOrder)}
                  className="py-2 px-3 rounded-xl border border-violet-500/35 bg-violet-500/10 hover:bg-violet-500/20 text-violet-700 dark:text-violet-300 text-xs font-black flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50"
                >
                  <Coins className="w-3.5 h-3.5" />
                  <span>
                    {selectedOrder.isCashed
                      ? pick("تم التكييش ✓", "Cashed ✓")
                      : pick("تكييش الأوردر", "Cash Order")}
                  </span>
                </button>
              </div>

              {/* Inline Cancel Reason Box (when Cancel Order clicked) */}
              {showCancelBox && selectedOrder.status !== "cancelled" && (
                <div className="rounded-xl border border-rose-500/35 bg-rose-500/5 p-3 flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                    placeholder={pick("اكتب سبب إلغاء الأوردر...", "Enter cancellation reason...")}
                    className="flex-1 min-w-[200px] rounded-lg border border-border bg-background px-3 py-1.5 text-xs outline-none focus:ring-1 focus:ring-rose-500"
                  />
                  <button
                    type="button"
                    disabled={!cancelReason.trim() || busyAction}
                    onClick={() => void handleConfirmCancel(selectedOrder)}
                    className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-black inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    {pick("تأكيد الإلغاء", "Confirm Cancel")}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowCancelBox(false);
                      setCancelReason("");
                    }}
                    className="p-1.5 rounded-lg border border-border bg-background text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Big 4-Stage Transition Buttons (Matching POS Mockup) */}
              {selectedOrder.status !== "cancelled" && selectedOrder.status !== "returned" && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {(
                    [
                      {
                        id: "accepted",
                        ar: "قبول الأوردر",
                        en: "Accept Order",
                        icon: CheckCircle2,
                        cls: "bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm",
                      },
                      {
                        id: "preparing",
                        ar: "بدء التجهيز",
                        en: "Start Preparing",
                        icon: ChefHat,
                        cls: "bg-amber-500 hover:bg-amber-600 text-white shadow-sm",
                      },
                      {
                        id: "out_for_delivery",
                        ar: "خرج مع الطيار",
                        en: "Out for Delivery",
                        icon: Truck,
                        cls: "bg-blue-600 hover:bg-blue-700 text-white shadow-sm",
                      },
                      {
                        id: "delivered",
                        ar: "تم التسليم",
                        en: "Delivered",
                        icon: CheckCircle2,
                        cls: "bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-800 dark:text-emerald-200 border border-emerald-500/40",
                      },
                    ] as const
                  ).map((btn) => {
                    const Icon = btn.icon;
                    const isCurrent = selectedOrder.status === btn.id;
                    return (
                      <button
                        key={btn.id}
                        type="button"
                        disabled={isCurrent || busyAction}
                        onClick={() => void handleStageUpdate(selectedOrder, btn.id)}
                        className={`py-3 px-3 rounded-xl text-xs font-black flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-45 ${btn.cls}`}
                      >
                        <Icon className="w-4 h-4" />
                        <span>{pick(btn.ar, btn.en)}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Order Event Timeline Table (3 Columns Matching Mockup: Time, Event, Details) */}
              <div className="rounded-2xl border border-border/70 bg-background overflow-hidden">
                <div className="px-3.5 py-2.5 border-b border-border/60 bg-muted/30 font-black text-xs text-foreground flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-indigo-600" />
                  {pick("السجل الزمني للأوردر", "Order Event Timeline")}
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-[11px]">
                    <thead className="bg-muted/40 text-muted-foreground border-b border-border/60">
                      <tr>
                        <th className="p-2 text-start font-bold w-24">{pick("الوقت", "Time")}</th>
                        <th className="p-2 text-start font-bold w-32">{pick("الحدث", "Event")}</th>
                        <th className="p-2 text-start font-bold">{pick("التفاصيل", "Details")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/40">
                      {selectedOrder.editHistory.map((log, i) => {
                        const isCreate = log.type === "create";
                        const isEdit = log.type === "edit";
                        const isCancel = log.type === "cancel" || log.type === "return";
                        return (
                          <tr key={i} className="hover:bg-muted/20">
                            <td className="p-2 font-mono text-muted-foreground whitespace-nowrap">
                              {formatTimeOnly(log.at)}
                            </td>
                            <td className="p-2 font-bold whitespace-nowrap">
                              <span className="inline-flex items-center gap-1.5">
                                {isCreate ? (
                                  <PlusCircle className="w-3.5 h-3.5 text-emerald-600" />
                                ) : isEdit ? (
                                  <Edit3 className="w-3.5 h-3.5 text-amber-600" />
                                ) : isCancel ? (
                                  <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                                ) : (
                                  <Bell className="w-3.5 h-3.5 text-amber-500" />
                                )}
                                <span>
                                  {isCreate
                                    ? pick("إنشاء الأوردر", "Created")
                                    : isEdit
                                      ? pick("تعديل", "Edited")
                                      : log.type === "cash"
                                        ? pick("تكييش", "Cashed")
                                        : isCancel
                                          ? pick("إلغاء / مرتجع", "Cancel/Return")
                                          : pick("تحديث حالة", "Status")}
                                </span>
                              </span>
                            </td>
                            <td className="p-2 text-foreground/90">
                              <span className="font-bold me-1">{log.actor}:</span>
                              <span>{log.details}</span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Orders Queue List (4 cols — second in RTL so it sits on the left, matching mockup) */}
        <div className="lg:col-span-4 rounded-2xl border border-border/80 bg-card p-3 space-y-2.5 max-h-[760px] flex flex-col shadow-xs">
          {/* Search + Filter */}
          <div className="flex items-center gap-1.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={pick("بحث بالرقم أو اسم العميل أو الهاتف...", "Search #, customer, or phone...")}
                className="w-full ps-9 pe-3 py-2 rounded-xl border border-border bg-background text-xs outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>
            <button
              type="button"
              onClick={() => setStatusFilter("all")}
              className="size-9 rounded-xl border border-border bg-background hover:bg-muted flex items-center justify-center text-muted-foreground hover:text-foreground shrink-0 cursor-pointer"
              title={pick("إظهار كل الحالات", "Show all statuses")}
            >
              <Filter className="w-4 h-4" />
            </button>
          </div>

          {/* Sort + Status Dropdown Row */}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setSortOrder((s) => (s === "newest" ? "oldest" : "newest"))}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-foreground hover:text-primary cursor-pointer px-1"
            >
              <ArrowUpDown className="w-3.5 h-3.5 text-muted-foreground" />
              <span>
                {sortOrder === "newest"
                  ? pick("الأحدث أولاً", "Newest first")
                  : pick("الأقدم أولاً", "Oldest first")}
              </span>
            </button>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-border bg-background px-2.5 py-1 text-[11px] font-bold text-foreground"
            >
              <option value="all">{pick("كل الحالات", "All Statuses")}</option>
              <option value="new">{pick("جديدة", "New")}</option>
              <option value="accepted">{pick("مقبولة", "Accepted")}</option>
              <option value="preparing">{pick("قيد التجهيز", "Preparing")}</option>
              <option value="out_for_delivery">{pick("خرج مع الطيار", "Out for Delivery")}</option>
              <option value="delivered">{pick("تم التسليم", "Delivered")}</option>
              <option value="cancelled">{pick("ملغاة", "Cancelled")}</option>
            </select>
          </div>

          {/* Scrollable Queue Cards */}
          <div className="flex-1 overflow-y-auto space-y-2 pe-0.5">
            {filteredOrders.map((ord) => {
              const isSelected = selectedOrder?.id === ord.id;
              const st = getStatusMeta(ord.status);
              return (
                <button
                  key={ord.id}
                  type="button"
                  onClick={() => {
                    setSelectedOrderId(ord.id);
                    setShowCancelBox(false);
                    setCancelReason("");
                  }}
                  className={`w-full text-start rounded-xl border p-3 transition cursor-pointer space-y-1.5 ${
                    isSelected
                      ? "border-rose-500/70 bg-rose-500/5 ring-2 ring-rose-500/15 shadow-xs"
                      : "border-border/70 bg-background hover:bg-muted/40"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-black text-sm text-foreground">
                      #{ord.orderNumber}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-lg text-[10px] font-black ${
                        ord.status === "new"
                          ? "bg-rose-600 text-white"
                          : ord.status === "accepted"
                            ? "bg-sky-600 text-white"
                            : ord.status === "preparing"
                              ? "bg-amber-500 text-white"
                              : ord.status === "out_for_delivery"
                                ? "bg-blue-600 text-white"
                                : st.cls
                      }`}
                    >
                      {pick(st.ar, st.en)}
                    </span>
                    <span className="font-mono text-[10px] text-muted-foreground">
                      {formatTimeOnly(ord.createdAt)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-foreground truncate flex items-center gap-1">
                      <User className="w-3 h-3 text-muted-foreground shrink-0" />
                      {ord.customerName}
                    </span>
                    <span className="font-mono font-black text-foreground shrink-0">
                      {money(ord.totalAmount)}
                    </span>
                  </div>
                </button>
              );
            })}
            {filteredOrders.length === 0 && (
              <div className="p-8 text-center text-xs text-muted-foreground">
                <Headphones className="w-8 h-8 mx-auto mb-2 opacity-40" />
                {pick(
                  "لا توجد أوردرات كول سنتر واردة لهذا الفرع حالياً",
                  "No incoming call center orders for this branch"
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Assign Driver Modal when clicking "خرج مع الطيار" */}
      {assignModalOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-5 shadow-2xl space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="text-base font-black flex items-center gap-2 text-foreground">
                <Bike className="w-5 h-5 text-blue-600" />
                {pick(`تعيين طيار للأوردر #${assignModalOrder.orderNumber}`, `Assign Driver for #${assignModalOrder.orderNumber}`)}
              </h3>
              <button
                type="button"
                onClick={() => setAssignModalOrder(null)}
                className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {availableDrivers.length > 0 && (
              <div className="space-y-1.5 max-h-56 overflow-y-auto">
                <label className="block font-bold text-muted-foreground">
                  {pick("اختر من طياري الفرع المتاحين:", "Select an active branch driver:")}
                </label>
                {availableDrivers.map((d) => {
                  const chosen = selectedDriverName === d.name && !customDriverName.trim();
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => {
                        setSelectedDriverName(d.name);
                        setCustomDriverName("");
                      }}
                      className={`w-full px-3 py-2.5 rounded-xl border text-start flex items-center justify-between transition cursor-pointer ${
                        chosen
                          ? "border-blue-600 bg-blue-600/10 text-blue-700 dark:text-blue-300 font-black"
                          : "border-border bg-background hover:bg-muted font-bold"
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <Bike className="w-3.5 h-3.5" />
                        <span>{d.name}</span>
                        {d.vehicle && <span className="text-[10px] text-muted-foreground">({d.vehicle})</span>}
                      </span>
                      <span className="font-mono text-[10px] text-muted-foreground" dir="ltr">{d.phone}</span>
                    </button>
                  );
                })}
              </div>
            )}

            <div>
              <label className="block font-bold mb-1 text-muted-foreground">
                {pick("أو اكتب اسم طيار آخر:", "Or enter another driver name:")}
              </label>
              <input
                type="text"
                value={customDriverName}
                onChange={(e) => setCustomDriverName(e.target.value)}
                placeholder={pick("اسم المندوب / الطيار...", "Driver name...")}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 font-bold"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
              <button
                type="button"
                disabled={!(customDriverName.trim() || selectedDriverName.trim()) || busyAction}
                onClick={async () => {
                  const finalName = (customDriverName.trim() || selectedDriverName.trim());
                  const ord = assignModalOrder;
                  setAssignModalOrder(null);
                  await handleStageUpdate(ord, "out_for_delivery", finalName);
                }}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-black cursor-pointer"
              >
                <Truck className="w-3.5 h-3.5" />
                {pick("تأكيد الخروج مع الطيار", "Confirm Dispatch")}
              </button>
              <button
                type="button"
                onClick={() => setAssignModalOrder(null)}
                className="px-4 py-2 rounded-xl border border-border bg-background hover:bg-muted font-bold cursor-pointer"
              >
                {pick("إلغاء", "Cancel")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
