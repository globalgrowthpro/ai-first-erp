import { useState } from "react";
import { Plus, Truck, CheckCircle2, AlertTriangle, ArrowRightLeft, X } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { usePermission } from "@/lib/auth-store";
import { Btn, DataTable, KpiCard, Panel, Td } from "@/components/kit";
import type { InventoryProduct, InventoryWarehouse, NewStockMovePayload } from "@/lib/inventory-store";
import { useBranchTransferStore, type BranchTransfer, type TransferItem } from "@/lib/branch-transfer-store";
import { useJournalStore } from "@/lib/accounting-store";

interface Props {
  products: InventoryProduct[];
  warehouses: InventoryWarehouse[];
  onRecordMove: (payload: NewStockMovePayload) => Promise<any>;
  onRefresh: () => Promise<void>;
}

export function BranchReplenishmentTab({ products, warehouses, onRecordMove, onRefresh }: Props) {
  const { pick, money } = useI18n();
  const { canPerformAction } = usePermission();
  const canManageTransfers = canPerformAction("stock.adjust") || canPerformAction("dispatch.manage");
  const { transfers, createRequest, dispatchTransfer, receiveTransfer } = useBranchTransferStore();
  const { addEntries: addJournalEntries } = useJournalStore();

  const [newOpen, setNewOpen] = useState(false);
  const [fromWhId, setFromWhId] = useState(warehouses[0]?.id || "");
  const [toWhId, setToWhId] = useState(warehouses[1]?.id || warehouses[0]?.id || "");
  const [selectedProdId, setSelectedProdId] = useState(products[0]?.id || "");
  const [reqQty, setReqQty] = useState("10");
  const [draftItems, setDraftItems] = useState<TransferItem[]>([]);
  const [reqNotes, setReqNotes] = useState("");

  const [dispatchTrf, setDispatchTrf] = useState<BranchTransfer | null>(null);
  const [driverName, setDriverName] = useState("");
  const [dispatchQtyMap, setDispatchQtyMap] = useState<Record<string, number>>({});

  const [receiveTrf, setReceiveTrf] = useState<BranchTransfer | null>(null);
  const [receiveQtyMap, setReceiveQtyMap] = useState<Record<string, number>>({});
  const [feedback, setFeedback] = useState<string | null>(null);

  const whName = (id: string) => {
    const w = warehouses.find((wh) => wh.id === id);
    return w ? pick(w.name.ar, w.name.en) : id;
  };

  const addDraftItem = () => {
    const prod = products.find((p) => p.id === selectedProdId);
    const qty = Math.max(0.01, Number(reqQty) || 0);
    if (!prod || qty <= 0) return;
    setDraftItems((prev) => {
      const existing = prev.find((i) => i.productId === prod.id);
      if (existing) {
        return prev.map((i) =>
          i.productId === prod.id ? { ...i, requestedQty: i.requestedQty + qty } : i
        );
      }
      return [
        ...prev,
        {
          productId: prod.id,
          sku: prod.sku,
          name: prod.name,
          requestedQty: qty,
          dispatchedQty: qty,
          receivedQty: 0,
          unitCost: Number(prod.costPrice) || 0,
        },
      ];
    });
  };

  const handleCreateRequest = async () => {
    if (!fromWhId || !toWhId || fromWhId === toWhId || draftItems.length === 0) return;
    const trf = await createRequest({
      fromWarehouseId: fromWhId,
      toWarehouseId: toWhId,
      requestedBy: "Branch Manager",
      notes: reqNotes.trim() || undefined,
      items: draftItems,
    });
    setDraftItems([]);
    setReqNotes("");
    setNewOpen(false);
    setFeedback(pick(`تم إنشاء طلب التزويد ${trf.id}`, `Created replenishment request ${trf.id}`));
  };

  const openDispatch = (trf: BranchTransfer) => {
    const map: Record<string, number> = {};
    trf.items.forEach((it) => {
      map[it.productId] = it.requestedQty;
    });
    setDispatchQtyMap(map);
    setDriverName("");
    setDispatchTrf(trf);
  };

  const handleConfirmDispatch = async () => {
    if (!dispatchTrf) return;
    const updated = await dispatchTransfer(dispatchTrf.id, {
      approvedBy: "Central Kitchen Supervisor",
      driverName: driverName.trim() || pick("مندوب التوصيل", "Fleet Driver"),
      dispatchedQtyMap,
    });
    if (updated) {
      for (const it of updated.items) {
        if (it.dispatchedQty > 0) {
          try {
            await onRecordMove({
              moveType: "out",
              productId: it.productId,
              quantity: it.dispatchedQty,
              fromWarehouseId: updated.fromWarehouseId,
              unitCost: it.unitCost,
              reference: `${updated.id} (DISPATCH)`,
            });
          } catch {
            // continue remaining items
          }
        }
      }
      await onRefresh();
    }
    setDispatchTrf(null);
    setFeedback(pick("تم اعتماد وشحن التحويل — الحالة الآن: قيد النقل", "Transfer dispatched — status is now In Transit"));
  };

  const openReceive = (trf: BranchTransfer) => {
    const map: Record<string, number> = {};
    trf.items.forEach((it) => {
      map[it.productId] = it.dispatchedQty;
    });
    setReceiveQtyMap(map);
    setReceiveTrf(trf);
  };

  const handleConfirmReceive = async () => {
    if (!receiveTrf) return;
    const updated = await receiveTransfer(receiveTrf.id, receiveQtyMap);
    if (updated) {
      for (const it of updated.items) {
        if (it.receivedQty > 0) {
          try {
            await onRecordMove({
              moveType: "in",
              productId: it.productId,
              quantity: it.receivedQty,
              toWarehouseId: updated.toWarehouseId,
              unitCost: it.unitCost,
              reference: `${updated.id} (RECEIVE)`,
            });
          } catch {
            // continue remaining items
          }
        }
      }
      if (updated.status === "variance" && Math.abs(updated.varianceValue) > 0) {
        addJournalEntries([
          {
            date: new Date().toISOString().slice(0, 10),
            reference: updated.id,
            memo: {
              ar: `فارق استلام تحويل فروع (${updated.id})`,
              en: `Inter-Branch Transfer Delivery Variance (${updated.id})`,
            },
            accountCode: "5290",
            account: { ar: "مصروف فروق نقل وتالف مخزون", en: "Transfer Variance & Spoilage Expense" },
            debit: Math.abs(updated.varianceValue),
            credit: 0,
            status: "posted",
          },
          {
            date: new Date().toISOString().slice(0, 10),
            reference: updated.id,
            memo: {
              ar: `تسوية مخزون قيد النقل للتحويل (${updated.id})`,
              en: `Clear In-Transit Inventory Variance (${updated.id})`,
            },
            accountCode: "1131",
            account: { ar: "مخزون بضاعة بغرض البيع (بضاعة تامة)", en: "Finished Goods Merchandise Inventory" },
            debit: 0,
            credit: Math.abs(updated.varianceValue),
            status: "posted",
          },
        ]);
      }
      await onRefresh();
    }
    setReceiveTrf(null);
    setFeedback(
      updated?.status === "variance"
        ? pick(`تم الاستلام مع تسجيل فارق تسليم بقيمة ${money(updated.varianceValue)}`, `Received with delivery variance of ${money(updated.varianceValue)}`)
        : pick("تم تأكيد استلام الفرع بالكامل", "Branch receipt confirmed cleanly")
    );
  };

  const requestedCount = transfers.filter((t) => t.status === "requested").length;
  const inTransitCount = transfers.filter((t) => t.status === "in_transit").length;
  const receivedCount = transfers.filter((t) => t.status === "received").length;
  const varianceCount = transfers.filter((t) => t.status === "variance").length;

  return (
    <div className="space-y-4">
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        <KpiCard label={pick("طلبات بانتظار الشحن", "Pending Requests")} value={String(requestedCount)} accent="gold" />
        <KpiCard label={pick("شحنات قيد النقل", "In Transit")} value={String(inTransitCount)} accent="primary" />
        <KpiCard label={pick("تم استلامها", "Received")} value={String(receivedCount)} accent="brand" />
        <KpiCard label={pick("فروقات تسليم", "Delivery Variances")} value={String(varianceCount)} accent="ink" />
      </div>

      {feedback && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-bold text-emerald-700 flex items-center justify-between">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)} className="p-1">
            <X className="size-3.5" />
          </button>
        </div>
      )}

      <Panel
        title={pick("طلبات تزويد الفروع والتحويلات البينية", "Branch Replenishment & Inter-Branch Transfers")}
        subtitle={pick(
          "طلب الفرع ← اعتماد وشحن المطبخ المركزي ← تسليم السائق ← تأكيد استلام الفرع ومعالجة الفروقات",
          "Branch Request → Central Kitchen Dispatch → Driver Delivery → Branch Receipt & Variance"
        )}
        actions={
          canManageTransfers ? (
            <Btn onClick={() => setNewOpen(true)}>
              <Plus className="size-4" />
              <span>{pick("طلب تزويد جديد", "New Transfer Request")}</span>
            </Btn>
          ) : undefined
        }
      >
        <DataTable
          headers={[
            pick("رقم التحويل", "Transfer #"),
            pick("من (المصدر)", "From Warehouse"),
            pick("إلى (الفرع)", "To Branch"),
            pick("الأصناف", "Items"),
            pick("السائق", "Driver"),
            pick("الحالة", "Status"),
            pick("الإجراءات", "Actions"),
          ]}
          empty={transfers.length === 0}
          emptyMessage={pick("لا توجد طلبات تزويد أو تحويلات بين الفروع بعد.", "No branch replenishment transfers recorded yet.")}
        >
          {transfers.map((trf) => (
            <tr key={trf.id} className="hover:bg-muted/30 transition-colors">
              <Td className="font-mono text-xs font-bold text-primary">{trf.id}</Td>
              <Td className="text-xs font-medium">{whName(trf.fromWarehouseId)}</Td>
              <Td className="text-xs font-medium">{whName(trf.toWarehouseId)}</Td>
              <Td className="font-mono text-xs">{trf.items.length}</Td>
              <Td className="text-xs text-muted-foreground">{trf.driverName || "—"}</Td>
              <Td>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold ${
                    trf.status === "received"
                      ? "bg-emerald-500/15 text-emerald-600"
                      : trf.status === "in_transit"
                        ? "bg-sky-500/15 text-sky-600"
                        : trf.status === "variance"
                          ? "bg-rose-500/15 text-rose-600"
                          : "bg-amber-500/15 text-amber-600"
                  }`}
                >
                  {trf.status === "requested" && pick("طلب جديد", "Requested")}
                  {trf.status === "in_transit" && pick("قيد النقل", "In Transit")}
                  {trf.status === "received" && pick("تم الاستلام", "Received")}
                  {trf.status === "variance" && (
                    <>
                      <AlertTriangle className="size-3" />
                      <span>{pick(`فارق (${money(trf.varianceValue)})`, `Variance (${money(trf.varianceValue)})`)}</span>
                    </>
                  )}
                </span>
              </Td>
              <Td>
                <div className="flex items-center gap-1.5">
                  {trf.status === "requested" && canManageTransfers && (
                    <Btn size="sm" variant="outline" onClick={() => openDispatch(trf)}>
                      <Truck className="size-3.5" />
                      <span>{pick("اعتماد وشحن", "Approve & Dispatch")}</span>
                    </Btn>
                  )}
                  {trf.status === "in_transit" && canManageTransfers && (
                    <Btn size="sm" onClick={() => openReceive(trf)}>
                      <CheckCircle2 className="size-3.5" />
                      <span>{pick("تأكيد الاستلام", "Confirm Receipt")}</span>
                    </Btn>
                  )}
                </div>
              </Td>
            </tr>
          ))}
        </DataTable>
      </Panel>

      {/* New Transfer Request Modal */}
      {newOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-2xl rounded-2xl border border-border bg-card shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-border/60 px-5 py-4 bg-muted/30">
              <div className="flex items-center gap-2">
                <ArrowRightLeft className="size-5 text-primary" />
                <h3 className="text-sm font-bold">{pick("إنشاء طلب تزويد / تحويل بين الفروع", "New Branch Replenishment Request")}</h3>
              </div>
              <button type="button" onClick={() => setNewOpen(false)} className="p-1.5 rounded-lg hover:bg-muted">
                <X className="size-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">{pick("من مخزن / مطبخ", "Source Warehouse")}</label>
                  <select value={fromWhId} onChange={(e) => setFromWhId(e.target.value)} className="w-full h-9 rounded-lg border border-border bg-background px-3 text-xs">
                    {warehouses.map((w) => (
                      <option key={w.id} value={w.id}>{pick(w.name.ar, w.name.en)} ({w.code})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">{pick("إلى مخزن الفرع", "Destination Branch Warehouse")}</label>
                  <select value={toWhId} onChange={(e) => setToWhId(e.target.value)} className="w-full h-9 rounded-lg border border-border bg-background px-3 text-xs">
                    {warehouses.map((w) => (
                      <option key={w.id} value={w.id}>{pick(w.name.ar, w.name.en)} ({w.code})</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-end gap-2">
                <div className="flex-1">
                  <label className="block text-xs font-semibold mb-1">{pick("الصنف", "Product")}</label>
                  <select value={selectedProdId} onChange={(e) => setSelectedProdId(e.target.value)} className="w-full h-9 rounded-lg border border-border bg-background px-3 text-xs">
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>{pick(p.name.ar, p.name.en)} ({p.sku})</option>
                    ))}
                  </select>
                </div>
                <div className="w-28">
                  <label className="block text-xs font-semibold mb-1">{pick("الكمية", "Qty")}</label>
                  <input type="number" min="0.01" step="0.01" value={reqQty} onChange={(e) => setReqQty(e.target.value)} className="w-full h-9 rounded-lg border border-border bg-background px-3 text-xs font-mono" />
                </div>
                <Btn type="button" variant="outline" onClick={addDraftItem}>{pick("إضافة", "Add")}</Btn>
              </div>

              {draftItems.length > 0 && (
                <div className="rounded-xl border border-border/60 overflow-hidden">
                  <table className="w-full text-xs">
                    <thead className="bg-muted/40">
                      <tr>
                        <th className="p-2 text-start">{pick("الصنف", "Item")}</th>
                        <th className="p-2 text-center">{pick("الكمية المطلوبة", "Requested Qty")}</th>
                        <th className="p-2" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/40">
                      {draftItems.map((it) => (
                        <tr key={it.productId}>
                          <td className="p-2 font-medium">{pick(it.name.ar, it.name.en)}</td>
                          <td className="p-2 text-center font-mono">{it.requestedQty}</td>
                          <td className="p-2 text-end">
                            <button type="button" onClick={() => setDraftItems((p) => p.filter((x) => x.productId !== it.productId))} className="text-rose-600 text-xs">
                              <X className="size-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <input
                type="text"
                value={reqNotes}
                onChange={(e) => setReqNotes(e.target.value)}
                placeholder={pick("ملاحظات الطلب...", "Request notes...")}
                className="w-full h-9 rounded-lg border border-border bg-background px-3 text-xs"
              />
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-border/60 px-5 py-3 bg-muted/20">
              <Btn variant="outline" onClick={() => setNewOpen(false)}>{pick("إلغاء", "Cancel")}</Btn>
              <Btn onClick={handleCreateRequest}>{pick("إرسال طلب التزويد", "Submit Request")}</Btn>
            </div>
          </div>
        </div>
      )}

      {/* Dispatch Modal */}
      {dispatchTrf && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-xl rounded-2xl border border-border bg-card shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-border/60 px-5 py-4 bg-muted/30">
              <h3 className="text-sm font-bold">{pick("اعتماد وشحن التحويل", "Approve & Dispatch Transfer")} — {dispatchTrf.id}</h3>
              <button type="button" onClick={() => setDispatchTrf(null)} className="p-1"><X className="size-4" /></button>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold mb-1">{pick("اسم السائق / المندوب", "Driver Name")}</label>
                <input type="text" value={driverName} onChange={(e) => setDriverName(e.target.value)} placeholder={pick("مثال: كابتن محمود...", "e.g., Driver Mahmoud...")} className="w-full h-9 rounded-lg border border-border bg-background px-3 text-xs" />
              </div>
              <table className="w-full text-xs border border-border/60 rounded-xl overflow-hidden">
                <thead className="bg-muted/40">
                  <tr>
                    <th className="p-2 text-start">{pick("الصنف", "Item")}</th>
                    <th className="p-2 text-center">{pick("المطلوب", "Requested")}</th>
                    <th className="p-2 text-center">{pick("المشحون فعلياً", "Dispatched Qty")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/40">
                  {dispatchTrf.items.map((it) => (
                    <tr key={it.productId}>
                      <td className="p-2">{pick(it.name.ar, it.name.en)}</td>
                      <td className="p-2 text-center font-mono">{it.requestedQty}</td>
                      <td className="p-2 text-center">
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={dispatchQtyMap[it.productId] ?? it.requestedQty}
                          onChange={(e) => setDispatchQtyMap((m) => ({ ...m, [it.productId]: Number(e.target.value) }))}
                          className="w-24 h-8 rounded border border-border bg-background px-2 text-center font-mono"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex justify-end gap-2 border-t border-border/60 px-5 py-3 bg-muted/20">
              <Btn variant="outline" onClick={() => setDispatchTrf(null)}>{pick("إلغاء", "Cancel")}</Btn>
              <Btn onClick={handleConfirmDispatch}>{pick("تأكيد الشحن (قيد النقل)", "Confirm Dispatch")}</Btn>
            </div>
          </div>
        </div>
      )}

      {/* Receive Modal */}
      {receiveTrf && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-xl rounded-2xl border border-border bg-card shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-border/60 px-5 py-4 bg-muted/30">
              <h3 className="text-sm font-bold">{pick("تأكيد استلام الفرع", "Confirm Branch Receipt")} — {receiveTrf.id}</h3>
              <button type="button" onClick={() => setReceiveTrf(null)} className="p-1"><X className="size-4" /></button>
            </div>
            <div className="p-5 space-y-4">
              <table className="w-full text-xs border border-border/60 rounded-xl overflow-hidden">
                <thead className="bg-muted/40">
                  <tr>
                    <th className="p-2 text-start">{pick("الصنف", "Item")}</th>
                    <th className="p-2 text-center">{pick("المشحون", "Dispatched")}</th>
                    <th className="p-2 text-center">{pick("المستلم بالفرع", "Received Qty")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/40">
                  {receiveTrf.items.map((it) => (
                    <tr key={it.productId}>
                      <td className="p-2">{pick(it.name.ar, it.name.en)}</td>
                      <td className="p-2 text-center font-mono">{it.dispatchedQty}</td>
                      <td className="p-2 text-center">
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={receiveQtyMap[it.productId] ?? it.dispatchedQty}
                          onChange={(e) => setReceiveQtyMap((m) => ({ ...m, [it.productId]: Number(e.target.value) }))}
                          className="w-24 h-8 rounded border border-border bg-background px-2 text-center font-mono"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex justify-end gap-2 border-t border-border/60 px-5 py-3 bg-muted/20">
              <Btn variant="outline" onClick={() => setReceiveTrf(null)}>{pick("إلغاء", "Cancel")}</Btn>
              <Btn onClick={handleConfirmReceive}>{pick("تأكيد الاستلام وإغلاق التحويل", "Confirm Receipt")}</Btn>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
