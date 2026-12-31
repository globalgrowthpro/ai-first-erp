import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  Activity,
  Calendar,
  ChevronDown,
  ChevronUp,
  Clock,
  FileSpreadsheet,
  Lock,
  RefreshCw,
  Search,
  User,
  Users,
} from "lucide-react";
import * as XLSX from "xlsx";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import { useAuthStore } from "@/lib/auth-store";
import { useInventoryStore } from "@/lib/inventory-store";
import { BRANCH_NAMES_MAP } from "@/lib/pos-orders-store";
import { safeDownloadWorkbook } from "@/lib/excel-utils";
import { Btn, PageHeader, Panel } from "@/components/kit";

export const Route = createFileRoute("/activity-logs")({
  head: () => ({
    meta: [
      { title: "Activity Logs — AI-First ERP" },
      {
        name: "description",
        content:
          "Daily system activity logs capturing admins, managers, accountants, and staff grouped by date and user name.",
      },
    ],
  }),
  component: ActivityLogsPage,
});

type ActivityCategory = "audit" | "shift" | "expense" | "hours";

interface UnifiedActivityEvent {
  id: string;
  actor: string;
  action: string;
  category: ActivityCategory;
  entity: string;
  entityId: string;
  details: string;
  source: string;
  timestamp: string;
  cairoDate: string; // YYYY-MM-DD
  cairoTime: string; // HH:MM:SS
  repeatCount?: number;
}

const CAIRO_YMD_FMT = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Africa/Cairo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const CAIRO_HMS_FMT = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Africa/Cairo",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
});

function toCairoParts(iso?: string | null): { date: string; time: string } {
  if (!iso) return { date: "unknown", time: "00:00:00" };
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { date: "unknown", time: "00:00:00" };
  let time = CAIRO_HMS_FMT.format(d);
  if (time.startsWith("24:")) time = "00:" + time.slice(3);
  return { date: CAIRO_YMD_FMT.format(d), time };
}

function humanizeAction(action: string, isAr: boolean): string {
  const map: Record<string, { ar: string; en: string }> = {
    SYNC_SYSTEM_ROLES: { ar: "مزامنة أدوار وصلاحيات النظام", en: "Sync System Roles" },
    UPDATE_ROLES: { ar: "تحديث الأدوار والصلاحيات", en: "Updated Roles" },
    SHIFT_CLOSING_APPROVED: { ar: "اعتماد تقفيل وردية", en: "Shift Closing Approved" },
    DAILY_CLOSING_APPROVED: { ar: "اعتماد تقفيل اليومية", en: "Daily Closing Approved" },
    OPENING_CASH_APPROVED: { ar: "اعتماد عهدة افتتاحية", en: "Opening Cash Approved" },
    EXPENSE_CREATED: { ar: "تسجيل مصروف فرع", en: "Branch Expense Added" },
    EXPENSE_APPROVED: { ar: "اعتماد مصروف فرع", en: "Branch Expense Approved" },
    EXPENSE_REJECTED: { ar: "رفض مصروف فرع", en: "Branch Expense Rejected" },
    OPERATING_HOURS_UPDATED: { ar: "تعديل مواعيد العمل", en: "Operating Hours Updated" },
    SHIFT_CLOSED: { ar: "إغلاق وردية كاشير", en: "Cashier Shift Closed" },
    SHIFT_OPENED: { ar: "فتح وردية كاشير", en: "Cashier Shift Opened" },
    CREATE: { ar: "إنشاء سجل", en: "Created" },
    UPDATE: { ar: "تعديل بيانات", en: "Updated" },
    DELETE: { ar: "حذف سجل", en: "Deleted" },
  };
  const key = String(action || "").toUpperCase();
  if (map[key]) return isAr ? map[key]!.ar : map[key]!.en;
  if (key.includes("CLOSE") && key.includes("SHIFT")) return isAr ? "إغلاق وردية كاشير" : "Shift Closed";
  if (key.includes("OPEN") && key.includes("SHIFT")) return isAr ? "فتح وردية كاشير" : "Shift Opened";
  if (key.includes("APPROV")) return isAr ? "اعتماد" : "Approved";
  if (key.includes("REJECT")) return isAr ? "رفض" : "Rejected";
  if (key.includes("LOGIN")) return isAr ? "تسجيل دخول" : "Login";
  return action.replace(/_/g, " ");
}

function summarizePayload(
  payload: any,
  resolveBranch: (code?: string) => string,
  isAr: boolean
): string {
  if (!payload) return "";
  if (typeof payload === "string") return payload.slice(0, 140);
  try {
    if (Array.isArray(payload.roles)) {
      return isAr
        ? `مزامنة وتحديث ${payload.roles.length} دور وصلاحية في النظام`
        : `Synced ${payload.roles.length} system roles & permissions`;
    }
    if (Array.isArray(payload.pages) || Array.isArray(payload.allowed_pages)) {
      const len = (payload.pages || payload.allowed_pages).length;
      return isAr ? `تحديث ${len} صلاحية صفحة` : `Updated ${len} page permissions`;
    }
    const parts: string[] = [];
    const bKey = payload.branch_id || payload.branchId;
    if (bKey) {
      parts.push(`${isAr ? "الفرع" : "Branch"}: ${resolveBranch(String(bKey))}`);
    }
    if (Array.isArray(payload.shiftIds) || Array.isArray(payload.shift_ids)) {
      const len = (payload.shiftIds || payload.shift_ids).length;
      parts.push(`${isAr ? "عدد الورديات" : "Shifts"}: ${len}`);
    }
    if (payload.status) {
      const s = String(payload.status).toLowerCase();
      const sLabel =
        s === "surplus"
          ? isAr ? "زيادة بالدرج" : "Surplus"
          : s === "shortage" || s === "deficit"
            ? isAr ? "عجز بالدرج" : "Shortage"
            : s === "balanced" || s === "exact"
              ? isAr ? "مطابق تماماً" : "Balanced"
              : payload.status;
      parts.push(String(sLabel));
    }
    if (payload.variance !== undefined && payload.variance !== null) {
      const v = Number(payload.variance);
      if (!Number.isNaN(v)) {
        parts.push(`${isAr ? "الفرق" : "Diff"}: ${v.toLocaleString("en-US", { maximumFractionDigits: 2 })} ${isAr ? "ج.م" : "EGP"}`);
      }
    }
    if (payload.total_sales !== undefined && payload.total_sales !== null) {
      parts.push(`${isAr ? "المبيعات" : "Sales"}: ${Number(payload.total_sales).toLocaleString("en-US", { maximumFractionDigits: 2 })} ${isAr ? "ج.م" : "EGP"}`);
    }
    if (payload.amount !== undefined && payload.amount !== null) {
      parts.push(`${isAr ? "المبلغ" : "Amount"}: ${Number(payload.amount).toLocaleString("en-US", { maximumFractionDigits: 2 })} ${isAr ? "ج.م" : "EGP"}`);
    }
    if (payload.cashier_name) {
      parts.push(`${isAr ? "الكاشير" : "Cashier"}: ${payload.cashier_name}`);
    }
    const closedRaw = payload.closed_at || payload.closedAt;
    if (closedRaw) {
      const ct = toCairoParts(String(closedRaw));
      parts.push(`${isAr ? "وقت الإغلاق" : "Closed"}: ${ct.time}`);
    }
    const approvedRaw = payload.approved_at || payload.approvedAt;
    if (approvedRaw) {
      const at = toCairoParts(String(approvedRaw));
      parts.push(`${isAr ? "وقت الاعتماد" : "Approved"}: ${at.time}`);
    }
    if (parts.length > 0) return parts.join(" · ");

    return Object.entries(payload)
      .filter(([, v]) => v !== null && v !== undefined && v !== "")
      .slice(0, 3)
      .map(([k, v]) => {
        if (Array.isArray(v)) return `${k}: (${v.length})`;
        if (typeof v === "object") return `${k}: {...}`;
        return `${k}: ${String(v)}`;
      })
      .join(" · ")
      .slice(0, 140);
  } catch {
    return "";
  }
}

function ActivityLogsPage() {
  const { pick, n, lang } = useI18n();
  const isAr = lang === "ar";
  const { currentUser } = useAuthStore();
  const { branches } = useInventoryStore();
  const isAdmin = String(currentUser?.role || "").toLowerCase() === "admin";

  const resolveBranchName = useCallback(
    (raw?: string) => {
      if (!raw) return "";
      const low = raw.toLowerCase();
      const live = branches.find(
        (b) => b.id.toLowerCase() === low || (b.code && b.code.toLowerCase() === low)
      );
      if (live) return pick(live.name.ar, live.name.en);
      const mapped = BRANCH_NAMES_MAP[raw] || BRANCH_NAMES_MAP[low];
      return mapped ? pick(mapped.ar, mapped.en) : raw;
    },
    [branches, pick]
  );

  const [events, setEvents] = useState<UnifiedActivityEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [actorFilter, setActorFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState<"all" | ActivityCategory>("all");
  const [datePreset, setDatePreset] = useState<"today" | "week" | "month" | "all">("week");
  const [dateFrom, setDateFrom] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 7);
    return CAIRO_YMD_FMT.format(d);
  });
  const [dateTo, setDateTo] = useState(() => CAIRO_YMD_FMT.format(new Date()));
  const [collapsedDates, setCollapsedDates] = useState<Record<string, boolean>>({});

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    try {
      const sb = supabase as any;
      const [auditRes, shiftRes, expRes, hoursRes, profilesRes] = await Promise.allSettled([
        sb
          .from("audit_log")
          .select("id, actor_id, actor_user_id, actor_name, action, entity, entity_id, source, payload, created_at")
          .order("created_at", { ascending: false })
          .limit(500),
        sb
          .from("pos_shifts")
          .select("id, branch_id, cashier_name, status, opened_at, closed_at, approved_by, approved_at, opening_approved_by, opening_approved_at")
          .order("opened_at", { ascending: false })
          .limit(200),
        sb
          .from("branch_expenses")
          .select("id, branch_id, title, amount, status, created_by_name, approved_by_name, created_at, approved_at")
          .order("created_at", { ascending: false })
          .limit(200),
        sb
          .from("pos_operating_hours")
          .select("id, branch_id, opens_at, closes_at, updated_by, updated_at, reason")
          .order("updated_at", { ascending: false })
          .limit(100),
        sb
          .from("profiles")
          .select("id, full_name_ar, full_name_en, email"),
      ]);

      const profileNameMap = new Map<string, string>();
      if (profilesRes.status === "fulfilled" && Array.isArray(profilesRes.value?.data)) {
        for (const p of profilesRes.value.data) {
          const label = isAr
            ? (p.full_name_ar || p.full_name_en || p.email || "")
            : (p.full_name_en || p.full_name_ar || p.email || "");
          if (p.id && label) profileNameMap.set(String(p.id), String(label).trim());
        }
      }

      const unified: UnifiedActivityEvent[] = [];

      if (auditRes.status === "fulfilled" && Array.isArray(auditRes.value?.data)) {
        for (const a of auditRes.value.data) {
          const { date, time } = toCairoParts(a.created_at);
          const uidKey = String(a.actor_user_id || a.actor_id || "").trim();
          const profileLabel = uidKey ? profileNameMap.get(uidKey) : undefined;
          const rawActor = String(a.actor_name || "").trim();
          const isGeneric = !rawActor || rawActor.toLowerCase() === "system admin" || rawActor.toLowerCase() === "system";
          const resolvedActor = (isGeneric && profileLabel) ? profileLabel : (profileLabel || rawActor || "System / نظام");
          unified.push({
            id: `audit-${a.id}`,
            actor: resolvedActor,
            action: String(a.action || "EVENT"),
            category: "audit",
            entity: String(a.entity || "system"),
            entityId: String(a.entity_id || ""),
            details: summarizePayload(a.payload, resolveBranchName, isAr),
            source: String(a.source || "erp"),
            timestamp: a.created_at,
            cairoDate: date,
            cairoTime: time,
          });
        }
      }

      if (shiftRes.status === "fulfilled" && Array.isArray(shiftRes.value?.data)) {
        for (const s of shiftRes.value.data) {
          if (s.approved_by && s.approved_at) {
            const { date, time } = toCairoParts(s.approved_at);
            unified.push({
              id: `shift-approve-${s.id}`,
              actor: String(s.approved_by).trim(),
              action: "SHIFT_CLOSING_APPROVED",
              category: "shift",
              entity: "pos_shifts",
              entityId: String(s.branch_id || ""),
              details: `${pick("اعتماد تقفيل وردية", "Approved shift closing")} (${s.cashier_name || ""})`,
              source: "pos_shifts",
              timestamp: s.approved_at,
              cairoDate: date,
              cairoTime: time,
            });
          }
          if (s.opening_approved_by && s.opening_approved_at) {
            const { date, time } = toCairoParts(s.opening_approved_at);
            unified.push({
              id: `shift-open-approve-${s.id}`,
              actor: String(s.opening_approved_by).trim(),
              action: "OPENING_CASH_APPROVED",
              category: "shift",
              entity: "pos_shifts",
              entityId: String(s.branch_id || ""),
              details: `${pick("اعتماد عهدة افتتاحية", "Approved opening cash")} (${s.cashier_name || ""})`,
              source: "pos_shifts",
              timestamp: s.opening_approved_at,
              cairoDate: date,
              cairoTime: time,
            });
          }
        }
      }

      if (expRes.status === "fulfilled" && Array.isArray(expRes.value?.data)) {
        for (const e of expRes.value.data) {
          if (e.created_by_name && e.created_at) {
            const { date, time } = toCairoParts(e.created_at);
            unified.push({
              id: `exp-create-${e.id}`,
              actor: String(e.created_by_name).trim(),
              action: "EXPENSE_CREATED",
              category: "expense",
              entity: "branch_expenses",
              entityId: String(e.branch_id || ""),
              details: `${e.title || ""} · ${Number(e.amount || 0).toLocaleString()} EGP`,
              source: "branch_expenses",
              timestamp: e.created_at,
              cairoDate: date,
              cairoTime: time,
            });
          }
          if (e.approved_by_name && e.approved_at) {
            const { date, time } = toCairoParts(e.approved_at);
            unified.push({
              id: `exp-approve-${e.id}`,
              actor: String(e.approved_by_name).trim(),
              action: e.status === "rejected" ? "EXPENSE_REJECTED" : "EXPENSE_APPROVED",
              category: "expense",
              entity: "branch_expenses",
              entityId: String(e.branch_id || ""),
              details: `${e.title || ""} · ${Number(e.amount || 0).toLocaleString()} EGP`,
              source: "branch_expenses",
              timestamp: e.approved_at,
              cairoDate: date,
              cairoTime: time,
            });
          }
        }
      }

      if (hoursRes.status === "fulfilled" && Array.isArray(hoursRes.value?.data)) {
        for (const h of hoursRes.value.data) {
          if (h.updated_by && h.updated_at) {
            const { date, time } = toCairoParts(h.updated_at);
            unified.push({
              id: `hours-upd-${h.id}`,
              actor: String(h.updated_by).trim(),
              action: "OPERATING_HOURS_UPDATED",
              category: "hours",
              entity: "pos_operating_hours",
              entityId: String(h.branch_id || "default"),
              details: `${String(h.opens_at || "").slice(0, 5)} → ${String(h.closes_at || "").slice(0, 5)}${h.reason ? ` (${h.reason})` : ""}`,
              source: "settings",
              timestamp: h.updated_at,
              cairoDate: date,
              cairoTime: time,
            });
          }
        }
      }

      unified.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

      // Collapse identical rapid-fire duplicate logs (same actor + action + entityId + same minute)
      const deduped: UnifiedActivityEvent[] = [];
      const seenKey = new Map<string, UnifiedActivityEvent>();
      for (const ev of unified) {
        const minuteKey = `${ev.actor}|${ev.action}|${ev.entityId}|${ev.cairoDate}|${ev.cairoTime.slice(0, 5)}`;
        const existing = seenKey.get(minuteKey);
        if (existing) {
          existing.repeatCount = (existing.repeatCount || 1) + 1;
        } else {
          const item = { ...ev, repeatCount: 1 };
          seenKey.set(minuteKey, item);
          deduped.push(item);
        }
      }
      setEvents(deduped);
    } finally {
      setLoading(false);
    }
  }, [pick, resolveBranchName, isAr]);

  useEffect(() => {
    void fetchLogs();
  }, [fetchLogs]);

  const applyPreset = (preset: "today" | "week" | "month" | "all") => {
    setDatePreset(preset);
    const now = new Date();
    const today = CAIRO_YMD_FMT.format(now);
    if (preset === "all") {
      setDateFrom("");
      setDateTo("");
    } else if (preset === "today") {
      setDateFrom(today);
      setDateTo(today);
    } else if (preset === "week") {
      const w = new Date();
      w.setDate(w.getDate() - 7);
      setDateFrom(CAIRO_YMD_FMT.format(w));
      setDateTo(today);
    } else {
      const m = new Date();
      m.setDate(m.getDate() - 30);
      setDateFrom(CAIRO_YMD_FMT.format(m));
      setDateTo(today);
    }
  };

  const uniqueActors = useMemo(() => {
    const set = new Set<string>();
    for (const e of events) set.add(e.actor);
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [events]);

  const filteredEvents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return events.filter((e) => {
      if (categoryFilter !== "all" && e.category !== categoryFilter) return false;
      if (actorFilter !== "all" && e.actor !== actorFilter) return false;
      if (dateFrom && e.cairoDate < dateFrom) return false;
      if (dateTo && e.cairoDate > dateTo) return false;
      if (q) {
        const hay = `${e.actor} ${e.action} ${e.entity} ${e.entityId} ${e.details}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [events, categoryFilter, actorFilter, dateFrom, dateTo, search]);

  // Group by Date -> Actor Name
  const groupedByDateAndName = useMemo(() => {
    const dateMap = new Map<string, Map<string, UnifiedActivityEvent[]>>();
    for (const ev of filteredEvents) {
      if (!dateMap.has(ev.cairoDate)) dateMap.set(ev.cairoDate, new Map());
      const actorMap = dateMap.get(ev.cairoDate)!;
      if (!actorMap.has(ev.actor)) actorMap.set(ev.actor, []);
      actorMap.get(ev.actor)!.push(ev);
    }
    return Array.from(dateMap.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([date, actorMap]) => {
        const actors = Array.from(actorMap.entries())
          .sort((a, b) => b[1].length - a[1].length)
          .map(([actor, items]) => ({ actor, items }));
        const totalForDate = actors.reduce((s, a) => s + a.items.length, 0);
        return { date, actors, totalForDate };
      });
  }, [filteredEvents]);

  const todayStr = CAIRO_YMD_FMT.format(new Date());
  const todayCount = filteredEvents.filter((e) => e.cairoDate === todayStr).length;
  const activeActorsCount = new Set(filteredEvents.map((e) => e.actor)).size;

  const handleExportExcel = () => {
    const rows = filteredEvents.map((e, i) => ({
      "م": i + 1,
      "التاريخ (القاهرة)": e.cairoDate,
      "الوقت (القاهرة)": e.cairoTime,
      "الاسم / المستخدم": e.actor,
      "الإجراء": e.action,
      "القسم": e.category,
      "الكيان": e.entity,
      "المعرف / الفرع": e.entityId,
      "التفاصيل": e.details,
    }));
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(rows);
    ws["!cols"] = [
      { wch: 5 },
      { wch: 13 },
      { wch: 11 },
      { wch: 26 },
      { wch: 24 },
      { wch: 10 },
      { wch: 18 },
      { wch: 16 },
      { wch: 42 },
    ];
    XLSX.utils.book_append_sheet(wb, ws, "سجل_الأنشطة");
    safeDownloadWorkbook(wb, `activity_logs_${todayStr}.xlsx`);
  };

  if (!isAdmin) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-amber-200 bg-amber-50/70 p-10 text-center">
        <Lock className="mb-3 h-8 w-8 text-amber-700" />
        <h3 className="text-base font-bold text-amber-900">
          {pick("صلاحية مقيدة للأدمن العام فقط", "Restricted to System Admin Only")}
        </h3>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={pick("سجل أنشطة المديرين والأدمن (مجمّع يومياً)", "Daily Activity Logs (Grouped by Date & Name)")}
        subtitle={pick(
          "تتبع يومي لكل حركات الأدمن ومديري الفروع والمحاسبين والموظفين مجمّعاً حسب التاريخ والاسم",
          "Track daily actions across admins, branch managers, accountants, and staff grouped by date and user"
        )}
        actions={
          <div className="flex items-center gap-2">
            <Btn variant="outline" size="sm" onClick={handleExportExcel} className="gap-1.5 rounded-xl">
              <FileSpreadsheet className="size-3.5 text-emerald-600" />
              <span>{pick("تصدير Excel", "Export Excel")}</span>
            </Btn>
            <Btn variant="outline" size="sm" onClick={() => fetchLogs()} className="gap-1.5 rounded-xl">
              <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
              <span>{pick("تحديث", "Refresh")}</span>
            </Btn>
          </div>
        }
      />

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-border/80 bg-card p-4">
          <div className="flex items-center gap-2 text-xs font-bold text-muted-foreground">
            <Activity className="size-4 text-primary" />
            <span>{pick("إجمالي الحركات", "Total Activities")}</span>
          </div>
          <p className="mt-2 font-mono text-2xl font-black text-foreground">{n(filteredEvents.length)}</p>
        </div>
        <div className="rounded-2xl border border-emerald-500/25 bg-card p-4">
          <div className="flex items-center gap-2 text-xs font-bold text-emerald-700 dark:text-emerald-400">
            <Clock className="size-4" />
            <span>{pick("حركات اليوم", "Today's Actions")}</span>
          </div>
          <p className="mt-2 font-mono text-2xl font-black text-foreground">{n(todayCount)}</p>
        </div>
        <div className="rounded-2xl border border-blue-500/25 bg-card p-4">
          <div className="flex items-center gap-2 text-xs font-bold text-blue-700 dark:text-blue-400">
            <Users className="size-4" />
            <span>{pick("عدد المستخدمين النشطين", "Active Users")}</span>
          </div>
          <p className="mt-2 font-mono text-2xl font-black text-foreground">{n(activeActorsCount)}</p>
        </div>
        <div className="rounded-2xl border border-violet-500/25 bg-card p-4">
          <div className="flex items-center gap-2 text-xs font-bold text-violet-700 dark:text-violet-400">
            <Calendar className="size-4" />
            <span>{pick("عدد الأيام المسجلة", "Days Covered")}</span>
          </div>
          <p className="mt-2 font-mono text-2xl font-black text-foreground">{n(groupedByDateAndName.length)}</p>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="surface-panel rounded-2xl border border-border/80 p-4 space-y-3">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="relative flex-1 max-w-sm">
            <Search className="size-3.5 absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={pick("بحث بالاسم، الإجراء، الفرع، التفاصيل...", "Search name, action, branch...")}
              className="w-full rounded-xl border border-border bg-background ps-9 pe-3 py-2 text-xs focus:border-primary focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              value={actorFilter}
              onChange={(e) => setActorFilter(e.target.value)}
              className="rounded-xl border border-border bg-background px-3 py-2 text-xs font-bold"
            >
              <option value="all">{pick("كل المستخدمين", "All Users")}</option>
              {uniqueActors.map((a) => (
                <option key={a} value={a}>{a}</option>
              ))}
            </select>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as any)}
              className="rounded-xl border border-border bg-background px-3 py-2 text-xs font-bold"
            >
              <option value="all">{pick("كل الأنشطة", "All Categories")}</option>
              <option value="audit">{pick("تدقيق النظام", "System Audit")}</option>
              <option value="shift">{pick("تقفيل واعتماد الورديات", "Shift Approvals")}</option>
              <option value="expense">{pick("مصاريف الفروع", "Branch Expenses")}</option>
              <option value="hours">{pick("مواعيد فتح وإغلاق الفروع", "Operating Hours")}</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border/60 text-xs">
          {[
            { id: "today", label: pick("اليوم", "Today") },
            { id: "week", label: pick("آخر 7 أيام", "Last 7 Days") },
            { id: "month", label: pick("آخر 30 يوم", "Last 30 Days") },
            { id: "all", label: pick("كل الفترات", "All Time") },
          ].map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => applyPreset(p.id as any)}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-bold border transition cursor-pointer ${
                datePreset === p.id
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-background border-border text-muted-foreground hover:text-foreground"
              }`}
            >
              {p.label}
            </button>
          ))}

          <div className="flex items-center gap-1.5 rounded-xl border border-border bg-background px-2 py-1 ms-auto">
            <Calendar className="size-3 text-primary" />
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="bg-transparent text-xs font-mono font-bold focus:outline-none"
            />
            <span>➔</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="bg-transparent text-xs font-mono font-bold focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Grouped Timeline: Date -> User Name -> Actions */}
      {groupedByDateAndName.length === 0 ? (
        <Panel title={pick("النتائج", "Results")}>
          <div className="py-10 text-center text-xs text-muted-foreground">
            {loading ? pick("جاري تحميل السجلات...", "Loading logs...") : pick("لا توجد حركات مسجلة في هذه الفترة", "No activities found in this range")}
          </div>
        </Panel>
      ) : (
        <div className="space-y-4">
          {groupedByDateAndName.map((dayGroup) => {
            const isCollapsed = Boolean(collapsedDates[dayGroup.date]);
            return (
              <div key={dayGroup.date} className="surface-panel rounded-2xl border border-border/80 overflow-hidden shadow-xs">
                <button
                  type="button"
                  onClick={() =>
                    setCollapsedDates((prev) => ({ ...prev, [dayGroup.date]: !prev[dayGroup.date] }))
                  }
                  className="w-full flex items-center justify-between gap-3 bg-muted/50 px-5 py-3.5 text-start hover:bg-muted/80 transition cursor-pointer"
                >
                  <div className="flex items-center gap-2.5">
                    <Calendar className="size-4 text-primary" />
                    <span className="font-mono text-sm font-black text-foreground">{dayGroup.date}</span>
                    {dayGroup.date === todayStr && (
                      <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-400">
                        {pick("اليوم", "Today")}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-3 text-xs font-bold text-muted-foreground">
                    <span>{dayGroup.actors.length} {pick("مستخدم", "users")}</span>
                    <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-primary font-mono">
                      {dayGroup.totalForDate} {pick("حركة", "actions")}
                    </span>
                    {isCollapsed ? <ChevronDown className="size-4" /> : <ChevronUp className="size-4" />}
                  </div>
                </button>

                {!isCollapsed && (
                  <div className="divide-y divide-border/60 p-4 space-y-4">
                    {dayGroup.actors.map((actorGroup) => (
                      <div key={actorGroup.actor} className="pt-3 first:pt-0 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
                              <User className="size-3.5" />
                            </span>
                            <span className="text-xs font-black text-foreground">{actorGroup.actor}</span>
                          </div>
                          <span className="text-[11px] font-mono font-bold text-muted-foreground">
                            {actorGroup.items.length} {pick("حركة", "actions")}
                          </span>
                        </div>

                        <div className="space-y-1.5 ps-9">
                          {actorGroup.items.map((ev) => (
                            <div
                              key={ev.id}
                              className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 rounded-xl border border-border/60 bg-background/60 px-3 py-2 text-xs"
                            >
                              <div className="flex flex-wrap items-center gap-2 min-w-0">
                                <span
                                  className={`rounded-md px-2 py-0.5 text-[10px] font-bold shrink-0 ${
                                    ev.category === "shift"
                                      ? "bg-blue-500/15 text-blue-700 dark:text-blue-300"
                                      : ev.category === "expense"
                                        ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                        : ev.category === "hours"
                                          ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                                          : "bg-slate-500/15 text-slate-700 dark:text-slate-300"
                                  }`}
                                >
                                  {humanizeAction(ev.action, isAr)}
                                </span>
                                {(ev.repeatCount || 1) > 1 && (
                                  <span className="rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-mono font-black text-amber-700 dark:text-amber-400 shrink-0">
                                    ×{ev.repeatCount}
                                  </span>
                                )}
                                {ev.entityId && ev.entityId !== "roles_v1" && !/^[0-9a-f-]{32,}$/i.test(ev.entityId) && (
                                  <span className="font-mono text-[10px] text-muted-foreground">
                                    {resolveBranchName(ev.entityId)}
                                  </span>
                                )}
                                <span className="text-foreground font-medium truncate">{ev.details || ev.entity}</span>
                              </div>
                              <span className="font-mono text-[11px] font-bold text-muted-foreground shrink-0" dir="ltr">
                                {ev.cairoTime}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
