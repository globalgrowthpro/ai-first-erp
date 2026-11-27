import { useState, useRef, useMemo } from "react";
import * as XLSX from "xlsx";
import { Upload, Sparkles, CheckCircle2, AlertTriangle, Plus, CreditCard, Building2, X, FileCheck2 } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { usePermission } from "@/lib/auth-store";
import { Btn, DataTable, KpiCard, Panel, Td } from "@/components/kit";
import type { TreasurySafe, TreasuryTransaction } from "@/lib/treasury-store";
import {
  useTreasuryReconcileStore,
  type PdcDirection,
  type PdcStatus,
  type PostDatedCheck,
} from "@/lib/treasury-reconcile-store";
import { useJournalStore } from "@/lib/accounting-store";
import { toast } from "sonner";

export function BankReconciliationView({
  safes,
  transactions,
}: {
  safes: TreasurySafe[];
  transactions: TreasuryTransaction[];
}) {
  const { pick, money } = useI18n();
  const { canPerformAction } = usePermission();
  const canReconcile = canPerformAction("payment.approve") || canPerformAction("accounting.edit");
  const bankSafes = useMemo(() => safes.filter((s) => s.safeType === "bank"), [safes]);
  const [selectedBankId, setSelectedBankId] = useState(bankSafes[0]?.id || safes[0]?.id || "");
  const fileRef = useRef<HTMLInputElement>(null);

  const { bankLines, importBankLines, autoMatchBankLines, matchBankLineManually } =
    useTreasuryReconcileStore();

  const linesForBank = useMemo(
    () => bankLines.filter((l) => l.bankSafeId === selectedBankId),
    [bankLines, selectedBankId]
  );

  const matchedCount = linesForBank.filter((l) => l.status === "matched").length;
  const unmatchedCount = linesForBank.filter((l) => l.status === "unmatched").length;
  const statementNet = linesForBank.reduce((s, l) => s + l.amount, 0);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedBankId) return;
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<Record<string, any>>(ws);
      const parsed = rows
        .map((r) => ({
          txDate: String(r.Date || r.date || r["التاريخ"] || new Date().toISOString().slice(0, 10)).slice(0, 10),
          description: String(r.Description || r.description || r["البيان"] || "Bank Entry"),
          reference: String(r.Reference || r.reference || r["المرجع"] || ""),
          amount: Number(r.Amount ?? r.amount ?? r["المبلغ"] ?? 0),
        }))
        .filter((x) => !Number.isNaN(x.amount) && x.amount !== 0);

      if (parsed.length === 0) {
        toast.error(pick("لم يتم العثور على حركات صالحة في الملف", "No valid rows found in file"));
        return;
      }
      const count = await importBankLines(selectedBankId, parsed);
      toast.success(pick(`تم استيراد ${count} حركة من كشف الحساب البنكي`, `Imported ${count} bank statement lines`));
    } catch {
      toast.error(pick("فشل قراءة ملف كشف الحساب", "Failed to parse bank statement file"));
    } finally {
      e.target.value = "";
    }
  };

  const handleAutoMatch = async () => {
    if (!selectedBankId) return;
    const count = await autoMatchBankLines(selectedBankId, transactions);
    toast.success(pick(`تمت مطابقة ${count} حركة تلقائياً`, `Auto-matched ${count} transactions`));
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        <KpiCard label={pick("إجمالي حركات الكشف", "Statement Lines")} value={String(linesForBank.length)} color="blue" />
        <KpiCard label={pick("حركات مطابقة", "Matched")} value={String(matchedCount)} color="emerald" />
        <KpiCard label={pick("حركات معلقة", "Unmatched")} value={String(unmatchedCount)} color="amber" />
        <KpiCard label={pick("صافي كشف البنك", "Statement Net")} value={money(statementNet)} color="indigo" />
      </div>

      <Panel
        title={pick("تسوية كشف الحساب البنكي (Bank Reconciliation)", "Bank Statement Reconciliation")}
        subtitle={pick("استيراد كشف الحساب (CSV/Excel) ومطابقته تلقائياً مع حركات الخزينة والبنك", "Import CSV/Excel bank statements and auto-match against ledger transactions")}
        aside={
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedBankId}
              onChange={(e) => setSelectedBankId(e.target.value)}
              className="h-9 rounded-lg border border-border bg-background px-2.5 text-xs"
            >
              {(bankSafes.length > 0 ? bankSafes : safes).map((s) => (
                <option key={s.id} value={s.id}>{pick(s.nameAr, s.nameEn)} ({s.code})</option>
              ))}
            </select>
            <input ref={fileRef} type="file" accept=".csv,.xlsx,.xls" className="hidden" onChange={handleFileUpload} />
            {canReconcile && (
              <>
                <Btn variant="outline" onClick={() => fileRef.current?.click()}>
                  <Upload className="size-4" />
                  <span>{pick("استيراد كشف (CSV/Excel)", "Import Statement")}</span>
                </Btn>
                <Btn onClick={handleAutoMatch}>
                  <Sparkles className="size-4" />
                  <span>{pick("مطابقة تلقائية", "Auto-Match")}</span>
                </Btn>
              </>
            )}
          </div>
        }
      >
        <DataTable
          headers={[
            pick("التاريخ", "Date"),
            pick("البيان", "Description"),
            pick("المرجع", "Reference"),
            pick("المبلغ", "Amount"),
            pick("الحالة", "Status"),
            pick("مطابقة يدوية", "Manual Match"),
          ]}
          empty={linesForBank.length === 0}
          emptyMessage={pick("قم باستيراد ملف كشف حساب بنكي (أعمدة: Date, Description, Reference, Amount) للبدء.", "Import a bank statement file (columns: Date, Description, Reference, Amount) to start.")}
        >
          {linesForBank.map((line) => (
            <tr key={line.id} className="hover:bg-muted/30">
              <Td className="font-mono text-xs">{line.txDate}</Td>
              <Td className="text-xs font-medium">{line.description}</Td>
              <Td className="font-mono text-xs text-muted-foreground">{line.reference || "—"}</Td>
              <Td className={`font-mono text-xs font-bold ${line.amount >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
                {money(line.amount)}
              </Td>
              <Td>
                <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                  line.status === "matched" ? "bg-emerald-500/15 text-emerald-600" : "bg-amber-500/15 text-amber-600"
                }`}>
                  {line.status === "matched" ? pick("مطابق", "Matched") : pick("معلق", "Unmatched")}
                </span>
              </Td>
              <Td>
                {line.status === "unmatched" && canReconcile ? (
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      if (e.target.value) void matchBankLineManually(line.id, e.target.value);
                    }}
                    className="h-8 rounded border border-border bg-background px-2 text-xs max-w-[180px]"
                  >
                    <option value="">{pick("اختر حركة خزينة...", "Select transaction...")}</option>
                    {transactions.slice(0, 30).map((tx) => (
                      <option key={tx.id} value={tx.id}>
                        {tx.txNumber} ({money(tx.amount)})
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="font-mono text-[11px] text-muted-foreground">{line.matchedTxId || "—"}</span>
                )}
              </Td>
            </tr>
          ))}
        </DataTable>
      </Panel>
    </div>
  );
}

export function PdcLifecycleView({ safes }: { safes: TreasurySafe[] }) {
  const { pick, money } = useI18n();
  const { canPerformAction } = usePermission();
  const canManagePdc = canPerformAction("payment.approve") || canPerformAction("accounting.edit");
  const { pdcs, addPdc, updatePdcStatus } = useTreasuryReconcileStore();
  const { addEntries: addJournalEntries } = useJournalStore();

  const [modalOpen, setModalOpen] = useState(false);
  const [checkNumber, setCheckNumber] = useState("");
  const [direction, setDirection] = useState<PdcDirection>("receivable");
  const [partyName, setPartyName] = useState("");
  const [bankName, setBankName] = useState("");
  const [amount, setAmount] = useState("");
  const [issueDate, setIssueDate] = useState(new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState(new Date().toISOString().slice(0, 10));
  const [safeId, setSafeId] = useState(safes[0]?.id || "");

  const handleAdd = async () => {
    const amt = Number(amount) || 0;
    if (!checkNumber.trim() || !partyName.trim() || amt <= 0) return;
    await addPdc({
      checkNumber: checkNumber.trim(),
      direction,
      partyName: partyName.trim(),
      bankName: bankName.trim() || "CIB / NBE",
      amount: amt,
      issueDate,
      dueDate,
      safeId,
    });
    setCheckNumber("");
    setPartyName("");
    setAmount("");
    setModalOpen(false);
    toast.success(pick("تم تسجيل الشيك الآجل", "Post-dated check registered"));
  };

  const handleTransition = async (pdc: PostDatedCheck, nextStatus: PdcStatus) => {
    await updatePdcStatus(pdc.id, nextStatus);
    const today = new Date().toISOString().slice(0, 10);

    if (nextStatus === "cleared") {
      if (pdc.direction === "receivable") {
        addJournalEntries([
          {
            date: today,
            reference: pdc.checkNumber,
            memo: { ar: `تحصيل شيك آجل رقم ${pdc.checkNumber} (${pdc.partyName})`, en: `PDC Cleared #${pdc.checkNumber} (${pdc.partyName})` },
            accountCode: "1112",
            account: { ar: "حساب البنك الجاري", en: "Bank Checking Account" },
            debit: pdc.amount,
            credit: 0,
            status: "posted",
          },
          {
            date: today,
            reference: pdc.checkNumber,
            memo: { ar: `إقفال أوراق قبض برسم التحصيل (${pdc.checkNumber})`, en: `Clear Notes Receivable (${pdc.checkNumber})` },
            accountCode: "1122",
            account: { ar: "أوراق قبض (شيكات تحت التحصيل)", en: "Notes Receivable (PDC)" },
            debit: 0,
            credit: pdc.amount,
            status: "posted",
          },
        ]);
      } else {
        addJournalEntries([
          {
            date: today,
            reference: pdc.checkNumber,
            memo: { ar: `سداد شيك آجل صادر رقم ${pdc.checkNumber} (${pdc.partyName})`, en: `Payable PDC Cleared #${pdc.checkNumber}` },
            accountCode: "2115",
            account: { ar: "أوراق دفع (شيكات صادرة)", en: "Notes Payable (PDC)" },
            debit: pdc.amount,
            credit: 0,
            status: "posted",
          },
          {
            date: today,
            reference: pdc.checkNumber,
            memo: { ar: `خصم بنكي لشيك رقم ${pdc.checkNumber}`, en: `Bank Outflow for PDC #${pdc.checkNumber}` },
            accountCode: "1112",
            account: { ar: "حساب البنك الجاري", en: "Bank Checking Account" },
            debit: 0,
            credit: pdc.amount,
            status: "posted",
          },
        ]);
      }
      toast.success(pick("تم تحصيل الشيك وترحيل القيد البنكي", "Check cleared & GL posted"));
    } else if (nextStatus === "bounced") {
      toast.warning(pick("تم تسجيل الشيك كمرتد (مرفوض من البنك)", "Check marked as Bounced"));
    }
  };

  const receivableTotal = pdcs.filter((p) => p.direction === "receivable" && p.status !== "cleared" && p.status !== "bounced").reduce((s, p) => s + p.amount, 0);
  const payableTotal = pdcs.filter((p) => p.direction === "payable" && p.status !== "cleared" && p.status !== "bounced").reduce((s, p) => s + p.amount, 0);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        <KpiCard label={pick("شيكات قبض تحت التحصيل", "Receivable PDCs")} value={money(receivableTotal)} color="emerald" />
        <KpiCard label={pick("شيكات دفع مستحقة", "Payable PDCs")} value={money(payableTotal)} color="rose" />
        <KpiCard label={pick("محصلة", "Cleared")} value={String(pdcs.filter((p) => p.status === "cleared").length)} color="blue" />
        <KpiCard label={pick("مرتدة (Bounced)", "Bounced")} value={String(pdcs.filter((p) => p.status === "bounced").length)} color="amber" />
      </div>

      <Panel
        title={pick("إدارة الشيكات الآجلة (Post-Dated Checks)", "Post-Dated Checks (PDC) Lifecycle")}
        subtitle={pick("دورة حياة الشيك: مستلم ← مودع بالبنك ← محصل / مرتد مع الترحيل المحاسبي", "Lifecycle: Received → Deposited → Cleared / Bounced with GL entries")}
        aside={
          canManagePdc ? (
            <Btn onClick={() => setModalOpen(true)}>
              <Plus className="size-4" />
              <span>{pick("تسجيل شيك آجل", "Add PDC")}</span>
            </Btn>
          ) : undefined
        }
      >
        <DataTable
          headers={[
            pick("رقم الشيك", "Check #"),
            pick("النوع", "Type"),
            pick("الطرف", "Party"),
            pick("البنك", "Bank"),
            pick("تاريخ الاستحقاق", "Due Date"),
            pick("المبلغ", "Amount"),
            pick("الحالة", "Status"),
            pick("الإجراءات", "Actions"),
          ]}
          empty={pdcs.length === 0}
          emptyMessage={pick("لا توجد شيكات آجلة مسجلة بعد.", "No post-dated checks registered yet.")}
        >
          {pdcs.map((p) => (
            <tr key={p.id} className="hover:bg-muted/30">
              <Td className="font-mono text-xs font-bold text-primary">{p.checkNumber}</Td>
              <Td className="text-xs font-bold">
                {p.direction === "receivable" ? pick("قبض (وارد)", "Receivable") : pick("دفع (صادر)", "Payable")}
              </Td>
              <Td className="text-xs font-medium">{p.partyName}</Td>
              <Td className="text-xs text-muted-foreground">{p.bankName}</Td>
              <Td className="font-mono text-xs">{p.dueDate}</Td>
              <Td className="font-mono text-xs font-bold">{money(p.amount)}</Td>
              <Td>
                <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                  p.status === "cleared" ? "bg-emerald-500/15 text-emerald-600" :
                  p.status === "bounced" ? "bg-rose-500/15 text-rose-600" :
                  p.status === "deposited" ? "bg-sky-500/15 text-sky-600" :
                  "bg-amber-500/15 text-amber-600"
                }`}>
                  {p.status === "received" && pick("مستلم", "Received")}
                  {p.status === "deposited" && pick("مودع بالبنك", "Deposited")}
                  {p.status === "cleared" && pick("محصل", "Cleared")}
                  {p.status === "bounced" && pick("مرتد", "Bounced")}
                </span>
              </Td>
              <Td>
                <div className="flex items-center gap-1">
                  {p.status === "received" && canManagePdc && (
                    <Btn size="sm" variant="outline" onClick={() => handleTransition(p, "deposited")}>
                      {pick("إيداع", "Deposit")}
                    </Btn>
                  )}
                  {(p.status === "received" || p.status === "deposited") && canManagePdc && (
                    <>
                      <Btn size="sm" onClick={() => handleTransition(p, "cleared")}>
                        <CheckCircle2 className="size-3.5" />
                        <span>{pick("تحصيل", "Clear")}</span>
                      </Btn>
                      <Btn size="sm" variant="outline" onClick={() => handleTransition(p, "bounced")}>
                        <AlertTriangle className="size-3.5 text-rose-600" />
                      </Btn>
                    </>
                  )}
                </div>
              </Td>
            </tr>
          ))}
        </DataTable>
      </Panel>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-border/60 px-5 py-4 bg-muted/30">
              <h3 className="text-sm font-bold">{pick("تسجيل شيك آجل جديد", "Register Post-Dated Check")}</h3>
              <button type="button" onClick={() => setModalOpen(false)} className="p-1"><X className="size-4" /></button>
            </div>
            <div className="p-5 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">{pick("رقم الشيك", "Check No.")}</label>
                  <input type="text" value={checkNumber} onChange={(e) => setCheckNumber(e.target.value)} className="w-full h-9 rounded-lg border border-border bg-background px-3 text-xs font-mono" />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">{pick("النوع", "Direction")}</label>
                  <select value={direction} onChange={(e) => setDirection(e.target.value as PdcDirection)} className="w-full h-9 rounded-lg border border-border bg-background px-3 text-xs">
                    <option value="receivable">{pick("شيك قبض (من عميل)", "Receivable (Customer)")}</option>
                    <option value="payable">{pick("شيك دفع (لمورد)", "Payable (Supplier)")}</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">{pick("اسم العميل / المورد", "Party Name")}</label>
                <input type="text" value={partyName} onChange={(e) => setPartyName(e.target.value)} className="w-full h-9 rounded-lg border border-border bg-background px-3 text-xs" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">{pick("البنك المسحوب عليه", "Bank")}</label>
                  <input type="text" value={bankName} onChange={(e) => setBankName(e.target.value)} placeholder="CIB / NBE / QNB" className="w-full h-9 rounded-lg border border-border bg-background px-3 text-xs" />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">{pick("المبلغ", "Amount")}</label>
                  <input type="number" min="0" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full h-9 rounded-lg border border-border bg-background px-3 text-xs font-mono" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">{pick("تاريخ التحرير", "Issue Date")}</label>
                  <input type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} className="w-full h-9 rounded-lg border border-border bg-background px-3 text-xs font-mono" />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">{pick("تاريخ الاستحقاق", "Due Date")}</label>
                  <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="w-full h-9 rounded-lg border border-border bg-background px-3 text-xs font-mono" />
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-border/60 px-5 py-3 bg-muted/20">
              <Btn variant="outline" onClick={() => setModalOpen(false)}>{pick("إلغاء", "Cancel")}</Btn>
              <Btn onClick={handleAdd}>{pick("حفظ الشيك", "Save PDC")}</Btn>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function PosClearingSettlementView({ safes }: { safes: TreasurySafe[] }) {
  const { pick, money } = useI18n();
  const { canPerformAction } = usePermission();
  const canSettle = canPerformAction("payment.approve") || canPerformAction("accounting.edit");
  const { entries, addEntries: addJournalEntries } = useJournalStore();
  const bankSafes = safes.filter((s) => s.safeType === "bank");

  const [targetBankCode, setTargetBankCode] = useState(bankSafes[0]?.accountCode || "1112");
  const [cardFeeRate, setCardFeeRate] = useState("1.5");
  const [instapayFeeRate, setInstapayFeeRate] = useState("0.5");

  const cardClearingBalance = useMemo(() => {
    return Math.max(
      0,
      Math.round(
        entries
          .filter((e) => e.accountCode === "1125")
          .reduce((s, e) => s + (Number(e.debit) || 0) - (Number(e.credit) || 0), 0) * 100
      ) / 100
    );
  }, [entries]);

  const instapayClearingBalance = useMemo(() => {
    return Math.max(
      0,
      Math.round(
        entries
          .filter((e) => e.accountCode === "1128")
          .reduce((s, e) => s + (Number(e.debit) || 0) - (Number(e.credit) || 0), 0) * 100
      ) / 100
    );
  }, [entries]);

  const settleAccount = (accountCode: "1125" | "1128", gross: number, feePct: number, label: { ar: string; en: string }) => {
    if (gross <= 0) return;
    const fee = Math.round(gross * (feePct / 100) * 100) / 100;
    const netToBank = Math.round((gross - fee) * 100) / 100;
    const today = new Date().toISOString().slice(0, 10);
    const ref = `STL-${accountCode}-${today.replace(/-/g, "")}`;

    const glLines: any[] = [
      {
        date: today,
        reference: ref,
        memo: { ar: `تسوية حساب ${label.ar} إلى البنك (${ref})`, en: `Settle ${label.en} to Bank (${ref})` },
        accountCode: targetBankCode,
        account: { ar: "حساب البنك الجاري", en: "Bank Checking Account" },
        debit: netToBank,
        credit: 0,
        status: "posted",
      },
    ];
    if (fee > 0) {
      glLines.push({
        date: today,
        reference: ref,
        memo: { ar: `عمولة تحصيل بنكية (${feePct}%) لـ ${label.ar}`, en: `MDR / Clearing Fee (${feePct}%) for ${label.en}` },
        accountCode: "5310",
        account: { ar: "عمولات ومصاريف بنكية", en: "Bank Fees & Merchant Commissions" },
        debit: fee,
        credit: 0,
        status: "posted",
      });
    }
    glLines.push({
      date: today,
      reference: ref,
      memo: { ar: `إقفال حساب تسوية ${label.ar}`, en: `Clear ${label.en} Receivable` },
      accountCode,
      account: label,
      debit: 0,
      credit: gross,
      status: "posted",
    });

    addJournalEntries(glLines);
    toast.success(pick(`تمت تسوية ${money(gross)} (صافي للبنك ${money(netToBank)})`, `Settled ${money(gross)} (Net to Bank ${money(netToBank)})`));
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2">
        <Panel
          title={pick("تسوية ماكينات البطاقات (حساب 1125)", "Card Terminals Clearing (1125)")}
          subtitle={pick("إجمالي المبيعات بالفيزا/البطاقات المعلقة للتوريد البنكي", "Pending POS card batch awaiting bank settlement")}
        >
          <div className="space-y-4">
            <div className="flex items-baseline justify-between p-4 rounded-xl bg-muted/40 border border-border/60">
              <span className="text-xs font-bold text-muted-foreground flex items-center gap-1.5">
                <CreditCard className="size-4 text-primary" />
                {pick("الرصيد المعلق (1125)", "Pending Clearing (1125)")}
              </span>
              <span className="text-2xl font-black font-mono text-primary">{money(cardClearingBalance)}</span>
            </div>
            <div className="flex items-end gap-3">
              <div className="flex-1">
                <label className="block text-xs font-semibold mb-1">{pick("نسبة عمولة البنك (%)", "MDR Fee (%)")}</label>
                <input type="number" step="0.1" value={cardFeeRate} onChange={(e) => setCardFeeRate(e.target.value)} className="w-full h-9 rounded-lg border border-border bg-background px-3 text-xs font-mono" />
              </div>
              {canSettle && (
                <Btn
                  disabled={cardClearingBalance <= 0}
                  onClick={() =>
                    settleAccount("1125", cardClearingBalance, Number(cardFeeRate) || 0, {
                      ar: "حساب تسوية ماكينات البطاقات",
                      en: "Card Terminals Clearing",
                    })
                  }
                >
                  <FileCheck2 className="size-4" />
                  <span>{pick("تسوية وتوريد للبنك", "Settle to Bank")}</span>
                </Btn>
              )}
            </div>
          </div>
        </Panel>

        <Panel
          title={pick("تسوية إنستاباي والمحافظ (حساب 1128)", "InstaPay & Wallets Clearing (1128)")}
          subtitle={pick("إجمالي مبيعات إنستاباي والمحافظ الإلكترونية المعلقة", "Pending InstaPay & digital wallet receipts awaiting settlement")}
        >
          <div className="space-y-4">
            <div className="flex items-baseline justify-between p-4 rounded-xl bg-muted/40 border border-border/60">
              <span className="text-xs font-bold text-muted-foreground flex items-center gap-1.5">
                <Building2 className="size-4 text-emerald-600" />
                {pick("الرصيد المعلق (1128)", "Pending Clearing (1128)")}
              </span>
              <span className="text-2xl font-black font-mono text-emerald-600">{money(instapayClearingBalance)}</span>
            </div>
            <div className="flex items-end gap-3">
              <div className="flex-1">
                <label className="block text-xs font-semibold mb-1">{pick("نسبة الرسوم (%)", "Transfer Fee (%)")}</label>
                <input type="number" step="0.1" value={instapayFeeRate} onChange={(e) => setInstapayFeeRate(e.target.value)} className="w-full h-9 rounded-lg border border-border bg-background px-3 text-xs font-mono" />
              </div>
              {canSettle && (
                <Btn
                  disabled={instapayClearingBalance <= 0}
                  onClick={() =>
                    settleAccount("1128", instapayClearingBalance, Number(instapayFeeRate) || 0, {
                      ar: "حساب تسوية إنستاباي والمحافظ",
                      en: "InstaPay & Wallets Clearing",
                    })
                  }
                >
                  <FileCheck2 className="size-4" />
                  <span>{pick("تسوية وتوريد للبنك", "Settle to Bank")}</span>
                </Btn>
              )}
            </div>
          </div>
        </Panel>
      </div>

      <div className="rounded-xl border border-border/60 bg-muted/20 p-3 flex items-center justify-between text-xs">
        <span className="font-semibold">{pick("الحساب البنكي المستلم للتسوية:", "Target Bank Account for Settlement:")}</span>
        <select value={targetBankCode} onChange={(e) => setTargetBankCode(e.target.value)} className="h-8 rounded-lg border border-border bg-background px-3 text-xs font-mono">
          <option value="1112">1112 — {pick("حساب البنك الجاري", "Bank Checking Account")}</option>
          {bankSafes.map((b) => (
            <option key={b.id} value={b.accountCode}>{b.accountCode} — {pick(b.nameAr, b.nameEn)}</option>
          ))}
        </select>
      </div>
    </div>
  );
}
