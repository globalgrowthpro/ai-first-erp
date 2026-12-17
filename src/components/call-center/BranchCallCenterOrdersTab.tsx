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
} from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { Btn } from "@/components/kit";
import {
  useCallCenterStore,
  type CallCenterOrder,
  type CallCenterOrderStatus,
} from "@/lib/call-center-store";
import { getStatusMeta } from "./CallCenterDashboardTab";

interface Props {
  branchId: string;
  branchName: { ar: string; en: string };
  actorName: string;
}

export function BranchCallCenterOrdersTab({ branchId, branchName, actorName }: Props) {
  const { pick, money, n, lang } = useI18n();
  const { orders, refresh, updateOrderStatus, markOrderCashed } = useCallCenterStore();

  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);

  const branchOrders = useMemo(
    () =>
      orders.filter(
        (o) => (branchId === "all" || o.branchId === branchId) && o.status !== "draft"
      ),
    [orders, branchId]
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
    return branchOrders.filter((o) => {
      if (statusFilter !== "all" && o.status !== statusFilter) return false;
      if (!q) return true;
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.phonePrimary.includes(q)
      );
    });
  }, [branchOrders, statusFilter, search]);

  const selectedOrder: CallCenterOrder | undefined = useMemo(() => {
    if (selectedOrderId) {
      const found = filteredOrders.find((o) => o.id === selectedOrderId);
      if (found) return found;
    }
    return filteredOrders[0];
  }, [filteredOrders, selectedOrderId]);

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
      ${ord.notes ? `<p>ملاحظات: ${ord.notes}</p>` : ""}
    </body></html>`);
    win.document.close();
    win.focus();
    setTimeout(() => {
      win.print();
      win.close();
    }, 200);
  };

  return (
    <div className="space-y-4">
      {/* Top Status Filter Pills (Matching POS Incoming Queue Mockup) */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: "all", ar: "الكل", en: "All", count: branchOrders.length, cls: "bg-slate-100 text-slate-800" },
              { id: "new", ar: "جديدة", en: "New", count: counts.new, cls: "bg-rose-500/15 text-rose-700 border-rose-500/30" },
              { id: "accepted", ar: "مقبولة", en: "Accepted", count: counts.accepted, cls: "bg-sky-500/15 text-sky-700 border-sky-500/30" },
              { id: "preparing", ar: "قيد التجهيز", en: "Preparing", count: counts.preparing, cls: "bg-amber-500/15 text-amber-700 border-amber-500/30" },
              { id: "out_for_delivery", ar: "خرج مع الطيار", en: "Out for Delivery", count: counts.out_for_delivery, cls: "bg-indigo-500/15 text-indigo-700 border-indigo-500/30" },
              { id: "delivered", ar: "تم التسليم", en: "Delivered", count: counts.delivered, cls: "bg-emerald-500/15 text-emerald-700 border-emerald-500/30" },
            ] as const
          ).map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => setStatusFilter(pill.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-black border transition flex items-center gap-1.5 cursor-pointer ${
                statusFilter === pill.id ? "ring-2 ring-primary border-primary bg-primary text-primary-foreground" : pill.cls
              }`}
            >
              <span>{pick(pill.ar, pill.en)}</span>
              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono bg-black/10">
                {n(pill.count)}
              </span>
            </button>
          ))}
        </div>

        <div className="inline-flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">
            <span className="size-2 rounded-full bg-emerald-500 animate-pulse" />
            {pick("تحديث تلقائي كل 10 ثواني", "Auto-refresh every 10s")}
          </span>
          <Btn variant="outline" size="sm" onClick={refresh} className="gap-1.5 text-xs">
            <RefreshCw className="w-3.5 h-3.5" />
            {pick("تحديث الآن", "Refresh")}
          </Btn>
        </div>
      </div>

      {/* Split Master-Detail View */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left List (4 cols) */}
        <div className="lg:col-span-4 rounded-2xl border border-border/80 bg-card p-3 space-y-2.5 max-h-[680px] flex flex-col">
          <div className="relative">
            <Search className="w-4 h-4 absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={pick("بحث برقم الأوردر أو العميل...", "Search order or customer...")}
              className="w-full ps-9 pe-3 py-2 rounded-xl border border-border bg-background text-xs"
            />
          </div>

          <div className="flex-1 overflow-y-auto space-y-2">
            {filteredOrders.map((ord) => {
              const isSelected = selectedOrder?.id === ord.id;
              const st = getStatusMeta(ord.status);
              return (
                <button
                  key={ord.id}
                  type="button"
                  onClick={() => setSelectedOrderId(ord.id)}
                  className={`w-full text-start rounded-xl border p-3 transition cursor-pointer space-y-1 ${
                    isSelected
                      ? "border-primary bg-primary/5 ring-2 ring-primary/20"
                      : "border-border/70 bg-background hover:bg-muted/40"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-black text-sm text-primary">#{ord.orderNumber}</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${st.cls}`}>
                      {pick(st.ar, st.en)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-foreground truncate">{ord.customerName}</span>
                    <span className="font-mono font-black">{money(ord.totalAmount)}</span>
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-muted-foreground font-mono">
                    <span>{ord.phonePrimary}</span>
                    <span>{new Date(ord.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                  </div>
                </button>
              );
            })}
            {filteredOrders.length === 0 && (
              <div className="p-8 text-center text-xs text-muted-foreground">
                <Headphones className="w-8 h-8 mx-auto mb-2 opacity-40" />
                {pick("لا توجد أوردرات كول سنتر واردة لهذا الفرع حالياً", "No incoming call center orders for this branch")}
              </div>
            )}
          </div>
        </div>

        {/* Right Details Panel (8 cols) */}
        <div className="lg:col-span-8 rounded-2xl border border-border/80 bg-card p-4 space-y-4">
          {!selectedOrder ? (
            <div className="p-12 text-center text-muted-foreground text-xs">
              {pick("اختر أوردر من القائمة لعرض التفاصيل وإدارته", "Select an order from the list to view and process")}
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                <div className="flex items-center gap-2">
                  <Headphones className="w-5 h-5 text-primary" />
                  <span className="text-base font-black">
                    {pick("أوردر كول سنتر", "Call Center Order")} #{selectedOrder.orderNumber}
                  </span>
                  <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${getStatusMeta(selectedOrder.status).cls}`}>
                    {pick(getStatusMeta(selectedOrder.status).ar, getStatusMeta(selectedOrder.status).en)}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Btn size="sm" variant="outline" onClick={() => handlePrintSlip(selectedOrder)} className="gap-1.5 text-xs">
                    <Printer className="w-3.5 h-3.5" />
                    {pick("طباعة بون التوصيل", "Print Delivery Slip")}
                  </Btn>
                  {!selectedOrder.isCashed && selectedOrder.status !== "cancelled" && (
                    <Btn
                      size="sm"
                      variant="outline"
                      onClick={() => markOrderCashed(selectedOrder.id, actorName)}
                      className="gap-1.5 text-xs border-emerald-500/40 text-emerald-700"
                    >
                      <Coins className="w-3.5 h-3.5" />
                      {pick("تكييش الأوردر", "Mark Cashed")}
                    </Btn>
                  )}
                </div>
              </div>

              {/* 3-Column Details with Vertical Status Stepper (Matching POS Incoming Mockup) */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 text-xs">
                {/* Vertical Status Stepper (3 cols) */}
                <div className="xl:col-span-3 rounded-xl border border-border/70 bg-muted/20 p-3 space-y-2">
                  <div className="font-black text-foreground">{pick("حالة الأوردر", "Order Stage")}</div>
                  <div className="space-y-2.5 pt-1">
                    {(
                      [
                        { id: "new", ar: "جديد", en: "New" },
                        { id: "accepted", ar: "مقبول", en: "Accepted" },
                        { id: "preparing", ar: "قيد التجهيز", en: "Preparing" },
                        { id: "out_for_delivery", ar: "خرج مع الطيار", en: "Out for Delivery" },
                        { id: "delivered", ar: "تم التسليم", en: "Delivered" },
                      ] as const
                    ).map((st, idx) => {
                      const orderRank = ["new", "accepted", "preparing", "out_for_delivery", "delivered"].indexOf(
                        selectedOrder.status
                      );
                      const isDone = orderRank >= idx;
                      const isCurrent = orderRank === idx;
                      return (
                        <div key={st.id} className="flex items-center gap-2">
                          <span
                            className={`size-3.5 rounded-full border-2 shrink-0 ${
                              isCurrent
                                ? "bg-rose-600 border-rose-300 ring-2 ring-rose-500/30"
                                : isDone
                                  ? "bg-emerald-500 border-emerald-500"
                                  : "bg-background border-muted-foreground/40"
                            }`}
                          />
                          <span
                            className={`text-[11px] ${
                              isCurrent
                                ? "font-black text-rose-600"
                                : isDone
                                  ? "font-bold text-foreground"
                                  : "text-muted-foreground"
                            }`}
                          >
                            {pick(st.ar, st.en)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Products Table (5 cols) */}
                <div className="xl:col-span-5 rounded-xl border border-border/70 overflow-hidden flex flex-col justify-between">
                  <table className="w-full text-xs">
                    <thead className="bg-muted/40 text-muted-foreground border-b border-border">
                      <tr>
                        <th className="p-2 text-start">{pick("الصنف", "Item")}</th>
                        <th className="p-2 text-center">{pick("الكمية", "Qty")}</th>
                        <th className="p-2 text-end">{pick("الإجمالي", "Total")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/50">
                      {selectedOrder.items.map((it) => (
                        <tr key={it.productId}>
                          <td className="p-2 font-bold">{lang === "ar" ? it.nameAr : it.nameEn}</td>
                          <td className="p-2 text-center font-mono font-bold">{n(it.qty)}</td>
                          <td className="p-2 text-end font-mono font-black">{money(it.total)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <div className="p-2.5 bg-rose-500/10 border-t border-rose-500/20 flex items-center justify-between font-black text-sm text-primary">
                    <span>{pick("الإجمالي النهائي", "Grand Total")}</span>
                    <span className="font-mono">{money(selectedOrder.totalAmount)}</span>
                  </div>
                </div>

                {/* Customer + Address + Payment (4 cols) */}
                <div className="xl:col-span-4 space-y-2">
                  <div className="rounded-xl border border-border/70 p-3 space-y-1.5">
                    <div className="font-black text-sm">{selectedOrder.customerName}</div>
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold">{selectedOrder.phonePrimary}</span>
                      <div className="flex items-center gap-1">
                        <a href={`tel:${selectedOrder.phonePrimary}`} className="p-1.5 rounded-lg bg-blue-500/15 text-blue-600">
                          <Phone className="w-3.5 h-3.5" />
                        </a>
                        <a
                          href={`https://wa.me/2${selectedOrder.phonePrimary.replace(/^0/, "")}`}
                          target="_blank"
                          rel="noreferrer"
                          className="p-1.5 rounded-lg bg-emerald-500/15 text-emerald-600"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    </div>
                    <div className="text-muted-foreground flex items-start gap-1 pt-1">
                      <MapPin className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />
                      <span>
                        {selectedOrder.address}
                        {selectedOrder.building ? ` — عمارة ${selectedOrder.building}` : ""}
                        {selectedOrder.floor ? ` — دور ${selectedOrder.floor}` : ""}
                        {selectedOrder.apartment ? ` — شقة ${selectedOrder.apartment}` : ""}
                      </span>
                    </div>
                  </div>
                  <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 flex items-center justify-between font-bold text-amber-800 dark:text-amber-200">
                    <span>{pick("طريقة الدفع:", "Payment:")}</span>
                    <span className="uppercase">{selectedOrder.paymentMethod}</span>
                  </div>
                </div>
              </div>

              {/* Big Stage Transition Buttons (Matching POS Mockup) */}
              {selectedOrder.status !== "cancelled" && selectedOrder.status !== "returned" && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(
                    [
                      { id: "accepted", ar: "قبول الأوردر", en: "Accept", icon: CheckCircle2, cls: "bg-emerald-600 hover:bg-emerald-700 text-white" },
                      { id: "preparing", ar: "بدء التجهيز", en: "Start Prep", icon: ChefHat, cls: "bg-amber-500 hover:bg-amber-600 text-white" },
                      { id: "out_for_delivery", ar: "خرج مع الطيار", en: "Out for Delivery", icon: Truck, cls: "bg-blue-600 hover:bg-blue-700 text-white" },
                      { id: "delivered", ar: "تم التسليم", en: "Delivered", icon: CheckCircle2, cls: "bg-emerald-700 hover:bg-emerald-800 text-white" },
                    ] as const
                  ).map((btn) => {
                    const Icon = btn.icon;
                    const isCurrent = selectedOrder.status === btn.id;
                    return (
                      <button
                        key={btn.id}
                        type="button"
                        disabled={isCurrent}
                        onClick={() => updateOrderStatus(selectedOrder.id, btn.id as CallCenterOrderStatus, actorName)}
                        className={`py-2.5 px-3 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-45 ${btn.cls}`}
                      >
                        <Icon className="w-4 h-4" />
                        <span>{pick(btn.ar, btn.en)}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Order Timeline Log */}
              <div className="rounded-xl bg-muted/30 border border-border/60 p-3 space-y-1.5 text-[11px]">
                <div className="font-black flex items-center gap-1.5 text-xs">
                  <Clock className="w-3.5 h-3.5 text-primary" />
                  {pick("السجل الزمني للأوردر", "Order Event Timeline")}
                </div>
                {selectedOrder.editHistory.map((log, i) => (
                  <div key={i} className="flex items-center justify-between gap-2 border-b last:border-b-0 border-border/40 py-1">
                    <span>
                      <strong className="me-1.5">{log.actor}</strong>
                      <span className="text-muted-foreground">{log.details}</span>
                    </span>
                    <span className="font-mono text-[10px] text-muted-foreground shrink-0">
                      {new Date(log.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
