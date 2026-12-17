import { useState } from "react";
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
} from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { Btn } from "@/components/kit";
import type { CallCenterOrder, CallCenterOrderStatus } from "@/lib/call-center-store";
import { getStatusMeta } from "./CallCenterDashboardTab";

interface Props {
  asPage?: boolean;
  order: CallCenterOrder;
  initialAction?: "cancelled" | "returned" | null;
  onClose: () => void;
  onEdit: (order: CallCenterOrder) => void;
  onChangeStatus: (order: CallCenterOrder, status: CallCenterOrderStatus, reason?: string) => Promise<void>;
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

export function CallCenterOrderDetailsModal({
  asPage = false,
  order,
  initialAction = null,
  onClose,
  onEdit,
  onChangeStatus,
  onMarkCashed,
}: Props) {
  const { pick, money, n, lang } = useI18n();
  const [actionType, setActionType] = useState<"cancelled" | "returned">(initialAction || "cancelled");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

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

  const content = (
    <div
      className={
        asPage
          ? "w-full rounded-2xl border border-border/80 bg-background shadow-xs overflow-hidden flex flex-col"
          : "w-full max-w-6xl rounded-2xl border border-border bg-background shadow-2xl overflow-hidden my-auto max-h-[94vh] flex flex-col"
      }
    >
      {/* Top Metadata Strip (Matching Order Details Mockup) */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-border bg-card shrink-0">
        <div className="flex flex-wrap items-center gap-4">
          <div>
            <div className="text-[10px] text-muted-foreground font-bold">{pick("رقم الأوردر", "Order #")}</div>
            <div className="text-lg font-black font-mono text-primary">#{order.orderNumber}</div>
          </div>
          <div className="h-8 w-px bg-border hidden sm:block" />
          <div>
            <div className="text-[10px] text-muted-foreground font-bold">{pick("تاريخ الإنشاء", "Created")}</div>
            <div className="text-xs font-bold font-mono">{new Date(order.createdAt).toLocaleString()}</div>
          </div>
          <div className="h-8 w-px bg-border hidden sm:block" />
          <div>
            <div className="text-[10px] text-muted-foreground font-bold">{pick("الفرع", "Branch")}</div>
            <div className="text-xs font-black flex items-center gap-1">
              <Store className="w-3.5 h-3.5 text-primary" />
              {pick(order.branchNameAr, order.branchNameEn)}
            </div>
          </div>
          <div className="h-8 w-px bg-border hidden sm:block" />
          <div>
            <div className="text-[10px] text-muted-foreground font-bold">{pick("مصدر الطلب", "Source")}</div>
            <div className="text-xs font-bold">{pick("كول سنتر", "Call Center")}</div>
          </div>
          <div className="h-8 w-px bg-border hidden sm:block" />
          <div>
            <div className="text-[10px] text-muted-foreground font-bold">{pick("حالة الأوردر", "Status")}</div>
            <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-black ${stMeta.cls}`}>
              {pick(stMeta.ar, stMeta.en)}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="px-3 py-1.5 rounded-xl border border-border hover:bg-muted text-xs font-bold text-foreground cursor-pointer inline-flex items-center gap-1"
        >
          <X className="w-3.5 h-3.5" />
          <span>{asPage ? pick("رجوع للقائمة", "Back to Orders") : pick("إغلاق", "Close")}</span>
        </button>
      </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* Horizontal Order Status Timeline */}
          <div className="rounded-2xl border border-border/80 bg-card p-4">
            <div className="text-xs font-black mb-3">{pick("مسار حالة الأوردر (الخط الزمني)", "Order Status Timeline")}</div>
            <div className="flex items-center justify-between gap-2 overflow-x-auto pb-1">
              {TIMELINE_STEPS.map((step, idx) => {
                const isExceptionStep = step.id === "returned" || step.id === "cancelled";
                const isDone =
                  (!isExceptionStep && currentStepIdx >= idx && order.status !== "cancelled" && order.status !== "returned") ||
                  (step.id === "returned" && order.status === "returned") ||
                  (step.id === "cancelled" && order.status === "cancelled");
                const circleCls =
                  step.id === "cancelled" && isDone
                    ? "bg-rose-600 text-white border-rose-600"
                    : step.id === "returned" && isDone
                      ? "bg-purple-600 text-white border-purple-600"
                      : isDone
                        ? "bg-emerald-500 text-white border-emerald-500 shadow-sm"
                        : "bg-muted text-muted-foreground border-border";
                return (
                  <div key={step.id} className="flex items-center gap-2 flex-1 min-w-[105px]">
                    <div className="flex flex-col items-center text-center gap-1 flex-1">
                      <div className={`size-9 rounded-full flex items-center justify-center font-black border-2 ${circleCls}`}>
                        {step.id === "new" ? (
                          <Send className="w-4 h-4" />
                        ) : step.id === "preparing" ? (
                          <Package className="w-4 h-4" />
                        ) : step.id === "out_for_delivery" ? (
                          <Truck className="w-4 h-4" />
                        ) : step.id === "delivered" ? (
                          <CheckCircle2 className="w-4 h-4" />
                        ) : step.id === "returned" ? (
                          <RotateCcw className="w-4 h-4" />
                        ) : (
                          <XCircle className="w-4 h-4" />
                        )}
                      </div>
                      <span className="text-[11px] font-bold">{pick(step.ar, step.en)}</span>
                    </div>
                    {idx < TIMELINE_STEPS.length - 1 && (
                      <div className={`h-1 flex-1 rounded-full ${isDone && !isExceptionStep ? "bg-emerald-500" : "bg-muted"}`} />
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Main 3-Column Details Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Customer & Delivery Info (4 cols) */}
            <div className="lg:col-span-4 space-y-3">
              <div className="rounded-2xl border border-border/80 bg-card p-4 space-y-2.5 text-xs">
                <h4 className="font-black text-foreground">{pick("بيانات العميل وأرقام الهاتف", "Customer & Phones")}</h4>
                <div className="font-bold text-sm">{order.customerName}</div>

                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between rounded-xl bg-muted/40 px-3 py-2">
                    <div>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 font-bold me-1.5">
                        {pick("أساسي", "Primary")}
                      </span>
                      <span className="font-mono font-bold">{order.phonePrimary}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <a
                        href={`tel:${order.phonePrimary}`}
                        className="p-1.5 rounded-lg bg-blue-500/15 text-blue-600 hover:bg-blue-500/25"
                      >
                        <Phone className="w-3.5 h-3.5" />
                      </a>
                      <a
                        href={`https://wa.me/2${order.phonePrimary.replace(/^0/, "")}`}
                        target="_blank"
                        rel="noreferrer"
                        className="p-1.5 rounded-lg bg-emerald-500/15 text-emerald-600 hover:bg-emerald-500/25"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </div>

                  {order.phoneSecondary && (
                    <div className="flex items-center justify-between rounded-xl bg-muted/40 px-3 py-2">
                      <div>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground font-bold me-1.5">
                          {pick("إضافي", "Alt")}
                        </span>
                        <span className="font-mono font-bold">{order.phoneSecondary}</span>
                      </div>
                      <a
                        href={`tel:${order.phoneSecondary}`}
                        className="p-1.5 rounded-lg bg-blue-500/15 text-blue-600 hover:bg-blue-500/25"
                      >
                        <Phone className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  )}
                </div>
              </div>

              <div className="rounded-2xl border border-border/80 bg-card p-4 space-y-2 text-xs">
                <h4 className="font-black flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-primary" />
                  {pick("بيانات التوصيل", "Delivery Details")}
                </h4>
                <div className="space-y-1">
                  <div>
                    <span className="text-muted-foreground">{pick("العنوان:", "Address:")} </span>
                    <span className="font-bold">{order.address}</span>
                  </div>
                  {(order.building || order.floor || order.apartment) && (
                    <div className="text-muted-foreground">
                      {order.building && `${pick("عمارة", "Bldg")}: ${order.building} `}
                      {order.floor && `• ${pick("الدور", "Flr")}: ${order.floor} `}
                      {order.apartment && `• ${pick("شقة", "Apt")}: ${order.apartment}`}
                    </div>
                  )}
                  {order.landmark && (
                    <div className="text-muted-foreground">
                      {pick("علامة مميزة:", "Landmark:")} {order.landmark}
                    </div>
                  )}
                  {order.zoneNameAr && (
                    <div>
                      <span className="text-muted-foreground">{pick("المنطقة:", "Zone:")} </span>
                      <span className="font-bold">{pick(order.zoneNameAr, order.zoneNameEn || order.zoneNameAr)}</span>
                    </div>
                  )}
                </div>
                {order.notes && (
                  <div className="mt-2 rounded-xl bg-amber-500/10 border border-amber-500/25 p-2.5 text-amber-800 dark:text-amber-200 font-medium">
                    {order.notes}
                  </div>
                )}
              </div>
            </div>

            {/* Products + Payment + Audit Log (5 cols) */}
            <div className="lg:col-span-5 space-y-3">
              <div className="rounded-2xl border border-border/80 bg-card p-4 space-y-2.5 text-xs">
                <h4 className="font-black">{pick("المنتجات", "Order Items")}</h4>
                <div className="rounded-xl border border-border/60 overflow-hidden">
                  <table className="w-full text-xs">
                    <thead className="bg-muted/40 text-muted-foreground border-b border-border/60">
                      <tr>
                        <th className="p-2 text-start">{pick("المنتج", "Item")}</th>
                        <th className="p-2 text-center">{pick("الكمية", "Qty")}</th>
                        <th className="p-2 text-center">{pick("السعر", "Price")}</th>
                        <th className="p-2 text-end">{pick("الإجمالي", "Total")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/40">
                      {order.items.map((it) => (
                        <tr key={it.productId}>
                          <td className="p-2 font-bold">{lang === "ar" ? it.nameAr : it.nameEn}</td>
                          <td className="p-2 text-center font-mono font-bold">{n(it.qty)}</td>
                          <td className="p-2 text-center font-mono">{money(it.unitPrice)}</td>
                          <td className="p-2 text-end font-mono font-black">{money(it.total)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="rounded-2xl border border-border/80 bg-card p-3.5 space-y-1.5">
                  <h4 className="font-black flex items-center gap-1.5">
                    <CreditCard className="w-3.5 h-3.5 text-primary" />
                    {pick("بيانات الدفع", "Payment")}
                  </h4>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">{pick("الطريقة:", "Method:")}</span>
                    <span className="font-bold uppercase">{order.paymentMethod}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">{pick("التكييش:", "Cashed:")}</span>
                    <span className={`font-bold ${order.isCashed ? "text-emerald-600" : "text-amber-600"}`}>
                      {order.isCashed ? pick("تم التحصيل ✓", "Cashed ✓") : pick("لم يُكيش بعد", "Unsettled")}
                    </span>
                  </div>
                </div>

                <div className="rounded-2xl border border-border/80 bg-card p-3.5 space-y-1">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">{pick("المنتجات:", "Subtotal:")}</span>
                    <span className="font-mono font-bold">{money(order.subtotal)}</span>
                  </div>
                  {order.discountAmount > 0 && (
                    <div className="flex justify-between text-rose-600">
                      <span>{pick("خصم:", "Discount:")}</span>
                      <span className="font-mono">-{money(order.discountAmount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">{pick("التوصيل:", "Delivery:")}</span>
                    <span className="font-mono font-bold">{money(Math.max(0, order.deliveryFee - order.deliveryDiscount))}</span>
                  </div>
                  <div className="flex justify-between pt-1 border-t border-border font-black text-sm text-emerald-700 dark:text-emerald-300">
                    <span>{pick("الإجمالي:", "Total:")}</span>
                    <span className="font-mono">{money(order.totalAmount)}</span>
                  </div>
                </div>
              </div>

              {/* Edit History / Audit Table */}
              <div className="rounded-2xl border border-border/80 bg-card p-4 space-y-2 text-xs">
                <h4 className="font-black flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-primary" />
                  {pick("سجل التعديلات والحالات", "Audit & Edit History")}
                </h4>
                <div className="space-y-1.5 max-h-44 overflow-y-auto">
                  {order.editHistory.map((log, i) => (
                    <div
                      key={i}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted/40 px-2.5 py-1.5 text-[11px]"
                    >
                      <div>
                        <span className="font-black text-foreground me-1.5">{log.actor}</span>
                        <span className="text-muted-foreground">{log.details}</span>
                      </div>
                      <span className="font-mono text-[10px] text-muted-foreground">
                        {new Date(log.at).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Right Action Panel (3 cols) */}
            <div className="lg:col-span-3 space-y-3 text-xs">
              <div className="rounded-2xl border border-border/80 bg-card p-4 space-y-2">
                <h4 className="font-black mb-1">{pick("إجراءات الأوردر", "Order Actions")}</h4>
                <Btn
                  variant="solid"
                  onClick={() => onEdit(order)}
                  className="w-full justify-center gap-1.5 text-xs"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  {pick("تعديل الأوردر", "Edit Order")}
                </Btn>

                {!order.isCashed && order.status !== "cancelled" && order.status !== "returned" && (
                  <Btn
                    variant="outline"
                    onClick={() => onMarkCashed(order)}
                    className="w-full justify-center gap-1.5 text-xs border-emerald-500/40 text-emerald-700 dark:text-emerald-300"
                  >
                    <Coins className="w-3.5 h-3.5" />
                    {pick("تكييش وتحصيل الأوردر", "Mark Cashed / Settled")}
                  </Btn>
                )}

                {order.status !== "delivered" && order.status !== "cancelled" && order.status !== "returned" && (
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

              {/* Cancel / Return Reason Box */}
              <div className="rounded-2xl border border-border/80 bg-card p-4 space-y-2.5">
                <h4 className="font-black text-rose-600 flex items-center gap-1.5">
                  <XCircle className="w-4 h-4" />
                  {pick("تسجيل إلغاء / مرتجع", "Cancel or Return Order")}
                </h4>
                <select
                  value={actionType}
                  onChange={(e) => setActionType(e.target.value as "cancelled" | "returned")}
                  className="w-full rounded-xl border border-border bg-background px-2.5 py-2 text-xs font-bold"
                >
                  <option value="cancelled">{pick("إلغاء الأوردر", "Cancel Order")}</option>
                  <option value="returned">{pick("مرتجع — العميل لم يستلم", "Returned / Refused Delivery")}</option>
                </select>
                <textarea
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder={pick("اكتب سبب الإلغاء أو المرتجع بوضوح...", "Enter cancellation / return reason...")}
                  className="w-full rounded-xl border border-border bg-background p-2.5 text-xs"
                />
                <Btn
                  variant="solid"
                  disabled={submitting || !reason.trim()}
                  onClick={handleSaveCancelReturn}
                  className="w-full justify-center gap-1.5 text-xs bg-rose-600 hover:bg-rose-700 text-white"
                >
                  {actionType === "returned" ? <RotateCcw className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                  {pick("حفظ وتنفيذ", "Confirm")}
                </Btn>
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
