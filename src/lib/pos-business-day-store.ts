import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";

export interface ShiftTemplate {
  id: string;
  nameAr: string;
  nameEn: string;
  startTime: string; // HH:mm
  endTime: string;   // HH:mm
  isActive: boolean;
  icon?: "sun" | "moon" | undefined;
}

export const DEFAULT_SHIFT_TEMPLATES: ShiftTemplate[] = [
  { id: "morning", nameAr: "الوردية الصباحية", nameEn: "Morning Shift", startTime: "10:00", endTime: "18:00", isActive: true, icon: "sun" },
  { id: "evening", nameAr: "الوردية المسائية", nameEn: "Evening Shift", startTime: "18:00", endTime: "03:00", isActive: true, icon: "moon" },
];

export interface PosOperatingHours {
  id: string;
  branchId: string;
  effectiveFrom: string;
  timezone: string;
  opensAt: string;
  closesAt: string;
  allowOvertimeSales: boolean;
  shiftTemplates: ShiftTemplate[];
  updatedBy?: string | undefined;
  reason?: string | undefined;
  updatedAt?: string | undefined;
}

export interface PosBusinessDay {
  id: string;
  branchId: string;
  businessDate: string;
  scheduleId?: string | undefined;
  timezone: string;
  scheduledStart: string;
  scheduledEnd: string;
  openedAt: string;
  closedAt?: string | undefined;
  openedBy?: string | undefined;
  closedBy?: string | undefined;
  status: "open" | "closing" | "closed";
  notes?: string | undefined;
  closingSnapshot?: Record<string, any> | null | undefined;
}

export function timeToMinutes(hhmm: string): number {
  const [h = 0, m = 0] = String(hhmm || "00:00").split(":").map(Number);
  return h * 60 + m;
}

export interface OperatingScheduleWindow {
  opensAt: string;
  closesAt: string;
  timezone: string;
}

export const DEFAULT_OPERATING_WINDOW: OperatingScheduleWindow = {
  opensAt: "09:00",
  closesAt: "05:00",
  timezone: "Africa/Cairo",
};

export interface OperatingHoursCheckResult {
  allowed: boolean;
  reason: "ok" | "not_started" | "ended" | "overtime_allowed";
  opensAt: string;
  closesAt: string;
  currentTime: string;
  currentTimeWithSeconds: string;
  secondsUntilOpen: number;
  hoursRemaining: string;
  minutesRemaining: string;
  secondsRemaining: string;
  timezone: string;
  messageAr: string;
  messageEn: string;
}

const OPERATING_HOURS_LS_KEY = "wazeer_erp_operating_hours_cache_v1";

export function persistOperatingHoursCache(map: Map<string, OperatingScheduleWindow & { allowOvertimeSales?: boolean }>) {
  if (typeof window === "undefined") return;
  try {
    const obj: Record<string, OperatingScheduleWindow & { allowOvertimeSales?: boolean }> = {};
    for (const [k, v] of map.entries()) obj[k] = v;
    localStorage.setItem(OPERATING_HOURS_LS_KEY, JSON.stringify(obj));
  } catch {}
}

export function loadCachedOperatingHours(
  branchId?: string | null
): (OperatingScheduleWindow & { allowOvertimeSales?: boolean }) | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(OPERATING_HOURS_LS_KEY);
    if (!raw) return null;
    const obj = JSON.parse(raw);
    if (branchId && obj[branchId]) return obj[branchId];
    if (branchId && obj[String(branchId).toLowerCase()]) return obj[String(branchId).toLowerCase()];
    if (obj.default) return obj.default;
  } catch {}
  return null;
}

/**
 * Returns true only for the IT Manager (role "it_manager" or position/action grant)
 * and System Admin ("admin"). Branch managers, cashiers, and all other roles are denied.
 */
export function canManageBranchOperatingHours(
  user?: {
    role?: string | null;
    allowedActions?: string[] | null;
    positionTitle?: string | { ar?: string; en?: string } | null;
  } | null
): boolean {
  if (!user) return false;
  const role = String(user.role || "").toLowerCase();
  if (role === "it_manager" || role === "admin") return true;
  if (Array.isArray(user.allowedActions) && (user.allowedActions.includes("pos.operating_hours.manage") || user.allowedActions.includes("*"))) {
    return true;
  }
  const posRaw =
    typeof user.positionTitle === "string"
      ? user.positionTitle
      : `${user.positionTitle?.ar || ""} ${user.positionTitle?.en || ""}`;
  const posLow = posRaw.toLowerCase();
  if (
    posLow.includes("it manager") ||
    posLow.includes("مدير الـ it") ||
    posLow.includes("مدير it") ||
    posLow.includes("مدير تقنية المعلومات") ||
    posLow.includes("مدير نظم المعلومات")
  ) {
    return true;
  }
  return false;
}

/**
 * Checks whether creating a POS order is currently allowed under the branch's
 * configured operating hours. Blocks orders before opening time ("not_started")
 * and after closing time ("ended") unless allowOvertimeSales is explicitly enabled.
 */
export function checkOperatingHoursStatus(
  schedule?: {
    opensAt?: string | null;
    closesAt?: string | null;
    timezone?: string | null;
    allowOvertimeSales?: boolean | null;
  } | null,
  dateInput: Date | string | number = new Date()
): OperatingHoursCheckResult {
  const opensAt = String(schedule?.opensAt || DEFAULT_OPERATING_WINDOW.opensAt).slice(0, 5);
  const closesAt = String(schedule?.closesAt || DEFAULT_OPERATING_WINDOW.closesAt).slice(0, 5);
  const timezone = String(schedule?.timezone || DEFAULT_OPERATING_WINDOW.timezone);
  const allowOvertime = Boolean(schedule?.allowOvertimeSales);

  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  const hmsFmt = new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
  let currentTimeWithSeconds = hmsFmt.format(d);
  if (currentTimeWithSeconds.startsWith("24:")) currentTimeWithSeconds = `00:${currentTimeWithSeconds.slice(3)}`;
  const [hh = 0, mm = 0, ss = 0] = currentTimeWithSeconds.split(":").map(Number);
  const currentTime = `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;

  const nowSec = hh * 3600 + mm * 60 + ss;
  const openSec = timeToMinutes(opensAt) * 60;
  const closeSec = timeToMinutes(closesAt) * 60;
  const isOvernight = closeSec <= openSec;

  const isOpen = isOvernight
    ? nowSec >= openSec || nowSec < closeSec
    : nowSec >= openSec && nowSec < closeSec;

  // Exact seconds until next opening time
  let secondsUntilOpen = openSec - nowSec;
  if (secondsUntilOpen < 0) secondsUntilOpen += 24 * 3600;
  if (isOpen) secondsUntilOpen = 0;

  const hoursRemaining = String(Math.floor(secondsUntilOpen / 3600)).padStart(2, "0");
  const minutesRemaining = String(Math.floor((secondsUntilOpen % 3600) / 60)).padStart(2, "0");
  const secondsRemaining = String(secondsUntilOpen % 60).padStart(2, "0");

  if (isOpen) {
    return {
      allowed: true,
      reason: "ok",
      opensAt,
      closesAt,
      currentTime,
      currentTimeWithSeconds,
      secondsUntilOpen: 0,
      hoursRemaining: "00",
      minutesRemaining: "00",
      secondsRemaining: "00",
      timezone,
      messageAr: `موعد العمل مفتوح (${opensAt} - ${closesAt})`,
      messageEn: `Operating hours are open (${opensAt} - ${closesAt})`,
    };
  }

  if (allowOvertime) {
    return {
      allowed: true,
      reason: "overtime_allowed",
      opensAt,
      closesAt,
      currentTime,
      currentTimeWithSeconds,
      secondsUntilOpen,
      hoursRemaining,
      minutesRemaining,
      secondsRemaining,
      timezone,
      messageAr: `خارج موعد العمل (${opensAt} - ${closesAt}) ولكن مسموح بالعمل الإضافي`,
      messageEn: `Outside operating hours (${opensAt} - ${closesAt}) but overtime sales are enabled`,
    };
  }

  let reason: "not_started" | "ended";
  if (isOvernight) {
    const gapMid = closeSec + (openSec - closeSec) / 2;
    reason = nowSec < gapMid ? "ended" : "not_started";
  } else {
    reason = nowSec < openSec ? "not_started" : "ended";
  }

  if (reason === "not_started") {
    return {
      allowed: false,
      reason,
      opensAt,
      closesAt,
      currentTime,
      currentTimeWithSeconds,
      secondsUntilOpen,
      hoursRemaining,
      minutesRemaining,
      secondsRemaining,
      timezone,
      messageAr: `الفترة الصباحية لم تبدأ بعد (يبدأ العمل ${opensAt} وينتهي ${closesAt})`,
      messageEn: `Morning shift has not started yet (opens ${opensAt}, closes ${closesAt})`,
    };
  }

  return {
    allowed: false,
    reason,
    opensAt,
    closesAt,
    currentTime,
    currentTimeWithSeconds,
    secondsUntilOpen,
    hoursRemaining,
    minutesRemaining,
    secondsRemaining,
    timezone,
    messageAr: `تم انتهاء موعد العمل (${opensAt} - ${closesAt}) ولا يمكن تسجيل أي أوردر جديد`,
    messageEn: `Operating hours have ended (${opensAt} - ${closesAt}). No more orders can be created.`,
  };
}

const CAIRO_YMD_FMT = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Africa/Cairo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const CAIRO_HM_FMT = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Africa/Cairo",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

export function addDaysYmd(ymd: string, deltaDays: number): string {
  const [y = 2026, m = 1, d = 1] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + deltaDays, 12, 0, 0)).toISOString().slice(0, 10);
}

export function extractCairoYmdHm(raw?: string | number | Date): { ymd: string; hm: string } | null {
  if (!raw) return null;
  try {
    const d = raw instanceof Date ? raw : new Date(raw);
    if (!Number.isNaN(d.getTime())) {
      const ymd = CAIRO_YMD_FMT.format(d);
      const rawHm = CAIRO_HM_FMT.format(d);
      const hm = rawHm.startsWith("24:") ? `00:${rawHm.slice(3)}` : rawHm;
      return { ymd, hm };
    }
  } catch {}
  return null;
}

/**
 * Checks whether a timestamp falls within the unified Africa/Cairo date + time window.
 * Overnight windows (e.g. 09:00 -> 05:00) automatically extend `toDate` to the next calendar day.
 */
export function isWithinBusinessWindow(
  rawDate: string | number | Date | undefined,
  fromDate?: string,
  toDate?: string,
  timeFrom = "09:00",
  timeTo = "05:00"
): boolean {
  const ymdHm = extractCairoYmdHm(rawDate);
  if (!ymdHm) return false;

  if (fromDate || toDate) {
    const orderStamp = `${ymdHm.ymd} ${ymdHm.hm}`;
    const endBase = toDate || fromDate;
    const isOvernight = Boolean(timeFrom && timeTo && timeTo <= timeFrom);
    const endDate = endBase ? (isOvernight ? addDaysYmd(endBase, 1) : endBase) : "";
    if (fromDate) {
      const startStamp = `${fromDate} ${timeFrom || "00:00"}`;
      if (orderStamp < startStamp) return false;
    }
    if (endDate) {
      const endStamp = `${endDate} ${timeTo || "23:59"}`;
      if (orderStamp > endStamp) return false;
    }
    return true;
  }

  if (timeFrom || timeTo) {
    const hm = ymdHm.hm;
    if (timeFrom && timeTo) {
      if (timeFrom <= timeTo) {
        return hm >= timeFrom && hm <= timeTo;
      }
      return hm >= timeFrom || hm <= timeTo;
    }
    if (timeFrom && hm < timeFrom) return false;
    if (timeTo && hm > timeTo) return false;
  }

  return true;
}

export function formatBusinessWindowLabel(
  fromDate: string,
  toDate: string,
  timeFrom: string,
  timeTo: string,
  isAr: boolean
): string {
  const endBase = toDate || fromDate;
  const isOvernight = Boolean(timeFrom && timeTo && timeTo <= timeFrom);
  const endDate = endBase && isOvernight ? addDaysYmd(endBase, 1) : endBase;
  const tFrom = formatTime12h(timeFrom || "09:00", isAr);
  const tTo = formatTime12h(timeTo || "05:00", isAr);
  if (isAr) {
    return `من ${fromDate} (${tFrom}) إلى ${endDate} (${tTo}) · توقيت القاهرة`;
  }
  return `From ${fromDate} (${tFrom}) to ${endDate} (${tTo}) · Africa/Cairo`;
}

// Module-level cache of loaded pos_operating_hours so every report respects live configured hours
const operatingHoursCache = new Map<string, OperatingScheduleWindow>();
const businessDayStoreListeners = new Set<() => void>();

function notifyBusinessDayStoreListeners() {
  for (const fn of businessDayStoreListeners) {
    try {
      fn();
    } catch {}
  }
}

export function getBranchOperatingSchedule(branchId?: string | null): OperatingScheduleWindow {
  if (branchId && operatingHoursCache.has(branchId)) {
    return operatingHoursCache.get(branchId)!;
  }
  if (operatingHoursCache.has("default")) {
    return operatingHoursCache.get("default")!;
  }
  return DEFAULT_OPERATING_WINDOW;
}

/**
 * Computes the Business Date (YYYY-MM-DD) for any timestamp according to the branch's
 * configured operating hours (e.g. 10:00 AM -> 03:00 AM next day in Africa/Cairo).
 * When a schedule crosses midnight (closesAt <= opensAt), any timestamp after midnight
 * and before opensAt (e.g. 00:00–09:59) rolls back to the previous calendar day.
 */
const BIZ_DATE_FORMATTERS = new Map<string, Intl.DateTimeFormat>();
function getBizDateFormatter(timeZone: string): Intl.DateTimeFormat {
  let fmt = BIZ_DATE_FORMATTERS.get(timeZone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
    BIZ_DATE_FORMATTERS.set(timeZone, fmt);
  }
  return fmt;
}

export function getBusinessDateKey(
  dateInput: string | number | Date,
  branchOrSchedule?: string | Partial<OperatingScheduleWindow> | null
): string {
  try {
    // If already a plain YYYY-MM-DD date string (no time component), return as-is
    if (typeof dateInput === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dateInput.trim())) {
      return dateInput.trim();
    }
    const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
    if (Number.isNaN(d.getTime())) return "";

    const schedule: OperatingScheduleWindow =
      typeof branchOrSchedule === "string" || branchOrSchedule == null
        ? getBranchOperatingSchedule(branchOrSchedule)
        : {
            opensAt: branchOrSchedule.opensAt || DEFAULT_OPERATING_WINDOW.opensAt,
            closesAt: branchOrSchedule.closesAt || DEFAULT_OPERATING_WINDOW.closesAt,
            timezone: branchOrSchedule.timezone || DEFAULT_OPERATING_WINDOW.timezone,
          };

    const parts = getBizDateFormatter(schedule.timezone).formatToParts(d);

    const year = Number(parts.find((p) => p.type === "year")?.value ?? "2026");
    const month = Number(parts.find((p) => p.type === "month")?.value ?? "1");
    const day = Number(parts.find((p) => p.type === "day")?.value ?? "1");
    const rawHour = Number(parts.find((p) => p.type === "hour")?.value ?? "0");
    const hour = rawHour === 24 ? 0 : rawHour;
    const minute = Number(parts.find((p) => p.type === "minute")?.value ?? "0");

    const openM = timeToMinutes(schedule.opensAt);
    const closeM = timeToMinutes(schedule.closesAt);
    const isOvernight = closeM <= openM;
    const nowM = hour * 60 + minute;

    const biz = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
    if (isOvernight && nowM < openM) {
      biz.setUTCDate(biz.getUTCDate() - 1);
    }

    return `${biz.getUTCFullYear()}-${String(biz.getUTCMonth() + 1).padStart(2, "0")}-${String(biz.getUTCDate()).padStart(2, "0")}`;
  } catch {
    return "";
  }
}

export function getCurrentBusinessDateKey(branchId?: string | null): string {
  return getBusinessDateKey(new Date(), branchId);
}

export function formatTime12h(hhmm: string, isAr: boolean): string {
  const [hRaw = 0, mRaw = 0] = String(hhmm || "00:00").split(":").map(Number);
  const ampm = hRaw >= 12 ? (isAr ? "م" : "PM") : (isAr ? "ص" : "AM");
  const h12 = hRaw % 12 === 0 ? 12 : hRaw % 12;
  return `${String(h12).padStart(2, "0")}:${String(mRaw).padStart(2, "0")} ${ampm}`;
}

export function computeShiftDurationHours(startTime: string, endTime: string): { hours: number; nextDay: boolean } {
  const s = timeToMinutes(startTime);
  const e = timeToMinutes(endTime);
  const nextDay = e <= s;
  const mins = nextDay ? 24 * 60 - s + e : e - s;
  return { hours: Math.round((mins / 60) * 100) / 100, nextDay };
}

export function validateShiftTemplates(
  opensAt: string,
  closesAt: string,
  shifts: ShiftTemplate[]
): { valid: boolean; noOverlap: boolean; withinDay: boolean; messageAr: string; messageEn: string } {
  const openM = timeToMinutes(opensAt);
  const closeRaw = timeToMinutes(closesAt);
  const closeM = closeRaw <= openM ? closeRaw + 24 * 60 : closeRaw;

  const toRel = (t: string) => {
    const m = timeToMinutes(t);
    return m < openM ? m + 24 * 60 : m;
  };

  const activeShifts = shifts.filter((s) => s.isActive);
  let withinDay = true;
  const intervals: Array<{ start: number; end: number }> = [];

  for (const sh of activeShifts) {
    const sRel = toRel(sh.startTime);
    let eRel = toRel(sh.endTime);
    if (eRel <= sRel) eRel += 24 * 60;
    if (sRel < openM || eRel > closeM) {
      withinDay = false;
    }
    intervals.push({ start: sRel, end: eRel });
  }

  intervals.sort((a, b) => a.start - b.start);
  let noOverlap = true;
  for (let i = 1; i < intervals.length; i++) {
    if (intervals[i]!.start < intervals[i - 1]!.end) {
      noOverlap = false;
      break;
    }
  }

  const valid = withinDay && noOverlap && openM !== closeRaw;
  return {
    valid,
    noOverlap,
    withinDay,
    messageAr: valid ? "الإعدادات صحيحة" : !noOverlap ? "يوجد تداخل بين الورديات" : "بعض الورديات خارج ساعات يوم التشغيل",
    messageEn: valid ? "Configuration is valid" : !noOverlap ? "Overlap detected between shifts" : "Shifts exceed business day hours",
  };
}

export function computeSchedulePreview(
  businessDate: string,
  opensAt: string,
  closesAt: string
): { isOvernight: boolean; durationHours: number; endDate: string } {
  const [oh = 10, om = 0] = opensAt.split(":").map(Number);
  const [ch = 3, cm = 0] = closesAt.split(":").map(Number);
  const openMins = oh * 60 + om;
  const closeMins = ch * 60 + cm;
  const isOvernight = closeMins < openMins;
  const diffMins = isOvernight ? 24 * 60 - openMins + closeMins : closeMins - openMins;
  const d = new Date(`${businessDate}T00:00:00`);
  if (isOvernight) d.setDate(d.getDate() + 1);
  const endDate = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  return {
    isOvernight,
    durationHours: Math.round((diffMins / 60) * 100) / 100,
    endDate,
  };
}

function mapHours(row: any): PosOperatingHours {
  const templates = Array.isArray(row.shift_templates) && row.shift_templates.length > 0
    ? row.shift_templates
    : DEFAULT_SHIFT_TEMPLATES;
  return {
    id: row.id,
    branchId: row.branch_id,
    effectiveFrom: row.effective_from,
    timezone: row.timezone || "Africa/Cairo",
    opensAt: String(row.opens_at || "10:00:00").slice(0, 5),
    closesAt: String(row.closes_at || "03:00:00").slice(0, 5),
    allowOvertimeSales: Boolean(row.allow_overtime_sales),
    shiftTemplates: templates,
    updatedBy: row.updated_by || undefined,
    reason: row.reason || undefined,
    updatedAt: row.updated_at || undefined,
  };
}

function mapBusinessDay(row: any): PosBusinessDay {
  return {
    id: row.id,
    branchId: row.branch_id,
    businessDate: row.business_date,
    scheduleId: row.schedule_id || undefined,
    timezone: row.timezone || "Africa/Cairo",
    scheduledStart: row.scheduled_start,
    scheduledEnd: row.scheduled_end,
    openedAt: row.opened_at,
    closedAt: row.closed_at || undefined,
    openedBy: row.opened_by || undefined,
    closedBy: row.closed_by || undefined,
    status: row.status || "open",
    notes: row.notes || undefined,
    closingSnapshot: row.closing_snapshot || null,
  };
}

export function usePosBusinessDayStore(branchId?: string) {
  const [operatingHours, setOperatingHours] = useState<PosOperatingHours[]>([]);
  const [businessDays, setBusinessDays] = useState<PosBusinessDay[]>([]);
  const [loading, setLoading] = useState(true);
  const [migrationReady, setMigrationReady] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const sb = supabase as any;
      const hoursQuery = sb
        .from("pos_operating_hours")
        .select("*")
        .order("effective_from", { ascending: false })
        .order("updated_at", { ascending: false });
      const daysQuery = sb
        .from("pos_business_days")
        .select("*")
        .order("business_date", { ascending: false })
        .limit(60);

      if (branchId && branchId !== "all") {
        hoursQuery.in("branch_id", [branchId, "default"]);
        daysQuery.eq("branch_id", branchId);
      }

      const [hRes, dRes] = await Promise.all([hoursQuery, daysQuery]);
      if (hRes.error || dRes.error) {
        const msg = String(hRes.error?.message || dRes.error?.message || "");
        if (msg.includes("does not exist") || hRes.error?.code === "PGRST205" || dRes.error?.code === "PGRST205") {
          setMigrationReady(false);
        }
        setLoading(false);
        return;
      }

      setMigrationReady(true);
      const mappedHours: PosOperatingHours[] = Array.isArray(hRes.data) ? hRes.data.map(mapHours) : [];
      // mappedHours is ordered newest-first; only cache the newest schedule per branchId so older seed rows never overwrite newer saves
      const seenBranches = new Set<string>();
      for (const h of mappedHours) {
        if (seenBranches.has(h.branchId)) continue;
        seenBranches.add(h.branchId);
        operatingHoursCache.set(h.branchId, {
          opensAt: h.opensAt,
          closesAt: h.closesAt,
          timezone: h.timezone,
        });
      }
      // Persist latest schedules (including allowOvertimeSales) for Offline POS
      const lsMap = new Map<string, OperatingScheduleWindow & { allowOvertimeSales?: boolean }>();
      for (const h of mappedHours) {
        if (lsMap.has(h.branchId)) continue;
        lsMap.set(h.branchId, {
          opensAt: h.opensAt,
          closesAt: h.closesAt,
          timezone: h.timezone,
          allowOvertimeSales: h.allowOvertimeSales,
        });
      }
      persistOperatingHoursCache(lsMap);
      setOperatingHours(mappedHours);
      setBusinessDays(Array.isArray(dRes.data) ? dRes.data.map(mapBusinessDay) : []);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [branchId]);

  useEffect(() => {
    refresh();
    businessDayStoreListeners.add(refresh);
    const { data: authSub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" || event === "INITIAL_SESSION" || event === "TOKEN_REFRESHED") {
        refresh();
      }
    });
    return () => {
      businessDayStoreListeners.delete(refresh);
      authSub?.subscription?.unsubscribe();
    };
  }, [refresh]);

  const activeBusinessDay =
    businessDays.find(
      (d) => (!branchId || branchId === "all" || d.branchId === branchId) && d.status !== "closed"
    ) || null;

  const activeSchedule =
    operatingHours.find((h) => branchId && h.branchId === branchId) ||
    operatingHours.find((h) => h.branchId === "default") ||
    null;

  const saveOperatingHours = useCallback(
    async (params: {
      branchId: string;
      opensAt: string;
      closesAt: string;
      timezone?: string | undefined;
      effectiveFrom?: string | undefined;
      allowOvertimeSales?: boolean | undefined;
      shiftTemplates?: ShiftTemplate[] | undefined;
      updatedBy?: string | undefined;
      reason?: string | undefined;
    }): Promise<{ ok: boolean; error?: string | undefined }> => {
      if (params.opensAt === params.closesAt) {
        return { ok: false, error: "Opening and closing times cannot be identical" };
      }
      const effective = params.effectiveFrom || getCurrentBusinessDateKey(params.branchId) || new Date().toISOString().slice(0, 10);
      const sb = supabase as any;
      const { data: savedRow, error } = await sb
        .from("pos_operating_hours")
        .upsert(
          {
            branch_id: params.branchId,
            effective_from: effective,
            timezone: params.timezone || "Africa/Cairo",
            opens_at: params.opensAt.length === 5 ? `${params.opensAt}:00` : params.opensAt,
            closes_at: params.closesAt.length === 5 ? `${params.closesAt}:00` : params.closesAt,
            allow_overtime_sales: Boolean(params.allowOvertimeSales),
            shift_templates: params.shiftTemplates || DEFAULT_SHIFT_TEMPLATES,
            updated_by: params.updatedBy || null,
            reason: params.reason || null,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "branch_id,effective_from" }
        )
        .select("*")
        .single();
      if (error) return { ok: false, error: error.message };
      if (!savedRow) {
        return { ok: false, error: "Could not verify saved schedule (please ensure you are signed in)" };
      }
      const mapped = mapHours(savedRow);
      operatingHoursCache.set(mapped.branchId, {
        opensAt: mapped.opensAt,
        closesAt: mapped.closesAt,
        timezone: mapped.timezone,
      });
      setOperatingHours((prev) => [
        mapped,
        ...prev.filter((h) => !(h.branchId === mapped.branchId && h.effectiveFrom === mapped.effectiveFrom)),
      ]);
      await refresh();
      notifyBusinessDayStoreListeners();
      return { ok: true };
    },
    [refresh]
  );

  const openBusinessDay = useCallback(
    async (params: {
      branchId: string;
      businessDate?: string | undefined;
      openedBy?: string | undefined;
      notes?: string | undefined;
    }): Promise<{ ok: boolean; day?: PosBusinessDay | undefined; error?: string | undefined }> => {
      const sb = supabase as any;
      const { data, error } = await sb.rpc("open_pos_business_day", {
        p_branch_id: params.branchId,
        p_business_date: params.businessDate || null,
        p_opened_by: params.openedBy || "",
        p_notes: params.notes || "",
      });
      if (error) return { ok: false, error: error.message };
      await refresh();
      return { ok: true, day: data ? mapBusinessDay(data) : undefined };
    },
    [refresh]
  );

  const closeBusinessDay = useCallback(
    async (params: {
      businessDayId: string;
      closedBy?: string | undefined;
      notes?: string | undefined;
    }): Promise<{ ok: boolean; day?: PosBusinessDay | undefined; error?: string | undefined }> => {
      const sb = supabase as any;
      const { data, error } = await sb.rpc("close_pos_business_day", {
        p_business_day_id: params.businessDayId,
        p_closed_by: params.closedBy || "",
        p_notes: params.notes || "",
      });
      if (error) return { ok: false, error: error.message };
      await refresh();
      return { ok: true, day: data ? mapBusinessDay(data) : undefined };
    },
    [refresh]
  );

  return {
    operatingHours,
    businessDays,
    activeBusinessDay,
    activeSchedule,
    loading,
    migrationReady,
    refresh,
    saveOperatingHours,
    openBusinessDay,
    closeBusinessDay,
  };
}
