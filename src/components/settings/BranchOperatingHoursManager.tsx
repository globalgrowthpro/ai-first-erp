import { useEffect, useMemo, useState } from "react";
import {
  Clock,
  Lock,
  Save,
  Search,
  CheckCircle2,
  XCircle,
  RefreshCw,
  ShieldCheck,
  Building2,
} from "lucide-react";
import { toast } from "sonner";
import { useI18n } from "@/lib/i18n";
import { useAuthStore } from "@/lib/auth-store";
import { useInventoryStore } from "@/lib/inventory-store";
import {
  usePosBusinessDayStore,
  checkOperatingHoursStatus,
  canManageBranchOperatingHours,
  timeToMinutes,
  formatTime12h,
  DEFAULT_OPERATING_WINDOW,
} from "@/lib/pos-business-day-store";

interface BranchDraft {
  opensAt: string;
  closesAt: string;
  allowOvertimeSales: boolean;
  timezone: string;
  reason: string;
}

function durationHours(openStr: string, closeStr: string): number {
  const o = timeToMinutes(openStr);
  const c = timeToMinutes(closeStr);
  const diff = c <= o ? 24 * 60 - o + c : c - o;
  return Math.round((diff / 60) * 10) / 10;
}

export function BranchOperatingHoursManager() {
  const { lang } = useI18n();
  const isAr = lang === "ar";
  const pick = (ar: string, en: string) => (isAr ? ar : en);
  const { currentUser } = useAuthStore();
  const hasAccess = canManageBranchOperatingHours(currentUser);

  const { branches } = useInventoryStore();
  const { operatingHours, loading, refresh, saveOperatingHours } = usePosBusinessDayStore("all");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "open" | "closed" | "custom">("all");
  const [drafts, setDrafts] = useState<Record<string, BranchDraft>>({});
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);

  const actorName =
    typeof currentUser?.name === "string"
      ? currentUser.name
      : currentUser?.name
        ? pick(currentUser.name.ar, currentUser.name.en)
        : "IT Manager";

  // Build lookup: latest effective schedule per branch_id key
  const scheduleByBranch = useMemo(() => {
    const map = new Map<string, (typeof operatingHours)[number]>();
    for (const row of operatingHours) {
      if (!map.has(row.branchId)) {
        map.set(row.branchId, row);
      }
    }
    return map;
  }, [operatingHours]);

  const defaultSched = scheduleByBranch.get("default");

  // Unified rows: Default company row + all live branches
  const rows = useMemo(() => {
    const list: Array<{
      key: string;
      code: string;
      nameAr: string;
      nameEn: string;
      isDefault: boolean;
      hasCustom: boolean;
      effective: {
        opensAt: string;
        closesAt: string;
        timezone: string;
        allowOvertimeSales: boolean;
        updatedBy?: string | undefined;
        updatedAt?: string | undefined;
        reason?: string | undefined;
      };
    }> = [];

    list.push({
      key: "default",
      code: "DEFAULT",
      nameAr: "الجدول الافتراضي للشركة (كل الفروع غير المخصصة)",
      nameEn: "Company Default Schedule (Unassigned Branches)",
      isDefault: true,
      hasCustom: Boolean(defaultSched),
      effective: {
        opensAt: (defaultSched?.opensAt || DEFAULT_OPERATING_WINDOW.opensAt).slice(0, 5),
        closesAt: (defaultSched?.closesAt || DEFAULT_OPERATING_WINDOW.closesAt).slice(0, 5),
        timezone: defaultSched?.timezone || DEFAULT_OPERATING_WINDOW.timezone,
        allowOvertimeSales: Boolean(defaultSched?.allowOvertimeSales),
        updatedBy: defaultSched?.updatedBy,
        updatedAt: defaultSched?.updatedAt,
        reason: defaultSched?.reason,
      },
    });

    for (const b of branches) {
      const key = (b.code || b.id).toLowerCase();
      const custom = scheduleByBranch.get(key) || scheduleByBranch.get(b.id);
      const source = custom || defaultSched;
      list.push({
        key,
        code: b.code || b.id,
        nameAr: b.name.ar,
        nameEn: b.name.en,
        isDefault: false,
        hasCustom: Boolean(custom),
        effective: {
          opensAt: (source?.opensAt || DEFAULT_OPERATING_WINDOW.opensAt).slice(0, 5),
          closesAt: (source?.closesAt || DEFAULT_OPERATING_WINDOW.closesAt).slice(0, 5),
          timezone: source?.timezone || DEFAULT_OPERATING_WINDOW.timezone,
          allowOvertimeSales: Boolean(source?.allowOvertimeSales),
          updatedBy: custom?.updatedBy,
          updatedAt: custom?.updatedAt,
          reason: custom?.reason,
        },
      });
    }

    return list;
  }, [branches, scheduleByBranch, defaultSched]);

  // Initialize drafts whenever rows load
  useEffect(() => {
    setDrafts((prev) => {
      const next = { ...prev };
      for (const r of rows) {
        if (!next[r.key]) {
          next[r.key] = {
            opensAt: r.effective.opensAt,
            closesAt: r.effective.closesAt,
            allowOvertimeSales: r.effective.allowOvertimeSales,
            timezone: r.effective.timezone,
            reason: r.effective.reason || "",
          };
        }
      }
      return next;
    });
  }, [rows]);

  const updateDraft = (key: string, patch: Partial<BranchDraft>) => {
    setDrafts((prev) => ({
      ...prev,
      [key]: {
        opensAt: prev[key]?.opensAt || "10:00",
        closesAt: prev[key]?.closesAt || "03:00",
        allowOvertimeSales: prev[key]?.allowOvertimeSales || false,
        timezone: prev[key]?.timezone || "Africa/Cairo",
        reason: prev[key]?.reason || "",
        ...patch,
      },
    }));
  };

  const handleSaveRow = async (key: string) => {
    const draft = drafts[key];
    if (!draft) return;
    if (draft.opensAt === draft.closesAt) {
      toast.error(
        pick("لا يمكن أن يكون وقت الفتح مطابقاً لوقت الإغلاق", "Opening and closing times cannot be identical")
      );
      return;
    }
    setSavingKey(key);
    try {
      const res = await saveOperatingHours({
        branchId: key,
        opensAt: draft.opensAt,
        closesAt: draft.closesAt,
        timezone: draft.timezone,
        allowOvertimeSales: draft.allowOvertimeSales,
        updatedBy: actorName,
        reason: draft.reason || pick("تحديث من مدير IT", "Updated by IT Manager"),
      });
      if (res.ok) {
        toast.success(
          pick(`تم حفظ مواعيد العمل للفرع (${key}) بنجاح`, `Saved operating hours for (${key})`)
        );
      } else {
        toast.error(`${pick("فشل الحفظ", "Failed to save")}: ${res.error || ""}`);
      }
    } finally {
      setSavingKey(null);
    }
  };

  // KPIs
  const kpis = useMemo(() => {
    const branchRows = rows.filter((r) => !r.isDefault);
    let openNow = 0;
    let closedNow = 0;
    let overtimeOn = 0;
    for (const r of branchRows) {
      const st = checkOperatingHoursStatus(r.effective, now);
      if (st.reason === "ok") openNow++;
      else closedNow++;
      if (r.effective.allowOvertimeSales) overtimeOn++;
    }
    return { total: branchRows.length, openNow, closedNow, overtimeOn };
  }, [rows, now]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (q && !`${r.key} ${r.code} ${r.nameAr} ${r.nameEn}`.toLowerCase().includes(q)) return false;
      if (statusFilter === "custom") return r.hasCustom && !r.isDefault;
      if (statusFilter === "open" || statusFilter === "closed") {
        const st = checkOperatingHoursStatus(r.effective, now);
        return statusFilter === "open" ? st.reason === "ok" : st.reason !== "ok";
      }
      return true;
    });
  }, [rows, search, statusFilter, now]);

  if (!hasAccess) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-amber-200 bg-amber-50/70 p-10 text-center">
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
          <Lock className="h-6 w-6" />
        </div>
        <h3 className="text-base font-bold text-amber-900">
          {pick("صلاحية مقيدة لمدير تقنية المعلومات (IT Manager) فقط", "Restricted to IT Manager Only")}
        </h3>
        <p className="mt-1 max-w-md text-xs text-amber-800">
          {pick(
            "إدارة وتعديل مواعيد الفتح والإغلاق لكل الفروع مسموحة حصرياً لمدير الـ IT أو الأدمن العام. مديرو الفروع والكاشير لديهم صلاحية قراءة فقط.",
            "Editing branch opening and closing hours is restricted strictly to the IT Manager (or System Admin). Branch managers and cashiers have read-only access."
          )}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-700 border border-blue-100">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">
              {pick("إدارة مواعيد فتح وإغلاق كل الفروع (IT Manager)", "All Branches Operating Hours (IT Manager)")}
            </h2>
            <p className="text-xs text-slate-500">
              {pick(
                "أي أوردر قبل وقت الفتح أو بعد وقت الإغلاق يُمنع تلقائياً في شاشة الكاشير وقاعدة البيانات.",
                "Orders before opening time or after closing time are automatically blocked in POS and database."
              )}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => refresh()}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          {pick("تحديث", "Refresh")}
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-[11px] font-semibold text-slate-500">{pick("إجمالي الفروع", "Total Branches")}</div>
          <div className="mt-1 text-2xl font-bold text-slate-900">{kpis.total}</div>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
          <div className="text-[11px] font-semibold text-emerald-700">{pick("مفتوحة الآن", "Open Now")}</div>
          <div className="mt-1 text-2xl font-bold text-emerald-800">{kpis.openNow}</div>
        </div>
        <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-4">
          <div className="text-[11px] font-semibold text-rose-700">{pick("مغلقة الآن", "Closed Now")}</div>
          <div className="mt-1 text-2xl font-bold text-rose-800">{kpis.closedNow}</div>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4">
          <div className="text-[11px] font-semibold text-amber-700">{pick("عمل إضافي مفعل", "Overtime Enabled")}</div>
          <div className="mt-1 text-2xl font-bold text-amber-800">{kpis.overtimeOn}</div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-sm">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={pick("ابحث باسم الفرع أو الكود...", "Search branch name or code...")}
            className="w-full rounded-xl border border-slate-200 bg-white py-2 ps-9 pe-3 text-xs focus:border-blue-500 focus:outline-none"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: "all", label: pick("الكل", "All") },
            { id: "open", label: pick("مفتوح الآن", "Open Now") },
            { id: "closed", label: pick("مغلق الآن", "Closed Now") },
            { id: "custom", label: pick("مواعيد مخصصة", "Custom Only") },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id as any)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold border transition ${
                statusFilter === f.id
                  ? "border-blue-600 bg-blue-600 text-white"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Branches Table */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full min-w-[820px] text-start text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
            <tr>
              <th className="px-4 py-3 text-start font-bold">{pick("الفرع", "Branch")}</th>
              <th className="px-4 py-3 text-start font-bold">{pick("الحالة الآن", "Status Now")}</th>
              <th className="px-4 py-3 text-start font-bold">{pick("وقت الفتح", "Opening Time")}</th>
              <th className="px-4 py-3 text-start font-bold">{pick("وقت الإغلاق", "Closing Time")}</th>
              <th className="px-4 py-3 text-start font-bold">{pick("المدة", "Duration")}</th>
              <th className="px-4 py-3 text-start font-bold">{pick("عمل إضافي؟", "Overtime?")}</th>
              <th className="px-4 py-3 text-start font-bold">{pick("حفظ", "Save")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredRows.map((row) => {
              const draft = drafts[row.key] || {
                opensAt: row.effective.opensAt,
                closesAt: row.effective.closesAt,
                allowOvertimeSales: row.effective.allowOvertimeSales,
                timezone: row.effective.timezone,
                reason: row.effective.reason || "",
              };
              const liveStatus = checkOperatingHoursStatus(
                {
                  opensAt: draft.opensAt,
                  closesAt: draft.closesAt,
                  timezone: draft.timezone,
                  allowOvertimeSales: draft.allowOvertimeSales,
                },
                now
              );
              const crossesMidnight = timeToMinutes(draft.closesAt) <= timeToMinutes(draft.opensAt);
              const isDirty =
                draft.opensAt !== row.effective.opensAt ||
                draft.closesAt !== row.effective.closesAt ||
                draft.allowOvertimeSales !== row.effective.allowOvertimeSales;

              return (
                <tr key={row.key} className={row.isDefault ? "bg-blue-50/40" : "hover:bg-slate-50/70"}>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <Building2 className={`h-4 w-4 ${row.isDefault ? "text-blue-600" : "text-slate-400"}`} />
                      <div>
                        <div className="font-bold text-slate-900">{pick(row.nameAr, row.nameEn)}</div>
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                          <span>{row.code}</span>
                          {!row.isDefault && (
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                row.hasCustom
                                  ? "bg-indigo-50 text-indigo-700"
                                  : "bg-slate-100 text-slate-600"
                              }`}
                            >
                              {row.hasCustom ? pick("مخصص", "Custom") : pick("افتراضي", "Default")}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    {liveStatus.reason === "ok" ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-800">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {pick("مفتوح", "Open")}
                      </span>
                    ) : liveStatus.reason === "overtime_allowed" ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-800">
                        <Clock className="h-3.5 w-3.5" />
                        {pick("إضافي مسموح", "Overtime")}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-1 text-[11px] font-bold text-rose-800">
                        <XCircle className="h-3.5 w-3.5" />
                        {liveStatus.reason === "not_started"
                          ? pick("لم يبدأ", "Not Started")
                          : pick("انتهى", "Ended")}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <input
                      type="time"
                      value={draft.opensAt}
                      onChange={(e) => updateDraft(row.key, { opensAt: e.target.value })}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900"
                    />
                    <div className="mt-0.5 text-[10px] text-slate-500">{formatTime12h(draft.opensAt, isAr)}</div>
                  </td>
                  <td className="px-4 py-3">
                    <input
                      type="time"
                      value={draft.closesAt}
                      onChange={(e) => updateDraft(row.key, { closesAt: e.target.value })}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900"
                    />
                    <div className="mt-0.5 flex items-center gap-1 text-[10px] text-slate-500">
                      <span>{formatTime12h(draft.closesAt, isAr)}</span>
                      {crossesMidnight && (
                        <span className="rounded bg-blue-50 px-1 text-blue-700 font-semibold">+1</span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 font-semibold text-slate-700">
                    {durationHours(draft.opensAt, draft.closesAt)} {pick("س", "h")}
                  </td>
                  <td className="px-4 py-3">
                    <label className="inline-flex cursor-pointer items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={draft.allowOvertimeSales}
                        onChange={(e) => updateDraft(row.key, { allowOvertimeSales: e.target.checked })}
                        className="h-4 w-4 rounded border-slate-300 text-blue-600"
                      />
                      <span className="text-[11px] text-slate-600">
                        {draft.allowOvertimeSales ? pick("مسموح", "Allowed") : pick("ممنوع", "Blocked")}
                      </span>
                    </label>
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      disabled={savingKey === row.key}
                      onClick={() => handleSaveRow(row.key)}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                        isDirty
                          ? "bg-emerald-600 text-white hover:bg-emerald-700"
                          : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                      } disabled:opacity-50`}
                    >
                      <Save className="h-3.5 w-3.5" />
                      {savingKey === row.key ? pick("حفظ...", "Saving...") : pick("حفظ", "Save")}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
