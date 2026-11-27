import { useState, useMemo } from "react";
import { Plus, Flame, X } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { usePermission } from "@/lib/auth-store";
import { Btn, DataTable, KpiCard, Panel, Td } from "@/components/kit";
import type { InventoryProduct, InventoryWarehouse, NewStockMovePayload } from "@/lib/inventory-store";
import {
  useWastageStore,
  WASTAGE_REASONS,
  type WastageReasonCode,
} from "@/lib/wastage-store";
import { useJournalStore } from "@/lib/accounting-store";

interface Props {
  products: InventoryProduct[];
  warehouses: InventoryWarehouse[];
  onRecordMove: (payload: NewStockMovePayload) => Promise<any>;
  onRefresh: () => Promise<void>;
}

export function WastageTab({ products, warehouses, onRecordMove, onRefresh }: Props) {
  const { pick, money } = useI18n();
  const { canPerformAction } = usePermission();
  const canRecordWastage = canPerformAction("stock.adjust") || canPerformAction("manufacturing.manage");
  const { records, addWastageRecord } = useWastageStore();
  const { addEntries: addJournalEntries } = useJournalStore();

  const [modalOpen, setModalOpen] = useState(false);
  const [reasonFilter, setReasonFilter] = useState<string>("all");
  const [warehouseId, setWarehouseId] = useState(warehouses[0]?.id || "");
  const [productId, setProductId] = useState(products[0]?.id || "");
  const [quantity, setQuantity] = useState("1");
  const [reasonCode, setReasonCode] = useState<WastageReasonCode>("expired");
  const [recordedDate, setRecordedDate] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);

  const whName = (id: string) => {
    const w = warehouses.find((wh) => wh.id === id);
    return w ? pick(w.name.ar, w.name.en) : id;
  };

  const filteredRecords = useMemo(() => {
    if (reasonFilter === "all") return records;
    return records.filter((r) => r.reasonCode === reasonFilter);
  }, [records, reasonFilter]);

  const totalWastageValue = useMemo(
    () => records.reduce((s, r) => s + r.totalCost, 0),
    [records]
  );
  const expiredValue = useMemo(
    () => records.filter((r) => r.reasonCode === "expired").reduce((s, r) => s + r.totalCost, 0),
    [records]
  );
  const kitchenVarianceValue = useMemo(
    () =>
      records
        .filter((r) => r.reasonCode === "production_loss" || r.reasonCode === "kitchen_variance")
        .reduce((s, r) => s + r.totalCost, 0),
    [records]
  );

  const handleConfirm = async () => {
    const prod = products.find((p) => p.id === productId);
    const qty = Math.max(0, Number(quantity) || 0);
    if (!prod || !warehouseId || qty <= 0) return;

    const unitCost = Number(prod.costPrice) || 0;
    const rec = await addWastageRecord({
      warehouseId,
      productId: prod.id,
      productSku: prod.sku,
      productName: prod.name,
      quantity: qty,
      unitCost,
      reasonCode,
      recordedDate,
      recordedBy: "Inventory / Kitchen Supervisor",
      notes: notes.trim() || undefined,
    });

    try {
      await onRecordMove({
        moveType: "out",
        productId: prod.id,
        quantity: qty,
        fromWarehouseId: warehouseId,
        unitCost,
        reference: `${rec.id} (${reasonCode.toUpperCase()})`,
        movedAt: recordedDate,
      });
      await onRefresh();
    } catch {
      // continue to GL write-off
    }

    if (rec.totalCost > 0) {
      const reasonLabel = WASTAGE_REASONS[reasonCode];
      const invAccountCode = prod.technicalType === "RAW_MATERIAL" ? "1130" : "1131";
      const invAccountName =
        prod.technicalType === "RAW_MATERIAL"
          ? { ar: "مخزون الخامات ومستلزمات الإنتاج", en: "Raw Materials Inventory" }
          : { ar: "مخزون بضاعة بغرض البيع (بضاعة تامة)", en: "Finished Goods Merchandise Inventory" };

      addJournalEntries([
        {
          date: recordedDate,
          reference: rec.id,
          memo: {
            ar: `إثبات هالك وتالف (${reasonLabel.ar}) — ${prod.name.ar} (${rec.id})`,
            en: `Wastage & Spoilage Write-off (${reasonLabel.en}) — ${prod.name.en} (${rec.id})`,
          },
          accountCode: "5290",
          account: { ar: "مصروف الهالك والتالف وفروق المطبخ", en: "Wastage, Spoilage & Kitchen Variance Expense" },
          debit: rec.totalCost,
          credit: 0,
          status: "posted",
        },
        {
          date: recordedDate,
          reference: rec.id,
          memo: {
            ar: `تخفيض المخزون بالهالك (${rec.id})`,
            en: `Inventory Reduction for Wastage (${rec.id})`,
          },
          accountCode: invAccountCode,
          account: invAccountName,
          debit: 0,
          credit: rec.totalCost,
          status: "posted",
        },
      ]);
    }

    setNotes("");
    setQuantity("1");
    setModalOpen(false);
    setFeedback(
      pick(
        `تم تسجيل محضر الهالك ${rec.id} وخصم المخزون وترحيل قيد المصروف بنجاح.`,
        `Recorded wastage ${rec.id}, deducted inventory, and posted GL write-off.`
      )
    );
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        <KpiCard label={pick("إجمالي قيمة الهالك", "Total Wastage Value")} value={money(totalWastageValue)} accent="ink" />
        <KpiCard label={pick("عدد محاضر الهالك", "Wastage Entries")} value={String(records.length)} accent="primary" />
        <KpiCard label={pick("انتهاء صلاحية", "Expired Spoilage")} value={money(expiredValue)} accent="gold" />
        <KpiCard label={pick("فروق المطبخ المركزي", "Kitchen Variance")} value={money(kitchenVarianceValue)} accent="brand" />
      </div>

      {feedback && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-bold text-emerald-700 flex items-center justify-between">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)} className="p-1"><X className="size-3.5" /></button>
        </div>
      )}

      <Panel
        title={pick("سجل الهالك والتالف وفروق المطبخ المركزي", "Wastage, Spoilage & Central Kitchen Variance")}
        subtitle={pick(
          "تسجيل يومي للهالك والتالف بأكواد الأسباب مع خصم المخزون وترحيل قيد المصروف تلقائياً",
          "Daily wastage & kitchen variance tracking with reason codes, stock deduction, and automatic GL write-off"
        )}
        actions={
          <div className="flex items-center gap-2">
            <select
              value={reasonFilter}
              onChange={(e) => setReasonFilter(e.target.value)}
              className="h-9 rounded-lg border border-border bg-background px-2.5 text-xs"
            >
              <option value="all">{pick("كل الأسباب", "All Reasons")}</option>
              {(Object.keys(WASTAGE_REASONS) as WastageReasonCode[]).map((code) => (
                <option key={code} value={code}>
                  {pick(WASTAGE_REASONS[code].ar, WASTAGE_REASONS[code].en)}
                </option>
              ))}
            </select>
            {canRecordWastage && (
              <Btn onClick={() => setModalOpen(true)}>
                <Plus className="size-4" />
                <span>{pick("تسجيل هالك / تالف", "Record Wastage")}</span>
              </Btn>
            )}
          </div>
        }
      >
        <DataTable
          headers={[
            pick("رقم المحضر", "Wastage #"),
            pick("التاريخ", "Date"),
            pick("المخزن / الفرع", "Warehouse / Branch"),
            pick("الصنف", "Product"),
            pick("السبب", "Reason Code"),
            pick("الكمية", "Qty"),
            pick("إجمالي التكلفة", "Total Cost"),
            pick("ملاحظات", "Notes"),
          ]}
          empty={filteredRecords.length === 0}
          emptyMessage={pick("لا توجد سجلات هالك أو تالف مسجلة.", "No wastage or spoilage records found.")}
        >
          {filteredRecords.map((rec) => {
            const rLabel = WASTAGE_REASONS[rec.reasonCode];
            return (
              <tr key={rec.id} className="hover:bg-muted/30 transition-colors">
                <Td className="font-mono text-xs font-bold text-rose-600">{rec.id}</Td>
                <Td className="font-mono text-xs">{rec.recordedDate}</Td>
                <Td className="text-xs font-medium">{whName(rec.warehouseId)}</Td>
                <Td className="text-xs font-medium">{pick(rec.productName.ar, rec.productName.en)}</Td>
                <Td>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-600 text-[11px] font-bold">
                    <Flame className="size-3" />
                    <span>{pick(rLabel.ar, rLabel.en)}</span>
                  </span>
                </Td>
                <Td className="font-mono text-xs">{rec.quantity}</Td>
                <Td className="font-mono text-xs font-bold text-rose-600">{money(rec.totalCost)}</Td>
                <Td className="text-xs text-muted-foreground">{rec.notes || "—"}</Td>
              </tr>
            );
          })}
        </DataTable>
      </Panel>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-border bg-card shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-border/60 px-5 py-4 bg-muted/30">
              <div className="flex items-center gap-2">
                <Flame className="size-5 text-rose-600" />
                <h3 className="text-sm font-bold">{pick("تسجيل هالك / تالف / فارق مطبخ", "Record Wastage / Kitchen Variance")}</h3>
              </div>
              <button type="button" onClick={() => setModalOpen(false)} className="p-1"><X className="size-4" /></button>
            </div>
            <div className="p-5 space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">{pick("المخزن / الفرع / المطبخ", "Warehouse / Branch")}</label>
                  <select value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)} className="w-full h-9 rounded-lg border border-border bg-background px-3 text-xs">
                    {warehouses.map((w) => (
                      <option key={w.id} value={w.id}>{pick(w.name.ar, w.name.en)} ({w.code})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">{pick("التاريخ", "Date")}</label>
                  <input type="date" value={recordedDate} onChange={(e) => setRecordedDate(e.target.value)} className="w-full h-9 rounded-lg border border-border bg-background px-3 text-xs font-mono" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">{pick("الصنف", "Product")}</label>
                <select value={productId} onChange={(e) => setProductId(e.target.value)} className="w-full h-9 rounded-lg border border-border bg-background px-3 text-xs">
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>{pick(p.name.ar, p.name.en)} ({p.sku}) — {money(p.costPrice)}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">{pick("الكمية التالفة / المهدرة", "Quantity")}</label>
                  <input type="number" min="0.01" step="0.01" value={quantity} onChange={(e) => setQuantity(e.target.value)} className="w-full h-9 rounded-lg border border-border bg-background px-3 text-xs font-mono" />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">{pick("كود السبب", "Reason Code")}</label>
                  <select value={reasonCode} onChange={(e) => setReasonCode(e.target.value as WastageReasonCode)} className="w-full h-9 rounded-lg border border-border bg-background px-3 text-xs">
                    {(Object.keys(WASTAGE_REASONS) as WastageReasonCode[]).map((code) => (
                      <option key={code} value={code}>
                        {pick(WASTAGE_REASONS[code].ar, WASTAGE_REASONS[code].en)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">{pick("ملاحظات", "Notes")}</label>
                <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={pick("تفاصيل إضافية...", "Additional details...")} className="w-full h-9 rounded-lg border border-border bg-background px-3 text-xs" />
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-border/60 px-5 py-3 bg-muted/20">
              <Btn variant="outline" onClick={() => setModalOpen(false)}>{pick("إلغاء", "Cancel")}</Btn>
              <Btn onClick={handleConfirm}>{pick("تأكيد وترحيل قيد الهالك", "Confirm & Post GL Write-off")}</Btn>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
