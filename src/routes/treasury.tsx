import { useState, useMemo } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  Landmark,
  Plus,
  ArrowDownLeft,
  ArrowUpRight,
  ArrowLeftRight,
  RefreshCw,
  FileSpreadsheet,
  Search,
  Wallet,
  Building2,
  Trash2,
  Printer,
  AlertTriangle,
  Upload,
  Download,
  ChevronDown,
  Check,
} from "lucide-react";
import * as XLSX from "xlsx";
import { useI18n } from "@/lib/i18n";
import {
  PageHeader,
  KpiCard,
  Panel,
  DataTable,
  Td,
  Btn,
  TablePagination,
  usePagination,
} from "@/components/kit";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { safeDownloadWorkbook } from "@/lib/excel-utils";
import {
  useTreasuryStore,
  formatCairoDateTime,
  type SafeType,
  type TreasurySafe,
  type TreasuryTransaction,
} from "@/lib/treasury-store";
import { usePartnersStore } from "@/lib/partners-store";
import { useInventoryStore } from "@/lib/inventory-store";
import { useHrStore } from "@/lib/hr-store";
import {
  BankReconciliationView,
  PdcLifecycleView,
  PosClearingSettlementView,
} from "@/components/treasury/TreasuryReconcileTabs";
import { toast } from "sonner";

export const Route = createFileRoute("/treasury")({
  head: () => ({
    meta: [
      { title: "Treasury & Cash Movements — Hafez ERP" },
      {
        name: "description",
        content: "Live safes, bank accounts, receipt/payment vouchers and safe-to-safe transfers.",
      },
    ],
  }),
  component: TreasuryPage,
});

function TreasuryPage() {
  const { t, pick, money, n } = useI18n();
  const {
    safes,
    transactions,
    loading,
    error,
    metrics,
    refresh,
    createSafe,
    deleteSafe,
    recordTransaction,
  } = useTreasuryStore();

  const { partners } = usePartnersStore();
  const { branches } = useInventoryStore();
  const { employees } = useHrStore();
  const [treasuryTab, setTreasuryTab] = useState<"safes" | "reconciliation" | "pdc" | "pos_clearing">("safes");

  const [partyDropdownOpen, setPartyDropdownOpen] = useState(false);
  const [partySearch, setPartySearch] = useState("");

  // Unified Party Options: BOTH Clients & Vendors + Branches + Employees
  const allPartyOptions = useMemo(() => {
    const list: { label: string; value: string; badge: string; accountCode: string }[] = [];
    partners.forEach((p) => {
      const name = pick(p.name.ar, p.name.en);
      if (p.type === "customer") {
        list.push({ label: name, value: name, badge: pick("عميل", "Client"), accountCode: "1121" });
      } else if (p.type === "supplier") {
        list.push({ label: name, value: name, badge: pick("مورد", "Vendor"), accountCode: "2111" });
      } else {
        list.push({ label: name, value: name, badge: pick("عميل/مورد", "Client/Vendor"), accountCode: "1121" });
      }
    });
    branches.forEach((b) => {
      const name = pick(b.name.ar, b.name.en);
      list.push({ label: name, value: name, badge: pick("فرع", "Branch"), accountCode: "1115" });
    });
    employees.forEach((emp) => {
      const name = pick(emp.name.ar, emp.name.en);
      list.push({ label: name, value: name, badge: pick("موظف", "Employee"), accountCode: "5210" });
    });
    return list;
  }, [partners, branches, employees, pick]);

  const filteredPartyOptions = useMemo(() => {
    const q = partySearch.trim().toLowerCase();
    if (!q) return allPartyOptions;
    return allPartyOptions.filter(
      (opt) => opt.label.toLowerCase().includes(q) || opt.badge.toLowerCase().includes(q)
    );
  }, [allPartyOptions, partySearch]);

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedSafeId, setSelectedSafeId] = useState<string>("all");
  const [selectedTxType, setSelectedTxType] = useState<string>("all");

  // Modals
  const [isAddSafeOpen, setIsAddSafeOpen] = useState(false);
  const [txModalMode, setTxModalMode] = useState<"receipt" | "payment" | "transfer" | null>(null);
  const [activeVoucher, setActiveVoucher] = useState<TreasuryTransaction | null>(null);
  const [importMode, setImportMode] = useState<"receipt" | "payment" | "transfer" | null>(null);
  const [importingExcel, setImportingExcel] = useState(false);

  // Add Safe Form
  const [safeCode, setSafeCode] = useState("");
  const [safeNameAr, setSafeNameAr] = useState("");
  const [safeNameEn, setSafeNameEn] = useState("");
  const [safeType, setSafeType] = useState<SafeType>("cash");
  const [safeAccountCode, setSafeAccountCode] = useState("1111");
  const [safeOpeningBalance, setSafeOpeningBalance] = useState("0");
  const [submittingSafe, setSubmittingSafe] = useState(false);

  // Transaction Form
  const [txSafeId, setTxSafeId] = useState("");
  const [txTargetSafeId, setTxTargetSafeId] = useState("");
  const [txAmount, setTxAmount] = useState("");
  const [txParty, setTxParty] = useState("");
  const [txCounterAcc, setTxCounterAcc] = useState("");
  const [txMethod, setTxMethod] = useState("cash");
  const [txDate, setTxDate] = useState(() => new Date().toISOString().slice(0, 16));
  const [txRef, setTxRef] = useState("");
  const [txNotes, setTxNotes] = useState("");
  const [submittingTx, setSubmittingTx] = useState(false);

  const safeMap = useMemo(() => {
    const m = new Map<string, TreasurySafe>();
    safes.forEach((s) => m.set(s.id, s));
    return m;
  }, [safes]);

  const filteredTx = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (selectedSafeId !== "all" && tx.safeId !== selectedSafeId) return false;
      if (selectedTxType !== "all" && tx.txType !== selectedTxType) return false;
      if (!q) return true;
      const safeName = safeMap.get(tx.safeId)?.nameAr || "";
      return (
        tx.voucherNo.toLowerCase().includes(q) ||
        tx.partyName.toLowerCase().includes(q) ||
        tx.reference.toLowerCase().includes(q) ||
        tx.notes.toLowerCase().includes(q) ||
        safeName.toLowerCase().includes(q)
      );
    });
  }, [transactions, selectedSafeId, selectedTxType, searchQuery, safeMap]);

  const { currentPage: page, setCurrentPage: setPage, paginatedData: paginatedItems } = usePagination(filteredTx, 25);

  const openTxModal = (mode: "receipt" | "payment" | "transfer") => {
    setTxSafeId(selectedSafeId !== "all" ? selectedSafeId : (safes[0]?.id || ""));
    setTxTargetSafeId(safes[1]?.id || "");
    setTxAmount("");
    setTxParty("");
    setTxCounterAcc(mode === "receipt" ? "1121" : mode === "payment" ? "5200" : "");
    setTxMethod("cash");
    setTxDate(new Date().toISOString().slice(0, 16));
    setTxRef("");
    setTxNotes("");
    setPartyDropdownOpen(false);
    setPartySearch("");
    setTxModalMode(mode);
  };

  const handleCreateSafe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!safeCode.trim() || !safeNameAr.trim()) {
      toast.error(pick("يرجى إدخال كود واسم الخزنة", "Please enter safe code and name"));
      return;
    }
    setSubmittingSafe(true);
    try {
      await createSafe({
        code: safeCode,
        nameAr: safeNameAr,
        nameEn: safeNameEn || safeNameAr,
        safeType,
        accountCode: safeAccountCode || "1111",
        openingBalance: Number(safeOpeningBalance) || 0,
      });
      toast.success(pick("تم إضافة الخزنة بنجاح", "Safe created successfully"));
      setIsAddSafeOpen(false);
      setSafeCode("");
      setSafeNameAr("");
      setSafeNameEn("");
      setSafeOpeningBalance("0");
    } catch (err: any) {
      toast.error(err?.message || "Failed to create safe");
    } finally {
      setSubmittingSafe(false);
    }
  };

  const handleRecordTx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!txModalMode) return;
    const amt = Number(txAmount);
    if (!amt || amt <= 0) {
      toast.error(pick("يرجى إدخال مبلغ صحيح أكبر من صفر", "Please enter a valid positive amount"));
      return;
    }
    setSubmittingTx(true);
    try {
      const voucher = await recordTransaction({
        mode: txModalMode,
        safeId: txSafeId,
        targetSafeId: txTargetSafeId,
        amount: amt,
        partyName: txParty,
        counterAccountCode: txCounterAcc,
        paymentMethod: txMethod,
        txDate: txDate ? new Date(txDate).toISOString() : undefined,
        reference: txRef,
        notes: txNotes,
      });
      toast.success(pick(`تم تسجيل الحركة بنجاح (${voucher})`, `Transaction recorded (${voucher})`));
      setTxModalMode(null);
    } catch (err: any) {
      toast.error(err?.message || "Failed to record transaction");
    } finally {
      setSubmittingTx(false);
    }
  };

  const handleExportExcel = () => {
    const rows = filteredTx.map((tx, idx) => ({
      "#": idx + 1,
      [pick("رقم السند", "Voucher #")]: tx.voucherNo,
      [pick("التاريخ والوقت (القاهرة)", "Date & Time (Cairo)")]: formatCairoDateTime(tx.txDate),
      [pick("الخزنة / البنك", "Safe / Bank")]: safeMap.get(tx.safeId)?.nameAr || tx.safeId,
      [pick("نوع الحركة", "Type")]: tx.txType,
      [pick("المبلغ", "Amount")]: tx.amount,
      [pick("الرصيد قبل", "Before")]: tx.balanceBefore,
      [pick("الرصيد بعد", "After")]: tx.balanceAfter,
      [pick("الجهة / المستفيد", "Party")]: tx.partyName,
      [pick("ملاحظات", "Notes")]: tx.notes,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Treasury");
    safeDownloadWorkbook(wb, `حركة_الخزينة_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const handleDownloadImportTemplate = (mode: "receipt" | "payment" | "transfer") => {
    const todayIso = new Date().toISOString().slice(0, 10);
    const defaultFromCode = safes[0]?.code || "SAFE-MAIN";
    const defaultToCode = safes[1]?.code || "BANK-CIB";

    let sampleRows: Record<string, any>[] = [];
    if (mode === "receipt") {
      sampleRows = [
        {
          safe_code: defaultFromCode,
          amount: 1500,
          party_name: "عميل تجريبي",
          counter_account: "1121",
          payment_method: "cash",
          reference: "RCV-001",
          tx_date: todayIso,
          notes: "تحصيل دفعة من العميل",
        },
      ];
    } else if (mode === "payment") {
      sampleRows = [
        {
          safe_code: defaultFromCode,
          amount: 850,
          party_name: "مورد خامات",
          counter_account: "2111",
          payment_method: "cash",
          reference: "PAY-001",
          tx_date: todayIso,
          notes: "سداد مستحقات مورد",
        },
      ];
    } else {
      sampleRows = [
        {
          from_safe_code: defaultFromCode,
          to_safe_code: defaultToCode,
          amount: 5000,
          payment_method: "bank_transfer",
          reference: "TRF-001",
          tx_date: todayIso,
          notes: "إيداع نقدي من الخزينة للبنك",
        },
      ];
    }

    const ws = XLSX.utils.json_to_sheet(sampleRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, mode.toUpperCase());
    const fileLabel = mode === "receipt" ? "سندات_قبض" : mode === "payment" ? "سندات_صرف" : "تحويلات_خزائن";
    safeDownloadWorkbook(wb, `قالب_${fileLabel}.xlsx`);
  };

  const handleImportExcelFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !importMode) return;

    if (safes.length === 0) {
      toast.error(pick("يرجى إضافة خزنة أولاً قبل الاستيراد", "Please add a safe first before importing"));
      return;
    }

    setImportingExcel(true);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });
      const firstSheet = wb.SheetNames[0];
      if (!firstSheet || !wb.Sheets[firstSheet]) {
        throw new Error(pick("الملف لا يحتوي على أوراق عمل صالحة", "Excel file has no valid sheets"));
      }
      const rows = XLSX.utils.sheet_to_json<Record<string, any>>(wb.Sheets[firstSheet]);
      if (!rows || rows.length === 0) {
        throw new Error(pick("الملف فارغ ولا يحتوي على بيانات", "Excel file is empty"));
      }

      const findSafeByCodeOrName = (val: unknown) => {
        const q = String(val || "").trim().toLowerCase();
        if (!q) return undefined;
        return safes.find(
          (s) =>
            s.code.toLowerCase() === q ||
            s.nameAr.toLowerCase() === q ||
            s.nameEn.toLowerCase() === q
        );
      };

      let importedCount = 0;
      let skippedCount = 0;

      for (const row of rows) {
        const amt = Number(row.amount ?? row["المبلغ"] ?? 0);
        if (!amt || amt <= 0) {
          skippedCount++;
          continue;
        }

        const rawDate = row.tx_date ?? row["التاريخ"] ?? "";
        const parsedDate = rawDate ? new Date(String(rawDate)) : new Date();
        const txDateIso = !isNaN(parsedDate.getTime()) ? parsedDate.toISOString() : new Date().toISOString();
        const payMethod = String(row.payment_method ?? row["طريقة السداد"] ?? row["طريقة التحويل"] ?? "cash").trim();
        const ref = String(row.reference ?? row["المرجع"] ?? "").trim();
        const notes = String(row.notes ?? row["البيان"] ?? "").trim();

        if (importMode === "transfer") {
          const fromSafe = findSafeByCodeOrName(row.from_safe_code ?? row["من خزنة"] ?? row.safe_code);
          const toSafe = findSafeByCodeOrName(row.to_safe_code ?? row["إلى خزنة"]);
          if (!fromSafe || !toSafe || fromSafe.id === toSafe.id) {
            skippedCount++;
            continue;
          }
          await recordTransaction({
            mode: "transfer",
            safeId: fromSafe.id,
            targetSafeId: toSafe.id,
            amount: amt,
            paymentMethod: payMethod,
            reference: ref,
            notes,
            txDate: txDateIso,
          });
          importedCount++;
        } else {
          const safe = findSafeByCodeOrName(row.safe_code ?? row["كود الخزنة"] ?? row["الخزنة"]) || safes[0];
          if (!safe) {
            skippedCount++;
            continue;
          }
          const partyName = String(
            row.party_name ?? row["استلمنا من"] ?? row["يصرف إلى"] ?? row["الجهة"] ?? ""
          ).trim();
          const counterAcc = String(
            row.counter_account ?? row["رقم الحساب المقابل"] ?? (importMode === "receipt" ? "1121" : "5200")
          ).trim();

          await recordTransaction({
            mode: importMode,
            safeId: safe.id,
            amount: amt,
            partyName,
            counterAccountCode: counterAcc,
            paymentMethod: payMethod,
            reference: ref,
            notes,
            txDate: txDateIso,
          });
          importedCount++;
        }
      }

      toast.success(
        pick(
          `تم استيراد ${importedCount} حركة بنجاح${skippedCount > 0 ? ` (تم تخطي ${skippedCount} صف غير مكتمل)` : ""}`,
          `Imported ${importedCount} movements successfully${skippedCount > 0 ? ` (${skippedCount} skipped)` : ""}`
        )
      );
      setImportMode(null);
    } catch (err: any) {
      toast.error(err?.message || "Failed to import Excel");
    } finally {
      setImportingExcel(false);
    }
  };

  const txTypeLabel = (type: string) => {
    switch (type) {
      case "receipt":
        return { ar: "سند قبض", en: "Receipt", cls: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30" };
      case "payment":
        return { ar: "سند صرف", en: "Payment", cls: "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30" };
      case "transfer_in":
        return { ar: "تحويل وارد", en: "Transfer In", cls: "bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30" };
      case "transfer_out":
        return { ar: "تحويل صادر", en: "Transfer Out", cls: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30" };
      default:
        return { ar: "تسوية نقاط بيع", en: "POS Settlement", cls: "bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30" };
    }
  };

  return (
    <>
      <PageHeader
        title={t("nav_treasury")}
        subtitle={pick("إدارة الخزائن والحسابات البنكية وسندات القبض والصرف لحظياً", "Live Safes, Bank Accounts, Receipts & Payments")}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Btn variant="outline" onClick={() => setIsAddSafeOpen(true)}>
              <Plus className="size-4" />
              {pick("إضافة خزنة / بنك", "Add Safe / Bank")}
            </Btn>
            <Btn onClick={() => openTxModal("receipt")} className="bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-700">
              <ArrowDownLeft className="size-4" />
              {pick("سند قبض", "Receipt")}
            </Btn>
            <Btn onClick={() => openTxModal("payment")} className="bg-rose-600 hover:bg-rose-700 text-white border-rose-700">
              <ArrowUpRight className="size-4" />
              {pick("سند صرف", "Payment")}
            </Btn>
            <Btn variant="outline" onClick={() => openTxModal("transfer")}>
              <ArrowLeftRight className="size-4" />
              {pick("تحويل", "Transfer")}
            </Btn>
            <Btn variant="outline" onClick={() => setImportMode("receipt")}>
              <Upload className="size-4" />
              {pick("استيراد Excel", "Import Excel")}
            </Btn>
          </div>
        }
      />

      {error && (
        <div className="mb-4 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200 flex items-center gap-2">
          <AlertTriangle className="size-4 shrink-0 text-amber-600" />
          <span>
            {pick(
              `تنبيه قاعدة البيانات: ${error} — تأكد من تنفيذ ملف SQL الخاص بالخزينة في Supabase.`,
              `Database notice: ${error} — Make sure the treasury SQL migration is applied in Supabase.`
            )}
          </span>
        </div>
      )}

      {/* KPI Summary */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5 mb-4">
        <KpiCard label={pick("إجمالي السيولة", "Total Liquidity")} value={money(metrics.totalBalance)} color="emerald" />
        <KpiCard label={pick("رصيد الخزائن النقدية", "Cash Safes")} value={money(metrics.cashSafesBalance)} color="blue" />
        <KpiCard label={pick("الأرصدة البنكية", "Bank Balances")} value={money(metrics.bankBalance)} color="indigo" />
        <KpiCard label={pick("مقبوضات اليوم", "Today Receipts")} value={money(metrics.todayReceipts)} color="teal" />
        <KpiCard label={pick("مصروفات اليوم", "Today Payments")} value={money(metrics.todayPayments)} color="rose" />
      </div>

      {/* Treasury Module Tabs */}
      <div className="flex flex-wrap items-center gap-2 mb-5">
        {[
          { id: "safes", label: pick("الخزائن والحركات", "Safes & Vouchers") },
          { id: "reconciliation", label: pick("تسوية كشف البنك", "Bank Reconciliation") },
          { id: "pdc", label: pick("الشيكات الآجلة (PDC)", "Post-Dated Checks") },
          { id: "pos_clearing", label: pick("تسوية نقاط البيع (1125 / 1128)", "POS Clearing Settlement") },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setTreasuryTab(tab.id as any)}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
              treasuryTab === tab.id
                ? "bg-primary text-primary-foreground border-primary shadow-sm"
                : "bg-card text-muted-foreground border-border hover:bg-muted"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {treasuryTab === "reconciliation" && (
        <BankReconciliationView safes={safes} transactions={transactions} />
      )}

      {treasuryTab === "pdc" && (
        <PdcLifecycleView safes={safes} />
      )}

      {treasuryTab === "pos_clearing" && (
        <PosClearingSettlementView safes={safes} />
      )}

      {treasuryTab === "safes" && (
        <>

      {/* Safes & Bank Accounts Grid */}
      <Panel
        title={pick(`الخزائن والحسابات البنكية (${n(safes.length)})`, `Safes & Bank Accounts (${n(safes.length)})`)}
        className="mb-6"
        aside={
          <button
            type="button"
            onClick={() => refresh()}
            className="p-1.5 rounded-lg border border-border/70 hover:bg-muted transition-colors cursor-pointer"
            title={pick("تحديث", "Refresh")}
          >
            <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
        }
      >
        {safes.length > 0 ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {safes.map((safe) => {
              const isSelected = selectedSafeId === safe.id;
              return (
                <div
                  key={safe.id}
                  onClick={() => setSelectedSafeId(isSelected ? "all" : safe.id)}
                  className={`rounded-2xl border p-3.5 transition-all cursor-pointer ${
                    isSelected
                      ? "border-primary bg-primary/5 ring-2 ring-primary/20"
                      : "border-border/80 bg-card hover:bg-muted/40"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="size-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                        {safe.safeType === "bank" ? <Building2 className="size-4" /> : <Wallet className="size-4" />}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-black text-foreground truncate">{pick(safe.nameAr, safe.nameEn)}</p>
                        <p className="text-[10px] font-mono text-muted-foreground">{safe.code} · {safe.accountCode}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (confirm(pick(`هل تريد حذف "${safe.nameAr}"؟`, `Delete "${safe.nameEn}"?`))) {
                          deleteSafe(safe.id).catch((err) => toast.error(err.message));
                        }
                      }}
                      className="p-1 text-muted-foreground hover:text-destructive transition-colors"
                      title={pick("حذف الخزنة", "Delete Safe")}
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                  <div className="mt-3 pt-2 border-t border-border/60 flex items-baseline justify-between">
                    <span className="text-[10px] text-muted-foreground">{pick("الرصيد الحالي", "Balance")}</span>
                    <span className="text-base font-black font-mono text-[#16A34A] dark:text-emerald-400">
                      {money(safe.currentBalance)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="p-8 text-center text-muted-foreground space-y-2">
            <Landmark className="size-10 mx-auto opacity-30" />
            <p className="text-sm font-bold text-foreground">
              {pick("لا توجد خزائن أو حسابات بنكية مسجلة بعد", "No safes or bank accounts registered yet")}
            </p>
            <p className="text-xs">
              {pick("اضغط على «إضافة خزنة / بنك» لبدء تسجيل حركة الخزينة.", "Click 'Add Safe / Bank' to start tracking cash movements.")}
            </p>
          </div>
        )}
      </Panel>

      {/* Treasury Movements Ledger */}
      <Panel
        title={pick("سجل حركة الخزنة والبنوك", "Treasury Movements Ledger")}
        aside={
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="size-3.5 absolute start-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={pick("بحث برقم السند أو الجهة...", "Search voucher or party...")}
                className="ps-8 pe-3 py-1 rounded-lg border border-border/80 bg-background text-xs focus:outline-none"
              />
            </div>
            <select
              value={selectedTxType}
              onChange={(e) => setSelectedTxType(e.target.value)}
              className="px-2.5 py-1 rounded-lg border border-border/80 bg-background text-xs font-bold"
            >
              <option value="all">{pick("كل الحركات", "All Types")}</option>
              <option value="receipt">{pick("سندات القبض", "Receipts")}</option>
              <option value="payment">{pick("سندات الصرف", "Payments")}</option>
              <option value="transfer_in">{pick("تحويل وارد", "Transfer In")}</option>
              <option value="transfer_out">{pick("تحويل صادر", "Transfer Out")}</option>
            </select>
            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20 font-bold text-xs cursor-pointer"
            >
              <FileSpreadsheet className="size-3.5" />
              <span>Excel</span>
            </button>
          </div>
        }
      >
        {paginatedItems.length > 0 ? (
          <>
            <DataTable
              head={[
                pick("رقم السند", "Voucher #"),
                pick("التاريخ والوقت (القاهرة)", "Date & Time (Cairo)"),
                pick("الخزنة / البنك", "Safe / Bank"),
                pick("نوع الحركة", "Type"),
                pick("الجهة / البيان", "Party / Notes"),
                pick("المبلغ", "Amount"),
                pick("الرصيد قبل", "Before"),
                pick("الرصيد بعد", "After"),
                pick("طباعة", "Print"),
              ]}
            >
              {paginatedItems.map((tx) => {
                const badge = txTypeLabel(tx.txType);
                const isInflow = tx.txType === "receipt" || tx.txType === "transfer_in" || tx.txType === "pos_settlement";
                const safeInfo = safeMap.get(tx.safeId);
                return (
                  <tr key={tx.id} className="hover:bg-secondary/70 transition-colors">
                    <Td className="font-mono font-bold text-xs text-primary">{tx.voucherNo}</Td>
                    <Td className="font-mono text-[11px] whitespace-nowrap">
                      <span dir="ltr">{formatCairoDateTime(tx.txDate)}</span>
                    </Td>
                    <Td className="text-xs font-bold">{safeInfo ? pick(safeInfo.nameAr, safeInfo.nameEn) : "-"}</Td>
                    <Td>
                      <span className={`inline-flex px-2 py-0.5 rounded-lg border text-[10px] font-bold ${badge.cls}`}>
                        {pick(badge.ar, badge.en)}
                      </span>
                    </Td>
                    <Td className="text-xs max-w-[220px] truncate">
                      <span title={tx.notes || tx.partyName} className="block truncate">
                        {tx.partyName ? <strong>{tx.partyName}</strong> : null}
                        {tx.notes ? <span className="text-muted-foreground ms-1">{tx.partyName ? `— ${tx.notes}` : tx.notes}</span> : null}
                      </span>
                    </Td>
                    <Td className={`font-mono font-black text-xs ${isInflow ? "text-emerald-600" : "text-rose-600"}`}>
                      {isInflow ? "+" : "-"}{money(tx.amount)}
                    </Td>
                    <Td className="font-mono text-xs text-muted-foreground">{money(tx.balanceBefore)}</Td>
                    <Td className="font-mono text-xs font-bold">{money(tx.balanceAfter)}</Td>
                    <Td>
                      <button
                        type="button"
                        onClick={() => setActiveVoucher(tx)}
                        className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer"
                        title={pick("عرض وطباعة السند", "Preview & Print Voucher")}
                      >
                        <Printer className="size-4" />
                      </button>
                    </Td>
                  </tr>
                );
              })}
            </DataTable>
            <TablePagination
              currentPage={page}
              totalItems={filteredTx.length}
              pageSize={25}
              onPageChange={setPage}
              itemLabel={{ ar: "حركة خزنة", en: "Treasury Moves" }}
            />
          </>
        ) : (
          <div className="p-8 text-center text-muted-foreground text-xs">
            <ArrowLeftRight className="size-8 mx-auto opacity-30 mb-2" />
            <p>{pick("لا توجد حركات خزنة مسجلة", "No treasury transactions found")}</p>
          </div>
        )}
      </Panel>
      </>
      )}

      {/* Add Safe Modal */}
      <Dialog open={isAddSafeOpen} onOpenChange={setIsAddSafeOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{pick("إضافة خزنة أو حساب بنكي جديد", "Add New Safe or Bank Account")}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreateSafe} className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-bold block mb-1">{pick("كود الخزنة", "Safe Code")}</label>
                <input
                  type="text"
                  required
                  value={safeCode}
                  onChange={(e) => setSafeCode(e.target.value)}
                  placeholder="SAFE-MAIN"
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="font-bold block mb-1">{pick("النوع", "Type")}</label>
                <select
                  value={safeType}
                  onChange={(e) => setSafeType(e.target.value as SafeType)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 font-bold"
                >
                  <option value="cash">{pick("خزينة رئيسية", "Main Cash Safe")}</option>
                  <option value="branch_safe">{pick("خزينة فرع", "Branch Safe")}</option>
                  <option value="bank">{pick("حساب بنكي", "Bank Account")}</option>
                  <option value="wallet">{pick("محفظة إلكترونية", "E-Wallet")}</option>
                </select>
              </div>
            </div>
            <div>
              <label className="font-bold block mb-1">{pick("الاسم بالعربية", "Arabic Name")}</label>
              <input
                type="text"
                required
                value={safeNameAr}
                onChange={(e) => setSafeNameAr(e.target.value)}
                placeholder={pick("الخزينة الرئيسية — الإدارة", "Main Safe")}
                className="w-full rounded-lg border border-border bg-background px-3 py-2"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-bold block mb-1">{pick("رقم الحساب بدليل الحسابات", "Account Code")}</label>
                <input
                  type="text"
                  value={safeAccountCode}
                  onChange={(e) => setSafeAccountCode(e.target.value)}
                  placeholder="1111"
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="font-bold block mb-1">{pick("الرصيد الافتتاحي", "Opening Balance")}</label>
                <input
                  type="number"
                  step="0.01"
                  value={safeOpeningBalance}
                  onChange={(e) => setSafeOpeningBalance(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Btn type="button" variant="outline" onClick={() => setIsAddSafeOpen(false)}>
                {pick("إلغاء", "Cancel")}
              </Btn>
              <Btn type="submit" disabled={submittingSafe}>
                {submittingSafe ? pick("جاري الحفظ...", "Saving...") : pick("حفظ الخزنة", "Save Safe")}
              </Btn>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Receipt / Payment / Transfer Modal (Distinct tailored fields per operation) */}
      <Dialog open={txModalMode !== null} onOpenChange={(o) => !o && setTxModalMode(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {txModalMode === "receipt" && (
                <>
                  <ArrowDownLeft className="size-4 text-emerald-600" />
                  <span>{pick("إصدار سند قبض نقدي / بنكي", "New Receipt Voucher")}</span>
                </>
              )}
              {txModalMode === "payment" && (
                <>
                  <ArrowUpRight className="size-4 text-rose-600" />
                  <span>{pick("إصدار سند صرف نقدي / بنكي", "New Payment Voucher")}</span>
                </>
              )}
              {txModalMode === "transfer" && (
                <>
                  <ArrowLeftRight className="size-4 text-blue-600" />
                  <span>{pick("تحويل بين الخزائن والبنوك", "Safe-to-Safe / Bank Transfer")}</span>
                </>
              )}
            </DialogTitle>
          </DialogHeader>

          {safes.length === 0 ? (
            <div className="p-4 rounded-xl border border-amber-500/40 bg-amber-500/10 text-xs space-y-3">
              <p className="font-bold text-amber-800 dark:text-amber-200">
                {pick(
                  "لا توجد خزائن أو حسابات بنكية مسجلة حالياً لتنفيذ هذه الحركة.",
                  "No safes or bank accounts exist yet to record this movement."
                )}
              </p>
              <div className="flex justify-end gap-2">
                <Btn type="button" variant="outline" onClick={() => setTxModalMode(null)}>
                  {pick("إغلاق", "Close")}
                </Btn>
                <Btn
                  type="button"
                  onClick={() => {
                    setTxModalMode(null);
                    setIsAddSafeOpen(true);
                  }}
                >
                  <Plus className="size-3.5" />
                  {pick("إضافة خزنة / بنك الآن", "Add Safe / Bank Now")}
                </Btn>
              </div>
            </div>
          ) : (
            <form onSubmit={handleRecordTx} className="space-y-3 text-xs">
              <div>
                <label className="font-bold block mb-1">
                  {txModalMode === "receipt"
                    ? pick("الخزنة / البنك المستلم", "Receiving Safe / Bank")
                    : txModalMode === "payment"
                    ? pick("الخزنة / البنك المنصرف منه", "Source Safe / Bank")
                    : pick("من خزنة / بنك (المصدر)", "From Safe / Bank")}
                </label>
                <select
                  value={txSafeId}
                  onChange={(e) => setTxSafeId(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 font-bold"
                >
                  {safes.map((s) => (
                    <option key={s.id} value={s.id}>
                      {pick(s.nameAr, s.nameEn)} ({money(s.currentBalance)})
                    </option>
                  ))}
                </select>
              </div>

              {txModalMode === "transfer" && (
                <div>
                  <label className="font-bold block mb-1">{pick("إلى خزنة / بنك (المستلم)", "To Safe / Bank")}</label>
                  <select
                    value={txTargetSafeId}
                    onChange={(e) => setTxTargetSafeId(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 font-bold"
                  >
                    {safes
                      .filter((s) => s.id !== txSafeId)
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {pick(s.nameAr, s.nameEn)} ({money(s.currentBalance)})
                        </option>
                      ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold block mb-1">{pick("المبلغ (ج.م)", "Amount (EGP)")}</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={txAmount}
                    onChange={(e) => setTxAmount(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="font-bold block mb-1">{pick("تاريخ ووقت الحركة", "Date & Time")}</label>
                  <input
                    type="datetime-local"
                    value={txDate}
                    onChange={(e) => setTxDate(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono"
                  />
                </div>
              </div>

              {(txModalMode === "receipt" || txModalMode === "payment") && (
                <div className="grid grid-cols-2 gap-3">
                  <div className="relative">
                    <label className="font-bold block mb-1">
                      {txModalMode === "receipt"
                        ? pick("استلمنا من (العميل / الجهة)", "Received From (Client / Party)")
                        : pick("يصرف إلى (المورد / المستفيد)", "Paid To (Vendor / Payee)")}
                    </label>
                    <button
                      type="button"
                      onClick={() => setPartyDropdownOpen((o) => !o)}
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 flex items-center justify-between gap-2 text-start font-bold cursor-pointer hover:bg-muted/40"
                    >
                      <span className={`truncate ${txParty ? "text-foreground" : "text-muted-foreground font-normal"}`}>
                        {txParty ||
                          (txModalMode === "receipt"
                            ? pick("اختر العميل / المورد / الجهة...", "Select client / vendor / party...")
                            : pick("اختر المورد / العميل / المستفيد...", "Select vendor / client / payee..."))}
                      </span>
                      <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
                    </button>

                    {partyDropdownOpen && (
                      <div className="absolute z-50 mt-1 w-full rounded-xl border border-border bg-popover text-popover-foreground shadow-xl overflow-hidden">
                        {/* Searchbox inside dropdown */}
                        <div className="p-2 border-b border-border bg-muted/30">
                          <div className="relative">
                            <Search className="size-3.5 absolute start-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                            <input
                              type="text"
                              autoFocus
                              value={partySearch}
                              onChange={(e) => setPartySearch(e.target.value)}
                              placeholder={pick("ابحث بالاسم (عميل، مورد، فرع، موظف)...", "Search client, vendor, branch...")}
                              className="w-full ps-8 pe-2 py-1.5 rounded-lg border border-border bg-background text-xs focus:outline-none"
                            />
                          </div>
                        </div>

                        <div className="max-h-48 overflow-y-auto divide-y divide-border/40">
                          {filteredPartyOptions.map((opt, idx) => {
                            const selected = txParty === opt.value;
                            return (
                              <button
                                key={`${opt.value}-${idx}`}
                                type="button"
                                onClick={() => {
                                  setTxParty(opt.value);
                                  setTxCounterAcc(opt.accountCode);
                                  setPartyDropdownOpen(false);
                                }}
                                className={`w-full px-3 py-2 text-start flex items-center justify-between gap-2 hover:bg-muted/60 cursor-pointer ${
                                  selected ? "bg-primary/10 text-primary font-bold" : ""
                                }`}
                              >
                                <span className="truncate">{opt.label}</span>
                                <span className="flex items-center gap-1 shrink-0">
                                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground font-semibold">
                                    {opt.badge}
                                  </span>
                                  {selected && <Check className="size-3 text-primary" />}
                                </span>
                              </button>
                            );
                          })}

                          {filteredPartyOptions.length === 0 && (
                            <div className="p-3 text-center text-muted-foreground text-[11px]">
                              {pick("لا توجد نتائج مطابقة", "No matching names")}
                            </div>
                          )}

                          {partySearch.trim() && (
                            <button
                              type="button"
                              onClick={() => {
                                setTxParty(partySearch.trim());
                                setPartyDropdownOpen(false);
                              }}
                              className="w-full px-3 py-2 text-start text-primary font-bold bg-primary/5 hover:bg-primary/10 cursor-pointer"
                            >
                              + {pick(`استخدام "${partySearch.trim()}" كاسم مخصص`, `Use "${partySearch.trim()}"`)}
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="font-bold block mb-1">
                      {txModalMode === "receipt"
                        ? pick("بند / حساب القبض", "Receipt Category")
                        : pick("بند / حساب الصرف", "Expense / Account")}
                    </label>
                    <select
                      value={txCounterAcc}
                      onChange={(e) => setTxCounterAcc(e.target.value)}
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 font-bold"
                    >
                      {txModalMode === "receipt" ? (
                        <>
                          <option value="1121">{pick("تحصيل مديونية عميل (1121)", "Customer Collection (1121)")}</option>
                          <option value="2111">{pick("استرداد / دفعة مورد (2111)", "Vendor Refund / Credit (2111)")}</option>
                          <option value="4100">{pick("إيرادات مبيعات (4100)", "Sales Revenue (4100)")}</option>
                          <option value="1115">{pick("تصفية وردية كاشير (1115)", "Cashier Shift Settlement (1115)")}</option>
                          <option value="4200">{pick("إيرادات أخرى (4200)", "Other Income (4200)")}</option>
                        </>
                      ) : (
                        <>
                          <option value="2111">{pick("سداد فاتورة مورد (2111)", "Supplier Payment (2111)")}</option>
                          <option value="1121">{pick("رد دفعة / مرتجع عميل (1121)", "Customer Refund (1121)")}</option>
                          <option value="5200">{pick("مصروفات تشغيلية عامة (5200)", "Operating Expenses (5200)")}</option>
                          <option value="5210">{pick("رواتب وأجور (5210)", "Salaries & Wages (5210)")}</option>
                          <option value="5220">{pick("إيجار وكهرباء ومرافق (5220)", "Rent & Utilities (5220)")}</option>
                          <option value="1140">{pick("عهد وسلف موظفين (1140)", "Employee Advances (1140)")}</option>
                        </>
                      )}
                    </select>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold block mb-1">{pick("طريقة السداد / التحويل", "Method")}</label>
                  <select
                    value={txMethod}
                    onChange={(e) => setTxMethod(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 font-bold"
                  >
                    <option value="cash">{pick("نقدي (كاش)", "Cash")}</option>
                    <option value="bank_transfer">{pick("تحويل بنكي", "Bank Transfer")}</option>
                    <option value="cheque">{pick("شيك", "Cheque")}</option>
                    <option value="instapay">{pick("إنستاباي / محفظة", "InstaPay / Wallet")}</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold block mb-1">{pick("المرجع / رقم الشيك", "Reference / Check #")}</label>
                  <input
                    type="text"
                    value={txRef}
                    onChange={(e) => setTxRef(e.target.value)}
                    placeholder="REF-001"
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold block mb-1">{pick("البيان / الملاحظات", "Notes")}</label>
                <textarea
                  rows={2}
                  value={txNotes}
                  onChange={(e) => setTxNotes(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2"
                />
              </div>

              <div className="flex items-center justify-between gap-2 pt-2">
                <Btn
                  type="button"
                  variant="outline"
                  onClick={() => {
                    const m = txModalMode;
                    setTxModalMode(null);
                    if (m) setImportMode(m);
                  }}
                >
                  <Upload className="size-3.5" />
                  {pick("استيراد من Excel", "Import Excel")}
                </Btn>
                <div className="flex items-center gap-2">
                  <Btn type="button" variant="outline" onClick={() => setTxModalMode(null)}>
                    {pick("إلغاء", "Cancel")}
                  </Btn>
                  <Btn
                    type="submit"
                    disabled={submittingTx}
                    className={
                      txModalMode === "receipt"
                        ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                        : txModalMode === "payment"
                        ? "bg-rose-600 hover:bg-rose-700 text-white"
                        : ""
                    }
                  >
                    {submittingTx
                      ? pick("جاري التنفيذ...", "Processing...")
                      : txModalMode === "receipt"
                      ? pick("اعتماد سند القبض", "Post Receipt")
                      : txModalMode === "payment"
                      ? pick("اعتماد سند الصرف", "Post Payment")
                      : pick("تنفيذ التحويل", "Execute Transfer")}
                  </Btn>
                </div>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* Import From Excel Modal (سند قبض / سند صرف / تحويل) */}
      <Dialog open={importMode !== null} onOpenChange={(o) => !o && setImportMode(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileSpreadsheet className="size-4 text-emerald-600" />
              <span>{pick("استيراد حركات الخزينة من قالب Excel", "Import Treasury Movements from Excel")}</span>
            </DialogTitle>
          </DialogHeader>
          {importMode && (
            <div className="space-y-4 text-xs">
              <div>
                <label className="font-bold block mb-1.5">{pick("نوع الحركة المراد استيرادها", "Movement Type")}</label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setImportMode("receipt")}
                    className={`py-2 px-2 rounded-xl border font-bold cursor-pointer transition ${
                      importMode === "receipt"
                        ? "bg-emerald-600 text-white border-emerald-600"
                        : "bg-background border-border hover:bg-muted"
                    }`}
                  >
                    {pick("سند قبض", "Receipt")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setImportMode("payment")}
                    className={`py-2 px-2 rounded-xl border font-bold cursor-pointer transition ${
                      importMode === "payment"
                        ? "bg-rose-600 text-white border-rose-600"
                        : "bg-background border-border hover:bg-muted"
                    }`}
                  >
                    {pick("سند صرف", "Payment")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setImportMode("transfer")}
                    className={`py-2 px-2 rounded-xl border font-bold cursor-pointer transition ${
                      importMode === "transfer"
                        ? "bg-blue-600 text-white border-blue-600"
                        : "bg-background border-border hover:bg-muted"
                    }`}
                  >
                    {pick("تحويل", "Transfer")}
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-border/80 bg-muted/30 p-3 space-y-2">
                <p className="font-bold text-foreground">
                  {pick("1. تحميل قالب Excel الجاهز:", "1. Download Ready Excel Template:")}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {importMode === "transfer"
                    ? pick(
                        "الأعمدة: from_safe_code, to_safe_code, amount, payment_method, reference, tx_date, notes",
                        "Columns: from_safe_code, to_safe_code, amount, payment_method, reference, tx_date, notes"
                      )
                    : pick(
                        "الأعمدة: safe_code, amount, party_name, counter_account, payment_method, reference, tx_date, notes",
                        "Columns: safe_code, amount, party_name, counter_account, payment_method, reference, tx_date, notes"
                      )}
                </p>
                <Btn
                  type="button"
                  variant="outline"
                  onClick={() => handleDownloadImportTemplate(importMode)}
                  className="w-full justify-center"
                >
                  <Download className="size-3.5" />
                  {pick("تحميل قالب Excel", "Download Excel Template")}
                </Btn>
              </div>

              <div className="rounded-xl border border-dashed border-primary/40 bg-primary/5 p-4 text-center space-y-2">
                <p className="font-bold text-foreground">
                  {pick("2. رفع ملف Excel المكتمل (.xlsx / .csv):", "2. Upload Completed Excel File:")}
                </p>
                <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-primary-foreground font-bold cursor-pointer hover:opacity-90">
                  <Upload className="size-3.5" />
                  <span>{importingExcel ? pick("جاري الاستيراد...", "Importing...") : pick("اختيار ملف للاستيراد", "Choose File to Import")}</span>
                  <input
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    disabled={importingExcel}
                    onChange={handleImportExcelFile}
                    className="hidden"
                  />
                </label>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Printable Voucher Modal */}
      <Dialog open={activeVoucher !== null} onOpenChange={(o) => !o && setActiveVoucher(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{pick("معاينة سند الخزينة", "Treasury Voucher Preview")}</DialogTitle>
          </DialogHeader>
          {activeVoucher && (
            <div className="space-y-3 text-xs font-mono">
              <div className="text-center border-b border-dashed pb-2">
                <p className="font-bold text-sm">{activeVoucher.voucherNo}</p>
                <p className="text-muted-foreground">{formatCairoDateTime(activeVoucher.txDate)}</p>
              </div>
              <div className="space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{pick("الخزنة:", "Safe:")}</span>
                  <span className="font-bold">{safeMap.get(activeVoucher.safeId)?.nameAr || "-"}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{pick("الجهة:", "Party:")}</span>
                  <span>{activeVoucher.partyName || "-"}</span>
                </div>
                <div className="flex justify-between text-sm font-black border-t border-b py-1.5">
                  <span>{pick("المبلغ:", "Amount:")}</span>
                  <span>{money(activeVoucher.amount)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{pick("الرصيد بعد الحركة:", "Balance After:")}</span>
                  <span className="font-bold">{money(activeVoucher.balanceAfter)}</span>
                </div>
                {activeVoucher.notes && (
                  <p className="text-[11px] text-muted-foreground pt-1">{activeVoucher.notes}</p>
                )}
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Btn variant="outline" onClick={() => window.print()}>
                  <Printer className="size-3.5" />
                  {pick("طباعة", "Print")}
                </Btn>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
