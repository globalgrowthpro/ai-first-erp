import { useState, useRef, useMemo } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Plus, Edit2, Trash2, CheckCircle2, Building2, ExternalLink, Eye, Upload, Download, AlertTriangle, Store, FileSpreadsheet, Calendar, RotateCcw, Search, ChevronDown, BadgePercent, Layers, Tag, X } from "lucide-react";
import * as XLSX from "xlsx";
import { safeDownloadWorkbook } from "@/lib/excel-utils";
import { useI18n } from "@/lib/i18n";
import { usePermission } from "@/lib/auth-store";
import { Btn, DataTable, KpiCard, PageHeader, Panel, StatusPill, Td, TablePagination, usePagination } from "@/components/kit";
import { useSalesStore, type BizDocument } from "@/lib/documents-store";
import { useDispatchStore } from "@/lib/dispatch-store";
import { useInventoryStore } from "@/lib/inventory-store";
import { useJournalStore } from "@/lib/accounting-store";
import { useReturnsStore, type ReturnDisposition, type ReturnNoteItem } from "@/lib/returns-store";
import { usePartnersStore } from "@/lib/partners-store";
import { checkCustomerCreditLimit } from "@/lib/loyalty-store";
import { documentMatchesCategory, getMergedSalesCategories } from "@/lib/sales-categories";
import { DocumentFormModal, ConfirmDeleteDialog } from "@/components/documents/DocumentFormModal";
import { AdminPosOrdersView } from "@/components/pos/AdminPosOrdersView";
import { AdminPosShiftsView } from "@/components/pos/AdminPosShiftsView";
import { SalesReportsHub } from "@/components/sales/SalesReportsHub";
import { SalesAnalysisReportView } from "@/components/sales/SalesAnalysisReportView";
import { usePosOrdersStore } from "@/lib/pos-orders-store";
import { FileText, ShoppingBag, History, BarChart3, TrendingUp } from "lucide-react";

export const Route = createFileRoute("/sales")({
  head: () => ({
    meta: [
      { title: "Sales & Invoices — Hafez ERP" },
      {
        name: "description",
        content: "Sales invoices, balances and collection status with AI-assisted invoice creation.",
      },
      { property: "og:title", content: "Sales & Invoices — Hafez ERP" },
      { property: "og:description", content: "Track invoices, balances and overdue collections." },
    ],
  }),
  component: Sales,
});

function Sales() {
  const { t, pick, money } = useI18n();
  const { canPerformAction } = usePermission();
  const canCreateInvoice = canPerformAction("invoice.create");
  const canDeleteInvoice = canPerformAction("invoice.delete");
  const navigate = useNavigate();
  const { documents, addDocument, updateDocument, deleteDocument, markPaid, nextCode } =
    useSalesStore();
  const { addOrder: addDispatchOrder } = useDispatchStore();

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<BizDocument | null>(null);
  const [deleting, setDeleting] = useState<BizDocument | null>(null);
  const [importMsg, setImportMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [salesTab, setSalesTab] = useState<"pos_orders" | "pos_shifts" | "sales_analysis" | "all_invoices" | "commercial" | "sales_reports" | "credit_notes">("pos_orders");
  const { metrics: posMetrics } = usePosOrdersStore();
  const { categories: inventoryCategories, products: inventoryProducts, warehouses: inventoryWarehouses, consumeAssemblyStock, recordStockMove } = useInventoryStore();
  const { addEntries: addJournalEntries } = useJournalStore();
  const { creditNotes, addReturnNote } = useReturnsStore();
  const { partners } = usePartnersStore();

  const [returnInv, setReturnInv] = useState<BizDocument | null>(null);
  const [returnQtyMap, setReturnQtyMap] = useState<Record<string, number>>({});
  const [returnDisposition, setReturnDisposition] = useState<ReturnDisposition>("restock");
  const [returnWarehouseId, setReturnWarehouseId] = useState("");
  const [returnReason, setReturnReason] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Filters for Standard & Commercial Invoices
  const [invSearch, setInvSearch] = useState("");
  const [invDateFrom, setInvDateFrom] = useState("");
  const [invDateTo, setInvDateTo] = useState("");
  const [invDatePreset, setInvDatePreset] = useState<"all" | "today" | "yesterday" | "week" | "month" | "custom">("all");
  const [invStatus, setInvStatus] = useState("all");
  const [invCategoryFilter, setInvCategoryFilter] = useState("all");
  const [invProductFilter, setInvProductFilter] = useState("all");

  const handleApplyInvPreset = (preset: "all" | "today" | "yesterday" | "week" | "month") => {
    setInvDatePreset(preset);
    const d = new Date();
    const formatD = (dt: Date) => {
      const y = dt.getFullYear();
      const m = String(dt.getMonth() + 1).padStart(2, "0");
      const day = String(dt.getDate()).padStart(2, "0");
      return `${y}-${m}-${day}`;
    };
    const today = formatD(d);

    if (preset === "all") {
      setInvDateFrom("");
      setInvDateTo("");
    } else if (preset === "today") {
      setInvDateFrom(today);
      setInvDateTo(today);
    } else if (preset === "yesterday") {
      const y = new Date();
      y.setDate(y.getDate() - 1);
      const yStr = formatD(y);
      setInvDateFrom(yStr);
      setInvDateTo(yStr);
    } else if (preset === "week") {
      const w = new Date();
      w.setDate(w.getDate() - 7);
      setInvDateFrom(formatD(w));
      setInvDateTo(today);
    } else if (preset === "month") {
      const mStart = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
      setInvDateFrom(mStart);
      setInvDateTo(today);
    }
  };

  const salesCategoryOptions = useMemo(() => {
    return getMergedSalesCategories(inventoryCategories);
  }, [inventoryCategories]);

  const salesProductOptions = useMemo(() => {
    const map = new Map<string, { id: string; nameAr: string; nameEn: string; sku: string }>();
    for (const doc of documents) {
      for (const it of doc.items || []) {
        const ar = it.name?.ar || (typeof it.name === "string" ? it.name : it.sku || it.id);
        const en = it.name?.en || (typeof it.name === "string" ? it.name : it.sku || it.id);
        const key = (it.sku || ar || it.id).trim();
        if (key && !map.has(key)) {
          map.set(key, {
            id: key,
            nameAr: ar,
            nameEn: en,
            sku: it.sku || "",
          });
        }
      }
    }
    return Array.from(map.values()).sort((a, b) => a.nameAr.localeCompare(b.nameAr, "ar"));
  }, [documents]);

  const filteredDocuments = useMemo(() => {
    return documents.filter((inv) => {
      if (salesTab === "commercial" && !(inv.balance > 0 || inv.status !== "paid")) return false;
      if (invStatus !== "all" && inv.status !== invStatus) return false;
      if (invCategoryFilter !== "all") {
        if (!documentMatchesCategory(inv, invCategoryFilter, inventoryProducts, inventoryCategories)) {
          return false;
        }
      }
      if (invProductFilter !== "all") {
        const selNorm = invProductFilter.toLowerCase().trim();
        const hasItem = (inv.items || []).some((it) => {
          const itSku = (it.sku || "").toLowerCase().trim();
          const itId = (it.id || "").toLowerCase().trim();
          const ar = (it.name?.ar || (typeof it.name === "string" ? it.name : "")).toLowerCase().trim();
          const en = (it.name?.en || (typeof it.name === "string" ? it.name : "")).toLowerCase().trim();
          return (
            itSku === selNorm ||
            itId === selNorm ||
            ar === selNorm ||
            en === selNorm ||
            ar.includes(selNorm) ||
            selNorm.includes(ar)
          );
        });
        if (!hasItem) return false;
      }
      if (invSearch.trim()) {
        const q = invSearch.toLowerCase().trim();
        const matchId = String(inv.id || "").toLowerCase().includes(q);
        const matchParty = `${inv.party?.ar || ""} ${inv.party?.en || ""}`.toLowerCase().includes(q);
        const matchItem = (inv.items || []).some((it) => {
          const ar = (it.name?.ar || (typeof it.name === "string" ? it.name : "")).toLowerCase();
          const en = (it.name?.en || (typeof it.name === "string" ? it.name : "")).toLowerCase();
          const sku = (it.sku || "").toLowerCase();
          return ar.includes(q) || en.includes(q) || sku.includes(q);
        });
        if (!matchId && !matchParty && !matchItem) return false;
      }
      if (invDateFrom || invDateTo) {
        const invDateOnly = inv.date ? (inv.date.includes("T") ? inv.date.slice(0, 10) : inv.date) : "";
        if (invDateOnly) {
          if (invDateFrom && invDateOnly < invDateFrom) return false;
          if (invDateTo && invDateOnly > invDateTo) return false;
        }
      }

      return true;
    });
  }, [documents, salesTab, invStatus, invCategoryFilter, invProductFilter, invSearch, invDateFrom, invDateTo, inventoryProducts, inventoryCategories]);

  const {
    currentPage: invPage,
    setCurrentPage: setInvPage,
    paginatedItems: paginatedDocuments,
  } = usePagination(filteredDocuments, 30);

  const outstanding = filteredDocuments.reduce((s, i) => s + i.balance, 0);
  const total = filteredDocuments.reduce((s, i) => s + i.amount, 0);

  const handleExportInvoicesExcel = () => {
    if (!filteredDocuments.length) {
      alert(pick("لا توجد فواتير لتصديرها وفق الفلاتر الحالية", "No invoices matching current filters to export"));
      return;
    }

    const exportRows = filteredDocuments.map((inv, idx) => ({
      "م": idx + 1,
      "رقم الفاتورة": inv.id,
      "العميل": pick(inv.party.ar, inv.party.en),
      "الفرع": inv.branch ? pick(inv.branch.ar, inv.branch.en) : "-",
      "التاريخ": inv.date,
      "قيمة الفاتورة (ج.م)": inv.amount,
      "الرصيد المتبقي (ج.م)": inv.balance,
      "حالة السداد":
        inv.status === "paid"
          ? "مسدد بالكامل"
          : inv.status === "partial"
          ? "مسدد جزئياً"
          : inv.status === "overdue"
          ? "متأخر"
          : "مسودة",
    }));

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(exportRows);
    ws["!cols"] = [
      { wch: 5 },
      { wch: 16 },
      { wch: 25 },
      { wch: 20 },
      { wch: 14 },
      { wch: 18 },
      { wch: 18 },
      { wch: 16 },
    ];
    XLSX.utils.book_append_sheet(wb, ws, "فواتير_المبيعات");
    const dateSuffix = invDateFrom || invDateTo ? `_من_${invDateFrom || "البداية"}_إلى_${invDateTo || "اليوم"}` : `_${new Date().toISOString().slice(0, 10)}`;
    safeDownloadWorkbook(wb, `فواتير_المبيعات${dateSuffix}.xlsx`);
  };

  const handleDownloadTemplate = () => {
    const sampleRows = [
      {
        "رقم_الفاتورة_ID": "INV-1001",
        "العميل_Customer": "شركة الأمل",
        "الفرع_Branch": "الفرع الرئيسي",
        "التاريخ_Date": "2026-10-01",
        "كود_الصنف_SKU": "SKU-001",
        "اسم_الصنف_ItemName": "منتج أ",
        "الكمية_Qty": 10,
        "سعر_الوحدة_Price": 150,
        "الوحدة_Unit": "قطعة",
        "طريقة_الدفع_PaymentMethod": "cash",
        "المدفوع_Paid": 2000,
        "حالة_السداد_Status": "partial"
      },
      {
        "رقم_الفاتورة_ID": "INV-1001",
        "العميل_Customer": "شركة الأمل",
        "الفرع_Branch": "الفرع الرئيسي",
        "التاريخ_Date": "2026-10-01",
        "كود_الصنف_SKU": "SKU-002",
        "اسم_الصنف_ItemName": "منتج ب",
        "الكمية_Qty": 5,
        "سعر_الوحدة_Price": 100,
        "الوحدة_Unit": "قطعة",
        "طريقة_الدفع_PaymentMethod": "cash",
        "المدفوع_Paid": 2000,
        "حالة_السداد_Status": "partial"
      },
      {
        "رقم_الفاتورة_ID": "INV-1002",
        "العميل_Customer": "مؤسسة النور",
        "الفرع_Branch": "مستودع الشرق",
        "التاريخ_Date": "2026-10-02",
        "كود_الصنف_SKU": "SKU-003",
        "اسم_الصنف_ItemName": "منتج ج",
        "الكمية_Qty": 20,
        "سعر_الوحدة_Price": 50,
        "الوحدة_Unit": "قطعة",
        "طريقة_الدفع_PaymentMethod": "bank_transfer",
        "المدفوع_Paid": 1000,
        "حالة_السداد_Status": "paid"
      }
    ];
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(sampleRows);
    XLSX.utils.book_append_sheet(wb, ws, "الفواتير_Invoices");
    safeDownloadWorkbook(wb, "نموذج_استيراد_الفواتير_الشامل.xlsx");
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
          const rawId = String(row["رقم_الفاتورة_ID"] || row["ID"] || `INV-IMP-${Date.now()}-${idx}`).trim();
          if (!acc[rawId]) acc[rawId] = [];
          acc[rawId].push(row);
          return acc;
        }, {});

        let count = 0;
        for (const [invId, rows] of Object.entries(grouped)) {
          const firstRow = rows[0] || {};
          const rawCustomer = String(firstRow["العميل_Customer"] || firstRow["Customer"] || "عميل مبيعات").trim();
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
            id: invId,
            date: rawDate,
            party: { ar: rawCustomer, en: rawCustomer },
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
            linkedDoc: { type: "sales", id: created.id },
            status: "draft",
            totalItems: created.items?.reduce((sum: number, item: any) => sum + item.quantity, 0) || 0,
            items: [],
          });
          count++;
        }

        setImportMsg({ type: "success", text: pick(`تم استيراد ${count} فاتورة بنجاح`, `Successfully imported ${count} invoices`) });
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

  const openEdit = (doc: BizDocument) => {
    setEditing(doc);
    setFormOpen(true);
  };

  const openCreditNoteModal = (inv: BizDocument) => {
    const items = inv.items && inv.items.length > 0
      ? inv.items
      : [{ id: `itm-${inv.id}`, sku: "", name: inv.party, quantity: 1, unit: { ar: "طلب", en: "order" }, unitPrice: inv.amount, total: inv.amount }];
    const qMap: Record<string, number> = {};
    items.forEach((it, idx) => {
      qMap[it.id || String(idx)] = Number(it.quantity) || 1;
    });
    setReturnQtyMap(qMap);
    setReturnDisposition("restock");
    setReturnWarehouseId(inventoryWarehouses[0]?.id || "");
    setReturnReason("");
    setReturnInv(inv);
  };

  const handleConfirmCreditNote = async () => {
    if (!returnInv) return;
    const rawItems = returnInv.items && returnInv.items.length > 0
      ? returnInv.items
      : [{ id: `itm-${returnInv.id}`, sku: "", name: returnInv.party, quantity: 1, unit: { ar: "طلب", en: "order" }, unitPrice: returnInv.amount, total: returnInv.amount }];

    const returnItems: ReturnNoteItem[] = rawItems
      .map((it, idx) => {
        const key = it.id || String(idx);
        const rQty = Math.min(Number(it.quantity) || 1, Math.max(0, Number(returnQtyMap[key] ?? 0)));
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
          costPrice: Number(matchedProd?.costPrice) || 0,
          total: Math.round(rQty * (Number(it.unitPrice) || 0) * 100) / 100,
        };
      })
      .filter((i) => i.returnQty > 0);

    if (returnItems.length === 0) return;

    const note = await addReturnNote({
      noteType: "credit_note",
      originalDocId: returnInv.id,
      party: returnInv.party,
      returnDate: new Date().toISOString().slice(0, 10),
      disposition: returnDisposition,
      warehouseId: returnWarehouseId,
      reason: returnReason.trim() || undefined,
      taxRate: returnInv.taxRate ?? (returnInv.taxAmount ? 14 : 0),
      items: returnItems,
    });

    let cogsValue = 0;
    for (const ri of returnItems) {
      cogsValue += ri.returnQty * ri.costPrice;
      if (returnDisposition === "restock" && ri.productId) {
        try {
          await recordStockMove({
            moveType: "in",
            productId: ri.productId,
            quantity: ri.returnQty,
            toWarehouseId: returnWarehouseId || null,
            unitCost: ri.costPrice > 0 ? ri.costPrice : undefined,
            reference: `${note.id} (${returnInv.id})`,
          });
        } catch {
          // continue remaining items
        }
      }
    }
    cogsValue = Math.round(cogsValue * 100) / 100;

    const entries: any[] = [
      {
        date: note.returnDate,
        reference: note.id,
        memo: {
          ar: `إشعار دائن (مرتجع مبيعات) للفاتورة ${returnInv.id}`,
          en: `Sales Return Credit Note for ${returnInv.id}`,
        },
        accountCode: "4100",
        account: { ar: "مبيعات الحلويات والمخبوزات (مرتجعات)", en: "Sales Returns & Revenue Reversal" },
        debit: note.subtotal,
        credit: 0,
        status: "posted" as const,
      },
    ];
    if (note.taxAmount > 0) {
      entries.push({
        date: note.returnDate,
        reference: note.id,
        memo: { ar: `عكس ضريبة القيمة المضافة لإشعار دائن ${note.id}`, en: `Reverse Output VAT for ${note.id}` },
        accountCode: "2120",
        account: { ar: "ضريبة القيمة المضافة المستحقة (14%)", en: "VAT Payable (14%)" },
        debit: note.taxAmount,
        credit: 0,
        status: "posted" as const,
      });
    }
    entries.push({
      date: note.returnDate,
      reference: note.id,
      memo: { ar: `تخفيض حساب العميل لإشعار دائن ${note.id}`, en: `AR Reduction for Credit Note ${note.id}` },
      accountCode: "1120",
      account: { ar: "حسابات العملاء والذمم المدينة", en: "Accounts Receivable" },
      debit: 0,
      credit: note.totalAmount,
      status: "posted" as const,
    });

    if (cogsValue > 0) {
      entries.push(
        {
          date: note.returnDate,
          reference: note.id,
          memo: {
            ar: returnDisposition === "restock"
              ? `إعادة بضاعة مرتجعة للمخزون (${note.id})`
              : `إثبات هالك وتالف مرتجع مبيعات (${note.id})`,
            en: returnDisposition === "restock"
              ? `Restock Inventory on Return (${note.id})`
              : `Spoilage Write-off on Return (${note.id})`,
          },
          accountCode: returnDisposition === "restock" ? "1131" : "5290",
          account: returnDisposition === "restock"
            ? { ar: "مخزون بضاعة بغرض البيع (بضاعة تامة)", en: "Finished Goods Merchandise Inventory" }
            : { ar: "مصروف تالف وهالك مخزون", en: "Inventory Spoilage & Wastage Expense" },
          debit: cogsValue,
          credit: 0,
          status: "posted" as const,
        },
        {
          date: note.returnDate,
          reference: note.id,
          memo: { ar: `عكس تكلفة البضاعة المباعة (${note.id})`, en: `Reverse COGS (${note.id})` },
          accountCode: "5100",
          account: { ar: "تكلفة البضاعة المباعة (COGS)", en: "Cost of Goods Sold (COGS)" },
          debit: 0,
          credit: cogsValue,
          status: "posted" as const,
        }
      );
    }

    addJournalEntries(entries);
    setImportMsg({
      type: "success",
      text: pick(
        `تم إصدار إشعار الدائن ${note.id} وترحيل القيود العكسية وتحديث المخزون بنجاح.`,
        `Issued Credit Note ${note.id} with reversing GL/VAT entries and stock update.`
      ),
    });
    setReturnInv(null);
  };

  const handleSave = async (doc: Omit<BizDocument, "id"> & { id?: string }) => {
    if (editing) {
      updateDocument(editing.id, doc);
    } else {
      // Enforce Hard / Soft Customer Credit Limit on unpaid B2B invoices
      const matchedPartner = partners.find(
        (p) =>
          p.type === "customer" &&
          (p.id === doc.partnerId ||
            p.name.ar === doc.party.ar ||
            p.name.en === doc.party.en)
      );
      const unpaid = doc.status === "paid" ? 0 : Number(doc.balance ?? doc.amount ?? 0);
      const creditCheck = checkCustomerCreditLimit(matchedPartner, unpaid);
      if (!creditCheck.allowed && !canPerformAction("payment.approve")) {
        setImportMsg({
          type: "error",
          text: pick(
            creditCheck.message?.ar || "تم تجاوز الحد الائتماني للعميل",
            creditCheck.message?.en || "Customer credit limit exceeded"
          ),
        });
        return;
      }
      if (creditCheck.warningOnly && creditCheck.message) {
        setImportMsg({
          type: "error",
          text: pick(creditCheck.message.ar, creditCheck.message.en),
        });
      }

      const created = await addDocument(doc);
      // Auto-create Dispatch Order
      addDispatchOrder({
        date: created.date,
        branch: created.branch || { ar: "الفرع الرئيسي", en: "Main Branch" },
        linkedDoc: { type: "sales", id: created.id },
        status: "draft",
        totalItems: created.items?.reduce((sum: number, item: any) => sum + item.quantity, 0) || 0,
        items: [],
      });

      // Auto-deduct inventory & post Weighted Average COGS journal entry
      if (created.items && created.items.length > 0) {
        let totalCogs = 0;
        for (const item of created.items) {
          const matchedProd = inventoryProducts.find(
            (p) =>
              p.sku === item.sku ||
              p.name.ar === item.name?.ar ||
              p.name.en === item.name?.en
          );
          if (matchedProd && item.quantity > 0) {
            totalCogs += (Number(matchedProd.costPrice) || 0) * Number(item.quantity);
            try {
              await consumeAssemblyStock(matchedProd.sku, item.quantity, undefined, created.id);
            } catch {
              // ignore stock deduction error if item is service/non-stocked
            }
          }
        }
        totalCogs = Math.round(totalCogs * 100) / 100;
        if (totalCogs > 0) {
          addJournalEntries([
            {
              date: created.date,
              reference: created.id,
              memo: {
                ar: `إثبات تكلفة البضاعة المباعة (COGS) للفاتورة ${created.id}`,
                en: `Auto-COGS for Sales Invoice ${created.id}`,
              },
              accountCode: "5100",
              account: { ar: "تكلفة البضاعة المباعة (COGS)", en: "Cost of Goods Sold (COGS)" },
              debit: totalCogs,
              credit: 0,
              status: "posted",
            },
            {
              date: created.date,
              reference: created.id,
              memo: {
                ar: `صرف مخزون بضاعة تامة للفاتورة ${created.id}`,
                en: `Inventory Reduction for Sales Invoice ${created.id}`,
              },
              accountCode: "1131",
              account: { ar: "مخزون بضاعة بغرض البيع (بضاعة تامة)", en: "Finished Goods Merchandise Inventory" },
              debit: 0,
              credit: totalCogs,
              status: "posted",
            },
          ]);
        }
      }
    }
    setEditing(null);
  };

  return (
    <>
      <PageHeader
        title={t("nav_sales")}
        subtitle={pick("الفواتير والتحصيل", "Invoices and collection")}
        actions={
          <div className="flex flex-wrap items-center justify-center sm:justify-end gap-1.5 sm:gap-2">
            <input
              type="file"
              accept=".xlsx, .xls"
              ref={fileInputRef}
              className="hidden"
              onChange={handleImportExcel}
            />
            <Btn variant="outline" className="hidden sm:inline-flex" onClick={handleDownloadTemplate} title={pick("تحميل نموذج استيراد الفواتير", "Download Invoices Template")}>
              <Download className="size-4" />
            </Btn>
            <Btn variant="outline" className="hidden sm:inline-flex text-emerald-600 border-emerald-600/30 hover:bg-emerald-500/10" onClick={() => fileInputRef.current?.click()} title={pick("استيراد فواتير", "Import Invoices")}>
              <Upload className="size-4" />
              <span>{pick("استيراد", "Import")}</span>
            </Btn>
            <Btn
              variant="outline"
              className="hidden sm:inline-flex text-emerald-600 border-emerald-600/30 hover:bg-emerald-500/10"
              onClick={handleExportInvoicesExcel}
              title={pick("تصدير الفواتير إلى Excel", "Export Invoices to Excel")}
            >
              <FileSpreadsheet className="size-4" />
              <span>{pick("تصدير Excel", "Export Excel")}</span>
            </Btn>
            <Link to="/sales-analysis">
              <Btn
                variant="outline"
                className="text-amber-600 dark:text-amber-400 border-amber-500/30 hover:bg-amber-500/10 gap-1.5 text-xs px-2.5 sm:px-3"
                title={pick("تقرير تحليل المبيعات التفصيلي", "Sales Analysis Report")}
              >
                <TrendingUp className="size-3.5 sm:size-4" />
                <span>{pick("التحليلات", "Analysis")}</span>
              </Btn>
            </Link>
            <Link to="/discounts">
              <Btn
                variant="outline"
                className="text-pink-600 dark:text-pink-400 border-pink-500/30 hover:bg-pink-500/10 gap-1.5 text-xs px-2.5 sm:px-3"
                title={pick("الخصومات والعروض الترويجية", "Discounts & Promotional Offers")}
              >
                <BadgePercent className="size-3.5 sm:size-4" />
                <span>{pick("العروض", "Discounts")}</span>
              </Btn>
            </Link>
            <Link to="/pos">
              <Btn className="bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-slate-950 font-bold border-none shadow-sm shadow-amber-500/25 gap-1.5 text-xs px-2.5 sm:px-3">
                <Store className="size-3.5 sm:size-4" />
                <span>{pick("الكاشير", "POS")}</span>
              </Btn>
            </Link>
            <Btn onClick={openNew} className="gap-1.5 text-xs px-2.5 sm:px-3">
              <Plus className="size-3.5 sm:size-4" />
              <span>{t("newInvoice")}</span>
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

      {/* Sales Section Tabs */}
      <div className="flex items-center gap-2 border-b border-border/80 pb-3 mb-4 overflow-x-auto no-scrollbar">
        <button
          type="button"
          onClick={() => setSalesTab("pos_orders")}
          className={`flex items-center gap-2 px-3.5 py-2 sm:px-4 sm:py-2.5 rounded-xl text-xs font-black transition-all cursor-pointer whitespace-nowrap shrink-0 ${
            salesTab === "pos_orders"
              ? "bg-primary text-primary-foreground shadow-sm"
              : "bg-card border border-border/70 text-muted-foreground hover:text-foreground hover:bg-muted"
          }`}
        >
          <Store className={`w-4 h-4 shrink-0 ${salesTab === "pos_orders" ? "text-amber-300" : "text-amber-500"}`} />
          <span>{pick("فواتير وطلبات الكاشير (POS)", "POS Retail Orders")}</span>
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-black transition-all ${
              salesTab === "pos_orders"
                ? "bg-white text-slate-950 shadow-sm ring-1 ring-black/10"
                : "bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30"
            }`}
          >
            {posMetrics?.totalCount ?? 0} {pick("طلب", "orders")}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setSalesTab("pos_shifts")}
          className={`flex items-center gap-2 px-3.5 py-2 sm:px-4 sm:py-2.5 rounded-xl text-xs font-black transition-all cursor-pointer whitespace-nowrap shrink-0 ${
            salesTab === "pos_shifts"
              ? "bg-primary text-primary-foreground shadow-sm"
              : "bg-card border border-border/70 text-muted-foreground hover:text-foreground hover:bg-muted"
          }`}
        >
          <History className="w-4 h-4 shrink-0" />
          <span>{pick("ورديات ونقدية الكاشير", "Cashier Shifts & Cash")}</span>
        </button>

        <button
          type="button"
          onClick={() => setSalesTab("sales_analysis")}
          className={`flex items-center gap-2 px-3.5 py-2 sm:px-4 sm:py-2.5 rounded-xl text-xs font-black transition-all cursor-pointer whitespace-nowrap shrink-0 ${
            salesTab === "sales_analysis"
              ? "bg-primary text-primary-foreground shadow-sm"
              : "bg-card border border-border/70 text-muted-foreground hover:text-foreground hover:bg-muted"
          }`}
        >
          <TrendingUp className={`w-4 h-4 shrink-0 ${salesTab === "sales_analysis" ? "text-amber-300" : "text-amber-500"}`} />
          <span>{pick("تقرير تحليل المبيعات", "Sales Analysis Report")}</span>
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
              salesTab === "sales_analysis"
                ? "bg-white text-slate-950 shadow-sm"
                : "bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30"
            }`}
          >
            {pick("وزير الحلو", "Wazeer")}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setSalesTab("all_invoices")}
          className={`flex items-center gap-2 px-3.5 py-2 sm:px-4 sm:py-2.5 rounded-xl text-xs font-black transition-all cursor-pointer whitespace-nowrap shrink-0 ${
            salesTab === "all_invoices"
              ? "bg-primary text-primary-foreground shadow-sm"
              : "bg-card border border-border/70 text-muted-foreground hover:text-foreground hover:bg-muted"
          }`}
        >
          <FileText className="w-4 h-4 shrink-0" />
          <span>{pick("فواتير المبيعات العامة", "General Sales Invoices")}</span>
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-black transition-all ${
              salesTab === "all_invoices"
                ? "bg-white text-slate-950 shadow-sm ring-1 ring-black/10"
                : "bg-muted text-muted-foreground border border-border/70"
            }`}
          >
            {documents.length} {pick("فاتورة", "invoices")}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setSalesTab("commercial")}
          className={`flex items-center gap-2 px-3.5 py-2 sm:px-4 sm:py-2.5 rounded-xl text-xs font-black transition-all cursor-pointer whitespace-nowrap shrink-0 ${
            salesTab === "commercial"
              ? "bg-primary text-primary-foreground shadow-sm"
              : "bg-card border border-border/70 text-muted-foreground hover:text-foreground hover:bg-muted"
          }`}
        >
          <Building2 className="w-4 h-4 shrink-0" />
          <span>{pick("فواتير الشركات والآجل (B2B)", "Commercial / B2B Invoices")}</span>
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-black transition-all ${
              salesTab === "commercial"
                ? "bg-white text-slate-950 shadow-sm ring-1 ring-black/10"
                : "bg-muted text-muted-foreground border border-border/70"
            }`}
          >
            {documents.filter((inv) => inv.balance > 0 || inv.status !== "paid").length} {pick("فاتورة", "invoices")}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setSalesTab("sales_reports")}
          className={`flex items-center gap-2.5 px-4 py-2.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
            salesTab === "sales_reports"
              ? "bg-primary text-primary-foreground shadow-sm scale-102"
              : "bg-card border border-border/70 text-muted-foreground hover:text-foreground hover:bg-muted"
          }`}
        >
          <BarChart3 className={`w-4 h-4 ${salesTab === "sales_reports" ? "text-emerald-300" : "text-emerald-500"}`} />
          <span>{pick("تقارير المبيعات الشاملة", "Sales Reports Suite")}</span>
          <span
            className={`px-2.5 py-0.5 rounded-full text-[11px] font-mono font-black transition-all ${
              salesTab === "sales_reports"
                ? "bg-white text-slate-950 shadow-sm ring-1 ring-black/10"
                : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30"
            }`}
          >
            8 {pick("تقارير", "reports")}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setSalesTab("credit_notes")}
          className={`flex items-center gap-2.5 px-4 py-2.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
            salesTab === "credit_notes"
              ? "bg-primary text-primary-foreground shadow-sm scale-102"
              : "bg-card border border-border/70 text-muted-foreground hover:text-foreground hover:bg-muted"
          }`}
        >
          <RotateCcw className={`w-4 h-4 ${salesTab === "credit_notes" ? "text-rose-200" : "text-rose-500"}`} />
          <span>{pick("مرتجعات المبيعات (إشعار دائن)", "Credit Notes (Returns)")}</span>
          <span
            className={`px-2.5 py-0.5 rounded-full text-[11px] font-mono font-black transition-all ${
              salesTab === "credit_notes"
                ? "bg-white text-slate-950 shadow-sm ring-1 ring-black/10"
                : "bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30"
            }`}
          >
            {creditNotes.length}
          </span>
        </button>
      </div>

      {/* View 1: POS Retail Orders */}
      {salesTab === "pos_orders" && <AdminPosOrdersView />}

      {/* View 2: Cashier Shifts & Drawer Ledger */}
      {salesTab === "pos_shifts" && <AdminPosShiftsView />}

      {/* View 2.5: Sales Analysis Report (وزير الحلو) */}
      {salesTab === "sales_analysis" && <SalesAnalysisReportView />}

      {/* View 5: Comprehensive Sales Reports Hub */}
      {salesTab === "sales_reports" && <SalesReportsHub />}

      {/* View 6: Sales Returns (Credit Notes) */}
      {salesTab === "credit_notes" && (
        <Panel
          title={pick("سجل إشعارات الدائن ومرتجعات المبيعات", "Sales Returns & Credit Notes Ledger")}
          subtitle={pick("مرتجعات مرتبطة بالفواتير الأصلية مع قيود عكسية للضريبة وتكلفة البضاعة", "Invoice-linked returns with reversing VAT & COGS GL postings")}
        >
          <DataTable
            headers={[
              pick("رقم الإشعار", "Credit Note #"),
              pick("الفاتورة الأصلية", "Original Invoice"),
              pick("العميل", "Customer"),
              pick("التاريخ", "Date"),
              pick("المعالجة المخزنية", "Disposition"),
              pick("الإجمالي", "Total"),
              pick("السبب", "Reason"),
            ]}
            empty={creditNotes.length === 0}
            emptyMessage={pick("لا توجد إشعارات دائن مسجلة بعد. اضغط زر المرتجع بجانب أي فاتورة.", "No credit notes recorded yet. Click Return on any sales invoice.")}
          >
            {creditNotes.map((cn) => (
              <tr key={cn.id} className="hover:bg-muted/30 transition-colors">
                <Td className="font-mono text-xs font-bold text-rose-600">{cn.id}</Td>
                <Td className="font-mono text-xs">{cn.originalDocId}</Td>
                <Td className="text-xs font-medium">{pick(cn.party.ar, cn.party.en)}</Td>
                <Td className="font-mono text-xs">{cn.returnDate}</Td>
                <Td>
                  <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                    cn.disposition === "restock" ? "bg-emerald-500/15 text-emerald-600" : "bg-amber-500/15 text-amber-600"
                  }`}>
                    {cn.disposition === "restock" ? pick("إعادة للمخزون", "Restock") : pick("تالف / هالك", "Spoilage")}
                  </span>
                </Td>
                <Td className="font-mono text-xs font-bold text-rose-600">-{money(cn.totalAmount)}</Td>
                <Td className="text-xs text-muted-foreground">{cn.reason || "—"}</Td>
              </tr>
            ))}
          </DataTable>
        </Panel>
      )}

      {/* View 3 & 4: Standard Invoices Table */}
      {salesTab !== "pos_orders" && salesTab !== "pos_shifts" && salesTab !== "sales_analysis" && salesTab !== "sales_reports" && salesTab !== "credit_notes" && (
        <div className="space-y-4">
          <div className="grid gap-2.5 sm:gap-4 grid-cols-1 sm:grid-cols-3">
            <KpiCard label={t("kpi_sales")} value={money(total)} accent="primary" />
            <KpiCard label={t("balance")} value={money(outstanding)} accent="gold" />
            <KpiCard label={t("kpi_receivables")} value={money(documents.reduce((s, i) => s + (i.balance || 0), 0))} accent="brand" />
          </div>

          {/* Filters Bar for Standard Invoices */}
          <div className="p-3 bg-card rounded-2xl border border-border/80 shadow-xs flex flex-col md:flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-2 w-full md:w-auto flex-1 flex-wrap">
              {/* Search */}
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-4 h-4 absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="text"
                  value={invSearch}
                  onChange={(e) => setInvSearch(e.target.value)}
                  placeholder={pick("بحث برقم الفاتورة أو اسم العميل...", "Search invoice # or customer...")}
                  className="w-full ps-9 pe-8 py-2 text-xs font-semibold rounded-xl border border-border/70 bg-background text-foreground focus:outline-none focus:border-primary shadow-xs"
                />
                {invSearch && (
                  <button
                    type="button"
                    onClick={() => setInvSearch("")}
                    className="absolute end-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground text-xs"
                  >
                    ✕
                  </button>
                )}
              </div>

              {/* Status Select */}
              <select
                value={invStatus}
                onChange={(e) => setInvStatus(e.target.value)}
                className="text-xs font-bold py-2 px-3 rounded-xl border border-border/70 bg-background text-foreground focus:outline-none cursor-pointer shadow-xs"
              >
                <option value="all">{pick("كل حالات السداد", "All Payment Statuses")}</option>
                <option value="paid">{pick("مسدد بالكامل", "Paid")}</option>
                <option value="partial">{pick("مسدد جزئياً", "Partial")}</option>
                <option value="overdue">{pick("متأخر", "Overdue")}</option>
                <option value="draft">{pick("مسودة", "Draft")}</option>
              </select>

              {/* Category Filter */}
              <div className="relative">
                <select
                  value={invCategoryFilter}
                  onChange={(e) => setInvCategoryFilter(e.target.value)}
                  className="text-xs font-bold py-2 px-3 pe-7 rounded-xl border border-border/70 bg-background text-foreground focus:outline-none cursor-pointer appearance-none shadow-xs"
                >
                  <option value="all">📂 {pick("جميع الفئات والأقسام", "All Categories")}</option>
                  {salesCategoryOptions.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.icon} {pick(cat.nameAr, cat.nameEn)}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-3.5 h-3.5 absolute end-2 top-1/2 -translate-y-1/2 pointer-events-none opacity-50" />
              </div>

              {/* Product / Item Filter */}
              <div className="relative">
                <select
                  value={invProductFilter}
                  onChange={(e) => setInvProductFilter(e.target.value)}
                  className="text-xs font-bold py-2 px-3 pe-7 rounded-xl border border-border/70 bg-background text-foreground focus:outline-none cursor-pointer appearance-none shadow-xs"
                >
                  <option value="all">🍰 {pick("جميع الأصناف والمنتجات", "All Products / Items")}</option>
                  {salesProductOptions.map((p) => (
                    <option key={p.id} value={p.id}>
                      {pick(p.nameAr, p.nameEn)} {p.sku ? `(${p.sku})` : ""}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-3.5 h-3.5 absolute end-2 top-1/2 -translate-y-1/2 pointer-events-none opacity-50" />
              </div>

              {/* Quick Presets Pills */}
              <div className="inline-flex items-center bg-muted/60 p-0.5 rounded-xl border border-border/60">
                <button
                  type="button"
                  onClick={() => handleApplyInvPreset("today")}
                  className={`px-2.5 py-1 rounded-lg text-[11px] transition-all cursor-pointer ${
                    invDatePreset === "today"
                      ? "bg-[#0f2744] text-white font-black shadow-xs dark:bg-blue-800 dark:text-white"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted/80 font-bold"
                  }`}
                >
                  {pick("اليوم", "Today")}
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyInvPreset("yesterday")}
                  className={`px-2.5 py-1 rounded-lg text-[11px] transition-all cursor-pointer ${
                    invDatePreset === "yesterday"
                      ? "bg-[#0f2744] text-white font-black shadow-xs dark:bg-blue-800 dark:text-white"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted/80 font-bold"
                  }`}
                >
                  {pick("أمس", "Yesterday")}
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyInvPreset("week")}
                  className={`px-2.5 py-1 rounded-lg text-[11px] transition-all cursor-pointer ${
                    invDatePreset === "week"
                      ? "bg-[#0f2744] text-white font-black shadow-xs dark:bg-blue-800 dark:text-white"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted/80 font-bold"
                  }`}
                >
                  {pick("آخر 7 أيام", "Last 7 Days")}
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyInvPreset("month")}
                  className={`px-2.5 py-1 rounded-lg text-[11px] transition-all cursor-pointer ${
                    invDatePreset === "month"
                      ? "bg-[#0f2744] text-white font-black shadow-xs dark:bg-blue-800 dark:text-white"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted/80 font-bold"
                  }`}
                >
                  {pick("هذا الشهر", "This Month")}
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyInvPreset("all")}
                  className={`px-2.5 py-1 rounded-lg text-[11px] transition-all cursor-pointer ${
                    invDatePreset === "all" && !invDateFrom && !invDateTo
                      ? "bg-[#0f2744] text-white font-black shadow-xs dark:bg-blue-800 dark:text-white"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted/80 font-bold"
                  }`}
                >
                  {pick("كل التواريخ", "All Dates")}
                </button>
              </div>

              {/* Date From & To */}
              <div className="flex items-center gap-1.5 bg-background border border-border/70 rounded-xl px-2.5 py-1.5 shadow-xs text-xs">
                <Calendar className="w-3.5 h-3.5 text-primary shrink-0" />
                <span className="text-[11px] font-bold text-muted-foreground">{pick("من", "From")}:</span>
                <input
                  type="date"
                  value={invDateFrom}
                  onChange={(e) => setInvDateFrom(e.target.value)}
                  className="bg-transparent text-foreground text-xs font-mono font-bold focus:outline-none cursor-pointer"
                />
                <span className="text-muted-foreground/40 font-bold">|</span>
                <span className="text-[11px] font-bold text-muted-foreground">{pick("إلى", "To")}:</span>
                <input
                  type="date"
                  value={invDateTo}
                  onChange={(e) => setInvDateTo(e.target.value)}
                  className="bg-transparent text-foreground text-xs font-mono font-bold focus:outline-none cursor-pointer"
                />
                {(invDateFrom || invDateTo) && (
                  <button
                    type="button"
                    onClick={() => {
                      setInvDateFrom("");
                      setInvDateTo("");
                    }}
                    className="text-muted-foreground hover:text-foreground text-xs px-1"
                    title={pick("مسح التاريخ", "Clear date")}
                  >
                    ✕
                  </button>
                )}
              </div>

              {/* Reset */}
              {(invSearch || invStatus !== "all" || invCategoryFilter !== "all" || invProductFilter !== "all" || invDateFrom || invDateTo) && (
                <button
                  type="button"
                  onClick={() => {
                    setInvSearch("");
                    setInvStatus("all");
                    setInvDatePreset("all");
                    setInvDateFrom("");
                    setInvDateTo("");
                    setInvCategoryFilter("all");
                    setInvProductFilter("all");
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-destructive/10 hover:bg-destructive/20 text-destructive text-xs font-bold transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>{pick("إعادة ضبط", "Reset")}</span>
                </button>
              )}
            </div>

            {/* Export Excel Button */}
            <button
              type="button"
              onClick={handleExportInvoicesExcel}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-sm transition-all cursor-pointer shrink-0"
              title={pick("تصدير الفواتير المعروضة إلى ملف Excel", "Export filtered invoices to Excel")}
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>{pick("تصدير إلى Excel", "Export to Excel")}</span>
              <span className="px-1.5 py-0.5 rounded-md bg-white/20 text-[10px] font-mono font-black">
                {filteredDocuments.length}
              </span>
            </button>
          </div>

          <Panel
            title={salesTab === "commercial" ? pick("فواتير الشركات والعملاء التجاريين", "Commercial B2B Invoices") : t("recentInvoices")}
            aside={
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground font-semibold hidden sm:inline">
                  {pick(
                    `المعروض: ${filteredDocuments.length} فاتورة (${money(total)})`,
                    `Showing: ${filteredDocuments.length} invoices (${money(total)})`
                  )}
                </span>
                <button
                  type="button"
                  onClick={handleExportInvoicesExcel}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20 font-bold text-xs transition-colors cursor-pointer"
                  title={pick("تصدير إلى ملف إكسيل", "Export to Excel")}
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Excel</span>
                </button>
              </div>
            }
          >
            {/* Mobile Cards View (Visible on < md) */}
            <div className="md:hidden space-y-3">
              {filteredDocuments.length === 0 ? (
                <div className="py-8 text-center text-muted-foreground text-xs font-semibold">
                  {pick("لا توجد فواتير مطابقة لمعايير البحث", "No invoices matching search criteria")}
                </div>
              ) : (
                paginatedDocuments.map((inv) => (
                  <div
                    key={inv.id}
                    className="surface-panel rounded-xl p-3.5 border border-border/80 shadow-xs space-y-2.5 transition-all"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <Link
                          to="/sales/$invoiceId"
                          params={{ invoiceId: inv.id }}
                          className="font-mono font-black text-xs text-primary hover:underline inline-flex items-center gap-1"
                        >
                          <span>{inv.id}</span>
                          <ExternalLink className="size-3 shrink-0" />
                        </Link>
                        <div className="flex items-center gap-1 text-xs font-bold text-foreground mt-0.5 truncate">
                          <Building2 className="size-3.5 text-muted-foreground shrink-0" />
                          <span className="truncate">{pick(inv.party.ar, inv.party.en)}</span>
                        </div>
                        {inv.branch && (
                          <span className="text-[10px] text-muted-foreground block font-medium">
                            📍 {pick(inv.branch.ar, inv.branch.en)}
                          </span>
                        )}
                      </div>

                      <div className="shrink-0 text-end">
                        <StatusPill status={inv.status} />
                        <span className="text-[10px] text-muted-foreground font-mono block mt-1">
                          📅 {inv.date}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 bg-muted/40 rounded-lg p-2 text-xs border border-border/40">
                      <div>
                        <span className="text-[10px] text-muted-foreground block">{t("amount")}</span>
                        <span className="font-mono font-black text-foreground text-xs">{money(inv.amount)}</span>
                      </div>
                      <div className="text-end">
                        <span className="text-[10px] text-muted-foreground block">{t("balance")}</span>
                        <span
                          className={`font-mono font-black text-xs ${
                            inv.balance > 0 ? "text-rose-600 dark:text-rose-400" : "text-emerald-600 dark:text-emerald-400"
                          }`}
                        >
                          {money(inv.balance)}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-1 border-t border-border/40">
                      <Link
                        to="/sales/$invoiceId"
                        params={{ invoiceId: inv.id }}
                        className="inline-flex items-center gap-1 text-xs text-primary font-bold hover:underline"
                      >
                        <Eye className="size-3.5" />
                        <span>{pick("تفاصيل الفاتورة", "View Details")}</span>
                      </Link>

                      <div className="flex items-center gap-1">
                        {inv.status !== "paid" && (
                          <button
                            type="button"
                            onClick={() => markPaid(inv.id)}
                            title={pick("تسجيل تحصيل", "Mark paid")}
                            className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-600 hover:bg-emerald-500/20 cursor-pointer"
                          >
                            <CheckCircle2 className="size-3.5" />
                          </button>
                        )}
                        {canCreateInvoice && (
                          <button
                            type="button"
                            onClick={() => openCreditNoteModal(inv)}
                            title={pick("مرتجع مبيعات (إشعار دائن)", "Sales Return (Credit Note)")}
                            className="p-1.5 rounded-md hover:bg-amber-500/10 text-amber-600"
                          >
                            <RotateCcw className="size-4" />
                          </button>
                        )}
                        {canCreateInvoice && (
                          <button
                            type="button"
                            onClick={() => openEdit(inv)}
                            title={pick("تعديل", "Edit")}
                            className="p-1.5 rounded-lg bg-primary/10 text-primary hover:bg-primary/20 cursor-pointer"
                          >
                            <Edit2 className="size-3.5" />
                          </button>
                        )}
                        {canDeleteInvoice && (
                          <button
                            type="button"
                            onClick={() => setDeleting(inv)}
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

            {/* Desktop Table View (Visible on md+) */}
            <div className="hidden md:block">
              <DataTable
                head={[
                  t("invoice"),
                  t("customer"),
                  t("date"),
                  t("amount"),
                  t("balance"),
                  t("status"),
                  pick("إجراءات", "Actions"),
                ]}
              >
                {paginatedDocuments.map((inv) => (
                  <tr
                    key={inv.id}
                    onClick={(e) => {
                      if ((e.target as HTMLElement).closest("button, a")) return;
                      navigate({ to: "/sales/$invoiceId", params: { invoiceId: inv.id } });
                    }}
                    className="hover:bg-secondary/70 cursor-pointer transition-colors group"
                  >
                    <Td className="num font-bold">
                      <Link
                        to="/sales/$invoiceId"
                        params={{ invoiceId: inv.id }}
                        className="hover:text-primary transition-colors inline-flex items-center gap-1 group-hover:underline text-primary font-bold"
                        title={pick("عرض تفاصيل الفاتورة وبنودها", "View invoice details & items")}
                      >
                        <span>{inv.id}</span>
                        <ExternalLink className="size-3 opacity-0 group-hover:opacity-100 text-primary transition-opacity" />
                      </Link>
                    </Td>
                    <Td>
                      <div className="space-y-0.5">
                        <Link
                          to="/sales/$invoiceId"
                          params={{ invoiceId: inv.id }}
                          className="font-bold text-foreground hover:text-primary transition-colors inline-flex items-center gap-1.5 group hover:underline cursor-pointer"
                          title={pick("عرض تفاصيل الفاتورة والعميل", "View invoice & customer profile")}
                        >
                          <Building2 className="size-3.5 text-muted-foreground group-hover:text-primary transition-colors shrink-0" />
                          <span>{pick(inv.party.ar, inv.party.en)}</span>
                          <ExternalLink className="size-3 text-muted-foreground/60 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                        </Link>
                        {inv.branch && (
                          <span className="block text-[10px] text-muted-foreground font-medium">
                            📍 {pick(inv.branch.ar, inv.branch.en)}
                          </span>
                        )}
                      </div>
                    </Td>
                    <Td className="num text-muted-foreground">{inv.date}</Td>
                    <Td className="num font-semibold">{money(inv.amount)}</Td>
                    <Td className="num">{money(inv.balance)}</Td>
                    <Td>
                      <StatusPill status={inv.status} />
                    </Td>
                    <Td>
                      <div className="flex items-center gap-1">
                        <Link
                          to="/sales/$invoiceId"
                          params={{ invoiceId: inv.id }}
                          title={pick("عرض بنود وتفاصيل الفاتورة", "View invoice details & items")}
                          className="p-1.5 rounded-md hover:bg-primary/10 text-muted-foreground hover:text-primary transition-colors"
                        >
                          <Eye className="size-4" />
                        </Link>
                        {inv.status !== "paid" && (
                          <button
                            type="button"
                            onClick={() => markPaid(inv.id)}
                            title={pick("تسجيل تحصيل", "Mark paid")}
                            className="p-1.5 rounded-md hover:bg-emerald-500/10 text-emerald-600"
                          >
                            <CheckCircle2 className="size-4" />
                          </button>
                        )}
                        {canCreateInvoice && (
                          <button
                            type="button"
                            onClick={() => openCreditNoteModal(inv)}
                            title={pick("مرتجع مبيعات (إشعار دائن)", "Sales Return (Credit Note)")}
                            className="p-1.5 rounded-md hover:bg-amber-500/10 text-amber-600"
                          >
                            <RotateCcw className="size-4" />
                          </button>
                        )}
                        {canCreateInvoice && (
                          <button
                            type="button"
                            onClick={() => openEdit(inv)}
                            title={pick("تعديل", "Edit")}
                            className="p-1.5 rounded-md hover:bg-primary/10 text-primary"
                          >
                            <Edit2 className="size-4" />
                          </button>
                        )}
                        {canDeleteInvoice && (
                          <button
                            type="button"
                            onClick={() => setDeleting(inv)}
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
              currentPage={invPage}
              totalItems={filteredDocuments.length}
              pageSize={30}
              onPageChange={setInvPage}
              itemLabel={{ ar: "فاتورة", en: "Invoices" }}
            />
          </Panel>
        </div>
      )}

      <DocumentFormModal
        open={formOpen}
        onOpenChange={(o) => {
          setFormOpen(o);
          if (!o) setEditing(null);
        }}
        editing={editing}
        suggestedCode={nextCode()}
        kind="sales"
        onSave={handleSave}
      />

      <ConfirmDeleteDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={pick("حذف فاتورة", "Delete invoice")}
        message={pick(
          `سيتم حذف الفاتورة ${deleting?.id ?? ""} نهائياً.`,
          `Invoice ${deleting?.id ?? ""} will be permanently deleted.`,
        )}
        onConfirm={() => {
          if (deleting) deleteDocument(deleting.id);
          setDeleting(null);
        }}
      />

      {/* Sales Return (Credit Note) Modal */}
      {returnInv && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-2xl rounded-2xl border border-border bg-card shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-border/60 px-5 py-4 bg-muted/30">
              <div className="flex items-center gap-2">
                <RotateCcw className="size-5 text-rose-600" />
                <div>
                  <h3 className="text-sm font-bold">{pick("إصدار إشعار دائن (مرتجع مبيعات)", "Issue Sales Credit Note")}</h3>
                  <p className="text-xs text-muted-foreground font-mono">{returnInv.id} — {pick(returnInv.party.ar, returnInv.party.en)}</p>
                </div>
              </div>
              <button type="button" onClick={() => setReturnInv(null)} className="p-1.5 rounded-lg hover:bg-muted">
                <X className="size-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">{pick("معالجة المرتجع", "Return Disposition")}</label>
                  <select
                    value={returnDisposition}
                    onChange={(e) => setReturnDisposition(e.target.value as ReturnDisposition)}
                    className="w-full h-9 rounded-lg border border-border bg-background px-3 text-xs"
                  >
                    <option value="restock">{pick("إعادة للمخزون السليم (Restock)", "Restock into Inventory")}</option>
                    <option value="spoilage">{pick("تالف / هالك (Write-off to Spoilage)", "Spoilage / Damaged Write-off")}</option>
                  </select>
                </div>
                {returnDisposition === "restock" && (
                  <div>
                    <label className="block text-xs font-semibold mb-1">{pick("المخزن المستلم", "Restock Warehouse")}</label>
                    <select
                      value={returnWarehouseId}
                      onChange={(e) => setReturnWarehouseId(e.target.value)}
                      className="w-full h-9 rounded-lg border border-border bg-background px-3 text-xs"
                    >
                      {inventoryWarehouses.map((w) => (
                        <option key={w.id} value={w.id}>{pick(w.name.ar, w.name.en)} ({w.code})</option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-border/60 overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-muted/40 text-muted-foreground">
                    <tr>
                      <th className="p-2.5 text-start">{pick("الصنف", "Item")}</th>
                      <th className="p-2.5 text-center">{pick("الكمية الأصلية", "Orig Qty")}</th>
                      <th className="p-2.5 text-center">{pick("كمية المرتجع", "Return Qty")}</th>
                      <th className="p-2.5 text-end">{pick("سعر الوحدة", "Unit Price")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/40">
                    {(returnInv.items && returnInv.items.length > 0
                      ? returnInv.items
                      : [{ id: `itm-${returnInv.id}`, sku: "", name: returnInv.party, quantity: 1, unit: { ar: "طلب", en: "order" }, unitPrice: returnInv.amount, total: returnInv.amount }]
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
                              value={returnQtyMap[key] ?? it.quantity}
                              onChange={(e) => setReturnQtyMap((m) => ({ ...m, [key]: Number(e.target.value) }))}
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
                <label className="block text-xs font-semibold mb-1">{pick("سبب المرتجع", "Return Reason")}</label>
                <input
                  type="text"
                  value={returnReason}
                  onChange={(e) => setReturnReason(e.target.value)}
                  placeholder={pick("مثال: تلف أثناء النقل / خطأ في الطلب...", "e.g., Damaged in transit / wrong item...")}
                  className="w-full h-9 rounded-lg border border-border bg-background px-3 text-xs"
                />
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-border/60 px-5 py-3 bg-muted/20">
              <Btn variant="outline" onClick={() => setReturnInv(null)}>{pick("إلغاء", "Cancel")}</Btn>
              <Btn onClick={handleConfirmCreditNote}>{pick("إصدار إشعار الدائن وترحيل القيود", "Issue Credit Note & Post GL")}</Btn>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
