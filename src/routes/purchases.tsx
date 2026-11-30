import { useState, useRef, useMemo } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  Plus,
  Edit2,
  Trash2,
  CheckCircle2,
  Users,
  ExternalLink,
  Eye,
  Upload,
  Download,
  AlertTriangle,
  Search,
  RotateCcw,
  FileSpreadsheet,
  BarChart3,
  Package,
  Building2,
  Calendar,
  ShoppingCart,
  Printer,
  ClipboardCheck,
  PackageCheck,
  ShieldAlert,
  X,
} from "lucide-react";
import * as XLSX from "xlsx";
import { safeDownloadWorkbook } from "@/lib/excel-utils";
import { useI18n } from "@/lib/i18n";
import { usePermission } from "@/lib/auth-store";
import { Btn, DataTable, KpiCard, PageHeader, Panel, StatusPill, Td, TablePagination, usePagination } from "@/components/kit";
import { usePurchasesStore, type BizDocument } from "@/lib/documents-store";
import { useInventoryStore } from "@/lib/inventory-store";
import { useDispatchStore } from "@/lib/dispatch-store";
import { useThreeWayMatchStore, canPayPurchaseOrder, type GrnItem } from "@/lib/three-way-match-store";
import { useJournalStore } from "@/lib/accounting-store";
import { useReturnsStore, type ReturnNoteItem } from "@/lib/returns-store";
import { DocumentFormModal, ConfirmDeleteDialog } from "@/components/documents/DocumentFormModal";

export const Route = createFileRoute("/purchases")({
  head: () => ({
    meta: [
      { title: "Purchases — Hafez ERP" },
      {
        name: "description",
        content: "Purchase orders, supplier balances and AI document extraction from PDFs and receipts.",
      },
      { property: "og:title", content: "Purchases — Hafez ERP" },
      { property: "og:description", content: "Purchase orders and supplier document processing." },
    ],
  }),
  component: Purchases,
});

function Purchases() {
  const { t, pick, money, lang } = useI18n();
  const { canPerformAction } = usePermission();
  const canCreatePurchase = canPerformAction("purchase.create");
  const canPayPurchase = canPerformAction("purchase.pay") || canPerformAction("payment.approve");
  const canApproveOverride = canPerformAction("payment.approve");
  const navigate = useNavigate();
  const { documents, addDocument, updateDocument, deleteDocument, markPaid, nextCode } =
    usePurchasesStore();
  const { products: inventoryProducts, warehouses: inventoryWarehouses, recordStockMove } = useInventoryStore();
  const { addOrder: addDispatchOrder } = useDispatchStore();
  const { recordGrn, recordVendorBillMatch, overrideMatchDiscrepancy, getMatchForPo } = useThreeWayMatchStore();
  const { addEntries: addJournalEntries } = useJournalStore();
  const { debitNotes, addReturnNote } = useReturnsStore();

  const [grnPo, setGrnPo] = useState<BizDocument | null>(null);
  const [grnWarehouseId, setGrnWarehouseId] = useState("");
  const [grnQtyMap, setGrnQtyMap] = useState<Record<string, number>>({});
  const [grnCostMap, setGrnCostMap] = useState<Record<string, number>>({});
  const [matchPo, setMatchPo] = useState<BizDocument | null>(null);
  const [vendorBillNo, setVendorBillNo] = useState("");
  const [vendorBillAmount, setVendorBillAmount] = useState("");
  const [overrideReason, setOverrideReason] = useState("");
  const [debitPo, setDebitPo] = useState<BizDocument | null>(null);
  const [debitQtyMap, setDebitQtyMap] = useState<Record<string, number>>({});
  const [debitWarehouseId, setDebitWarehouseId] = useState("");
  const [debitReason, setDebitReason] = useState("");

  const [activeTab, setActiveTab] = useState<"orders" | "bills" | "analytics" | "reorder" | "debit_notes">("orders");
  const [billStatusFilter, setBillStatusFilter] = useState<"all" | "overdue" | "partial" | "paid" | "draft">("all");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<BizDocument | null>(null);
  const [deleting, setDeleting] = useState<BizDocument | null>(null);
  const [importMsg, setImportMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Filters state
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedSupplier, setSelectedSupplier] = useState("all");
  const [selectedBranch, setSelectedBranch] = useState("all");
  const [selectedStatus, setSelectedStatus] = useState("all");
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState("all");
  const [datePreset, setDatePreset] = useState<"all" | "today" | "yesterday" | "week" | "month">("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  // Filter options derived dynamically
  const supplierOptions = useMemo(() => {
    const set = new Set<string>();
    documents.forEach((d) => {
      const name = pick(d.party.ar, d.party.en);
      if (name) set.add(name);
    });
    return Array.from(set).sort();
  }, [documents, pick]);

  const branchOptions = useMemo(() => {
    const set = new Set<string>();
    documents.forEach((d) => {
      if (d.branch) set.add(pick(d.branch.ar, d.branch.en));
    });
    return Array.from(set).sort();
  }, [documents, pick]);

  const filteredDocuments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const todayStr = new Date().toISOString().slice(0, 10);
    const yesterdayDate = new Date();
    yesterdayDate.setDate(yesterdayDate.getDate() - 1);
    const yesterdayStr = yesterdayDate.toISOString().slice(0, 10);
    const weekAgo = new Date();
    weekAgo.setDate(weekAgo.getDate() - 7);
    const weekAgoStr = weekAgo.toISOString().slice(0, 10);
    const monthPrefix = todayStr.slice(0, 7);

    return documents.filter((po) => {
      if (q) {
        const hay = [
          po.id,
          po.party.ar,
          po.party.en,
          po.branch?.ar || "",
          po.branch?.en || "",
          po.notes || "",
          ...(po.items || []).map((it) => `${it.sku} ${it.name.ar} ${it.name.en}`),
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }

      if (selectedSupplier !== "all" && pick(po.party.ar, po.party.en) !== selectedSupplier) return false;
      if (selectedBranch !== "all" && (!po.branch || pick(po.branch.ar, po.branch.en) !== selectedBranch)) return false;
      if (selectedStatus !== "all" && po.status !== selectedStatus) return false;
      if (selectedPaymentMethod !== "all" && (po.paymentMethod || "cash") !== selectedPaymentMethod) return false;

      if (datePreset === "today" && po.date !== todayStr) return false;
      if (datePreset === "yesterday" && po.date !== yesterdayStr) return false;
      if (datePreset === "week" && po.date < weekAgoStr) return false;
      if (datePreset === "month" && !po.date.startsWith(monthPrefix)) return false;

      if (dateFrom && po.date < dateFrom) return false;
      if (dateTo && po.date > dateTo) return false;

      return true;
    });
  }, [documents, searchQuery, selectedSupplier, selectedBranch, selectedStatus, selectedPaymentMethod, datePreset, dateFrom, dateTo, pick]);

  const hasActiveFilters =
    searchQuery.trim() !== "" ||
    selectedSupplier !== "all" ||
    selectedBranch !== "all" ||
    selectedStatus !== "all" ||
    selectedPaymentMethod !== "all" ||
    datePreset !== "all" ||
    dateFrom !== "" ||
    dateTo !== "";

  const resetFilters = () => {
    setSearchQuery("");
    setSelectedSupplier("all");
    setSelectedBranch("all");
    setSelectedStatus("all");
    setSelectedPaymentMethod("all");
    setDatePreset("all");
    setDateFrom("");
    setDateTo("");
  };

  const {
    currentPage: poPage,
    setCurrentPage: setPoPage,
    paginatedItems: paginatedPurchases,
  } = usePagination(filteredDocuments, 30);

  const total = filteredDocuments.reduce((s, i) => s + (Number(i.amount) || 0), 0);
  const totalPayables = filteredDocuments.reduce((s, i) => s + (Number(i.balance) || 0), 0);
  const totalPaid = Math.max(0, total - totalPayables);
  const overdueCount = filteredDocuments.filter((i) => i.status === "overdue").length;

  // Analytics aggregations
  const analytics = useMemo(() => {
    const supplierMap = new Map<string, { name: string; count: number; total: number; balance: number; paid: number }>();
    const branchMap = new Map<string, { name: string; count: number; total: number }>();
    const itemMap = new Map<string, { sku: string; name: string; qty: number; total: number }>();
    const monthMap = new Map<string, { month: string; total: number; count: number }>();
    const statusCounts: Record<string, { count: number; total: number }> = {
      paid: { count: 0, total: 0 },
      partial: { count: 0, total: 0 },
      draft: { count: 0, total: 0 },
      overdue: { count: 0, total: 0 },
    };

    for (const po of filteredDocuments) {
      const amt = Number(po.amount) || 0;
      const bal = Number(po.balance) || 0;
      const paid = Math.max(0, amt - bal);

      const sName = pick(po.party.ar, po.party.en) || "—";
      const sPrev = supplierMap.get(sName) || { name: sName, count: 0, total: 0, balance: 0, paid: 0 };
      sPrev.count += 1;
      sPrev.total += amt;
      sPrev.balance += bal;
      sPrev.paid += paid;
      supplierMap.set(sName, sPrev);

      const bName = po.branch ? pick(po.branch.ar, po.branch.en) : pick("الفرع الرئيسي", "Main Branch");
      const bPrev = branchMap.get(bName) || { name: bName, count: 0, total: 0 };
      bPrev.count += 1;
      bPrev.total += amt;
      branchMap.set(bName, bPrev);

      const st = statusCounts[po.status] || { count: 0, total: 0 };
      st.count += 1;
      st.total += amt;
      statusCounts[po.status] = st;

      const mKey = (po.date || "").slice(0, 7) || "N/A";
      const mPrev = monthMap.get(mKey) || { month: mKey, total: 0, count: 0 };
      mPrev.total += amt;
      mPrev.count += 1;
      monthMap.set(mKey, mPrev);

      for (const it of po.items || []) {
        const key = it.sku || pick(it.name.ar, it.name.en);
        const iPrev = itemMap.get(key) || {
          sku: it.sku || "—",
          name: pick(it.name.ar, it.name.en),
          qty: 0,
          total: 0,
        };
        iPrev.qty += Number(it.quantity) || 0;
        iPrev.total += Number(it.total) || (Number(it.quantity) || 0) * (Number(it.unitPrice) || 0);
        itemMap.set(key, iPrev);
      }
    }

    return {
      topSuppliers: Array.from(supplierMap.values()).sort((a, b) => b.total - a.total).slice(0, 8),
      byBranch: Array.from(branchMap.values()).sort((a, b) => b.total - a.total),
      topItems: Array.from(itemMap.values()).sort((a, b) => b.total - a.total).slice(0, 10),
      monthlyTrend: Array.from(monthMap.values()).sort((a, b) => a.month.localeCompare(b.month)).slice(-6),
      statusCounts,
    };
  }, [filteredDocuments, pick]);

  // Low-stock items eligible for auto-PO (using real InventoryProduct qty & minStock)
  const lowStockItems = useMemo(() => {
    return (inventoryProducts || [])
      .filter((p) => {
        if (p.trackInventory === false) return false;
        const stock = Number(p.qty) || 0;
        const reorder = Number(p.minStock) || 10;
        return stock <= reorder;
      })
      .sort((a, b) => (Number(a.qty) || 0) - (Number(b.qty) || 0));
  }, [inventoryProducts]);

  const handleExportPurchasesExcel = () => {
    const summaryRows = filteredDocuments.map((po, idx) => ({
      "#": idx + 1,
      [pick("رقم أمر الشراء", "PO #")]: po.id,
      [pick("التاريخ", "Date")]: po.date,
      [pick("تاريخ الاستحقاق", "Due Date")]: po.dueDate || po.date,
      [pick("المورد", "Supplier")]: pick(po.party.ar, po.party.en),
      [pick("الفرع / المستودع", "Branch / Warehouse")]: po.branch ? pick(po.branch.ar, po.branch.en) : "—",
      [pick("طريقة الدفع", "Payment Method")]: po.paymentMethod || "cash",
      [pick("الحالة", "Status")]: po.status,
      [pick("الإجمالي", "Total Amount")]: Number(po.amount) || 0,
      [pick("المسدد", "Paid")]: Math.max(0, (Number(po.amount) || 0) - (Number(po.balance) || 0)),
      [pick("المتبقي", "Balance Due")]: Number(po.balance) || 0,
      [pick("ملاحظات", "Notes")]: po.notes || "",
    }));

    const itemRows: Array<Record<string, any>> = [];
    filteredDocuments.forEach((po) => {
      (po.items || []).forEach((it) => {
        itemRows.push({
          [pick("رقم أمر الشراء", "PO #")]: po.id,
          [pick("التاريخ", "Date")]: po.date,
          [pick("المورد", "Supplier")]: pick(po.party.ar, po.party.en),
          [pick("كود الصنف", "SKU")]: it.sku,
          [pick("اسم الصنف", "Item Name")]: pick(it.name.ar, it.name.en),
          [pick("الكمية", "Quantity")]: it.quantity,
          [pick("سعر الوحدة", "Unit Price")]: it.unitPrice,
          [pick("الإجمالي", "Line Total")]: it.total,
        });
      });
    });

    const wb = XLSX.utils.book_new();
    const ws1 = XLSX.utils.json_to_sheet(summaryRows);
    XLSX.utils.book_append_sheet(wb, ws1, pick("أوامر الشراء", "Purchase Orders"));
    if (itemRows.length > 0) {
      const ws2 = XLSX.utils.json_to_sheet(itemRows);
      XLSX.utils.book_append_sheet(wb, ws2, pick("تفاصيل الأصناف", "PO Line Items"));
    }
    safeDownloadWorkbook(wb, `Purchases_Report_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const handleCreateAutoPoForLowStock = async (itemsToOrder: typeof lowStockItems) => {
    if (itemsToOrder.length === 0) return;
    const lineItems = itemsToOrder.map((p, idx) => {
      const targetQty = Math.max(10, (Number(p.minStock) || 10) * 2 - (Number(p.qty) || 0));
      const unitCost = Number(p.costPrice) || Number(p.sellingPrice) || 100;
      return {
        id: `auto-${Date.now()}-${idx}`,
        sku: p.sku,
        name: { ar: p.name.ar, en: p.name.en },
        quantity: targetQty,
        unit: { ar: "وحدة", en: "unit" },
        unitPrice: unitCost,
        total: targetQty * unitCost,
      };
    });
    const totalAmt = lineItems.reduce((s, it) => s + it.total, 0);
    const created = await addDocument({
      party: { ar: "مورد توريد خامات (إعادة طلب)", en: "Raw Materials Supplier (Auto Reorder)" },
      date: new Date().toISOString().slice(0, 10),
      amount: totalAmt,
      balance: totalAmt,
      status: "draft",
      paymentMethod: "bank_transfer",
      notes: pick(
        `أمر شراء تلقائي لتغطية ${itemsToOrder.length} صنف وصل للحد الأدنى`,
        `Auto-generated PO for ${itemsToOrder.length} low-stock items`,
      ),
      branch: { ar: "المستودع الرئيسي", en: "Main Warehouse" },
      items: lineItems,
    });
    setImportMsg({
      type: "success",
      text: pick(`تم إنشاء مسودة أمر الشراء ${created.id} بنجاح`, `Draft PO ${created.id} created successfully`),
    });
    setTimeout(() => setImportMsg(null), 4000);
    setEditing(created);
    setFormOpen(true);
  };

  const handleDownloadTemplate = () => {
    const sampleRows = [
      {
        "رقم_الطلب_ID": "PO-1001",
        "المورد_Supplier": "شركة التوريدات العالمية",
        "الفرع_Branch": "الفرع الرئيسي",
        "التاريخ_Date": "2026-10-01",
        "كود_الصنف_SKU": "SKU-P001",
        "اسم_الصنف_ItemName": "مواد خام أ",
        "الكمية_Qty": 100,
        "سعر_الوحدة_Price": 50,
        "الوحدة_Unit": "كجم",
        "طريقة_الدفع_PaymentMethod": "bank_transfer",
        "المدفوع_Paid": 5000,
        "حالة_السداد_Status": "paid"
      },
      {
        "رقم_الطلب_ID": "PO-1002",
        "المورد_Supplier": "مصنع الحديد",
        "الفرع_Branch": "مستودع الشرق",
        "التاريخ_Date": "2026-10-02",
        "كود_الصنف_SKU": "SKU-P002",
        "اسم_الصنف_ItemName": "حديد تسليح",
        "الكمية_Qty": 20,
        "سعر_الوحدة_Price": 1500,
        "الوحدة_Unit": "طن",
        "طريقة_الدفع_PaymentMethod": "check",
        "المدفوع_Paid": 15000,
        "حالة_السداد_Status": "partial"
      }
    ];
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(sampleRows);
    XLSX.utils.book_append_sheet(wb, ws, "المشتريات_Purchases");
    safeDownloadWorkbook(wb, "نموذج_استيراد_المشتريات_الشامل.xlsx");
  };

  const handleImportExcel = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const data = new Uint8Array(evt.target?.result as ArrayBuffer);
        const wb = XLSX.read(data, { type: "array" });
        const sheetName = wb.SheetNames[0];
        if (!sheetName) return;
        const sheet = wb.Sheets[sheetName];
        if (!sheet) return;
        const rawRows = XLSX.utils.sheet_to_json(sheet) as Record<string, any>[];

        const grouped = rawRows.reduce((acc: Record<string, Record<string, any>[]>, row: Record<string, any>, idx: number) => {
          const rawId = String(row["رقم_الطلب_ID"] || row["رقم_الفاتورة_ID"] || row["ID"] || `PO-IMP-${Date.now()}-${idx}`).trim();
          if (!acc[rawId]) acc[rawId] = [];
          acc[rawId].push(row);
          return acc;
        }, {});

        let count = 0;
        for (const [poId, rows] of Object.entries(grouped)) {
          const firstRow = rows[0] || {};
          const rawSupplier = String(firstRow["المورد_Supplier"] || firstRow["العميل_Customer"] || firstRow["Supplier"] || "مورد عام").trim();
          const rawBranch = String(firstRow["الفرع_Branch"] || firstRow["Branch"] || "").trim();
          const rawDate = String(firstRow["التاريخ_Date"] || firstRow["Date"] || new Date().toISOString().slice(0, 10)).trim();
          const rawPaymentMethod = String(firstRow["طريقة_الدفع_PaymentMethod"] || firstRow["PaymentMethod"] || "cash").trim();
          const rawPaid = Number(firstRow["المدفوع_Paid"] || firstRow["Paid"]) || 0;
          let rawStatus = String(firstRow["حالة_السداد_Status"] || firstRow["Status"] || "").trim().toLowerCase();

          const items = rows.map((r: Record<string, any>, i: number) => {
            const qty = Number(r["الكمية_Qty"] || r["Qty"]) || 1;
            const price = Number(r["سعر_الوحدة_Price"] || r["Price"]) || 0;
            const unit = String(r["الوحدة_Unit"] || r["Unit"] || "قطعة").trim();
            return {
              id: `itm-${Date.now()}-${i}`,
              sku: String(r["كود_الصنف_SKU"] || r["SKU"] || `SKU-${i+1}`).trim(),
              name: { ar: String(r["اسم_الصنف_ItemName"] || r["ItemName"] || "صنف مستورد").trim(), en: "Imported Item" },
              quantity: qty,
              unit: { ar: unit, en: unit === "قطعة" ? "pcs" : unit },
              unitPrice: price,
              total: qty * price
            };
          });

          const totalAmount = items.reduce((sum: number, item: any) => sum + item.total, 0);

          if (!["draft", "partial", "paid", "overdue"].includes(rawStatus)) {
            if (rawPaid >= totalAmount && totalAmount > 0) rawStatus = "paid";
            else if (rawPaid > 0 && rawPaid < totalAmount) rawStatus = "partial";
            else rawStatus = "draft";
          }
          
          const newDoc: Omit<BizDocument, "id"> & { id: string } = {
            id: poId,
            date: rawDate,
            party: { ar: rawSupplier, en: rawSupplier },
            ...(rawBranch ? { branch: { ar: rawBranch, en: rawBranch } } : {}),
            amount: totalAmount,
            balance: Math.max(0, totalAmount - rawPaid),
            status: rawStatus as any,
            paymentMethod: rawPaymentMethod,
            items
          };
          const created = await addDocument(newDoc);
          
          // Auto-create Dispatch Order
          addDispatchOrder({
            date: created.date,
            branch: created.branch || { ar: "الفرع الرئيسي", en: "Main Branch" },
            linkedDoc: { type: "purchase", id: created.id },
            status: "draft",
            totalItems: created.items?.reduce((sum: number, item: any) => sum + item.quantity, 0) || 0,
            items: [],
          });
          count++;
        }

        setImportMsg({ type: "success", text: pick(`تم استيراد ${count} أمر شراء بنجاح`, `Successfully imported ${count} purchase orders`) });
        setTimeout(() => setImportMsg(null), 4000);
      } catch (err) {
        console.error(err);
        setImportMsg({ type: "error", text: pick("حدث خطأ أثناء الاستيراد", "Error during import") });
      }
    };
    reader.readAsArrayBuffer(file);
    e.target.value = "";
  };

  const openNew = () => {
    setEditing(null);
    setFormOpen(true);
  };

  const handleProtectedPay = (po: BizDocument) => {
    const check = canPayPurchaseOrder(po.id, po.status);
    if (!check.allowed) {
      setImportMsg({
        type: "error",
        text: pick(check.reason?.ar || "يلزم إتمام المطابقة الثلاثية قبل السداد", check.reason?.en || "3-Way Match required before payment"),
      });
      return;
    }
    markPaid(po.id);
  };

  const openGrnModal = (po: BizDocument) => {
    const items = po.items && po.items.length > 0
      ? po.items
      : [{ id: `itm-${po.id}`, sku: "", name: po.party, quantity: 1, unit: { ar: "شحنة", en: "lot" }, unitPrice: po.amount, total: po.amount }];
    const qMap: Record<string, number> = {};
    const cMap: Record<string, number> = {};
    items.forEach((it, idx) => {
      const key = it.id || String(idx);
      qMap[key] = Number(it.quantity) || 1;
      cMap[key] = Number(it.unitPrice) || 0;
    });
    setGrnQtyMap(qMap);
    setGrnCostMap(cMap);
    setGrnWarehouseId(inventoryWarehouses[0]?.id || "");
    setGrnPo(po);
  };

  const handleConfirmGrn = async () => {
    if (!grnPo) return;
    const items = grnPo.items && grnPo.items.length > 0
      ? grnPo.items
      : [{ id: `itm-${grnPo.id}`, sku: "", name: grnPo.party, quantity: 1, unit: { ar: "شحنة", en: "lot" }, unitPrice: grnPo.amount, total: grnPo.amount }];

    const grnItems: GrnItem[] = items.map((it, idx) => {
      const key = it.id || String(idx);
      const rQty = Math.max(0, Number(grnQtyMap[key] ?? it.quantity) || 0);
      const uCost = Math.max(0, Number(grnCostMap[key] ?? it.unitPrice) || 0);
      const matchedProd = inventoryProducts.find(
        (p) => p.sku === it.sku || p.name.ar === it.name.ar || p.name.en === it.name.en
      );
      return {
        sku: it.sku || matchedProd?.sku || "",
        productId: matchedProd?.id,
        name: it.name,
        orderedQty: Number(it.quantity) || 0,
        receivedQty: rQty,
        unitCost: uCost,
        totalCost: Math.round(rQty * uCost * 100) / 100,
      };
    });

    const grn = await recordGrn({
      poId: grnPo.id,
      poAmount: grnPo.amount,
      warehouseId: grnWarehouseId,
      receivedDate: new Date().toISOString().slice(0, 10),
      receivedBy: "Warehouse Receiver",
      items: grnItems,
    });

    // Record inbound stock moves -> automatically updates Weighted Average Cost (AVCO)
    for (const gi of grnItems) {
      if (gi.productId && gi.receivedQty > 0) {
        try {
          await recordStockMove({
            moveType: "in",
            productId: gi.productId,
            quantity: gi.receivedQty,
            toWarehouseId: grnWarehouseId || null,
            unitCost: gi.unitCost,
            reference: `${grn.id} / ${grnPo.id}`,
          });
        } catch {
          // continue remaining items
        }
      }
    }

    setImportMsg({
      type: "success",
      text: pick(
        `تم تسجيل إذن الاستلام ${grn.id} وتحديث متوسط التكلفة المرجح للمخزون بنجاح.`,
        `Recorded ${grn.id} and updated Weighted Average Cost in inventory.`
      ),
    });
    setGrnPo(null);
  };

  const openMatchModal = (po: BizDocument) => {
    const existing = getMatchForPo(po.id);
    setVendorBillNo(existing?.vendorBillNo || `VB-${po.id}`);
    setVendorBillAmount(String(existing?.vendorBillAmount ?? po.amount));
    setOverrideReason(existing?.overrideReason || "");
    setMatchPo(po);
  };

  const handleConfirmMatch = async () => {
    if (!matchPo) return;
    const amt = Math.max(0, Number(vendorBillAmount) || 0);
    const res = await recordVendorBillMatch({
      poId: matchPo.id,
      poAmount: matchPo.amount,
      vendorBillNo: vendorBillNo.trim() || `VB-${matchPo.id}`,
      vendorBillAmount: amt,
    });
    setImportMsg({
      type: res.status === "discrepancy" ? "error" : "success",
      text:
        res.status === "matched"
          ? pick("تمت المطابقة الثلاثية بنجاح (PO ↔ GRN ↔ فاتورة المورد). يمكنك الآن السداد.", "3-Way Match passed! Ready for payment.")
          : res.status === "pending_grn"
            ? pick("تم حفظ فاتورة المورد — يرجى تسجيل إذن الاستلام المخزني (GRN) لإتمام المطابقة.", "Vendor bill saved — please record GRN to complete 3-Way Match.")
            : pick(`يوجد فارق مطابقة بقيمة ${res.variance} ج.م.`, `Discrepancy of ${res.variance} EGP detected.`),
    });
    if (res.status === "matched") setMatchPo(null);
  };

  const openDebitNoteModal = (po: BizDocument) => {
    const items = po.items && po.items.length > 0
      ? po.items
      : [{ id: `itm-${po.id}`, sku: "", name: po.party, quantity: 1, unit: { ar: "شحنة", en: "lot" }, unitPrice: po.amount, total: po.amount }];
    const qMap: Record<string, number> = {};
    items.forEach((it, idx) => {
      qMap[it.id || String(idx)] = Number(it.quantity) || 1;
    });
    setDebitQtyMap(qMap);
    setDebitWarehouseId(inventoryWarehouses[0]?.id || "");
    setDebitReason("");
    setDebitPo(po);
  };

  const handleConfirmDebitNote = async () => {
    if (!debitPo) return;
    const rawItems = debitPo.items && debitPo.items.length > 0
      ? debitPo.items
      : [{ id: `itm-${debitPo.id}`, sku: "", name: debitPo.party, quantity: 1, unit: { ar: "شحنة", en: "lot" }, unitPrice: debitPo.amount, total: debitPo.amount }];

    const returnItems: ReturnNoteItem[] = rawItems
      .map((it, idx) => {
        const key = it.id || String(idx);
        const rQty = Math.min(Number(it.quantity) || 1, Math.max(0, Number(debitQtyMap[key] ?? 0)));
        const matchedProd = inventoryProducts.find(
          (p) => p.sku === it.sku || p.name.ar === it.name.ar || p.name.en === it.name.en
        );
        return {
          sku: it.sku || matchedProd?.sku || "",
          productId: matchedProd?.id,
          name: it.name,
          originalQty: Number(it.quantity) || 1,
          returnQty: rQty,
          unitPrice: Number(it.unitPrice) || 0,
          costPrice: Number(matchedProd?.costPrice) || Number(it.unitPrice) || 0,
          total: Math.round(rQty * (Number(it.unitPrice) || 0) * 100) / 100,
        };
      })
      .filter((i) => i.returnQty > 0);

    if (returnItems.length === 0) return;

    const note = await addReturnNote({
      noteType: "debit_note",
      originalDocId: debitPo.id,
      party: debitPo.party,
      returnDate: new Date().toISOString().slice(0, 10),
      disposition: "restock",
      warehouseId: debitWarehouseId,
      reason: debitReason.trim() || undefined,
      taxRate: debitPo.taxRate ?? (debitPo.taxAmount ? 14 : 0),
      items: returnItems,
    });

    for (const ri of returnItems) {
      if (ri.productId) {
        try {
          await recordStockMove({
            moveType: "out",
            productId: ri.productId,
            quantity: ri.returnQty,
            fromWarehouseId: debitWarehouseId || null,
            unitCost: ri.unitPrice,
            reference: `${note.id} (${debitPo.id})`,
          });
        } catch {
          // continue remaining items
        }
      }
    }

    const entries: any[] = [
      {
        date: note.returnDate,
        reference: note.id,
        memo: {
          ar: `إشعار مدين (مرتجع مشتريات) لأمر الشراء ${debitPo.id}`,
          en: `Purchase Return Debit Note for ${debitPo.id}`,
        },
        accountCode: "2110",
        account: { ar: "حسابات الموردين والذمم الدائنة", en: "Accounts Payable" },
        debit: note.totalAmount,
        credit: 0,
        status: "posted" as const,
      },
      {
        date: note.returnDate,
        reference: note.id,
        memo: { ar: `صرف مخزون مرتجع للمورد (${note.id})`, en: `Inventory Returned to Supplier (${note.id})` },
        accountCode: "1130",
        account: { ar: "مخزون الخامات ومستلزمات الإنتاج", en: "Raw Materials Inventory" },
        debit: 0,
        credit: note.subtotal,
        status: "posted" as const,
      },
    ];
    if (note.taxAmount > 0) {
      entries.push({
        date: note.returnDate,
        reference: note.id,
        memo: { ar: `عكس ضريبة مدخلات إشعار مدين ${note.id}`, en: `Reverse Input VAT for ${note.id}` },
        accountCode: "1145",
        account: { ar: "ضريبة القيمة المضافة (مدخلات)", en: "Input VAT Recoverable" },
        debit: 0,
        credit: note.taxAmount,
        status: "posted" as const,
      });
    }
    addJournalEntries(entries);

    setImportMsg({
      type: "success",
      text: pick(
        `تم إصدار إشعار المدين ${note.id} وصرف المخزون وترحيل القيود العكسية للمورد.`,
        `Issued Debit Note ${note.id}, deducted inventory, and posted reversing AP/VAT GL entries.`
      ),
    });
    setDebitPo(null);
  };

  const handleSave = async (doc: Omit<BizDocument, "id"> & { id?: string }) => {
    if (editing) {
      updateDocument(editing.id, doc);
    } else {
      const created = await addDocument(doc);
      // Auto-create Dispatch Order
      addDispatchOrder({
        date: created.date,
        branch: created.branch || { ar: "الفرع الرئيسي", en: "Main Branch" },
        linkedDoc: { type: "purchase", id: created.id },
        status: "draft",
        totalItems: created.items?.reduce((sum: number, item: any) => sum + item.quantity, 0) || 0,
        items: [],
      });
    }
    setEditing(null);
  };

  return (
    <>
      <PageHeader
        title={t("nav_purchases")}
        subtitle={pick("أوامر الشراء والتوريد", "Purchase orders and procurement")}
        actions={
          <div className="flex flex-wrap items-center justify-center sm:justify-end gap-1.5 sm:gap-2">
            <input
              type="file"
              accept=".xlsx, .xls"
              ref={fileInputRef}
              className="hidden"
              onChange={handleImportExcel}
            />
            <Btn variant="outline" onClick={handleExportPurchasesExcel} title={pick("تصدير المشتريات إلى Excel", "Export Purchases to Excel")} className="hidden sm:inline-flex text-emerald-700 border-emerald-600/30 hover:bg-emerald-500/10">
              <FileSpreadsheet className="size-4" />
              <span>{pick("تصدير Excel", "Export Excel")}</span>
            </Btn>
            <Btn variant="outline" className="hidden sm:inline-flex" onClick={handleDownloadTemplate} title={pick("تحميل نموذج استيراد المشتريات", "Download Purchases Template")}>
              <Download className="size-4" />
            </Btn>
            <Btn variant="outline" className="hidden sm:inline-flex text-emerald-600 border-emerald-600/30 hover:bg-emerald-500/10" onClick={() => fileInputRef.current?.click()} title={pick("استيراد مشتريات من إكسيل", "Import Purchases from Excel")}>
              <Upload className="size-4" />
              <span>{pick("استيراد إكسيل", "Import Excel")}</span>
            </Btn>
            <Btn onClick={openNew} className="gap-1.5 text-xs px-3 sm:px-4">
              <Plus className="size-4" />
              <span>{pick("أمر شراء جديد", "New Purchase Order")}</span>
            </Btn>
          </div>
        }
      />

      {importMsg && (
        <div className={`p-3 mb-4 rounded-lg text-sm font-bold flex items-center gap-2 ${importMsg.type === 'success' ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400' : 'bg-rose-500/15 text-rose-700 dark:text-rose-400'}`}>
          {importMsg.type === 'success' ? <CheckCircle2 className="size-4" /> : <AlertTriangle className="size-4" />}
          <span>{importMsg.text}</span>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 mb-4 overflow-x-auto no-scrollbar pb-1">
        <button
          type="button"
          onClick={() => setActiveTab("orders")}
          className={`inline-flex items-center gap-2 px-3.5 py-2 sm:px-4 rounded-xl text-xs font-bold transition-all cursor-pointer border whitespace-nowrap shrink-0 ${
            activeTab === "orders"
              ? "bg-primary text-primary-foreground border-primary shadow-sm"
              : "bg-card text-muted-foreground border-border hover:bg-muted"
          }`}
        >
          <ShoppingCart className="size-4 shrink-0" />
          <span>{pick("أوامر الشراء", "Purchase Orders")}</span>
          <span className="px-1.5 py-0.5 rounded-md bg-black/10 dark:bg-white/15 text-[10px] font-mono">{filteredDocuments.length}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("bills")}
          className={`inline-flex items-center gap-2 px-3.5 py-2 sm:px-4 rounded-xl text-xs font-bold transition-all cursor-pointer border whitespace-nowrap shrink-0 ${
            activeTab === "bills"
              ? "bg-primary text-primary-foreground border-primary shadow-sm"
              : "bg-card text-muted-foreground border-border hover:bg-muted"
          }`}
        >
          <Users className="size-4 shrink-0" />
          <span>{pick("فواتير وحالات الموردين", "Supplier Bills & Status")}</span>
          <span className="px-1.5 py-0.5 rounded-md bg-amber-500/20 text-amber-700 dark:text-amber-300 text-[10px] font-mono">
            {filteredDocuments.filter((d) => d.balance > 0).length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("analytics")}
          className={`inline-flex items-center gap-2 px-3.5 py-2 sm:px-4 rounded-xl text-xs font-bold transition-all cursor-pointer border whitespace-nowrap shrink-0 ${
            activeTab === "analytics"
              ? "bg-primary text-primary-foreground border-primary shadow-sm"
              : "bg-card text-muted-foreground border-border hover:bg-muted"
          }`}
        >
          <BarChart3 className="size-4 shrink-0" />
          <span>{pick("تحليل المشتريات والموردين", "Procurement Analytics")}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("reorder")}
          className={`inline-flex items-center gap-2 px-3.5 py-2 sm:px-4 rounded-xl text-xs font-bold transition-all cursor-pointer border whitespace-nowrap shrink-0 ${
            activeTab === "reorder"
              ? "bg-primary text-primary-foreground border-primary shadow-sm"
              : "bg-card text-muted-foreground border-border hover:bg-muted"
          }`}
        >
          <Package className="size-4 shrink-0" />
          <span>{pick("نواقص المخزون وإعادة الطلب", "Low-Stock Auto-PO")}</span>
          {lowStockItems.length > 0 && (
            <span className="px-1.5 py-0.5 rounded-md bg-rose-500 text-white text-[10px] font-mono">{lowStockItems.length}</span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("debit_notes")}
          className={`inline-flex items-center gap-2 px-3.5 py-2 sm:px-4 rounded-xl text-xs font-bold transition-all cursor-pointer border whitespace-nowrap shrink-0 ${
            activeTab === "debit_notes"
              ? "bg-primary text-primary-foreground border-primary shadow-sm"
              : "bg-card text-muted-foreground border-border hover:bg-muted"
          }`}
        >
          <RotateCcw className="size-4 shrink-0" />
          <span>{pick("مرتجعات المشتريات (إشعار مدين)", "Debit Notes (Returns)")}</span>
          {debitNotes.length > 0 && (
            <span className="px-1.5 py-0.5 rounded-md bg-amber-500 text-white text-[10px] font-mono">{debitNotes.length}</span>
          )}
        </button>
      </div>

      {/* KPI Row */}
      <div className="grid gap-2.5 sm:gap-4 grid-cols-2 lg:grid-cols-4 mb-4">
        <KpiCard label={t("kpi_purchases")} value={money(total)} accent="brand" />
        <KpiCard label={t("kpi_payables")} value={money(totalPayables)} accent="ink" />
        <KpiCard label={pick("المسدد للموردين", "Paid to Suppliers")} value={money(totalPaid)} accent="gold" />
        <KpiCard
          label={pick("أوامر الشراء / متأخرة", "PO Count / Overdue")}
          value={`${filteredDocuments.length} / ${overdueCount}`}
          accent="brand"
        />
      </div>

      {/* Filter Bar (Orders & Analytics) */}
      {activeTab !== "reorder" && (
        <div className="surface-panel rounded-2xl border border-border/80 p-3.5 mb-5 space-y-3 shadow-xs">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="size-4 text-muted-foreground absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPoPage(1);
                }}
                placeholder={pick("ابحث برقم أمر الشراء، المورد، الفرع، أو الصنف...", "Search by PO #, supplier, branch, or item...")}
                className="w-full ps-9 pe-3 py-2 rounded-xl border border-border bg-background text-xs font-medium focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>

            <select
              value={selectedSupplier}
              onChange={(e) => { setSelectedSupplier(e.target.value); setPoPage(1); }}
              className="px-3 py-2 rounded-xl border border-border bg-background text-xs font-semibold"
            >
              <option value="all">{pick("كل الموردين", "All Suppliers")}</option>
              {supplierOptions.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>

            <select
              value={selectedBranch}
              onChange={(e) => { setSelectedBranch(e.target.value); setPoPage(1); }}
              className="px-3 py-2 rounded-xl border border-border bg-background text-xs font-semibold"
            >
              <option value="all">{pick("كل الفروع", "All Branches")}</option>
              {branchOptions.map((b) => (
                <option key={b} value={b}>{b}</option>
              ))}
            </select>

            <select
              value={selectedStatus}
              onChange={(e) => { setSelectedStatus(e.target.value); setPoPage(1); }}
              className="px-3 py-2 rounded-xl border border-border bg-background text-xs font-semibold"
            >
              <option value="all">{pick("كل الحالات", "All Statuses")}</option>
              <option value="paid">{pick("مسدد", "Paid")}</option>
              <option value="partial">{pick("سداد جزئي", "Partial")}</option>
              <option value="draft">{pick("مسودة", "Draft")}</option>
              <option value="overdue">{pick("متأخر / مستحق", "Overdue")}</option>
            </select>

            <select
              value={selectedPaymentMethod}
              onChange={(e) => { setSelectedPaymentMethod(e.target.value); setPoPage(1); }}
              className="px-3 py-2 rounded-xl border border-border bg-background text-xs font-semibold"
            >
              <option value="all">{pick("كل طرق الدفع", "All Payment Methods")}</option>
              <option value="cash">{pick("نقدي", "Cash")}</option>
              <option value="bank_transfer">{pick("تحويل بنكي", "Bank Transfer")}</option>
              <option value="check">{pick("شيك", "Check")}</option>
              <option value="card">{pick("بطاقة / شبكة", "Card")}</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-border/50">
            <div className="flex flex-wrap items-center gap-1.5">
              <Calendar className="size-3.5 text-muted-foreground me-1" />
              {(
                [
                  ["all", pick("كل التواريخ", "All Dates")],
                  ["today", pick("اليوم", "Today")],
                  ["yesterday", pick("أمس", "Yesterday")],
                  ["week", pick("آخر 7 أيام", "Last 7 Days")],
                  ["month", pick("هذا الشهر", "This Month")],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => { setDatePreset(key); setPoPage(1); }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                    datePreset === key
                      ? "bg-foreground text-background"
                      : "bg-muted/60 text-muted-foreground hover:bg-muted"
                  }`}
                >
                  {label}
                </button>
              ))}
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => { setDateFrom(e.target.value); setDatePreset("all"); setPoPage(1); }}
                className="px-2 py-1 rounded-lg border border-border bg-background text-[11px]"
                title={pick("من تاريخ", "From date")}
              />
              <input
                type="date"
                value={dateTo}
                onChange={(e) => { setDateTo(e.target.value); setDatePreset("all"); setPoPage(1); }}
                className="px-2 py-1 rounded-lg border border-border bg-background text-[11px]"
                title={pick("إلى تاريخ", "To date")}
              />
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold text-rose-600 bg-rose-500/10 hover:bg-rose-500/20 cursor-pointer"
              >
                <RotateCcw className="size-3" />
                <span>{pick("مسح الفلاتر", "Reset Filters")}</span>
              </button>
            )}
          </div>
        </div>
      )}

      {activeTab === "orders" && (
      <div>
        <Panel title={t("purchaseOrders")}>
          {/* Mobile Purchases Cards View (< md) */}
          <div className="md:hidden space-y-3">
            {filteredDocuments.length === 0 ? (
              <div className="py-8 text-center text-muted-foreground text-xs font-semibold">
                {pick("لا توجد أوامر شراء مسجلة", "No purchase orders registered")}
              </div>
            ) : (
              paginatedPurchases.map((po) => (
                <div
                  key={po.id}
                  className="surface-panel rounded-xl p-3.5 border border-border/80 shadow-xs space-y-2.5 transition-all"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link
                        to="/purchases/$orderId"
                        params={{ orderId: po.id }}
                        className="font-mono font-black text-xs text-primary hover:underline inline-flex items-center gap-1"
                      >
                        <span>{po.id}</span>
                        <ExternalLink className="size-3 shrink-0" />
                      </Link>
                      <div className="flex items-center gap-1 text-xs font-bold text-foreground mt-0.5 truncate">
                        <Users className="size-3.5 text-muted-foreground shrink-0" />
                        <span className="truncate">{pick(po.party.ar, po.party.en)}</span>
                      </div>
                      {po.branch && (
                        <span className="text-[10px] text-muted-foreground block font-medium">
                          📍 {pick(po.branch.ar, po.branch.en)}
                        </span>
                      )}
                    </div>

                    <div className="shrink-0 text-end">
                      <StatusPill status={po.status} />
                      <span className="text-[10px] text-muted-foreground font-mono block mt-1">
                        📅 {po.date}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between bg-muted/40 rounded-lg p-2 text-xs border border-border/40">
                    <div>
                      <span className="text-[10px] text-muted-foreground block">{t("amount")}</span>
                      <span className="font-mono font-black text-foreground text-xs">{money(po.amount)}</span>
                    </div>
                    {po.balance !== undefined && (
                      <div className="text-end">
                        <span className="text-[10px] text-muted-foreground block">{t("balance")}</span>
                        <span className={`font-mono font-black text-xs ${po.balance > 0 ? "text-rose-600 dark:text-rose-400" : "text-emerald-600 dark:text-emerald-400"}`}>
                          {money(po.balance)}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-1 border-t border-border/40">
                    <Link
                      to="/purchases/$orderId"
                      params={{ orderId: po.id }}
                      className="inline-flex items-center gap-1 text-xs text-primary font-bold hover:underline"
                    >
                      <Eye className="size-3.5" />
                      <span>{pick("عرض أمر الشراء", "View PO")}</span>
                    </Link>

                    <div className="flex items-center gap-1">
                      {po.status !== "paid" && canCreatePurchase && (
                        <button
                          type="button"
                          onClick={() => openGrnModal(po)}
                          title={pick("إذن استلام مخزني (GRN)", "Record GRN")}
                          className="p-1.5 rounded-lg bg-sky-500/10 text-sky-600 hover:bg-sky-500/20 cursor-pointer"
                        >
                          <PackageCheck className="size-3.5" />
                        </button>
                      )}
                      {po.status !== "paid" && (
                        <button
                          type="button"
                          onClick={() => openMatchModal(po)}
                          title={pick("المطابقة الثلاثية (3-Way Match)", "3-Way Match")}
                          className={`p-1.5 rounded-lg cursor-pointer ${
                            getMatchForPo(po.id)?.status === "matched" || getMatchForPo(po.id)?.status === "override_approved"
                              ? "bg-emerald-500/10 text-emerald-600"
                              : getMatchForPo(po.id)?.status === "discrepancy"
                                ? "bg-rose-500/10 text-rose-600"
                                : "bg-amber-500/10 text-amber-600"
                          }`}
                        >
                          <ClipboardCheck className="size-3.5" />
                        </button>
                      )}
                      {po.status !== "paid" && canPayPurchase && (
                        <button
                          type="button"
                          onClick={() => handleProtectedPay(po)}
                          title={pick("تسجيل سداد (يتطلب مطابقة ثلاثية)", "Mark paid (requires 3-Way Match)")}
                          className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-600 hover:bg-emerald-500/20 cursor-pointer"
                        >
                          <CheckCircle2 className="size-3.5" />
                        </button>
                      )}
                      {canCreatePurchase && (
                        <button
                          type="button"
                          onClick={() => openDebitNoteModal(po)}
                          title={pick("مرتجع مشتريات (إشعار مدين)", "Purchase Return (Debit Note)")}
                          className="p-1.5 rounded-lg bg-amber-500/10 text-amber-600 hover:bg-amber-500/20 cursor-pointer"
                        >
                          <RotateCcw className="size-3.5" />
                        </button>
                      )}
                      {canCreatePurchase && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditing(po);
                            setFormOpen(true);
                          }}
                          title={pick("تعديل", "Edit")}
                          className="p-1.5 rounded-lg bg-primary/10 text-primary hover:bg-primary/20 cursor-pointer"
                        >
                          <Edit2 className="size-3.5" />
                        </button>
                      )}
                      {canCreatePurchase && (
                        <button
                          type="button"
                          onClick={() => setDeleting(po)}
                          title={pick("حذف", "Delete")}
                          className="p-1.5 rounded-lg bg-destructive/10 text-destructive hover:bg-destructive/20 cursor-pointer"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Desktop Table View (md+) */}
          <div className="hidden md:block">
            <DataTable
              head={[
                t("invoice"),
                t("supplier"),
                t("date"),
                t("amount"),
                t("status"),
                pick("إجراءات", "Actions"),
              ]}
            >
              {paginatedPurchases.map((po) => (
                <tr
                  key={po.id}
                  onClick={(e) => {
                    if ((e.target as HTMLElement).closest("button, a")) return;
                    navigate({ to: "/purchases/$orderId", params: { orderId: po.id } });
                  }}
                  className="hover:bg-secondary/70 cursor-pointer transition-colors group"
                >
                  <Td className="num font-bold">
                    <Link
                      to="/purchases/$orderId"
                      params={{ orderId: po.id }}
                      className="hover:text-primary transition-colors inline-flex items-center gap-1 group-hover:underline text-primary font-bold"
                      title={pick("عرض تفاصيل وبنود أمر الشراء", "View purchase order details & items")}
                    >
                      <span>{po.id}</span>
                      <ExternalLink className="size-3 opacity-0 group-hover:opacity-100 text-primary transition-opacity" />
                    </Link>
                  </Td>
                  <Td>
                    <div className="space-y-0.5">
                      <Link
                        to="/purchases/$orderId"
                        params={{ orderId: po.id }}
                        className="font-bold text-foreground hover:text-primary transition-colors inline-flex items-center gap-1.5 group hover:underline cursor-pointer"
                        title={pick("عرض تفاصيل أمر الشراء والمورد", "View purchase order & supplier")}
                      >
                        <Users className="size-3.5 text-muted-foreground group-hover:text-primary transition-colors shrink-0" />
                        <span>{pick(po.party.ar, po.party.en)}</span>
                        <ExternalLink className="size-3 text-muted-foreground/60 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                      </Link>
                      {po.branch && (
                        <span className="block text-[10px] text-muted-foreground font-medium">
                          📍 {pick(po.branch.ar, po.branch.en)}
                        </span>
                      )}
                    </div>
                  </Td>
                  <Td className="num text-muted-foreground">{po.date}</Td>
                  <Td className="num font-semibold">{money(po.amount)}</Td>
                  <Td>
                    <StatusPill status={po.status} />
                  </Td>
                  <Td>
                    <div className="flex items-center gap-1">
                      <Link
                        to="/purchases/$orderId"
                        params={{ orderId: po.id }}
                        title={pick("عرض تفاصيل وبنود أمر الشراء", "View order details & items")}
                        className="p-1.5 rounded-md hover:bg-primary/10 text-muted-foreground hover:text-primary transition-colors"
                      >
                        <Eye className="size-4" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => navigate({ to: "/purchases/$orderId", params: { orderId: po.id } })}
                        title={pick("طباعة أمر الشراء", "Print PO")}
                        className="p-1.5 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                      >
                        <Printer className="size-4" />
                      </button>
                      {po.status !== "paid" && canCreatePurchase && (
                        <button
                          type="button"
                          onClick={() => openGrnModal(po)}
                          title={pick("إذن استلام مخزني (GRN)", "Record GRN")}
                          className="p-1.5 rounded-md hover:bg-sky-500/10 text-sky-600"
                        >
                          <PackageCheck className="size-4" />
                        </button>
                      )}
                      {po.status !== "paid" && (
                        <button
                          type="button"
                          onClick={() => openMatchModal(po)}
                          title={pick("المطابقة الثلاثية (3-Way Match)", "3-Way Match")}
                          className={`p-1.5 rounded-md ${
                            getMatchForPo(po.id)?.status === "matched" || getMatchForPo(po.id)?.status === "override_approved"
                              ? "hover:bg-emerald-500/10 text-emerald-600"
                              : getMatchForPo(po.id)?.status === "discrepancy"
                                ? "hover:bg-rose-500/10 text-rose-600"
                                : "hover:bg-amber-500/10 text-amber-600"
                          }`}
                        >
                          <ClipboardCheck className="size-4" />
                        </button>
                      )}
                      {po.status !== "paid" && canPayPurchase && (
                        <button
                          type="button"
                          onClick={() => handleProtectedPay(po)}
                          title={pick("تسجيل سداد (يتطلب مطابقة ثلاثية)", "Mark paid (requires 3-Way Match)")}
                          className="p-1.5 rounded-md hover:bg-emerald-500/10 text-emerald-600"
                        >
                          <CheckCircle2 className="size-4" />
                        </button>
                      )}
                      {canCreatePurchase && (
                        <button
                          type="button"
                          onClick={() => openDebitNoteModal(po)}
                          title={pick("مرتجع مشتريات (إشعار مدين)", "Purchase Return (Debit Note)")}
                          className="p-1.5 rounded-md hover:bg-amber-500/10 text-amber-600"
                        >
                          <RotateCcw className="size-4" />
                        </button>
                      )}
                      {canCreatePurchase && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditing(po);
                            setFormOpen(true);
                          }}
                          title={pick("تعديل", "Edit")}
                          className="p-1.5 rounded-md hover:bg-primary/10 text-primary"
                        >
                          <Edit2 className="size-4" />
                        </button>
                      )}
                      {canCreatePurchase && (
                        <button
                          type="button"
                          onClick={() => setDeleting(po)}
                          title={pick("حذف", "Delete")}
                          className="p-1.5 rounded-md hover:bg-destructive/10 text-destructive"
                        >
                          <Trash2 className="size-4" />
                        </button>
                      )}
                    </div>
                  </Td>
                </tr>
              ))}
            </DataTable>
          </div>
          <TablePagination
            currentPage={poPage}
            totalItems={filteredDocuments.length}
            pageSize={30}
            onPageChange={setPoPage}
            itemLabel={{ ar: "أمر شراء", en: "Orders" }}
          />
        </Panel>
      </div>
      )}

      {activeTab === "analytics" && (
        <div className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Top Suppliers */}
            <Panel title={pick("أعلى الموردين حسب حجم المشتريات", "Top Suppliers by Spend")}>
              {analytics.topSuppliers.length === 0 ? (
                <p className="text-xs text-muted-foreground py-6 text-center">{pick("لا توجد بيانات مطابقة", "No matching data")}</p>
              ) : (
                <div className="space-y-3">
                  {analytics.topSuppliers.map((s) => {
                    const pct = total > 0 ? Math.round((s.total / total) * 100) : 0;
                    return (
                      <div key={s.name} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold truncate">{s.name} <span className="text-muted-foreground font-normal">({s.count})</span></span>
                          <span className="font-mono font-black">{money(s.total)} <span className="text-[10px] text-muted-foreground">({pct}%)</span></span>
                        </div>
                        <div className="h-2 rounded-full bg-muted overflow-hidden">
                          <div className="h-full bg-primary rounded-full" style={{ width: `${Math.min(100, pct)}%` }} />
                        </div>
                        {s.balance > 0 && (
                          <p className="text-[10px] text-rose-600 dark:text-rose-400 font-semibold">
                            {pick("مستحق متبقي:", "Due balance:")} {money(s.balance)}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </Panel>

            {/* Spend by Branch & Payment Status */}
            <div className="space-y-6">
              <Panel title={pick("توزيع المشتريات حسب الفروع", "Spend by Branch / Warehouse")}>
                {analytics.byBranch.length === 0 ? (
                  <p className="text-xs text-muted-foreground py-4 text-center">{pick("لا توجد بيانات", "No data")}</p>
                ) : (
                  <div className="space-y-2.5">
                    {analytics.byBranch.map((b) => {
                      const pct = total > 0 ? Math.round((b.total / total) * 100) : 0;
                      return (
                        <div key={b.name} className="flex items-center justify-between text-xs p-2 rounded-lg bg-muted/40">
                          <span className="font-bold flex items-center gap-1.5">
                            <Building2 className="size-3.5 text-muted-foreground" />
                            {b.name} ({b.count})
                          </span>
                          <span className="font-mono font-black">{money(b.total)} ({pct}%)</span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </Panel>

              <Panel title={pick("حالات السداد", "Payment Status Breakdown")}>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  {(
                    [
                      ["paid", pick("مسدد بالكامل", "Paid"), "text-emerald-600 bg-emerald-500/10 border-emerald-500/20"],
                      ["partial", pick("سداد جزئي", "Partial"), "text-amber-600 bg-amber-500/10 border-amber-500/20"],
                      ["draft", pick("مسودة", "Draft"), "text-slate-600 bg-slate-500/10 border-slate-500/20"],
                      ["overdue", pick("متأخر / مستحق", "Overdue"), "text-rose-600 bg-rose-500/10 border-rose-500/20"],
                    ] as const
                  ).map(([key, label, cls]) => {
                    const entry = analytics.statusCounts[key] || { count: 0, total: 0 };
                    return (
                      <div key={key} className={`p-3 rounded-xl border ${cls}`}>
                        <p className="font-bold">{label} ({entry.count})</p>
                        <p className="font-mono font-black text-sm mt-1">{money(entry.total)}</p>
                      </div>
                    );
                  })}
                </div>
              </Panel>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            {/* Top Purchased Items */}
            <Panel title={pick("أكثر الأصناف والخامات شراءً", "Top Purchased Raw Materials & Items")}>
              {analytics.topItems.length === 0 ? (
                <p className="text-xs text-muted-foreground py-6 text-center">{pick("لا توجد أصناف مسجلة في أوامر الشراء", "No line items recorded")}</p>
              ) : (
                <div className="space-y-2">
                  {analytics.topItems.map((it) => (
                    <div key={it.sku + it.name} className="flex items-center justify-between text-xs p-2 rounded-lg border border-border/50">
                      <div className="min-w-0">
                        <p className="font-bold truncate">{it.name}</p>
                        <p className="text-[10px] font-mono text-muted-foreground">{it.sku} • {pick("الكمية:", "Qty:")} {it.qty}</p>
                      </div>
                      <span className="font-mono font-black shrink-0">{money(it.total)}</span>
                    </div>
                  ))}
                </div>
              )}
            </Panel>

            {/* Monthly Trend */}
            <Panel title={pick("الاتجاه الشهري للمشتريات", "Monthly Spend Trend")}>
              {analytics.monthlyTrend.length === 0 ? (
                <p className="text-xs text-muted-foreground py-6 text-center">{pick("لا توجد بيانات", "No data")}</p>
              ) : (
                <div className="space-y-3">
                  {(() => {
                    const maxMonth = Math.max(...analytics.monthlyTrend.map((m) => m.total), 1);
                    return analytics.monthlyTrend.map((m) => (
                      <div key={m.month} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-mono font-bold">{m.month} ({m.count})</span>
                          <span className="font-mono font-black">{money(m.total)}</span>
                        </div>
                        <div className="h-2.5 rounded-full bg-muted overflow-hidden">
                          <div className="h-full bg-emerald-600 rounded-full" style={{ width: `${Math.round((m.total / maxMonth) * 100)}%` }} />
                        </div>
                      </div>
                    ));
                  })()}
                </div>
              )}
            </Panel>
          </div>
        </div>
      )}

      {activeTab === "bills" && (() => {
        const billsList = filteredDocuments.filter((b) => billStatusFilter === "all" || b.status === billStatusFilter);
        const nowMs = Date.now();
        return (
          <Panel
            title={pick("فواتير الموردين وحالات السداد", "Supplier Bills & Payment Status")}
            aside={
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    ["all", pick("الكل", "All")],
                    ["overdue", pick("متأخر / مستحق", "Overdue")],
                    ["partial", pick("سداد جزئي", "Partial")],
                    ["paid", pick("مسدد", "Paid")],
                    ["draft", pick("مسودة", "Draft")],
                  ] as const
                ).map(([st, label]) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setBillStatusFilter(st)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                      billStatusFilter === st
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-muted-foreground hover:bg-muted/80"
                    }`}
                  >
                    {label} ({st === "all" ? filteredDocuments.length : filteredDocuments.filter((d) => d.status === st).length})
                  </button>
                ))}
              </div>
            }
          >
            {billsList.length === 0 ? (
              <div className="py-10 text-center text-sm text-muted-foreground">
                {pick("لا توجد فواتير موردين مطابقة لهذه الحالة.", "No supplier bills matching this status.")}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <DataTable
                  head={[
                    pick("رقم الفاتورة", "Bill #"),
                    pick("المورد", "Supplier"),
                    pick("تاريخ الفاتورة", "Bill Date"),
                    pick("تاريخ الاستحقاق", "Due Date"),
                    pick("الإجمالي", "Total"),
                    pick("المسدد", "Paid"),
                    pick("المتبقي", "Balance"),
                    pick("الحالة", "Status"),
                    pick("إجراءات", "Actions"),
                  ]}
                >
                  {billsList.map((bill) => {
                    const amt = Number(bill.amount) || 0;
                    const bal = Number(bill.balance) || 0;
                    const paid = Math.max(0, amt - bal);
                    const dueStr = bill.dueDate || bill.date;
                    const dueMs = dueStr ? new Date(dueStr).getTime() : nowMs;
                    const daysOverdue = bal > 0 && !isNaN(dueMs) ? Math.max(0, Math.floor((nowMs - dueMs) / 86400000)) : 0;
                    return (
                      <tr key={bill.id} className="border-b border-border/50 hover:bg-muted/30">
                        <Td className="font-mono font-bold text-xs">
                          <Link to="/purchases/$orderId" params={{ orderId: bill.id }} className="text-primary hover:underline">
                            {bill.id}
                          </Link>
                        </Td>
                        <Td className="font-bold text-xs">{pick(bill.party.ar, bill.party.en)}</Td>
                        <Td className="font-mono text-xs text-muted-foreground">{bill.date}</Td>
                        <Td className="font-mono text-xs">
                          <span>{dueStr}</span>
                          {daysOverdue > 0 && (
                            <span className="ms-1.5 px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-600 text-[10px] font-bold">
                              +{daysOverdue}d
                            </span>
                          )}
                        </Td>
                        <Td className="font-mono text-xs font-semibold">{money(amt)}</Td>
                        <Td className="font-mono text-xs text-emerald-600">{money(paid)}</Td>
                        <Td className={`font-mono text-xs font-black ${bal > 0 ? "text-rose-600" : "text-emerald-600"}`}>
                          {money(bal)}
                        </Td>
                        <Td><StatusPill status={bill.status} /></Td>
                        <Td>
                          <div className="flex items-center gap-1">
                            {bill.status !== "paid" && canPayPurchase && (
                              <button
                                type="button"
                                onClick={() => handleProtectedPay(bill)}
                                title={pick("تسجيل سداد الفاتورة (يتطلب مطابقة ثلاثية)", "Mark Bill Paid (requires 3-Way Match)")}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-emerald-500/10 text-emerald-600 hover:bg-emerald-500/20 text-[11px] font-bold cursor-pointer"
                              >
                                <CheckCircle2 className="size-3.5" />
                                <span>{pick("سداد", "Pay")}</span>
                              </button>
                            )}
                            <Link
                              to="/purchases/$orderId"
                              params={{ orderId: bill.id }}
                              className="p-1.5 rounded-md hover:bg-primary/10 text-muted-foreground hover:text-primary"
                              title={pick("عرض الفاتورة", "View Bill")}
                            >
                              <Eye className="size-4" />
                            </Link>
                          </div>
                        </Td>
                      </tr>
                    );
                  })}
                </DataTable>
              </div>
            )}
          </Panel>
        );
      })()}

      {activeTab === "reorder" && (
        <Panel
          title={pick("تنبيهات نقص المخزون وإنشاء أوامر شراء تلقائية", "Low-Stock Alerts & Auto-PO Generator")}
          aside={
            lowStockItems.length > 0 && canCreatePurchase ? (
              <Btn onClick={() => handleCreateAutoPoForLowStock(lowStockItems.slice(0, 15))}>
                <ShoppingCart className="size-4" />
                {pick(`إنشاء أمر شراء للكل (${Math.min(15, lowStockItems.length)})`, `Create Bulk PO (${Math.min(15, lowStockItems.length)})`)}
              </Btn>
            ) : undefined
          }
        >
          {lowStockItems.length === 0 ? (
            <div className="py-10 text-center text-sm text-muted-foreground">
              {pick("جميع الأصناف فوق حد إعادة الطلب حالياً.", "All inventory items are currently above reorder level.")}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <DataTable
                head={[
                  pick("كود الصنف", "SKU"),
                  pick("الصنف", "Item"),
                  pick("الرصيد الحالي", "Current Stock"),
                  pick("حد إعادة الطلب", "Reorder Level"),
                  pick("سعر التكلفة", "Cost Price"),
                  pick("إجراء", "Action"),
                ]}
              >
                {lowStockItems.slice(0, 40).map((p) => (
                  <tr key={p.id} className="border-b border-border/50 hover:bg-muted/30">
                    <Td className="font-mono text-xs">{p.sku}</Td>
                    <Td className="font-bold text-xs">{lang === "en" ? p.name.en : p.name.ar}</Td>
                    <Td className="font-mono text-xs text-rose-600 font-black">{p.qty}</Td>
                    <Td className="font-mono text-xs">{p.minStock}</Td>
                    <Td className="font-mono text-xs">{money(Number(p.costPrice) || Number(p.sellingPrice) || 0)}</Td>
                    <Td>
                      <button
                        type="button"
                        onClick={() => handleCreateAutoPoForLowStock([p])}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-primary/10 text-primary hover:bg-primary/20 text-xs font-bold cursor-pointer"
                      >
                        <Plus className="size-3.5" />
                        <span>{pick("طلب شراء", "Order")}</span>
                      </button>
                    </Td>
                  </tr>
                ))}
              </DataTable>
            </div>
          )}
        </Panel>
      )}

      {activeTab === "debit_notes" && (
        <Panel
          title={pick("سجل إشعارات المدين ومرتجعات المشتريات", "Purchase Returns & Debit Notes Ledger")}
          subtitle={pick("مرتجعات للموردين مرتبطة بأوامر الشراء مع صرف المخزون وقيود عكسية للمورد والضريبة", "Supplier returns linked to POs with outbound stock & reversing AP/VAT GL entries")}
        >
          <DataTable
            headers={[
              pick("رقم الإشعار", "Debit Note #"),
              pick("أمر الشراء", "Original PO"),
              pick("المورد", "Supplier"),
              pick("التاريخ", "Date"),
              pick("الإجمالي", "Total"),
              pick("السبب", "Reason"),
            ]}
            empty={debitNotes.length === 0}
            emptyMessage={pick("لا توجد إشعارات مدين مسجلة بعد. اضغط زر المرتجع بجانب أي أمر شراء.", "No debit notes recorded yet. Click Return on any Purchase Order.")}
          >
            {debitNotes.map((dn) => (
              <tr key={dn.id} className="hover:bg-muted/30 transition-colors">
                <Td className="font-mono text-xs font-bold text-amber-600">{dn.id}</Td>
                <Td className="font-mono text-xs">{dn.originalDocId}</Td>
                <Td className="text-xs font-medium">{pick(dn.party.ar, dn.party.en)}</Td>
                <Td className="font-mono text-xs">{dn.returnDate}</Td>
                <Td className="font-mono text-xs font-bold text-amber-600">-{money(dn.totalAmount)}</Td>
                <Td className="text-xs text-muted-foreground">{dn.reason || "—"}</Td>
              </tr>
            ))}
          </DataTable>
        </Panel>
      )}

      <DocumentFormModal
        open={formOpen}
        onOpenChange={(o) => {
          setFormOpen(o);
          if (!o) setEditing(null);
        }}
        editing={editing}
        suggestedCode={nextCode()}
        kind="purchases"
        onSave={handleSave}
      />

      <ConfirmDeleteDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={pick("حذف أمر شراء", "Delete purchase order")}
        message={pick(
          `سيتم حذف أمر الشراء ${deleting?.id ?? ""} نهائياً.`,
          `Purchase order ${deleting?.id ?? ""} will be permanently deleted.`,
        )}
        onConfirm={() => {
          if (deleting) deleteDocument(deleting.id);
          setDeleting(null);
        }}
      />

      {/* GRN (Goods Receipt Note) Modal */}
      {grnPo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-2xl rounded-2xl border border-border bg-card shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-border/60 px-5 py-4 bg-muted/30">
              <div className="flex items-center gap-2">
                <PackageCheck className="size-5 text-sky-600" />
                <div>
                  <h3 className="text-sm font-bold">{pick("إذن استلام مخزني (GRN)", "Goods Receipt Note (GRN)")}</h3>
                  <p className="text-xs text-muted-foreground font-mono">{grnPo.id} — {pick(grnPo.party.ar, grnPo.party.en)}</p>
                </div>
              </div>
              <button type="button" onClick={() => setGrnPo(null)} className="p-1.5 rounded-lg hover:bg-muted">
                <X className="size-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto">
              <div>
                <label className="block text-xs font-semibold mb-1.5">{pick("المخزن المستلم", "Destination Warehouse")}</label>
                <select
                  value={grnWarehouseId}
                  onChange={(e) => setGrnWarehouseId(e.target.value)}
                  className="w-full h-9 rounded-lg border border-border bg-background px-3 text-xs"
                >
                  {inventoryWarehouses.map((w) => (
                    <option key={w.id} value={w.id}>{pick(w.name.ar, w.name.en)} ({w.code})</option>
                  ))}
                </select>
              </div>
              <div className="rounded-xl border border-border/60 overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-muted/40 text-muted-foreground">
                    <tr>
                      <th className="p-2.5 text-start">{pick("الصنف", "Item")}</th>
                      <th className="p-2.5 text-center">{pick("المطلوب", "Ordered")}</th>
                      <th className="p-2.5 text-center">{pick("المستلم فعلياً", "Received Qty")}</th>
                      <th className="p-2.5 text-center">{pick("سعر الوحدة", "Unit Cost")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/40">
                    {(grnPo.items && grnPo.items.length > 0
                      ? grnPo.items
                      : [{ id: `itm-${grnPo.id}`, sku: "", name: grnPo.party, quantity: 1, unit: { ar: "شحنة", en: "lot" }, unitPrice: grnPo.amount, total: grnPo.amount }]
                    ).map((it, idx) => {
                      const key = it.id || String(idx);
                      return (
                        <tr key={key}>
                          <td className="p-2.5 font-medium">{pick(it.name.ar, it.name.en)}</td>
                          <td className="p-2.5 text-center font-mono">{it.quantity}</td>
                          <td className="p-2.5 text-center">
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={grnQtyMap[key] ?? it.quantity}
                              onChange={(e) => setGrnQtyMap((m) => ({ ...m, [key]: Number(e.target.value) }))}
                              className="w-24 h-8 rounded border border-border bg-background px-2 text-center font-mono"
                            />
                          </td>
                          <td className="p-2.5 text-center">
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={grnCostMap[key] ?? it.unitPrice}
                              onChange={(e) => setGrnCostMap((m) => ({ ...m, [key]: Number(e.target.value) }))}
                              className="w-24 h-8 rounded border border-border bg-background px-2 text-center font-mono"
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p className="text-[11px] text-muted-foreground">
                {pick(
                  "سيتم إضافة الكميات المستلمة للمخزن وتحديث متوسط التكلفة المرجح (AVCO) تلقائياً.",
                  "Received quantities will be added to stock and Weighted Average Cost (AVCO) will be recalculated automatically."
                )}
              </p>
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-border/60 px-5 py-3 bg-muted/20">
              <Btn variant="outline" onClick={() => setGrnPo(null)}>{pick("إلغاء", "Cancel")}</Btn>
              <Btn onClick={handleConfirmGrn}>{pick("تأكيد الاستلام وتحديث التكلفة", "Confirm GRN & Update Cost")}</Btn>
            </div>
          </div>
        </div>
      )}

      {/* 3-Way Matching Modal (PO <-> GRN <-> Vendor Bill) */}
      {matchPo && (() => {
        const rec = getMatchForPo(matchPo.id);
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
            <div className="w-full max-w-lg rounded-2xl border border-border bg-card shadow-2xl overflow-hidden">
              <div className="flex items-center justify-between border-b border-border/60 px-5 py-4 bg-muted/30">
                <div className="flex items-center gap-2">
                  <ClipboardCheck className="size-5 text-primary" />
                  <div>
                    <h3 className="text-sm font-bold">{pick("المطابقة الثلاثية (3-Way Matching)", "3-Way Matching Verification")}</h3>
                    <p className="text-xs text-muted-foreground font-mono">{matchPo.id}</p>
                  </div>
                </div>
                <button type="button" onClick={() => setMatchPo(null)} className="p-1.5 rounded-lg hover:bg-muted">
                  <X className="size-4" />
                </button>
              </div>
              <div className="p-5 space-y-4">
                <div className="grid grid-cols-3 gap-3 text-center">
                  <div className="rounded-xl border border-border/60 p-3 bg-muted/20">
                    <div className="text-[11px] text-muted-foreground">{pick("أمر الشراء (PO)", "PO Amount")}</div>
                    <div className="text-sm font-bold font-mono mt-1">{money(matchPo.amount)}</div>
                  </div>
                  <div className="rounded-xl border border-border/60 p-3 bg-muted/20">
                    <div className="text-[11px] text-muted-foreground">{pick("الاستلام (GRN)", "GRN Value")}</div>
                    <div className="text-sm font-bold font-mono mt-1">
                      {rec?.grnAmount !== undefined ? money(rec.grnAmount) : pick("لم يُستلم", "Pending")}
                    </div>
                  </div>
                  <div className="rounded-xl border border-border/60 p-3 bg-muted/20">
                    <div className="text-[11px] text-muted-foreground">{pick("فاتورة المورد", "Vendor Bill")}</div>
                    <div className="text-sm font-bold font-mono mt-1">
                      {rec?.vendorBillAmount !== undefined ? money(rec.vendorBillAmount) : pick("غير مدخلة", "Pending")}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">{pick("رقم فاتورة المورد", "Vendor Bill No.")}</label>
                    <input
                      type="text"
                      value={vendorBillNo}
                      onChange={(e) => setVendorBillNo(e.target.value)}
                      className="w-full h-9 rounded-lg border border-border bg-background px-3 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">{pick("إجمالي فاتورة المورد", "Vendor Bill Amount")}</label>
                    <input
                      type="number"
                      step="0.01"
                      value={vendorBillAmount}
                      onChange={(e) => setVendorBillAmount(e.target.value)}
                      className="w-full h-9 rounded-lg border border-border bg-background px-3 text-xs font-mono"
                    />
                  </div>
                </div>

                {rec?.status === "discrepancy" && (
                  <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-rose-600">
                      <ShieldAlert className="size-4" />
                      <span>{pick(`فارق مطابقة: ${money(rec.variance)}`, `Discrepancy: ${money(rec.variance)}`)}</span>
                    </div>
                    {canApproveOverride && (
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          placeholder={pick("سبب اعتماد الفارق (للمدير فقط)...", "Manager override reason...")}
                          value={overrideReason}
                          onChange={(e) => setOverrideReason(e.target.value)}
                          className="flex-1 h-8 rounded-lg border border-border bg-background px-2.5 text-xs"
                        />
                        <Btn
                          variant="outline"
                          onClick={async () => {
                            if (!overrideReason.trim()) return;
                            await overrideMatchDiscrepancy(matchPo.id, overrideReason.trim());
                            setMatchPo(null);
                          }}
                        >
                          {pick("اعتماد الفارق", "Approve Override")}
                        </Btn>
                      </div>
                    )}
                  </div>
                )}
              </div>
              <div className="flex items-center justify-end gap-2 border-t border-border/60 px-5 py-3 bg-muted/20">
                <Btn variant="outline" onClick={() => setMatchPo(null)}>{pick("إغلاق", "Close")}</Btn>
                <Btn onClick={handleConfirmMatch}>{pick("فحص وحفظ المطابقة", "Verify & Save Match")}</Btn>
              </div>
            </div>
          </div>
        );
      })()}
      {/* Purchase Return (Debit Note) Modal */}
      {debitPo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-2xl rounded-2xl border border-border bg-card shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-border/60 px-5 py-4 bg-muted/30">
              <div className="flex items-center gap-2">
                <RotateCcw className="size-5 text-amber-600" />
                <div>
                  <h3 className="text-sm font-bold">{pick("إصدار إشعار مدين (مرتجع مشتريات للمورد)", "Issue Purchase Debit Note")}</h3>
                  <p className="text-xs text-muted-foreground font-mono">{debitPo.id} — {pick(debitPo.party.ar, debitPo.party.en)}</p>
                </div>
              </div>
              <button type="button" onClick={() => setDebitPo(null)} className="p-1.5 rounded-lg hover:bg-muted">
                <X className="size-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto">
              <div>
                <label className="block text-xs font-semibold mb-1">{pick("المخزن المصروف منه المرتجع", "Source Warehouse")}</label>
                <select
                  value={debitWarehouseId}
                  onChange={(e) => setDebitWarehouseId(e.target.value)}
                  className="w-full h-9 rounded-lg border border-border bg-background px-3 text-xs"
                >
                  {inventoryWarehouses.map((w) => (
                    <option key={w.id} value={w.id}>{pick(w.name.ar, w.name.en)} ({w.code})</option>
                  ))}
                </select>
              </div>
              <div className="rounded-xl border border-border/60 overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-muted/40 text-muted-foreground">
                    <tr>
                      <th className="p-2.5 text-start">{pick("الصنف", "Item")}</th>
                      <th className="p-2.5 text-center">{pick("الكمية الأصلية", "Orig Qty")}</th>
                      <th className="p-2.5 text-center">{pick("كمية المرتجع للمورد", "Return Qty")}</th>
                      <th className="p-2.5 text-end">{pick("سعر الوحدة", "Unit Cost")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/40">
                    {(debitPo.items && debitPo.items.length > 0
                      ? debitPo.items
                      : [{ id: `itm-${debitPo.id}`, sku: "", name: debitPo.party, quantity: 1, unit: { ar: "شحنة", en: "lot" }, unitPrice: debitPo.amount, total: debitPo.amount }]
                    ).map((it, idx) => {
                      const key = it.id || String(idx);
                      return (
                        <tr key={key}>
                          <td className="p-2.5 font-medium">{pick(it.name.ar, it.name.en)}</td>
                          <td className="p-2.5 text-center font-mono">{it.quantity}</td>
                          <td className="p-2.5 text-center">
                            <input
                              type="number"
                              min="0"
                              max={it.quantity}
                              step="0.01"
                              value={debitQtyMap[key] ?? it.quantity}
                              onChange={(e) => setDebitQtyMap((m) => ({ ...m, [key]: Number(e.target.value) }))}
                              className="w-24 h-8 rounded border border-border bg-background px-2 text-center font-mono"
                            />
                          </td>
                          <td className="p-2.5 text-end font-mono">{money(it.unitPrice)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">{pick("سبب المرتجع للمورد", "Return Reason")}</label>
                <input
                  type="text"
                  value={debitReason}
                  onChange={(e) => setDebitReason(e.target.value)}
                  placeholder={pick("مثال: خامات غير مطابقة للمواصفات / منتهية الصلاحية...", "e.g., Non-conforming raw materials / expired...")}
                  className="w-full h-9 rounded-lg border border-border bg-background px-3 text-xs"
                />
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-border/60 px-5 py-3 bg-muted/20">
              <Btn variant="outline" onClick={() => setDebitPo(null)}>{pick("إلغاء", "Cancel")}</Btn>
              <Btn onClick={handleConfirmDebitNote}>{pick("إصدار إشعار المدين وترحيل القيود", "Issue Debit Note & Post GL")}</Btn>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
