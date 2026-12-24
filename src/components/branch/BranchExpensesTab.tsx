import { useMemo, useState } from "react";
import {
  CheckCircle2,
  Clock,
  Plus,
  Receipt,
  RefreshCw,
  Trash2,
  Wallet,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { useI18n } from "@/lib/i18n";
import {
  EXPENSE_CATEGORIES,
  PAYMENT_SOURCES,
  expenseMatchesBranch,
  useBranchExpensesStore,
  type BranchExpensePaymentSource,
} from "@/lib/branch-expenses-store";

interface BranchExpensesTabProps {
  branchId: string;
  branchCode?: string | null;
  branchNameAr: string;
  branchNameEn: string;
  actorName: string;
}

export function BranchExpensesTab({
  branchId,
  branchCode,
  branchNameAr,
  branchNameEn,
  actorName,
}: BranchExpensesTabProps) {
  const { pick } = useI18n();
  const { expenses, loading, refresh, addExpense, deleteExpense } = useBranchExpensesStore();

  const today = new Date().toISOString().slice(0, 10);
  const [dateFilter, setDateFilter] = useState<string>(today);
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "approved" | "rejected">("all");

  // Add Expense Form
  const [category, setCategory] = useState("supplies");
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [businessDate, setBusinessDate] = useState(today);
  const [paymentSource, setPaymentSource] = useState<BranchExpensePaymentSource>("cash_drawer");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const branchExpenses = useMemo(() => {
    return expenses.filter((e) => {
      if (!expenseMatchesBranch(e, branchId, branchCode, branchNameAr)) return false;
      if (dateFilter && e.businessDate !== dateFilter) return false;
      if (statusFilter !== "all" && e.status !== statusFilter) return false;
      return true;
    });
  }, [expenses, branchId, branchCode, branchNameAr, dateFilter, statusFilter]);

  const kpis = useMemo(() => {
    const dayRows = expenses.filter(
      (e) =>
        expenseMatchesBranch(e, branchId, branchCode, branchNameAr) &&
        (!dateFilter || e.businessDate === dateFilter)
    );
    const totalApproved = dayRows
      .filter((e) => e.status === "approved")
      .reduce((s, e) => s + e.amount, 0);
    const totalPending = dayRows
      .filter((e) => e.status === "pending")
      .reduce((s, e) => s + e.amount, 0);
    const totalRejected = dayRows
      .filter((e) => e.status === "rejected")
      .reduce((s, e) => s + e.amount, 0);
    return {
      totalActive: totalApproved + totalPending,
      totalApproved,
      totalPending,
      totalRejected,
      pendingCount: dayRows.filter((e) => e.status === "pending").length,
    };
  }, [expenses, branchId, branchCode, branchNameAr, dateFilter]);

  const fmt = (n: number) =>
    n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(amount);
    if (!title.trim()) {
      toast.error(pick("اكتب بيان / وصف المصروف", "Please enter an expense title"));
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      toast.error(pick("أدخل مبلغاً صحيحاً أكبر من صفر", "Enter a valid amount greater than 0"));
      return;
    }

    setSaving(true);
    try {
      const res = await addExpense({
        branchId: branchCode || branchId,
        branchNameAr,
        branchNameEn,
        businessDate,
        category,
        title,
        amount: numericAmount,
        paymentSource,
        notes,
        createdByName: actorName,
      });
      if (res.ok) {
        toast.success(
          pick(
            "تم تسجيل المصروف وإرساله لاعتماد الإدارة",
            "Expense submitted for Admin approval"
          )
        );
        setTitle("");
        setAmount("");
        setNotes("");
      } else {
        toast.warning(res.error || pick("تعذر الحفظ في قاعدة البيانات", "Failed to save to database"));
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (
      typeof window !== "undefined" &&
      !window.confirm(pick("هل تريد حذف هذا المصروف؟", "Delete this expense?"))
    ) {
      return;
    }
    const res = await deleteExpense(id);
    if (res.ok) {
      toast.success(pick("تم حذف المصروف", "Expense deleted"));
    } else {
      toast.error(res.error || pick("تعذر حذف المصروف", "Failed to delete"));
    }
  };

  const getCategoryInfo = (id: string) =>
    EXPENSE_CATEGORIES.find((c) => c.id === id) || EXPENSE_CATEGORIES[EXPENSE_CATEGORIES.length - 1]!;

  return (
    <div className="space-y-5">
      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-rose-200/80 bg-rose-50/60 dark:bg-rose-950/20 p-4">
          <div className="flex items-center justify-between text-xs font-bold text-rose-700 dark:text-rose-300">
            <span>{pick("إجمالي مصاريف اليوم", "Day Expenses Total")}</span>
            <Wallet className="w-4 h-4" />
          </div>
          <div className="mt-1.5 font-mono text-xl font-black text-rose-800 dark:text-rose-200">
            {fmt(kpis.totalActive)} <span className="text-xs">{pick("ج.م", "EGP")}</span>
          </div>
        </div>

        <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/60 dark:bg-emerald-950/20 p-4">
          <div className="flex items-center justify-between text-xs font-bold text-emerald-700 dark:text-emerald-300">
            <span>{pick("مصاريف معتمدة", "Approved")}</span>
            <CheckCircle2 className="w-4 h-4" />
          </div>
          <div className="mt-1.5 font-mono text-xl font-black text-emerald-800 dark:text-emerald-200">
            {fmt(kpis.totalApproved)} <span className="text-xs">{pick("ج.م", "EGP")}</span>
          </div>
        </div>

        <div className="rounded-2xl border border-amber-200/80 bg-amber-50/60 dark:bg-amber-950/20 p-4">
          <div className="flex items-center justify-between text-xs font-bold text-amber-700 dark:text-amber-300">
            <span>{pick("قيد اعتماد الإدارة", "Pending Approval")}</span>
            <Clock className="w-4 h-4" />
          </div>
          <div className="mt-1.5 font-mono text-xl font-black text-amber-800 dark:text-amber-200">
            {fmt(kpis.totalPending)}{" "}
            <span className="text-xs">({kpis.pendingCount})</span>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-card p-4">
          <div className="flex items-center justify-between text-xs font-bold text-muted-foreground">
            <span>{pick("مرفوضة", "Rejected")}</span>
            <XCircle className="w-4 h-4" />
          </div>
          <div className="mt-1.5 font-mono text-xl font-black text-foreground">
            {fmt(kpis.totalRejected)} <span className="text-xs">{pick("ج.م", "EGP")}</span>
          </div>
        </div>
      </div>

      {/* Add Expense Form */}
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-border bg-card p-4 sm:p-5 shadow-xs space-y-4"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="size-8 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
              <Plus className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-black text-foreground">
                {pick("تسجيل مصروف جديد للفرع", "Log New Branch Expense")}
              </h3>
              <p className="text-[11px] text-muted-foreground">
                {pick(
                  `الفرع: ${branchNameAr} — يُرسل للاعتماد في لوحة الأدمن ويُخصم تلقائياً من تقفيل اليوم`,
                  `Branch: ${branchNameEn} — sent for Admin approval & integrated into Daily Closing`
                )}
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label className="block text-[11px] font-bold text-muted-foreground mb-1">
              {pick("بند المصروف", "Category")}
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs font-bold outline-none focus:ring-2 focus:ring-primary/25"
            >
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.icon} {pick(c.ar, c.en)}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <label className="block text-[11px] font-bold text-muted-foreground mb-1">
              {pick("البيان / وصف المصروف *", "Description *")}
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={pick("مثال: شراء منظفات / فاتورة كهرباء / صيانة تكييف...", "e.g., Cleaning supplies / electricity bill...")}
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs font-bold outline-none focus:ring-2 focus:ring-primary/25"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-muted-foreground mb-1">
              {pick("المبلغ (ج.م) *", "Amount (EGP) *")}
            </label>
            <input
              type="number"
              min="0.01"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs font-mono font-black outline-none focus:ring-2 focus:ring-primary/25"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-muted-foreground mb-1">
              {pick("تاريخ يوم العمل", "Business Date")}
            </label>
            <input
              type="date"
              value={businessDate}
              onChange={(e) => setBusinessDate(e.target.value)}
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs font-mono font-bold outline-none focus:ring-2 focus:ring-primary/25"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
          <div className="lg:col-span-1">
            <label className="block text-[11px] font-bold text-muted-foreground mb-1">
              {pick("مصدر الصرف", "Payment Source")}
            </label>
            <select
              value={paymentSource}
              onChange={(e) => setPaymentSource(e.target.value as BranchExpensePaymentSource)}
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs font-bold outline-none focus:ring-2 focus:ring-primary/25"
            >
              {PAYMENT_SOURCES.map((s) => (
                <option key={s.id} value={s.id}>
                  {pick(s.ar, s.en)}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <label className="block text-[11px] font-bold text-muted-foreground mb-1">
              {pick("ملاحظات إضافية (اختياري)", "Notes (optional)")}
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={pick("رقم الفاتورة أو تفاصيل إضافية...", "Receipt number or extra details...")}
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs font-semibold outline-none focus:ring-2 focus:ring-primary/25"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-xl bg-primary px-4 py-2.5 text-xs font-black text-primary-foreground shadow-sm hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer transition"
          >
            <Plus className="w-4 h-4" />
            <span>{saving ? pick("جاري الحفظ...", "Saving...") : pick("إرسال المصروف للاعتماد", "Submit Expense")}</span>
          </button>
        </div>
      </form>

      {/* Expenses Table */}
      <div className="rounded-2xl border border-border bg-card shadow-xs overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3 bg-muted/20">
          <div className="flex items-center gap-2">
            <Receipt className="w-4 h-4 text-primary" />
            <h3 className="text-sm font-black">{pick("سجل مصاريف الفرع", "Branch Expenses Log")}</h3>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="rounded-lg border border-border bg-background px-2.5 py-1 text-xs font-mono font-bold"
            />
            {dateFilter && (
              <button
                type="button"
                onClick={() => setDateFilter("")}
                className="rounded-lg border border-border bg-background px-2 py-1 text-[11px] font-bold text-muted-foreground hover:text-foreground cursor-pointer"
              >
                {pick("كل الأيام", "All Dates")}
              </button>
            )}
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="rounded-lg border border-border bg-background px-2.5 py-1 text-xs font-bold"
            >
              <option value="all">{pick("كل الحالات", "All Status")}</option>
              <option value="pending">{pick("قيد المراجعة", "Pending")}</option>
              <option value="approved">{pick("معتمد", "Approved")}</option>
              <option value="rejected">{pick("مرفوض", "Rejected")}</option>
            </select>
            <button
              type="button"
              onClick={refresh}
              className="rounded-lg border border-border bg-background p-1.5 hover:bg-muted cursor-pointer"
              title={pick("تحديث", "Refresh")}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-muted/30 border-b border-border text-muted-foreground font-bold">
              <tr>
                <th className="p-3 text-start">{pick("التاريخ", "Date")}</th>
                <th className="p-3 text-start">{pick("البند", "Category")}</th>
                <th className="p-3 text-start">{pick("البيان", "Description")}</th>
                <th className="p-3 text-center">{pick("المبلغ", "Amount")}</th>
                <th className="p-3 text-center">{pick("الحالة", "Status")}</th>
                <th className="p-3 text-center">{pick("إجراء", "Action")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {branchExpenses.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-muted-foreground font-bold">
                    {pick("لا توجد مصاريف مسجلة في هذه الفترة", "No expenses found for this period")}
                  </td>
                </tr>
              ) : (
                branchExpenses.map((exp) => {
                  const cat = getCategoryInfo(exp.category);
                  return (
                    <tr key={exp.id} className="hover:bg-muted/30">
                      <td className="p-3 font-mono font-bold whitespace-nowrap">{exp.businessDate}</td>
                      <td className="p-3 whitespace-nowrap font-bold">
                        {cat.icon} {pick(cat.ar, cat.en)}
                      </td>
                      <td className="p-3">
                        <div className="font-bold text-foreground">{exp.title}</div>
                        {exp.notes && (
                          <div className="text-[11px] text-muted-foreground">{exp.notes}</div>
                        )}
                        {exp.rejectionReason && (
                          <div className="text-[11px] text-rose-600 font-bold">
                            {pick("سبب الرفض:", "Rejection reason:")} {exp.rejectionReason}
                          </div>
                        )}
                      </td>
                      <td className="p-3 text-center font-mono font-black text-rose-700 dark:text-rose-300 whitespace-nowrap">
                        {fmt(exp.amount)} {pick("ج.م", "EGP")}
                      </td>
                      <td className="p-3 text-center whitespace-nowrap">
                        {exp.status === "approved" ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 px-2.5 py-0.5 text-[11px] font-black">
                            <CheckCircle2 className="w-3 h-3" />
                            {pick("معتمد", "Approved")}
                          </span>
                        ) : exp.status === "rejected" ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30 px-2.5 py-0.5 text-[11px] font-black">
                            <XCircle className="w-3 h-3" />
                            {pick("مرفوض", "Rejected")}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30 px-2.5 py-0.5 text-[11px] font-black">
                            <Clock className="w-3 h-3" />
                            {pick("قيد الاعتماد", "Pending")}
                          </span>
                        )}
                      </td>
                      <td className="p-3 text-center">
                        {exp.status === "pending" && (
                          <button
                            type="button"
                            onClick={() => handleDelete(exp.id)}
                            className="rounded-lg p-1.5 text-muted-foreground hover:text-destructive hover:bg-destructive/10 cursor-pointer"
                            title={pick("حذف", "Delete")}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
