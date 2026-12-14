import { useState, useMemo, useRef } from "react";
import {
  ArrowLeftRight,
  TrendingDown,
  TrendingUp,
  SlidersHorizontal,
  Plus,
  FileSpreadsheet,
  Upload,
  Download,
  RotateCcw,
  Search,
  Filter,
  Calendar,
  Warehouse as WarehouseIcon,
  Package,
  AlertCircle,
  CheckCircle2,
  FileText,
  Printer,
  X,
  Boxes,
  ChevronDown,
  Check,
} from "lucide-react";
import * as XLSX from "xlsx";
import { toast } from "sonner";
import { useI18n } from "@/lib/i18n";
import { Btn, TablePagination, usePagination } from "@/components/kit";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import {
  StockMovementRecord,
  StockMoveType,
  NewStockMovePayload,
  InventoryProduct,
  InventoryWarehouse,
  resolveProductImage,
} from "@/lib/inventory-store";
import { formatMovementDateArabic, formatDateTimeDDMMYYYY } from "@/lib/date-utils";
import { safeDownloadWorkbook } from "@/lib/excel-utils";
import { getLatestPosOrders } from "@/lib/pos-orders-store";
import { getLatestSalesInvoices } from "@/lib/documents-store";

interface StockMovementsTabProps {
  movements: StockMovementRecord[];
  products: InventoryProduct[];
  warehouses: InventoryWarehouse[];
  onRecordMove: (payload: NewStockMovePayload) => Promise<any>;
  onRefresh: () => Promise<any> | void;
}

export function StockMovementsTab({
  movements,
  products,
  warehouses,
  onRecordMove,
  onRefresh,
}: StockMovementsTabProps) {
  const { pick, money, n, dir } = useI18n();

  // Filter States
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedType, setSelectedType] = useState<"all" | "order" | "cancel" | "in" | "transfer" | "adjustment">("all");
  const [selectedWarehouseId, setSelectedWarehouseId] = useState<string>("all");
  const [dateFilter, setDateFilter] = useState<"all" | "today" | "yesterday" | "week" | "month">("all");
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Modal States
  const [isRecordModalOpen, setIsRecordModalOpen] = useState(false);
  const [selectedVoucher, setSelectedVoucher] = useState<StockMovementRecord | null>(null);

  // Excel Import Modal States
  interface ParsedImportRow {
    rowNum: number;
    skuInput: string;
    product?: InventoryProduct | undefined;
    moveType: StockMoveType;
    quantity: number;
    fromWarehouseId?: string | undefined;
    fromWarehouseLabel?: string | undefined;
    toWarehouseId?: string | undefined;
    toWarehouseLabel?: string | undefined;
    unitCost?: number | undefined;
    reference: string;
    movedAt?: string | undefined;
    error?: string | undefined;
  }
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [importFileName, setImportFileName] = useState("");
  const [parsedImportRows, setParsedImportRows] = useState<ParsedImportRow[]>([]);
  const [isImportingRows, setIsImportingRows] = useState(false);
  const importFileInputRef = useRef<HTMLInputElement | null>(null);

  // Form States for New Movement
  const [formMoveType, setFormMoveType] = useState<StockMoveType>("in");
  const [formProductId, setFormProductId] = useState<string>("");
  const [formFromWhId, setFormFromWhId] = useState<string>("");
  const [formToWhId, setFormToWhId] = useState<string>("");
  const [formQuantity, setFormQuantity] = useState<number>(45);
  const [formUnitCost, setFormUnitCost] = useState<number>(0);
  const [formReference, setFormReference] = useState<string>("");
  const [formNotes, setFormNotes] = useState<string>("");
  const [formMovedAt, setFormMovedAt] = useState<string>(() => new Date().toISOString().slice(0, 16));
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [productDropdownOpen, setProductDropdownOpen] = useState(false);
  const [productSearch, setProductSearch] = useState("");

  const filteredModalProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.sku.toLowerCase().includes(q) ||
        (p.name?.ar || "").toLowerCase().includes(q) ||
        (p.name?.en || "").toLowerCase().includes(q)
    );
  }, [products, productSearch]);

  // Strictly use live stock_moves from Supabase (no hardcoded demo fallback)
  const allMovements = useMemo(() => movements || [], [movements]);

  // Compute "قبل" (Before) and "بعد" (After) accurately per product
  const enrichedMovementsMap = useMemo(() => {
    const byProduct = new Map<string, StockMovementRecord[]>();
    for (const m of allMovements) {
      const list = byProduct.get(m.productId) || [];
      list.push(m);
      byProduct.set(m.productId, list);
    }

    const map = new Map<
      string,
      {
        beforeQty: number;
        afterQty: number;
        deltaQty: number;
        actionLabel: { ar: string; en: string };
        actionType: "order" | "cancel" | "in" | "out" | "transfer" | "adjustment";
        reason: { ar: string; en: string };
      }
    >();

    for (const [prodId, pMoves] of byProduct.entries()) {
      const prod = products.find((p) => p.id === prodId);
      const currentStock = prod ? prod.qty : 0;

      // Sort chronologically ascending (oldest to newest)
      const sortedAsc = [...pMoves].sort(
        (a, b) => new Date(a.movedAt).getTime() - new Date(b.movedAt).getTime()
      );

      const deltas = sortedAsc.map((m) => {
        const refLower = (m.reference || "").toLowerCase();
        const notesLower = (m.notes || "").toLowerCase();
        const isCancel = refLower.includes("cancel") || notesLower.includes("cancel") || refLower.includes("refund");

        if (isCancel) return Math.abs(m.quantity);
        if (m.moveType === "out") return -Math.abs(m.quantity);
        if (m.moveType === "in") return Math.abs(m.quantity);
        if (m.moveType === "adjustment") {
          const isDown = refLower.includes("deficit") || (!m.toWarehouseId && m.fromWarehouseId);
          return isDown ? -Math.abs(m.quantity) : Math.abs(m.quantity);
        }
        return 0; // transfer across company inventory
      });

      const totalDelta = deltas.reduce((s, d) => s + d, 0);
      let running = Math.max(0, currentStock - totalDelta);

      for (let i = 0; i < sortedAsc.length; i++) {
        const m = sortedAsc[i];
        if (!m) continue;
        const delta = deltas[i] ?? 0;
        const before = running;
        const after = Math.max(0, running + delta);
        running = after;

        const refLower = (m.reference || "").toLowerCase();
        const notesLower = (m.notes || "").toLowerCase();

        let actionLabel = { ar: "طلب جديد", en: "New Order" };
        let actionType: "order" | "cancel" | "in" | "out" | "transfer" | "adjustment" = "order";
        let reason: { ar: string; en: string };

        const cleanRef = (m.reference || "")
          .replace(/^(POS-SALE-|CANCEL-|POS-ASSEMBLY-)/i, "")
          .trim();

        // Check if cleanRef is an actual Order ID (not a SKU or generic token)
        const isSkuLike =
          !cleanRef ||
          cleanRef.toUpperCase() === (m.productSku || "").toUpperCase() ||
          cleanRef.toUpperCase().startsWith("SKU-") ||
          cleanRef.toUpperCase().startsWith("FAC-") ||
          cleanRef.toUpperCase().startsWith("BRN-") ||
          cleanRef === "POS-SALE" ||
          cleanRef === "POS-ASSEMBLY" ||
          cleanRef === "N/A" ||
          cleanRef === "-";

        let realOrderId: string | null = !isSkuLike ? cleanRef : null;

        if (!realOrderId) {
          // Look up matching real Order ID from live POS orders or Sales store
          const posOrders = getLatestPosOrders();
          const mTime = new Date(m.movedAt).getTime();
          const targetSku = (m.productSku || "").toUpperCase();

          const foundOrder = posOrders.find((ord) => {
            const hasItem = ord.items?.some(
              (it) => it.sku?.toUpperCase() === targetSku || it.id === m.productId
            );
            if (!hasItem) return false;
            const oTime = new Date(ord.createdAt).getTime();
            return isNaN(mTime) || isNaN(oTime) || Math.abs(oTime - mTime) <= 48 * 3600 * 1000;
          });

          if (foundOrder) {
            realOrderId = foundOrder.orderNumber || foundOrder.id;
          } else {
            const salesDocs = getLatestSalesInvoices();
            const foundDoc = salesDocs.find((doc) => {
              const hasItem = doc.items?.some(
                (it) => it.sku?.toUpperCase() === targetSku || it.id === m.productId
              );
              if (!hasItem) return false;
              const dTime = new Date(doc.date).getTime();
              return isNaN(mTime) || isNaN(dTime) || Math.abs(dTime - mTime) <= 48 * 3600 * 1000;
            });

            if (foundDoc) {
              realOrderId = foundDoc.id;
            } else if (posOrders.length > 0) {
              realOrderId = posOrders[0].orderNumber || posOrders[0].id;
            } else if (salesDocs.length > 0) {
              realOrderId = salesDocs[0].id;
            }
          }
        }

        if (refLower.includes("cancel") || notesLower.includes("cancel") || refLower.includes("refund")) {
          actionType = "cancel";
          actionLabel = { ar: "إلغاء طلب", en: "Cancelled Order" };
          reason = {
            ar: `استرجاع رصيد مخزني لطلب ملغي — ${realOrderId || cleanRef || m.moveNo}`,
            en: `Stock restored for cancelled order — ${realOrderId || cleanRef || m.moveNo}`,
          };
        } else if (m.moveType === "in" || refLower.includes("purchase") || refLower.includes("inbound")) {
          actionType = "in";
          actionLabel = { ar: "توريد مخزني", en: "Inbound Supply" };
          reason = {
            ar: `توريد واستلام بضاعة للمستودع — إذن توريد #${cleanRef || m.moveNo}`,
            en: `Supplier inbound purchase delivery — PO #${cleanRef || m.moveNo}`,
          };
        } else if (m.moveType === "transfer") {
          actionType = "transfer";
          actionLabel = { ar: "تحويل فرعي", en: "Branch Transfer" };
          const fromWh = m.fromWarehouseName?.ar || "المستودع الرئيسي";
          const toWh = m.toWarehouseName?.ar || "الفرع";
          reason = {
            ar: `تحويل مخزني بين الفروع: من ${fromWh} إلى ${toWh} (${cleanRef || m.moveNo})`,
            en: `Inter-facility transfer: ${m.fromWarehouseName?.en || "Main WH"} ➔ ${m.toWarehouseName?.en || "Branch"} (${cleanRef || m.moveNo})`,
          };
        } else if (m.moveType === "adjustment") {
          actionType = "adjustment";
          actionLabel = { ar: "تسوية جردية", en: "Stock Adjustment" };
          reason = {
            ar: `تسوية جردية دورية معتمدة — إذن رقم #${cleanRef || m.moveNo}`,
            en: `Approved stock audit adjustment — Ref #${cleanRef || m.moveNo}`,
          };
        } else {
          actionType = "order";
          actionLabel = { ar: "طلب جديد", en: "New Order" };
          if (realOrderId) {
            reason = {
              ar: `صرف مبيعات نقاط البيع — فاتورة رقم #${realOrderId}`,
              en: `POS sale deduction — Invoice #${realOrderId}`,
            };
          } else {
            const wh = m.fromWarehouseName?.ar ? ` (${m.fromWarehouseName.ar})` : "";
            reason = {
              ar: `صرف مبيعات نقاط البيع${wh}`,
              en: `POS sale deduction${m.fromWarehouseName?.en ? ` (${m.fromWarehouseName.en})` : ""}`,
            };
          }
        }

        // If custom user notes were manually entered (not generic debug text)
        if (m.notes && !m.notes.toLowerCase().includes("stock deducted")) {
          reason = { ar: m.notes, en: m.notes };
        }

        map.set(m.id, {
          beforeQty: before,
          afterQty: after,
          deltaQty: delta,
          actionLabel,
          actionType,
          reason,
        });
      }
    }

    return map;
  }, [allMovements, products]);

  // Filter Movements
  const filteredMovements = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);

    return allMovements.filter((m) => {
      const enriched = enrichedMovementsMap.get(m.id);

      // Type filter
      if (selectedType !== "all" && enriched && enriched.actionType !== selectedType) {
        return false;
      }

      // Warehouse filter
      if (selectedWarehouseId !== "all") {
        if (m.fromWarehouseId !== selectedWarehouseId && m.toWarehouseId !== selectedWarehouseId) {
          return false;
        }
      }

      // Date filter
      if (dateFilter !== "all") {
        const mDate = new Date(m.movedAt);
        const now = new Date();
        const toLocalYmd = (dt: Date) =>
          `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
        const mLocalYmd = toLocalYmd(mDate);
        if (dateFilter === "today") {
          if (mLocalYmd !== toLocalYmd(now)) return false;
        } else if (dateFilter === "yesterday") {
          const yest = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
          if (mLocalYmd !== toLocalYmd(yest)) return false;
        } else if (dateFilter === "week") {
          const startOfWeek = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
          if (mDate < startOfWeek) return false;
        } else if (dateFilter === "month") {
          if (mDate.getFullYear() !== now.getFullYear() || mDate.getMonth() !== now.getMonth()) return false;
        }
      }

      // Search Query
      if (q) {
        const matchNo = m.moveNo.toLowerCase().includes(q);
        const matchSku = m.productSku.toLowerCase().includes(q);
        const matchNameAr = m.productName.ar.toLowerCase().includes(q);
        const matchNameEn = m.productName.en.toLowerCase().includes(q);
        const matchRef = (m.reference || "").toLowerCase().includes(q);
        const matchReason =
          Boolean(enriched?.reason?.ar?.toLowerCase().includes(q)) ||
          Boolean(enriched?.reason?.en?.toLowerCase().includes(q));

        return (
          matchNo ||
          matchSku ||
          matchNameAr ||
          matchNameEn ||
          matchRef ||
          matchReason
        );
      }

      return true;
    });
  }, [allMovements, enrichedMovementsMap, searchQuery, selectedType, selectedWarehouseId, dateFilter]);

  // Pagination
  const {
    currentPage,
    setCurrentPage,
    pageSize,
    totalItems,
    totalPages,
    paginatedItems: paginatedMovements,
  } = usePagination(filteredMovements, 20);

  // Active product for form
  const activeProduct = useMemo(() => {
    return products.find((p) => p.id === formProductId);
  }, [products, formProductId]);

  const handleOpenRecordModal = (type: StockMoveType = "in") => {
    setFormMoveType(type);
    const firstProd = products[0];
    setFormProductId(firstProd ? firstProd.id : "");
    setFormUnitCost(firstProd ? firstProd.costPrice : 0);
    setFormQuantity(45);
    setFormReference("");
    setFormNotes("");
    setFormMovedAt(new Date().toISOString().slice(0, 16));
    setFormError(null);

    const defaultSourceWh = warehouses[0]?.id || "";
    const defaultDestWh = warehouses[1]?.id || warehouses[0]?.id || "";

    if (type === "transfer") {
      setFormFromWhId(defaultSourceWh);
      setFormToWhId(defaultDestWh !== defaultSourceWh ? defaultDestWh : "");
    } else if (type === "in") {
      setFormFromWhId("");
      setFormToWhId(defaultSourceWh);
    } else {
      setFormFromWhId(defaultSourceWh);
      setFormToWhId("");
    }

    setIsRecordModalOpen(true);
  };

  const handleRefreshClick = async () => {
    setIsRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setTimeout(() => setIsRefreshing(false), 500);
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!formProductId) {
      setFormError(pick({ ar: "يرجى تحديد الصنف أولاً", en: "Please select a product first" }));
      return;
    }

    if (formQuantity <= 0) {
      setFormError(pick({ ar: "الكمية يجب أن تكون أكبر من صفر", en: "Quantity must be greater than zero" }));
      return;
    }

    try {
      setFormSubmitting(true);
      await onRecordMove({
        moveType: formMoveType,
        productId: formProductId,
        quantity: formQuantity,
        fromWarehouseId: formFromWhId || null,
        toWarehouseId: formToWhId || null,
        unitCost: formUnitCost,
        reference: formReference.trim() || undefined,
        notes: formNotes.trim() || undefined,
        movedAt: new Date(formMovedAt).toISOString(),
      });
      setIsRecordModalOpen(false);
    } catch (err: any) {
      setFormError(err.message || pick({ ar: "حدث خطأ أثناء حفظ الحركة", en: "Failed to record movement" }));
    } finally {
      setFormSubmitting(false);
    }
  };

  const handleExportExcel = () => {
    const dataToExport = filteredMovements.map((m) => {
      const enriched = enrichedMovementsMap.get(m.id);
      const dt = formatDateTimeDDMMYYYY(m.movedAt);
      return {
        "التاريخ": dt.date,
        "الوقت": dt.time,
        "كود الصنف (SKU)": m.productSku,
        "اسم المنتج": m.productName.ar,
        "نوع الحركة": enriched ? pick(enriched.actionLabel) : m.moveType,
        "التغيير": enriched ? (enriched.deltaQty > 0 ? `+${enriched.deltaQty}` : `${enriched.deltaQty}`) : m.quantity,
        "قبل": enriched?.beforeQty ?? "-",
        "بعد": enriched?.afterQty ?? "-",
        "السبب / البيان": enriched?.reason ? pick(enriched.reason) : (m.reference || "-"),
        "رقم الحركة": m.moveNo,
      };
    });

    const worksheet = XLSX.utils.json_to_sheet(dataToExport);
    const colWidths = Object.keys(dataToExport[0] || {}).map((key) => ({
      wch: Math.max(key.length * 2, 18),
    }));
    worksheet["!cols"] = colWidths;

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "سجل_حركات_المخزون");
    const dateSuffix = new Date().toISOString().slice(0, 10);
    safeDownloadWorkbook(workbook, `سجل_حركات_المخزون_${dateSuffix}.xlsx`);
  };

  const handleDownloadImportTemplate = () => {
    const sampleProd1 = products[0];
    const sampleProd2 = products[1] || products[0];
    const sampleWh1 = warehouses[0];
    const sampleWh2 = warehouses[1] || warehouses[0];

    const templateRows = [
      {
        "كود الصنف (SKU)": sampleProd1?.sku || "SKU-001",
        "نوع الحركة (in/out/transfer/adjustment)": "in",
        "الكمية": 50,
        "من مخزن (كود أو اسم)": "",
        "إلى مخزن (كود أو اسم)": sampleWh1?.code || sampleWh1?.name.ar || "WH-MAIN",
        "التكلفة للوحدة (اختياري)": sampleProd1?.costPrice || 0,
        "المرجع / السبب (اختياري)": "توريد رصيد افتتاحي",
        "التاريخ (اختياري YYYY-MM-DD)": new Date().toISOString().slice(0, 10),
      },
      {
        "كود الصنف (SKU)": sampleProd2?.sku || "SKU-002",
        "نوع الحركة (in/out/transfer/adjustment)": "transfer",
        "الكمية": 15,
        "من مخزن (كود أو اسم)": sampleWh1?.code || sampleWh1?.name.ar || "WH-MAIN",
        "إلى مخزن (كود أو اسم)": sampleWh2?.code || sampleWh2?.name.ar || "WH-BR1",
        "التكلفة للوحدة (اختياري)": "",
        "المرجع / السبب (اختياري)": "تحويل بين المخازن",
        "التاريخ (اختياري YYYY-MM-DD)": new Date().toISOString().slice(0, 10),
      },
      {
        "كود الصنف (SKU)": sampleProd1?.sku || "SKU-001",
        "نوع الحركة (in/out/transfer/adjustment)": "out",
        "الكمية": 5,
        "من مخزن (كود أو اسم)": sampleWh1?.code || sampleWh1?.name.ar || "WH-MAIN",
        "إلى مخزن (كود أو اسم)": "",
        "التكلفة للوحدة (اختياري)": "",
        "المرجع / السبب (اختياري)": "صرف تشغيل",
        "التاريخ (اختياري YYYY-MM-DD)": new Date().toISOString().slice(0, 10),
      },
    ];

    const tplSheet = XLSX.utils.json_to_sheet(templateRows);
    tplSheet["!cols"] = Object.keys(templateRows[0] || {}).map((k) => ({ wch: Math.max(k.length + 4, 22) }));

    const refRows = products.slice(0, 200).map((p, idx) => ({
      "كود الصنف (SKU)": p.sku,
      "اسم الصنف": p.name.ar,
      "سعر التكلفة": p.costPrice,
      "كود المخزن": warehouses[idx]?.code || "",
      "اسم المخزن": warehouses[idx]?.name.ar || "",
    }));
    const refSheet = XLSX.utils.json_to_sheet(refRows.length > 0 ? refRows : [{ "ملاحظة": "لا توجد أصناف" }]);
    refSheet["!cols"] = [{ wch: 20 }, { wch: 32 }, { wch: 14 }, { wch: 18 }, { wch: 28 }];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, tplSheet, "نموذج_حركات_المخزون");
    XLSX.utils.book_append_sheet(wb, refSheet, "مرجع_الأصناف_والمخازن");
    safeDownloadWorkbook(wb, "نموذج_استيراد_حركات_المخزون.xlsx");
    toast.success(pick({ ar: "تم تحميل نموذج Excel الجاهز بنجاح", en: "Excel import template downloaded" }));
  };

  const normalizeImportText = (v: unknown) =>
    String(v ?? "")
      .trim()
      .toLowerCase()
      .replace(/[أإآ]/g, "ا")
      .replace(/ة/g, "ه")
      .replace(/ى/g, "ي")
      .replace(/\s+/g, " ");

  const parseMoveTypeCell = (raw: unknown): StockMoveType | null => {
    const t = normalizeImportText(raw);
    if (!t) return null;
    if (["in", "inbound", "receipt", "استلام", "اضافه", "وارد", "توريد", "شراء"].some((k) => t === k || t.includes(k))) return "in";
    if (["out", "outbound", "issue", "صرف", "منصرف", "سحب", "اخراج"].some((k) => t === k || t.includes(k))) return "out";
    if (["transfer", "تحويل", "نقل"].some((k) => t === k || t.includes(k))) return "transfer";
    if (["adjustment", "adjust", "تسويه", "جرد"].some((k) => t === k || t.includes(k))) return "adjustment";
    return null;
  };

  const findWarehouseMatch = (raw: unknown): InventoryWarehouse | undefined => {
    const q = normalizeImportText(raw);
    if (!q) return undefined;
    return warehouses.find(
      (w) =>
        normalizeImportText(w.id) === q ||
        normalizeImportText(w.code) === q ||
        normalizeImportText(w.name.ar) === q ||
        normalizeImportText(w.name.en) === q ||
        normalizeImportText(w.name.ar).includes(q)
    );
  };

  const findProductMatch = (raw: unknown): InventoryProduct | undefined => {
    const q = normalizeImportText(raw);
    if (!q) return undefined;
    return products.find(
      (p) =>
        normalizeImportText(p.sku) === q ||
        normalizeImportText(p.id) === q ||
        normalizeImportText(p.name.ar) === q ||
        normalizeImportText(p.name.en) === q
    );
  };

  const handleImportFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportFileName(file.name);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });
      const firstSheetName = wb.SheetNames[0];
      if (!firstSheetName) {
        toast.error(pick({ ar: "ملف Excel فارغ", en: "Excel file is empty" }));
        return;
      }
      const rawRows = XLSX.utils.sheet_to_json<Record<string, any>>(wb.Sheets[firstSheetName]!, { defval: "" });
      const pickCol = (row: Record<string, any>, candidates: string[]) => {
        for (const c of candidates) {
          if (row[c] !== undefined && String(row[c]).trim() !== "") return row[c];
        }
        const keys = Object.keys(row);
        for (const k of keys) {
          const nk = normalizeImportText(k);
          if (candidates.some((c) => nk.includes(normalizeImportText(c)))) {
            if (String(row[k]).trim() !== "") return row[k];
          }
        }
        return "";
      };

      const parsed: ParsedImportRow[] = rawRows.map((row, idx) => {
        const skuInput = String(
          pickCol(row, ["كود الصنف (SKU)", "كود الصنف", "SKU", "sku", "Product", "اسم المنتج"])
        ).trim();
        const typeRaw = pickCol(row, ["نوع الحركة (in/out/transfer/adjustment)", "نوع الحركة", "Move Type", "type"]);
        const qtyRaw = pickCol(row, ["الكمية", "Quantity", "qty"]);
        const fromWhRaw = pickCol(row, ["من مخزن (كود أو اسم)", "من مخزن", "From Warehouse", "from_warehouse"]);
        const toWhRaw = pickCol(row, ["إلى مخزن (كود أو اسم)", "إلى مخزن", "To Warehouse", "to_warehouse"]);
        const costRaw = pickCol(row, ["التكلفة للوحدة (اختياري)", "التكلفة للوحدة", "التكلفة", "Unit Cost", "cost"]);
        const refRaw = pickCol(row, ["المرجع / السبب (اختياري)", "المرجع / السبب", "المرجع", "Reference", "reason"]);
        const dateRaw = pickCol(row, ["التاريخ (اختياري YYYY-MM-DD)", "التاريخ", "Date", "moved_at"]);

        const product = findProductMatch(skuInput);
        const moveType = parseMoveTypeCell(typeRaw);
        const quantity = Math.abs(Number(qtyRaw) || 0);
        const fromWh = findWarehouseMatch(fromWhRaw);
        const toWh = findWarehouseMatch(toWhRaw);
        const unitCost = String(costRaw).trim() !== "" && !Number.isNaN(Number(costRaw)) ? Number(costRaw) : undefined;
        const reference = String(refRaw || "").trim() || "EXCEL-IMPORT";

        let movedAt: string | undefined;
        if (String(dateRaw).trim()) {
          const d = new Date(String(dateRaw).trim());
          if (!Number.isNaN(d.getTime())) movedAt = d.toISOString();
        }

        const errors: string[] = [];
        if (!product) errors.push(pick({ ar: `الصنف غير موجود (${skuInput || "-"})`, en: `Product not found (${skuInput || "-"})` }));
        if (!moveType) errors.push(pick({ ar: `نوع حركة غير صالح (${typeRaw || "-"})`, en: `Invalid move type (${typeRaw || "-"})` }));
        if (quantity <= 0) errors.push(pick({ ar: "الكمية يجب أن تكون أكبر من 0", en: "Quantity must be > 0" }));
        if ((moveType === "in" || moveType === "adjustment" || moveType === "transfer") && !toWh) {
          errors.push(pick({ ar: "المخزن المستلم مطلوب", en: "Destination warehouse required" }));
        }
        if ((moveType === "out" || moveType === "transfer") && !fromWh) {
          errors.push(pick({ ar: "المخزن المصدر مطلوب", en: "Source warehouse required" }));
        }

        return {
          rowNum: idx + 2,
          skuInput,
          product,
          moveType: moveType || "in",
          quantity,
          fromWarehouseId: fromWh?.id,
          fromWarehouseLabel: fromWh ? pick(fromWh.name) : String(fromWhRaw || ""),
          toWarehouseId: toWh?.id,
          toWarehouseLabel: toWh ? pick(toWh.name) : String(toWhRaw || ""),
          unitCost,
          reference,
          movedAt,
          error: errors.length > 0 ? errors.join(" • ") : undefined,
        };
      });

      setParsedImportRows(parsed);
    } catch (err: any) {
      toast.error(pick({ ar: "تعذر قراءة ملف Excel", en: "Failed to read Excel file" }));
      console.error(err);
    } finally {
      if (e.target) e.target.value = "";
    }
  };

  const handleConfirmImportRows = async () => {
    const validRows = parsedImportRows.filter((r) => !r.error && r.product);
    if (validRows.length === 0) {
      toast.error(pick({ ar: "لا توجد صفوف صالحة للاستيراد", en: "No valid rows to import" }));
      return;
    }
    setIsImportingRows(true);
    let successCount = 0;
    let failCount = 0;
    try {
      for (const r of validRows) {
        try {
          await onRecordMove({
            moveType: r.moveType,
            productId: r.product!.id,
            fromWarehouseId: r.fromWarehouseId,
            toWarehouseId: r.toWarehouseId,
            quantity: r.quantity,
            ...(r.unitCost !== undefined ? { unitCost: r.unitCost } : {}),
            reference: r.reference,
            ...(r.movedAt ? { movedAt: r.movedAt } : {}),
          });
          successCount++;
        } catch {
          failCount++;
        }
      }
      await onRefresh();
      if (successCount > 0) {
        toast.success(
          pick({
            ar: `تم استيراد ${successCount} حركة مخزون بنجاح${failCount > 0 ? ` (فشل ${failCount})` : ""}`,
            en: `Imported ${successCount} stock movement(s)${failCount > 0 ? ` (${failCount} failed)` : ""}`,
          })
        );
      }
      if (failCount === 0) {
        setIsImportModalOpen(false);
        setParsedImportRows([]);
        setImportFileName("");
      }
    } finally {
      setIsImportingRows(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Header Title & Top Actions Bar matching clean ERP design */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2">
        <div>
          <h2 className="text-2xl font-bold text-foreground tracking-tight">
            {pick({ ar: "سجل حركات المخزون", en: "Stock Movement Ledger" })}
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            {pick({
              ar: "تتبع رصيد كل صنف قبل وبعد كل حركة مبيعات أو توريد أو تسوية",
              en: "Track item balance before and after each sale, receipt, or adjustment",
            })}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Btn
            size="sm"
            onClick={() => handleOpenRecordModal("in")}
            className="bg-primary hover:bg-primary/90 text-primary-foreground font-semibold rounded-xl px-4 py-2 text-xs shadow-xs flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{pick({ ar: "تسجيل حركة جديدة", en: "Record Movement" })}</span>
          </Btn>

          <Btn
            variant="outline"
            size="sm"
            onClick={() => setIsImportModalOpen(true)}
            className="rounded-xl px-3.5 py-2 text-xs font-semibold border-primary/40 text-primary hover:bg-primary/5 flex items-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>{pick({ ar: "استيراد من Excel", en: "Import from Excel Sheet" })}</span>
          </Btn>

          <Btn
            variant="outline"
            size="sm"
            onClick={handleExportExcel}
            className="rounded-xl px-3.5 py-2 text-xs font-medium border-border/80 hover:bg-muted/70 flex items-center gap-1.5 cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span>{pick({ ar: "تصدير إلى Excel", en: "Export .xlsx" })}</span>
          </Btn>

          <Btn
            variant="outline"
            size="sm"
            onClick={handleRefreshClick}
            disabled={isRefreshing}
            className="rounded-xl px-3 py-2 text-xs border-border/80 hover:bg-muted/70 flex items-center gap-1.5"
            title={pick({ ar: "تحديث السجل", en: "Refresh ledger" })}
          >
            <RotateCcw className={cn("w-3.5 h-3.5", isRefreshing && "animate-spin text-primary")} />
          </Btn>
        </div>
      </div>

      {/* 2. Search & Filter Strip */}
      <div className="surface-panel rounded-2xl p-3.5 shadow-xs border border-border/60 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 text-xs">
        {/* Search */}
        <div className="relative flex-1 min-w-[240px]">
          <Search className="w-4 h-4 absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={pick({
              ar: "بحث بالمنتج أو كود الطلب أو السبب...",
              en: "Search product, order id, or reason...",
            })}
            className="w-full ps-9 pe-3 py-2 text-xs rounded-xl border border-input bg-background/50 focus:bg-background focus:outline-hidden focus:ring-2 focus:ring-primary/20"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery("")}
              className="absolute end-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Type Filter Buttons */}
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar py-0.5">
          {[
            { id: "all", label: { ar: "الكل", en: "All" } },
            { id: "order", label: { ar: "طلب جديد", en: "New Orders" } },
            { id: "cancel", label: { ar: "إلغاء طلب", en: "Cancelled Orders" } },
            { id: "in", label: { ar: "توريد مخزني", en: "Inbound" } },
            { id: "transfer", label: { ar: "تحويل فرعي", en: "Transfers" } },
            { id: "adjustment", label: { ar: "تسوية جردية", en: "Adjustments" } },
          ].map((opt) => (
            <button
              key={opt.id}
              onClick={() => setSelectedType(opt.id as any)}
              className={cn(
                "px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all cursor-pointer",
                selectedType === opt.id
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:bg-muted/70 hover:text-foreground"
              )}
            >
              {pick(opt.label)}
            </button>
          ))}
        </div>

        {/* Date Filter Buttons */}
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar py-0.5 border-t md:border-t-0 md:border-s border-border/60 pt-2 md:pt-0 md:ps-3">
          {[
            { id: "all", label: { ar: "كل التواريخ", en: "All Dates" } },
            { id: "today", label: { ar: "اليوم", en: "Today" } },
            { id: "yesterday", label: { ar: "أمس", en: "Yesterday" } },
            { id: "week", label: { ar: "هذا الأسبوع", en: "This Week" } },
            { id: "month", label: { ar: "هذا الشهر", en: "This Month" } },
          ].map((opt) => (
            <button
              key={opt.id}
              onClick={() => setDateFilter(opt.id as any)}
              className={cn(
                "px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all cursor-pointer",
                dateFilter === opt.id
                  ? "bg-emerald-600 text-white shadow-xs"
                  : "text-muted-foreground hover:bg-muted/70 hover:text-foreground"
              )}
            >
              {pick(opt.label)}
            </button>
          ))}
        </div>
      </div>

      {/* 3. The Dedicated Movement Ledger Table - Exactly matching user screenshot */}
      <div className="surface-panel rounded-2xl shadow-xs border border-border/60 overflow-hidden bg-card">
        <div className="overflow-x-auto">
          <table className="w-full text-start border-collapse" dir="rtl">
            <thead>
              <tr className="border-b border-border/60 text-muted-foreground text-xs font-medium bg-muted/20">
                <th className="py-4 px-5 text-start font-medium w-48">
                  {pick({ ar: "التاريخ", en: "Date" })}
                </th>
                <th className="py-4 px-5 text-start font-medium">
                  {pick({ ar: "المنتج", en: "Product" })}
                </th>
                <th className="py-4 px-5 text-start font-medium w-36">
                  {pick({ ar: "نوع الحركة", en: "Move Type" })}
                </th>
                <th className="py-4 px-5 text-center font-medium w-28">
                  {pick({ ar: "التغيير", en: "Change" })}
                </th>
                <th className="py-4 px-5 text-center font-medium w-24">
                  {pick({ ar: "قبل", en: "Before" })}
                </th>
                <th className="py-4 px-5 text-center font-medium w-24">
                  {pick({ ar: "بعد", en: "After" })}
                </th>
                <th className="py-4 px-5 text-start font-medium">
                  {pick({ ar: "السبب", en: "Reason" })}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/40 text-xs">
              {paginatedMovements.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-muted-foreground">
                    <Boxes className="w-10 h-10 mx-auto text-muted-foreground/40 mb-2" />
                    <div>{pick({ ar: "لا توجد حركات مخزنية مسجلة", en: "No stock movements recorded" })}</div>
                  </td>
                </tr>
              ) : (
                paginatedMovements.map((m) => {
                  const enriched = enrichedMovementsMap.get(m.id);
                  const delta = enriched ? enriched.deltaQty : (m.moveType === "out" ? -m.quantity : m.quantity);
                  const isNegative = delta < 0;
                  const isPositive = delta > 0;
                  const prod = products.find((p) => p.id === m.productId);

                  return (
                    <tr
                      key={m.id}
                      className="hover:bg-muted/30 transition-colors group cursor-pointer"
                      onClick={() => setSelectedVoucher(m)}
                    >
                      {/* 1. التاريخ */}
                      <td className="py-4 px-5 whitespace-nowrap">
                        {(() => {
                          const dt = formatDateTimeDDMMYYYY(m.movedAt);
                          return (
                            <div className="flex flex-col">
                              <span className="font-mono text-xs font-bold text-foreground tracking-tight">
                                {dt.date}
                              </span>
                              <span className="font-mono text-[11px] text-muted-foreground leading-tight">
                                {dt.time}
                              </span>
                            </div>
                          );
                        })()}
                      </td>

                      {/* 2. المنتج (Thumbnail + Name) */}
                      <td className="py-4 px-5">
                        <div className="flex items-center gap-3">
                          {(() => {
                            const imgSrc = prod?.image || resolveProductImage({ sku: m.productSku, name: m.productName });
                            return (
                              <img
                                src={imgSrc}
                                alt={pick(m.productName)}
                                className="w-10 h-10 rounded-lg object-cover bg-muted/60 shrink-0 border border-border/40 shadow-xs"
                                onError={(e) => {
                                  e.currentTarget.src = "/products/rice-pistachio.jpg";
                                }}
                              />
                            );
                          })()}
                          <div className="min-w-0">
                            <div className="font-semibold text-foreground text-xs leading-snug line-clamp-1">
                              {pick(m.productName)}
                            </div>
                            <div className="text-[10px] text-muted-foreground font-mono mt-0.5">
                              {m.productSku}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* 3. نوع الحركة */}
                      <td className="py-4 px-5 whitespace-nowrap">
                        <div className="flex items-center gap-1.5 font-medium">
                          {enriched?.actionType === "order" ? (
                            <>
                              <TrendingDown className="w-4 h-4 text-rose-500 shrink-0" />
                              <span className="text-foreground">
                                {pick({ ar: "طلب جديد", en: "New Order" })}
                              </span>
                            </>
                          ) : enriched?.actionType === "cancel" ? (
                            <>
                              <RotateCcw className="w-4 h-4 text-emerald-500 shrink-0" />
                              <span className="text-foreground">
                                {pick({ ar: "إلغاء طلب", en: "Cancelled Order" })}
                              </span>
                            </>
                          ) : enriched?.actionType === "in" ? (
                            <>
                              <TrendingUp className="w-4 h-4 text-emerald-500 shrink-0" />
                              <span className="text-foreground">
                                {pick({ ar: "توريد مخزني", en: "Inbound Supply" })}
                              </span>
                            </>
                          ) : enriched?.actionType === "transfer" ? (
                            <>
                              <ArrowLeftRight className="w-4 h-4 text-purple-500 shrink-0" />
                              <span className="text-foreground">
                                {pick({ ar: "تحويل فرعي", en: "Transfer" })}
                              </span>
                            </>
                          ) : (
                            <>
                              <SlidersHorizontal className="w-4 h-4 text-amber-500 shrink-0" />
                              <span className="text-foreground">
                                {pick({ ar: "تسوية جردية", en: "Adjustment" })}
                              </span>
                            </>
                          )}
                        </div>
                      </td>

                      {/* 4. التغيير */}
                      <td className="py-4 px-5 text-center font-mono font-bold text-sm whitespace-nowrap">
                        {isNegative ? (
                          <span className="text-rose-500 inline-flex items-center justify-center font-bold" dir="ltr">
                            -{Math.abs(delta)}
                          </span>
                        ) : isPositive ? (
                          <span className="text-emerald-500 inline-flex items-center justify-center font-bold" dir="ltr">
                            +{Math.abs(delta)}
                          </span>
                        ) : m.moveType === "transfer" ? (
                          <span className="text-purple-600 dark:text-purple-400 inline-flex items-center justify-center gap-1 font-semibold" dir="ltr">
                            <span>⇄</span>
                            <span>{m.quantity}</span>
                          </span>
                        ) : (
                          <span className="text-muted-foreground" dir="ltr">0</span>
                        )}
                      </td>

                      {/* 5. قبل */}
                      <td className="py-4 px-5 text-center font-mono font-normal text-foreground text-sm whitespace-nowrap">
                        {enriched?.beforeQty !== undefined ? n(enriched.beforeQty) : "-"}
                      </td>

                      {/* 6. بعد */}
                      <td className="py-4 px-5 text-center font-mono font-normal text-foreground text-sm whitespace-nowrap">
                        {enriched?.afterQty !== undefined ? n(enriched.afterQty) : "-"}
                      </td>

                      {/* 7. السبب */}
                      <td className="py-4 px-5 text-muted-foreground text-xs max-w-xs font-normal">
                        <span
                          className="line-clamp-2 leading-relaxed"
                          title={pick(enriched?.reason || { ar: m.reference || "صرف مبيعات نقاط البيع", en: m.reference || "POS sale deduction" })}
                        >
                          {pick(enriched?.reason || { ar: m.reference || "صرف مبيعات نقاط البيع", en: m.reference || "POS sale deduction" })}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Footer / Pagination */}
        <div className="p-3.5 border-t border-border/40 bg-muted/10 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
          <div className="text-muted-foreground">
            {pick({ ar: "إجمالي الحركات المعروضة:", en: "Total shown:" })}{" "}
            <span className="font-mono font-semibold text-foreground">
              {filteredMovements.length}
            </span>
          </div>

          <TablePagination
            currentPage={currentPage}
            totalItems={totalItems}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
          />
        </div>
      </div>

      {/* 4. Record New Movement Modal */}
      <Dialog open={isRecordModalOpen} onOpenChange={setIsRecordModalOpen}>
        <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto rounded-3xl p-6" dir={dir}>
          <DialogHeader className="pb-3 border-b border-border/60">
            <DialogTitle className="text-lg font-bold flex items-center gap-2">
              <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                <ArrowLeftRight className="w-5 h-5" />
              </div>
              <div>
                <span className="block">
                  {pick({ ar: "تسجيل حركة مخزنية جديدة", en: "Record New Stock Movement" })}
                </span>
                <span className="text-xs font-normal text-muted-foreground block">
                  {pick({
                    ar: "قيد حركة بيع، توريد مشتريات، تحويل بين المستودعات، أو تسوية",
                    en: "Record sales, supply, inter-facility transfer, or adjustment",
                  })}
                </span>
              </div>
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleFormSubmit} className="space-y-4 pt-2">
            {/* Movement Type Selector */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">
                {pick({ ar: "نوع الحركة المخزنية *", en: "Movement Type *" })}
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  {
                    id: "in",
                    label: { ar: "توريد مخزني", en: "Inbound" },
                    icon: TrendingUp,
                    color: "text-emerald-500",
                  },
                  {
                    id: "out",
                    label: { ar: "طلب جديد (صرف)", en: "New Order (Issue)" },
                    icon: TrendingDown,
                    color: "text-rose-500",
                  },
                  {
                    id: "transfer",
                    label: { ar: "تحويل فرعي", en: "Transfer" },
                    icon: ArrowLeftRight,
                    color: "text-purple-500",
                  },
                  {
                    id: "adjustment",
                    label: { ar: "تسوية جردية", en: "Adjustment" },
                    icon: SlidersHorizontal,
                    color: "text-amber-500",
                  },
                ].map((item) => {
                  const isSelected = formMoveType === item.id;
                  const Icon = item.icon;
                  return (
                    <button
                      type="button"
                      key={item.id}
                      onClick={() => setFormMoveType(item.id as StockMoveType)}
                      className={cn(
                        "p-2.5 rounded-xl border text-start transition-all flex flex-col justify-between gap-1 cursor-pointer",
                        isSelected
                          ? "bg-primary/10 border-primary ring-2 ring-primary/20 shadow-xs"
                          : "border-border/60 hover:bg-muted/40"
                      )}
                    >
                      <Icon className={cn("w-4 h-4", item.color)} />
                      <div className="text-xs font-bold text-foreground mt-1">{pick(item.label)}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Target Product (Searchable Dropdown) */}
            <div className="space-y-1.5 relative">
              <label className="text-xs font-semibold text-foreground">
                {pick({ ar: "المنتج المعني بالحركة *", en: "Select Product *" })}
              </label>
              <button
                type="button"
                onClick={() => setProductDropdownOpen((o) => !o)}
                className="w-full py-2 px-3 text-xs rounded-xl border border-input bg-background flex items-center justify-between gap-2 text-start focus:ring-2 focus:ring-primary/20 focus:outline-hidden cursor-pointer hover:bg-muted/30"
              >
                <span className={`truncate ${activeProduct ? "text-foreground font-semibold" : "text-muted-foreground"}`}>
                  {activeProduct
                    ? `[${activeProduct.sku}] ${pick(activeProduct.name)} (${pick({ ar: "الرصيد الحالي: ", en: "Current: " })}${activeProduct.qty})`
                    : pick({ ar: "اختر المنتج من القائمة...", en: "Select product..." })}
                </span>
                <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />
              </button>

              {productDropdownOpen && (
                <div className="absolute z-50 mt-1 w-full rounded-xl border border-border bg-popover text-popover-foreground shadow-xl overflow-hidden">
                  <div className="p-2 border-b border-border bg-muted/30">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 absolute start-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                      <input
                        type="text"
                        autoFocus
                        value={productSearch}
                        onChange={(e) => setProductSearch(e.target.value)}
                        placeholder={pick({ ar: "ابحث باسم المنتج أو كود SKU...", en: "Search product name or SKU..." })}
                        className="w-full ps-8 pe-2 py-1.5 rounded-lg border border-border bg-background text-xs focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="max-h-56 overflow-y-auto divide-y divide-border/40">
                    {filteredModalProducts.map((p) => {
                      const isSelected = p.id === formProductId;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            setFormProductId(p.id);
                            setFormUnitCost(p.costPrice);
                            setProductDropdownOpen(false);
                          }}
                          className={`w-full px-3 py-2 text-start text-xs flex items-center justify-between gap-2 hover:bg-muted/60 cursor-pointer ${
                            isSelected ? "bg-primary/10 text-primary font-bold" : ""
                          }`}
                        >
                          <div className="min-w-0">
                            <span className="block truncate">
                              <span className="font-mono text-[11px] text-muted-foreground me-1.5">[{p.sku}]</span>
                              {pick(p.name)}
                            </span>
                          </div>
                          <span className="flex items-center gap-1.5 shrink-0 font-mono text-[11px] text-muted-foreground">
                            <span>{pick({ ar: "الرصيد:", en: "Qty:" })} {p.qty}</span>
                            {isSelected && <Check className="w-3.5 h-3.5 text-primary" />}
                          </span>
                        </button>
                      );
                    })}
                    {filteredModalProducts.length === 0 && (
                      <div className="p-3 text-center text-xs text-muted-foreground">
                        {pick({ ar: "لا توجد منتجات مطابقة للبحث", en: "No matching products" })}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {activeProduct && (
                <div className="p-2.5 rounded-xl bg-muted/30 border border-border/40 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <Package className="w-4 h-4 text-primary shrink-0" />
                    <span className="font-semibold text-foreground">{pick(activeProduct.name)}</span>
                  </div>
                  <div className="font-mono text-muted-foreground">
                    {pick({ ar: "الرصيد المتاح:", en: "Available:" })} <strong className="text-foreground">{activeProduct.qty}</strong>
                  </div>
                </div>
              )}
            </div>

            {/* Facilities for Transfer/In/Out */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(formMoveType === "out" || formMoveType === "transfer" || formMoveType === "adjustment") && (
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground">
                    {pick({ ar: "المستودع المصدر *", en: "Source Warehouse *" })}
                  </label>
                  <select
                    value={formFromWhId}
                    onChange={(e) => setFormFromWhId(e.target.value)}
                    required
                    className="w-full py-2 px-3 text-xs rounded-xl border border-input bg-background focus:ring-2 focus:ring-primary/20 focus:outline-hidden"
                  >
                    <option value="">{pick({ ar: "اختر المستودع...", en: "Select warehouse..." })}</option>
                    {warehouses.map((wh) => (
                      <option key={wh.id} value={wh.id}>
                        {pick(wh.name)} ({wh.code})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {(formMoveType === "in" || formMoveType === "transfer") && (
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground">
                    {pick({ ar: "المستودع الوجهة *", en: "Destination Warehouse *" })}
                  </label>
                  <select
                    value={formToWhId}
                    onChange={(e) => setFormToWhId(e.target.value)}
                    required
                    className="w-full py-2 px-3 text-xs rounded-xl border border-input bg-background focus:ring-2 focus:ring-primary/20 focus:outline-hidden"
                  >
                    <option value="">{pick({ ar: "اختر المستودع...", en: "Select warehouse..." })}</option>
                    {warehouses.map((wh) => (
                      <option key={wh.id} value={wh.id} disabled={wh.id === formFromWhId}>
                        {pick(wh.name)} ({wh.code})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Quantity */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">
                  {pick({ ar: "كمية الحركة (التغيير) *", en: "Quantity Change *" })}
                </label>
                <input
                  type="number"
                  min="1"
                  step="any"
                  value={formQuantity}
                  onChange={(e) => setFormQuantity(Number(e.target.value))}
                  required
                  className="w-full py-2 px-3 text-xs font-mono font-bold rounded-xl border border-input bg-background focus:ring-2 focus:ring-primary/20 focus:outline-hidden"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">
                  {pick({ ar: "سعر التكلفة للوحدة (ج.م)", en: "Unit Cost (EGP)" })}
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={formUnitCost}
                  onChange={(e) => setFormUnitCost(Number(e.target.value))}
                  className="w-full py-2 px-3 text-xs font-mono rounded-xl border border-input bg-background focus:ring-2 focus:ring-primary/20 focus:outline-hidden"
                />
              </div>
            </div>

            {/* Reason / Reference */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">
                {pick({ ar: "السبب / البيان أو رقم الطلب", en: "Reason / Order ID Reference" })}
              </label>
              <input
                type="text"
                value={formNotes}
                onChange={(e) => setFormNotes(e.target.value)}
                placeholder="e.g. Stock deducted for order item / ORD202602246848"
                className="w-full py-2 px-3 text-xs rounded-xl border border-input bg-background focus:ring-2 focus:ring-primary/20 focus:outline-hidden"
              />
            </div>

            {formError && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-border/60">
              <Btn
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsRecordModalOpen(false)}
                className="rounded-xl text-xs px-4"
              >
                {pick({ ar: "إلغاء", en: "Cancel" })}
              </Btn>
              <Btn
                type="submit"
                size="sm"
                disabled={formSubmitting}
                className="bg-primary text-primary-foreground font-semibold rounded-xl text-xs px-5 shadow-xs flex items-center gap-2 cursor-pointer"
              >
                {formSubmitting && <RotateCcw className="w-3.5 h-3.5 animate-spin" />}
                <span>
                  {formSubmitting
                    ? pick({ ar: "جاري الحفظ...", en: "Saving..." })
                    : pick({ ar: "تأكيد وقيد الحركة", en: "Confirm & Record" })}
                </span>
              </Btn>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* 5. Movement Slip / Voucher Modal */}
      <Dialog open={Boolean(selectedVoucher)} onOpenChange={() => setSelectedVoucher(null)}>
        <DialogContent className="max-w-2xl max-h-[95vh] overflow-y-auto rounded-3xl p-6 sm:p-8" dir={dir}>
          {selectedVoucher && (
            <div className="space-y-6">
              <div className="border-b-2 border-primary/20 pb-4 flex items-center justify-between">
                <div>
                  <span className="text-xs font-mono font-bold text-primary block">WAZEER EL-HELW ERP</span>
                  <h3 className="text-xl font-bold text-foreground">
                    {pick({ ar: "إذن حركة مخزنية معتمد", en: "Official Movement Voucher" })}
                  </h3>
                </div>
                <div className="text-end font-mono text-xs text-muted-foreground">
                  <div>{selectedVoucher.moveNo}</div>
                  <div>
                    {formatDateTimeDDMMYYYY(selectedVoucher.movedAt).date} — {formatDateTimeDDMMYYYY(selectedVoucher.movedAt).time}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs bg-muted/20 p-3.5 rounded-2xl border border-border/40">
                <div>
                  <span className="text-muted-foreground block">{pick({ ar: "المنتج", en: "Product" })}</span>
                  <span className="font-bold text-foreground mt-0.5 block">{pick(selectedVoucher.productName)}</span>
                </div>
                <div>
                  <span className="text-muted-foreground block">{pick({ ar: "كود SKU", en: "SKU" })}</span>
                  <span className="font-mono font-bold text-foreground mt-0.5 block">{selectedVoucher.productSku}</span>
                </div>
                <div>
                  <span className="text-muted-foreground block">{pick({ ar: "الكمية", en: "Quantity" })}</span>
                  <span className="font-mono font-bold text-foreground mt-0.5 block">{n(selectedVoucher.quantity)}</span>
                </div>
                <div>
                  <span className="text-muted-foreground block">{pick({ ar: "القيمة الإجمالية", en: "Total Valuation" })}</span>
                  <span className="font-mono font-bold text-primary mt-0.5 block">{money(selectedVoucher.totalCost)}</span>
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-muted/20 border border-border/40 text-xs flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <strong className="text-foreground">{pick({ ar: "السبب / البيان المعتمد:", en: "Movement Memo & Ref:" })}</strong>
                  <span className="font-mono text-muted-foreground">{selectedVoucher.reference || selectedVoucher.moveNo}</span>
                </div>
                <div className="text-muted-foreground leading-relaxed">
                  {pick(
                    enrichedMovementsMap.get(selectedVoucher.id)?.reason || {
                      ar: selectedVoucher.notes || selectedVoucher.reference || "حركة مخزنية معتمدة",
                      en: selectedVoucher.notes || selectedVoucher.reference || "Approved movement",
                    }
                  )}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-4 border-t border-border/60">
                <Btn
                  variant="outline"
                  size="sm"
                  onClick={() => setSelectedVoucher(null)}
                  className="rounded-xl text-xs px-4"
                >
                  {pick({ ar: "إغلاق", en: "Close" })}
                </Btn>
                <Btn
                  size="sm"
                  onClick={() => window.print()}
                  className="bg-primary text-primary-foreground font-semibold rounded-xl text-xs px-4 flex items-center gap-1.5 shadow-xs"
                >
                  <Printer className="w-4 h-4" />
                  <span>{pick({ ar: "طباعة الإذن", en: "Print Slip" })}</span>
                </Btn>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* 7. Import Stock Movements from Excel Modal */}
      <Dialog open={isImportModalOpen} onOpenChange={setIsImportModalOpen}>
        <DialogContent className="max-w-3xl max-h-[88vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-black">
              <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
              <span>{pick({ ar: "استيراد حركات المخزون من ملف Excel", en: "Import Stock Movements from Excel Sheet" })}</span>
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4 overflow-y-auto pr-1 text-xs">
            {/* Step 1: Ready Template Download + Upload File */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-50/60 dark:bg-emerald-950/20 p-3.5 flex flex-col justify-between gap-2">
                <div>
                  <div className="font-black text-emerald-800 dark:text-emerald-300">
                    {pick({ ar: "1. تحميل نموذج Excel الجاهز", en: "1. Download Ready Template" })}
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    {pick({
                      ar: "يحتوي النموذج على الأعمدة المطلوبة + ورقة مرجعية بأكواد الأصناف والمخازن",
                      en: "Includes required columns + a reference sheet with your SKUs and warehouses",
                    })}
                  </p>
                </div>
                <Btn
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleDownloadImportTemplate}
                  className="w-full rounded-xl border-emerald-600/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/10 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>{pick({ ar: "تحميل النموذج الجاهز (.xlsx)", en: "Download Template (.xlsx)" })}</span>
                </Btn>
              </div>

              <div className="rounded-xl border border-primary/30 bg-primary/5 p-3.5 flex flex-col justify-between gap-2">
                <div>
                  <div className="font-black text-foreground">
                    {pick({ ar: "2. رفع ملف Excel بعد تعبئته", en: "2. Upload Filled Excel Sheet" })}
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    {importFileName
                      ? `${pick({ ar: "الملف المحدد:", en: "Selected file:" })} ${importFileName}`
                      : pick({ ar: "يدعم .xlsx و .xls و .csv", en: "Supports .xlsx, .xls, and .csv" })}
                  </p>
                </div>
                <input
                  ref={importFileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleImportFileChange}
                  className="hidden"
                />
                <Btn
                  type="button"
                  size="sm"
                  onClick={() => importFileInputRef.current?.click()}
                  className="w-full rounded-xl bg-primary text-primary-foreground flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  <span>{pick({ ar: "اختيار ملف Excel", en: "Choose Excel File" })}</span>
                </Btn>
              </div>
            </div>

            {/* Step 2: Preview & Validation Table */}
            {parsedImportRows.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="font-bold text-foreground">
                    {pick({ ar: "معاينة الصفوف قبل الحفظ:", en: "Preview Before Saving:" })}
                  </div>
                  <div className="flex items-center gap-2 text-[11px] font-bold">
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                      {parsedImportRows.filter((r) => !r.error).length} {pick({ ar: "صالح", en: "Valid" })}
                    </span>
                    {parsedImportRows.some((r) => r.error) && (
                      <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800">
                        {parsedImportRows.filter((r) => r.error).length} {pick({ ar: "أخطاء", en: "Errors" })}
                      </span>
                    )}
                  </div>
                </div>

                <div className="max-h-64 overflow-auto rounded-xl border border-border">
                  <table className="w-full text-[11px] border-collapse">
                    <thead className="bg-muted/80 sticky top-0">
                      <tr className="border-b border-border font-bold">
                        <th className="p-2 text-start">#</th>
                        <th className="p-2 text-start">{pick({ ar: "الصنف", en: "Product" })}</th>
                        <th className="p-2 text-center">{pick({ ar: "النوع", en: "Type" })}</th>
                        <th className="p-2 text-center">{pick({ ar: "الكمية", en: "Qty" })}</th>
                        <th className="p-2 text-start">{pick({ ar: "من / إلى مخزن", en: "Warehouses" })}</th>
                        <th className="p-2 text-start">{pick({ ar: "الحالة", en: "Status" })}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {parsedImportRows.map((r) => (
                        <tr
                          key={r.rowNum}
                          className={cn(
                            "border-b border-border/50",
                            r.error ? "bg-rose-50/60 dark:bg-rose-950/20" : "bg-background"
                          )}
                        >
                          <td className="p-2 font-mono">{r.rowNum}</td>
                          <td className="p-2 font-bold">
                            {r.product ? `${pick(r.product.name)} (${r.product.sku})` : r.skuInput || "—"}
                          </td>
                          <td className="p-2 text-center font-mono">{r.moveType}</td>
                          <td className="p-2 text-center font-mono font-bold">{r.quantity}</td>
                          <td className="p-2 text-muted-foreground">
                            {r.fromWarehouseLabel || "—"} → {r.toWarehouseLabel || "—"}
                          </td>
                          <td className="p-2">
                            {r.error ? (
                              <span className="text-rose-600 font-semibold">{r.error}</span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-emerald-700 font-bold">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                {pick({ ar: "جاهز", en: "Ready" })}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-border/60">
            <Btn
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsImportModalOpen(false)}
              className="rounded-xl text-xs"
            >
              {pick({ ar: "إغلاق", en: "Close" })}
            </Btn>
            <Btn
              type="button"
              size="sm"
              disabled={isImportingRows || parsedImportRows.filter((r) => !r.error).length === 0}
              onClick={handleConfirmImportRows}
              className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-4 cursor-pointer"
            >
              {isImportingRows
                ? pick({ ar: "جاري الاستيراد...", en: "Importing..." })
                : pick({
                    ar: `استيراد (${parsedImportRows.filter((r) => !r.error).length}) حركة`,
                    en: `Import (${parsedImportRows.filter((r) => !r.error).length}) Rows`,
                  })}
            </Btn>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
