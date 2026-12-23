import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  Building2,
  Calendar,
  Check,
  ChevronDown,
  Clock,
  Download,
  Printer,
  RefreshCw,
  Search,
  Store,
  X,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { useAuthStore } from "@/lib/auth-store";
import { supabase } from "@/integrations/supabase/client";
import {
  DEFAULT_OPERATING_WINDOW,
  addDaysYmd,
  getBusinessDateKey,
  isWithinBusinessWindow,
  usePosBusinessDayStore,
} from "@/lib/pos-business-day-store";
import { BRANCH_NAMES_MAP, usePosOrdersStore } from "@/lib/pos-orders-store";
import { useInventoryStore } from "@/lib/inventory-store";
import { resolveBranchName } from "@/components/pos/AdminPosShiftsView";

export const Route = createFileRoute("/branch-sales")({
  head: () => ({
    meta: [
      { title: "تقرير مبيعات الفروع — وزير الحلو — Hafez ERP" },
      {
        name: "description",
        content: "تقرير مبيعات الفروع التفصيلي من قاعدة البيانات الحية: الطلبات، مبيعات الأصناف، الضريبة، الخصم، الخدمة، وصافي المبيعات.",
      },
    ],
  }),
  component: BranchSalesReportPage,
});

const DEFAULT_BRANCH_TIME_FROM = DEFAULT_OPERATING_WINDOW.opensAt;
const DEFAULT_BRANCH_TIME_TO = DEFAULT_OPERATING_WINDOW.closesAt;

function getCairoDateKey(dateInput: string | number | Date): string {
  return getBusinessDateKey(dateInput);
}

function normalizeBranchText(v?: string): string {
  return String(v || "")
    .trim()
    .toLowerCase()
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/\s+/g, " ");
}

interface BranchSummaryRow {
  branchId: string;
  branchNameAr: string;
  branchNameEn: string;
  ordersCount: number;
  cash: number;
  visa: number;
  talabat: number;
  wallet: number;
  bankTransfer: number;
  otherPayments: number;
  vat: number;
  netSales: number;
}

function classifyBranchSalePayment(
  paymentMethod?: string,
  orderPlatform?: string
): "cash" | "visa" | "talabat" | "wallet" | "bankTransfer" | "otherPayments" {
  const pm = String(paymentMethod || "").toLowerCase().trim();
  const plat = String(orderPlatform || "").toLowerCase().trim();
  if (pm === "talabat" || pm === "talabat_app" || pm === "visa_talabat") return "talabat";
  if (pm === "cash" || pm === "كاش" || pm === "نقدي") return "cash";
  if (pm === "card" || pm === "visa" || pm === "visa_bank_misr" || pm === "mastercard" || pm === "valu" || pm === "pos_card") {
    return "visa";
  }
  if (pm === "bank_transfer") return "bankTransfer";
  if (pm === "wallet" || pm === "instapay" || pm === "fawry") return "wallet";
  if (plat === "talabat") return "talabat";
  return "otherPayments";
}

function BranchSalesReportPage() {
  const { pick, lang } = useI18n();
  const { currentUser } = useAuthStore();
  const { orders, loading, refresh } = usePosOrdersStore();
  const { branches: inventoryBranches = [] } = useInventoryStore();
  const [mounted, setMounted] = useState(false);
  const [fallbackShifts, setFallbackShifts] = useState<any[]>([]);
  const [dbBranches, setDbBranches] = useState<Array<{ id: string; code: string; ar: string; en: string }>>([]);
  const [rawBranchMap, setRawBranchMap] = useState<Map<string, { ar: string; en: string }>>(new Map());

  const loadLiveMeta = async () => {
    try {
      const [{ data: sh }, { data: br }] = await Promise.all([
        supabase.from("pos_shifts").select("*").order("opened_at", { ascending: false }).limit(200),
        supabase
          .from("branches")
          .select("id, code, name_ar, name_en, is_active")
          .order("created_at", { ascending: true }),
      ]);
      if (sh) setFallbackShifts(sh);
      if (Array.isArray(br) && br.length > 0) {
        const m = new Map<string, { ar: string; en: string }>();
        const list: Array<{ id: string; code: string; ar: string; en: string }> = [];
        for (const b of br as any[]) {
          const ar = String(b.name_ar || b.code || b.id || "").trim();
          const en = String(b.name_en || b.name_ar || b.code || b.id || "").trim();
          if (b.id) m.set(String(b.id), { ar, en });
          if (b.code) {
            m.set(String(b.code), { ar, en });
            m.set(String(b.code).toLowerCase(), { ar, en });
          }
          if (b.is_active !== false && (b.code || b.id)) {
            list.push({
              id: String(b.id || b.code),
              code: String(b.code || b.id),
              ar,
              en,
            });
          }
        }
        setRawBranchMap(m);
        setDbBranches(list);
      }
    } catch {}
  };

  useEffect(() => {
    setMounted(true);
    loadLiveMeta();
    const { data: authSub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" || event === "INITIAL_SESSION" || event === "TOKEN_REFRESHED") {
        loadLiveMeta();
      }
    });
    return () => {
      authSub?.subscription?.unsubscribe();
    };
  }, [currentUser.id]);

  // Combined branch lookup map from direct Supabase query + reactive inventoryStore branches
  const branchMap = useMemo(() => {
    const m = new Map<string, { ar: string; en: string }>(rawBranchMap);
    for (const b of inventoryBranches) {
      const ar = String(b.name?.ar || b.code || b.id || "").trim();
      const en = String(b.name?.en || b.name?.ar || b.code || b.id || "").trim();
      if (b.id && !m.has(String(b.id))) m.set(String(b.id), { ar, en });
      if (b.code) {
        if (!m.has(String(b.code))) m.set(String(b.code), { ar, en });
        if (!m.has(String(b.code).toLowerCase())) m.set(String(b.code).toLowerCase(), { ar, en });
      }
    }
    return m;
  }, [rawBranchMap, inventoryBranches]);

  const isAdmin = mounted ? currentUser.role === "admin" : true;
  const userAssignedBranch = mounted ? (currentUser.branchCode || currentUser.helpdeskBranch) : undefined;
  const isBranchRestricted = !isAdmin && Boolean(userAssignedBranch);

  const todayCairo = useMemo(() => getCairoDateKey(new Date()), []);
  usePosBusinessDayStore();
  const [fromDate, setFromDate] = useState<string>(todayCairo);
  const [toDate, setToDate] = useState<string>(todayCairo);
  const [timeFrom, setTimeFrom] = useState<string>(DEFAULT_BRANCH_TIME_FROM);
  const [timeTo, setTimeTo] = useState<string>(DEFAULT_BRANCH_TIME_TO);
  const [selectedBranches, setSelectedBranches] = useState<string[]>([]);
  const [branchMenuOpen, setBranchMenuOpen] = useState<boolean>(false);
  const [branchSearch, setBranchSearch] = useState<string>("");
  const branchDropdownRef = useRef<HTMLDivElement | null>(null);
  const branchSearchInputRef = useRef<HTMLInputElement | null>(null);
  const effectiveBranches = useMemo(
    () => (isBranchRestricted ? [userAssignedBranch as string] : selectedBranches),
    [isBranchRestricted, userAssignedBranch, selectedBranches]
  );

  const toggleBranch = (id: string) => {
    const clean = id.trim();
    const cleanLower = clean.toLowerCase();
    setSelectedBranches((prev) =>
      prev.some((x) => x.toLowerCase() === cleanLower)
        ? prev.filter((x) => x.toLowerCase() !== cleanLower)
        : [...prev, clean]
    );
  };

  useEffect(() => {
    if (!branchMenuOpen) return;
    const timer = setTimeout(() => branchSearchInputRef.current?.focus(), 20);
    const handleOutside = (e: MouseEvent) => {
      if (branchDropdownRef.current && !branchDropdownRef.current.contains(e.target as Node)) {
        setBranchMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setBranchMenuOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [branchMenuOpen]);

  const applyPreset = (preset: "today" | "week" | "month" | "all") => {
    const now = new Date();
    const today = getCairoDateKey(now);
    if (preset === "today") {
      setFromDate(today);
      setToDate(today);
      if (!timeFrom && !timeTo) {
        setTimeFrom(DEFAULT_BRANCH_TIME_FROM);
        setTimeTo(DEFAULT_BRANCH_TIME_TO);
      }
    } else if (preset === "week") {
      const start = new Date(now);
      start.setDate(start.getDate() - 6);
      setFromDate(getCairoDateKey(start));
      setToDate(today);
      if (!timeFrom && !timeTo) {
        setTimeFrom(DEFAULT_BRANCH_TIME_FROM);
        setTimeTo(DEFAULT_BRANCH_TIME_TO);
      }
    } else if (preset === "month") {
      setFromDate(today.slice(0, 8) + "01");
      setToDate(today);
      if (!timeFrom && !timeTo) {
        setTimeFrom(DEFAULT_BRANCH_TIME_FROM);
        setTimeTo(DEFAULT_BRANCH_TIME_TO);
      }
    } else {
      setFromDate("");
      setToDate("");
      setTimeFrom("");
      setTimeTo("");
    }
  };

  const handleDateInputChange = (nextFrom: string, nextTo: string) => {
    setFromDate(nextFrom);
    setToDate(nextTo);
    if (!nextFrom && !nextTo) {
      setTimeFrom("");
      setTimeTo("");
    } else if (!timeFrom && !timeTo) {
      setTimeFrom(DEFAULT_BRANCH_TIME_FROM);
      setTimeTo(DEFAULT_BRANCH_TIME_TO);
    }
  };

  const filteredOrders = useMemo(() => {
    if (!mounted) return [];
    const targets = effectiveBranches.map((effRaw) => {
      const eff = effRaw.trim().toLowerCase();
      const targetResolved = resolveBranchName(effRaw, branchMap);
      const targetDb = dbBranches.find(
        (b) => b.code.toLowerCase() === eff || b.id.toLowerCase() === eff
      );
      return {
        eff,
        dbCode: (targetDb?.code || "").trim().toLowerCase(),
        dbUuid: (targetDb?.id || "").trim().toLowerCase(),
        arNorm: normalizeBranchText(targetDb?.ar || targetResolved?.ar),
        enNorm: normalizeBranchText(targetDb?.en || targetResolved?.en),
      };
    });

    return orders.filter((o) => {
      if (o.status === "cancelled") return false;
      if (targets.length > 0) {
        const bId = (o.branchId || "").trim().toLowerCase();
        const orderResolved = resolveBranchName(o.branchId, branchMap);
        const orderArNorm = normalizeBranchText(orderResolved.ar || o.branchName?.ar);
        const orderEnNorm = normalizeBranchText(orderResolved.en || o.branchName?.en);
        const matched = targets.some((t) => {
          const matchesId =
            Boolean(bId) &&
            (bId === t.eff ||
              bId.includes(t.eff) ||
              t.eff.includes(bId) ||
              (Boolean(t.dbCode) && (bId === t.dbCode || bId.includes(t.dbCode))) ||
              (Boolean(t.dbUuid) && bId === t.dbUuid));
          const matchesName =
            (Boolean(t.arNorm) && orderArNorm === t.arNorm) ||
            (Boolean(t.enNorm) && orderEnNorm === t.enNorm);
          return matchesId || matchesName;
        });
        if (!matched) return false;
      }
      if (fromDate || toDate || timeFrom || timeTo) {
        if (!isWithinBusinessWindow(o.createdAt, fromDate, toDate, timeFrom, timeTo)) {
          return false;
        }
      }
      return true;
    });
  }, [mounted, orders, effectiveBranches, branchMap, dbBranches, fromDate, toDate, timeFrom, timeTo]);

  const branchRows = useMemo<BranchSummaryRow[]>(() => {
    const map = new Map<string, BranchSummaryRow>();

    for (const o of filteredOrders) {
      const resolvedOrderBranch = resolveBranchName(o.branchId, branchMap);
      const key = resolvedOrderBranch.ar || o.branchName?.ar || o.branchId || "korba";
      const mappedBranch = BRANCH_NAMES_MAP[o.branchId];
      const existing = map.get(key) || {
        branchId: o.branchId || key,
        branchNameAr: resolvedOrderBranch.ar || o.branchName?.ar || mappedBranch?.ar || key,
        branchNameEn: resolvedOrderBranch.en || o.branchName?.en || mappedBranch?.en || key,
        ordersCount: 0,
        cash: 0,
        visa: 0,
        talabat: 0,
        wallet: 0,
        bankTransfer: 0,
        otherPayments: 0,
        vat: 0,
        netSales: 0,
      };

      const total = Number(o.total) || 0;
      const explicitVat = Number(o.vatAmount) || 0;
      const orderVat = explicitVat > 0 ? explicitVat : total * 0.14;
      const bucket = classifyBranchSalePayment(o.paymentMethod, o.orderPlatform);

      existing.ordersCount += 1;
      existing[bucket] += total;
      existing.vat += orderVat;
      existing.netSales += total;

      map.set(key, existing);
    }

    // Supplement from pos_shifts for any branch that has recorded shift sales but no pos_orders rows
    const branchesWithOrders = new Set(map.keys());
    for (const s of fallbackShifts) {
      const rawBr = String(s.branch_id || "").trim();
      const resolved = resolveBranchName(rawBr, branchMap);
      if (fromDate || toDate || timeFrom || timeTo) {
        if (!isWithinBusinessWindow(s.opened_at || s.created_at, fromDate, toDate, timeFrom, timeTo)) {
          continue;
        }
      }

      if (effectiveBranches.length > 0) {
        const matched = effectiveBranches.some((effRaw) => {
          const eff = effRaw.toLowerCase();
          const rawLower = rawBr.toLowerCase();
          const targetResolved = resolveBranchName(effRaw, branchMap);
          const matchesId =
            (Boolean(rawLower) &&
              (rawLower === eff ||
                rawLower.includes(eff) ||
                eff.includes(rawLower))) ||
            String(s.shift_number || "").toLowerCase().includes(eff);
          const matchesName =
            resolved.ar === targetResolved.ar || resolved.en === targetResolved.en;
          return matchesId || matchesName;
        });
        if (!matched) continue;
      }

      const key = resolved.ar || rawBr || "korba";

      if (branchesWithOrders.has(key)) continue;
      const totalSales = Number(s.total_sales || 0);
      const ordersCnt = Number(s.orders_count || 0);
      if (totalSales <= 0 && ordersCnt <= 0) continue;

      const existing = map.get(key) || {
        branchId: rawBr || key,
        branchNameAr: resolved.ar,
        branchNameEn: resolved.en,
        ordersCount: 0,
        cash: 0,
        visa: 0,
        talabat: 0,
        wallet: 0,
        bankTransfer: 0,
        otherPayments: 0,
        vat: 0,
        netSales: 0,
      };
      const shCash = Number(s.cash_sales || 0);
      const shCard = Number(s.card_sales || 0);
      const shWallet = Number(s.wallet_sales || 0);
      const shOther = Math.max(0, totalSales - shCash - shCard - shWallet);
      existing.ordersCount += ordersCnt;
      existing.cash += shCash;
      existing.visa += shCard;
      existing.wallet += shWallet;
      existing.otherPayments += shOther;
      existing.vat += totalSales * 0.14;
      existing.netSales += totalSales;
      map.set(key, existing);
    }

    return Array.from(map.values()).sort((a, b) =>
      a.branchNameEn.localeCompare(b.branchNameEn)
    );
  }, [filteredOrders, fallbackShifts, branchMap, effectiveBranches, fromDate, toDate, timeFrom, timeTo]);

  // Display rows: when specific branches are selected, ensure every selected branch appears dynamically
  const displayBranchRows = useMemo<BranchSummaryRow[]>(() => {
    if (effectiveBranches.length === 0) return branchRows;
    const out = [...branchRows];
    const hasBranch = (selId: string, selAr: string, selEn: string) => {
      const idLow = selId.trim().toLowerCase();
      const arNorm = normalizeBranchText(selAr);
      const enNorm = normalizeBranchText(selEn);
      return out.some((r) => {
        const rIdLow = String(r.branchId || "").trim().toLowerCase();
        return (
          rIdLow === idLow ||
          (Boolean(arNorm) && normalizeBranchText(r.branchNameAr) === arNorm) ||
          (Boolean(enNorm) && normalizeBranchText(r.branchNameEn) === enNorm)
        );
      });
    };

    for (const sel of effectiveBranches) {
      const selLow = sel.trim().toLowerCase();
      const dbMatch = dbBranches.find(
        (b) => b.code.toLowerCase() === selLow || b.id.toLowerCase() === selLow
      );
      const resolved = resolveBranchName(sel, branchMap);
      const ar = dbMatch?.ar || resolved.ar || sel;
      const en = dbMatch?.en || resolved.en || ar;
      if (!hasBranch(sel, ar, en)) {
        out.push({
          branchId: dbMatch?.code || sel,
          branchNameAr: ar,
          branchNameEn: en,
          ordersCount: 0,
          cash: 0,
          visa: 0,
          talabat: 0,
          wallet: 0,
          bankTransfer: 0,
          otherPayments: 0,
          vat: 0,
          netSales: 0,
        });
      }
    }

    return out.sort((a, b) =>
      lang === "ar"
        ? a.branchNameAr.localeCompare(b.branchNameAr, "ar")
        : a.branchNameEn.localeCompare(b.branchNameEn, "en")
    );
  }, [branchRows, effectiveBranches, dbBranches, branchMap, lang]);

  const totals = useMemo(() => {
    return branchRows.reduce(
      (acc, r) => ({
        ordersCount: acc.ordersCount + r.ordersCount,
        cash: acc.cash + r.cash,
        visa: acc.visa + r.visa,
        talabat: acc.talabat + r.talabat,
        wallet: acc.wallet + r.wallet,
        bankTransfer: acc.bankTransfer + r.bankTransfer,
        otherPayments: acc.otherPayments + r.otherPayments,
        vat: acc.vat + r.vat,
        netSales: acc.netSales + r.netSales,
      }),
      {
        ordersCount: 0,
        cash: 0,
        visa: 0,
        talabat: 0,
        wallet: 0,
        bankTransfer: 0,
        otherPayments: 0,
        vat: 0,
        netSales: 0,
      }
    );
  }, [branchRows]);

  // Dynamic branch options directly from live Supabase `branches` table
  // (Only falls back to inventoryBranches/orders/shifts if Supabase `branches` hasn't returned rows)
  const branchFilterOptions = useMemo(() => {
    const byKey = new Map<string, { id: string; ar: string; en: string }>();
    const seenLabels = new Set<string>();

    const addOption = (id: string, ar: string, en: string) => {
      const cleanId = String(id || "").trim();
      const cleanAr = String(ar || cleanId).trim();
      const cleanEn = String(en || cleanAr).trim();
      if (!cleanId) return;
      const labelKey = normalizeBranchText(cleanAr);
      if (byKey.has(cleanId.toLowerCase()) || seenLabels.has(labelKey)) return;
      byKey.set(cleanId.toLowerCase(), { id: cleanId, ar: cleanAr, en: cleanEn });
      seenLabels.add(labelKey);
    };

    if (dbBranches.length > 0) {
      for (const b of dbBranches) {
        addOption(b.code || b.id, b.ar, b.en);
      }
    } else {
      for (const b of inventoryBranches) {
        if (b.isActive === false) continue;
        addOption(
          b.code || b.id,
          b.name?.ar || b.code || b.id,
          b.name?.en || b.name?.ar || b.code || b.id
        );
      }
    }

    // Only append truly unknown branch IDs found in live orders/shifts
    for (const o of orders) {
      if (!o.branchId) continue;
      const idLow = o.branchId.trim().toLowerCase();
      if (dbBranches.some((b) => b.id.toLowerCase() === idLow || b.code.toLowerCase() === idLow)) {
        continue;
      }
      const resolved = resolveBranchName(o.branchId, branchMap);
      addOption(o.branchId, resolved.ar || o.branchName?.ar || o.branchId, resolved.en || o.branchName?.en || o.branchId);
    }

    for (const s of fallbackShifts) {
      const rawBr = String(s.branch_id || "").trim();
      if (!rawBr) continue;
      const idLow = rawBr.toLowerCase();
      if (dbBranches.some((b) => b.id.toLowerCase() === idLow || b.code.toLowerCase() === idLow)) {
        continue;
      }
      const resolved = resolveBranchName(rawBr, branchMap);
      addOption(rawBr, resolved.ar, resolved.en);
    }

    return Array.from(byKey.values()).sort((a, b) =>
      lang === "ar" ? a.ar.localeCompare(b.ar, "ar") : a.en.localeCompare(b.en, "en")
    );
  }, [dbBranches, inventoryBranches, orders, fallbackShifts, branchMap, lang]);

  const filteredBranchOptions = useMemo(() => {
    const q = normalizeBranchText(branchSearch);
    if (!q) return branchFilterOptions;
    return branchFilterOptions.filter(
      (b) =>
        normalizeBranchText(b.ar).includes(q) ||
        normalizeBranchText(b.en).includes(q) ||
        normalizeBranchText(b.id).includes(q)
    );
  }, [branchFilterOptions, branchSearch]);

  const effectiveBranchLabel = useMemo(() => {
    if (effectiveBranches.length === 0) return { ar: "الكل", en: "All" };
    const resolveOne = (id: string) => {
      const opt = branchFilterOptions.find(
        (b) => b.id.toLowerCase() === id.toLowerCase()
      );
      if (opt) return { ar: opt.ar, en: opt.en };
      const resolved = resolveBranchName(id, branchMap);
      return {
        ar: resolved.ar || BRANCH_NAMES_MAP[id]?.ar || id,
        en: resolved.en || BRANCH_NAMES_MAP[id]?.en || id,
      };
    };
    if (effectiveBranches.length === 1) {
      return resolveOne(effectiveBranches[0]);
    }
    const labels = effectiveBranches.map(resolveOne);
    if (labels.length <= 3) {
      return {
        ar: labels.map((l) => l.ar).join("، "),
        en: labels.map((l) => l.en).join(", "),
      };
    }
    return {
      ar: `${labels.length} فروع محددة`,
      en: `${labels.length} branches selected`,
    };
  }, [effectiveBranches, branchFilterOptions, branchMap]);

  const handleExportCsv = () => {
    const header = [
      pick("الفرع", "Branch"),
      pick("الطلبات", "Orders"),
      pick("كاش", "Cash"),
      pick("فيزا / بطاقة", "Visa / Card"),
      pick("طلبات", "Talabat"),
      pick("محفظة / إنستاباي", "Wallet / InstaPay"),
      pick("تحويل بنكي", "Bank Transfer"),
      pick("وفرها / أخرى", "Waffarha / Other"),
      pick("ضريبة القيمة المضافة (14%)", "VAT (14%)"),
      pick("صافي المبيعات", "Net Sales"),
    ].join(",");

    const rowsCsv = displayBranchRows.map((r) =>
      [
        `"${(lang === "ar" ? r.branchNameAr : r.branchNameEn).replace(/"/g, '""')}"`,
        r.ordersCount,
        r.cash.toFixed(2),
        r.visa.toFixed(2),
        r.talabat.toFixed(2),
        r.wallet.toFixed(2),
        r.bankTransfer.toFixed(2),
        r.otherPayments.toFixed(2),
        r.vat.toFixed(2),
        r.netSales.toFixed(2),
      ].join(",")
    );

    rowsCsv.push(
      [
        `"${pick("الإجمالي", "Total")}"`,
        totals.ordersCount,
        totals.cash.toFixed(2),
        totals.visa.toFixed(2),
        totals.talabat.toFixed(2),
        totals.wallet.toFixed(2),
        totals.bankTransfer.toFixed(2),
        totals.otherPayments.toFixed(2),
        totals.vat.toFixed(2),
        totals.netSales.toFixed(2),
      ].join(",")
    );

    const blob = new Blob(["\uFEFF" + [header, ...rowsCsv].join("\r\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `branch-sales-${fromDate || "all"}-${toDate || "all"}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      {/* Header & Controls */}
      <div className="rounded-2xl border border-border bg-card p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="size-10 rounded-xl bg-cyan-500/15 text-cyan-700 dark:text-cyan-400 flex items-center justify-center border border-cyan-500/25">
              <Store className="size-5" />
            </div>
            <div>
              <h1 className="text-base font-black text-foreground">
                {pick("تقرير مبيعات الفروع", "Branch Sales Summary Report")}
              </h1>
              <p className="text-xs text-muted-foreground">
                {pick(
                  "إجمالي مبيعات الفروع الحية من قاعدة البيانات (توقيت القاهرة)",
                  "Live branch sales summary from Supabase database (Africa/Cairo)"
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                refresh();
                loadLiveMeta();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border bg-background hover:bg-muted text-xs font-bold cursor-pointer"
            >
              <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
              <span>{pick("تحديث", "Refresh")}</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border bg-background hover:bg-muted text-xs font-bold cursor-pointer"
            >
              <Printer className="size-3.5" />
              <span>{pick("طباعة", "Print")}</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
            >
              <Download className="size-3.5" />
              <span>{pick("تصدير Excel", "Export Excel")}</span>
            </button>
          </div>
        </div>

        {/* Filter Bar (Chain/Branch + From/To Dates + From/To Time + Quick Presets in one line) */}
        <div className="flex flex-wrap lg:flex-nowrap items-center gap-1.5 pt-2 border-t border-border/60 text-xs">
          <div className="flex items-center gap-1 shrink-0">
            <Building2 className="size-3.5 text-muted-foreground shrink-0" />
            <span className="font-bold text-muted-foreground whitespace-nowrap">
              {pick("الفرع:", "Branch:")}
            </span>
            {isBranchRestricted ? (
              <span className="rounded-lg border border-border bg-muted/60 px-2 py-1 text-xs font-bold text-foreground whitespace-nowrap">
                {pick(effectiveBranchLabel.ar, effectiveBranchLabel.en)}
              </span>
            ) : (
              <div ref={branchDropdownRef} className="relative">
                <button
                  type="button"
                  onClick={() => setBranchMenuOpen((o) => !o)}
                  className="inline-flex items-center justify-between gap-1.5 min-w-[160px] max-w-[205px] rounded-lg border border-border bg-background hover:bg-muted/40 px-2 py-1 text-xs font-bold text-foreground cursor-pointer transition-colors"
                >
                  <span className="truncate">
                    {selectedBranches.length === 0
                      ? pick(`الكل (جميع الفروع - ${branchFilterOptions.length})`, `All Branches (${branchFilterOptions.length})`)
                      : selectedBranches.length === 1
                        ? pick(effectiveBranchLabel.ar, effectiveBranchLabel.en)
                        : pick(`${selectedBranches.length} فروع محددة`, `${selectedBranches.length} branches selected`)}
                  </span>
                  <ChevronDown className={`size-3.5 shrink-0 text-muted-foreground transition-transform ${branchMenuOpen ? "rotate-180" : ""}`} />
                </button>

                {branchMenuOpen && (
                  <div className="absolute start-0 top-full mt-1.5 z-50 w-72 sm:w-80 rounded-xl border border-border bg-card shadow-lg overflow-hidden">
                    <div className="p-2 border-b border-border/70 bg-muted/30">
                      <div className="relative flex items-center">
                        <Search className="size-3.5 text-muted-foreground absolute start-2.5 pointer-events-none" />
                        <input
                          ref={branchSearchInputRef}
                          type="text"
                          value={branchSearch}
                          onChange={(e) => setBranchSearch(e.target.value)}
                          placeholder={pick("ابحث باسم الفرع أو الكود...", "Search branch name or code...")}
                          className="w-full rounded-lg border border-border bg-background ps-8 pe-7 py-1.5 text-xs font-semibold text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
                        />
                        {branchSearch && (
                          <button
                            type="button"
                            onClick={() => setBranchSearch("")}
                            className="absolute end-2 text-muted-foreground hover:text-foreground cursor-pointer"
                            aria-label={pick("مسح البحث", "Clear search")}
                          >
                            <X className="size-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="max-h-72 overflow-y-auto p-1 space-y-0.5">
                      {!branchSearch.trim() && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedBranches([]);
                            setBranchSearch("");
                          }}
                          className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs font-bold text-start cursor-pointer transition-colors ${
                            selectedBranches.length === 0
                              ? "bg-primary text-primary-foreground"
                              : "hover:bg-muted text-foreground"
                          }`}
                        >
                          <span>{pick(`الكل (جميع الفروع - ${branchFilterOptions.length})`, `All Branches (${branchFilterOptions.length})`)}</span>
                          {selectedBranches.length === 0 && <Check className="size-3.5 shrink-0" />}
                        </button>
                      )}

                      {filteredBranchOptions.length === 0 ? (
                        <div className="py-6 text-center text-xs text-muted-foreground font-semibold">
                          {pick("لا توجد فروع مطابقة للبحث", "No matching branches found")}
                        </div>
                      ) : (
                        filteredBranchOptions.map((b) => {
                          const isSelected = selectedBranches.some(
                            (x) => x.toLowerCase() === b.id.toLowerCase()
                          );
                          return (
                            <button
                              key={b.id}
                              type="button"
                              onClick={() => toggleBranch(b.id)}
                              className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs font-bold text-start cursor-pointer transition-colors ${
                                isSelected
                                  ? "bg-primary/10 text-primary border border-primary/25"
                                  : "hover:bg-muted text-foreground border border-transparent"
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  className={`size-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                                    isSelected
                                      ? "bg-primary border-primary text-primary-foreground"
                                      : "border-border bg-background"
                                  }`}
                                >
                                  {isSelected && <Check className="size-3" />}
                                </span>
                                <span className="truncate">{pick(b.ar, b.en)}</span>
                              </div>
                              <span className={`text-[10px] font-mono shrink-0 ${isSelected ? "text-primary" : "text-muted-foreground"}`}>
                                {b.id}
                              </span>
                            </button>
                          );
                        })
                      )}
                    </div>
                    {selectedBranches.length > 0 && (
                      <div className="flex items-center justify-between gap-2 px-2.5 py-2 border-t border-border/70 bg-muted/30 text-[11px] font-bold">
                        <button
                          type="button"
                          onClick={() => setSelectedBranches([])}
                          className="text-muted-foreground hover:text-destructive cursor-pointer"
                        >
                          {pick(`مسح التحديد (${selectedBranches.length})`, `Clear (${selectedBranches.length})`)}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setBranchMenuOpen(false);
                            setBranchSearch("");
                          }}
                          className="px-2.5 py-1 rounded-lg bg-primary text-primary-foreground hover:opacity-90 cursor-pointer"
                        >
                          {pick("تم", "Done")}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-1 rounded-lg border border-border bg-background px-1.5 py-1 shrink-0">
            <Calendar className="size-3.5 text-muted-foreground shrink-0" />
            <span className="font-bold text-muted-foreground">{pick("من:", "From:")}</span>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => handleDateInputChange(e.target.value, toDate)}
              className="bg-transparent text-[11px] font-mono font-bold focus:outline-none cursor-pointer w-[112px]"
            />
            <span className="text-muted-foreground/40">|</span>
            <span className="font-bold text-muted-foreground">{pick("إلى:", "To:")}</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => handleDateInputChange(fromDate, e.target.value)}
              className="bg-transparent text-[11px] font-mono font-bold focus:outline-none cursor-pointer w-[112px]"
            />
          </div>

          <div className="flex items-center gap-1 rounded-lg border border-border bg-background px-1.5 py-1 shrink-0">
            <Clock className="size-3.5 text-primary shrink-0" />
            <span className="font-bold text-muted-foreground">{pick("من:", "From:")}</span>
            <input
              type="time"
              value={timeFrom}
              onChange={(e) => setTimeFrom(e.target.value)}
              className="bg-transparent text-[11px] font-mono font-bold focus:outline-none cursor-pointer"
            />
            <span className="text-muted-foreground/40">|</span>
            <span className="font-bold text-muted-foreground">{pick("إلى:", "To:")}</span>
            <input
              type="time"
              value={timeTo}
              onChange={(e) => setTimeTo(e.target.value)}
              className="bg-transparent text-[11px] font-mono font-bold focus:outline-none cursor-pointer"
            />
            {(fromDate || toDate) && timeFrom && timeTo && timeTo <= timeFrom && (
              <span className="px-1 py-0.5 rounded bg-blue-500/10 text-blue-700 dark:text-blue-300 text-[10px] font-bold whitespace-nowrap">
                {pick("اليوم التالي", "Next day")}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1 ms-auto shrink-0">
            <button
              type="button"
              onClick={() => applyPreset("today")}
              className="px-2 py-1 rounded-lg border border-border bg-muted/50 hover:bg-muted text-[11px] font-bold cursor-pointer whitespace-nowrap"
            >
              {pick("اليوم", "Today")}
            </button>
            <button
              type="button"
              onClick={() => applyPreset("week")}
              className="px-2 py-1 rounded-lg border border-border bg-muted/50 hover:bg-muted text-[11px] font-bold cursor-pointer whitespace-nowrap"
            >
              {pick("آخر 7 أيام", "7 Days")}
            </button>
            <button
              type="button"
              onClick={() => applyPreset("month")}
              className="px-2 py-1 rounded-lg border border-border bg-muted/50 hover:bg-muted text-[11px] font-bold cursor-pointer whitespace-nowrap"
            >
              {pick("هذا الشهر", "This Month")}
            </button>
            <button
              type="button"
              onClick={() => applyPreset("all")}
              className="px-2 py-1 rounded-lg border border-border bg-muted/50 hover:bg-muted text-[11px] font-bold cursor-pointer whitespace-nowrap"
            >
              {pick("الكل", "All")}
            </button>
          </div>
        </div>
      </div>

      {/* Summary Banner + Classic Branch Table */}
      <div className="rounded-2xl border border-border bg-card shadow-xs overflow-hidden">
        <div className="bg-cyan-100 dark:bg-cyan-950/60 border-b border-cyan-300 dark:border-cyan-800 px-4 py-2 flex flex-wrap items-center justify-around gap-4 text-xs font-black text-slate-900 dark:text-cyan-100">
          <span>
            {pick("مصدر البيانات:", "Data Source:")}{" "}
            {pick("طلبات نقاط البيع (POS)", "Live POS Orders")}
          </span>
          <span>
            {pick("السلسلة:", "Chain:")}{" "}
            {pick(effectiveBranchLabel.ar, effectiveBranchLabel.en)}
          </span>
          <span>
            {pick("من:", "From:")}{" "}
            <span className="font-mono">
              {fromDate || "—"} {timeFrom || ""}
            </span>
          </span>
          <span>
            {pick("إلى:", "To:")}{" "}
            <span className="font-mono">
              {toDate
                ? (timeFrom && timeTo && timeTo <= timeFrom ? addDaysYmd(toDate, 1) : toDate)
                : "—"}{" "}
              {timeTo || ""}
            </span>
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-cyan-100/80 dark:bg-cyan-950/40 text-slate-900 dark:text-cyan-100 border-b border-border font-black">
                <th className="p-2.5 text-start border-e border-border/60 whitespace-nowrap">
                  {pick("الفرع", "Branch")}
                </th>
                <th className="p-2.5 text-center border-e border-border/60 whitespace-nowrap">
                  {pick("الطلبات", "Orders")}
                </th>
                <th className="p-2.5 text-center border-e border-border/60 whitespace-nowrap">
                  {pick("💵 كاش", "💵 Cash")}
                </th>
                <th className="p-2.5 text-center border-e border-border/60 whitespace-nowrap">
                  {pick("💳 فيزا", "💳 Visa")}
                </th>
                <th className="p-2.5 text-center border-e border-border/60 whitespace-nowrap">
                  {pick("🛵 طلبات", "🛵 Talabat")}
                </th>
                <th className="p-2.5 text-center border-e border-border/60 whitespace-nowrap">
                  {pick("📱 محفظة", "📱 Wallet")}
                </th>
                <th className="p-2.5 text-center border-e border-border/60 whitespace-nowrap">
                  {pick("🏦 تحويل بنكي", "🏦 Bank Transfer")}
                </th>
                <th className="p-2.5 text-center border-e border-border/60 whitespace-nowrap">
                  {pick("🎟️ وفرها / أخرى", "🎟️ Waffarha / Other")}
                </th>
                <th className="p-2.5 text-center border-e border-border/60 whitespace-nowrap">
                  {pick("🧾 الضريبة (14%)", "🧾 VAT (14%)")}
                </th>
                <th className="p-2.5 text-center whitespace-nowrap">
                  {pick("صافي المبيعات", "Net Sales")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {!mounted || (loading && displayBranchRows.length === 0) ? (
                <tr>
                  <td colSpan={10} className="p-8 text-center text-muted-foreground font-bold">
                    {pick("جاري تحميل مبيعات الفروع من قاعدة البيانات...", "Loading branch sales from database...")}
                  </td>
                </tr>
              ) : displayBranchRows.length === 0 ? (
                <tr>
                  <td colSpan={10} className="p-8 text-center text-muted-foreground font-bold">
                    {pick("لا توجد مبيعات مسجلة في الفترة المحددة", "No sales found for the selected period")}
                  </td>
                </tr>
              ) : (
                displayBranchRows.map((row) => (
                  <tr key={row.branchId} className="hover:bg-muted/40 transition-colors">
                    <td className="p-2.5 font-bold text-foreground bg-amber-50/70 dark:bg-amber-950/20 border-e border-border/60 whitespace-nowrap">
                      {pick(row.branchNameAr, row.branchNameEn)}
                    </td>
                    <td className="p-2.5 text-center font-mono font-bold text-indigo-700 dark:text-indigo-300 border-e border-border/60">
                      {row.ordersCount}
                    </td>
                    <td className="p-2.5 text-center font-mono font-bold text-emerald-700 dark:text-emerald-300 border-e border-border/60">
                      {row.cash.toFixed(2)}
                    </td>
                    <td className="p-2.5 text-center font-mono font-bold text-blue-700 dark:text-blue-300 border-e border-border/60">
                      {row.visa.toFixed(2)}
                    </td>
                    <td className="p-2.5 text-center font-mono font-bold text-orange-700 dark:text-orange-300 border-e border-border/60">
                      {row.talabat.toFixed(2)}
                    </td>
                    <td className="p-2.5 text-center font-mono font-bold text-purple-700 dark:text-purple-300 border-e border-border/60">
                      {row.wallet.toFixed(2)}
                    </td>
                    <td className="p-2.5 text-center font-mono font-bold text-cyan-700 dark:text-cyan-300 border-e border-border/60">
                      {row.bankTransfer.toFixed(2)}
                    </td>
                    <td className="p-2.5 text-center font-mono border-e border-border/60">
                      {row.otherPayments.toFixed(2)}
                    </td>
                    <td className="p-2.5 text-center font-mono font-bold text-violet-700 dark:text-violet-300 border-e border-border/60">
                      {row.vat.toFixed(2)}
                    </td>
                    <td className="p-2.5 text-center font-mono font-black text-indigo-800 dark:text-indigo-300">
                      {row.netSales.toFixed(2)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            <tfoot>
              <tr className="bg-cyan-100/90 dark:bg-cyan-950/60 border-t-2 border-cyan-400 dark:border-cyan-700 font-black text-slate-900 dark:text-cyan-100">
                <td className="p-2.5 text-start border-e border-border/60">
                  {pick("الإجمالي", "Total")}
                </td>
                <td className="p-2.5 text-center font-mono border-e border-border/60">
                  {totals.ordersCount}
                </td>
                <td className="p-2.5 text-center font-mono border-e border-border/60">
                  {totals.cash.toFixed(2)}
                </td>
                <td className="p-2.5 text-center font-mono border-e border-border/60">
                  {totals.visa.toFixed(2)}
                </td>
                <td className="p-2.5 text-center font-mono border-e border-border/60">
                  {totals.talabat.toFixed(2)}
                </td>
                <td className="p-2.5 text-center font-mono border-e border-border/60">
                  {totals.wallet.toFixed(2)}
                </td>
                <td className="p-2.5 text-center font-mono border-e border-border/60">
                  {totals.bankTransfer.toFixed(2)}
                </td>
                <td className="p-2.5 text-center font-mono border-e border-border/60">
                  {totals.otherPayments.toFixed(2)}
                </td>
                <td className="p-2.5 text-center font-mono border-e border-border/60">
                  {totals.vat.toFixed(2)}
                </td>
                <td className="p-2.5 text-center font-mono text-indigo-900 dark:text-cyan-200">
                  {totals.netSales.toFixed(2)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
}
