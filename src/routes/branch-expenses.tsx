import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  CheckCircle2,
  Clock,
  RefreshCw,
  Search,
  Trash2,
  Wallet,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { useI18n } from "@/lib/i18n";
import { useAuthStore } from "@/lib/auth-store";
import { useInventoryStore } from "@/lib/inventory-store";
import {
  EXPENSE_CATEGORIES,
  PAYMENT_SOURCES,
  useBranchExpensesStore,
  type BranchExpense,
} from "@/lib/branch-expenses-store";

export const Route = createFileRoute("/branch-expenses")({
  head: () => ({
    meta: [
      { title: "مصاريف الفروع والاعتمادات — Hafez ERP" },
      {
        name: "description",
        content: "مراجعة واعتماد أو رفض مصاريف الفروع اليومية وربطها بتقفيل اليومية.",
      },
    ],
  }),
  component: BranchExpensesAdminPage,
});

function BranchExpensesAdminPage() {
  const { pick } = useI18n();
  const { currentUser } = useAuthStore();
  const { branches = [] } = useInventoryStore();
  const { expenses, loading, refresh, approveExpense, rejectExpense, deleteExpense } =
    useBranchExpensesStore();

  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "approved" | "rejected">("pending");
  const [branchFilter, setBranchFilter] = useState<string>("all");
  const [dateFilter, setDateFilter] = useState<string>("");
  const [search, setSearch] = useState<string>("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const actorName = pick(currentUser.name.ar, currentUser.name.en);
  const isAdmin = currentUser.role === "admin";

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return expenses.filter((e) => {
      if (statusFilter !== "all" && e.status !== statusFilter) return false;
      if (branchFilter !== "all") {
        const bf = branchFilter.toLowerCase();
        const match =
          e.branchId.toLowerCase() === bf ||
          e.branchNameAr.toLowerCase().includes(bf) ||
          e.branchNameEn.toLowerCase().includes(bf);
        if (!match) return false;
      }
      if (dateFilter && e.businessDate !== dateFilter) return false;
      if (!q) return true;
      return (
        e.title.toLowerCase().includes(q) ||
        e.branchNameAr.toLowerCase().includes(q) ||
        (e.createdByName || "").toLowerCase().includes(q) ||
        (e.notes || "").toLowerCase().includes(q)
      );
    });
  }, [expenses, statusFilter, branchFilter, dateFilter, search]);

  const kpis = useMemo(() => {
    const pending = expenses.filter((e) => e.status === "pending");
    const approved = expenses.filter((e) => e.status === "approved");
    const rejected = expenses.filter((e) => e.status === "rejected");
    return {
      pendingCount: pending.length,
      pendingSum: pending.reduce((s, e) => s + e.amount, 0),
      approvedSum: approved.reduce((s, e) => s + e.amount, 0),
      rejectedSum: rejected.reduce((s, e) => s + e.amount, 0),
      totalActiveSum: pending.reduce((s, e) => s + e.amount, 0) + approved.reduce((s, e) => s + e.amount, 0),
    };
  }, [expenses]);

  const fmt = (n: number) =>
    n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const handleApprove = async (exp: BranchExpense) => {
    setBusyId(exp.id);
    try {
      const res = await approveExpense(exp.id, actorName);
      if (res.ok) {
        toast.success(
          pick(`تم اعتماد مصروف "${exp.title}" (${fmt(exp.amount)} ج.م)`, `Approved "${exp.title}"`)
        );
      } else {
        toast.error(res.error || pick("تعذر اعتماد المصروف", "Failed to approve"));
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (exp: BranchExpense) => {
    const reason =
      typeof window !== "undefined"
        ? window.prompt(pick("اكتب سبب رفض المصروف:", "Enter rejection reason:"))
        : "";
    if (reason === null) return;
    setBusyId(exp.id);
    try {
      const res = await rejectExpense(exp.id, actorName, reason || "غير معتمد");
      if (res.ok) {
        toast.success(pick(`تم رفض مصروف "${exp.title}"`, `Rejected "${exp.title}"`));
      } else {
        toast.error(res.error || pick("تعذر رفض المصروف", "Failed to reject"));
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (exp: BranchExpense) => {
    if (
      typeof window !== "undefined" &&
      !window.confirm(pick(`حذف مصروف "${exp.title}"؟`, `Delete "${exp.title}"?`))
    ) {
      return;
    }
    setBusyId(exp.id);
    try {
      const res = await deleteExpense(exp.id);
      if (res.ok) toast.success(pick("تم حذف المصروف", "Expense deleted"));
      else toast.error(res.error || pick("تعذر الحذف", "Failed to delete"));
    } finally {
      setBusyId(null);
    }
  };

  const getCategoryInfo = (id: string) =>
    EXPENSE_CATEGORIES.find((c) => c.id === id) || EXPENSE_CATEGORIES[EXPENSE_CATEGORIES.length - 1]!;
  const getSourceLabel = (id: string) => {
    const found = PAYMENT_SOURCES.find((s) => s.id === id);
    return found ? pick(found.ar, found.en) : id;
  };

  return (
    <div className="space-y-5 pb-10">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-5 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="size-11 rounded-2xl bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center border border-rose-500/25">
            <Wallet className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-lg font-black text-foreground">
              {pick("مصاريف الفروع والاعتمادات", "Branch Expenses & Approvals")}
            </h1>
            <p className="text-xs text-muted-foreground">
              {pick(
                "مراجعة واعتماد المصاريف اليومية المرفوعة من مديري الفروع والمربوطة بتقفيل اليومية",
                "Review and approve daily branch expenses linked to Daily Closing"
              )}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={refresh}
          className="inline-flex items-center gap-2 rounded-xl border border-border bg-background px-4 py-2 text-xs font-bold hover:bg-muted cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>{pick("تحديث", "Refresh")}</span>
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-amber-300/60 bg-amber-50/70 dark:bg-amber-950/20 p-4">
          <div className="text-xs font-bold text-amber-800 dark:text-amber-300 flex items-center justify-between">
            <span>{pick("بانتظار الاعتماد", "Pending Approval")}</span>
            <Clock className="w-4 h-4" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-black text-amber-900 dark:text-amber-200">
            {fmt(kpis.pendingSum)} <span className="text-xs">({kpis.pendingCount})</span>
          </div>
        </div>

        <div className="rounded-2xl border border-emerald-300/60 bg-emerald-50/70 dark:bg-emerald-950/20 p-4">
          <div className="text-xs font-bold text-emerald-800 dark:text-emerald-300 flex items-center justify-between">
            <span>{pick("مصاريف معتمدة", "Approved")}</span>
            <CheckCircle2 className="w-4 h-4" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-black text-emerald-900 dark:text-emerald-200">
            {fmt(kpis.approvedSum)} <span className="text-xs">{pick("ج.م", "EGP")}</span>
          </div>
        </div>

        <div className="rounded-2xl border border-rose-300/60 bg-rose-50/70 dark:bg-rose-950/20 p-4">
          <div className="text-xs font-bold text-rose-800 dark:text-rose-300 flex items-center justify-between">
            <span>{pick("إجمالي الفعلي (معتمد + معلق)", "Total Active")}</span>
            <Wallet className="w-4 h-4" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-black text-rose-900 dark:text-rose-200">
            {fmt(kpis.totalActiveSum)} <span className="text-xs">{pick("ج.م", "EGP")}</span>
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-4">
          <div className="text-xs font-bold text-muted-foreground flex items-center justify-between">
            <span>{pick("مرفوضة", "Rejected")}</span>
            <XCircle className="w-4 h-4" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-black text-foreground">
            {fmt(kpis.rejectedSum)} <span className="text-xs">{pick("ج.م", "EGP")}</span>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-border bg-card p-3 shadow-xs">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-muted-foreground absolute start-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={pick("بحث بالبيان أو الفرع أو اسم المدير...", "Search description, branch, or manager...")}
            className="w-full rounded-xl border border-border bg-background ps-8 pe-3 py-2 text-xs font-bold outline-none focus:ring-2 focus:ring-primary/25"
          />
        </div>
        <select
          value={branchFilter}
          onChange={(e) => setBranchFilter(e.target.value)}
          className="rounded-xl border border-border bg-background px-3 py-2 text-xs font-bold"
        >
          <option value="all">{pick("كل الفروع", "All Branches")}</option>
          {branches.map((b: any) => (
            <option key={b.id} value={b.code || b.id}>
              {pick(b.name?.ar || b.code, b.name?.en || b.code)}
            </option>
          ))}
        </select>
        <input
          type="date"
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
          className="rounded-xl border border-border bg-background px-3 py-2 text-xs font-mono font-bold"
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as any)}
          className="rounded-xl border border-border bg-background px-3 py-2 text-xs font-bold"
        >
          <option value="pending">{pick("بانتظار الاعتماد", "Pending")}</option>
          <option value="approved">{pick("معتمد", "Approved")}</option>
          <option value="rejected">{pick("مرفوض", "Rejected")}</option>
          <option value="all">{pick("كل الحالات", "All Status")}</option>
        </select>
      </div>

      {/* Table */}
      <div className="rounded-2xl border border-border bg-card shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-muted/40 border-b border-border font-black text-muted-foreground">
              <tr>
                <th className="p-3 text-start">{pick("التاريخ", "Date")}</th>
                <th className="p-3 text-start">{pick("الفرع", "Branch")}</th>
                <th className="p-3 text-start">{pick("البند", "Category")}</th>
                <th className="p-3 text-start">{pick("البيان / المصدر", "Description / Source")}</th>
                <th className="p-3 text-center">{pick("المبلغ", "Amount")}</th>
                <th className="p-3 text-center">{pick("بواسطة", "Submitted By")}</th>
                <th className="p-3 text-center">{pick("الحالة", "Status")}</th>
                <th className="p-3 text-center">{pick("الإجراء", "Actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-8 text-center text-muted-foreground font-bold">
                    {pick("لا توجد مصاريف مطابقة للتصفية الحالية", "No expenses matching filters")}
                  </td>
                </tr>
              ) : (
                filtered.map((exp) => {
                  const cat = getCategoryInfo(exp.category);
                  const busy = busyId === exp.id;
                  return (
                    <tr key={exp.id} className="hover:bg-muted/30">
                      <td className="p-3 font-mono font-bold whitespace-nowrap">{exp.businessDate}</td>
                      <td className="p-3 font-bold whitespace-nowrap">
                        {pick(exp.branchNameAr, exp.branchNameEn)}
                      </td>
                      <td className="p-3 whitespace-nowrap font-bold">
                        {cat.icon} {pick(cat.ar, cat.en)}
                      </td>
                      <td className="p-3">
                        <div className="font-bold text-foreground">{exp.title}</div>
                        <div className="text-[11px] text-muted-foreground">
                          {getSourceLabel(exp.paymentSource)}
                          {exp.notes ? ` • ${exp.notes}` : ""}
                        </div>
                        {exp.rejectionReason && (
                          <div className="text-[11px] text-rose-600 font-bold">
                            {pick("سبب الرفض:", "Rejected:")} {exp.rejectionReason}
                          </div>
                        )}
                      </td>
                      <td className="p-3 text-center font-mono font-black text-rose-700 dark:text-rose-300 whitespace-nowrap">
                        {fmt(exp.amount)} {pick("ج.م", "EGP")}
                      </td>
                      <td className="p-3 text-center text-muted-foreground font-semibold whitespace-nowrap">
                        {exp.createdByName || "—"}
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
                            {pick("بانتظار الاعتماد", "Pending")}
                          </span>
                        )}
                      </td>
                      <td className="p-3 text-center whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {isAdmin && exp.status === "pending" && (
                            <>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleApprove(exp)}
                                className="rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1 text-[11px] font-black cursor-pointer disabled:opacity-50"
                              >
                                {pick("اعتماد", "Approve")}
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleReject(exp)}
                                className="rounded-lg bg-rose-600 hover:bg-rose-700 text-white px-2.5 py-1 text-[11px] font-black cursor-pointer disabled:opacity-50"
                              >
                                {pick("رفض", "Reject")}
                              </button>
                            </>
                          )}
                          {isAdmin && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleDelete(exp)}
                              className="rounded-lg p-1.5 text-muted-foreground hover:text-destructive hover:bg-destructive/10 cursor-pointer disabled:opacity-50"
                              title={pick("حذف", "Delete")}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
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
