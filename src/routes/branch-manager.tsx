import { useEffect, useMemo, useState, useCallback, useRef } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  Building2,
  CheckCircle2,
  Clock,
  DollarSign,
  Eye,
  Lock,
  Plus,
  Printer,
  RefreshCw,
  Search,
  ShoppingBag,
  Store,
  Unlock,
  Users,
  AlertTriangle,
  Wallet,
  CreditCard,
  Banknote,
  Smartphone,
  Package,
  ShoppingCart,
  FileSpreadsheet,
  Calendar,
  Bike,
  Image as ImageIcon,
} from "lucide-react";
import { createPortal } from "react-dom";
import { useI18n } from "@/lib/i18n";
import { useAuthStore, usePermission } from "@/lib/auth-store";
import { useOrgStore } from "@/lib/org-store";
import { BRANCH_NAMES_MAP, PAYMENT_METHOD_NAMES_MAP, usePosOrdersStore, type AdminPosOrder } from "@/lib/pos-orders-store";
import { BusinessDayPanel } from "@/components/pos/BusinessDayPanel";
import { CashierMonthlySalesReport } from "@/components/pos/CashierMonthlySalesReport";
import { DayClosingReportView } from "@/components/pos/DayClosingReportView";
import { BranchManagerOverview } from "@/components/branch-manager/BranchManagerOverview";
import { BranchManagerOpsHub } from "@/components/branch-manager/BranchManagerOpsHub";
import {
  DEFAULT_OPERATING_WINDOW,
  formatBusinessWindowLabel,
  getBusinessDateKey,
  isWithinBusinessWindow,
  usePosBusinessDayStore,
} from "@/lib/pos-business-day-store";
import { resolveBranchName } from "@/components/pos/AdminPosShiftsView";
import { useHrStore } from "@/lib/hr-store";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Btn, DataTable, Td } from "@/components/kit";
import { exportBranchReportToExcel } from "@/lib/branch-report-export";
import { useInventoryStore } from "@/lib/inventory-store";
import { useBranchInventoryStore } from "@/lib/branch-inventory-store";
import { BranchInventoryPanel } from "@/components/branch/BranchInventoryPanel";
import { useCallCenterStore, playCallCenterChime, orderMatchesBranch } from "@/lib/call-center-store";
import { BranchCallCenterOrdersTab } from "@/components/call-center/BranchCallCenterOrdersTab";
import { BranchDriversTab } from "@/components/call-center/BranchDriversTab";
import { BranchLogoSettingsCard } from "@/components/branch/BranchLogoSettingsCard";
import { BranchExpensesTab } from "@/components/branch/BranchExpensesTab";
import {
  IncomingOrderPopupModal,
  type IncomingCcOrderAlert,
} from "@/components/call-center/IncomingOrderPopupModal";
import { TabOverflowBar } from "@/components/ui/TabOverflowBar";

const BM_CAIRO_YMD_FMT = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Africa/Cairo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const BM_CAIRO_HM_FMT = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Africa/Cairo",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

function addDaysYmdBm(ymd: string, deltaDays: number): string {
  const [y = 2026, m = 1, d = 1] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + deltaDays, 12, 0, 0)).toISOString().slice(0, 10);
}

function extractCairoYmdHmBm(raw?: string | number | Date): { ymd: string; hm: string } | null {
  if (!raw) return null;
  try {
    const d = raw instanceof Date ? raw : new Date(raw);
    if (!Number.isNaN(d.getTime())) {
      const ymd = BM_CAIRO_YMD_FMT.format(d);
      const rawHm = BM_CAIRO_HM_FMT.format(d);
      const hm = rawHm.startsWith("24:") ? `00:${rawHm.slice(3)}` : rawHm;
      return { ymd, hm };
    }
  } catch {}
  return null;
}

const DEFAULT_BM_TIME_FROM = "09:00";
const DEFAULT_BM_TIME_TO = "05:00";

export const Route = createFileRoute("/branch-manager")({
  head: () => ({
    meta: [
      { title: "لوحة تحكم مدير الفرع — وزير الحلو — Hafez ERP" },
      {
        name: "description",
        content: "إدارة طاقم عمل الفرع، فتح وإغلاق الورديات، ومتابعة طلبات الفرع المرتبطة.",
      },
    ],
  }),
  component: BranchManagerPage,
});

interface BranchShiftRow {
  id: string;
  shiftNumber: string;
  branchId: string;
  cashierId: string;
  cashierName: string;
  openedAt: string;
  closedAt?: string | null;
  openingCash: number;
  closingCash?: number | undefined;
  variance?: number | undefined;
  cashSales: number;
  cardSales: number;
  walletSales: number;
  totalSales: number;
  ordersCount: number;
  status: "open" | "closed";
  notes?: string | null;
}

function getCairoDateKey(dateInput: string | number | Date): string {
  return getBusinessDateKey(dateInput);
}

function BranchManagerPage() {
  const { pick, money, lang, n } = useI18n();
  const { currentUser } = useAuthStore();
  const isAdmin = currentUser.role === "admin" || currentUser.role === "superadmin";
  const { canPerformAction } = usePermission();
  usePosBusinessDayStore();
  const canOpenShift = canPerformAction("pos.shift_open");
  const canCloseShift = canPerformAction("pos.shift_close");
  const { orders, loading: ordersLoading, refreshing, refresh: refreshOrders } = usePosOrdersStore();
  const { employees } = useHrStore();
  const { users: orgUsers } = useOrgStore();

  const [dbBranches, setDbBranches] = useState<Array<{ uuid: string; id: string; ar: string; en: string }>>([]);
  const [dbUsers, setDbUsers] = useState<Array<{ id: string; nameAr: string; nameEn: string; email: string; branch: string; role: string }>>([]);

  const fetchBranches = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from("branches")
        .select("id, code, name_ar, name_en, is_active")
        .eq("is_active", true)
        .order("created_at", { ascending: true });
      if (!error && Array.isArray(data) && data.length > 0) {
        setDbBranches(
          data.map((b: any) => ({
            uuid: String(b.id),
            id: String(b.code || b.id).toLowerCase(),
            ar: String(b.name_ar || b.code || "فرع"),
            en: String(b.name_en || b.code || "Branch"),
          }))
        );
      }
    } catch {}
  }, []);

  const fetchBranchUsers = useCallback(async () => {
    try {
      const [{ data: profilesData, error: profErr }, { data: rolesData }] = await Promise.all([
        supabase
          .from("profiles")
          .select("id, email, full_name_ar, full_name_en, branch, is_active")
          .eq("is_active", true)
          .order("created_at", { ascending: true }),
        supabase.from("user_roles").select("user_id, role"),
      ]);
      if (!profErr && Array.isArray(profilesData)) {
        const roleMap = new Map((rolesData || []).map((r: any) => [r.user_id, String(r.role || "")]));
        setDbUsers(
          profilesData.map((p: any) => ({
            id: String(p.id),
            nameAr: String(p.full_name_ar || p.full_name_en || p.email || ""),
            nameEn: String(p.full_name_en || p.full_name_ar || p.email || ""),
            email: String(p.email || ""),
            branch: String(p.branch || "").trim(),
            role: roleMap.get(p.id) || "",
          }))
        );
      }
    } catch {}
  }, []);

  useEffect(() => {
    fetchBranches();
    fetchBranchUsers();
  }, [fetchBranches, fetchBranchUsers]);

  const branchOptions = useMemo(() => {
    if (dbBranches.length > 0) return dbBranches;
    return Object.entries(BRANCH_NAMES_MAP).map(([id, names]) => ({
      uuid: id,
      id,
      ar: names.ar,
      en: names.en,
    }));
  }, [dbBranches]);

  const userAssignedBranch = currentUser.branch || currentUser.branchCode || currentUser.helpdeskBranch;
  const [selectedBranchId, setSelectedBranchId] = useState<string>(() => {
    return userAssignedBranch || "korba";
  });

  useEffect(() => {
    if (!isAdmin && userAssignedBranch && selectedBranchId !== userAssignedBranch) {
      setSelectedBranchId(userAssignedBranch);
    }
  }, [isAdmin, userAssignedBranch, selectedBranchId]);

  const [shifts, setShifts] = useState<BranchShiftRow[]>([]);
  const [shiftsLoading, setShiftsLoading] = useState(true);

  // Order filters
  const [orderSearch, setOrderSearch] = useState("");
  const [selectedCashierFilter, setSelectedCashierFilter] = useState("all");
  const [selectedChannelFilter, setSelectedChannelFilter] = useState("all");
  const [selectedPaymentFilter, setSelectedPaymentFilter] = useState("all");
  const [ordersPage, setOrdersPage] = useState(1);
  const [shiftStatusFilter, setShiftStatusFilter] = useState<"all" | "open" | "closed" | "pending_opening">("all");
  const [shiftSearch, setShiftSearch] = useState("");
  const [shiftsShowAll, setShiftsShowAll] = useState(false);
  const ORDERS_PER_PAGE = 30;
  const [reportPeriod, setReportPeriod] = useState<"today" | "7d" | "month" | "all" | "custom">("today");
  const todayBizKey = useMemo(() => getBusinessDateKey(new Date()), []);
  const [filterFromDate, setFilterFromDate] = useState<string>(todayBizKey);
  const [filterToDate, setFilterToDate] = useState<string>(todayBizKey);
  const [filterTimeFrom, setFilterTimeFrom] = useState<string>(DEFAULT_BM_TIME_FROM);
  const [filterTimeTo, setFilterTimeTo] = useState<string>(DEFAULT_BM_TIME_TO);

  const applyBmDatePreset = (preset: "today" | "7d" | "month" | "all") => {
    setReportPeriod(preset);
    const today = getBusinessDateKey(new Date());
    if (preset === "all") {
      setFilterFromDate("");
      setFilterToDate("");
      setFilterTimeFrom("");
      setFilterTimeTo("");
      return;
    }
    if (!filterTimeFrom && !filterTimeTo) {
      setFilterTimeFrom(DEFAULT_BM_TIME_FROM);
      setFilterTimeTo(DEFAULT_BM_TIME_TO);
    }
    if (preset === "today") {
      setFilterFromDate(today);
      setFilterToDate(today);
    } else if (preset === "7d") {
      const d = new Date(`${today}T12:00:00Z`);
      d.setUTCDate(d.getUTCDate() - 6);
      setFilterFromDate(d.toISOString().slice(0, 10));
      setFilterToDate(today);
    } else if (preset === "month") {
      setFilterFromDate(`${today.slice(0, 7)}-01`);
      setFilterToDate(today);
    }
  };

  const handleBmCustomDateChange = (nextFrom: string, nextTo: string) => {
    setFilterFromDate(nextFrom);
    setFilterToDate(nextTo);
    if (!nextFrom && !nextTo) {
      setReportPeriod("all");
      setFilterTimeFrom("");
      setFilterTimeTo("");
    } else {
      setReportPeriod("custom");
      if (!filterTimeFrom && !filterTimeTo) {
        setFilterTimeFrom(DEFAULT_BM_TIME_FROM);
        setFilterTimeTo(DEFAULT_BM_TIME_TO);
      }
    }
  };
  const [activeTab, setActiveTab] = useState<"report" | "day_closing_report" | "cashier_monthly" | "orders" | "shifts" | "daily_closing" | "branch_inventory" | "call_center_orders" | "drivers" | "receipt_logo" | "expenses">(() => {
    if (typeof window !== "undefined") {
      const tab = new URLSearchParams(window.location.search).get("tab");
      if (
        tab === "call_center_orders" ||
        tab === "drivers" ||
        tab === "receipt_logo" ||
        tab === "expenses" ||
        tab === "branch_inventory" ||
        tab === "daily_closing" ||
        tab === "shifts" ||
        tab === "orders" ||
        tab === "cashier_monthly" ||
        tab === "day_closing_report"
      ) {
        return tab;
      }
    }
    return "report";
  });

  useEffect(() => {
    if (typeof window === "undefined") return;
    const tab = new URLSearchParams(window.location.search).get("tab");
    if (tab === "call_center_orders") {
      setActiveTab("call_center_orders");
    }
  }, [typeof window !== "undefined" ? window.location.search : ""]);
  const { orders: allCallCenterOrders, refresh: refreshCallCenter } = useCallCenterStore();

  const {
    products: invProducts,
    categories: invCategories,
    warehouses: invWarehouses,
    branches: invBranches,
    recordStockMove,
    refreshStockMoves,
  } = useInventoryStore();

  // Live Call Center notifications (Realtime + 10s fallback polling, sound chime, toast, header bell, popup modal)
  const seenCcOrdersRef = useRef<Map<string, string>>(new Map());
  const ccBaselineReadyRef = useRef(false);
  const [incomingCcAlert, setIncomingCcAlert] = useState<IncomingCcOrderAlert | null>(null);

  const notifyIncomingCcOrder = (
    payload: {
      id: string;
      orderNumber: string;
      branchId: string;
      customerName: string;
      phonePrimary?: string;
      zoneNameAr?: string;
      zoneNameEn?: string;
      address?: string;
      items?: any[];
      totalAmount: number;
      status: string;
    },
    isUpdate = false
  ) => {
    if (payload.status === "draft") return;
    if (!orderMatchesBranch(payload, selectedBranchId, invBranches)) return;

    playCallCenterChime();
    setIncomingCcAlert({
      id: payload.id,
      orderNumber: payload.orderNumber,
      branchId: payload.branchId,
      customerName: payload.customerName,
      phonePrimary: payload.phonePrimary,
      zoneName: pick(payload.zoneNameAr || "", payload.zoneNameEn || "") || undefined,
      address: payload.address,
      totalAmount: payload.totalAmount,
      itemsCount: Array.isArray(payload.items) ? payload.items.length : undefined,
      isUpdate,
    });

    const titleAr = isUpdate
      ? `تم تعديل أوردر كول سنتر #${payload.orderNumber}`
      : `أوردر كول سنتر جديد #${payload.orderNumber}`;
    const titleEn = isUpdate
      ? `Call Center Order Updated #${payload.orderNumber}`
      : `New Call Center Order #${payload.orderNumber}`;
    const descAr = `${payload.customerName} — الإجمالي: ${money(payload.totalAmount)}`;
    const descEn = `${payload.customerName} — Total: ${money(payload.totalAmount)}`;

    toast.info(pick(titleAr, titleEn), {
      description: pick(descAr, descEn),
      duration: 8000,
      action: {
        label: pick("عرض الأوردر", "View Order"),
        onClick: () => setActiveTab("call_center_orders"),
      },
    });

    window.dispatchEvent(
      new CustomEvent("hafez-system-notification", {
        detail: {
          id: `cc-${payload.id}-${isUpdate ? Date.now() : "new"}`,
          title: { ar: titleAr, en: titleEn },
          desc: { ar: descAr, en: descEn },
          time: { ar: "الآن", en: "Just now" },
          type: isUpdate ? "info" : "success",
          read: false,
        },
      })
    );
  };

  // Fallback polling every 10s in case Realtime socket drops or isn't enabled
  useEffect(() => {
    const id = setInterval(() => {
      void refreshCallCenter();
    }, 10000);
    return () => clearInterval(id);
  }, [refreshCallCenter]);

  // Detect new / updated orders from store refreshes (covers both polling & Realtime)
  useEffect(() => {
    if (!ccBaselineReadyRef.current) {
      allCallCenterOrders.forEach((o) => {
        seenCcOrdersRef.current.set(o.id, o.updatedAt || o.createdAt);
      });
      if (allCallCenterOrders.length > 0) {
        ccBaselineReadyRef.current = true;
      }
      return;
    }

    for (const o of allCallCenterOrders) {
      const stamp = o.updatedAt || o.createdAt;
      const prevStamp = seenCcOrdersRef.current.get(o.id);
      if (!prevStamp) {
        seenCcOrdersRef.current.set(o.id, stamp);
        if (o.status === "new") {
          notifyIncomingCcOrder(o, false);
        }
      } else if (prevStamp !== stamp) {
        seenCcOrdersRef.current.set(o.id, stamp);
      }
    }
  }, [allCallCenterOrders, selectedBranchId, invBranches]);

  // Instant Supabase Realtime event handler
  useEffect(() => {
    const onRealtimeOrder = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (!detail?.id) return;
      const prevStamp = seenCcOrdersRef.current.get(detail.id);
      const isInsert = detail.eventType === "INSERT" || !prevStamp;
      seenCcOrdersRef.current.set(detail.id, detail.updatedAt || new Date().toISOString());
      ccBaselineReadyRef.current = true;
      if (isInsert && detail.status === "new") {
        notifyIncomingCcOrder(detail, false);
      } else if (detail.eventType === "UPDATE" && prevStamp && prevStamp !== detail.updatedAt) {
        notifyIncomingCcOrder(detail, true);
      }
    };
    window.addEventListener("call-center-order-event", onRealtimeOrder);
    return () => window.removeEventListener("call-center-order-event", onRealtimeOrder);
  }, [selectedBranchId, invBranches]);
  const { requests: allBranchInvRequests } = useBranchInventoryStore();
  const [viewingOrder, setViewingOrder] = useState<AdminPosOrder | null>(null);

  // Open Shift Modal
  const [openShiftModal, setOpenShiftModal] = useState(false);
  const [openShiftCashierName, setOpenShiftCashierName] = useState("");
  const [openShiftCashierId, setOpenShiftCashierId] = useState("");
  const [openShiftAmount, setOpenShiftAmount] = useState("2000");
  const [submittingOpen, setSubmittingOpen] = useState(false);

  // Close Shift Modal
  const [shiftToClose, setShiftToClose] = useState<BranchShiftRow | null>(null);
  const [countedCashInput, setCountedCashInput] = useState("");
  const [closeNotesInput, setCloseNotesInput] = useState("");
  const [submittingClose, setSubmittingClose] = useState(false);
  const [lastClosedShiftReport, setLastClosedShiftReport] = useState<{
    shiftNumber: string;
    cashierName: string;
    openingCash: number;
    cashSales: number;
    cardSales: number;
    walletSales: number;
    totalSales: number;
    ordersCount: number;
    expectedCash: number;
    actualCash: number;
    variance: number;
    notes: string;
    closedAt: string;
  } | null>(null);

  const selectedBranchInfo = useMemo(() => {
    const selNorm = selectedBranchId.trim().toLowerCase();
    const matched = branchOptions.find(
      (b) =>
        b.id.trim().toLowerCase() === selNorm ||
        b.uuid.trim().toLowerCase() === selNorm ||
        b.ar.trim().toLowerCase() === selNorm ||
        b.en.trim().toLowerCase() === selNorm
    );
    if (matched) return { ...matched, ar: matched.ar.trim(), en: matched.en.trim() };
    const mapped = BRANCH_NAMES_MAP[selectedBranchId];
    return mapped
      ? { uuid: selectedBranchId, id: selectedBranchId, ar: mapped.ar, en: mapped.en }
      : { uuid: selectedBranchId, id: selectedBranchId, ar: selectedBranchId, en: selectedBranchId };
  }, [branchOptions, selectedBranchId]);

  const fetchBranchShifts = useCallback(async () => {
    setShiftsLoading(true);
    try {
      const branchFilterIds = Array.from(
        new Set(
          [
            selectedBranchId,
            selectedBranchInfo.id,
            selectedBranchInfo.uuid,
            selectedBranchInfo.ar,
            selectedBranchInfo.en,
          ]
            .map((v) => String(v || "").trim())
            .filter(Boolean)
        )
      );

      const orBranchFilter = branchFilterIds
        .map((val) => `branch_id.eq."${val.replace(/"/g, "")}"`)
        .join(",");

      const [
        { data: branchShiftsData, error },
        { data: allOpenShiftsData },
        { data: dbBranches },
        { data: closeLogs },
      ] = await Promise.all([
        orBranchFilter
          ? supabase
              .from("pos_shifts")
              .select("*")
              .or(orBranchFilter)
              .order("opened_at", { ascending: false })
              .limit(200)
          : supabase
              .from("pos_shifts")
              .select("*")
              .order("opened_at", { ascending: false })
              .limit(200),
        supabase
          .from("pos_shifts")
          .select("*")
          .eq("status", "open")
          .order("opened_at", { ascending: false })
          .limit(500),
        supabase.from("branches").select("id, code, name_ar, name_en"),
        supabase
          .from("audit_log")
          .select("entity_id, payload, created_at")
          .eq("entity", "pos_shifts")
          .in("action", ["SHIFT_CLOSE_BALANCED", "SHIFT_CLOSE_SURPLUS", "SHIFT_CLOSE_SHORTAGE"])
          .order("created_at", { ascending: false })
          .limit(200),
      ]);

      const mergedById = new Map<string, any>();
      for (const row of [...(branchShiftsData || []), ...(allOpenShiftsData || [])] as any[]) {
        if (row?.id) mergedById.set(String(row.id), row);
      }
      const data = Array.from(mergedById.values()).sort(
        (a, b) => new Date(b.opened_at || b.created_at || 0).getTime() - new Date(a.opened_at || a.created_at || 0).getTime()
      );

      const closeAuditByShift = new Map<string, { actualCash?: number; variance?: number }>();
      if (Array.isArray(closeLogs)) {
        for (const log of closeLogs as any[]) {
          const sNum = String(log.entity_id || "").trim();
          if (!sNum || closeAuditByShift.has(sNum)) continue;
          const p = log.payload || {};
          if (p.actual_cash !== undefined) {
            closeAuditByShift.set(sNum, {
              actualCash: Number(p.actual_cash),
              variance: p.variance !== undefined ? Number(p.variance) : undefined,
            });
          }
        }
      }

      if (error) {
        console.error("Failed to fetch branch shifts:", error);
        return;
      }

      const bMap = new Map<string, { ar: string; en: string }>();
      if (dbBranches) {
        for (const b of dbBranches as any[]) {
          if (b.id) bMap.set(b.id, { ar: b.name_ar || b.code, en: b.name_en || b.code });
          if (b.code) bMap.set(b.code, { ar: b.name_ar || b.code, en: b.name_en || b.code });
        }
      }

      const selLower = selectedBranchId.toLowerCase();
      const selCodeLower = (selectedBranchInfo.id || "").toLowerCase();
      const selUuidLower = (selectedBranchInfo.uuid || "").toLowerCase();
      const targetAr = selectedBranchInfo.ar.replace("فرع ", "").split("—")[0]?.trim().toLowerCase() || "";
      const targetEn = selectedBranchInfo.en.replace(" Branch", "").split("—")[0]?.trim().toLowerCase() || "";

      const branchUserIds = new Set(
        dbUsers
          .filter((u) => {
            const b = (u.branch || "").trim().toLowerCase();
            return (
              b === selLower ||
              (selCodeLower && b === selCodeLower) ||
              (selUuidLower && b === selUuidLower) ||
              (targetAr && b.includes(targetAr))
            );
          })
          .map((u) => u.id)
      );

      const matchingRows = (data || []).filter((row: any) => {
        const rawBr = String(row.branch_id || "").trim();
        const rawBrLower = rawBr.toLowerCase();
        const shiftNumLower = String(row.shift_number || "").toLowerCase();
        if (
          rawBr === selectedBranchId ||
          rawBrLower === selLower ||
          (selCodeLower && (rawBrLower === selCodeLower || rawBrLower.includes(selCodeLower) || shiftNumLower.includes(selCodeLower))) ||
          (selUuidLower && rawBrLower === selUuidLower) ||
          (targetAr && rawBrLower.includes(targetAr)) ||
          (targetEn && rawBrLower.includes(targetEn)) ||
          shiftNumLower.includes(selLower) ||
          (row.cashier_id && branchUserIds.has(String(row.cashier_id)))
        ) {
          return true;
        }
        const resolved = resolveBranchName(rawBr, bMap);
        return Boolean(
          resolved.ar === selectedBranchInfo.ar ||
            resolved.en === selectedBranchInfo.en ||
            (targetAr && resolved.ar.toLowerCase().includes(targetAr)) ||
            (targetEn && resolved.en.toLowerCase().includes(targetEn))
        );
      });

      const mapped: BranchShiftRow[] = matchingRows.map((row: any) => {
        const sNum = String(row.shift_number || row.id);
        const auditInfo = closeAuditByShift.get(sNum);
        return {
          id: String(row.id),
          shiftNumber: sNum,
          branchId: String(row.branch_id || selectedBranchId),
          cashierId: String(row.cashier_id || ""),
          cashierName: String(row.cashier_name || "كاشير"),
          openedAt: row.opened_at || row.created_at || new Date().toISOString(),
          closedAt: row.closed_at || null,
          openingCash: Number(row.opening_cash) || 0,
          closingCash: auditInfo?.actualCash,
          variance: auditInfo?.variance,
          cashSales: Number(row.cash_sales) || 0,
          cardSales: Number(row.card_sales) || 0,
          walletSales: Number(row.wallet_sales) || 0,
          totalSales: Number(row.total_sales) || 0,
          ordersCount: Number(row.orders_count) || 0,
          status: row.status === "closed" ? "closed" : "open",
          notes: row.notes || null,
        };
      });
      setShifts(mapped);
    } finally {
      setShiftsLoading(false);
    }
  }, [selectedBranchId, selectedBranchInfo, dbUsers]);

  useEffect(() => {
    fetchBranchShifts();
    const channel = supabase
      .channel(`branch_mgr_shifts_${selectedBranchId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "pos_shifts" }, () => {
        fetchBranchShifts();
      })
      .subscribe();
    return () => {
      try {
        supabase.removeChannel(channel);
      } catch {}
    };
  }, [fetchBranchShifts, selectedBranchId, selectedBranchInfo, dbUsers]);

  // Orders scoped to this branch (matches UUID, branch code like br-368, or normalized Arabic/English names)
  const todayKey = useMemo(() => getBusinessDateKey(new Date(), DEFAULT_OPERATING_WINDOW), []);
  const todayWindowLabel = useMemo(
    () =>
      formatBusinessWindowLabel(
        todayKey,
        todayKey,
        DEFAULT_OPERATING_WINDOW.opensAt,
        DEFAULT_OPERATING_WINDOW.closesAt,
        lang === "ar"
      ),
    [todayKey, lang]
  );
  const branchOrders = useMemo(() => {
    const selLower = selectedBranchId.trim().toLowerCase();
    const codeLower = (selectedBranchInfo.id || "").trim().toLowerCase();
    const uuidLower = (selectedBranchInfo.uuid || "").trim().toLowerCase();
    const arNorm = selectedBranchInfo.ar.trim().toLowerCase();
    const enNorm = selectedBranchInfo.en.trim().toLowerCase();
    const targetAr = arNorm.replace("فرع ", "").split("—")[0]?.trim() || "";
    const targetEn = enNorm.replace(" branch", "").split("—")[0]?.trim() || "";

    return (orders || []).filter((o) => {
      const bId = (o.branchId || "").trim().toLowerCase();
      const oAr = (o.branchName?.ar || "").trim().toLowerCase();
      const oEn = (o.branchName?.en || "").trim().toLowerCase();
      if (bId && (bId === selLower || bId === codeLower || bId === uuidLower)) return true;
      if (selLower && bId.includes(selLower)) return true;
      if (codeLower && bId.includes(codeLower)) return true;
      if (oAr && (oAr === arNorm || (targetAr.length >= 3 && oAr.includes(targetAr)))) return true;
      if (oEn && (oEn === enNorm || (targetEn.length >= 3 && oEn.includes(targetEn)))) return true;
      return false;
    });
  }, [orders, selectedBranchId, selectedBranchInfo]);

  const todayBranchOrders = useMemo(() => {
    return branchOrders.filter(
      (o) =>
        o.status !== "cancelled" &&
        isWithinBusinessWindow(
          o.createdAt,
          todayKey,
          todayKey,
          DEFAULT_OPERATING_WINDOW.opensAt,
          DEFAULT_OPERATING_WINDOW.closesAt
        )
    );
  }, [branchOrders, todayKey]);

  // Live shift metrics enriched with today's orders when open
  const enrichedShifts = useMemo(() => {
    return shifts.map((s) => {
      if (s.status !== "open") return s;
      const shiftStartMs = new Date(s.openedAt).getTime();
      const shiftOrders = branchOrders.filter((o) => {
        const oMs = new Date(o.createdAt).getTime();
        const sameCashier =
          o.cashierId === s.cashierId ||
          o.cashierName.includes(s.cashierName) ||
          s.cashierName.includes(o.cashierName);
        return oMs >= shiftStartMs - 60000 && sameCashier;
      });
      if (shiftOrders.length === 0) return s;
      const cashSales = shiftOrders
        .filter((o) => {
          const pm = String(o.paymentMethod || "").toLowerCase().trim();
          return pm === "cash" || pm === "كاش" || pm === "نقدي";
        })
        .reduce((acc, o) => acc + (Number(o.total) || 0), 0);
      const cardSales = shiftOrders
        .filter((o) => {
          const pm = String(o.paymentMethod || "").toLowerCase().trim();
          return (
            pm === "card" ||
            pm === "visa" ||
            pm === "visa_bank_misr" ||
            pm === "visa_talabat" ||
            pm === "mastercard" ||
            pm === "valu" ||
            pm === "pos_card"
          );
        })
        .reduce((acc, o) => acc + (Number(o.total) || 0), 0);
      const walletSales = shiftOrders
        .filter((o) => {
          const pm = String(o.paymentMethod || "").toLowerCase().trim();
          return pm === "wallet" || pm === "instapay" || pm === "fawry" || pm === "bank_transfer";
        })
        .reduce((acc, o) => acc + (Number(o.total) || 0), 0);
      const totalSales = shiftOrders.reduce((acc, o) => acc + (Number(o.total) || 0), 0);
      return {
        ...s,
        cashSales: Math.max(s.cashSales, cashSales),
        cardSales: Math.max(s.cardSales, cardSales),
        walletSales: Math.max(s.walletSales, walletSales),
        totalSales: Math.max(s.totalSales, totalSales),
        ordersCount: Math.max(s.ordersCount, shiftOrders.length),
      };
    });
  }, [shifts, branchOrders]);

  const openShifts = useMemo(() => enrichedShifts.filter((s) => s.status === "open"), [enrichedShifts]);

  // Branch staff (strictly real active users assigned to this branch + shift cashiers)
  const branchStaff = useMemo(() => {
    const selLower = selectedBranchId.trim().toLowerCase();
    const selCodeLower = (selectedBranchInfo.id || "").trim().toLowerCase();
    const selUuidLower = (selectedBranchInfo.uuid || "").trim().toLowerCase();
    const selAr = (selectedBranchInfo.ar || "").trim().toLowerCase();
    const selEn = (selectedBranchInfo.en || "").trim().toLowerCase();
    const targetAr = selAr.replace("فرع ", "").split("—")[0]?.trim() || "";
    const targetEn = selEn.replace(" branch", "").split("—")[0]?.trim() || "";
    const normalizePerson = (name: string) =>
      name.replace(/^كاشير\s+/, "").replace(/\s*\(\d+\)\s*$/, "").trim();

    const matchesSelectedBranch = (rawBranch?: string) => {
      if (!rawBranch) return false;
      const b = rawBranch.trim().toLowerCase();
      return (
        b === selLower ||
        (selCodeLower && b === selCodeLower) ||
        (selUuidLower && b === selUuidLower) ||
        (selAr && b === selAr) ||
        (selEn && b === selEn) ||
        (targetAr.length >= 3 && b.includes(targetAr)) ||
        (targetEn.length >= 3 && b.includes(targetEn))
      );
    };

    const staffMap = new Map<
      string,
      { id: string; name: string; role: string; onShift: boolean; shiftNumber?: string; todayOrders: number }
    >();

    // 1. Live users from Supabase profiles (fallback to orgUsers if dbUsers hasn't loaded yet)
    const sourceUsers =
      dbUsers.length > 0
        ? dbUsers
        : (orgUsers || [])
            .filter((u) => u.status !== "inactive")
            .map((u) => ({
              id: u.id,
              nameAr: u.name.ar || u.name.en || u.email,
              nameEn: u.name.en || u.name.ar || u.email,
              email: u.email,
              branch: u.branch || "",
              role: u.role,
            }));

    for (const u of sourceUsers) {
      if (!matchesSelectedBranch(u.branch)) continue;
      const uName = (lang === "en" ? u.nameEn || u.nameAr : u.nameAr || u.nameEn).trim();
      if (!uName || uName === "User" || uName === "HR") continue;
      const coreU = normalizePerson(uName);
      const activeShift = openShifts.find(
        (s) => s.cashierId === u.id || (coreU && normalizePerson(s.cashierName).includes(coreU))
      );
      const ordCount = todayBranchOrders.filter(
        (o) => o.cashierId === u.id || (coreU && normalizePerson(o.cashierName).includes(coreU))
      ).length;
      const rLower = (u.role || "").toLowerCase();
      staffMap.set(u.id, {
        id: u.id,
        name: uName || u.email,
        role:
          rLower === "branch_manager"
            ? pick("مدير الفرع", "Branch Manager")
            : rLower === "pos_cashier" || rLower === "cashier"
            ? pick("كاشير فرع", "Branch Cashier")
            : rLower === "admin"
            ? pick("مدير النظام", "Admin")
            : pick("موظف فرع", "Branch Staff"),
        onShift: Boolean(activeShift),
        ...(activeShift ? { shiftNumber: activeShift.shiftNumber } : {}),
        todayOrders: ordCount,
      });
    }

    // 2. Also include any active/recent shift cashiers not yet in staffMap
    for (const s of enrichedShifts) {
      const coreS = normalizePerson(s.cashierName);
      const existing = Array.from(staffMap.values()).find(
        (x) =>
          x.id === s.cashierId ||
          normalizePerson(x.name) === coreS ||
          normalizePerson(x.name).includes(coreS) ||
          coreS.includes(normalizePerson(x.name))
      );
      if (!existing) {
        const ordCount = todayBranchOrders.filter(
          (o) => o.cashierId === s.cashierId || normalizePerson(o.cashierName).includes(coreS)
        ).length;
        staffMap.set(s.cashierId || s.cashierName, {
          id: s.cashierId || s.cashierName,
          name: s.cashierName,
          role: pick("كاشير فرع", "Branch Cashier"),
          onShift: s.status === "open",
          ...(s.status === "open" ? { shiftNumber: s.shiftNumber } : {}),
          todayOrders: ordCount,
        });
      }
    }

    return Array.from(staffMap.values());
  }, [dbUsers, orgUsers, selectedBranchId, selectedBranchInfo, openShifts, enrichedShifts, todayBranchOrders, lang, pick]);

  // Branch KPIs
  const kpis = useMemo(() => {
    const todaySales = todayBranchOrders.reduce((s, o) => s + (Number(o.total) || 0), 0);
    const todayCash = todayBranchOrders
      .filter((o) => o.paymentMethod === "cash")
      .reduce((s, o) => s + (Number(o.total) || 0), 0);
    const drawerCash = openShifts.reduce((s, sh) => s + sh.openingCash + sh.cashSales, 0);
    const onShiftCount = branchStaff.filter((st) => st.onShift).length;
    return {
      todaySales,
      todayCash,
      drawerCash,
      onShiftCount,
      totalStaff: branchStaff.length,
      todayOrdersCount: todayBranchOrders.length,
    };
  }, [todayBranchOrders, openShifts, branchStaff]);

  // Filtered Branch Orders
  const cashierFilterOptions = useMemo(() => {
    const set = new Set<string>();
    branchOrders.forEach((o) => {
      if (o.cashierName) set.add(o.cashierName);
    });
    return Array.from(set);
  }, [branchOrders]);

  const matchesBmDateTimeWindow = useCallback(
    (createdAt?: string) => {
      if (filterFromDate || filterToDate) {
        const ymdHm = extractCairoYmdHmBm(createdAt);
        if (ymdHm) {
          const orderStamp = `${ymdHm.ymd} ${ymdHm.hm}`;
          const endBase = filterToDate || filterFromDate;
          const isOvernight = Boolean(filterTimeFrom && filterTimeTo && filterTimeTo <= filterTimeFrom);
          const endDate = endBase ? (isOvernight ? addDaysYmdBm(endBase, 1) : endBase) : "";
          if (filterFromDate && orderStamp < `${filterFromDate} ${filterTimeFrom || "00:00"}`) return false;
          if (endDate && orderStamp > `${endDate} ${filterTimeTo || "23:59"}`) return false;
          return true;
        }
        const dKey = getCairoDateKey(createdAt || "");
        if (!dKey) return false;
        if (filterFromDate && dKey < filterFromDate) return false;
        if (filterToDate && dKey > filterToDate) return false;
        return true;
      }
      if (filterTimeFrom || filterTimeTo) {
        const ymdHm = extractCairoYmdHmBm(createdAt);
        if (!ymdHm) return false;
        const hm = ymdHm.hm;
        if (filterTimeFrom && filterTimeTo) {
          if (filterTimeFrom <= filterTimeTo) {
            return hm >= filterTimeFrom && hm <= filterTimeTo;
          }
          return hm >= filterTimeFrom || hm <= filterTimeTo;
        }
        if (filterTimeFrom && hm < filterTimeFrom) return false;
        if (filterTimeTo && hm > filterTimeTo) return false;
      }
      return true;
    },
    [filterFromDate, filterToDate, filterTimeFrom, filterTimeTo]
  );

  const filteredBranchOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return branchOrders.filter((o) => {
      if (!matchesBmDateTimeWindow(o.createdAt)) return false;
      if (q) {
        const hay = `${o.orderNumber} ${o.cashierName} ${o.customerName} ${o.customerPhone || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (selectedCashierFilter !== "all" && o.cashierName !== selectedCashierFilter) return false;
      if (selectedChannelFilter !== "all" && o.orderPlatform !== selectedChannelFilter) return false;
      if (selectedPaymentFilter !== "all" && o.paymentMethod !== selectedPaymentFilter) return false;
      return true;
    });
  }, [branchOrders, matchesBmDateTimeWindow, orderSearch, selectedCashierFilter, selectedChannelFilter, selectedPaymentFilter]);

  useEffect(() => {
    setOrdersPage(1);
  }, [selectedBranchId, orderSearch, selectedCashierFilter, selectedChannelFilter, selectedPaymentFilter, filterFromDate, filterToDate, filterTimeFrom, filterTimeTo]);

  const totalOrdersPages = Math.max(1, Math.ceil(filteredBranchOrders.length / ORDERS_PER_PAGE));
  const safeOrdersPage = Math.min(ordersPage, totalOrdersPages);
  const paginatedBranchOrders = useMemo(() => {
    const start = (safeOrdersPage - 1) * ORDERS_PER_PAGE;
    return filteredBranchOrders.slice(start, start + ORDERS_PER_PAGE);
  }, [filteredBranchOrders, safeOrdersPage]);

  // --- Branch Related Orders Report (Payment Methods, Cashiers, Items) ---
  const reportOrders = useMemo(() => {
    return branchOrders.filter((o) => matchesBmDateTimeWindow(o.createdAt));
  }, [branchOrders, matchesBmDateTimeWindow]);

  const getEffectiveOrderBucket = (o: AdminPosOrder): string => {
    if (o.paymentMethod === "talabat" || o.orderPlatform === "talabat") return "talabat";
    if (o.paymentMethod === "waffarha_voucher" || o.orderPlatform === "waffarha") return "waffarha_voucher";
    return o.paymentMethod || "cash";
  };

  const paymentReport = useMemo(() => {
    const defs = [
      {
        key: "cash",
        ar: "كاش",
        en: "Cash",
        emoji: "",
        cardCls:
          "border-emerald-200/90 dark:border-emerald-800/60 bg-gradient-to-br from-emerald-50/90 via-white to-emerald-100/70 dark:from-emerald-950/30 dark:via-card dark:to-emerald-900/20",
        titleCls: "text-emerald-700 dark:text-emerald-300",
        pillCls: "border-emerald-200/90 text-emerald-700 dark:text-emerald-300 dark:border-emerald-700/60",
        iconBoxCls: "bg-emerald-100/90 text-emerald-600 dark:bg-emerald-900/40 dark:text-emerald-300",
        waveColor: "#34d399",
        IconComp: Banknote,
      },
      {
        key: "card",
        ar: "فيزا / شبكة",
        en: "Visa / Card",
        emoji: "💳 ",
        cardCls:
          "border-blue-200/90 dark:border-blue-800/60 bg-gradient-to-br from-blue-50/90 via-white to-blue-100/70 dark:from-blue-950/30 dark:via-card dark:to-blue-900/20",
        titleCls: "text-blue-700 dark:text-blue-300",
        pillCls: "border-blue-200/90 text-blue-700 dark:text-blue-300 dark:border-blue-700/60",
        iconBoxCls: "bg-blue-100/90 text-blue-600 dark:bg-blue-900/40 dark:text-blue-300",
        waveColor: "#60a5fa",
        IconComp: CreditCard,
      },
      {
        key: "wallet",
        ar: "محفظة / إنستاباي",
        en: "Wallet",
        emoji: "📱 ",
        cardCls:
          "border-purple-200/90 dark:border-purple-800/60 bg-gradient-to-br from-purple-50/90 via-white to-purple-100/70 dark:from-purple-950/30 dark:via-card dark:to-purple-900/20",
        titleCls: "text-purple-700 dark:text-purple-300",
        pillCls: "border-purple-200/90 text-purple-700 dark:text-purple-300 dark:border-purple-700/60",
        iconBoxCls: "bg-purple-100/90 text-purple-600 dark:bg-purple-900/40 dark:text-purple-300",
        waveColor: "#a855f7",
        IconComp: Smartphone,
      },
      {
        key: "talabat",
        ar: "تطبيق طلبات",
        en: "Talabat",
        emoji: "🛵 ",
        cardCls:
          "border-orange-200/90 dark:border-orange-800/60 bg-gradient-to-br from-orange-50/90 via-white to-orange-100/70 dark:from-orange-950/30 dark:via-card dark:to-orange-900/20",
        titleCls: "text-orange-700 dark:text-orange-300",
        pillCls: "border-orange-200/90 text-orange-700 dark:text-orange-300 dark:border-orange-700/60",
        iconBoxCls: "bg-orange-100/90 text-orange-600 dark:bg-orange-900/40 dark:text-orange-300",
        waveColor: "#fb923c",
        IconComp: Package,
      },
      {
        key: "waffarha_voucher",
        ar: "قسيمة وفرها",
        en: "Waffarha",
        emoji: "🎟️ ",
        cardCls:
          "border-rose-200/90 dark:border-rose-800/60 bg-gradient-to-br from-rose-50/90 via-white to-rose-100/70 dark:from-rose-950/30 dark:via-card dark:to-rose-900/20",
        titleCls: "text-rose-700 dark:text-rose-300",
        pillCls: "border-rose-200/90 text-rose-700 dark:text-rose-300 dark:border-rose-700/60",
        iconBoxCls: "bg-rose-100/90 text-rose-600 dark:bg-rose-900/40 dark:text-rose-300",
        waveColor: "#fb7185",
        IconComp: ShoppingCart,
      },
      {
        key: "visa_bank_misr",
        ar: "فيزا بنك مصر",
        en: "Visa Bank Misr",
        emoji: "🏦 ",
        cardCls:
          "border-sky-200/90 dark:border-sky-800/60 bg-gradient-to-br from-sky-50/90 via-white to-sky-100/70 dark:from-sky-950/30 dark:via-card dark:to-sky-900/20",
        titleCls: "text-sky-700 dark:text-sky-300",
        pillCls: "border-sky-200/90 text-sky-700 dark:text-sky-300 dark:border-sky-700/60",
        iconBoxCls: "bg-sky-100/90 text-sky-600 dark:bg-sky-900/40 dark:text-sky-300",
        waveColor: "#38bdf8",
        IconComp: CreditCard,
      },
      {
        key: "visa_talabat",
        ar: "فيزا طلبات",
        en: "Visa Talabat",
        emoji: "🛵 ",
        cardCls:
          "border-amber-200/90 dark:border-amber-800/60 bg-gradient-to-br from-amber-50/90 via-white to-amber-100/70 dark:from-amber-950/30 dark:via-card dark:to-amber-900/20",
        titleCls: "text-amber-700 dark:text-amber-300",
        pillCls: "border-amber-200/90 text-amber-700 dark:text-amber-300 dark:border-amber-700/60",
        iconBoxCls: "bg-amber-100/90 text-amber-600 dark:bg-amber-900/40 dark:text-amber-300",
        waveColor: "#fbbf24",
        IconComp: CreditCard,
      },
      {
        key: "bank_transfer",
        ar: "تحويل بنكي",
        en: "Bank Transfer",
        emoji: "🏦 ",
        cardCls:
          "border-teal-200/90 dark:border-teal-800/60 bg-gradient-to-br from-teal-50/90 via-white to-teal-100/70 dark:from-teal-950/30 dark:via-card dark:to-teal-900/20",
        titleCls: "text-teal-700 dark:text-teal-300",
        pillCls: "border-teal-200/90 text-teal-700 dark:text-teal-300 dark:border-teal-700/60",
        iconBoxCls: "bg-teal-100/90 text-teal-600 dark:bg-teal-900/40 dark:text-teal-300",
        waveColor: "#2dd4bf",
        IconComp: Wallet,
      },
      {
        key: "fawry",
        ar: "فوري / أمان",
        en: "Fawry",
        emoji: "⚡ ",
        cardCls:
          "border-yellow-200/90 dark:border-yellow-800/60 bg-gradient-to-br from-yellow-50/90 via-white to-yellow-100/70 dark:from-yellow-950/30 dark:via-card dark:to-yellow-900/20",
        titleCls: "text-yellow-700 dark:text-yellow-300",
        pillCls: "border-yellow-200/90 text-yellow-700 dark:text-yellow-300 dark:border-yellow-700/60",
        iconBoxCls: "bg-yellow-100/90 text-yellow-600 dark:bg-yellow-900/40 dark:text-yellow-300",
        waveColor: "#facc15",
        IconComp: Smartphone,
      },
      {
        key: "voucher",
        ar: "قسيمة / كوبون",
        en: "Voucher",
        emoji: "🎫 ",
        cardCls:
          "border-pink-200/90 dark:border-pink-800/60 bg-gradient-to-br from-pink-50/90 via-white to-pink-100/70 dark:from-pink-950/30 dark:via-card dark:to-pink-900/20",
        titleCls: "text-pink-700 dark:text-pink-300",
        pillCls: "border-pink-200/90 text-pink-700 dark:text-pink-300 dark:border-pink-700/60",
        iconBoxCls: "bg-pink-100/90 text-pink-600 dark:bg-pink-900/40 dark:text-pink-300",
        waveColor: "#f472b6",
        IconComp: ShoppingCart,
      },
      {
        key: "valu",
        ar: "تقسيط فاليو",
        en: "ValU",
        emoji: "🛍️ ",
        cardCls:
          "border-indigo-200/90 dark:border-indigo-800/60 bg-gradient-to-br from-indigo-50/90 via-white to-indigo-100/70 dark:from-indigo-950/30 dark:via-card dark:to-indigo-900/20",
        titleCls: "text-indigo-700 dark:text-indigo-300",
        pillCls: "border-indigo-200/90 text-indigo-700 dark:text-indigo-300 dark:border-indigo-700/60",
        iconBoxCls: "bg-indigo-100/90 text-indigo-600 dark:bg-indigo-900/40 dark:text-indigo-300",
        waveColor: "#818cf8",
        IconComp: CreditCard,
      },
      {
        key: "split",
        ar: "دفع مجزأ",
        en: "Split",
        emoji: "🔄 ",
        cardCls:
          "border-cyan-200/90 dark:border-cyan-800/60 bg-gradient-to-br from-cyan-50/90 via-white to-cyan-100/70 dark:from-cyan-950/30 dark:via-card dark:to-cyan-900/20",
        titleCls: "text-cyan-700 dark:text-cyan-300",
        pillCls: "border-cyan-200/90 text-cyan-700 dark:text-cyan-300 dark:border-cyan-700/60",
        iconBoxCls: "bg-cyan-100/90 text-cyan-600 dark:bg-cyan-900/40 dark:text-cyan-300",
        waveColor: "#22d3ee",
        IconComp: Wallet,
      },
      {
        key: "credit",
        ar: "آجل / حساب عميل",
        en: "Credit",
        emoji: "🏢 ",
        cardCls:
          "border-slate-200/90 dark:border-slate-700/60 bg-gradient-to-br from-slate-50/90 via-white to-slate-100/70 dark:from-slate-900/40 dark:via-card dark:to-slate-800/20",
        titleCls: "text-slate-700 dark:text-slate-300",
        pillCls: "border-slate-200/90 text-slate-700 dark:text-slate-300 dark:border-slate-600/60",
        iconBoxCls: "bg-slate-100/90 text-slate-600 dark:bg-slate-800/60 dark:text-slate-300",
        waveColor: "#94a3b8",
        IconComp: Wallet,
      },
    ];
    const counts = new Map<string, { count: number; total: number }>();
    const knownKeys = new Set(defs.map((d) => d.key));
    const extraCounts = new Map<string, { count: number; total: number; label: string }>();

    for (const o of reportOrders) {
      const bucket = getEffectiveOrderBucket(o);
      const amt = Number(o.total) || 0;
      if (knownKeys.has(bucket)) {
        const cur = counts.get(bucket) || { count: 0, total: 0 };
        cur.count += 1;
        cur.total += amt;
        counts.set(bucket, cur);
      } else {
        const rawLabel =
          o.paymentMethodLabel && !/^custom_\d+$/i.test(o.paymentMethodLabel)
            ? o.paymentMethodLabel
            : bucket === "custom_1798313018345"
            ? "فيزا (مخصص)"
            : bucket === "custom_1798315874844"
            ? "إنستاباي (مخصص)"
            : bucket;
        const cur = extraCounts.get(bucket) || { count: 0, total: 0, label: rawLabel };
        cur.count += 1;
        cur.total += amt;
        extraCounts.set(bucket, cur);
      }
    }

    const baseCards = defs.map((d) => ({
      ...d,
      count: counts.get(d.key)?.count || 0,
      total: counts.get(d.key)?.total || 0,
    }));

    const extraCards = Array.from(extraCounts.entries()).map(([key, info]) => ({
      key,
      ar: info.label,
      en: info.label,
      emoji: "💳 ",
      cardCls:
        "border-slate-200/90 dark:border-slate-700/60 bg-gradient-to-br from-slate-50/90 via-white to-slate-100/70 dark:from-slate-900/40 dark:via-card dark:to-slate-800/20",
      titleCls: "text-slate-700 dark:text-slate-300",
      pillCls: "border-slate-200/90 text-slate-700 dark:text-slate-300 dark:border-slate-600/60",
      iconBoxCls: "bg-slate-100/90 text-slate-600 dark:bg-slate-800/60 dark:text-slate-300",
      waveColor: "#94a3b8",
      IconComp: CreditCard,
      count: info.count,
      total: info.total,
    }));

    const cards = [...baseCards, ...extraCards];
    return { cards, otherCount: 0, otherTotal: 0, totalOrders: reportOrders.length };
  }, [reportOrders]);

  const cashierReport = useMemo(() => {
    const map = new Map<
      string,
      {
        cashierName: string;
        ordersCount: number;
        totalSales: number;
        cashTotal: number;
        cardTotal: number;
        walletTotal: number;
        waffarhaTotal: number;
        talabatTotal: number;
        fawryTotal: number;
        valuTotal: number;
        splitTotal: number;
        creditTotal: number;
        otherTotal: number;
      }
    >();
    for (const o of reportOrders) {
      const name = o.cashierName || "كاشير";
      const cur = map.get(name) || {
        cashierName: name,
        ordersCount: 0,
        totalSales: 0,
        cashTotal: 0,
        cardTotal: 0,
        walletTotal: 0,
        waffarhaTotal: 0,
        talabatTotal: 0,
        fawryTotal: 0,
        valuTotal: 0,
        splitTotal: 0,
        creditTotal: 0,
        otherTotal: 0,
      };
      const amt = Number(o.total) || 0;
      const bucket = getEffectiveOrderBucket(o);
      cur.ordersCount += 1;
      cur.totalSales += amt;
      if (bucket === "cash") cur.cashTotal += amt;
      else if (bucket === "card" || bucket === "visa") cur.cardTotal += amt;
      else if (bucket === "wallet") cur.walletTotal += amt;
      else if (bucket === "waffarha_voucher" || bucket === "waffarha") cur.waffarhaTotal += amt;
      else if (bucket === "talabat") cur.talabatTotal += amt;
      else if (bucket === "fawry") cur.fawryTotal += amt;
      else if (bucket === "valu") cur.valuTotal += amt;
      else if (bucket === "split") cur.splitTotal += amt;
      else if (bucket === "credit") cur.creditTotal += amt;
      else cur.otherTotal += amt;
      map.set(name, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.totalSales - a.totalSales);
  }, [reportOrders]);

  const itemsReport = useMemo(() => {
    const map = new Map<string, { key: string; sku: string; nameAr: string; nameEn: string; qty: number; revenue: number }>();
    for (const o of reportOrders) {
      for (const it of o.items || []) {
        const key = it.sku || it.name?.ar || it.id;
        const cur = map.get(key) || {
          key,
          sku: it.sku || "-",
          nameAr: it.name?.ar || it.sku || "صنف",
          nameEn: it.name?.en || it.name?.ar || it.sku || "Item",
          qty: 0,
          revenue: 0,
        };
        cur.qty += Number(it.quantity) || 0;
        cur.revenue += Number(it.totalPrice) || 0;
        map.set(key, cur);
      }
    }
    return Array.from(map.values()).sort((a, b) => b.revenue - a.revenue);
  }, [reportOrders]);

  const buildReportExportPayload = () => {
    const periodMap: Record<typeof reportPeriod, { ar: string; en: string }> = {
      today: { ar: "اليوم", en: "Today" },
      "7d": { ar: "آخر 7 أيام", en: "Last 7 Days" },
      month: { ar: "هذا الشهر", en: "This Month" },
      custom: { ar: `${filterFromDate || "—"} → ${filterToDate || "—"}`, en: `${filterFromDate || "—"} → ${filterToDate || "—"}` },
      all: { ar: "كل الفترات", en: "All Time" },
    };
    const periodLabel = periodMap[reportPeriod];
    return {
      branchNameAr: selectedBranchInfo.ar,
      branchNameEn: selectedBranchInfo.en,
      periodLabelAr: periodLabel.ar,
      periodLabelEn: periodLabel.en,
      generatedBy: (lang === "en" ? currentUser.name.en : currentUser.name.ar) || currentUser.email,
      lang,
      orders: reportOrders,
      paymentCards: paymentReport.cards.map((c) => ({
        key: c.key,
        ar: c.ar,
        en: c.en,
        count: c.count,
        total: c.total,
      })),
      otherPaymentCount: paymentReport.otherCount,
      otherPaymentTotal: paymentReport.otherTotal,
      cashierRows: cashierReport,
      itemRows: itemsReport,
    };
  };

  const handleTriggerOpenShift = (presetStaff?: { id: string; name: string }) => {
    setOpenShiftCashierName(presetStaff?.name || "");
    setOpenShiftCashierId(presetStaff?.id || `cashier_${selectedBranchId}`);
    setOpenShiftAmount("2000");
    setOpenShiftModal(true);
  };

  const handleConfirmOpenShift = async () => {
    const cName = openShiftCashierName.trim();
    if (!cName) {
      toast.error(pick("يرجى إدخال اسم الكاشير", "Please enter cashier name"));
      return;
    }
    const openingCash = Math.max(0, Number(openShiftAmount) || 0);
    const shiftNumber = `SHIFT-${selectedBranchId.slice(0, 4).toUpperCase()}-${Date.now().toString(36).slice(-4).toUpperCase()}`;

    setSubmittingOpen(true);
    try {
      const { error } = await supabase.from("pos_shifts").insert({
        shift_number: shiftNumber,
        branch_id: selectedBranchId,
        cashier_id: openShiftCashierId || `cashier_${selectedBranchId}`,
        cashier_name: cName,
        status: "open",
        opening_cash: openingCash,
        opened_at: new Date().toISOString(),
        total_sales: 0,
        cash_sales: 0,
        card_sales: 0,
        wallet_sales: 0,
        orders_count: 0,
      });
      if (error) {
        toast.error(error.message);
        return;
      }
      toast.success(pick(`تم فتح الوردية ${shiftNumber} بنجاح`, `Shift ${shiftNumber} opened successfully`));
      setOpenShiftModal(false);
      await fetchBranchShifts();
    } finally {
      setSubmittingOpen(false);
    }
  };

  const handleAcceptOpeningCash = async (sh: BranchShiftRow) => {
    try {
      const managerName =
        typeof currentUser.name === "string"
          ? currentUser.name
          : pick(currentUser.name.ar, currentUser.name.en);
      const approvedNote = `[OPENING_APPROVED by ${managerName} @ ${new Date().toISOString()}]`;
      const { error } = await (supabase as any)
        .from("pos_shifts")
        .update({ notes: approvedNote, updated_at: new Date().toISOString() })
        .eq("id", sh.id);
      if (error) {
        toast.error(pick("تعذر اعتماد الرصيد الافتتاحي", "Failed to accept opening cash"));
        return;
      }
      await (supabase as any).from("audit_log").insert({
        action: "OPENING_CASH_APPROVED",
        actor_name: managerName,
        entity: "pos_shifts",
        entity_id: sh.shiftNumber,
        source: "human",
        payload: {
          branch_id: sh.branchId,
          cashier_id: sh.cashierId,
          cashier_name: sh.cashierName,
          opening_cash: sh.openingCash,
        },
      });
      setShifts((prev) =>
        prev.map((row) => (row.id === sh.id ? { ...row, notes: approvedNote } : row))
      );
      toast.success(
        pick(
          `تم قبول واعتماد الرصيد الافتتاحي (${money(sh.openingCash)}) للكاشير ${sh.cashierName}`,
          `Accepted opening cash (${money(sh.openingCash)}) for ${sh.cashierName}`
        )
      );
    } catch {
      toast.error(pick("حدث خطأ أثناء اعتماد الرصيد الافتتاحي", "Error accepting opening cash"));
    }
  };

  const handleOpenCloseModal = (sh: BranchShiftRow) => {
    setShiftToClose(sh);
    setCountedCashInput("");
    setCloseNotesInput("");
  };

  const handleConfirmCloseShift = async () => {
    if (!shiftToClose) return;
    const actualCash = Number(countedCashInput);
    if (countedCashInput.trim() === "" || isNaN(actualCash) || actualCash < 0) {
      toast.error(pick("يرجى إدخال النقدية الفعلية بالدرج", "Please enter valid counted cash"));
      return;
    }
    const expectedCash = shiftToClose.openingCash + shiftToClose.cashSales;
    const variance = actualCash - expectedCash;
    const statusLabel = variance === 0 ? "balanced" : variance > 0 ? "surplus" : "shortage";

    setSubmittingClose(true);
    try {
      await supabase.from("audit_log").insert({
        action:
          statusLabel === "shortage"
            ? "SHIFT_CLOSE_SHORTAGE"
            : statusLabel === "surplus"
            ? "SHIFT_CLOSE_SURPLUS"
            : "SHIFT_CLOSE_BALANCED",
        actor_name: `${pick("مدير الفرع", "Branch Manager")} — ${shiftToClose.cashierName}`,
        entity: "pos_shifts",
        entity_id: shiftToClose.shiftNumber,
        source: "human",
        payload: {
          branch_id: selectedBranchId,
          cashier_name: shiftToClose.cashierName,
          opening_cash: shiftToClose.openingCash,
          cash_sales: shiftToClose.cashSales,
          card_sales: shiftToClose.cardSales,
          wallet_sales: shiftToClose.walletSales,
          total_sales: shiftToClose.totalSales,
          expected_cash: expectedCash,
          actual_cash: actualCash,
          variance,
          notes: closeNotesInput || "Closed by Branch Manager",
          closed_at: new Date().toISOString(),
        },
      });

      const closedAtIso = new Date().toISOString();
      await supabase
        .from("pos_shifts")
        .update({
          status: "closed",
          closed_at: closedAtIso,
          total_sales: shiftToClose.totalSales,
          cash_sales: shiftToClose.cashSales,
          card_sales: shiftToClose.cardSales,
          wallet_sales: shiftToClose.walletSales,
          orders_count: shiftToClose.ordersCount,
          notes: closeNotesInput || shiftToClose.notes || null,
          updated_at: closedAtIso,
        })
        .eq("shift_number", shiftToClose.shiftNumber);

      setLastClosedShiftReport({
        shiftNumber: shiftToClose.shiftNumber,
        cashierName: shiftToClose.cashierName,
        openingCash: shiftToClose.openingCash,
        cashSales: shiftToClose.cashSales,
        cardSales: shiftToClose.cardSales,
        walletSales: shiftToClose.walletSales,
        totalSales: shiftToClose.totalSales,
        ordersCount: shiftToClose.ordersCount,
        expectedCash,
        actualCash,
        variance,
        notes: closeNotesInput || "",
        closedAt: closedAtIso,
      });

      toast.success(
        pick(`تم اعتماد وإغلاق وردية ${shiftToClose.cashierName} — تم فتح تقرير التقفيل`, `Shift closed for ${shiftToClose.cashierName} — Closing report opened`)
      );
      setShiftToClose(null);
      setActiveTab("day_closing_report");
      await fetchBranchShifts();
    } catch (err) {
      console.error(err);
      toast.error(pick("حدث خطأ أثناء إغلاق الوردية", "Error closing shift"));
    } finally {
      setSubmittingClose(false);
    }
  };

  // Non-admin branch managers see the unified zero-money Operations Hub
  // (Dashboard + Zero-Money Orders List + Shifts Open/Close + Blind Cash Denominations Daily Closing)
  if (!isAdmin) {
    return (
      <>
        <BranchManagerOpsHub
          branchId={selectedBranchId}
          branchNameAr={selectedBranchInfo.ar}
          branchNameEn={selectedBranchInfo.en}
          branchOrders={branchOrders}
          todayBranchOrders={todayBranchOrders}
          shifts={enrichedShifts}
          onRefresh={() => {
            void refreshOrders();
            void fetchBranchShifts();
          }}
          onOpenNewShift={() => {
            if (branchStaff.length > 0 && !openShiftCashierName) {
              setOpenShiftCashierName(branchStaff[0].name);
              setOpenShiftCashierId(branchStaff[0].id);
            }
            setOpenShiftModal(true);
          }}
          onRequestCloseShift={(sh) => handleOpenCloseModal(sh)}
        />

        {/* Modal: Open Shift (accessible for branch managers) */}
        {openShiftModal &&
          typeof document !== "undefined" &&
          createPortal(
            <div className="fixed inset-0 z-[100] bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
              <div className="bg-card text-card-foreground rounded-2xl border border-border max-w-md w-full p-5 space-y-4 shadow-xl">
                <div className="flex items-center justify-between">
                  <h3 className="font-black text-base flex items-center gap-2">
                    <Unlock className="w-5 h-5 text-emerald-600" />
                    <span>{pick("فتح وردية جديدة بالفرع", "Open New Branch Shift")}</span>
                  </h3>
                  <button
                    type="button"
                    onClick={() => setOpenShiftModal(false)}
                    className="text-muted-foreground hover:text-foreground text-sm font-bold cursor-pointer"
                  >
                    ✕
                  </button>
                </div>

                <div className="space-y-3 text-xs">
                  <div>
                    <label className="block font-bold mb-1">
                      {pick("اسم الكاشير / الموظف", "Cashier / Staff Name")}
                    </label>
                    {branchStaff.length > 0 ? (
                      <select
                        value={openShiftCashierName}
                        onChange={(e) => {
                          const chosen = branchStaff.find((s) => s.name === e.target.value);
                          setOpenShiftCashierName(e.target.value);
                          setOpenShiftCashierId(chosen?.id || "");
                        }}
                        className="w-full rounded-xl border border-border bg-background px-3 py-2 font-semibold outline-none focus:border-primary cursor-pointer"
                      >
                        {branchStaff.map((s) => (
                          <option key={s.id || s.name} value={s.name}>
                            {s.name} — {s.role}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="text"
                        value={openShiftCashierName}
                        onChange={(e) => setOpenShiftCashierName(e.target.value)}
                        placeholder={pick("مثال: حسام حسن", "e.g. Hossam Hassan")}
                        className="w-full rounded-xl border border-border bg-background px-3 py-2 font-semibold"
                      />
                    )}
                  </div>
                  <div>
                    <label className="block font-bold mb-1">
                      {pick("الرصيد الافتتاحي بالدرج (ج.م)", "Opening Drawer Cash")}
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={openShiftAmount}
                      onChange={(e) => setOpenShiftAmount(e.target.value)}
                      className="w-full rounded-xl border border-border bg-background px-3 py-2 font-mono font-bold"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <Btn variant="outline" size="sm" onClick={() => setOpenShiftModal(false)}>
                    {pick("إلغاء", "Cancel")}
                  </Btn>
                  <Btn size="sm" onClick={handleConfirmOpenShift} disabled={submittingOpen}>
                    {submittingOpen
                      ? pick("جاري الفتح...", "Opening...")
                      : pick("تأكيد فتح الوردية", "Confirm Open Shift")}
                  </Btn>
                </div>
              </div>
            </div>,
            document.body
          )}

        {/* Modal: Blind Close Shift (no system expected sales shown to branch manager) */}
        {shiftToClose &&
          typeof document !== "undefined" &&
          createPortal(
            <div className="fixed inset-0 z-[100] bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
              <div className="bg-card text-card-foreground rounded-2xl border border-border max-w-md w-full p-5 space-y-4 shadow-xl">
                <div className="flex items-center justify-between">
                  <h3 className="font-black text-base flex items-center gap-2">
                    <Lock className="w-5 h-5 text-rose-600" />
                    <span>{pick(`إغلاق الوردية — ${shiftToClose.cashierName}`, `Close Shift — ${shiftToClose.cashierName}`)}</span>
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShiftToClose(null)}
                    className="text-muted-foreground hover:text-foreground text-sm font-bold cursor-pointer"
                  >
                    ✕
                  </button>
                </div>

                <div className="space-y-3 text-xs">
                  <div>
                    <label className="block font-bold mb-1">
                      {pick("الكاش الفعلي المعدود بالدرج (ج.م)", "Actual Counted Cash (EGP)")}
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={countedCashInput}
                      onChange={(e) => setCountedCashInput(e.target.value)}
                      placeholder="0"
                      className="w-full rounded-xl border border-border bg-background px-3 py-2 font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="block font-bold mb-1">{pick("ملاحظات الإغلاق", "Closing Notes")}</label>
                    <textarea
                      value={closeNotesInput}
                      onChange={(e) => setCloseNotesInput(e.target.value)}
                      rows={2}
                      className="w-full rounded-xl border border-border bg-background px-3 py-2"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <Btn variant="outline" size="sm" onClick={() => setShiftToClose(null)}>
                    {pick("إلغاء", "Cancel")}
                  </Btn>
                  <Btn size="sm" onClick={handleConfirmCloseShift} disabled={submittingClose}>
                    {submittingClose
                      ? pick("جاري الإغلاق...", "Closing...")
                      : pick("تأكيد إغلاق الوردية", "Confirm Close Shift")}
                  </Btn>
                </div>
              </div>
            </div>,
            document.body
          )}
      </>
    );
  }

  return (
    <div className="space-y-5">
      {/* Top Hero Header */}
      <div className="surface-panel rounded-2xl border border-border/80 bg-gradient-to-l from-card via-card to-primary/5 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4 shadow-xs">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-primary/10 border border-primary/20 text-primary flex items-center justify-center shrink-0">
            <Store className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg sm:text-xl font-black text-foreground tracking-tight">
                {pick("لوحة تحكم مدير الفرع", "Branch Manager Panel")}
              </h1>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/25">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                {pick("مباشر", "Live")}
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              {pick(
                `تقارير التحصيل والأصناف، سجل الطلبات، وإدارة الورديات — ${selectedBranchInfo.ar}`,
                `Collection & item reports, order log, and shift control — ${selectedBranchInfo.en}`
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 bg-background border border-border rounded-xl px-3 py-1.5 shadow-2xs">
            <Building2 className="w-4 h-4 text-primary shrink-0" />
            {isAdmin ? (
              <select
                value={selectedBranchId}
                onChange={(e) => setSelectedBranchId(e.target.value)}
                className="bg-transparent text-xs font-bold focus:outline-none cursor-pointer"
              >
                {branchOptions.map((b) => (
                  <option key={b.id} value={b.id}>
                    {lang === "en" ? b.en : b.ar}
                  </option>
                ))}
              </select>
            ) : (
              <span className="text-xs font-bold">
                {lang === "en" ? selectedBranchInfo.en : selectedBranchInfo.ar}
              </span>
            )}
          </div>

          <Btn
            variant="outline"
            size="sm"
            onClick={() => {
              fetchBranches();
              fetchBranchUsers();
              fetchBranchShifts();
              refreshOrders();
            }}
            className="gap-1.5 text-xs rounded-xl"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${ordersLoading || refreshing || shiftsLoading ? "animate-spin" : ""}`} />
            <span>{pick("تحديث", "Refresh")}</span>
          </Btn>

          {canOpenShift && (
            <Btn size="sm" onClick={() => handleTriggerOpenShift()} className="gap-1.5 text-xs rounded-xl shadow-xs">
              <Plus className="w-3.5 h-3.5" />
              <span>{pick("فتح وردية جديدة", "Open New Shift")}</span>
            </Btn>
          )}
        </div>
      </div>

      {/* Data Source & Unified Business Window Label */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-xl border border-border/70 bg-muted/30 text-[11px] font-bold text-muted-foreground">
        <span>
          {pick("مصدر البيانات: طلبات نقاط البيع (POS)", "Data Source: Live POS Orders")}
        </span>
        <span>{todayWindowLabel}</span>
      </div>

      {/* 4 KPI Cards (matching soft gradient + wave UI/UX) */}
      <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            key: "sales",
            title: pick("مبيعات الفرع اليوم", "Today's Branch Sales"),
            value: money(kpis.todaySales),
            badge: pick(`كاش اليوم: ${money(kpis.todayCash)}`, `Cash: ${money(kpis.todayCash)}`),
            cardCls:
              "border-rose-200/90 dark:border-rose-800/60 bg-gradient-to-br from-rose-50/90 via-white to-rose-100/70 dark:from-rose-950/30 dark:via-card dark:to-rose-900/20",
            titleCls: "text-rose-700 dark:text-rose-300",
            pillCls: "border-rose-200/90 text-rose-700 dark:text-rose-300 dark:border-rose-700/60",
            iconBoxCls: "bg-rose-100/90 text-rose-600 dark:bg-rose-900/40 dark:text-rose-300",
            waveColor: "#fb7185",
            IconComp: DollarSign,
          },
          {
            key: "drawer",
            title: pick("النقدية بالدرج (مفتوحة)", "Cash in Open Drawers"),
            value: money(kpis.drawerCash),
            badge: pick(`${openShifts.length} وردية مفتوحة`, `${openShifts.length} open shifts`),
            cardCls:
              "border-emerald-200/90 dark:border-emerald-800/60 bg-gradient-to-br from-emerald-50/90 via-white to-emerald-100/70 dark:from-emerald-950/30 dark:via-card dark:to-emerald-900/20",
            titleCls: "text-emerald-700 dark:text-emerald-300",
            pillCls: "border-emerald-200/90 text-emerald-700 dark:text-emerald-300 dark:border-emerald-700/60",
            iconBoxCls: "bg-emerald-100/90 text-emerald-600 dark:bg-emerald-900/40 dark:text-emerald-300",
            waveColor: "#34d399",
            IconComp: Wallet,
          },
          {
            key: "staff",
            title: pick("طاقم عمل الفرع", "Branch Staff"),
            value: `${n(kpis.onShiftCount)} / ${n(kpis.totalStaff)}`,
            badge: pick("في الوردية الآن", "On shift now"),
            cardCls:
              "border-indigo-200/90 dark:border-indigo-800/60 bg-gradient-to-br from-indigo-50/90 via-white to-indigo-100/70 dark:from-indigo-950/30 dark:via-card dark:to-indigo-900/20",
            titleCls: "text-indigo-700 dark:text-indigo-300",
            pillCls: "border-indigo-200/90 text-indigo-700 dark:text-indigo-300 dark:border-indigo-700/60",
            iconBoxCls: "bg-indigo-100/90 text-indigo-600 dark:bg-indigo-900/40 dark:text-indigo-300",
            waveColor: "#818cf8",
            IconComp: Users,
          },
          {
            key: "orders",
            title: pick("طلبات الفرع اليوم", "Today's Branch Orders"),
            value: n(kpis.todayOrdersCount),
            badge: pick(`إجمالي طلبات الفرع: ${n(branchOrders.length)}`, `Total Branch Orders: ${n(branchOrders.length)}`),
            cardCls:
              "border-amber-200/90 dark:border-amber-800/60 bg-gradient-to-br from-amber-50/90 via-white to-amber-100/70 dark:from-amber-950/30 dark:via-card dark:to-amber-900/20",
            titleCls: "text-amber-700 dark:text-amber-300",
            pillCls: "border-amber-200/90 text-amber-700 dark:text-amber-300 dark:border-amber-700/60",
            iconBoxCls: "bg-amber-100/90 text-amber-600 dark:bg-amber-900/40 dark:text-amber-300",
            waveColor: "#fbbf24",
            IconComp: ShoppingBag,
          },
        ].map((kpi) => {
          const IconComp = kpi.IconComp;
          return (
            <div
              key={kpi.key}
              className={`relative overflow-hidden rounded-2xl border p-3.5 shadow-xs transition-all hover:shadow-sm ${kpi.cardCls}`}
            >
              <div className="flex justify-end">
                <span
                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full border bg-white/95 dark:bg-card/90 font-mono text-[11px] font-bold shadow-2xs ${kpi.pillCls}`}
                >
                  {kpi.badge}
                </span>
              </div>

              <div className="mt-2 flex items-center justify-between gap-2 relative z-10">
                <div className="min-w-0">
                  <div className={`text-xs font-black truncate ${kpi.titleCls}`}>{kpi.title}</div>
                  <div className="mt-1 font-mono font-black text-xl sm:text-2xl text-foreground">
                    {kpi.value}
                  </div>
                </div>
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${kpi.iconBoxCls}`}>
                  <IconComp className="w-5 h-5" />
                </div>
              </div>

              <svg
                viewBox="0 0 120 48"
                fill="none"
                aria-hidden="true"
                className="pointer-events-none absolute bottom-0 end-0 w-24 h-10 opacity-70"
              >
                <path
                  d="M0 48 C 35 44, 52 20, 82 18 C 102 16, 112 6, 120 0 L 120 48 Z"
                  fill={kpi.waveColor}
                  fillOpacity="0.35"
                />
              </svg>
            </div>
          );
        })}
      </div>

      {/* Section Navigation Tabs (first 4 inline, rest in dropdown) */}
      <TabOverflowBar
        maxVisible={4}
        activeId={activeTab}
        onSelect={(id) => setActiveTab(id as any)}
        items={[
          {
            id: "report",
            icon: <CreditCard className="w-4 h-4" />,
            label: pick("تقرير الطلبات والتحصيل", "Orders & Collection Report"),
            badge: n(reportOrders.length),
          },
          {
            id: "day_closing_report",
            icon: <FileSpreadsheet className="w-4 h-4" />,
            label: pick("تقرير إغلاق اليوم", "Day Closing Report"),
            badge: pick("إجمالي + كاشير", "Summary + Cashier"),
          },
          {
            id: "cashier_monthly",
            icon: <Calendar className="w-4 h-4" />,
            label: pick("مبيعات الكاشير الشهري", "Monthly Cashier Sales"),
            badge: pick("شهري", "Monthly"),
          },
          {
            id: "orders",
            icon: <ShoppingBag className="w-4 h-4" />,
            label: pick("سجل طلبات الفرع", "Branch Orders Log"),
            badge: n(branchOrders.length),
          },
          {
            id: "shifts",
            icon: <Clock className="w-4 h-4" />,
            label: pick("الورديات وطاقم العمل", "Shifts & Staff"),
            badge: `${n(openShifts.length)} ${pick("مفتوحة", "open")}`,
          },
          {
            id: "daily_closing",
            icon: <CheckCircle2 className="w-4 h-4" />,
            label: pick("تقفيل اليومية", "Daily Closing"),
            badge: pick("يوم العمل", "Business Day"),
          },
          {
            id: "call_center_orders",
            icon: <ShoppingCart className="w-4 h-4" />,
            label: pick("أوردرات الكول سنتر", "Call Center Orders"),
            badge: (() => {
              const newCnt = allCallCenterOrders.filter(
                (o) => orderMatchesBranch(o, selectedBranchId, invBranches) && o.status === "new"
              ).length;
              return newCnt > 0
                ? pick(`${n(newCnt)} جديد`, `${n(newCnt)} new`)
                : pick("وارد الفرع", "Incoming");
            })(),
          },
          {
            id: "drivers",
            icon: <Bike className="w-4 h-4" />,
            label: pick("الطيارين والتوصيل", "Delivery Drivers"),
            badge: pick("تكييش + تعيين", "Assign + COD"),
          },
          {
            id: "receipt_logo",
            icon: <ImageIcon className="w-4 h-4" />,
            label: pick("لوجو الريسيت", "Receipt Logo"),
            badge: pick("الفرع", "Branch"),
          },
          {
            id: "expenses",
            icon: <Wallet className="w-4 h-4" />,
            label: pick("مصاريف الفرع", "Branch Expenses"),
            badge: pick("اعتماد", "Daily"),
          },
          {
            id: "branch_inventory",
            icon: <Package className="w-4 h-4" />,
            label: pick("مخزون الفرع والموافقات", "Branch Inventory"),
            badge: (() => {
              const pending = allBranchInvRequests.filter(
                (r) => r.branchId === selectedBranchId && r.status === "pending_approval"
              ).length;
              return pending > 0
                ? pick(`${n(pending)} بانتظار موافقة`, `${n(pending)} pending`)
                : pick("مخزون ومرتجع", "Stock & Returns");
            })(),
          },
        ]}
      />

      {/* Main Workspace (Full-width for Report/Orders, 2-column for Shifts & Staff) */}
      <div className={activeTab === "shifts" ? "grid gap-6 lg:grid-cols-3" : "space-y-6"}>
        <div className={activeTab === "shifts" ? "lg:col-span-2 space-y-6" : "space-y-6"}>
          {activeTab === "day_closing_report" && (
            <div className="space-y-4">
              {lastClosedShiftReport && (
                <div className="rounded-2xl border-2 border-emerald-500/40 bg-emerald-50/70 dark:bg-emerald-950/25 p-4 shadow-sm space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-500/20 pb-2.5">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                      <div>
                        <h3 className="text-sm font-black text-foreground">
                          {pick(
                            `تقرير تقفيل الوردية المعتمد — ${lastClosedShiftReport.cashierName}`,
                            `Approved Shift Closing Report — ${lastClosedShiftReport.cashierName}`
                          )}
                        </h3>
                        <p className="text-[11px] font-mono text-muted-foreground">
                          {lastClosedShiftReport.shiftNumber} • {n(lastClosedShiftReport.ordersCount)} {pick("طلب", "orders")}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Btn variant="outline" size="sm" onClick={() => window.print()} className="gap-1.5 text-xs">
                        <Printer className="w-3.5 h-3.5" />
                        <span>{pick("طباعة التقرير", "Print Report")}</span>
                      </Btn>
                      <button
                        type="button"
                        onClick={() => setLastClosedShiftReport(null)}
                        className="px-2 py-1 rounded-lg border border-border text-xs text-muted-foreground hover:text-foreground cursor-pointer"
                      >
                        ✕
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 text-xs">
                    <div className="rounded-xl border border-border/70 bg-card p-2.5">
                      <span className="text-[10px] text-muted-foreground block">{pick("الرصيد الافتتاحي", "Opening Cash")}</span>
                      <span className="font-mono font-bold">{money(lastClosedShiftReport.openingCash)}</span>
                    </div>
                    <div className="rounded-xl border border-border/70 bg-card p-2.5">
                      <span className="text-[10px] text-muted-foreground block">{pick("مبيعات الكاش", "Cash Sales")}</span>
                      <span className="font-mono font-bold text-emerald-600">{money(lastClosedShiftReport.cashSales)}</span>
                    </div>
                    <div className="rounded-xl border border-border/70 bg-card p-2.5">
                      <span className="text-[10px] text-muted-foreground block">{pick("المتوقع بالدرج", "Expected Cash")}</span>
                      <span className="font-mono font-bold">{money(lastClosedShiftReport.expectedCash)}</span>
                    </div>
                    <div className="rounded-xl border border-primary/40 bg-primary/5 p-2.5">
                      <span className="text-[10px] text-primary font-bold block">{pick("النقدية الفعلية المدخلة", "Actual Counted Cash")}</span>
                      <span className="font-mono font-black text-primary">{money(lastClosedShiftReport.actualCash)}</span>
                    </div>
                    <div className="rounded-xl border border-border/70 bg-card p-2.5">
                      <span className="text-[10px] text-muted-foreground block">{pick("العجز / الزيادة", "Variance")}</span>
                      <span
                        className={`font-mono font-black ${
                          lastClosedShiftReport.variance === 0
                            ? "text-emerald-600"
                            : lastClosedShiftReport.variance > 0
                            ? "text-blue-600"
                            : "text-rose-600"
                        }`}
                      >
                        {lastClosedShiftReport.variance === 0
                          ? pick("مطابق (0.00)", "Balanced (0.00)")
                          : lastClosedShiftReport.variance > 0
                          ? `+${money(lastClosedShiftReport.variance)}`
                          : money(lastClosedShiftReport.variance)}
                      </span>
                    </div>
                    <div className="rounded-xl border border-border/70 bg-card p-2.5">
                      <span className="text-[10px] text-muted-foreground block">{pick("فيزا ومحافظ", "Card & Wallet")}</span>
                      <span className="font-mono font-bold">
                        {money(lastClosedShiftReport.cardSales + lastClosedShiftReport.walletSales)}
                      </span>
                    </div>
                    <div className="rounded-xl border border-border/70 bg-card p-2.5">
                      <span className="text-[10px] text-muted-foreground block">{pick("إجمالي المبيعات", "Total Sales")}</span>
                      <span className="font-mono font-black text-foreground">{money(lastClosedShiftReport.totalSales)}</span>
                    </div>
                  </div>
                </div>
              )}

              <DayClosingReportView
                branchId={selectedBranchId}
                branchLabel={pick(selectedBranchInfo.ar, selectedBranchInfo.en)}
                branchOrders={branchOrders}
                branchShifts={enrichedShifts}
              />
            </div>
          )}

          {activeTab === "cashier_monthly" && (
            <CashierMonthlySalesReport
              branchLabel={pick(selectedBranchInfo.ar, selectedBranchInfo.en)}
              branchOrders={branchOrders}
              branchStaff={branchStaff.map((s) => ({ id: s.id, name: s.name }))}
            />
          )}

          {activeTab === "daily_closing" && (
            <BusinessDayPanel
              branchId={selectedBranchId}
              branchLabel={pick(selectedBranchInfo.ar, selectedBranchInfo.en)}
              branchOrders={branchOrders}
              openShiftsCount={openShifts.length}
              isAdminMode={isAdmin}
              branchShifts={enrichedShifts}
            />
          )}

          {activeTab === "call_center_orders" && (
            <BranchCallCenterOrdersTab
              branchId={selectedBranchId}
              branchName={selectedBranchInfo}
              actorName={pick(currentUser.name.ar, currentUser.name.en)}
            />
          )}

          {activeTab === "drivers" && (
            <BranchDriversTab
              branchId={selectedBranchId}
              branchName={selectedBranchInfo}
              branches={invBranches}
              actorName={pick(currentUser.name.ar, currentUser.name.en)}
            />
          )}

          {activeTab === "receipt_logo" && (
            <BranchLogoSettingsCard
              branchId={selectedBranchInfo?.uuid || selectedBranchId}
              branchCode={selectedBranchInfo?.id || selectedBranchId}
              branchNameAr={selectedBranchInfo?.ar || selectedBranchId}
              branchNameEn={selectedBranchInfo?.en || selectedBranchId}
            />
          )}

          {activeTab === "expenses" && (
            <BranchExpensesTab
              branchId={selectedBranchInfo?.uuid || selectedBranchId}
              branchCode={selectedBranchInfo?.id || selectedBranchId}
              branchNameAr={selectedBranchInfo?.ar || selectedBranchId}
              branchNameEn={selectedBranchInfo?.en || selectedBranchId}
              actorName={pick(currentUser.name.ar, currentUser.name.en)}
            />
          )}

          {activeTab === "branch_inventory" && (
            <BranchInventoryPanel
              mode="branch"
              branchId={selectedBranchId}
              branchName={selectedBranchInfo}
              branches={invBranches}
              products={invProducts}
              categories={invCategories}
              warehouses={invWarehouses}
              onRecordMove={recordStockMove}
              onRefreshInventory={refreshStockMoves}
            />
          )}

          {/* Open & Close Shifts Control */}
          {activeTab === "shifts" && (() => {
            const q = shiftSearch.trim().toLowerCase();
            const isPendingOpening = (sh: BranchShiftRow) =>
              sh.status === "open" &&
              sh.openingCash > 0 &&
              !sh.notes?.includes("[OPENING_APPROVED") &&
              Boolean(sh.notes?.includes("[OPENING_PENDING_MANAGER_APPROVAL]"));

            const openCount = enrichedShifts.filter((s) => s.status === "open").length;
            const closedCount = enrichedShifts.filter((s) => s.status === "closed").length;
            const pendingCount = enrichedShifts.filter(isPendingOpening).length;

            const filteredShifts = enrichedShifts.filter((sh) => {
              if (shiftStatusFilter === "open" && sh.status !== "open") return false;
              if (shiftStatusFilter === "closed" && sh.status !== "closed") return false;
              if (shiftStatusFilter === "pending_opening" && !isPendingOpening(sh)) return false;
              if (q) {
                const hay = `${sh.shiftNumber} ${sh.cashierName}`.toLowerCase();
                if (!hay.includes(q)) return false;
              }
              return true;
            });

            const totalFilteredSales = filteredShifts.reduce((s, sh) => s + (Number(sh.totalSales) || 0), 0);
            const totalFilteredOrders = filteredShifts.reduce((s, sh) => s + (Number(sh.ordersCount) || 0), 0);
            const totalFilteredDrawer = filteredShifts.reduce((s, sh) => s + (sh.openingCash + sh.cashSales), 0);
            const visibleShifts = shiftsShowAll ? filteredShifts : filteredShifts.slice(0, 20);
            const formatCairoDt = (iso?: string | null) => {
              if (!iso) return "—";
              const d = new Date(iso);
              if (isNaN(d.getTime())) return "—";
              return d.toLocaleString("en-GB", {
                timeZone: "Africa/Cairo",
                year: "numeric",
                month: "2-digit",
                day: "2-digit",
                hour: "2-digit",
                minute: "2-digit",
                hour12: true,
              });
            };

            return (
              <div className="surface-panel rounded-2xl border border-border/80 p-4 space-y-4 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-sm font-black flex items-center gap-2">
                    <Clock className="w-4 h-4 text-primary" />
                    <span>{pick("إدارة فتح وإغلاق الورديات", "Open & Close Shifts Control")}</span>
                    <span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[11px] font-mono font-bold">
                      {n(filteredShifts.length)}
                    </span>
                  </h2>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-muted-foreground absolute start-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={shiftSearch}
                        onChange={(e) => setShiftSearch(e.target.value)}
                        placeholder={pick("بحث برقم الوردية أو الكاشير...", "Search shift # or cashier...")}
                        className="h-8 ps-8 pe-3 rounded-lg border border-border bg-background text-xs outline-none focus:border-primary w-52"
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-1 rounded-lg bg-muted/60 p-0.5 text-[11px] font-bold">
                      {[
                        { id: "all" as const, label: pick("الكل", "All"), count: enrichedShifts.length, show: true },
                        { id: "open" as const, label: pick("مفتوحة", "Open"), count: openCount, show: true },
                        { id: "closed" as const, label: pick("مغلقة", "Closed"), count: closedCount, show: true },
                        { id: "pending_opening" as const, label: pick("بانتظار القبول", "Pending"), count: pendingCount, show: pendingCount > 0 },
                      ]
                        .filter((f) => f.show)
                        .map((f) => (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => setShiftStatusFilter(f.id)}
                            className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer inline-flex items-center gap-1 ${
                              shiftStatusFilter === f.id
                                ? "bg-card text-foreground shadow-2xs"
                                : "text-muted-foreground hover:text-foreground"
                            }`}
                          >
                            <span>{f.label}</span>
                            <span className="font-mono text-[10px] opacity-80">{n(f.count)}</span>
                          </button>
                        ))}
                    </div>
                  </div>
                </div>

                {/* Live Summary Strip */}
                {filteredShifts.length > 0 && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div className="rounded-xl border border-border/60 bg-muted/30 px-3 py-2">
                      <div className="text-[10px] font-bold text-muted-foreground">{pick("عدد الورديات", "Shifts")}</div>
                      <div className="font-mono text-sm font-black text-foreground mt-0.5">{n(filteredShifts.length)}</div>
                    </div>
                    <div className="rounded-xl border border-border/60 bg-muted/30 px-3 py-2">
                      <div className="text-[10px] font-bold text-muted-foreground">{pick("إجمالي الطلبات", "Orders")}</div>
                      <div className="font-mono text-sm font-black text-foreground mt-0.5">{n(totalFilteredOrders)}</div>
                    </div>
                    <div className="rounded-xl border border-primary/20 bg-primary/5 px-3 py-2">
                      <div className="text-[10px] font-bold text-primary/80">{pick("إجمالي المبيعات", "Total Sales")}</div>
                      <div className="font-mono text-sm font-black text-primary mt-0.5">{money(totalFilteredSales)}</div>
                    </div>
                    <div className="rounded-xl border border-emerald-200/80 dark:border-emerald-800/50 bg-emerald-50/70 dark:bg-emerald-950/30 px-3 py-2">
                      <div className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300">{pick("المتوقع بالدرج", "Expected Drawer")}</div>
                      <div className="font-mono text-sm font-black text-emerald-700 dark:text-emerald-300 mt-0.5">{money(totalFilteredDrawer)}</div>
                    </div>
                  </div>
                )}

                {filteredShifts.length === 0 ? (
                  <div className="py-8 text-center text-xs text-muted-foreground">
                    {enrichedShifts.length === 0
                      ? pick("لا توجد ورديات مسجلة لهذا الفرع بعد. اضغط «فتح وردية جديدة» للبدء.", "No shifts recorded for this branch yet.")
                      : pick("لا توجد ورديات مطابقة للبحث أو الفلتر المحدد.", "No shifts match the selected filter.")}
                  </div>
                ) : (
                  <>
                    <div className="overflow-x-auto">
                      <DataTable
                        head={[
                          pick("رقم الوردية", "Shift #"),
                          pick("الكاشير", "Cashier"),
                          pick("الافتتاحي", "Opening"),
                          pick("المبيعات", "Sales"),
                          pick("المتوقع بالدرج", "Expected Drawer"),
                          pick("الحالة", "Status"),
                          pick("إجراءات", "Actions"),
                        ]}
                      >
                        {visibleShifts.map((sh) => {
                          const expectedDrawer = sh.openingCash + sh.cashSales;
                          return (
                            <tr key={sh.id} className="border-b border-border/50 hover:bg-muted/30">
                              <Td className="font-mono text-xs font-bold whitespace-nowrap">{sh.shiftNumber}</Td>
                              <Td className="text-xs font-bold">
                                <div>{sh.cashierName}</div>
                                <div className="text-[10px] text-muted-foreground font-mono mt-0.5">
                                  {pick("فتح:", "In:")} {formatCairoDt(sh.openedAt)}
                                  {sh.closedAt ? ` · ${pick("قفل:", "Out:")} ${formatCairoDt(sh.closedAt)}` : ""}
                                </div>
                              </Td>
                              <Td className="font-mono text-xs whitespace-nowrap">
                                <div className="font-bold">{money(sh.openingCash)}</div>
                                {sh.openingCash > 0 && sh.notes?.includes("[OPENING_APPROVED") && (
                                  <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-400">
                                    ✓ {pick("معتمد", "Accepted")}
                                  </span>
                                )}
                                {isPendingOpening(sh) && (
                                  <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-600">
                                    ⏳ {pick("بانتظار القبول", "Pending Accept")}
                                  </span>
                                )}
                              </Td>
                              <Td className="font-mono text-xs font-bold text-primary whitespace-nowrap">
                                <div>{money(sh.totalSales)}</div>
                                <div className="text-[10px] text-muted-foreground">{n(sh.ordersCount)} {pick("طلب", "ord")}</div>
                              </Td>
                              <Td className="font-mono text-xs whitespace-nowrap">
                                <div className="font-black text-emerald-600 dark:text-emerald-400">{money(expectedDrawer)}</div>
                                {sh.status === "closed" && sh.closingCash !== undefined && (
                                  <div className="text-[10px] text-muted-foreground">
                                    {pick("الفعلي:", "Actual:")} {money(sh.closingCash)}
                                  </div>
                                )}
                              </Td>
                              <Td>
                                {sh.status === "open" ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
                                    <Unlock className="w-3 h-3" />
                                    {pick("مفتوحة", "Open")}
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-500/10 text-slate-600 dark:text-slate-400">
                                    <Lock className="w-3 h-3" />
                                    {pick("مغلقة", "Closed")}
                                  </span>
                                )}
                              </Td>
                              <Td>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {sh.status === "open" &&
                                    sh.openingCash > 0 &&
                                    !sh.notes?.includes("[OPENING_APPROVED") && (
                                      <button
                                        type="button"
                                        onClick={() => handleAcceptOpeningCash(sh)}
                                        className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer inline-flex items-center gap-1"
                                      >
                                        <CheckCircle2 className="w-3.5 h-3.5" />
                                        {pick("قبول الافتتاحي", "Accept Opening")}
                                      </button>
                                    )}
                                  {sh.status === "open" && (
                                    <button
                                      type="button"
                                      onClick={() => handleOpenCloseModal(sh)}
                                      className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer"
                                    >
                                      {pick("إغلاق ومراجعة", "Close & Audit")}
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => window.print()}
                                    className="p-1.5 rounded-lg border border-border hover:bg-muted text-muted-foreground cursor-pointer"
                                    title={pick("طباعة Z-Report", "Print Z-Report")}
                                  >
                                    <Printer className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </Td>
                            </tr>
                          );
                        })}
                      </DataTable>
                    </div>

                    {filteredShifts.length > 20 && (
                      <div className="flex justify-center pt-1">
                        <button
                          type="button"
                          onClick={() => setShiftsShowAll((prev) => !prev)}
                          className="px-3 py-1 rounded-lg border border-border text-xs font-bold text-foreground hover:bg-muted cursor-pointer"
                        >
                          {shiftsShowAll
                            ? pick("عرض أقل", "Show less")
                            : pick(`عرض الكل (${n(filteredShifts.length)})`, `Show all (${n(filteredShifts.length)})`)}
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            );
          })()}

          {/* Branch Related Orders Report (Payment Methods, Cashiers, Items) */}
          {activeTab === "report" && (
          <div className="space-y-4">
            <BranchManagerOverview
              branchOrders={branchOrders}
              todayBranchOrders={todayBranchOrders}
              onNavigateTab={(tab) => setActiveTab(tab)}
              onScrollToItems={() => {
                setTimeout(() => {
                  document.getElementById("bm-sold-items-report")?.scrollIntoView({ behavior: "smooth", block: "start" });
                }, 80);
              }}
            />
          <div className="surface-panel rounded-2xl border border-border/80 p-4 space-y-4 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-black flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-primary" />
                  <span>
                    {pick("تقرير الطلبات المرتبطة بالفرع", "Branch Related Orders Report")} —{" "}
                    {pick(selectedBranchInfo.ar, selectedBranchInfo.en)}
                  </span>
                </h2>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  {pick(
                    `إجمالي ${n(paymentReport.totalOrders)} طلب مصنّف حسب طريقة الدفع والكاشير والأصناف`,
                    `${n(paymentReport.totalOrders)} orders broken down by payment method, cashiers, and items`
                  )}
                </p>
              </div>
              <div className="flex flex-wrap lg:flex-nowrap items-center gap-1.5 text-xs">
                {/* Date From -> To */}
                <div className="flex items-center gap-1 rounded-lg border border-border bg-background px-1.5 py-1 shrink-0">
                  <Calendar className="size-3.5 text-muted-foreground shrink-0" />
                  <span className="font-bold text-muted-foreground">{pick("من:", "From:")}</span>
                  <input
                    type="date"
                    value={filterFromDate}
                    onChange={(e) => handleBmCustomDateChange(e.target.value, filterToDate)}
                    className="bg-transparent text-[11px] font-mono font-bold focus:outline-none cursor-pointer w-[112px]"
                  />
                  <span className="text-muted-foreground/40">|</span>
                  <span className="font-bold text-muted-foreground">{pick("إلى:", "To:")}</span>
                  <input
                    type="date"
                    value={filterToDate}
                    onChange={(e) => handleBmCustomDateChange(filterFromDate, e.target.value)}
                    className="bg-transparent text-[11px] font-mono font-bold focus:outline-none cursor-pointer w-[112px]"
                  />
                </div>

                {/* Time From -> To (09:00 AM -> 05:00 AM next day by default) */}
                <div className="flex items-center gap-1 rounded-lg border border-border bg-background px-1.5 py-1 shrink-0">
                  <Clock className="size-3.5 text-primary shrink-0" />
                  <span className="font-bold text-muted-foreground">{pick("من:", "From:")}</span>
                  <input
                    type="time"
                    value={filterTimeFrom}
                    onChange={(e) => setFilterTimeFrom(e.target.value)}
                    className="bg-transparent text-[11px] font-mono font-bold focus:outline-none cursor-pointer"
                  />
                  <span className="text-muted-foreground/40">|</span>
                  <span className="font-bold text-muted-foreground">{pick("إلى:", "To:")}</span>
                  <input
                    type="time"
                    value={filterTimeTo}
                    onChange={(e) => setFilterTimeTo(e.target.value)}
                    className="bg-transparent text-[11px] font-mono font-bold focus:outline-none cursor-pointer"
                  />
                  {(filterFromDate || filterToDate) && filterTimeFrom && filterTimeTo && filterTimeTo <= filterTimeFrom && (
                    <span className="px-1 py-0.5 rounded bg-blue-500/10 text-blue-700 dark:text-blue-300 text-[10px] font-bold whitespace-nowrap">
                      {pick("اليوم التالي", "Next day")}
                    </span>
                  )}
                </div>

                {/* Quick Presets */}
                <div className="flex items-center gap-1 shrink-0">
                  {(
                    [
                      { id: "today", ar: "اليوم", en: "Today" },
                      { id: "7d", ar: "آخر 7 أيام", en: "7 Days" },
                      { id: "month", ar: "هذا الشهر", en: "This Month" },
                      { id: "all", ar: "الكل", en: "All" },
                    ] as const
                  ).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => applyBmDatePreset(p.id)}
                      className={`px-2 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap border ${
                        reportPeriod === p.id
                          ? "bg-primary text-primary-foreground border-primary shadow-xs"
                          : "bg-muted/50 border-border text-muted-foreground hover:bg-muted"
                      }`}
                    >
                      {pick(p.ar, p.en)}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    exportBranchReportToExcel(buildReportExportPayload());
                    toast.success(
                      pick(
                        "تم تصدير التقرير الكامل إلى Excel بنجاح",
                        "Full branch report exported to Excel"
                      )
                    );
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold shadow-xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  title={pick("تصدير الطلبات وطرق الدفع والكاشيرية والأصناف إلى Excel", "Export Orders, Payments, Users & Items to Excel")}
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>{pick("تصدير Excel", "Export Excel")}</span>
                </button>
              </div>
            </div>

            {/* Payment Methods & Apps Breakdown */}
            {(() => {
              const activeCards = paymentReport.cards.filter(
                (card) => (Number(card.count) || 0) > 0 || (Number(card.total) || 0) !== 0
              );
              if (activeCards.length === 0) return null;
              return (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-[repeat(auto-fit,minmax(190px,1fr))] gap-3">
                  {activeCards.map((card) => {
                    const IconComp = card.IconComp;
                    return (
                      <div
                        key={card.key}
                        className={`relative overflow-hidden rounded-2xl border p-3.5 shadow-xs transition-all hover:shadow-sm ${card.cardCls}`}
                      >
                        {/* Top-end order count pill */}
                        <div className="flex justify-end">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full border bg-white/95 dark:bg-card/90 font-mono text-[11px] font-bold shadow-2xs ${card.pillCls}`}
                          >
                            {n(card.count)} {pick("طلب", "ord")}
                          </span>
                        </div>

                        {/* Label + Amount on start, Icon Box on end */}
                        <div className="mt-2 flex items-center justify-between gap-2 relative z-10">
                          <div className="min-w-0">
                            <div className={`text-xs font-black truncate ${card.titleCls}`}>
                              {card.emoji}
                              {pick(card.ar, card.en)}
                            </div>
                            <div className="mt-1 font-mono font-black text-lg sm:text-xl text-foreground">
                              {money(card.total)}
                            </div>
                          </div>
                          <div
                            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${card.iconBoxCls}`}
                          >
                            <IconComp className="w-5 h-5" />
                          </div>
                        </div>

                        {/* Bottom-end decorative wave */}
                        <svg
                          viewBox="0 0 120 48"
                          fill="none"
                          aria-hidden="true"
                          className="pointer-events-none absolute bottom-0 end-0 w-24 h-10 opacity-70"
                        >
                          <path
                            d="M0 48 C 35 44, 52 20, 82 18 C 102 16, 112 6, 120 0 L 120 48 Z"
                            fill={card.waveColor}
                            fillOpacity="0.35"
                          />
                        </svg>
                      </div>
                    );
                  })}
                </div>
              );
            })()}
            {paymentReport.otherCount > 0 && (
              <div className="text-[11px] text-muted-foreground font-semibold">
                {pick("طرق دفع أخرى (مجزأ / فوري / آجل):", "Other methods (Split / Fawry / Credit):")}{" "}
                {n(paymentReport.otherCount)} {pick("طلب", "orders")} • {money(paymentReport.otherTotal)}
              </div>
            )}

            {/* Side-by-Side: Report by Cashiers & Report by Items */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* By Cashiers */}
              <div className="lg:col-span-8 rounded-xl border border-border/70 p-3 space-y-2 bg-card">
                <h3 className="text-xs font-black flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-primary" />
                  <span>{pick("تقرير الكاشيرية", "Report by Cashiers")}</span>
                </h3>
                {cashierReport.length === 0 ? (
                  <p className="py-6 text-center text-xs text-muted-foreground">
                    {pick("لا توجد مبيعات في هذه الفترة", "No sales in this period")}
                  </p>
                ) : (
                  (() => {
                    const paymentCols = [
                      { key: "cashTotal" as const, ar: "كاش", en: "Cash", cls: "text-emerald-700 dark:text-emerald-400" },
                      { key: "cardTotal" as const, ar: "فيزا", en: "Card", cls: "text-blue-700 dark:text-blue-400" },
                      { key: "walletTotal" as const, ar: "محفظة", en: "Wallet", cls: "text-purple-700 dark:text-purple-400" },
                      { key: "waffarhaTotal" as const, ar: "وفرها", en: "Waffarha", cls: "text-rose-700 dark:text-rose-400" },
                      { key: "talabatTotal" as const, ar: "طلبات", en: "Talabat", cls: "text-orange-700 dark:text-orange-400" },
                      { key: "fawryTotal" as const, ar: "فوري", en: "Fawry", cls: "text-yellow-700 dark:text-yellow-400" },
                      { key: "valuTotal" as const, ar: "فاليو", en: "ValU", cls: "text-indigo-700 dark:text-indigo-400" },
                      { key: "splitTotal" as const, ar: "مجزأ", en: "Split", cls: "text-cyan-700 dark:text-cyan-400" },
                      { key: "creditTotal" as const, ar: "آجل", en: "Credit", cls: "text-amber-700 dark:text-amber-400" },
                      { key: "otherTotal" as const, ar: "أخرى", en: "Other", cls: "text-muted-foreground" },
                    ].filter((col) => cashierReport.some((row) => (Number(row[col.key]) || 0) !== 0));

                    return (
                      <div className="overflow-x-auto">
                        <DataTable
                          head={[
                            pick("الكاشير", "Cashier"),
                            pick("الطلبات", "Orders"),
                            pick("الإجمالي", "Total"),
                            ...paymentCols.map((col) => pick(col.ar, col.en)),
                          ]}
                        >
                          {cashierReport.map((row) => (
                            <tr key={row.cashierName} className="border-b border-border/50 hover:bg-muted/30">
                              <Td className="text-xs font-bold leading-snug">
                                {(() => {
                                  const words = String(row.cashierName || "").trim().split(/\s+/).filter(Boolean);
                                  const lines: string[] = [];
                                  for (let i = 0; i < words.length; i += 2) {
                                    lines.push(words.slice(i, i + 2).join(" "));
                                  }
                                  return lines.map((line, idx) => (
                                    <span key={idx} className="block whitespace-nowrap">
                                      {line}
                                    </span>
                                  ));
                                })()}
                              </Td>
                              <Td className="font-mono text-xs">{n(row.ordersCount)}</Td>
                              <Td className="font-mono text-xs font-black text-primary whitespace-nowrap">{money(row.totalSales)}</Td>
                              {paymentCols.map((col) => (
                                <Td key={col.key} className={`font-mono text-xs whitespace-nowrap ${col.cls}`}>
                                  {money(row[col.key])}
                                </Td>
                              ))}
                            </tr>
                          ))}
                        </DataTable>
                      </div>
                    );
                  })()
                )}
              </div>

              {/* By Items */}
              <div id="bm-sold-items-report" className="lg:col-span-4 rounded-xl border border-border/70 p-3 space-y-2 bg-card">
                <h3 className="text-xs font-black flex items-center gap-1.5">
                  <ShoppingBag className="w-3.5 h-3.5 text-primary" />
                  <span>{pick("تقرير الأصناف المباعة", "Report by Sold Items")}</span>
                </h3>
                {itemsReport.length === 0 ? (
                  <p className="py-6 text-center text-xs text-muted-foreground">
                    {pick("لا توجد أصناف مباعة في هذه الفترة", "No sold items in this period")}
                  </p>
                ) : (
                  <div className="overflow-x-auto max-h-72 overflow-y-auto">
                    <DataTable
                      head={[
                        pick("الصنف", "Item"),
                        pick("الكمية", "Qty"),
                        pick("الإيراد", "Revenue"),
                      ]}
                    >
                      {itemsReport.map((it) => (
                        <tr key={it.key} className="border-b border-border/50 hover:bg-muted/30">
                          <Td className="min-w-[180px] text-xs font-bold">
                            <div>{pick(it.nameAr, it.nameEn)}</div>
                            <div className="font-mono text-[10px] font-normal text-muted-foreground mt-0.5">
                              {it.sku}
                            </div>
                          </Td>
                          <Td className="font-mono text-xs font-bold">{n(it.qty)}</Td>
                          <Td className="font-mono text-xs font-black text-emerald-700 dark:text-emerald-400">{money(it.revenue)}</Td>
                        </tr>
                      ))}
                    </DataTable>
                  </div>
                )}
              </div>
            </div>
          </div>
          </div>
          )}

          {/* Related Branch Orders */}
          {activeTab === "orders" && (
          <div className="surface-panel rounded-2xl border border-border/80 p-4 space-y-4 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-black flex items-center gap-2">
                <ShoppingBag className="w-4 h-4 text-primary" />
                <span>{pick("سجل طلبات الفرع المرتبطة", "Branch Related Orders")}</span>
              </h2>
              <span className="text-[11px] font-mono text-muted-foreground">
                {n(filteredBranchOrders.length)} / {n(branchOrders.length)} {pick("طلب", "orders")}
              </span>
            </div>

            {/* Single-line Date & Time Filter Strip (09:00 AM -> 05:00 AM next day) */}
            <div className="flex flex-wrap lg:flex-nowrap items-center gap-1.5 pt-2 border-t border-border/60 text-xs">
              <div className="flex items-center gap-1 rounded-lg border border-border bg-background px-1.5 py-1 shrink-0">
                <Calendar className="size-3.5 text-muted-foreground shrink-0" />
                <span className="font-bold text-muted-foreground">{pick("من:", "From:")}</span>
                <input
                  type="date"
                  value={filterFromDate}
                  onChange={(e) => handleBmCustomDateChange(e.target.value, filterToDate)}
                  className="bg-transparent text-[11px] font-mono font-bold focus:outline-none cursor-pointer w-[112px]"
                />
                <span className="text-muted-foreground/40">|</span>
                <span className="font-bold text-muted-foreground">{pick("إلى:", "To:")}</span>
                <input
                  type="date"
                  value={filterToDate}
                  onChange={(e) => handleBmCustomDateChange(filterFromDate, e.target.value)}
                  className="bg-transparent text-[11px] font-mono font-bold focus:outline-none cursor-pointer w-[112px]"
                />
              </div>

              <div className="flex items-center gap-1 rounded-lg border border-border bg-background px-1.5 py-1 shrink-0">
                <Clock className="size-3.5 text-primary shrink-0" />
                <span className="font-bold text-muted-foreground">{pick("من:", "From:")}</span>
                <input
                  type="time"
                  value={filterTimeFrom}
                  onChange={(e) => setFilterTimeFrom(e.target.value)}
                  className="bg-transparent text-[11px] font-mono font-bold focus:outline-none cursor-pointer"
                />
                <span className="text-muted-foreground/40">|</span>
                <span className="font-bold text-muted-foreground">{pick("إلى:", "To:")}</span>
                <input
                  type="time"
                  value={filterTimeTo}
                  onChange={(e) => setFilterTimeTo(e.target.value)}
                  className="bg-transparent text-[11px] font-mono font-bold focus:outline-none cursor-pointer"
                />
                {(filterFromDate || filterToDate) && filterTimeFrom && filterTimeTo && filterTimeTo <= filterTimeFrom && (
                  <span className="px-1 py-0.5 rounded bg-blue-500/10 text-blue-700 dark:text-blue-300 text-[10px] font-bold whitespace-nowrap">
                    {pick("اليوم التالي", "Next day")}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1 ms-auto shrink-0">
                {(
                  [
                    { id: "today", ar: "اليوم", en: "Today" },
                    { id: "7d", ar: "آخر 7 أيام", en: "7 Days" },
                    { id: "month", ar: "هذا الشهر", en: "This Month" },
                    { id: "all", ar: "الكل", en: "All" },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => applyBmDatePreset(p.id)}
                    className={`px-2 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap border ${
                      reportPeriod === p.id
                        ? "bg-primary text-primary-foreground border-primary shadow-xs"
                        : "bg-muted/50 border-border text-muted-foreground hover:bg-muted"
                    }`}
                  >
                    {pick(p.ar, p.en)}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <div className="relative">
                <Search className="w-4 h-4 text-muted-foreground absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={orderSearch}
                  onChange={(e) => setOrderSearch(e.target.value)}
                  placeholder={pick("بحث برقم الفاتورة أو الكاشير...", "Search invoice or cashier...")}
                  className="w-full h-9 rounded-xl border border-border bg-background ps-9 pe-3 text-xs focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
                />
              </div>
              <select
                value={selectedCashierFilter}
                onChange={(e) => setSelectedCashierFilter(e.target.value)}
                className="w-full h-9 rounded-xl border border-border bg-background px-3 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary cursor-pointer"
              >
                <option value="all">{pick("كل الكاشيرية", "All Cashiers")}</option>
                {cashierFilterOptions.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <select
                value={selectedChannelFilter}
                onChange={(e) => setSelectedChannelFilter(e.target.value)}
                className="w-full h-9 rounded-xl border border-border bg-background px-3 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary cursor-pointer"
              >
                <option value="all">{pick("كل القنوات", "All Channels")}</option>
                <option value="direct">{pick("مباشر / المعرض", "Direct")}</option>
                <option value="talabat">Talabat</option>
                <option value="elmenus">ElMenus</option>
                <option value="breadfast">Breadfast</option>
              </select>
              <select
                value={selectedPaymentFilter}
                onChange={(e) => setSelectedPaymentFilter(e.target.value)}
                className="w-full h-9 rounded-xl border border-border bg-background px-3 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary cursor-pointer"
              >
                <option value="all">{pick("كل طرق الدفع", "All Payments")}</option>
                <option value="cash">{pick("نقدي", "Cash")}</option>
                <option value="card">{pick("فيزا / شبكة", "Card")}</option>
                <option value="wallet">{pick("محفظة", "Wallet")}</option>
                <option value="talabat">{pick("طلبات", "Talabat")}</option>
                <option value="waffarha_voucher">{pick("وفرها", "Waffarha")}</option>
              </select>
            </div>

            {filteredBranchOrders.length === 0 ? (
              <div className="py-8 text-center text-xs text-muted-foreground">
                {pick("لا توجد طلبات مطابقة لهذا الفرع", "No matching orders for this branch")}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <DataTable
                  head={[
                    pick("رقم الفاتورة", "Invoice #"),
                    pick("الكاشير", "Cashier"),
                    pick("العميل / القناة", "Customer / Channel"),
                    pick("الدفع", "Payment"),
                    pick("الإجمالي", "Total"),
                    pick("التوقيت", "Time"),
                    pick("عرض", "View"),
                  ]}
                >
                  {paginatedBranchOrders.map((ord) => (
                    <tr key={ord.id} className="border-b border-border/50 hover:bg-muted/30">
                      <Td className="font-mono text-xs font-bold text-primary">{ord.orderNumber}</Td>
                      <Td className="text-xs font-semibold">{ord.cashierName}</Td>
                      <Td className="text-xs">
                        <div className="font-semibold">{ord.customerName}</div>
                        <div className="text-[10px] text-muted-foreground">{ord.orderPlatformName} • {ord.orderType}</div>
                      </Td>
                      <Td className="text-xs">
                        {(() => {
                          const meta = PAYMENT_METHOD_NAMES_MAP[ord.paymentMethod];
                          return (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-muted/70 border border-border/60 text-[11px] font-bold text-foreground whitespace-nowrap">
                              <span>{meta?.icon || "💳"}</span>
                              <span>{meta ? pick(meta.ar, meta.en) : (ord.paymentMethodLabel || ord.paymentMethod)}</span>
                            </span>
                          );
                        })()}
                      </Td>
                      <Td className="font-mono text-xs font-black text-emerald-600">{money(ord.total)}</Td>
                      <Td>
                        {(() => {
                          const [datePart, timePart] = (ord.formattedDate || "").split(",").map((s) => s.trim());
                          return (
                            <div className={`leading-tight ${lang === "ar" ? "text-right" : "text-left"}`}>
                              <div className="font-mono text-[11px] font-bold text-foreground whitespace-nowrap">
                                <span dir="ltr">{datePart || ord.formattedDate}</span>
                              </div>
                              {timePart && (
                                <div className="font-mono text-[10px] text-muted-foreground whitespace-nowrap">
                                  <span dir="ltr">{timePart}</span>
                                </div>
                              )}
                            </div>
                          );
                        })()}
                      </Td>
                      <Td>
                        <button
                          type="button"
                          onClick={() => setViewingOrder(ord)}
                          className="p-1.5 rounded-lg hover:bg-primary/10 text-primary cursor-pointer"
                          title={pick("عرض تفاصيل الطلب", "View Order Details")}
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                      </Td>
                    </tr>
                  ))}
                </DataTable>
              </div>
            )}

            {filteredBranchOrders.length > ORDERS_PER_PAGE && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-border/60 text-xs">
                <span className="text-muted-foreground font-semibold">
                  {pick(
                    `عرض ${n((safeOrdersPage - 1) * ORDERS_PER_PAGE + 1)}–${n(Math.min(safeOrdersPage * ORDERS_PER_PAGE, filteredBranchOrders.length))} من ${n(filteredBranchOrders.length)} طلب`,
                    `Showing ${n((safeOrdersPage - 1) * ORDERS_PER_PAGE + 1)}–${n(Math.min(safeOrdersPage * ORDERS_PER_PAGE, filteredBranchOrders.length))} of ${n(filteredBranchOrders.length)} orders`
                  )}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safeOrdersPage <= 1}
                    onClick={() => setOrdersPage((p) => Math.max(1, p - 1))}
                    className="px-3 py-1.5 rounded-lg border border-border bg-background hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed font-bold cursor-pointer"
                  >
                    {pick("السابق", "Previous")}
                  </button>
                  <span className="px-2.5 py-1 font-mono font-bold text-foreground">
                    {n(safeOrdersPage)} / {n(totalOrdersPages)}
                  </span>
                  <button
                    type="button"
                    disabled={safeOrdersPage >= totalOrdersPages}
                    onClick={() => setOrdersPage((p) => Math.min(totalOrdersPages, p + 1))}
                    className="px-3 py-1.5 rounded-lg border border-border bg-background hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed font-bold cursor-pointer"
                  >
                    {pick("التالي", "Next")}
                  </button>
                </div>
              </div>
            )}
          </div>
          )}
        </div>

        {/* Right Column: Branch Staff */}
        {activeTab === "shifts" && (
        <div className="surface-panel rounded-2xl border border-border/80 p-4 space-y-3 shadow-xs h-fit">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-black flex items-center gap-2">
              <Users className="w-4 h-4 text-primary" />
              <span>{pick("طاقم عمل الفرع", "Branch Staff")}</span>
            </h2>
            <span className="text-[11px] font-mono text-muted-foreground">{branchStaff.length}</span>
          </div>

          {branchStaff.length === 0 ? (
            <div className="py-8 text-center text-xs text-muted-foreground">
              {pick("لم يتم ربط موظفين بهذا الفرع بعد", "No staff assigned to this branch yet")}
            </div>
          ) : (
            <div className="space-y-2.5">
              {branchStaff.map((st) => (
                <div
                  key={st.id + st.name}
                  className="rounded-xl border border-border/60 bg-background/60 p-3 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-xs truncate">{st.name}</span>
                      {st.onShift ? (
                        <span className="px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
                          {pick("في الوردية", "On Shift")}
                        </span>
                      ) : (
                        <span className="px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-slate-500/10 text-slate-500">
                          {pick("متاح", "Available")}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-muted-foreground truncate mt-0.5">
                      {st.role} • {pick(`${st.todayOrders} طلب اليوم`, `${st.todayOrders} orders today`)}
                    </p>
                  </div>

                  {isAdmin && canOpenShift && !st.onShift && (
                    <button
                      type="button"
                      onClick={() => handleTriggerOpenShift(st)}
                      className="px-2.5 py-1 rounded-lg bg-primary/10 hover:bg-primary/20 text-primary text-[11px] font-bold shrink-0 cursor-pointer"
                    >
                      {pick("فتح وردية", "Open Shift")}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
        )}
      </div>

      {/* Modal: Open Shift */}
      {openShiftModal &&
        typeof document !== "undefined" &&
        createPortal(
          <div className="fixed inset-0 z-[100] bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-card text-card-foreground rounded-2xl border border-border max-w-md w-full p-5 space-y-4 shadow-xl">
              <div className="flex items-center justify-between">
                <h3 className="font-black text-base flex items-center gap-2">
                  <Unlock className="w-5 h-5 text-emerald-600" />
                  <span>{pick("فتح وردية جديدة بالفرع", "Open New Branch Shift")}</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setOpenShiftModal(false)}
                  className="text-muted-foreground hover:text-foreground text-sm font-bold cursor-pointer"
                >
                  ✕
                </button>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <label className="block font-bold mb-1">{pick("اسم الكاشير / الموظف", "Cashier / Staff Name")}</label>
                  {branchStaff.length > 0 ? (
                    <select
                      value={openShiftCashierName}
                      onChange={(e) => {
                        const chosen = branchStaff.find((s) => s.name === e.target.value);
                        setOpenShiftCashierName(e.target.value);
                        setOpenShiftCashierId(chosen?.id || "");
                      }}
                      className="w-full rounded-xl border border-border bg-background px-3 py-2 font-semibold outline-none focus:border-primary cursor-pointer"
                    >
                      {branchStaff.map((s) => (
                        <option key={s.id || s.name} value={s.name}>
                          {s.name} — {s.role}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={openShiftCashierName}
                      onChange={(e) => setOpenShiftCashierName(e.target.value)}
                      placeholder={pick("مثال: حسام حسن", "e.g. Hossam Hassan")}
                      className="w-full rounded-xl border border-border bg-background px-3 py-2 font-semibold"
                    />
                  )}
                </div>
                <div>
                  <label className="block font-bold mb-1">{pick("الرصيد الافتتاحي بالدرج (ج.م)", "Opening Drawer Cash")}</label>
                  <input
                    type="number"
                    min={0}
                    value={openShiftAmount}
                    onChange={(e) => setOpenShiftAmount(e.target.value)}
                    className="w-full rounded-xl border border-border bg-background px-3 py-2 font-mono font-bold"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <Btn variant="outline" size="sm" onClick={() => setOpenShiftModal(false)}>
                  {pick("إلغاء", "Cancel")}
                </Btn>
                <Btn size="sm" onClick={handleConfirmOpenShift} disabled={submittingOpen}>
                  {submittingOpen ? pick("جاري الفتح...", "Opening...") : pick("تأكيد فتح الوردية", "Confirm Open Shift")}
                </Btn>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Modal: Close & Reconcile Shift */}
      {shiftToClose &&
        typeof document !== "undefined" &&
        createPortal(
          <div className="fixed inset-0 z-[100] bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-card text-card-foreground rounded-2xl border border-border max-w-lg w-full p-5 space-y-4 shadow-xl">
              <div className="flex items-center justify-between">
                <h3 className="font-black text-base flex items-center gap-2">
                  <Lock className="w-5 h-5 text-rose-600" />
                  <span>
                    {pick(`اعتماد إغلاق الوردية — ${shiftToClose.cashierName}`, `Close & Reconcile — ${shiftToClose.cashierName}`)}
                  </span>
                </h3>
                <button
                  type="button"
                  onClick={() => setShiftToClose(null)}
                  className="text-muted-foreground hover:text-foreground text-sm font-bold cursor-pointer"
                >
                  ✕
                </button>
              </div>

              <div className="rounded-xl border border-amber-500/30 bg-amber-50/70 dark:bg-amber-950/20 p-3 text-xs space-y-1">
                <p className="font-bold text-amber-800 dark:text-amber-300">
                  🔒 {pick("جرد النقدية الفعلي (تظهر تقارير التقفيل والعجز/الزيادة بعد إدخال النقدية)", "Blind Cash Count (Closing report & variance appear after entering cash)")}
                </p>
                <p className="text-[11px] text-muted-foreground font-mono">
                  {shiftToClose.shiftNumber} • {pick("الرصيد الافتتاحي:", "Opening:")} {money(shiftToClose.openingCash)}
                </p>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <label className="block font-bold mb-1">{pick("النقدية الفعلية المعدودة بالدرج *", "Actual Counted Cash *")}</label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    autoFocus
                    value={countedCashInput}
                    onChange={(e) => setCountedCashInput(e.target.value)}
                    placeholder={pick("أدخل المبلغ الفعلي الموجود بالدرج...", "Enter actual counted cash...")}
                    className="w-full rounded-xl border border-primary/50 bg-background px-3 py-2 font-mono font-black text-sm"
                  />
                </div>

                <div>
                  <label className="block font-bold mb-1">{pick("ملاحظات الاعتماد", "Audit Notes")}</label>
                  <input
                    type="text"
                    value={closeNotesInput}
                    onChange={(e) => setCloseNotesInput(e.target.value)}
                    placeholder={pick("ملاحظات مدير الفرع...", "Manager notes...")}
                    className="w-full rounded-xl border border-border bg-background px-3 py-2"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <Btn variant="outline" size="sm" onClick={() => setShiftToClose(null)}>
                  {pick("إلغاء", "Cancel")}
                </Btn>
                <Btn size="sm" onClick={handleConfirmCloseShift} disabled={submittingClose}>
                  {submittingClose
                    ? pick("جاري الإغلاق...", "Closing...")
                    : pick("اعتماد النقدية وعرض تقرير التقفيل", "Confirm Cash & Show Closing Report")}
                </Btn>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Modal: Order Details */}
      {viewingOrder &&
        typeof document !== "undefined" &&
        createPortal(
          <div className="fixed inset-0 z-[100] bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-card text-card-foreground rounded-2xl border border-border max-w-md w-full p-5 space-y-4 shadow-xl">
              <div className="flex items-center justify-between">
                <h3 className="font-black text-base font-mono">{viewingOrder.orderNumber}</h3>
                <button
                  type="button"
                  onClick={() => setViewingOrder(null)}
                  className="text-muted-foreground hover:text-foreground text-sm font-bold cursor-pointer"
                >
                  ✕
                </button>
              </div>
              <div className="text-xs space-y-1 text-muted-foreground">
                <p>{pick("الكاشير:", "Cashier:")} <strong className="text-foreground">{viewingOrder.cashierName}</strong></p>
                <p>{pick("العميل:", "Customer:")} <strong className="text-foreground">{viewingOrder.customerName}</strong></p>
                <p>{pick("التوقيت:", "Date:")} <span className="font-mono">{viewingOrder.formattedDate}</span></p>
              </div>
              <div className="border-t border-b border-border/60 py-2 space-y-1.5 max-h-60 overflow-y-auto text-xs">
                {viewingOrder.items.map((it) => (
                  <div key={it.id} className="flex items-center justify-between">
                    <span>{lang === "en" ? it.name.en : it.name.ar} × {it.quantity}</span>
                    <span className="font-mono font-bold">{money(it.totalPrice)}</span>
                  </div>
                ))}
              </div>
              <div className="flex items-center justify-between font-black text-sm">
                <span>{pick("الإجمالي", "Total")}</span>
                <span className="font-mono text-primary">{money(viewingOrder.total)}</span>
              </div>
            </div>
          </div>,
          document.body
        )}

      <IncomingOrderPopupModal
        order={incomingCcAlert}
        onDismiss={() => setIncomingCcAlert(null)}
        onViewOrder={() => {
          setIncomingCcAlert(null);
          setActiveTab("call_center_orders");
        }}
      />
    </div>
  );
}
