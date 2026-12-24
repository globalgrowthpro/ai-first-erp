import { useEffect, useMemo, useState } from "react";
import {
  Banknote,
  Calendar,
  CheckCircle2,
  Clock,
  Coins,
  CreditCard,
  FileSpreadsheet,
  Printer,
  ShoppingBag,
  Ticket,
  Truck,
  User,
  Wallet,
} from "lucide-react";
import * as XLSX from "xlsx";
import { toast } from "sonner";
import { useI18n } from "@/lib/i18n";
import { safeDownloadWorkbook } from "@/lib/excel-utils";
import { supabase } from "@/integrations/supabase/client";
import {
  DEFAULT_OPERATING_WINDOW,
  getBusinessDateKey,
  isWithinBusinessWindow,
  usePosBusinessDayStore,
} from "@/lib/pos-business-day-store";
import { formatOrderDateTimeEnglish, type AdminPosOrder } from "@/lib/pos-orders-store";

export interface DayClosingShiftInfo {
  id: string;
  shiftNumber: string;
  cashierId: string;
  cashierName: string;
  openedAt: string;
  closedAt?: string | undefined;
  status: string;
  openingCash: number;
  closingCash?: number | undefined;
  variance?: number | undefined;
}

export interface DayClosingReportViewProps {
  branchId: string;
  branchLabel: string;
  branchOrders: AdminPosOrder[];
  branchShifts?: DayClosingShiftInfo[];
}

type PaymentBucketKey = "cash" | "card" | "wallet" | "talabat" | "waffarha" | "other";

interface LiveMethodMeta {
  id: string;
  ar: string;
  en: string;
  icon: string;
}

interface PaymentTotals {
  ordersCount: number;
  totalAmount: number;
  subtotal: number;
  vatAmount: number;
  discountAmount: number;
  cashCount: number;
  cash: number;
  cardCount: number;
  card: number;
  walletCount: number;
  wallet: number;
  talabatCount: number;
  talabat: number;
  waffarhaCount: number;
  waffarha: number;
  otherCount: number;
  other: number;
  byMethod: Record<string, { amount: number; count: number }>;
}

interface CashierClosingRow extends PaymentTotals {
  cashierKey: string;
  cashierId: string;
  cashierName: string;
  orders: AdminPosOrder[];
}

function emptyTotals(): PaymentTotals {
  return {
    ordersCount: 0,
    totalAmount: 0,
    subtotal: 0,
    vatAmount: 0,
    discountAmount: 0,
    cashCount: 0,
    cash: 0,
    cardCount: 0,
    card: 0,
    walletCount: 0,
    wallet: 0,
    talabatCount: 0,
    talabat: 0,
    waffarhaCount: 0,
    waffarha: 0,
    otherCount: 0,
    other: 0,
    byMethod: {},
  };
}

function classifyOrderPayment(o: AdminPosOrder): PaymentBucketKey {
  const pm = String(o.paymentMethod || "").toLowerCase().trim();
  const plat = String(o.orderPlatform || "").toLowerCase().trim();

  if (pm === "talabat" || pm === "talabat_app" || pm === "visa_talabat" || plat === "talabat") return "talabat";
  if (pm === "waffarha_voucher" || pm === "waffarha" || pm === "voucher" || plat === "waffarha") {
    return "waffarha";
  }
  if (pm === "cash" || pm === "كاش" || pm === "نقدي") return "cash";
  if (
    pm === "card" ||
    pm === "visa" ||
    pm === "visa_bank_misr" ||
    pm === "credit" ||
    pm === "mastercard" ||
    pm === "valu" ||
    pm === "فيزا"
  ) {
    return "card";
  }
  if (pm === "wallet" || pm === "instapay" || pm === "fawry" || pm === "محفظة" || pm === "إنستا باي") {
    return "wallet";
  }
  return "other";
}

function addOrderToTotals(acc: PaymentTotals, o: AdminPosOrder) {
  const amt = Number(o.total) || 0;
  const bucket = classifyOrderPayment(o);
  const rawPm = String(o.paymentMethod || "").toLowerCase().trim();
  const rawPlat = String(o.orderPlatform || "").toLowerCase().trim();
  const methodKey = rawPm || (rawPlat === "talabat" ? "talabat" : "cash");
  const prevM = acc.byMethod[methodKey] || { amount: 0, count: 0 };
  acc.byMethod[methodKey] = { amount: prevM.amount + amt, count: prevM.count + 1 };
  acc.ordersCount += 1;
  acc.totalAmount += amt;
  acc.subtotal += Number(o.subtotal) || 0;
  acc.vatAmount += Number(o.vatAmount) || 0;
  acc.discountAmount += Number(o.discountAmount) || 0;

  if (bucket === "cash") {
    acc.cashCount += 1;
    acc.cash += amt;
  } else if (bucket === "card") {
    acc.cardCount += 1;
    acc.card += amt;
  } else if (bucket === "wallet") {
    acc.walletCount += 1;
    acc.wallet += amt;
  } else if (bucket === "talabat") {
    acc.talabatCount += 1;
    acc.talabat += amt;
  } else if (bucket === "waffarha") {
    acc.waffarhaCount += 1;
    acc.waffarha += amt;
  } else {
    acc.otherCount += 1;
    acc.other += amt;
  }
}

export function DayClosingReportView({
  branchId,
  branchLabel,
  branchOrders,
  branchShifts = [],
}: DayClosingReportViewProps) {
  const { pick, money, n } = useI18n();
  usePosBusinessDayStore(branchId);

  const todayKey = useMemo(() => getBusinessDateKey(new Date(), DEFAULT_OPERATING_WINDOW), []);
  const yesterdayKey = useMemo(() => {
    const d = new Date(`${todayKey}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() - 1);
    return d.toISOString().slice(0, 10);
  }, [todayKey]);

  const [selectedDate, setSelectedDate] = useState<string>(() =>
    getBusinessDateKey(new Date(), DEFAULT_OPERATING_WINDOW)
  );
  const [timeFrom, setTimeFrom] = useState<string>(DEFAULT_OPERATING_WINDOW.opensAt);
  const [timeTo, setTimeTo] = useState<string>(DEFAULT_OPERATING_WINDOW.closesAt);
  const [reportScope, setReportScope] = useState<"summary" | "cashier">("summary");
  const [selectedCashierKey, setSelectedCashierKey] = useState<string>("all");

  // Orders for the selected Business Day & 09:00 AM -> 05:00 AM next day window
  const dayAllOrders = useMemo(
    () =>
      branchOrders.filter((o) =>
        isWithinBusinessWindow(o.createdAt, selectedDate, selectedDate, timeFrom, timeTo)
      ),
    [branchOrders, selectedDate, timeFrom, timeTo]
  );

  const validDayOrders = useMemo(
    () => dayAllOrders.filter((o) => o.status !== "cancelled"),
    [dayAllOrders]
  );

  const cancelledDayOrders = useMemo(
    () => dayAllOrders.filter((o) => o.status === "cancelled"),
    [dayAllOrders]
  );

  // Branch Overall Summary Totals
  const branchTotals = useMemo(() => {
    const t = emptyTotals();
    for (const o of validDayOrders) addOrderToTotals(t, o);
    return t;
  }, [validDayOrders]);

  // Per-Cashier Breakdown Rows
  const cashierRows = useMemo<CashierClosingRow[]>(() => {
    const map = new Map<string, CashierClosingRow>();
    for (const o of validDayOrders) {
      const cId = String(o.cashierId || "").trim();
      const cName = String(o.cashierName || cId || pick("كاشير غير محدد", "Unknown Cashier")).trim();
      const key = cId || cName;
      let row = map.get(key);
      if (!row) {
        row = {
          ...emptyTotals(),
          cashierKey: key,
          cashierId: cId || key,
          cashierName: cName,
          orders: [],
        };
        map.set(key, row);
      }
      addOrderToTotals(row, o);
      row.orders.push(o);
    }
    return Array.from(map.values()).sort((a, b) => b.totalAmount - a.totalAmount);
  }, [validDayOrders, pick]);

  const activeCashierRow = useMemo(() => {
    if (cashierRows.length === 0) return null;
    if (selectedCashierKey === "all") return cashierRows[0] ?? null;
    return cashierRows.find((r) => r.cashierKey === selectedCashierKey) ?? cashierRows[0] ?? null;
  }, [cashierRows, selectedCashierKey]);

  const activeCashierShifts = useMemo(() => {
    if (!activeCashierRow) return [];
    const targetId = activeCashierRow.cashierId.toLowerCase();
    const targetName = activeCashierRow.cashierName.toLowerCase();
    return branchShifts.filter((s) => {
      const sDate = getBusinessDateKey(s.openedAt, DEFAULT_OPERATING_WINDOW);
      if (sDate !== selectedDate) return false;
      return (
        s.cashierId.toLowerCase() === targetId ||
        s.cashierName.toLowerCase() === targetName
      );
    });
  }, [activeCashierRow, branchShifts, branchId, selectedDate]);

  const activeTotals = reportScope === "cashier" && activeCashierRow ? activeCashierRow : branchTotals;

  const [liveMethods, setLiveMethods] = useState<LiveMethodMeta[]>([]);
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [{ data: pmRows, error: pmErr }, { data: csRow }] = await Promise.all([
          (supabase as any)
            .from("pos_payment_methods")
            .select("id, name_ar, name_en, icon, is_active, sort_order")
            .order("sort_order", { ascending: true }),
          supabase.from("company_settings").select("branding").limit(1).maybeSingle(),
        ]);
        if (!active) return;
        let list: LiveMethodMeta[] = [];
        if (!pmErr && Array.isArray(pmRows) && pmRows.length > 0) {
          list = pmRows
            .filter((m: any) => m.is_active !== false && m.id)
            .map((m: any) => ({
              id: String(m.id).toLowerCase().trim(),
              ar: String(m.name_ar || m.name_en || m.id).trim(),
              en: String(m.name_en || m.name_ar || m.id).trim(),
              icon: String(m.icon || "💳").trim(),
            }));
        } else {
          const cloudMethods = (csRow as any)?.branding?.posPaymentMethods;
          if (Array.isArray(cloudMethods) && cloudMethods.length > 0) {
            list = cloudMethods
              .filter((m: any) => m && m.id)
              .map((m: any) => ({
                id: String(m.id).toLowerCase().trim(),
                ar: String(m.name?.ar || m.name_ar || m.name?.en || m.id).trim(),
                en: String(m.name?.en || m.name_en || m.name?.ar || m.id).trim(),
                icon: String(m.icon || "💳").trim(),
              }));
          }
        }
        if (list.length > 0) setLiveMethods(list);
      } catch {
        // ignore
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const paymentCards = useMemo(() => {
    const pct = (val: number) =>
      activeTotals.totalAmount > 0 ? Math.round((val / activeTotals.totalAmount) * 100) : 0;

    const palette = [
      "border-emerald-200 bg-emerald-50/70 dark:bg-emerald-950/25 dark:border-emerald-800/50 text-emerald-700 dark:text-emerald-300",
      "border-blue-200 bg-blue-50/70 dark:bg-blue-950/25 dark:border-blue-800/50 text-blue-700 dark:text-blue-300",
      "border-purple-200 bg-purple-50/70 dark:bg-purple-950/25 dark:border-purple-800/50 text-purple-700 dark:text-purple-300",
      "border-orange-200 bg-orange-50/70 dark:bg-orange-950/25 dark:border-orange-800/50 text-orange-700 dark:text-orange-300",
      "border-pink-200 bg-pink-50/70 dark:bg-pink-950/25 dark:border-pink-800/50 text-pink-700 dark:text-pink-300",
      "border-cyan-200 bg-cyan-50/70 dark:bg-cyan-950/25 dark:border-cyan-800/50 text-cyan-700 dark:text-cyan-300",
    ];
    const fallbackMeta: Record<string, { ar: string; en: string; icon: string }> = {
      cash: { ar: "كاش (نقدي)", en: "Cash", icon: "💵" },
      card: { ar: "فيزا / بطاقة", en: "Visa / Card", icon: "💳" },
      visa_bank_misr: { ar: "فيزا بنك مصر", en: "Banque Misr Visa", icon: "🏦" },
      visa_talabat: { ar: "فيزا طلبات", en: "Talabat Visa", icon: "🛵" },
      wallet: { ar: "إنستاباي / محفظة", en: "InstaPay / Wallet", icon: "📱" },
      instapay: { ar: "إنستا باي", en: "InstaPay", icon: "📱" },
      waffarha_voucher: { ar: "وفرها (Waffarha)", en: "Waffarha", icon: "🎟️" },
      talabat: { ar: "طلبات (Talabat)", en: "Talabat", icon: "🛵" },
      fawry: { ar: "فوري", en: "Fawry", icon: "⚡" },
      credit: { ar: "آجل / حساب عميل", en: "Credit", icon: "🏢" },
      valu: { ar: "تقسيط (ValU)", en: "ValU", icon: "🛍️" },
      bank_transfer: { ar: "تحويل بنكي", en: "Bank Transfer", icon: "🏦" },
      split: { ar: "دفع مجزأ", en: "Split", icon: "🔄" },
    };

    const metaMap = new Map<string, LiveMethodMeta>();
    for (const m of liveMethods) metaMap.set(m.id, m);

    const out: Array<{
      key: string;
      ar: string;
      en: string;
      emoji: string;
      count: number;
      amount: number;
      pct: number;
      cls: string;
    }> = [];
    const seen = new Set<string>();

    // Show every method with real orders on this day first (sorted by amount desc)
    const entries = Object.entries(activeTotals.byMethod || {})
      .filter(([, s]) => s.amount > 0 || s.count > 0)
      .sort((a, b) => b[1].amount - a[1].amount);

    entries.forEach(([key, stat], idx) => {
      seen.add(key);
      const m = metaMap.get(key) || fallbackMeta[key] || { ar: key, en: key, icon: "💳" };
      out.push({
        key,
        ar: m.ar,
        en: m.en,
        emoji: m.icon,
        count: stat.count,
        amount: stat.amount,
        pct: pct(stat.amount),
        cls: palette[idx % palette.length]!,
      });
    });

    // If no orders yet, show the live active methods from DB
    if (out.length === 0) {
      const seedList =
        liveMethods.length > 0
          ? liveMethods.slice(0, 6)
          : Object.entries(fallbackMeta).slice(0, 6).map(([id, m]) => ({ id, ...m }));
      seedList.forEach((m, idx) => {
        out.push({
          key: m.id,
          ar: m.ar,
          en: m.en,
          emoji: m.icon,
          count: 0,
          amount: 0,
          pct: 0,
          cls: palette[idx % palette.length]!,
        });
      });
    }

    return out;
  }, [activeTotals, liveMethods]);

  const handleExportExcel = () => {
    const wb = XLSX.utils.book_new();

    const summarySheetData = [
      {
        [pick("الفرع", "Branch")]: branchLabel,
        [pick("يوم العمل", "Business Date")]: selectedDate,
        [pick("عدد الطلبات", "Orders Count")]: branchTotals.ordersCount,
        [pick("الطلبات الملغاة", "Cancelled")]: cancelledDayOrders.length,
        [pick("إجمالي المبلغ", "Total Amount")]: Number(branchTotals.totalAmount.toFixed(2)),
        [pick("كاش", "Cash")]: Number(branchTotals.cash.toFixed(2)),
        [pick("فيزا", "Visa")]: Number(branchTotals.card.toFixed(2)),
        [pick("محفظة / إنستاباي", "Wallet")]: Number(branchTotals.wallet.toFixed(2)),
        [pick("طلبات", "Talabat")]: Number(branchTotals.talabat.toFixed(2)),
        [pick("وفرها", "Waffarha")]: Number(branchTotals.waffarha.toFixed(2)),
        [pick("أخرى", "Other")]: Number(branchTotals.other.toFixed(2)),
        [pick("الضريبة", "VAT")]: Number(branchTotals.vatAmount.toFixed(2)),
        [pick("الخصومات", "Discounts")]: Number(branchTotals.discountAmount.toFixed(2)),
      },
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summarySheetData), "Branch_Summary");

    const cashiersSheetData = cashierRows.map((c) => ({
      [pick("الكاشير", "Cashier")]: c.cashierName,
      [pick("عدد الطلبات", "Orders")]: c.ordersCount,
      [pick("كاش", "Cash")]: Number(c.cash.toFixed(2)),
      [pick("فيزا", "Visa")]: Number(c.card.toFixed(2)),
      [pick("محفظة / إنستاباي", "Wallet")]: Number(c.wallet.toFixed(2)),
      [pick("طلبات", "Talabat")]: Number(c.talabat.toFixed(2)),
      [pick("وفرها", "Waffarha")]: Number(c.waffarha.toFixed(2)),
      [pick("أخرى", "Other")]: Number(c.other.toFixed(2)),
      [pick("الإجمالي", "Total")]: Number(c.totalAmount.toFixed(2)),
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(cashiersSheetData), "Per_Cashier");

    const ordersToExport =
      reportScope === "cashier" && activeCashierRow ? activeCashierRow.orders : validDayOrders;
    const ordersSheetData = ordersToExport.map((o) => ({
      [pick("رقم الفاتورة", "Order #")]: o.orderNumber,
      [pick("الكاشير", "Cashier")]: o.cashierName,
      [pick("التوقيت", "Time")]: formatOrderDateTimeEnglish(o.createdAt),
      [pick("طريقة الدفع", "Payment")]: o.paymentMethodLabel || o.paymentMethod,
      [pick("القناة", "Platform")]: o.orderPlatformName || o.orderPlatform,
      [pick("الإجمالي", "Total")]: Number((o.total || 0).toFixed(2)),
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(ordersSheetData), "Orders");

    safeDownloadWorkbook(wb, `day-closing-${branchId}-${selectedDate}.xlsx`);
    toast.success(pick("تم تصدير تقرير إغلاق اليوم إلى Excel بنجاح", "Day closing report exported to Excel"));
  };

  return (
    <div className="space-y-4">
      {/* Header & Controls */}
      <div className="surface-panel rounded-2xl border border-border/80 p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="size-10 rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 flex items-center justify-center">
              <CheckCircle2 className="size-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-black text-foreground">
                {pick("تقرير إغلاق اليوم (إجمالي + لكل كاشير)", "Day Closing Report (Summary & Per-Cashier)")} —{" "}
                {branchLabel}
              </h2>
              <p className="text-[11px] text-muted-foreground">
                {pick(
                  "تفصيل كامل لعدد الطلبات والمبالغ حسب طرق الدفع لكل كاشير وإجمالي الفرع ليوم العمل",
                  "Full breakdown of orders, total amounts, and payment methods per cashier and branch total"
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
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
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
            >
              <FileSpreadsheet className="size-3.5" />
              <span>{pick("تصدير Excel", "Export Excel")}</span>
            </button>
          </div>
        </div>

        {/* Date & Report Scope Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-border/60">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-background px-2.5 py-1">
              <Calendar className="size-3.5 text-muted-foreground" />
              <span className="text-xs font-bold text-muted-foreground">
                {pick("يوم العمل:", "Business Day:")}
              </span>
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value || todayKey)}
                className="bg-transparent text-xs font-mono font-bold text-foreground focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={() => {
                setSelectedDate(todayKey);
                setTimeFrom(DEFAULT_OPERATING_WINDOW.opensAt);
                setTimeTo(DEFAULT_OPERATING_WINDOW.closesAt);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer transition-colors ${
                selectedDate === todayKey
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-background border-border text-muted-foreground hover:bg-muted"
              }`}
            >
              {pick("اليوم", "Today")}
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedDate(yesterdayKey);
                setTimeFrom(DEFAULT_OPERATING_WINDOW.opensAt);
                setTimeTo(DEFAULT_OPERATING_WINDOW.closesAt);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer transition-colors ${
                selectedDate === yesterdayKey
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-background border-border text-muted-foreground hover:bg-muted"
              }`}
            >
              {pick("أمس", "Yesterday")}
            </button>

            <div className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-background px-2.5 py-1">
              <Clock className="size-3.5 text-primary shrink-0" />
              <span className="text-[11px] font-bold text-muted-foreground">{pick("من:", "From:")}</span>
              <input
                type="time"
                value={timeFrom}
                onChange={(e) => setTimeFrom(e.target.value || DEFAULT_OPERATING_WINDOW.opensAt)}
                className="bg-transparent text-xs font-mono font-bold text-foreground focus:outline-none"
              />
              <span className="text-muted-foreground/40">|</span>
              <span className="text-[11px] font-bold text-muted-foreground">{pick("إلى:", "To:")}</span>
              <input
                type="time"
                value={timeTo}
                onChange={(e) => setTimeTo(e.target.value || DEFAULT_OPERATING_WINDOW.closesAt)}
                className="bg-transparent text-xs font-mono font-bold text-foreground focus:outline-none"
              />
              {timeFrom && timeTo && timeTo <= timeFrom && (
                <span className="px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold whitespace-nowrap">
                  {pick("اليوم التالي", "Next day")}
                </span>
              )}
            </div>
          </div>

          {/* Toggle: Overall Summary vs Per-Cashier */}
          <div className="inline-flex rounded-xl border border-border bg-muted/40 p-1 gap-1">
            <button
              type="button"
              onClick={() => setReportScope("summary")}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                reportScope === "summary"
                  ? "bg-card text-foreground shadow-xs border border-border/60"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {pick("التقرير الإجمالي للفرع", "Overall Branch Report")}
            </button>
            <button
              type="button"
              onClick={() => {
                setReportScope("cashier");
                if (selectedCashierKey === "all" && cashierRows[0]) {
                  setSelectedCashierKey(cashierRows[0].cashierKey);
                }
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                reportScope === "cashier"
                  ? "bg-card text-foreground shadow-xs border border-border/60"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {pick(`تقرير لكل كاشير (${n(cashierRows.length)})`, `Per-Cashier Report (${n(cashierRows.length)})`)}
            </button>
          </div>
        </div>

        {/* Cashier Selector (when Per-Cashier view is active) */}
        {reportScope === "cashier" && (
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border/60">
            <span className="text-xs font-bold text-muted-foreground inline-flex items-center gap-1">
              <User className="size-3.5" />
              {pick("اختر الكاشير:", "Select Cashier:")}
            </span>
            {cashierRows.length === 0 ? (
              <span className="text-xs text-muted-foreground">
                {pick("لا توجد طلبات مسجلة لأي كاشير في هذا اليوم", "No cashier orders recorded for this day")}
              </span>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {cashierRows.map((c) => {
                  const isSel = activeCashierRow?.cashierKey === c.cashierKey;
                  return (
                    <button
                      key={c.cashierKey}
                      type="button"
                      onClick={() => setSelectedCashierKey(c.cashierKey)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer transition-colors ${
                        isSel
                          ? "bg-primary text-primary-foreground border-primary shadow-xs"
                          : "bg-background border-border text-foreground hover:bg-muted"
                      }`}
                    >
                      <span>{c.cashierName}</span>
                      <span
                        className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                          isSel ? "bg-white/20 text-white" : "bg-muted text-muted-foreground"
                        }`}
                      >
                        {n(c.ordersCount)}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Top Headline Totals */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-primary/25 bg-primary/5 p-3.5 shadow-2xs">
          <div className="text-[11px] font-bold text-muted-foreground flex items-center justify-between">
            <span>{pick("إجمالي المبلغ", "Total Amount")}</span>
            <Coins className="size-4 text-primary" />
          </div>
          <div className="mt-1.5 font-mono font-black text-xl text-foreground">
            {money(activeTotals.totalAmount)}
          </div>
          <div className="mt-0.5 text-[10px] text-muted-foreground">
            {reportScope === "cashier" && activeCashierRow
              ? activeCashierRow.cashierName
              : branchLabel}
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-3.5 shadow-2xs">
          <div className="text-[11px] font-bold text-muted-foreground flex items-center justify-between">
            <span>{pick("عدد الطلبات", "Total Orders")}</span>
            <ShoppingBag className="size-4 text-cyan-600" />
          </div>
          <div className="mt-1.5 font-mono font-black text-xl text-foreground">
            {n(activeTotals.ordersCount)} {pick("طلب", "Orders")}
          </div>
          <div className="mt-0.5 text-[10px] text-muted-foreground">
            {pick("ملغى:", "Cancelled:")} {n(cancelledDayOrders.length)}
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-3.5 shadow-2xs">
          <div className="text-[11px] font-bold text-muted-foreground flex items-center justify-between">
            <span>{pick("متوسط الفاتورة", "Avg Ticket")}</span>
            <CreditCard className="size-4 text-amber-600" />
          </div>
          <div className="mt-1.5 font-mono font-black text-xl text-foreground">
            {money(
              activeTotals.ordersCount > 0
                ? activeTotals.totalAmount / activeTotals.ordersCount
                : 0
            )}
          </div>
          <div className="mt-0.5 text-[10px] text-muted-foreground">
            {pick("الضريبة:", "VAT:")} {money(activeTotals.vatAmount)}
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-3.5 shadow-2xs">
          <div className="text-[11px] font-bold text-muted-foreground flex items-center justify-between">
            <span>{pick("إجمالي الخصومات", "Discounts")}</span>
            <User className="size-4 text-rose-600" />
          </div>
          <div className="mt-1.5 font-mono font-black text-xl text-foreground">
            {money(activeTotals.discountAmount)}
          </div>
          <div className="mt-0.5 text-[10px] text-muted-foreground">
            {pick("عدد الكاشيرية:", "Cashiers:")} {n(cashierRows.length)}
          </div>
        </div>
      </div>

      {/* Payment Breakdown Cards */}
      <div className="surface-panel rounded-2xl border border-border/80 p-4 shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs sm:text-sm font-black text-foreground">
            {reportScope === "cashier" && activeCashierRow
              ? pick(
                  `تفصيل طرق الدفع للكاشير: ${activeCashierRow.cashierName}`,
                  `Payment Breakdown — ${activeCashierRow.cashierName}`
                )
              : pick("تفصيل طرق الدفع الإجمالي للفرع", "Overall Branch Payment Breakdown")}
          </h3>
          <span className="text-[11px] font-mono font-bold text-muted-foreground">
            {selectedDate}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {paymentCards.map((card) => (
            <div key={card.key} className={`rounded-xl border p-3 ${card.cls}`}>
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-black truncate">{pick(card.ar, card.en)}</span>
                <span className="text-sm shrink-0">{card.emoji}</span>
              </div>
              <div className="mt-1.5 font-mono font-black text-sm sm:text-base text-foreground">
                {money(card.amount)}
              </div>
              <div className="mt-1 flex items-center justify-between text-[10px] font-mono opacity-85">
                <span>
                  {n(card.count)} {pick("طلب", "ord")}
                </span>
                <span>{card.pct}%</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Summary Mode: All Cashiers Table */}
      {reportScope === "summary" && (
        <div className="surface-panel rounded-2xl border border-border/80 p-4 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs sm:text-sm font-black text-foreground">
              {pick("تقرير إغلاق اليوم لكل كاشير", "Per-Cashier Closing Summary")}
            </h3>
            <span className="text-[11px] text-muted-foreground">
              {pick("اضغط على أي كاشير لعرض تقريره التفصيلي", "Click any cashier to open their detailed report")}
            </span>
          </div>

          {cashierRows.length === 0 ? (
            <div className="py-8 text-center text-xs text-muted-foreground">
              {pick("لا توجد طلبات مسجلة في يوم العمل المحدد", "No orders recorded on this business day")}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-muted/60 border-b border-border font-black text-muted-foreground">
                    <th className="p-2.5 text-start whitespace-nowrap">{pick("الكاشير", "Cashier")}</th>
                    <th className="p-2.5 text-center whitespace-nowrap">{pick("الطلبات", "Orders")}</th>
                    <th className="p-2.5 text-center whitespace-nowrap">{pick("كاش", "Cash")}</th>
                    <th className="p-2.5 text-center whitespace-nowrap">{pick("فيزا", "Visa")}</th>
                    <th className="p-2.5 text-center whitespace-nowrap">{pick("محفظة", "Wallet")}</th>
                    <th className="p-2.5 text-center whitespace-nowrap">{pick("طلبات", "Talabat")}</th>
                    <th className="p-2.5 text-center whitespace-nowrap">{pick("وفرها", "Waffarha")}</th>
                    <th className="p-2.5 text-center whitespace-nowrap">{pick("أخرى", "Other")}</th>
                    <th className="p-2.5 text-center whitespace-nowrap">{pick("الإجمالي", "Total")}</th>
                    <th className="p-2.5 text-center whitespace-nowrap">{pick("التفاصيل", "Details")}</th>
                  </tr>
                </thead>
                <tbody>
                  {cashierRows.map((c) => (
                    <tr
                      key={c.cashierKey}
                      onClick={() => {
                        setSelectedCashierKey(c.cashierKey);
                        setReportScope("cashier");
                      }}
                      className="border-b border-border/50 hover:bg-muted/35 cursor-pointer transition-colors"
                    >
                      <td className="p-2.5 font-bold text-foreground whitespace-nowrap">{c.cashierName}</td>
                      <td className="p-2.5 text-center font-mono font-bold">{n(c.ordersCount)}</td>
                      <td className="p-2.5 text-center font-mono text-emerald-700 dark:text-emerald-300 font-bold">
                        {money(c.cash)}
                      </td>
                      <td className="p-2.5 text-center font-mono text-blue-700 dark:text-blue-300 font-bold">
                        {money(c.card)}
                      </td>
                      <td className="p-2.5 text-center font-mono text-purple-700 dark:text-purple-300 font-bold">
                        {money(c.wallet)}
                      </td>
                      <td className="p-2.5 text-center font-mono text-orange-700 dark:text-orange-300 font-bold">
                        {money(c.talabat)}
                      </td>
                      <td className="p-2.5 text-center font-mono text-pink-700 dark:text-pink-300 font-bold">
                        {money(c.waffarha)}
                      </td>
                      <td className="p-2.5 text-center font-mono">{money(c.other)}</td>
                      <td className="p-2.5 text-center font-mono font-black text-foreground">
                        {money(c.totalAmount)}
                      </td>
                      <td className="p-2.5 text-center">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-primary/10 text-primary text-[11px] font-bold">
                          {pick("عرض", "View")}
                        </span>
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-muted/70 font-black border-t-2 border-border">
                    <td className="p-2.5">{pick("الإجمالي الكلي للفرع", "Branch Grand Total")}</td>
                    <td className="p-2.5 text-center font-mono">{n(branchTotals.ordersCount)}</td>
                    <td className="p-2.5 text-center font-mono">{money(branchTotals.cash)}</td>
                    <td className="p-2.5 text-center font-mono">{money(branchTotals.card)}</td>
                    <td className="p-2.5 text-center font-mono">{money(branchTotals.wallet)}</td>
                    <td className="p-2.5 text-center font-mono">{money(branchTotals.talabat)}</td>
                    <td className="p-2.5 text-center font-mono">{money(branchTotals.waffarha)}</td>
                    <td className="p-2.5 text-center font-mono">{money(branchTotals.other)}</td>
                    <td className="p-2.5 text-center font-mono text-primary">
                      {money(branchTotals.totalAmount)}
                    </td>
                    <td className="p-2.5" />
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Per-Cashier Mode: Shifts & Orders Table */}
      {reportScope === "cashier" && activeCashierRow && (
        <div className="space-y-4">
          {activeCashierShifts.length > 0 && (
            <div className="surface-panel rounded-2xl border border-border/80 p-4 shadow-xs space-y-2">
              <h3 className="text-xs sm:text-sm font-black text-foreground">
                {pick("ملخص الورديات المسجلة للكاشير", "Cashier Shift Reconciliation")}
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-muted/60 border-b border-border font-bold text-muted-foreground">
                      <th className="p-2 text-start">{pick("رقم الوردية", "Shift #")}</th>
                      <th className="p-2 text-center">{pick("الحالة", "Status")}</th>
                      <th className="p-2 text-center">{pick("الافتتاحي", "Opening Cash")}</th>
                      <th className="p-2 text-center">{pick("الكاش الفعلي", "Closing Cash")}</th>
                      <th className="p-2 text-center">{pick("العجز / الزيادة", "Variance")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeCashierShifts.map((s) => (
                      <tr key={s.id} className="border-b border-border/50">
                        <td className="p-2 font-mono font-bold">{s.shiftNumber}</td>
                        <td className="p-2 text-center">{s.status}</td>
                        <td className="p-2 text-center font-mono">{money(s.openingCash)}</td>
                        <td className="p-2 text-center font-mono">
                          {s.closingCash != null ? money(s.closingCash) : "—"}
                        </td>
                        <td className="p-2 text-center font-mono">
                          {s.variance != null ? money(s.variance) : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="surface-panel rounded-2xl border border-border/80 p-4 shadow-xs space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs sm:text-sm font-black text-foreground">
                {pick(
                  `فواتير الكاشير (${n(activeCashierRow.orders.length)})`,
                  `Cashier Invoices (${n(activeCashierRow.orders.length)})`
                )}
              </h3>
            </div>
            <div className="overflow-x-auto max-h-96">
              <table className="w-full text-xs border-collapse">
                <thead className="sticky top-0 bg-muted/90 backdrop-blur-xs">
                  <tr className="border-b border-border font-bold text-muted-foreground">
                    <th className="p-2 text-start">{pick("رقم الفاتورة", "Order #")}</th>
                    <th className="p-2 text-center">{pick("التوقيت", "Time")}</th>
                    <th className="p-2 text-center">{pick("القناة", "Platform")}</th>
                    <th className="p-2 text-center">{pick("طريقة الدفع", "Payment")}</th>
                    <th className="p-2 text-center">{pick("الإجمالي", "Total")}</th>
                  </tr>
                </thead>
                <tbody>
                  {activeCashierRow.orders.map((o) => (
                    <tr key={o.id} className="border-b border-border/50 hover:bg-muted/30">
                      <td className="p-2 font-mono font-bold">{o.orderNumber}</td>
                      <td className="p-2 text-center font-mono text-[11px]">
                        {formatOrderDateTimeEnglish(o.createdAt)}
                      </td>
                      <td className="p-2 text-center">{o.orderPlatformName || o.orderPlatform}</td>
                      <td className="p-2 text-center">{o.paymentMethodLabel || o.paymentMethod}</td>
                      <td className="p-2 text-center font-mono font-black">{money(o.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
