import { useState, useEffect, useMemo } from "react";
import {
  ClipboardCheck,
  Search,
  CheckCircle2,
  AlertTriangle,
  FileSpreadsheet,
  Printer,
  RotateCcw,
  Building2,
  Calendar,
  TrendingUp,
  TrendingDown,
} from "lucide-react";
import * as XLSX from "xlsx";
import { useI18n } from "@/lib/i18n";
import { Btn, DataTable, Td, TablePagination, usePagination } from "@/components/kit";
import {
  InventoryProduct,
  InventoryWarehouse,
  NewStockMovePayload,
} from "@/lib/inventory-store";
import { supabase } from "@/integrations/supabase/client";
import { safeDownloadWorkbook } from "@/lib/excel-utils";
import { toast } from "sonner";

interface StocktakingTabProps {
  products: InventoryProduct[];
  warehouses: InventoryWarehouse[];
  onRecordMove: (payload: NewStockMovePayload) => Promise<any>;
  onRefresh: () => Promise<any> | void;
}

export function StocktakingTab({
  products,
  warehouses,
  onRecordMove,
  onRefresh,
}: StocktakingTabProps) {
  const { pick, money, lang } = useI18n();

  const uniqueWarehouses = useMemo(() => {
    return Array.from(new Map(warehouses.map((w) => [pick(w.name.ar, w.name.en), w])).values());
  }, [warehouses, pick]);

  const [selectedWarehouseId, setSelectedWarehouseId] = useState<string>(() => warehouses[0]?.id || "");
  const [countDate, setCountDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [sessionRef, setSessionRef] = useState<string>(
    () => `ST-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}`
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [varianceFilter, setVarianceFilter] = useState<"all" | "variance" | "shortage" | "surplus" | "matched">("all");
  const [warehouseStockMap, setWarehouseStockMap] = useState<Record<string, number>>({});
  const [countedMap, setCountedMap] = useState<Record<string, number>>({});
  const [loadingBranchStock, setLoadingBranchStock] = useState(false);
  const [posting, setPosting] = useState(false);

  useEffect(() => {
    if (!selectedWarehouseId && warehouses[0]?.id) {
      setSelectedWarehouseId(warehouses[0].id);
    }
  }, [warehouses, selectedWarehouseId]);

  // Fetch live per-branch stock_levels from Supabase whenever selectedWarehouseId changes
  useEffect(() => {
    if (!selectedWarehouseId) return;
    let cancelled = false;
    setLoadingBranchStock(true);
    supabase
      .from("stock_levels")
      .select("product_id, quantity")
      .eq("warehouse_id", selectedWarehouseId)
      .then(({ data, error }) => {
        if (cancelled) return;
        const map: Record<string, number> = {};
        if (!error && Array.isArray(data)) {
          for (const row of data) {
            map[row.product_id] = Number(row.quantity) || 0;
          }
        }
        setWarehouseStockMap(map);
        // Reset counted inputs for the newly selected branch
        setCountedMap({});
      })
      .finally(() => {
        if (!cancelled) setLoadingBranchStock(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedWarehouseId]);

  const selectedWarehouse = useMemo(
    () => warehouses.find((w) => w.id === selectedWarehouseId),
    [warehouses, selectedWarehouseId]
  );

  const rows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products
      .filter((p) => p.trackInventory !== false)
      .map((p) => {
        const hasBranchRow = Object.prototype.hasOwnProperty.call(warehouseStockMap, p.id);
        const systemQty = hasBranchRow
          ? (warehouseStockMap[p.id] ?? 0)
          : p.warehouseId === selectedWarehouseId
          ? Number(p.qty) || 0
          : 0;
        const hasCounted = Object.prototype.hasOwnProperty.call(countedMap, p.id);
        const countedQty = hasCounted ? (countedMap[p.id] ?? 0) : systemQty;
        const diffQty = countedQty - systemQty;
        const unitCost = Number(p.costPrice) || 0;
        const diffValue = diffQty * unitCost;
        return {
          product: p,
          systemQty,
          countedQty,
          hasCounted,
          diffQty,
          unitCost,
          diffValue,
        };
      })
      .filter((row) => {
        if (q) {
          const hay = `${row.product.sku} ${row.product.name.ar} ${row.product.name.en}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        if (varianceFilter === "variance" && row.diffQty === 0) return false;
        if (varianceFilter === "shortage" && row.diffQty >= 0) return false;
        if (varianceFilter === "surplus" && row.diffQty <= 0) return false;
        if (varianceFilter === "matched" && row.diffQty !== 0) return false;
        return true;
      });
  }, [products, warehouseStockMap, countedMap, selectedWarehouseId, searchQuery, varianceFilter]);

  const summary = useMemo(() => {
    let changedCount = 0;
    let surplusQty = 0;
    let shortageQty = 0;
    let surplusVal = 0;
    let shortageVal = 0;
    for (const r of rows) {
      if (r.diffQty !== 0) changedCount++;
      if (r.diffQty > 0) {
        surplusQty += r.diffQty;
        surplusVal += r.diffValue;
      } else if (r.diffQty < 0) {
        shortageQty += Math.abs(r.diffQty);
        shortageVal += Math.abs(r.diffValue);
      }
    }
    return {
      totalItems: rows.length,
      changedCount,
      surplusQty,
      shortageQty,
      surplusVal,
      shortageVal,
      netVal: surplusVal - shortageVal,
    };
  }, [rows]);

  const { currentPage, setCurrentPage, paginatedItems } = usePagination(rows, 30);

  const handleSetCount = (productId: string, val: string) => {
    const num = val === "" ? 0 : Math.max(0, Number(val));
    setCountedMap((prev) => ({
      ...prev,
      [productId]: isNaN(num) ? 0 : num,
    }));
  };

  const handleResetCounts = () => {
    setCountedMap({});
    toast.info(pick("تمت إعادة تعيين كميات الجرد للرصيد الدفتري", "Reset counted quantities to system stock"));
  };

  const handlePostAdjustments = async () => {
    const changedRows = rows.filter((r) => r.diffQty !== 0);
    if (changedRows.length === 0) {
      toast.info(pick("لا توجد فروقات جردية للترحيل", "No stock variances to post"));
      return;
    }
    if (!selectedWarehouseId) {
      toast.error(pick("يرجى اختيار الفرع / المستودع أولاً", "Please select a branch / warehouse first"));
      return;
    }

    setPosting(true);
    try {
      for (const r of changedRows) {
        const isSurplus = r.diffQty > 0;
        await onRecordMove({
          moveType: "adjustment",
          productId: r.product.id,
          fromWarehouseId: isSurplus ? null : selectedWarehouseId,
          toWarehouseId: isSurplus ? selectedWarehouseId : null,
          quantity: Math.abs(r.diffQty),
          unitCost: r.unitCost,
          reference: sessionRef || `ST-${countDate}`,
          notes: pick(
            `تسوية جرد فرع (${selectedWarehouse ? selectedWarehouse.name.ar : selectedWarehouseId}): دفتري ${r.systemQty} -> فعلي ${r.countedQty}`,
            `Branch stocktake adjustment: System ${r.systemQty} -> Counted ${r.countedQty}`
          ),
          movedAt: new Date(countDate).toISOString(),
        });

        await supabase.from("stock_levels").upsert(
          {
            warehouse_id: selectedWarehouseId,
            product_id: r.product.id,
            quantity: r.countedQty,
          },
          { onConflict: "product_id,warehouse_id" }
        );
      }

      // Refresh local branch map & global inventory store
      setWarehouseStockMap((prev) => {
        const next = { ...prev };
        changedRows.forEach((r) => {
          next[r.product.id] = r.countedQty;
        });
        return next;
      });
      setCountedMap({});
      await onRefresh();
      toast.success(
        pick(
          `تم اعتماد وترحيل ${changedRows.length} تسوية جردية بنجاح`,
          `Successfully posted ${changedRows.length} stocktake adjustments`
        )
      );
    } catch (err: any) {
      console.error("Failed to post stocktake adjustments:", err);
      toast.error(pick("حدث خطأ أثناء ترحيل التسويات الجردية", "Error posting stocktake adjustments"));
    } finally {
      setPosting(false);
    }
  };

  const handleExportExcel = () => {
    const branchLabel = selectedWarehouse ? pick(selectedWarehouse.name.ar, selectedWarehouse.name.en) : selectedWarehouseId;
    const exportRows = rows.map((r, idx) => ({
      "#": idx + 1,
      [pick("الفرع / المستودع", "Branch / Warehouse")]: branchLabel,
      [pick("رقم الجلسة", "Session Ref")]: sessionRef,
      [pick("تاريخ الجرد", "Count Date")]: countDate,
      [pick("كود الصنف", "SKU")]: r.product.sku,
      [pick("اسم الصنف", "Product Name")]: lang === "en" ? r.product.name.en : r.product.name.ar,
      [pick("الرصيد الدفتري", "System Qty")]: r.systemQty,
      [pick("الرصيد الفعلي (الجرد)", "Counted Qty")]: r.countedQty,
      [pick("الفارق (الكمية)", "Variance Qty")]: r.diffQty,
      [pick("تكلفة الوحدة", "Unit Cost")]: r.unitCost,
      [pick("قيمة الفارق", "Variance Value")]: r.diffValue,
      [pick("الحالة", "Status")]:
        r.diffQty === 0
          ? pick("مطابق", "Matched")
          : r.diffQty > 0
          ? pick("زيادة", "Surplus")
          : pick("عجز", "Shortage"),
    }));

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(exportRows);
    XLSX.utils.book_append_sheet(wb, ws, pick("جرد الفرع", "Branch Stocktake"));
    safeDownloadWorkbook(wb, `Stocktake_${sessionRef}_${countDate}.xlsx`);
  };

  return (
    <div className="space-y-4">
      {/* Header Controls */}
      <div className="surface-panel rounded-2xl border border-border/80 p-4 space-y-3 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-primary/10 text-primary">
              <ClipboardCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-foreground">
                {pick("جلسة جرد الفروع الفعلي", "Branch Physical Stocktaking Session")}
              </h3>
              <p className="text-[11px] text-muted-foreground">
                {pick(
                  "اختر الفرع وأدخل الكميات الفعلية لمقارنتها بالرصيد الدفتري وترحيل التسويات تلقائياً",
                  "Select a branch, enter actual physical counts, review variances, and post adjustments"
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Btn variant="outline" size="sm" onClick={handleResetCounts} className="gap-1.5 text-xs">
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{pick("إعادة تعيين", "Reset")}</span>
            </Btn>
            <Btn variant="outline" size="sm" onClick={handleExportExcel} className="gap-1.5 text-xs text-emerald-700 border-emerald-600/30 hover:bg-emerald-500/10">
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>{pick("تصدير محضر الجرد", "Export Excel")}</span>
            </Btn>
            <Btn variant="outline" size="sm" onClick={() => window.print()} className="gap-1.5 text-xs">
              <Printer className="w-3.5 h-3.5" />
              <span>{pick("طباعة", "Print")}</span>
            </Btn>
            <Btn
              size="sm"
              onClick={handlePostAdjustments}
              disabled={posting || summary.changedCount === 0}
              className="gap-1.5 text-xs"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>
                {posting
                  ? pick("جاري الترحيل...", "Posting...")
                  : pick(`اعتماد وترحيل (${summary.changedCount})`, `Post Adjustments (${summary.changedCount})`)}
              </span>
            </Btn>
          </div>
        </div>

        {/* Branch / Date / Ref / Filter */}
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5 pt-2 border-t border-border/50">
          <div>
            <label className="block text-[10px] font-bold text-muted-foreground mb-1 flex items-center gap-1">
              <Building2 className="w-3 h-3" />
              <span>{pick("الفرع / المستودع", "Branch / Warehouse")}</span>
            </label>
            <select
              value={selectedWarehouseId}
              onChange={(e) => setSelectedWarehouseId(e.target.value)}
              className="w-full rounded-xl border border-border bg-background px-2.5 py-2 text-xs font-bold"
            >
              {uniqueWarehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {pick(w.name.ar, w.name.en)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-muted-foreground mb-1 flex items-center gap-1">
              <Calendar className="w-3 h-3" />
              <span>{pick("تاريخ الجرد", "Stocktake Date")}</span>
            </label>
            <input
              type="date"
              value={countDate}
              onChange={(e) => setCountDate(e.target.value)}
              className="w-full rounded-xl border border-border bg-background px-2.5 py-2 text-xs font-mono"
            />
          </div>

          <div>
            <label className="block text-[10px] font-bold text-muted-foreground mb-1">
              {pick("مرجع الجرد", "Session Ref")}
            </label>
            <input
              type="text"
              value={sessionRef}
              onChange={(e) => setSessionRef(e.target.value)}
              className="w-full rounded-xl border border-border bg-background px-2.5 py-2 text-xs font-mono"
            />
          </div>

          <div>
            <label className="block text-[10px] font-bold text-muted-foreground mb-1">
              {pick("بحث عن صنف", "Search Item")}
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-muted-foreground absolute start-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder={pick("كود أو اسم الصنف...", "SKU or name...")}
                className="w-full rounded-xl border border-border bg-background ps-8 pe-2.5 py-2 text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-muted-foreground mb-1">
              {pick("تصفية الفروقات", "Filter Variances")}
            </label>
            <select
              value={varianceFilter}
              onChange={(e) => {
                setVarianceFilter(e.target.value as any);
                setCurrentPage(1);
              }}
              className="w-full rounded-xl border border-border bg-background px-2.5 py-2 text-xs font-semibold"
            >
              <option value="all">{pick("جميع الأصناف", "All Items")}</option>
              <option value="variance">{pick("أصناف بها فروقات فقط", "Variances Only")}</option>
              <option value="shortage">{pick("عجز فقط (-)", "Shortages Only (-)")}</option>
              <option value="surplus">{pick("زيادة فقط (+)", "Surplus Only (+)")}</option>
              <option value="matched">{pick("مطابق فقط", "Matched Only")}</option>
            </select>
          </div>
        </div>
      </div>

      {/* Variance KPI Strip */}
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        <div className="surface-panel rounded-xl p-3.5 border border-border/60">
          <span className="text-[11px] text-muted-foreground block">{pick("الأصناف المعروضة", "Items in Scope")}</span>
          <div className="text-lg font-mono font-black mt-0.5">{summary.totalItems}</div>
          <span className="text-[10px] text-muted-foreground">
            {pick(`${summary.changedCount} صنف به فارق`, `${summary.changedCount} items with variance`)}
          </span>
        </div>

        <div className="surface-panel rounded-xl p-3.5 border border-emerald-500/20 bg-emerald-500/5">
          <span className="text-[11px] text-emerald-700 dark:text-emerald-400 flex items-center gap-1 font-semibold">
            <TrendingUp className="w-3.5 h-3.5" />
            {pick("إجمالي الزيادة (+)", "Total Surplus (+)")}
          </span>
          <div className="text-lg font-mono font-black text-emerald-600 mt-0.5">+{summary.surplusQty}</div>
          <span className="text-[10px] font-mono text-emerald-700/80">{money(summary.surplusVal)}</span>
        </div>

        <div className="surface-panel rounded-xl p-3.5 border border-rose-500/20 bg-rose-500/5">
          <span className="text-[11px] text-rose-700 dark:text-rose-400 flex items-center gap-1 font-semibold">
            <TrendingDown className="w-3.5 h-3.5" />
            {pick("إجمالي العجز (-)", "Total Shortage (-)")}
          </span>
          <div className="text-lg font-mono font-black text-rose-600 mt-0.5">-{summary.shortageQty}</div>
          <span className="text-[10px] font-mono text-rose-700/80">{money(summary.shortageVal)}</span>
        </div>

        <div className="surface-panel rounded-xl p-3.5 border border-border/60">
          <span className="text-[11px] text-muted-foreground block">{pick("صافي فارق القيمة", "Net Variance Value")}</span>
          <div className={`text-lg font-mono font-black mt-0.5 ${summary.netVal < 0 ? "text-rose-600" : summary.netVal > 0 ? "text-emerald-600" : "text-foreground"}`}>
            {summary.netVal > 0 ? "+" : ""}
            {money(summary.netVal)}
          </div>
          <span className="text-[10px] text-muted-foreground">
            {loadingBranchStock ? pick("جاري تحميل رصيد الفرع...", "Loading branch stock...") : pick("محسوب بسعر التكلفة", "Valued at cost price")}
          </span>
        </div>
      </div>

      {/* Stocktake Table */}
      <div className="surface-panel rounded-2xl border border-border/80 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <DataTable
            head={[
              pick("الكود", "SKU"),
              pick("الصنف", "Product"),
              pick("الرصيد الدفتري", "System Qty"),
              pick("الرصيد الفعلي (الجرد)", "Counted Qty"),
              pick("الفارق", "Variance"),
              pick("قيمة الفارق", "Variance Value"),
              pick("الحالة", "Status"),
            ]}
          >
            {paginatedItems.length === 0 ? (
              <tr>
                <Td colSpan={7} className="text-center py-8 text-muted-foreground text-xs">
                  {pick("لا توجد أصناف مطابقة للبحث أو التصفية", "No matching items found")}
                </Td>
              </tr>
            ) : (
              paginatedItems.map((r) => (
                <tr key={r.product.id} className="border-b border-border/50 hover:bg-muted/30">
                  <Td className="font-mono text-xs">{r.product.sku}</Td>
                  <Td className="font-bold text-xs">{lang === "en" ? r.product.name.en : r.product.name.ar}</Td>
                  <Td className="font-mono text-xs font-semibold">{r.systemQty}</Td>
                  <Td>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={r.countedQty}
                      onChange={(e) => handleSetCount(r.product.id, e.target.value)}
                      className={`w-24 rounded-lg border px-2 py-1 text-xs font-mono font-bold focus:outline-none focus:ring-2 focus:ring-primary/30 ${
                        r.diffQty !== 0
                          ? "border-primary bg-primary/5 text-primary"
                          : "border-border bg-background text-foreground"
                      }`}
                    />
                  </Td>
                  <Td className={`font-mono text-xs font-black ${r.diffQty > 0 ? "text-emerald-600" : r.diffQty < 0 ? "text-rose-600" : "text-muted-foreground"}`}>
                    {r.diffQty > 0 ? `+${r.diffQty}` : r.diffQty}
                  </Td>
                  <Td className={`font-mono text-xs font-bold ${r.diffValue > 0 ? "text-emerald-600" : r.diffValue < 0 ? "text-rose-600" : "text-muted-foreground"}`}>
                    {r.diffValue > 0 ? "+" : ""}
                    {money(r.diffValue)}
                  </Td>
                  <Td>
                    {r.diffQty === 0 ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-500/10 text-slate-600 dark:text-slate-400">
                        <CheckCircle2 className="w-3 h-3" />
                        {pick("مطابق", "Matched")}
                      </span>
                    ) : r.diffQty > 0 ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
                        <TrendingUp className="w-3 h-3" />
                        {pick("زيادة", "Surplus")}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/15 text-rose-700 dark:text-rose-400">
                        <AlertTriangle className="w-3 h-3" />
                        {pick("عجز", "Shortage")}
                      </span>
                    )}
                  </Td>
                </tr>
              ))
            )}
          </DataTable>
        </div>

        <div className="p-3 border-t border-border/50">
          <TablePagination
            currentPage={currentPage}
            totalItems={rows.length}
            pageSize={30}
            onPageChange={setCurrentPage}
            itemLabel={{ ar: "صنف", en: "Items" }}
          />
        </div>
      </div>
    </div>
  );
}
