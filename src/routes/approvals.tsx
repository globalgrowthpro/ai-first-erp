import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  CheckCircle2,
  XCircle,
  RefreshCw,
  Clock,
  Receipt,
  Wallet,
  CalendarDays,
  Search,
  Banknote,
  Building2,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import { useAuthStore } from "@/lib/auth-store";
import { useBranchExpensesStore } from "@/lib/branch-expenses-store";
import { useHrStore } from "@/lib/hr-store";
import { useInventoryStore } from "@/lib/inventory-store";
import { BRANCH_NAMES_MAP } from "@/lib/pos-orders-store";
import { Btn, PageHeader, Panel } from "@/components/kit";

export const Route = createFileRoute("/approvals")({
  head: () => ({
    meta: [
      { title: "Approvals Center — AI-First ERP" },
      {
        name: "description",
        content:
          "Unified admin approvals inbox for branch expenses, POS daily cash closings & denominations, and HR leave requests.",
      },
    ],
  }),
  component: ApprovalsCenterPage,
});

interface PendingShiftRow {
  id: string;
  branch_id: string;
  cashier_name: string;
  status: string;
  opening_cash: number;
  closing_cash: number | null;
  expected_cash: number | null;
  total_sales: number | null;
  notes: string | null;
  opened_at: string;
  closed_at: string | null;
  approved_by: string | null;
  approved_at: string | null;
}

type ApprovalTab = "all" | "shifts" | "expenses" | "leaves";

function ApprovalsCenterPage() {
  const { pick, money, n } = useI18n();
  const { currentUser } = useAuthStore();
  const { branches } = useInventoryStore();
  const {
    expenses,
    loading: expensesLoading,
    refresh: refreshExpenses,
    approveExpense,
    rejectExpense,
  } = useBranchExpensesStore();
  const { leaves, approveLeaveRequest } = useHrStore();

  const [activeTab, setActiveTab] = useState<ApprovalTab>("all");
  const [search, setSearch] = useState("");
  const [shifts, setShifts] = useState<PendingShiftRow[]>([]);
  const [shiftsLoading, setShiftsLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const actorName =
    typeof currentUser?.name === "string"
      ? currentUser.name
      : currentUser?.name
        ? pick(currentUser.name.ar, currentUser.name.en)
        : "Admin";

  const branchLabel = useCallback(
    (branchId?: string | null) => {
      if (!branchId) return pick("غير محدد", "Unknown");
      const low = branchId.toLowerCase();
      const live = branches.find(
        (b) => b.id.toLowerCase() === low || (b.code && b.code.toLowerCase() === low)
      );
      if (live) return pick(live.name.ar, live.name.en);
      const mapped = BRANCH_NAMES_MAP[branchId] || BRANCH_NAMES_MAP[low];
      return mapped ? pick(mapped.ar, mapped.en) : branchId;
    },
    [branches, pick]
  );

  const fetchShifts = useCallback(async () => {
    setShiftsLoading(true);
    try {
      const sb = supabase as any;
      const { data, error } = await sb
        .from("pos_shifts")
        .select(
          "id, branch_id, cashier_name, status, opening_cash, closing_cash, expected_cash, total_sales, notes, opened_at, closed_at, approved_by, approved_at"
        )
        .order("opened_at", { ascending: false })
        .limit(120);
      if (!error && Array.isArray(data)) {
        // Show shifts awaiting approval (not yet approved)
        const pending = data.filter(
          (s: PendingShiftRow) =>
            !s.approved_at &&
            (s.status === "closed" ||
              s.status === "count_submitted" ||
              (s.notes && s.notes.includes("جرد الفئات")))
        );
        setShifts(pending);
      }
    } catch {
      // ignore
    } finally {
      setShiftsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchShifts();
  }, [fetchShifts]);

  const handleRefreshAll = () => {
    refreshExpenses();
    fetchShifts();
  };

  const pendingExpenses = useMemo(
    () => expenses.filter((e) => e.status === "pending"),
    [expenses]
  );

  const pendingLeaves = useMemo(
    () => (leaves || []).filter((l: any) => l.status === "pending"),
    [leaves]
  );

  const q = search.trim().toLowerCase();

  const filteredShifts = useMemo(() => {
    if (!q) return shifts;
    return shifts.filter((s) =>
      `${s.cashier_name || ""} ${branchLabel(s.branch_id)} ${s.notes || ""}`
        .toLowerCase()
        .includes(q)
    );
  }, [shifts, q, branchLabel]);

  const filteredExpenses = useMemo(() => {
    if (!q) return pendingExpenses;
    return pendingExpenses.filter((e) =>
      `${e.title || ""} ${e.category || ""} ${branchLabel(e.branchId)} ${e.notes || ""}`
        .toLowerCase()
        .includes(q)
    );
  }, [pendingExpenses, q, branchLabel]);

  const filteredLeaves = useMemo(() => {
    if (!q) return pendingLeaves;
    return pendingLeaves.filter((l: any) =>
      `${l.employeeName?.ar || l.employeeName || ""} ${l.type || ""}`.toLowerCase().includes(q)
    );
  }, [pendingLeaves, q]);

  const handleApproveShift = async (s: PendingShiftRow) => {
    setBusyId(`shift-${s.id}`);
    try {
      const sb = supabase as any;
      const nowIso = new Date().toISOString();
      const { error } = await sb
        .from("pos_shifts")
        .update({
          approved_by: actorName,
          approved_at: nowIso,
        })
        .eq("id", s.id);
      if (error) {
        toast.error(pick(`تعذر اعتماد الوردية: ${error.message}`, `Failed to approve shift: ${error.message}`));
        return;
      }
      await sb.from("audit_log").insert({
        action: "DAILY_CLOSING_APPROVED",
        entity_type: "pos_shifts",
        entity_id: s.id,
        details: { branch_id: s.branch_id, cashier_name: s.cashier_name, approved_by: actorName },
      }).catch(() => {});
      setShifts((prev) => prev.filter((item) => item.id !== s.id));
      toast.success(pick("تم اعتماد تقفيل الوردية وجرد الفئات بنجاح", "Shift closing & cash count approved"));
    } finally {
      setBusyId(null);
    }
  };

  const handleApproveExpense = async (id: string) => {
    setBusyId(`exp-${id}`);
    try {
      const res = await approveExpense(id, actorName);
      if (res.ok) toast.success(pick("تم اعتماد المصروف بنجاح", "Expense approved"));
      else toast.error(res.error || pick("تعذر اعتماد المصروف", "Failed to approve expense"));
    } finally {
      setBusyId(null);
    }
  };

  const handleRejectExpense = async (id: string) => {
    setBusyId(`exp-${id}`);
    try {
      const res = await rejectExpense(id, actorName, pick("مرفوض من مركز الاعتمادات", "Rejected from Approvals Center"));
      if (res.ok) toast.success(pick("تم رفض المصروف", "Expense rejected"));
      else toast.error(res.error || pick("تعذر رفض المصروف", "Failed to reject expense"));
    } finally {
      setBusyId(null);
    }
  };

  const totalPending = shifts.length + pendingExpenses.length + pendingLeaves.length;

  return (
    <div className="space-y-6">
      <PageHeader
        title={pick("مركز الاعتمادات والموافقات", "Approvals Center")}
        subtitle={pick(
          "صندوق موحد لمراجعة واعتماد تقفيلات اليومية وجرد الفئات الورقية، مصاريف الفروع، وطلبات الإجازات",
          "Unified admin inbox for POS daily closings & cash denominations, branch expenses, and HR leave requests"
        )}
        actions={
          <Btn variant="outline" size="sm" onClick={handleRefreshAll} className="gap-1.5 rounded-xl">
            <RefreshCw className={`size-3.5 ${expensesLoading || shiftsLoading ? "animate-spin" : ""}`} />
            <span>{pick("تحديث الكل", "Refresh All")}</span>
          </Btn>
        }
      />

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4">
          <div className="flex items-center gap-2 text-xs font-bold text-amber-800 dark:text-amber-300">
            <Clock className="size-4" />
            <span>{pick("إجمالي المعلق", "Total Pending")}</span>
          </div>
          <p className="mt-2 font-mono text-2xl font-black text-foreground">{n(totalPending)}</p>
        </div>
        <div className="rounded-2xl border border-blue-500/25 bg-card p-4">
          <div className="flex items-center gap-2 text-xs font-bold text-blue-700 dark:text-blue-400">
            <Banknote className="size-4" />
            <span>{pick("تقفيلات الورديات وجرد الفئات", "Shift Closings & Cash Counts")}</span>
          </div>
          <p className="mt-2 font-mono text-2xl font-black text-foreground">{n(shifts.length)}</p>
        </div>
        <div className="rounded-2xl border border-emerald-500/25 bg-card p-4">
          <div className="flex items-center gap-2 text-xs font-bold text-emerald-700 dark:text-emerald-400">
            <Receipt className="size-4" />
            <span>{pick("مصاريف الفروع", "Branch Expenses")}</span>
          </div>
          <p className="mt-2 font-mono text-2xl font-black text-foreground">{n(pendingExpenses.length)}</p>
        </div>
        <div className="rounded-2xl border border-violet-500/25 bg-card p-4">
          <div className="flex items-center gap-2 text-xs font-bold text-violet-700 dark:text-violet-400">
            <CalendarDays className="size-4" />
            <span>{pick("طلبات الإجازات", "Leave Requests")}</span>
          </div>
          <p className="mt-2 font-mono text-2xl font-black text-foreground">{n(pendingLeaves.length)}</p>
        </div>
      </div>

      {/* Tabs + Search */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: "all", label: `${pick("الكل", "All")} (${totalPending})` },
            { id: "shifts", label: `${pick("تقفيل اليومية وجرد الفئات", "Cash Closings")} (${shifts.length})` },
            { id: "expenses", label: `${pick("مصاريف الفروع", "Expenses")} (${pendingExpenses.length})` },
            { id: "leaves", label: `${pick("الإجازات", "Leaves")} (${pendingLeaves.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id as ApprovalTab)}
              className={`rounded-xl px-3.5 py-2 text-xs font-bold border transition cursor-pointer ${
                activeTab === t.id
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-card text-muted-foreground border-border hover:text-foreground"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="relative max-w-xs w-full">
          <Search className="size-3.5 absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={pick("بحث بالفرع أو الاسم أو الملاحظات...", "Search branch, name, notes...")}
            className="w-full rounded-xl border border-border bg-card ps-9 pe-3 py-2 text-xs focus:border-primary focus:outline-none"
          />
        </div>
      </div>

      {/* 1. Shift Closings & Cash Denomination Approvals */}
      {(activeTab === "all" || activeTab === "shifts") && (
        <Panel
          title={pick(
            "اعتمادات تقفيل اليومية وجرد الفئات الورقية",
            "Daily Closing & Cash Denomination Approvals"
          )}
          aside={<Banknote className="size-4 text-blue-600" />}
        >
          {filteredShifts.length === 0 ? (
            <div className="py-8 text-center text-xs text-muted-foreground">
              <CheckCircle2 className="mx-auto mb-2 size-7 text-emerald-500 opacity-80" />
              {pick("لا توجد تقفيلات ورديات معلقة للاعتماد", "No shift closings awaiting approval")}
            </div>
          ) : (
            <div className="space-y-3">
              {filteredShifts.map((s) => {
                const expected = Number(s.expected_cash ?? s.total_sales ?? 0);
                const counted = Number(s.closing_cash ?? 0);
                const variance = Math.round((counted - expected) * 100) / 100;
                const hasDenom = Boolean(s.notes && s.notes.includes("جرد الفئات"));
                return (
                  <div
                    key={s.id}
                    className="rounded-2xl border border-border/80 bg-card p-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 rounded-lg bg-blue-500/10 px-2 py-0.5 text-[11px] font-bold text-blue-700 dark:text-blue-400">
                          <Building2 className="size-3" />
                          {branchLabel(s.branch_id)}
                        </span>
                        <span className="text-xs font-black text-foreground">{s.cashier_name || "Cashier"}</span>
                        {hasDenom && (
                          <span className="rounded-md bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-400">
                            {pick("يشمل جرد الفئات الورقية", "Includes Denominations")}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-4 text-[11px] font-mono text-muted-foreground">
                        <span>{pick("الافتتاحي:", "Open:")} <strong className="text-foreground">{money(Number(s.opening_cash || 0))}</strong></span>
                        <span>{pick("المتوقع:", "Expected:")} <strong className="text-foreground">{money(expected)}</strong></span>
                        <span>{pick("المعدود:", "Counted:")} <strong className="text-foreground">{money(counted)}</strong></span>
                        <span className={variance === 0 ? "text-emerald-600 font-bold" : "text-rose-600 font-bold"}>
                          {pick("الفرق:", "Var:")} {money(variance)}
                        </span>
                      </div>
                      {s.notes && (
                        <p className="rounded-xl bg-muted/50 px-3 py-2 text-[11px] text-muted-foreground whitespace-pre-line">
                          {s.notes}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Btn
                        variant="solid"
                        size="sm"
                        disabled={busyId === `shift-${s.id}`}
                        onClick={() => handleApproveShift(s)}
                        className="gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white"
                      >
                        <CheckCircle2 className="size-3.5" />
                        <span>{pick("اعتماد التقفيل", "Approve Closing")}</span>
                      </Btn>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Panel>
      )}

      {/* 2. Branch Expenses Approvals */}
      {(activeTab === "all" || activeTab === "expenses") && (
        <Panel
          title={pick("اعتمادات مصاريف الفروع", "Branch Expense Approvals")}
          aside={<Wallet className="size-4 text-emerald-600" />}
        >
          {filteredExpenses.length === 0 ? (
            <div className="py-8 text-center text-xs text-muted-foreground">
              <CheckCircle2 className="mx-auto mb-2 size-7 text-emerald-500 opacity-80" />
              {pick("لا توجد مصاريف فروع معلقة حالياً", "No pending branch expenses")}
            </div>
          ) : (
            <div className="space-y-3">
              {filteredExpenses.map((e) => (
                <div
                  key={e.id}
                  className="rounded-2xl border border-border/80 bg-card p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/10 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                        <Building2 className="size-3" />
                        {branchLabel(e.branchId)}
                      </span>
                      <span className="text-xs font-black text-foreground">{e.title}</span>
                      <span className="font-mono text-xs font-black text-primary">{money(Number(e.amount || 0))}</span>
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      {e.category} · {e.expenseDate} {e.notes ? `· ${e.notes}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Btn
                      variant="solid"
                      size="sm"
                      disabled={busyId === `exp-${e.id}`}
                      onClick={() => handleApproveExpense(e.id)}
                      className="gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white"
                    >
                      <CheckCircle2 className="size-3.5" />
                      <span>{pick("اعتماد", "Approve")}</span>
                    </Btn>
                    <Btn
                      variant="outline"
                      size="sm"
                      disabled={busyId === `exp-${e.id}`}
                      onClick={() => handleRejectExpense(e.id)}
                      className="gap-1.5 rounded-xl text-rose-600 border-rose-200 hover:bg-rose-50"
                    >
                      <XCircle className="size-3.5" />
                      <span>{pick("رفض", "Reject")}</span>
                    </Btn>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Panel>
      )}

      {/* 3. HR Leave Requests */}
      {(activeTab === "all" || activeTab === "leaves") && (
        <Panel
          title={pick("اعتمادات طلبات الإجازات (HR)", "HR Leave Request Approvals")}
          aside={<CalendarDays className="size-4 text-violet-600" />}
        >
          {filteredLeaves.length === 0 ? (
            <div className="py-8 text-center text-xs text-muted-foreground">
              <CheckCircle2 className="mx-auto mb-2 size-7 text-emerald-500 opacity-80" />
              {pick("لا توجد طلبات إجازة معلقة حالياً", "No pending leave requests")}
            </div>
          ) : (
            <div className="space-y-3">
              {filteredLeaves.map((l: any) => (
                <div
                  key={l.id}
                  className="rounded-2xl border border-border/80 bg-card p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1">
                    <p className="text-xs font-black text-foreground">
                      {typeof l.employeeName === "string"
                        ? l.employeeName
                        : pick(l.employeeName?.ar || "", l.employeeName?.en || "")}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {l.type} · {l.startDate} → {l.endDate}
                    </p>
                  </div>
                  <Btn
                    variant="solid"
                    size="sm"
                    onClick={() => {
                      approveLeaveRequest(l.id, actorName);
                      toast.success(pick("تم اعتماد طلب الإجازة", "Leave request approved"));
                    }}
                    className="gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white"
                  >
                    <CheckCircle2 className="size-3.5" />
                    <span>{pick("اعتماد", "Approve")}</span>
                  </Btn>
                </div>
              ))}
            </div>
          )}
        </Panel>
      )}
    </div>
  );
}
