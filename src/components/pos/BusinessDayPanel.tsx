import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Banknote,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Clock,
  Edit3,
  Eye,
  FileText,
  Info,
  Layers,
  Lock,
  Moon,
  Plus,
  RotateCcw,
  Save,
  Settings,
  ShoppingBag,
  Sun,
  Trash2,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  CashDenominationCounter,
  computeDenominationSummary,
  emptyDenominationCounts,
  formatDenominationNotesSummary,
  type DenominationCounts,
} from "@/components/pos/CashDenominationCounter";
import {
  expenseMatchesBranch,
  useBranchExpensesStore,
} from "@/lib/branch-expenses-store";
import { useI18n } from "@/lib/i18n";
import { useAuthStore } from "@/lib/auth-store";
import { supabase } from "@/integrations/supabase/client";
import { formatShortShiftId } from "@/lib/utils";
import {
  DEFAULT_SHIFT_TEMPLATES,
  PosBusinessDay,
  ShiftTemplate,
  computeSchedulePreview,
  computeShiftDurationHours,
  formatTime12h,
  getBusinessDateKey,
  isWithinBusinessWindow,
  timeToMinutes,
  usePosBusinessDayStore,
  canManageBranchOperatingHours,
  validateShiftTemplates,
} from "@/lib/pos-business-day-store";

const durH = (s: string, e: string): number => computeShiftDurationHours(s, e).hours;

export interface BusinessDayShiftRecord {
  id: string;
  shiftNumber: string;
  cashierId: string;
  cashierName: string;
  branchId: string;
  openedAt: string;
  closedAt?: string | null | undefined;
  openingCash: number;
  totalSales: number;
  cashSales: number;
  cardSales: number;
  walletSales: number;
  ordersCount: number;
  status: string;
  actualCash?: number | null | undefined;
  variance?: number | null | undefined;
  notes?: string | null | undefined;
  approvedBy?: string | null | undefined;
  approvedAt?: string | null | undefined;
}

export interface BusinessDayOrderRecord {
  id: string;
  orderNumber?: string;
  branchId?: string;
  cashierId?: string;
  cashierName?: string;
  status: string;
  total: number;
  subtotal?: number;
  discountAmount?: number;
  paymentMethod?: string;
  createdAt: string;
}

export interface BusinessDayPanelProps {
  branchId: string;
  branchLabel: string;
  branchOrders: BusinessDayOrderRecord[];
  openShiftsCount: number;
  isAdminMode?: boolean;
  branchShifts?: BusinessDayShiftRecord[];
  onRefreshShifts?: () => void;
}

type PanelView = "operations" | "config" | "reconciliation";
type ConfigTab = "business_day" | "shift_templates" | "summary";
type ReconTab = "cashiers" | "orders" | "summary";

interface ShiftGroupRow {
  key: string;
  template: ShiftTemplate;
  shifts: BusinessDayShiftRecord[];
  orders: BusinessDayOrderRecord[];
  status: "open" | "cashier_closing" | "manager_review" | "closed" | "approved" | "scheduled";
  totalSales: number;
  ordersCount: number;
  cashiersCount: number;
}

function fmtMoney(n: number): string {
  return `EGP ${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function addOneDay(dateStr: string): string {
  const d = new Date(`${dateStr}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

function fmtDateShort(dateStr: string): string {
  try {
    const d = new Date(`${dateStr}T12:00:00Z`);
    return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });
  } catch {
    return dateStr;
  }
}

function deriveShiftGroupStatus(
  shifts: BusinessDayShiftRecord[],
  template: ShiftTemplate
): ShiftGroupRow["status"] {
  if (shifts.length === 0) {
    return "scheduled";
  }
  const statuses = shifts.map((s) => s.status);
  if (statuses.some((s) => s === "open")) return "open";
  if (statuses.some((s) => s === "pending_correction" || s === "cashier_closing")) return "cashier_closing";
  if (statuses.some((s) => s === "closed" || s === "manager_review")) return "manager_review";
  if (statuses.every((s) => s === "approved")) return "approved";
  if (statuses.every((s) => s === "closed" || s === "approved")) return "closed";
  return template.isActive ? "open" : "closed";
}

function shiftMatchesTemplate(
  shift: BusinessDayShiftRecord,
  templates: ShiftTemplate[],
  businessStartTime: string
): string {
  if (templates.length === 0) return "unassigned";
  const openDt = new Date(shift.openedAt);
  const hhmm = `${String(openDt.getHours()).padStart(2, "0")}:${String(openDt.getMinutes()).padStart(2, "0")}`;
  const openMin = timeToMinutes(hhmm);
  const bizStartMin = timeToMinutes(businessStartTime);
  const relOpen = openMin < bizStartMin ? openMin + 1440 : openMin;

  for (const tpl of templates) {
    if (!tpl.isActive) continue;
    const sMin = timeToMinutes(tpl.startTime);
    const eMin = timeToMinutes(tpl.endTime);
    const relS = sMin < bizStartMin ? sMin + 1440 : sMin;
    let relE = eMin < bizStartMin ? eMin + 1440 : eMin;
    if (relE <= relS) relE += 1440;
    if (relOpen >= relS - 60 && relOpen < relE) {
      return tpl.id;
    }
  }
  return templates[0]?.id ?? "unassigned";
}

export function BusinessDayPanel({
  branchId,
  branchLabel,
  branchOrders,
  openShiftsCount,
  isAdminMode = false,
  branchShifts = [],
  onRefreshShifts,
}: BusinessDayPanelProps) {
  const { lang } = useI18n();
  const isAr = lang === "ar";
  const pick = (ar: string, en: string) => (isAr ? ar : en);
  const { currentUser } = useAuthStore();
  const canEditOperatingHours = canManageBranchOperatingHours(currentUser);
  const { expenses: allBranchExpenses } = useBranchExpensesStore();
  const actorName =
    typeof currentUser?.name === "string"
      ? currentUser.name
      : currentUser?.name
        ? pick(currentUser.name.ar, currentUser.name.en)
        : pick("مدير الفرع", "Branch Manager");
  const fmt12 = (t: string) => formatTime12h(t, isAr);

  const {
    businessDays,
    activeBusinessDay,
    activeSchedule,
    loading,
    saveOperatingHours,
    openBusinessDay,
    closeBusinessDay,
  } = usePosBusinessDayStore(branchId);

  const [view, setView] = useState<PanelView>("operations");
  const [configTab, setConfigTab] = useState<ConfigTab>("business_day");
  const [reconTab, setReconTab] = useState<ReconTab>("cashiers");
  const [selectedShiftGroupKey, setSelectedShiftGroupKey] = useState<string | null>(null);
  const [showDailyReportBanner, setShowDailyReportBanner] = useState(false);

  // Config draft state
  const currentHours = activeSchedule;
  const [draftOpen, setDraftOpen] = useState("10:00");
  const [draftClose, setDraftClose] = useState("03:00");
  const [draftTz, setDraftTz] = useState("Africa/Cairo");
  const [draftTemplates, setDraftTemplates] = useState<ShiftTemplate[]>(DEFAULT_SHIFT_TEMPLATES);
  const [editingTplId, setEditingTplId] = useState<string | null>(null);
  const [savingConfig, setSavingConfig] = useState(false);

  // Business day action states
  const [closingNotes, setClosingNotes] = useState("");
  const [processingDay, setProcessingDay] = useState(false);

  // Reconciliation states
  const [managerNotes, setManagerNotes] = useState("");
  const [submittingRecon, setSubmittingRecon] = useState(false);
  const [localShiftOverrides, setLocalShiftOverrides] = useState<
    Record<string, Partial<BusinessDayShiftRecord>>
  >({});

  // Live clock
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (currentHours) {
      setDraftOpen(currentHours.opensAt.slice(0, 5));
      setDraftClose(currentHours.closesAt.slice(0, 5));
      setDraftTz(currentHours.timezone || "Africa/Cairo");
      setDraftTemplates(
        currentHours.shiftTemplates && currentHours.shiftTemplates.length > 0
          ? currentHours.shiftTemplates
          : DEFAULT_SHIFT_TEMPLATES
      );
    }
  }, [currentHours]);

  const effectiveHours = useMemo(
    () => ({
      openingTime: currentHours?.opensAt?.slice(0, 5) ?? draftOpen,
      closingTime: currentHours?.closesAt?.slice(0, 5) ?? draftClose,
      timezone: currentHours?.timezone ?? draftTz,
      shiftTemplates:
        currentHours?.shiftTemplates && currentHours.shiftTemplates.length > 0
          ? currentHours.shiftTemplates
          : draftTemplates,
    }),
    [currentHours, draftOpen, draftClose, draftTz, draftTemplates]
  );

  const activeTemplates = useMemo(
    () => effectiveHours.shiftTemplates.filter((t) => t.isActive),
    [effectiveHours.shiftTemplates]
  );

  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const currentOpenDay: PosBusinessDay | undefined = activeBusinessDay ?? businessDays[0];

  const businessDateStr = currentOpenDay?.businessDate ?? todayIso;
  const crossesMidnight =
    timeToMinutes(effectiveHours.closingTime) <= timeToMinutes(effectiveHours.openingTime);
  const businessEndDateStr = crossesMidnight ? addOneDay(businessDateStr) : businessDateStr;
  const businessDurationHours = durH(
    effectiveHours.openingTime,
    effectiveHours.closingTime
  );

  const mergedShifts = useMemo(
    () =>
      branchShifts.map((s) => ({
        ...s,
        ...(localShiftOverrides[s.id] ?? {}),
      })),
    [branchShifts, localShiftOverrides]
  );

  // Smart active business date: prefer currentOpenDay.businessDate if it has shifts/orders;
  // otherwise use today's Cairo business date so live shifts/sales never drop to 0.00.
  const activeDayDate = useMemo(() => {
    const todayCairo = getBusinessDateKey(new Date());
    const preferred = currentOpenDay?.businessDate || todayCairo;
    const hasShiftOn = (d: string) => mergedShifts.some((s) => getBusinessDateKey(s.openedAt) === d);
    const hasOrderOn = (d: string) => branchOrders.some((o) => getBusinessDateKey(o.createdAt) === d);
    if (hasShiftOn(preferred) || hasOrderOn(preferred)) return preferred;
    if (hasShiftOn(todayCairo) || hasOrderOn(todayCairo)) return todayCairo;
    const latestShift = [...mergedShifts].sort(
      (a, b) => new Date(b.openedAt).getTime() - new Date(a.openedAt).getTime()
    )[0];
    if (latestShift) return getBusinessDateKey(latestShift.openedAt);
    return preferred;
  }, [currentOpenDay?.businessDate, mergedShifts, branchOrders]);

  const effectiveBusinessDate = activeDayDate;

  const [denomCounts, setDenomCounts] = useState<DenominationCounts>(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem(`wazeer_daily_denom_${branchId}_${effectiveBusinessDate}`);
        if (saved) return { ...emptyDenominationCounts(), ...JSON.parse(saved) };
      } catch {}
    }
    return emptyDenominationCounts();
  });

  // Load saved denomination counts from Supabase (audit_log) whenever branch or business date changes,
  // falling back to localStorage only if no cloud count exists yet.
  useEffect(() => {
    let cancelled = false;
    const lsKey = `wazeer_daily_denom_${branchId}_${effectiveBusinessDate}`;

    const applyLocalFallback = () => {
      if (cancelled) return;
      try {
        const saved = typeof window !== "undefined" ? localStorage.getItem(lsKey) : null;
        if (saved) {
          setDenomCounts({ ...emptyDenominationCounts(), ...JSON.parse(saved) });
          return;
        }
      } catch {}
      setDenomCounts(emptyDenominationCounts());
    };

    const loadFromSupabase = async () => {
      try {
        const { data } = await (supabase as any)
          .from("audit_log")
          .select("payload, created_at")
          .eq("action", "DAILY_CLOSING_CASH_DENOMINATIONS")
          .order("created_at", { ascending: false })
          .limit(50);

        if (cancelled) return;
        const rows = Array.isArray(data) ? data : [];
        const matched = rows.find((r: any) => {
          const p = r?.payload;
          if (!p) return false;
          const bMatch =
            String(p.branchId || "").toLowerCase() === String(branchId || "").toLowerCase();
          const dMatch = String(p.businessDate || "") === String(effectiveBusinessDate || "");
          return bMatch && dMatch;
        });

        if (matched?.payload?.denominations) {
          const next = emptyDenominationCounts();
          const denoms = matched.payload.denominations;
          if (Array.isArray(denoms)) {
            for (const item of denoms) {
              const val = item?.value ?? item?.denomination;
              const cnt = Number(item?.count ?? item?.qty ?? 0);
              if (val !== undefined && val in next && !Number.isNaN(cnt)) {
                (next as any)[val] = cnt;
              }
            }
          } else if (typeof denoms === "object") {
            for (const [k, v] of Object.entries(denoms)) {
              const cnt = Number(v);
              if (k in next && !Number.isNaN(cnt)) {
                (next as any)[k] = cnt;
              }
            }
          }
          setDenomCounts(next);
          return;
        }
        applyLocalFallback();
      } catch {
        applyLocalFallback();
      }
    };

    void loadFromSupabase();
    return () => {
      cancelled = true;
    };
  }, [branchId, effectiveBusinessDate]);

  const handleChangeDenomCounts = (next: DenominationCounts) => {
    setDenomCounts(next);
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(`wazeer_daily_denom_${branchId}_${effectiveBusinessDate}`, JSON.stringify(next));
      } catch {}
    }
  };

  // Group live shifts & orders into active shift templates
  const shiftGroups: ShiftGroupRow[] = useMemo(() => {
    const groups = new Map<string, BusinessDayShiftRecord[]>();
    for (const tpl of activeTemplates) {
      groups.set(tpl.id, []);
    }
    for (const s of mergedShifts) {
      const tplId = shiftMatchesTemplate(s, activeTemplates, effectiveHours.openingTime);
      const list = groups.get(tplId) ?? [];
      list.push(s);
      groups.set(tplId, list);
    }

    return activeTemplates.map((tpl) => {
      const shiftsInGroup = (groups.get(tpl.id) ?? []).filter(
        (s) => getBusinessDateKey(s.openedAt) === effectiveBusinessDate
      );
      const cashierIds = new Set(shiftsInGroup.map((s) => s.cashierId));
      const ordersInGroup = branchOrders.filter((o) => {
        if (getBusinessDateKey(o.createdAt) !== effectiveBusinessDate) return false;
        if (shiftsInGroup.length === 0) return false;
        if (o.cashierId && cashierIds.has(o.cashierId)) return true;
        const dt = new Date(o.createdAt);
        const hhmm = `${String(dt.getHours()).padStart(2, "0")}:${String(dt.getMinutes()).padStart(2, "0")}`;
        const min = timeToMinutes(hhmm);
        const sMin = timeToMinutes(tpl.startTime);
        const eMin = timeToMinutes(tpl.endTime);
        if (eMin <= sMin) return min >= sMin || min <= eMin;
        return min >= sMin && min <= eMin;
      });

      const validOrders = ordersInGroup.filter((o) => o.status !== "cancelled");
      const salesFromShifts = shiftsInGroup.reduce((acc, s) => acc + (s.totalSales || 0), 0);
      const salesFromOrders = validOrders.reduce((acc, o) => acc + (o.total || 0), 0);
      const ordersFromShifts = shiftsInGroup.reduce((acc, s) => acc + (s.ordersCount || 0), 0);

      return {
        key: tpl.id,
        template: tpl,
        shifts: shiftsInGroup,
        orders: ordersInGroup,
        status: deriveShiftGroupStatus(shiftsInGroup, tpl),
        totalSales: salesFromShifts > 0 ? salesFromShifts : salesFromOrders,
        ordersCount: ordersFromShifts > 0 ? ordersFromShifts : validOrders.length,
        cashiersCount: shiftsInGroup.length,
      };
    });
  }, [activeTemplates, mergedShifts, branchOrders, effectiveBusinessDate, effectiveHours.openingTime, effectiveHours.closingTime]);

  const totalsSummary = useMemo(() => {
    const totalSales = shiftGroups.reduce((acc, g) => acc + g.totalSales, 0);
    const totalOrders = shiftGroups.reduce((acc, g) => acc + g.ordersCount, 0);
    const totalCashiers = shiftGroups.reduce((acc, g) => acc + g.cashiersCount, 0);
    return {
      totalSales,
      totalOrders,
      totalCashiers,
      totalShifts: shiftGroups.length,
    };
  }, [shiftGroups]);

  const selectedGroup = useMemo(
    () => shiftGroups.find((g) => g.key === selectedShiftGroupKey) ?? shiftGroups[0] ?? null,
    [shiftGroups, selectedShiftGroupKey]
  );

  // Validation for Config screen
  const configValidation = useMemo(
    () => validateShiftTemplates(draftOpen, draftClose, draftTemplates),
    [draftOpen, draftClose, draftTemplates]
  );
  const draftDurationHours = useMemo(
    () => durH(draftOpen, draftClose),
    [draftOpen, draftClose]
  );
  const draftCrossesMidnight = timeToMinutes(draftClose) <= timeToMinutes(draftOpen);
  const schedulePreview = useMemo(
    () => computeSchedulePreview(todayIso, draftOpen, draftClose),
    [draftOpen, draftClose, todayIso]
  );

  // Handlers
  const handleSaveConfig = async () => {
    if (!canEditOperatingHours) {
      toast.error(
        pick(
          "غير مسموح لمدير الفرع تعديل مواعيد الفتح والإغلاق (صلاحية الأدمن فقط)",
          "Branch managers are not allowed to edit opening and closing times (Admin only)"
        )
      );
      return;
    }
    if (!configValidation.valid) {
      toast.error(pick("يرجى تصحيح أخطاء الإعدادات قبل الحفظ", "Please fix configuration errors before saving"));
      return;
    }
    setSavingConfig(true);
    try {
      const res = await saveOperatingHours({
        branchId: branchId === "all" ? "default" : branchId,
        opensAt: draftOpen,
        closesAt: draftClose,
        timezone: draftTz,
        shiftTemplates: draftTemplates,
        updatedBy: actorName,
      });
      if (res.ok) {
        toast.success(pick("تم حفظ إعدادات يوم التشغيل والورديات بنجاح", "Business day & shift settings saved"));
      } else {
        toast.error(`${pick("تعذر حفظ الإعدادات", "Failed to save settings")}: ${res.error ?? ""}`);
      }
    } finally {
      setSavingConfig(false);
    }
  };

  const handleAddTemplate = () => {
    const last = draftTemplates[draftTemplates.length - 1];
    const nextStart = last ? last.endTime : draftOpen;
    const nextSort = draftTemplates.length + 1;
    const newTpl: ShiftTemplate = {
      id: `shift_${Date.now()}`,
      nameEn: `Shift ${nextSort}`,
      nameAr: `وردية ${nextSort}`,
      startTime: nextStart,
      endTime: draftClose,
      isActive: true,
    };
    setDraftTemplates([...draftTemplates, newTpl]);
    setEditingTplId(newTpl.id);
  };

  const handleMoveTemplate = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= draftTemplates.length) return;
    const copy = [...draftTemplates];
    const [item] = copy.splice(index, 1);
    if (!item) return;
    copy.splice(target, 0, item);
    setDraftTemplates(copy);
  };

  const handleDeleteTemplate = (id: string) => {
    if (draftTemplates.length <= 1) {
      toast.error(pick("يجب الإبقاء على وردية واحدة على الأقل", "At least one shift template is required"));
      return;
    }
    setDraftTemplates(draftTemplates.filter((t) => t.id !== id));
  };

  const handleOpenBusinessDay = async () => {
    if (branchId === "all") {
      toast.info(pick("اختر فرعاً محدداً لفتح يوم التشغيل", "Select a specific branch to open a business day"));
      return;
    }
    setProcessingDay(true);
    try {
      const res = await openBusinessDay({
        branchId,
        openedBy: actorName,
      });
      if (res.ok) {
        toast.success(pick("تم فتح يوم التشغيل بنجاح", "Business day opened"));
      } else {
        toast.error(res.error || pick("تعذر فتح يوم التشغيل", "Failed to open business day"));
      }
    } finally {
      setProcessingDay(false);
    }
  };

  const currentDayCashStats = useMemo(() => {
    const dayShifts = mergedShifts.filter(
      (s) => getBusinessDateKey(s.openedAt) === effectiveBusinessDate
    );
    const dayOrders = branchOrders.filter(
      (o) => getBusinessDateKey(o.createdAt) === effectiveBusinessDate
    );
    const isCashMethod = (pm?: string) => {
      const m = String(pm || "").toLowerCase().trim();
      return m === "cash" || m === "كاش" || m === "نقدي";
    };
    const openingCash = dayShifts.reduce((a, s) => a + Number(s.openingCash || 0), 0);
    const shiftCashSales = dayShifts.reduce((a, s) => a + Number(s.cashSales || 0), 0);
    const orderCashSales = dayOrders
      .filter((o) => o.status !== "cancelled" && o.status !== "refunded" && isCashMethod(o.paymentMethod))
      .reduce((a, o) => a + Number(o.total || 0), 0);
    const cashRefunds = dayOrders
      .filter((o) => o.status === "refunded" && isCashMethod(o.paymentMethod))
      .reduce((a, o) => a + Number(o.total || 0), 0);
    // Prefer the active day shift(s) cashSales so historical/unrelated orders never inflate expected cash
    const cashSales = shiftCashSales > 0 ? shiftCashSales : orderCashSales;
    const expectedCash = Math.max(0, Math.round((openingCash + cashSales - cashRefunds) * 100) / 100);
    return { openingCash, cashSales, cashRefunds, expectedCash, dayShiftsCount: dayShifts.length, dayOrdersCount: dayOrders.length };
  }, [mergedShifts, branchOrders, effectiveBusinessDate, effectiveHours.openingTime, effectiveHours.closingTime]);

  const todayExpensesStats = useMemo(() => {
    const dayRows = allBranchExpenses.filter(
      (e) =>
        expenseMatchesBranch(e, branchId, branchId, branchLabel) &&
        e.businessDate === effectiveBusinessDate &&
        e.status !== "rejected"
    );
    const totalAll = dayRows.reduce((s, e) => s + e.amount, 0);
    const cashDrawerTotal = dayRows
      .filter((e) => e.paymentSource === "cash_drawer")
      .reduce((s, e) => s + e.amount, 0);
    return { totalAll, cashDrawerTotal, count: dayRows.length };
  }, [allBranchExpenses, branchId, branchLabel, effectiveBusinessDate]);

  const handleCloseBusinessDay = async () => {
    if (!currentOpenDay || currentOpenDay.status !== "open") {
      toast.info(pick("لا يوجد يوم تشغيل مفتوح لإقفاله", "No open business day to close"));
      return;
    }
    if (openShiftsCount > 0) {
      toast.error(
        pick(
          `يوجد ${openShiftsCount} وردية مفتوحة. يجب إغلاق جميع الورديات أولاً`,
          `${openShiftsCount} shift(s) still open. Close all shifts first.`
        )
      );
      return;
    }
    setProcessingDay(true);
    try {
      const denomSummary = computeDenominationSummary(denomCounts);
      const dayOpening = currentDayCashStats.openingCash;
      const dayExpectedCash = Math.max(
        0,
        Math.round((currentDayCashStats.expectedCash - todayExpensesStats.cashDrawerTotal) * 100) / 100
      );
      const combinedNotes = formatDenominationNotesSummary(
        denomCounts,
        dayExpectedCash,
        dayOpening,
        todayExpensesStats.totalAll > 0
          ? `مصاريف اليوم: ${todayExpensesStats.totalAll.toFixed(2)} ج.م${closingNotes ? ` | ${closingNotes}` : ""}`
          : closingNotes
      );

      const res = await closeBusinessDay({
        businessDayId: currentOpenDay.id,
        closedBy: actorName,
        notes: combinedNotes,
      });
      if (res.ok) {
        try {
          await (supabase as any).from("audit_log").insert({
            action: "DAILY_CLOSING_CASH_DENOMINATIONS",
            actor_name: actorName,
            entity: "pos_business_days",
            entity_id: currentOpenDay.id,
            source: "human",
            payload: {
              branchId,
              businessDate: effectiveBusinessDate,
              openingCash: dayOpening,
              expectedCash: dayExpectedCash,
              actualCash: denomSummary.totalAmount,
              totalNotesCount: denomSummary.totalNotes,
              variance: Math.round((denomSummary.totalAmount - dayExpectedCash) * 100) / 100,
              denominations: denomSummary.breakdown,
              notes: closingNotes,
            },
          });
        } catch {}
        toast.success(
          pick(
            `تم مراجعة واعتماد يوم التشغيل وجرد الفئات الورقية (${denomSummary.totalAmount.toFixed(2)} ج.م)`,
            `Business day & cash count approved (${denomSummary.totalAmount.toFixed(2)} EGP)`
          )
        );
      } else {
        toast.error(res.error || pick("تعذر إقفال يوم التشغيل", "Failed to close business day"));
      }
    } finally {
      setProcessingDay(false);
    }
  };

  const handleApproveShiftClosing = async () => {
    if (!selectedGroup || selectedGroup.shifts.length === 0) {
      toast.info(pick("لا توجد ورديات مسجلة للاعتماد في هذه الفترة", "No recorded cashier shifts to approve"));
      return;
    }
    setSubmittingRecon(true);
    try {
      const approver = actorName;
      const approvedAt = new Date().toISOString();
      const ids = selectedGroup.shifts.map((s) => s.id);

      const sb = supabase as any;
      const { error } = await sb
        .from("pos_shifts")
        .update({
          status: "approved",
          notes: managerNotes || null,
          approved_by: approver,
          approved_at: approvedAt,
        })
        .in("id", ids);

      if (error) {
        // Fallback update with minimal standard columns
        await sb
          .from("pos_shifts")
          .update({
            status: "closed",
            notes: managerNotes ? `[APPROVED by ${approver}] ${managerNotes}` : `[APPROVED by ${approver}]`,
          })
          .in("id", ids);
      }

      await sb.from("audit_log").insert({
        action: "SHIFT_CLOSING_APPROVED",
        actor_name: approver,
        entity: "pos_shifts",
        entity_id: ids[0],
        source: "human",
        payload: {
          branchId,
          shiftTemplate: selectedGroup.template.nameEn,
          shiftIds: ids,
          notes: managerNotes,
          approvedAt,
        },
      });

      const overrides: Record<string, Partial<BusinessDayShiftRecord>> = {};
      for (const id of ids) {
        overrides[id] = {
          status: "approved",
          approvedBy: approver,
          approvedAt,
          notes: managerNotes || undefined,
        };
      }
      setLocalShiftOverrides((prev) => ({ ...prev, ...overrides }));
      toast.success(pick("تم اعتماد قفلة الوردية وقفل البيانات المالية", "Shift closing approved & financial data locked"));
      onRefreshShifts?.();
    } catch (err) {
      console.error(err);
      toast.error(pick("حدث خطأ أثناء اعتماد الوردية", "Error approving shift closing"));
    } finally {
      setSubmittingRecon(false);
    }
  };

  const handleRequestCorrection = async () => {
    if (!selectedGroup || selectedGroup.shifts.length === 0) {
      toast.info(pick("لا توجد ورديات لطلب تصحيحها", "No shifts available for correction request"));
      return;
    }
    setSubmittingRecon(true);
    try {
      const requester = actorName;
      const ids = selectedGroup.shifts.map((s) => s.id);

      const sb = supabase as any;
      await sb
        .from("pos_shifts")
        .update({
          status: "pending_correction",
          notes: managerNotes || pick("مطلوب مراجعة وتصحيح الجرد النقدي", "Cash count correction requested"),
        })
        .in("id", ids);

      await sb.from("audit_log").insert({
        action: "SHIFT_CORRECTION_REQUESTED",
        actor_name: requester,
        entity: "pos_shifts",
        entity_id: ids[0],
        source: "human",
        payload: {
          branchId,
          shiftTemplate: selectedGroup.template.nameEn,
          shiftIds: ids,
          notes: managerNotes,
        },
      });

      const overrides: Record<string, Partial<BusinessDayShiftRecord>> = {};
      for (const id of ids) {
        overrides[id] = {
          status: "pending_correction",
          notes: managerNotes || pick("مطلوب تصحيح", "Correction requested"),
        };
      }
      setLocalShiftOverrides((prev) => ({ ...prev, ...overrides }));
      toast.warning(pick("تم إرسال طلب التصحيح للكاشير", "Correction request sent to cashier"));
      onRefreshShifts?.();
    } catch (err) {
      console.error(err);
      toast.error(pick("تعذر إرسال طلب التصحيح", "Failed to request correction"));
    } finally {
      setSubmittingRecon(false);
    }
  };

  // Status badge helper
  const renderStatusPill = (status: ShiftGroupRow["status"]) => {
    switch (status) {
      case "open":
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 border border-emerald-200">
            <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
            {pick("مفتوحة", "Open")}
          </span>
        );
      case "cashier_closing":
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700 border border-amber-200">
            <span className="h-2 w-2 rounded-full bg-amber-500" />
            {pick("قيد قفلة الكاشير", "Cashier Closing")}
          </span>
        );
      case "manager_review":
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700 border border-blue-200">
            <span className="h-2 w-2 rounded-full bg-blue-500" />
            {pick("قيد مراجعة المدير", "Manager Review")}
          </span>
        );
      case "approved":
      case "closed":
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 border border-emerald-200">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
            {status === "approved" ? pick("معتمدة", "Approved") : pick("مغلقة", "Closed")}
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600 border border-slate-200">
            <span className="h-2 w-2 rounded-full bg-slate-400" />
            {pick("مجدولة", "Scheduled")}
          </span>
        );
    }
  };

  // ==================== RENDER VIEW 1: CONFIGURATION ====================
  if (view === "config") {
    return (
      <div className="space-y-5" dir={isAr ? "rtl" : "ltr"}>
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setView("operations")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              {isAr ? <ArrowRight className="h-4 w-4" /> : <ArrowLeft className="h-4 w-4" />}
              {pick("العودة ليوم التشغيل", "Back to Operations")}
            </button>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600 border border-blue-100">
              <Calendar className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                {pick("إعدادات يوم التشغيل والورديات", "Business Day & Shift Configuration")}
              </h2>
              <p className="text-xs text-slate-500">
                {pick(
                  "تحديد بداية ونهاية يوم التشغيل وتقسيمه إلى ورديات (صباحية، مسائية، ...)",
                  "Define the business day start/end time and its shifts (e.g., morning, evening, ...)"
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700">
              <Clock className="h-4 w-4 text-slate-500" />
              <span>{draftTz} (GMT+02:00)</span>
            </div>
            <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800">
              <span>{branchLabel}</span>
            </div>
          </div>
        </div>

        {/* Sub-Tabs */}
        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
          {[
            { id: "business_day" as const, ar: "إعدادات يوم التشغيل", en: "Business Day" },
            { id: "shift_templates" as const, ar: "إعدادات الورديات", en: "Shift Templates" },
            { id: "summary" as const, ar: "مراجعة الإعدادات", en: "Configuration Summary" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setConfigTab(tab.id)}
              className={`rounded-lg px-4 py-2 text-xs font-semibold transition ${
                configTab === tab.id
                  ? "bg-blue-50 text-blue-700 border border-blue-200 shadow-xs"
                  : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              {pick(tab.ar, tab.en)}
            </button>
          ))}
        </div>

        {/* Business Day Hours + Timeline Example */}
        {(configTab === "business_day" || configTab === "shift_templates") && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* Business Day Hours Card */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-100">
                  <Calendar className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    {pick("ساعات يوم التشغيل", "Business Day Hours")}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {pick("بداية ونهاية التشغيل اليومي للفرع", "Daily opening and closing hours")}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {!canEditOperatingHours && (
                  <div className="sm:col-span-2 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-800">
                    <Lock className="h-4 w-4 shrink-0" />
                    <span>
                      {pick(
                        "للقراءة فقط: تعديل مواعيد الفتح والإغلاق متاح للأدمن فقط",
                        "Read-only: Only Admin can edit opening and closing times"
                      )}
                    </span>
                  </div>
                )}
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    {pick("بداية يوم التشغيل (Opening Time)", "Opening Time")}
                  </label>
                  <input
                    type="time"
                    value={draftOpen}
                    onChange={(e) => {
                      if (!canEditOperatingHours) return;
                      const nextOpen = e.target.value;
                      setDraftOpen(nextOpen);
                      if (nextOpen) {
                        setDraftTemplates((prev) =>
                          prev.map((tpl, idx) =>
                            idx === 0 && tpl.startTime === draftOpen
                              ? { ...tpl, startTime: nextOpen }
                              : tpl
                          )
                        );
                      }
                    }}
                    disabled={!canEditOperatingHours}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-semibold text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
                  />
                  <div className="mt-1 text-[11px] text-slate-500">{fmt12(draftOpen)}</div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    {pick("نهاية يوم التشغيل (Closing Time)", "Closing Time")}
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="time"
                      value={draftClose}
                      onChange={(e) => {
                        if (!canEditOperatingHours) return;
                        const nextClose = e.target.value;
                        setDraftClose(nextClose);
                        if (nextClose) {
                          setDraftTemplates((prev) =>
                            prev.map((tpl, idx) =>
                              idx === prev.length - 1 && tpl.endTime === draftClose
                                ? { ...tpl, endTime: nextClose }
                                : tpl
                            )
                          );
                        }
                      }}
                      disabled={!canEditOperatingHours}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-semibold text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
                    />
                  </div>
                  <div className="mt-1 flex items-center gap-2">
                    <span className="text-[11px] text-slate-500">{fmt12(draftClose)}</span>
                    {draftCrossesMidnight && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700 border border-blue-200">
                        {pick("في اليوم التالي", "Next calendar day")}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3 border border-slate-200">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                  <Clock className="h-4 w-4 text-slate-500" />
                  <span>{pick("مدة التشغيل", "Operating Hours")}</span>
                </div>
                <span className="text-sm font-bold text-slate-900">
                  {draftDurationHours} {pick("ساعة", "hours")}
                </span>
              </div>
            </div>

            {/* Business Day Timeline Example */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm flex flex-col justify-between space-y-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-100">
                  <Clock className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    {pick("مثال على يوم التشغيل", "Business Day Timeline (Example)")}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {pick("تمثيل مرئي لامتداد يوم التشغيل عبر منتصف الليل", "Visual timeline across midnight")}
                  </p>
                </div>
              </div>

              <div className="space-y-3 py-2">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="rounded-full bg-emerald-50 px-3 py-1 text-emerald-700 border border-emerald-200">
                    {fmtDateShort(todayIso)}
                  </span>
                  <span className="rounded-full bg-blue-50 px-3 py-1 text-blue-700 border border-blue-200">
                    {fmtDateShort(draftCrossesMidnight ? addOneDay(todayIso) : todayIso)}
                  </span>
                </div>

                {/* Green-to-Blue Visual Bar */}
                <div className="relative flex h-3.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full bg-emerald-500 transition-all"
                    style={{ width: draftCrossesMidnight ? "68%" : "100%" }}
                  />
                  {draftCrossesMidnight && (
                    <div className="h-full bg-blue-500 transition-all" style={{ width: "32%" }} />
                  )}
                </div>

                <div className="flex items-center justify-between text-xs">
                  <div>
                    <div className="font-bold text-slate-900">{fmt12(draftOpen)}</div>
                    <div className="text-[11px] text-slate-500">
                      {pick("بداية اليوم", "Business Day Start")}
                    </div>
                  </div>
                  {draftCrossesMidnight && (
                    <div className="text-center">
                      <div className="font-bold text-slate-700">12:00 AM</div>
                      <div className="text-[11px] text-slate-400">{pick("منتصف الليل", "Midnight")}</div>
                    </div>
                  )}
                  <div className={isAr ? "text-left" : "text-right"}>
                    <div className="font-bold text-slate-900">{fmt12(draftClose)}</div>
                    <div className="text-[11px] text-slate-500">
                      {pick("نهاية اليوم", "Business Day End")}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Shifts (Working Periods) Table */}
        {configTab !== "summary" && (
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-100">
                  <Layers className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    {pick("الورديات (فترات العمل)", "Shifts (Working Periods)")}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {pick(
                      "تحديد ورديات يوم التشغيل داخل الفترة المحددة أعلاه.",
                      "Define the shifts within the business day period above."
                    )}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleAddTemplate}
                className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-bold text-blue-700 hover:bg-blue-100"
              >
                <Plus className="h-4 w-4" />
                {pick("إضافة وردية", "Add Shift")}
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                    <th className="px-3 py-3 text-center w-12">#</th>
                    <th className="px-3 py-3 text-start">{pick("اسم الوردية", "Shift Name")}</th>
                    <th className="px-3 py-3 text-start">{pick("وقت البداية", "Start Time")}</th>
                    <th className="px-3 py-3 text-start">{pick("وقت النهاية", "End Time")}</th>
                    <th className="px-3 py-3 text-center">{pick("المدة", "Duration")}</th>
                    <th className="px-3 py-3 text-center">{pick("الحالة", "Status")}</th>
                    <th className="px-3 py-3 text-center">{pick("ترتيب العرض", "Order")}</th>
                    <th className="px-3 py-3 text-center">{pick("إجراءات", "Actions")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {draftTemplates.map((tpl, idx) => {
                    const dur = durH(tpl.startTime, tpl.endTime);
                    const tplCrosses = timeToMinutes(tpl.endTime) <= timeToMinutes(tpl.startTime);
                    const isEditing = editingTplId === tpl.id;
                    return (
                      <tr key={tpl.id} className="hover:bg-slate-50/60">
                        <td className="px-3 py-3 text-center font-bold text-slate-500">{idx + 1}</td>
                        <td className="px-3 py-3">
                          <div className="flex items-center gap-2.5">
                            <div
                              className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                                idx % 2 === 0
                                  ? "bg-amber-50 text-amber-600"
                                  : "bg-indigo-50 text-indigo-600"
                              }`}
                            >
                              {idx % 2 === 0 ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                            </div>
                            {isEditing ? (
                              <div className="flex flex-col gap-1">
                                <input
                                  type="text"
                                  value={tpl.nameAr}
                                  onChange={(e) =>
                                    setDraftTemplates((prev) =>
                                      prev.map((x) =>
                                        x.id === tpl.id ? { ...x, nameAr: e.target.value } : x
                                      )
                                    )
                                  }
                                  placeholder="الاسم بالعربية"
                                  className="rounded-lg border border-slate-300 px-2 py-1 text-xs font-semibold"
                                />
                                <input
                                  type="text"
                                  value={tpl.nameEn}
                                  onChange={(e) =>
                                    setDraftTemplates((prev) =>
                                      prev.map((x) =>
                                        x.id === tpl.id ? { ...x, nameEn: e.target.value } : x
                                      )
                                    )
                                  }
                                  placeholder="English Name"
                                  className="rounded-lg border border-slate-300 px-2 py-1 text-xs"
                                />
                              </div>
                            ) : (
                              <div>
                                <div className="font-bold text-slate-900">{tpl.nameAr}</div>
                                <div className="text-xs text-slate-500">{tpl.nameEn}</div>
                              </div>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          <input
                            type="time"
                            value={tpl.startTime}
                            onChange={(e) =>
                              setDraftTemplates((prev) =>
                                prev.map((x) =>
                                  x.id === tpl.id ? { ...x, startTime: e.target.value } : x
                                )
                              )
                            }
                            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-800"
                          />
                          <div className="mt-0.5 text-[11px] text-slate-400">
                            {fmt12(tpl.startTime)}
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          <input
                            type="time"
                            value={tpl.endTime}
                            onChange={(e) =>
                              setDraftTemplates((prev) =>
                                prev.map((x) =>
                                  x.id === tpl.id ? { ...x, endTime: e.target.value } : x
                                )
                              )
                            }
                            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-800"
                          />
                          <div className="mt-0.5 flex items-center gap-1.5">
                            <span className="text-[11px] text-slate-400">
                              {fmt12(tpl.endTime)}
                            </span>
                            {tplCrosses && (
                              <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700">
                                {pick("في اليوم التالي", "Next calendar day")}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-3 text-center">
                          <div className="font-bold text-slate-800">
                            {dur} {pick("ساعات", "hours")}
                          </div>
                        </td>
                        <td className="px-3 py-3 text-center">
                          <button
                            type="button"
                            onClick={() =>
                              setDraftTemplates((prev) =>
                                prev.map((x) =>
                                  x.id === tpl.id ? { ...x, isActive: !x.isActive } : x
                                )
                              )
                            }
                            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                              tpl.isActive
                                ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                : "bg-slate-100 text-slate-500 border border-slate-200"
                            }`}
                          >
                            <span
                              className={`h-2 w-2 rounded-full ${
                                tpl.isActive ? "bg-emerald-500" : "bg-slate-400"
                              }`}
                            />
                            {tpl.isActive ? pick("مفعلة", "Active") : pick("معطلة", "Inactive")}
                          </button>
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleMoveTemplate(idx, -1)}
                              disabled={idx === 0}
                              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-30"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMoveTemplate(idx, 1)}
                              disabled={idx === draftTemplates.length - 1}
                              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-30"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setEditingTplId(isEditing ? null : tpl.id)}
                              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-blue-50 hover:text-blue-600"
                              title={pick("تعديل الاسم", "Edit name")}
                            >
                              {isEditing ? (
                                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                              ) : (
                                <Edit3 className="h-4 w-4" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteTemplate(tpl.id)}
                              className="rounded-lg border border-slate-200 p-1.5 text-rose-500 hover:bg-rose-50"
                              title={pick("حذف", "Delete")}
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Summary Sub-tab */}
        {configTab === "summary" && (
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              {pick("ملخص إعدادات يوم التشغيل والورديات", "Configuration Summary")}
            </h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="text-xs text-slate-500">{pick("ساعات التشغيل", "Operating Window")}</div>
                <div className="mt-1 text-base font-bold text-slate-900">
                  {fmt12(draftOpen)} → {fmt12(draftClose)}
                </div>
                <div className="mt-1 text-xs text-blue-600 font-semibold">
                  {draftDurationHours} {pick("ساعة يومياً", "hours / day")}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="text-xs text-slate-500">{pick("الورديات المفعلة", "Active Shifts")}</div>
                <div className="mt-1 text-base font-bold text-slate-900">
                  {draftTemplates.filter((t) => t.isActive).length} / {draftTemplates.length}
                </div>
                <div className="mt-1 text-xs text-slate-500">
                  {draftTemplates
                    .filter((t) => t.isActive)
                    .map((t) => pick(t.nameAr, t.nameEn))
                    .join(" • ")}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="text-xs text-slate-500">{pick("الفترة القادمة", "Next Scheduled Window")}</div>
                <div className="mt-1 text-sm font-bold text-slate-900">
                  {fmtDateShort(todayIso)} {fmt12(draftOpen)}
                </div>
                <div className="mt-1 text-xs text-slate-500">
                  → {fmtDateShort(schedulePreview.endDate)} {fmt12(draftClose)}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Validation Banner + Save Footer */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div
            className={`flex-1 rounded-2xl border p-4 ${
              configValidation.valid
                ? "border-emerald-200 bg-emerald-50/70 text-emerald-900"
                : "border-rose-200 bg-rose-50 text-rose-900"
            }`}
          >
            {configValidation.valid ? (
              <div className="flex flex-wrap items-center gap-6">
                <div className="flex items-center gap-2.5">
                  <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                  <div>
                    <div className="text-sm font-bold">{pick("الإعدادات صحيحة", "Configuration is valid")}</div>
                  </div>
                </div>
                <div className="space-y-1 text-xs font-medium text-emerald-800">
                  <div className="flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    <span>{pick("لا يوجد تداخل بين الورديات.", "No overlap between shifts.")}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    <span>
                      {pick(
                        "جميع الورديات ضمن ساعات يوم التشغيل.",
                        "All shifts are within the business day hours."
                      )}
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="text-sm font-bold">
                    {pick("يرجى مراجعة تعارضات الإعدادات", "Configuration issues detected")}
                  </div>
                  <ul className="list-disc ps-4 text-xs space-y-0.5">
                    <li>{pick(configValidation.messageAr, configValidation.messageEn)}</li>
                  </ul>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={!canEditOperatingHours || savingConfig || !configValidation.valid}
            onClick={handleSaveConfig}
            className="inline-flex items-center gap-2 rounded-2xl bg-emerald-600 px-6 py-4 text-sm font-bold text-white shadow-sm hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            {savingConfig ? pick("جاري الحفظ...", "Saving...") : pick("حفظ التغييرات", "Save Changes")}
          </button>
        </div>
      </div>
    );
  }

  // ==================== RENDER VIEW 3: SHIFT CLOSING & RECONCILIATION ====================
  if (view === "reconciliation" && selectedGroup) {
    const groupShifts = selectedGroup.shifts;
    const groupOrders = selectedGroup.orders;
    const cancelledCount = groupOrders.filter((o) => o.status === "cancelled").length;
    const refundsTotal = groupOrders
      .filter((o) => o.status === "refunded")
      .reduce((acc, o) => acc + (o.total || 0), 0);
    const refundsCount = groupOrders.filter((o) => o.status === "refunded").length;
    const discountsTotal = groupOrders.reduce((acc, o) => acc + (o.discountAmount || 0), 0);
    const netSales = selectedGroup.totalSales;
    const grossSales = netSales + discountsTotal;

    const totalOpening = groupShifts.reduce((a, s) => a + (s.openingCash || 0), 0);
    const totalCash = groupShifts.reduce((a, s) => a + (s.cashSales || 0), 0);
    const totalVisa = groupShifts.reduce((a, s) => a + (s.cardSales || 0), 0);
    const totalWallet = groupShifts.reduce((a, s) => a + (s.walletSales || 0), 0);
    const totalExpectedCash = totalOpening + totalCash - refundsTotal;
    const totalActualCash = groupShifts.reduce(
      (a, s) => a + (s.actualCash ?? s.openingCash + s.cashSales),
      0
    );
    const totalVariance = totalActualCash - totalExpectedCash;

    const approvedShift = groupShifts.find((s) => s.approvedBy || s.status === "approved");

    return (
      <div className="space-y-5" dir={isAr ? "rtl" : "ltr"}>
        {/* Breadcrumb + Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="space-y-1">
            <div className="flex items-center gap-1.5 text-xs text-slate-500">
              <button
                type="button"
                onClick={() => setView("operations")}
                className="font-semibold text-blue-600 hover:underline"
              >
                {pick("القفلة اليومية", "Daily Closing")}
              </button>
              <ChevronRight className="h-3.5 w-3.5" />
              <span className="font-semibold text-slate-700">
                {pick("مراجعة الوردية", "Shift Review")}
              </span>
            </div>
            <h2 className="text-lg font-bold text-slate-900">
              {pick("مراجعة وقفلة الوردية", "Shift Closing & Reconciliation")}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700">
              {branchLabel}
            </span>
            <span className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-600">
              {effectiveHours.timezone} (GMT+02:00)
            </span>
            <button
              type="button"
              onClick={() => setView("operations")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              {isAr ? <ArrowRight className="h-3.5 w-3.5" /> : <ArrowLeft className="h-3.5 w-3.5" />}
              {pick("رجوع", "Back")}
            </button>
          </div>
        </div>

        {/* Shift Identity Summary Row */}
        <div className="grid grid-cols-1 gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:grid-cols-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
              <Calendar className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xs text-slate-500">{pick("يوم التشغيل", "Business Day")}</div>
              <div className="text-sm font-bold text-slate-900">{fmtDateShort(businessDateStr)}</div>
              <div className="text-[11px] text-slate-500">
                {fmt12(effectiveHours.openingTime)} – {fmt12(effectiveHours.closingTime)}
                {crossesMidnight ? ` (${pick("اليوم التالي", "Next Day")})` : ""}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
              <Layers className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xs text-slate-500">{pick("الوردية", "Shift")}</div>
              <div className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-2.5 py-0.5 text-xs font-bold text-white">
                {pick(selectedGroup.template.nameAr, selectedGroup.template.nameEn)}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                {fmt12(selectedGroup.template.startTime)} –{" "}
                {fmt12(selectedGroup.template.endTime)}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-5 w-5 text-emerald-600" />
              <div>
                <div className="text-xs text-slate-500">{pick("حالة الوردية", "Shift Status")}</div>
                <div className="mt-1">{renderStatusPill(selectedGroup.status)}</div>
              </div>
            </div>
          </div>
        </div>

        {/* 6 KPI Cards */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
            <div className="text-xs text-slate-500">{pick("عدد الطلبات", "Total Orders")}</div>
            <div className="mt-1.5 text-xl font-bold text-slate-900">{selectedGroup.ordersCount}</div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
            <div className="text-xs text-slate-500">{pick("الملغاة", "Cancelled")}</div>
            <div className="mt-1.5 text-xl font-bold text-rose-600">{cancelledCount}</div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
            <div className="text-xs text-slate-500">{pick("المرتجعات", "Refunds")}</div>
            <div className="mt-1.5 text-xl font-bold text-amber-600">{refundsCount}</div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
            <div className="text-xs text-slate-500">{pick("إجمالي المبيعات", "Gross Sales")}</div>
            <div className="mt-1.5 text-base font-bold text-slate-900">{fmtMoney(grossSales)}</div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
            <div className="text-xs text-slate-500">{pick("الخصومات", "Discounts")}</div>
            <div className="mt-1.5 text-base font-bold text-slate-900">{fmtMoney(discountsTotal)}</div>
          </div>
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5 shadow-sm">
            <div className="text-xs font-semibold text-emerald-800">{pick("صافي المبيعات", "Net Sales")}</div>
            <div className="mt-1.5 text-base font-bold text-emerald-700">{fmtMoney(netSales)}</div>
          </div>
        </div>

        {/* 3 Inner Tabs */}
        <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
          <div className="flex flex-wrap border-b border-slate-200 bg-slate-50/60 px-4 pt-2 gap-2">
            {[
              {
                id: "cashiers" as const,
                ar: `الكاشيرات (${groupShifts.length})`,
                en: `Cashiers (${groupShifts.length})`,
                icon: Users,
              },
              {
                id: "orders" as const,
                ar: `تفاصيل الطلبات (${groupOrders.length})`,
                en: `Orders Detail (${groupOrders.length})`,
                icon: FileText,
              },
              {
                id: "summary" as const,
                ar: "ملخص الوردية",
                en: "Shift Summary",
                icon: Layers,
              },
            ].map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setReconTab(t.id)}
                  className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-xs font-bold transition ${
                    reconTab === t.id
                      ? "border-emerald-600 text-emerald-700 bg-white rounded-t-xl"
                      : "border-transparent text-slate-500 hover:text-slate-800"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {pick(t.ar, t.en)}
                </button>
              );
            })}
          </div>

          {reconTab === "cashiers" && (
            <div className="overflow-x-auto p-4">
              {groupShifts.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-500">
                  {pick(
                    "لا توجد ورديات كاشير مسجلة في هذه الفترة حتى الآن.",
                    "No cashier shifts recorded for this shift period yet."
                  )}
                </div>
              ) : (
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                      <th className="px-2.5 py-3 text-start">{pick("الكاشير", "Cashier")}</th>
                      <th className="px-2.5 py-3 text-end">{pick("رصيد افتتاحي", "Opening Balance")}</th>
                      <th className="px-2.5 py-3 text-end">{pick("مبيعات نقدي", "Cash Sales")}</th>
                      <th className="px-2.5 py-3 text-end">{pick("مبيعات فيزا", "Visa Sales")}</th>
                      <th className="px-2.5 py-3 text-end">{pick("محافظ إلكترونية", "Wallet Sales")}</th>
                      <th className="px-2.5 py-3 text-end">{pick("النقد المتوقع", "Expected Cash")}</th>
                      <th className="px-2.5 py-3 text-end">{pick("النقد الفعلي", "Actual Cash")}</th>
                      <th className="px-2.5 py-3 text-end">{pick("الفرق", "Variance")}</th>
                      <th className="px-2.5 py-3 text-center">{pick("الطلبات", "Orders")}</th>
                      <th className="px-2.5 py-3 text-center">{pick("الحالة", "Status")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {groupShifts.map((s) => {
                      const expected = (s.openingCash || 0) + (s.cashSales || 0);
                      const actual = s.actualCash ?? expected;
                      const variance = s.variance ?? actual - expected;
                      return (
                        <tr key={s.id} className="hover:bg-slate-50">
                          <td className="px-2.5 py-3">
                            <div className="font-bold text-slate-900">{s.cashierName}</div>
                            <div className="text-[11px] text-slate-400">
                              #{formatShortShiftId(s.shiftNumber || s.id)}
                            </div>
                          </td>
                          <td className="px-2.5 py-3 text-end font-medium">{fmtMoney(s.openingCash)}</td>
                          <td className="px-2.5 py-3 text-end font-medium">{fmtMoney(s.cashSales)}</td>
                          <td className="px-2.5 py-3 text-end font-medium">{fmtMoney(s.cardSales)}</td>
                          <td className="px-2.5 py-3 text-end font-medium">{fmtMoney(s.walletSales)}</td>
                          <td className="px-2.5 py-3 text-end font-semibold text-slate-800">
                            {fmtMoney(expected)}
                          </td>
                          <td className="px-2.5 py-3 text-end font-semibold text-slate-900">
                            {fmtMoney(actual)}
                          </td>
                          <td className="px-2.5 py-3 text-end">
                            <span
                              className={`inline-block rounded-lg px-2 py-0.5 font-bold ${
                                Math.abs(variance) < 0.01
                                  ? "bg-emerald-50 text-emerald-700"
                                  : "bg-rose-50 text-rose-700"
                              }`}
                            >
                              {variance > 0 ? `+${fmtMoney(variance)}` : fmtMoney(variance)}
                            </span>
                          </td>
                          <td className="px-2.5 py-3 text-center font-bold">{s.ordersCount}</td>
                          <td className="px-2.5 py-3 text-center">
                            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 border border-emerald-200">
                              {s.status}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-slate-200 bg-slate-50 font-bold text-slate-900">
                      <td className="px-2.5 py-3">{pick("الإجمالي", "Total")}</td>
                      <td className="px-2.5 py-3 text-end">{fmtMoney(totalOpening)}</td>
                      <td className="px-2.5 py-3 text-end">{fmtMoney(totalCash)}</td>
                      <td className="px-2.5 py-3 text-end">{fmtMoney(totalVisa)}</td>
                      <td className="px-2.5 py-3 text-end">{fmtMoney(totalWallet)}</td>
                      <td className="px-2.5 py-3 text-end">{fmtMoney(totalExpectedCash)}</td>
                      <td className="px-2.5 py-3 text-end">{fmtMoney(totalActualCash)}</td>
                      <td className="px-2.5 py-3 text-end">
                        <span
                          className={
                            Math.abs(totalVariance) < 0.01 ? "text-emerald-700" : "text-rose-700"
                          }
                        >
                          {fmtMoney(totalVariance)}
                        </span>
                      </td>
                      <td className="px-2.5 py-3 text-center">{selectedGroup.ordersCount}</td>
                      <td className="px-2.5 py-3 text-center">—</td>
                    </tr>
                  </tfoot>
                </table>
              )}
            </div>
          )}

          {reconTab === "orders" && (
            <div className="overflow-x-auto p-4">
              {groupOrders.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-500">
                  {pick("لا توجد طلبات مسجلة في هذه الوردية.", "No orders recorded in this shift.")}
                </div>
              ) : (
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                      <th className="px-3 py-2.5 text-start">{pick("رقم الطلب", "Order #")}</th>
                      <th className="px-3 py-2.5 text-start">{pick("الوقت", "Time")}</th>
                      <th className="px-3 py-2.5 text-start">{pick("الكاشير", "Cashier")}</th>
                      <th className="px-3 py-2.5 text-center">{pick("الدفع", "Payment")}</th>
                      <th className="px-3 py-2.5 text-center">{pick("الحالة", "Status")}</th>
                      <th className="px-3 py-2.5 text-end">{pick("الإجمالي", "Total")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {groupOrders.slice(0, 50).map((o) => (
                      <tr key={o.id} className="hover:bg-slate-50">
                        <td className="px-3 py-2.5 font-bold text-slate-900">
                          {o.orderNumber || o.id.slice(0, 8)}
                        </td>
                        <td className="px-3 py-2.5 text-slate-500">
                          {new Date(o.createdAt).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </td>
                        <td className="px-3 py-2.5">{o.cashierName || "—"}</td>
                        <td className="px-3 py-2.5 text-center uppercase">{o.paymentMethod || "cash"}</td>
                        <td className="px-3 py-2.5 text-center">{o.status}</td>
                        <td className="px-3 py-2.5 text-end font-bold">{fmtMoney(o.total || 0)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {reconTab === "summary" && (
            <div className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1">
                <div className="text-xs text-slate-500">{pick("إجمالي النقد المتوقع", "Expected Cash")}</div>
                <div className="text-lg font-bold text-slate-900">{fmtMoney(totalExpectedCash)}</div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1">
                <div className="text-xs text-slate-500">{pick("إجمالي النقد الفعلي", "Actual Cash")}</div>
                <div className="text-lg font-bold text-slate-900">{fmtMoney(totalActualCash)}</div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1">
                <div className="text-xs text-slate-500">{pick("صافي الفرق", "Net Variance")}</div>
                <div
                  className={`text-lg font-bold ${
                    Math.abs(totalVariance) < 0.01 ? "text-emerald-700" : "text-rose-700"
                  }`}
                >
                  {fmtMoney(totalVariance)}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Manager Notes + Approval Actions + Approval Info */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-2">
            <label className="block text-sm font-bold text-slate-900">
              {pick("ملاحظات المدير", "Manager Notes")}
            </label>
            <textarea
              rows={3}
              value={managerNotes}
              onChange={(e) => setManagerNotes(e.target.value)}
              placeholder={pick("أضف ملاحظات على الوردية (اختياري)...", "Add notes about the shift (optional)...")}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-800 focus:border-blue-500 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm flex flex-col justify-between space-y-3">
            <div className="text-sm font-bold text-slate-900">
              {pick("اعتماد قفلة الوردية", "Manager Approval")}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={submittingRecon}
                onClick={handleRequestCorrection}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-3 text-xs font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
              >
                <RotateCcw className="h-4 w-4" />
                {pick("طلب تصحيح", "Request Correction")}
              </button>
              <button
                type="button"
                disabled={submittingRecon}
                onClick={handleApproveShiftClosing}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-3 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" />
                {pick("اعتماد القفلة", "Approve Closing")}
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-slate-900">
                {pick("معلومات الاعتماد", "Approval Information")}
              </span>
              <Info className="h-4 w-4 text-slate-400" />
            </div>
            <div className="space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">{pick("المدير المعتمد", "Approved By")}</span>
                <span className="font-bold text-slate-800">
                  {approvedShift?.approvedBy || "—"}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">{pick("تاريخ ووقت الاعتماد", "Approval Time")}</span>
                <span className="font-semibold text-slate-700">
                  {approvedShift?.approvedAt
                    ? new Date(approvedShift.approvedAt).toLocaleString()
                    : "—"}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">{pick("الحالة", "Status")}</span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                    approvedShift
                      ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                      : "bg-amber-50 text-amber-700 border border-amber-200"
                  }`}
                >
                  {approvedShift ? pick("معتمدة", "Approved") : pick("بانتظار الاعتماد", "Pending")}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Lock Warning Banner */}
        <div className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900">
          <Lock className="h-4 w-4 shrink-0 text-amber-600" />
          <div>
            {pick(
              "بعد اعتماد قفلة الوردية، سيتم قفل التعديلات على البيانات المالية (المبيعات، المدفوعات، الخصومات، المرتجعات) لهذه الوردية بشكل نهائي.",
              "After approving the shift closing, financial data (sales, payments, discounts, refunds) for this shift will be locked and cannot be edited."
            )}
          </div>
        </div>
      </div>
    );
  }

  // ==================== RENDER VIEW 2: DAILY SHIFT OPERATIONS (DEFAULT) ====================
  const nowTimeStr = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const nowDateStr = now.toLocaleDateString(isAr ? "ar-EG" : "en-GB", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  return (
    <div className="space-y-5" dir={isAr ? "rtl" : "ltr"}>
      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            {pick("إدارة يوم التشغيل والورديات", "Daily Shift Operations")}
          </h2>
          <p className="text-xs text-slate-500">
            {branchLabel} • {effectiveHours.timezone} (GMT+02:00)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-medium text-slate-700">
            <Calendar className="h-4 w-4 text-slate-500" />
            <span>{nowDateStr}</span>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-semibold text-slate-800">
            <Clock className="h-4 w-4 text-blue-600" />
            <span>{nowTimeStr}</span>
          </div>
        </div>
      </div>

      {/* Operation Sub-tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
          <button
            type="button"
            onClick={() => setShowDailyReportBanner(false)}
            className={`rounded-lg px-4 py-2 text-xs font-bold ${
              !showDailyReportBanner
                ? "bg-blue-50 text-blue-700 border border-blue-200"
                : "text-slate-600 hover:bg-slate-50"
            }`}
          >
            {pick("يوم التشغيل والورديات", "Daily Shift Operations")}
          </button>
          <button
            type="button"
            onClick={() => setShowDailyReportBanner((v) => !v)}
            className={`rounded-lg px-4 py-2 text-xs font-bold ${
              showDailyReportBanner
                ? "bg-blue-50 text-blue-700 border border-blue-200"
                : "text-slate-600 hover:bg-slate-50"
            }`}
          >
            {pick("تقرير اليوم", "Daily Report")}
          </button>
          <button
            type="button"
            onClick={() => {
              if (shiftGroups[0]) {
                setSelectedShiftGroupKey(shiftGroups[0].key);
                setView("reconciliation");
              }
            }}
            className="rounded-lg px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50"
          >
            {pick("القفلة اليومية", "Daily Closing")}
          </button>
        </div>

        <button
          type="button"
          onClick={() => setView("config")}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 shadow-sm hover:bg-slate-50"
        >
          <Settings className="h-4 w-4 text-slate-600" />
          {pick("إعدادات الورديات", "Shift Configuration")}
        </button>
      </div>

      {/* Optional Daily Report Quick Summary */}
      {showDailyReportBanner && (
        <div className="grid grid-cols-2 gap-3 rounded-2xl border border-blue-200 bg-blue-50/60 p-4 sm:grid-cols-4">
          <div>
            <div className="text-xs text-slate-600">{pick("إجمالي المبيعات", "Gross Sales")}</div>
            <div className="text-base font-bold text-slate-900">{fmtMoney(totalsSummary.totalSales)}</div>
          </div>
          <div>
            <div className="text-xs text-slate-600">{pick("الطلبات", "Orders")}</div>
            <div className="text-base font-bold text-slate-900">{totalsSummary.totalOrders}</div>
          </div>
          <div>
            <div className="text-xs text-slate-600">{pick("الورديات النشطة", "Active Shifts")}</div>
            <div className="text-base font-bold text-slate-900">{openShiftsCount}</div>
          </div>
          <div>
            <div className="text-xs text-slate-600">{pick("حالة اليوم", "Business Day")}</div>
            <div className="text-base font-bold text-emerald-700">
              {currentOpenDay?.status === "open" ? pick("مفتوح", "Open") : pick("مغلق", "Closed")}
            </div>
          </div>
        </div>
      )}

      {/* Current Business Day Card */}
      <div className="grid grid-cols-1 gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-5 items-center">
        <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-emerald-600 shadow-xs">
            <Calendar className="h-5 w-5" />
          </div>
          <div>
            <div className="text-xs font-semibold text-emerald-900">
              {pick("يوم التشغيل الحالي", "Current Business Day")}
            </div>
            <span
              className={`mt-1 inline-flex items-center gap-1 rounded-full px-3 py-0.5 text-xs font-bold text-white ${
                currentOpenDay?.status === "open" ? "bg-emerald-600" : "bg-slate-600"
              }`}
            >
              {currentOpenDay?.status === "open" ? pick("مفتوح", "Open") : pick("مغلق", "Closed")}
            </span>
          </div>
        </div>

        <div className="px-2">
          <div className="text-xs text-slate-500">{pick("تاريخ يوم التشغيل", "Business Date")}</div>
          <div className="mt-1 text-base font-bold text-slate-900">{fmtDateShort(businessDateStr)}</div>
        </div>

        <div className="px-2">
          <div className="text-xs text-slate-500">{pick("بداية التشغيل", "Business Start")}</div>
          <div className="mt-1 text-base font-bold text-slate-900">
            {fmt12(effectiveHours.openingTime)}
          </div>
          <div className="text-[11px] text-slate-500">{fmtDateShort(businessDateStr)}</div>
        </div>

        <div className="px-2">
          <div className="text-xs text-slate-500">{pick("نهاية التشغيل", "Business End")}</div>
          <div className="mt-1 text-base font-bold text-slate-900">
            {fmt12(effectiveHours.closingTime)}
          </div>
          <div className="text-[11px] text-slate-500">
            {fmtDateShort(businessEndDateStr)}
            {crossesMidnight ? ` (${pick("اليوم التالي", "Next Day")})` : ""}
          </div>
        </div>

        <div className="flex items-center justify-between rounded-xl bg-slate-50 p-3 border border-slate-200">
          <div>
            <div className="text-xs text-slate-500">{pick("مدة التشغيل", "Operating Duration")}</div>
            <div className="mt-1 text-base font-bold text-slate-900">
              {businessDurationHours} {pick("ساعة", "Hours")}
            </div>
          </div>
          {currentOpenDay?.status !== "open" && branchId !== "all" && (
            <button
              type="button"
              disabled={processingDay || loading}
              onClick={handleOpenBusinessDay}
              className="rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {pick("فتح اليوم", "Open Day")}
            </button>
          )}
        </div>
      </div>

      {/* Visual Shift Timeline Bar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="hidden sm:block text-xs font-bold text-slate-700 shrink-0">
            <div>{fmt12(effectiveHours.openingTime)}</div>
            <div className="text-[11px] font-normal text-slate-400">{fmtDateShort(businessDateStr)}</div>
          </div>

          <div className="flex flex-1 overflow-hidden rounded-2xl gap-1">
            {activeTemplates.map((tpl, idx) => {
              const dur = durH(tpl.startTime, tpl.endTime);
              const pct = Math.max(15, (dur / Math.max(1, businessDurationHours)) * 100);
              const colorClass =
                idx === 0
                  ? "bg-emerald-600 text-white"
                  : idx === 1
                    ? "bg-blue-600 text-white"
                    : "bg-indigo-600 text-white";
              return (
                <div
                  key={tpl.id}
                  style={{ width: `${pct}%` }}
                  className={`${colorClass} px-3 py-2.5 text-center transition-all`}
                >
                  <div className="text-xs font-bold truncate">
                    {tpl.nameEn} — {tpl.nameAr}
                  </div>
                  <div className="text-[11px] opacity-90">
                    {fmt12(tpl.startTime)} – {fmt12(tpl.endTime)}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="hidden sm:block text-xs font-bold text-slate-700 shrink-0 text-end">
            <div>{fmt12(effectiveHours.closingTime)}</div>
            <div className="text-[11px] font-normal text-slate-400">
              {fmtDateShort(businessEndDateStr)}
            </div>
          </div>
        </div>
      </div>

      {/* Shift Statuses Legend + Important Notice */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
        <div className="lg:col-span-8 flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
          <span className="text-xs font-bold text-slate-700 me-2">
            {pick("حالات الوردية", "Shift Statuses")}:
          </span>
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-1.5 text-[11px]">
            <span className="font-bold text-emerald-700">● {pick("مفتوحة", "Open")}</span>
            <span className="text-emerald-600 ms-1.5">
              {pick("الوردية جارية حالياً", "Shift currently active")}
            </span>
          </div>
          <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-1.5 text-[11px]">
            <span className="font-bold text-amber-700">● {pick("قيد قفلة الكاشير", "Cashier Closing")}</span>
            <span className="text-amber-600 ms-1.5">
              {pick("الكاشير يقوم بإغلاق عهدته", "Cashier closing drawer")}
            </span>
          </div>
          <div className="rounded-xl bg-blue-50 border border-blue-200 px-3 py-1.5 text-[11px]">
            <span className="font-bold text-blue-700">● {pick("قيد مراجعة المدير", "Manager Review")}</span>
            <span className="text-blue-600 ms-1.5">
              {pick("بانتظار اعتماد المدير", "Awaiting approval")}
            </span>
          </div>
          <div className="rounded-xl bg-slate-100 border border-slate-200 px-3 py-1.5 text-[11px]">
            <span className="font-bold text-slate-700">● {pick("مجدولة", "Scheduled")}</span>
            <span className="text-slate-500 ms-1.5">{pick("لم تبدأ بعد", "Not started yet")}</span>
          </div>
        </div>

        <div className="lg:col-span-4 flex items-center gap-2.5 rounded-2xl border border-blue-200 bg-blue-50/70 p-3.5 text-xs text-blue-900">
          <Info className="h-5 w-5 shrink-0 text-blue-600" />
          <div>
            <div className="font-bold">{pick("ملاحظة مهمة", "Important Note")}</div>
            <div className="text-[11px] text-blue-800">
              {pick(
                "انتهاء وقت الوردية لا يعني إغلاق درج الكاشير تلقائياً.",
                "Shift end time does not automatically close the cash drawer."
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Today's Shifts Table */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              {pick("تفاصيل ورديات اليوم", "Today's Shifts")}
            </h3>
            <p className="text-xs text-slate-500">
              {pick(
                "متابعة مبيعات وحالة كل وردية والدخول لمراجعة وإقفال عهدة الكاشيرات",
                "Monitor each shift's sales, status, and drill into cashier reconciliation"
              )}
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                <th className="px-3 py-3 text-start">{pick("الوردية", "Shift")}</th>
                <th className="px-3 py-3 text-center">{pick("الفترة الزمنية", "Time Range")}</th>
                <th className="px-3 py-3 text-center">{pick("الحالة", "Status")}</th>
                <th className="px-3 py-3 text-center">{pick("عدد الكاشيرات", "Cashiers")}</th>
                <th className="px-3 py-3 text-center">{pick("عدد الطلبات", "Orders")}</th>
                <th className="px-3 py-3 text-end">{pick("إجمالي المبيعات", "Sales Total")}</th>
                <th className="px-3 py-3 text-center">{pick("إجراءات", "Actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {shiftGroups.map((group, idx) => {
                const tplCrosses =
                  timeToMinutes(group.template.endTime) <= timeToMinutes(group.template.startTime);
                return (
                  <tr key={group.key} className="hover:bg-slate-50/60">
                    <td className="px-3 py-3.5">
                      <div className="flex items-center gap-3">
                        <div
                          className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                            idx % 2 === 0
                              ? "bg-emerald-50 text-emerald-600"
                              : "bg-blue-50 text-blue-600"
                          }`}
                        >
                          {idx % 2 === 0 ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                        </div>
                        <div>
                          <div className="font-bold text-slate-900">{group.template.nameAr}</div>
                          <div className="text-xs text-slate-500">{group.template.nameEn}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3.5 text-center">
                      <div className="font-semibold text-slate-800">
                        {fmt12(group.template.startTime)} –{" "}
                        {fmt12(group.template.endTime)}
                      </div>
                      {tplCrosses && (
                        <div className="text-[11px] text-slate-500">
                          ({pick("اليوم التالي", "Next Day")})
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3.5 text-center">{renderStatusPill(group.status)}</td>
                    <td className="px-3 py-3.5 text-center font-bold text-slate-900">
                      {group.cashiersCount}
                    </td>
                    <td className="px-3 py-3.5 text-center font-bold text-slate-900">
                      {group.ordersCount}
                    </td>
                    <td className="px-3 py-3.5 text-end font-bold text-slate-900">
                      {fmtMoney(group.totalSales)}
                    </td>
                    <td className="px-3 py-3.5 text-center">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedShiftGroupKey(group.key);
                          setView("reconciliation");
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-white px-3.5 py-2 text-xs font-bold text-blue-700 hover:bg-blue-50"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        {pick("عرض التفاصيل", "View Details")}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Cash Denomination Counter (فيئات ورقية) */}
      <CashDenominationCounter
        branchLabel={branchLabel}
        businessDate={effectiveBusinessDate}
        expectedCash={currentDayCashStats.expectedCash}
        openingCash={currentDayCashStats.openingCash}
        dailyExpensesTotal={todayExpensesStats.cashDrawerTotal}
        counts={denomCounts}
        onChangeCounts={handleChangeDenomCounts}
        notes={closingNotes}
        onChangeNotes={setClosingNotes}
        onApproveDay={handleCloseBusinessDay}
        approving={processingDay}
      />

      {/* Daily Net Revenue Breakdown (إجمالي الكاشيرات − مصاريف اليوم = صافي إيراد اليوم) */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-bold text-slate-500">
            {pick("إجمالي مبيعات اليوم (قبل المصاريف)", "Gross Day Sales")}
          </div>
          <div className="mt-1 font-mono text-xl font-black text-slate-900">
            {fmtMoney(totalsSummary.totalSales)}
          </div>
        </div>
        <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-4 shadow-xs">
          <div className="text-xs font-bold text-rose-700">
            {pick(`− مصاريف اليوم للفرع (${todayExpensesStats.count})`, `− Branch Daily Expenses (${todayExpensesStats.count})`)}
          </div>
          <div className="mt-1 font-mono text-xl font-black text-rose-700">
            -{fmtMoney(todayExpensesStats.totalAll)}
          </div>
        </div>
        <div className="rounded-2xl border border-emerald-300 bg-emerald-50/80 p-4 shadow-xs">
          <div className="text-xs font-bold text-emerald-800">
            {pick("= صافي إيراد اليوم للفرع", "= Net Daily Branch Revenue")}
          </div>
          <div className="mt-1 font-mono text-xl font-black text-emerald-700">
            {fmtMoney(Math.max(0, totalsSummary.totalSales - todayExpensesStats.totalAll))}
          </div>
        </div>
      </div>

      {/* Bottom Summary Bar + Review & Approve Day */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5 items-stretch">
        <div className="flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50/80 p-4">
          <div>
            <div className="text-xs font-semibold text-emerald-800">
              {pick("إجمالي المبيعات", "Total Sales")}
            </div>
            <div className="mt-1 text-lg font-bold text-emerald-700">
              {fmtMoney(totalsSummary.totalSales)}
            </div>
          </div>
          <Banknote className="h-6 w-6 text-emerald-600" />
        </div>

        <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div>
            <div className="text-xs text-slate-500">{pick("إجمالي الطلبات", "Total Orders")}</div>
            <div className="mt-1 text-xl font-bold text-slate-900">{totalsSummary.totalOrders}</div>
          </div>
          <ShoppingBag className="h-6 w-6 text-slate-400" />
        </div>

        <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div>
            <div className="text-xs text-slate-500">{pick("إجمالي الكاشيرات", "Total Cashiers")}</div>
            <div className="mt-1 text-xl font-bold text-slate-900">
              {totalsSummary.totalCashiers}
            </div>
          </div>
          <Users className="h-6 w-6 text-slate-400" />
        </div>

        <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div>
            <div className="text-xs text-slate-500">{pick("عدد الورديات", "Total Shifts")}</div>
            <div className="mt-1 text-xl font-bold text-slate-900">{totalsSummary.totalShifts}</div>
          </div>
          <Layers className="h-6 w-6 text-slate-400" />
        </div>

        <button
          type="button"
          disabled={processingDay}
          onClick={handleCloseBusinessDay}
          className="flex items-center justify-center gap-2 rounded-2xl bg-blue-600 px-5 py-4 text-sm font-bold text-white shadow-sm hover:bg-blue-700 disabled:opacity-50"
        >
          <UserCheck className="h-5 w-5" />
          <span>{pick("مراجعة واعتماد اليوم", "Review & Approve Day")}</span>
        </button>
      </div>
    </div>
  );
}
