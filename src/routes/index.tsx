import { useMemo, useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { AlertTriangle, CheckCircle2, Sparkles, Building2, ExternalLink, Store, Receipt, Radio, MapPin, RefreshCw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useI18n } from "@/lib/i18n";
import { useAuthStore } from "@/lib/auth-store";
import { DataTable, KpiCard, PageHeader, Panel, StatusPill, Td, Btn } from "@/components/kit";
import { useSalesStore, usePurchasesStore } from "@/lib/documents-store";
import { useAccountsStore } from "@/lib/accounting-store";
import { useInventoryStore } from "@/lib/inventory-store";
import { useHrStore } from "@/lib/hr-store";
import { useOrgStore } from "@/lib/org-store";
import { useManufacturingStore } from "@/lib/manufacturing-store";
import { useCompanySettings } from "@/lib/settings-store";
import { BRANCH_NAMES_MAP, usePosOrdersStore, formatOrderDateTimeEnglish } from "@/lib/pos-orders-store";
import { getBusinessDateKey, getCurrentBusinessDateKey, usePosBusinessDayStore } from "@/lib/pos-business-day-store";

// Cached Intl formatter at module scope (avoids 40,000+ allocations per render on 5,000+ orders)
const DASHBOARD_CAIRO_YMD_FMT = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Africa/Cairo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function toCairoYmd(input?: string | number | Date): string {
  if (!input) return "";
  const d = input instanceof Date ? input : new Date(input);
  if (isNaN(d.getTime())) return String(input).slice(0, 10);
  return DASHBOARD_CAIRO_YMD_FMT.format(d);
}

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Hafez ERP — AI-First ERP Dashboard" },
      {
        name: "description",
        content:
          "Bilingual AI-first ERP dashboard: live sales, cash, receivables, inventory and AI insights backed by Supabase.",
      },
      { property: "og:title", content: "Hafez ERP — AI-First ERP Dashboard" },
      {
        property: "og:description",
        content: "Traditional ERP plus an AI operating layer with live Supabase telemetry.",
      },
    ],
  }),
  component: Dashboard,
});

function Dashboard() {
  const { t, pick, money, n, lang } = useI18n();
  const { settings: companySettings } = useCompanySettings();
  const { currentUser } = useAuthStore();
  const { users: orgUsers } = useOrgStore();
  const { employees, leaves, approveLeaveRequest } = useHrStore();
  const isAdmin = currentUser.role === "admin";
  const initialBranch = !isAdmin
    ? (currentUser.branch || currentUser.branchCode || currentUser.helpdeskBranch || "").trim()
    : "";
  const isBranchRole = currentUser.role === "branch_manager" || currentUser.role === "pos_cashier";
  const isBranchScoped = Boolean(initialBranch) || isBranchRole;

  const [liveProfileBranch, setLiveProfileBranch] = useState<string>("");
  const [dbBranches, setDbBranches] = useState<Array<{ id: string; code: string; ar: string; en: string }>>([]);

  useEffect(() => {
    if (!isBranchScoped) return;
    supabase
      .from("branches")
      .select("id, code, name_ar, name_en")
      .eq("is_active", true)
      .order("created_at", { ascending: true })
      .then(({ data }) => {
        if (Array.isArray(data)) {
          setDbBranches(
            data.map((b: any) => ({
              id: String(b.id),
              code: String(b.code || "").trim().toLowerCase(),
              ar: String(b.name_ar || b.code || ""),
              en: String(b.name_en || b.code || ""),
            }))
          );
        }
      });

    if (!initialBranch && (currentUser.id || currentUser.email || currentUser.name?.ar)) {
      const fetchProfBranch = async () => {
        if (currentUser.id) {
          const { data } = await supabase
            .from("profiles")
            .select("branch, helpdesk_branch")
            .eq("id", currentUser.id)
            .maybeSingle();
          const b = String((data as any)?.branch || (data as any)?.helpdesk_branch || "").trim();
          if (b) { setLiveProfileBranch(b); return; }
        }
        if (currentUser.email) {
          const { data } = await supabase
            .from("profiles")
            .select("branch, helpdesk_branch")
            .ilike("email", currentUser.email.trim())
            .maybeSingle();
          const b = String((data as any)?.branch || (data as any)?.helpdesk_branch || "").trim();
          if (b) { setLiveProfileBranch(b); return; }
        }
        if (currentUser.name?.ar) {
          const { data } = await supabase
            .from("profiles")
            .select("branch, helpdesk_branch")
            .eq("full_name_ar", currentUser.name.ar.trim())
            .maybeSingle();
          const b = String((data as any)?.branch || (data as any)?.helpdesk_branch || "").trim();
          if (b) setLiveProfileBranch(b);
        }
      };
      fetchProfBranch().catch(() => {});
    }
  }, [isBranchScoped, initialBranch, currentUser.id, currentUser.email, currentUser.name?.ar]);

  const orgMatchedBranch = useMemo(() => {
    if (initialBranch || liveProfileBranch || !isBranchScoped) return "";
    const emailLow = (currentUser.email || "").trim().toLowerCase();
    const nameAr = (currentUser.name?.ar || "").trim();
    const matchedOrg = (orgUsers || []).find(
      (u) =>
        u.id === currentUser.id ||
        (emailLow && u.email?.toLowerCase() === emailLow) ||
        (nameAr && u.name?.ar?.trim() === nameAr)
    );
    if (matchedOrg?.branch || matchedOrg?.helpdeskBranch) {
      return String(matchedOrg.branch || matchedOrg.helpdeskBranch).trim();
    }
    const matchedEmp = (employees || []).find(
      (e) =>
        (emailLow && e.email?.toLowerCase() === emailLow) ||
        (nameAr && e.name?.ar?.trim() === nameAr)
    );
    if (matchedEmp?.branchId) return String(matchedEmp.branchId).trim();
    return "";
  }, [initialBranch, liveProfileBranch, isBranchScoped, orgUsers, employees, currentUser.id, currentUser.email, currentUser.name?.ar]);

  const rawAssignedBranch =
    initialBranch ||
    liveProfileBranch ||
    orgMatchedBranch ||
    (isBranchRole ? "korba" : "");

  const assignedBranchInfo = useMemo(() => {
    if (!rawAssignedBranch) return null;
    const low = rawAssignedBranch.toLowerCase();
    const dbMatch = dbBranches.find(
      (b) =>
        b.id.toLowerCase() === low ||
        (b.code && b.code === low) ||
        (b.ar && b.ar.toLowerCase() === low) ||
        (b.en && b.en.toLowerCase() === low) ||
        (b.ar && low.length >= 2 && b.ar.toLowerCase().includes(low)) ||
        (b.code && b.code.length >= 2 && low.includes(b.code))
    );
    if (dbMatch) return dbMatch;
    const mapped = BRANCH_NAMES_MAP[rawAssignedBranch] || BRANCH_NAMES_MAP[low];
    return mapped
      ? { id: rawAssignedBranch, code: low, ar: mapped.ar, en: mapped.en }
      : { id: rawAssignedBranch, code: low, ar: rawAssignedBranch, en: rawAssignedBranch };
  }, [rawAssignedBranch, dbBranches]);

  const { orders: allPosOrders, loading: ordersLoading, refreshing: ordersRefreshing, lastSyncedAt, refresh: refreshPosOrders } = usePosOrdersStore();
  const posOrders = useMemo(() => {
    if (!isBranchScoped) return allPosOrders;
    if (!rawAssignedBranch) return [];
    const rawLower = rawAssignedBranch.toLowerCase();
    const codeLower = (assignedBranchInfo?.code || "").toLowerCase();
    const uuidLower = (assignedBranchInfo?.id || "").toLowerCase();
    const targetAr = (assignedBranchInfo?.ar || "").replace("فرع ", "").split("—")[0]?.trim().toLowerCase() || "";
    const targetEn = (assignedBranchInfo?.en || "").replace(" Branch", "").split("—")[0]?.trim().toLowerCase() || "";
    return allPosOrders.filter((o) => {
      const bId = (o.branchId || "").toLowerCase();
      const bAr = (o.branchName?.ar || "").toLowerCase();
      const bEn = (o.branchName?.en || "").toLowerCase();
      return (
        o.branchId === rawAssignedBranch ||
        bId === rawLower ||
        bId.includes(rawLower) ||
        (codeLower && (bId === codeLower || bId.includes(codeLower))) ||
        (uuidLower && bId === uuidLower) ||
        (assignedBranchInfo &&
          (o.branchName?.ar === assignedBranchInfo.ar || o.branchName?.en === assignedBranchInfo.en)) ||
        (targetAr && (bAr.includes(targetAr) || bId.includes(targetAr))) ||
        (targetEn && (bEn.includes(targetEn) || bId.includes(targetEn)))
      );
    });
  }, [allPosOrders, isBranchScoped, rawAssignedBranch, assignedBranchInfo]);

  const { documents: salesInvoices } = useSalesStore();
  const { documents: purchaseBills } = usePurchasesStore();
  const { accounts } = useAccountsStore();
  const { products } = useInventoryStore();
  const { orders: workOrders } = useManufacturingStore();
  const [lastRealtimeUpdate, setLastRealtimeUpdate] = useState<Date>(() => new Date());

  // Sync display timestamp with the single shared usePosOrdersStore realtime/polling lifecycle
  useEffect(() => {
    if (lastSyncedAt) setLastRealtimeUpdate(lastSyncedAt);
  }, [lastSyncedAt]);

  usePosBusinessDayStore(isBranchScoped ? rawAssignedBranch : undefined);

  // --- Dynamic Live Financial Computations (Unified Business Day + Africa/Cairo Timezone, Zero Fake Fallbacks) ---
  const todayStr = getCurrentBusinessDateKey(isBranchScoped ? rawAssignedBranch : undefined);
  const calendarTodayStr = toCairoYmd(new Date());

  // Filter today's POS (Business-Day aware, excluding cancelled) and Commercial Invoices (Cairo date)
  const todayPosOrders = useMemo(
    () =>
      posOrders.filter(
        (o) =>
          o.status !== "cancelled" &&
          getBusinessDateKey(o.createdAt, o.branchId) === todayStr
      ),
    [posOrders, todayStr]
  );
  const todayPosSales = useMemo(
    () => todayPosOrders.reduce((sum, o) => sum + (Number(o.total) || 0), 0),
    [todayPosOrders]
  );

  const todaySalesInvoices = useMemo(
    () => salesInvoices.filter((inv) => toCairoYmd(inv.date) === calendarTodayStr),
    [salesInvoices, calendarTodayStr]
  );
  const todayInvoiceSales = useMemo(
    () => todaySalesInvoices.reduce((sum, inv) => sum + (Number(inv.amount) || 0), 0),
    [todaySalesInvoices]
  );

  // Overall POS volume
  const livePosSales = useMemo(
    () => posOrders.reduce((sum, o) => sum + (Number(o.total) || 0), 0),
    [posOrders]
  );

  // Daily Gross Sales across branches and corporate catering (strictly today's real sales)
  const liveTotalSales = useMemo(
    () => todayPosSales + (isBranchScoped ? 0 : todayInvoiceSales),
    [todayPosSales, todayInvoiceSales, isBranchScoped]
  );

  // Today's VAT (14%) & Discounts from live POS orders (and corporate sales invoices for Admin)
  const todayTaxAmount = useMemo(() => {
    const posVat = todayPosOrders.reduce((sum, o) => {
      const explicitVat = Number(o.vatAmount) || 0;
      if (explicitVat > 0) return sum + explicitVat;
      const tot = Number(o.total) || 0;
      return sum + tot * 0.14;
    }, 0);
    const invVat = isBranchScoped
      ? 0
      : todaySalesInvoices.reduce((sum, inv) => {
          const explicitVat = Number(inv.taxAmount) || 0;
          if (explicitVat > 0) return sum + explicitVat;
          const amt = Number(inv.amount) || 0;
          return sum + amt * 0.14;
        }, 0);
    return Math.round((posVat + invVat) * 100) / 100;
  }, [todayPosOrders, todaySalesInvoices, isBranchScoped]);

  const todayDiscountAmount = useMemo(() => {
    const posDisc = todayPosOrders.reduce((sum, o) => sum + (Number(o.discountAmount) || 0), 0);
    const invDisc = isBranchScoped
      ? 0
      : todaySalesInvoices.reduce((sum, inv) => sum + (Number(inv.discount) || 0), 0);
    return posDisc + invDisc;
  }, [todayPosOrders, todaySalesInvoices, isBranchScoped]);

  // Today's Raw Material & Supplier Purchases (strictly today's real purchases)
  const todayPurchaseBills = useMemo(
    () => purchaseBills.filter((po) => toCairoYmd(po.date) === calendarTodayStr),
    [purchaseBills, calendarTodayStr]
  );
  const liveTotalPurchases = useMemo(
    () => todayPurchaseBills.reduce((sum, po) => sum + (Number(po.amount) || 0), 0),
    [todayPurchaseBills]
  );

  // Trade Receivables: Uncollected sales invoices and corporate accounts
  const liveReceivables = useMemo(() => {
    const invBalances = salesInvoices.reduce((sum, inv) => sum + (Number(inv.balance) || 0), 0);
    if (invBalances > 0) return invBalances;
    const acc = accounts.find((a) => a.code === "1121" || a.code === "1120");
    return acc ? Number(acc.balance) || 0 : 0;
  }, [salesInvoices, accounts]);

  // Trade Payables: Unpaid supplier purchase invoices
  const livePayables = useMemo(() => {
    const poBalances = purchaseBills.reduce((sum, po) => sum + (Number(po.balance) || 0), 0);
    if (poBalances > 0) return poBalances;
    const acc = accounts.find((a) => a.code === "2111" || a.code === "2110");
    return acc ? Number(acc.balance) || 0 : 0;
  }, [purchaseBills, accounts]);

  // Cash Position: Main Safe + Bank Accounts + Branch Safes + Today's Cash POS (Branch-only cash when scoped)
  const liveCash = useMemo(() => {
    const todayCashFromPos = todayPosOrders
      .filter((o) => o.paymentMethod === "cash")
      .reduce((s, o) => s + (Number(o.total) || 0), 0);
    if (isBranchScoped) return todayCashFromPos;
    const cashAccs = accounts.filter(
      (a) => a.code.startsWith("111") && !a.isParent
    );
    const balanceFromAccounts = cashAccs.reduce((sum, a) => sum + (Number(a.balance) || 0), 0);
    return balanceFromAccounts + todayCashFromPos;
  }, [accounts, todayPosOrders, isBranchScoped]);

  const liveStockValuation = useMemo(
    () =>
      Math.round(
        products.reduce(
          (sum, p) => sum + Number(p.costPrice || 0) * Number(p.qty || 0),
          0
        )
      ),
    [products]
  );

  // General & Operating Expenses: Account 5200 (Monthly) or leaf 52xx accounts
  const liveExpenses = useMemo(() => {
    const opexAcc = accounts.find((a) => a.code === "5200");
    if (opexAcc && Number(opexAcc.balance) > 0) {
      return Number(opexAcc.balance);
    }
    const leafOpex = accounts.filter((a) => a.code.startsWith("52") && !a.isParent);
    return leafOpex.reduce((sum, a) => sum + (Number(a.balance) || 0), 0);
  }, [accounts]);

  const dailyOperatingExpenses = Math.round(liveExpenses / 30);

  // Temporary display override: show zero balance for Inventory Value, Receivables, Cash, and Net Profit
  // while keeping all underlying calculation logic intact. Flip to `false` to restore live balances.
  const SHOW_ZERO_DASHBOARD_BALANCES = true;

  // Daily Net Profit = Daily Gross Sales - Daily Material Purchases - Prorated Daily OpEx
  const liveNetProfit = useMemo(() => {
    if (liveTotalSales === 0 && liveTotalPurchases === 0) return 0;
    return Math.round(liveTotalSales - liveTotalPurchases - dailyOperatingExpenses);
  }, [liveTotalSales, liveTotalPurchases, dailyOperatingExpenses]);

  const totalOrdersCount = useMemo(
    () => todayPosOrders.length + (isBranchScoped ? 0 : todaySalesInvoices.length),
    [todayPosOrders.length, todaySalesInvoices.length, isBranchScoped]
  );

  const avgTicket = totalOrdersCount > 0 ? Math.round(liveTotalSales / totalOrdersCount) : 0;

  // --- Dynamic Live 7-Day Trend Chart (Single O(N) pass in Business-Day / Cairo Timezone) ---
  const chartData = useMemo(() => {
    const baseBizAnchor = new Date(`${todayStr}T12:00:00Z`);
    const dayKeys: { key: string; name: string }[] = [];
    const dayKeySet = new Set<string>();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(baseBizAnchor);
      d.setUTCDate(d.getUTCDate() - i);
      const dateStr = d.toISOString().slice(0, 10);
      const dayName = d.toLocaleDateString(lang === "ar" ? "ar-EG" : "en-US", {
        timeZone: "Africa/Cairo",
        weekday: "short",
      });
      dayKeys.push({ key: dateStr, name: dayName });
      dayKeySet.add(dateStr);
    }

    const posByDay = new Map<string, number>();
    for (const o of posOrders) {
      if (o.status === "cancelled") continue;
      const ymd = getBusinessDateKey(o.createdAt, o.branchId);
      if (dayKeySet.has(ymd)) {
        posByDay.set(ymd, (posByDay.get(ymd) || 0) + Number(o.total || 0));
      }
    }

    const invByDay = new Map<string, number>();
    const purchByDay = new Map<string, number>();
    if (!isBranchScoped) {
      for (const inv of salesInvoices) {
        const ymd = toCairoYmd(inv.date);
        if (dayKeySet.has(ymd)) {
          invByDay.set(ymd, (invByDay.get(ymd) || 0) + Number(inv.amount || 0));
        }
      }
      for (const p of purchaseBills) {
        const ymd = toCairoYmd(p.date);
        if (dayKeySet.has(ymd)) {
          purchByDay.set(ymd, (purchByDay.get(ymd) || 0) + Number(p.amount || 0));
        }
      }
    }

    return dayKeys.map(({ key, name }) => ({
      key,
      name,
      sales: Math.round((posByDay.get(key) || 0) + (invByDay.get(key) || 0)),
      purchases: Math.round(purchByDay.get(key) || 0),
    }));
  }, [posOrders, salesInvoices, purchaseBills, lang, isBranchScoped, todayStr]);

  const todayPaymentBreakdown = useMemo(() => {
    const buckets: Array<{ key: string; ar: string; en: string; icon: string; count: number; total: number }> = [
      { key: "cash", ar: "كاش", en: "Cash", icon: "💵", count: 0, total: 0 },
      { key: "card", ar: "فيزا / شبكة", en: "Visa / Card", icon: "💳", count: 0, total: 0 },
      { key: "visa_bank_misr", ar: "فيزا بنك مصر", en: "Visa Bank Misr", icon: "🏦", count: 0, total: 0 },
      { key: "visa_talabat", ar: "فيزا طلبات", en: "Visa Talabat", icon: "🛵", count: 0, total: 0 },
      { key: "wallet", ar: "إنستاباي / محفظة", en: "InstaPay / Wallet", icon: "📱", count: 0, total: 0 },
      { key: "talabat", ar: "طلبات", en: "Talabat", icon: "🛵", count: 0, total: 0 },
      { key: "waffarha_voucher", ar: "وفرها", en: "Waffarha", icon: "🎟️", count: 0, total: 0 },
      { key: "fawry", ar: "فوري / أمان", en: "Fawry / Aman", icon: "⚡", count: 0, total: 0 },
      { key: "valu", ar: "تقسيط (ValU)", en: "ValU BNPL", icon: "🛍️", count: 0, total: 0 },
      { key: "bank_transfer", ar: "تحويل بنكي", en: "Bank Transfer", icon: "🏦", count: 0, total: 0 },
      { key: "credit", ar: "آجل / حساب عميل", en: "On Account", icon: "🏢", count: 0, total: 0 },
      { key: "split", ar: "دفع مجزأ", en: "Split Pay", icon: "🔄", count: 0, total: 0 },
    ];
    const byKey = new Map(buckets.map((b) => [b.key, b]));

    const normalizeBucketKey = (rawPm?: string, rawPlat?: string) => {
      const pm = String(rawPm || "").toLowerCase().trim();
      const plat = String(rawPlat || "").toLowerCase().trim();
      if (pm === "visa_talabat") return "visa_talabat";
      if (pm === "visa_bank_misr") return "visa_bank_misr";
      if (pm === "talabat" || pm === "talabat_app" || plat === "talabat") return "talabat";
      if (pm === "waffarha_voucher" || pm === "waffarha" || pm === "voucher" || plat === "waffarha") {
        return "waffarha_voucher";
      }
      if (pm === "visa" || pm === "mastercard" || pm === "pos_card") return "card";
      if (pm === "instapay") return "wallet";
      if (pm === "نقدي" || pm === "كاش") return "cash";
      return pm || "cash";
    };

    for (const o of todayPosOrders) {
      const key = normalizeBucketKey(o.paymentMethod, o.orderPlatform);
      let found = byKey.get(key);
      if (!found) {
        found = {
          key,
          ar: o.paymentMethodLabel || key,
          en: o.paymentMethodLabel || key,
          icon: "💳",
          count: 0,
          total: 0,
        };
        buckets.push(found);
        byKey.set(key, found);
      }
      found.count += 1;
      found.total += Number(o.total) || 0;
    }

    if (!isBranchScoped) {
      for (const inv of todaySalesInvoices) {
        const key = normalizeBucketKey((inv as any).paymentMethod || (Number(inv.balance) > 0 ? "credit" : "cash"));
        let found = byKey.get(key);
        if (!found) {
          found = byKey.get("credit")!;
        }
        found.count += 1;
        found.total += Number(inv.amount) || 0;
      }
    }

    return buckets;
  }, [todayPosOrders, todaySalesInvoices, isBranchScoped]);

  // --- Dynamic Live Operational Issues ---
  const dynamicIssues = useMemo(() => {
    const list: { ar: string; en: string }[] = [];
    const lowStockItems = products.filter(
      (p) => Number(p.qty || 0) <= Number(p.minStock || 10)
    );
    if (lowStockItems.length > 0) {
      list.push({
        ar: `يوجد ${lowStockItems.length} أصناف أوشك مخزونها على النفاد بحاجة لإعادة الشراء`,
        en: `${lowStockItems.length} items running low on stock require reordering`,
      });
    }

    const overdueCount = salesInvoices.filter((i) => i.balance > 0).length;
    if (overdueCount > 0) {
      list.push({
        ar: `يوجد ${overdueCount} فواتير بيع آجلة تستحق المتابعة والتحصيل الفوري`,
        en: `${overdueCount} outstanding receivables awaiting collection follow-up`,
      });
    }

    const pendingWorkOrders = workOrders.filter((w) => w.status !== "completed");
    if (pendingWorkOrders.length > 0) {
      list.push({
        ar: `${pendingWorkOrders.length} أوامر تصنيع قيد التنفيذ بالمطبخ المركزي`,
        en: `${pendingWorkOrders.length} manufacturing orders currently active in production`,
      });
    }

    if (list.length === 0) {
      list.push({
        ar: "جميع العمليات التشغيلية والمخزنية منتظمة ومطابقة للمعايير",
        en: "All inventory and operational processes are currently in optimal state",
      });
    }
    return list;
  }, [products, salesInvoices, workOrders]);

  // --- Dynamic Live Pending Approvals ---
  const dynamicApprovals = useMemo(() => {
    const list: { id: string; title: { ar: string; en: string }; by: { ar: string; en: string }; type: "leave" | "work_order" }[] = [];
    leaves
      .filter((l) => l.status === "pending")
      .slice(0, 3)
      .forEach((l) => {
        list.push({
          id: l.id,
          title: {
            ar: `طلب إجازة ${l.leaveType} (${l.daysCount} أيام)`,
            en: `Leave Request (${l.daysCount} days)`,
          },
          by: l.employeeName,
          type: "leave",
        });
      });

    workOrders
      .filter((w) => w.status === "confirmed" || w.status === "draft")
      .slice(0, 2)
      .forEach((w) => {
        list.push({
          id: w.id,
          title: {
            ar: `اعتماد أمر إنتاج ${w.code} (${w.finishedProductName.ar})`,
            en: `Approve Production Order ${w.code}`,
          },
          by: { ar: w.supervisor || "المطبخ المركزي", en: w.supervisor || "Central Kitchen" },
          type: "work_order",
        });
      });

    return list;
  }, [leaves, workOrders]);

  // --- Dynamic Live AI Insights ---
  const dynamicAiInsights = useMemo(() => {
    const items: { ar: string; en: string }[] = [];
    if (liveTotalSales > 0) {
      items.push({
        ar: `إجمالي مبيعات اليوم بلغ ${money(liveTotalSales)} بمعدل نمو مستقر عبر فروع القاهرة ومنافذ البيع.`,
        en: `Today's revenue reached ${money(liveTotalSales)} with consistent throughput across sales channels.`,
      });
    }
    if (liveReceivables > 0) {
      items.push({
        ar: `رصيد المستحقات غير المسددة ${money(liveReceivables)}، يُنصح بتفعيل التنبيهات الدورية للعملاء.`,
        en: `Uncollected customer balance stands at ${money(liveReceivables)}; automated collection alerts suggested.`,
      });
    }
    if (products.length > 0) {
      items.push({
        ar: `إجمالي تقييم بضاعة المخزون الحالية يقدر بـ ${money(liveStockValuation)} موزعة على المستودعات المركزية.`,
        en: `Current merchandise valuation estimated at ${money(liveStockValuation)} across central hubs.`,
      });
    }
    return items;
  }, [liveTotalSales, liveReceivables, liveStockValuation, products.length, money]);

  return (
    <>
      <PageHeader
        title={t("nav_dashboard")}
        subtitle={
          isBranchScoped && assignedBranchInfo
            ? `${pick("عرض مخصص لمدير الفرع", "Branch-Scoped View")} · ${pick(assignedBranchInfo.ar, assignedBranchInfo.en)} (${todayStr})`
            : `${pick(companySettings.nameAr, companySettings.nameEn) || t("company")} · ${t("today")} (${todayStr})`
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {isBranchScoped && assignedBranchInfo && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-2.5 py-1 text-[11px] font-bold text-primary">
                <MapPin className="size-3" />
                <span>{pick(assignedBranchInfo.ar, assignedBranchInfo.en)}</span>
              </span>
            )}
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
              <Radio className="size-3 animate-pulse" />
              <span>
                {ordersLoading || ordersRefreshing
                  ? pick("جاري جلب البيانات...", "Fetching data...")
                  : `${pick("مباشر", "LIVE")} · ${lastRealtimeUpdate.toLocaleTimeString("en-US", {
                      timeZone: "Africa/Cairo",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}`}
              </span>
            </span>
            {isBranchScoped && (
              <Btn
                variant="outline"
                size="sm"
                onClick={() => {
                  refreshPosOrders();
                  setLastRealtimeUpdate(new Date());
                }}
                className="gap-1.5 text-xs rounded-xl"
              >
                <RefreshCw className={`size-3.5 ${ordersLoading || ordersRefreshing ? "animate-spin" : ""}`} />
                <span>{pick("تحديث", "Refresh")}</span>
              </Btn>
            )}
            {!isBranchScoped && (
              <>
                <Link to="/reports">
                  <Btn variant="outline">{t("ceoReport")}</Btn>
                </Link>
                <Link to="/ai">
                  <Btn>
                    <Sparkles className="size-4" />
                    {t("askAi")}
                  </Btn>
                </Link>
              </>
            )}
          </div>
        }
      />

      {/* Top Dynamic KPI Cards: Scoped 6-card view for Branch Manager, Full 12-card view for Admin */}
      {isBranchScoped ? (
        <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-3 xl:grid-cols-6">
          <KpiCard label={pick("مبيعات الفرع اليوم", "Branch Today Sales")} value={money(todayPosSales)} color="rose" />
          <KpiCard label={pick("عدد طلبات الفرع اليوم", "Branch Orders Today")} value={`${n(todayPosOrders.length)} ${pick("طلب", "Orders")}`} color="fuchsia" />
          <KpiCard label={t("kpi_avgTicket")} value={money(avgTicket)} color="teal" />
          <KpiCard label={pick("نقدية الفرع (كاش اليوم)", "Branch Cash Today")} value={money(liveCash)} color="emerald" />
          <KpiCard label={pick("ضريبة القيمة المضافة اليوم", "Today's VAT (14%)")} value={money(todayTaxAmount)} color="violet" />
          <KpiCard label={pick("إجمالي الخصومات اليوم", "Today's Discounts")} value={money(todayDiscountAmount)} color="sky" />
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2 sm:gap-3 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
          <KpiCard label={t("kpi_sales")} value={money(liveTotalSales)} color="rose" />
          <KpiCard label={t("kpi_purchases")} value={money(liveTotalPurchases)} color="blue" />
          <KpiCard label={t("kpi_netProfit")} value={money(SHOW_ZERO_DASHBOARD_BALANCES ? 0 : liveNetProfit)} color="amber" />
          <KpiCard label={t("kpi_cash")} value={money(SHOW_ZERO_DASHBOARD_BALANCES ? 0 : liveCash)} color="emerald" />
          <KpiCard label={t("kpi_operatingExpenses")} value={money(liveExpenses)} color="orange" />
          <KpiCard label={pick("ضريبة القيمة المضافة اليوم", "Today's VAT (14%)")} value={money(todayTaxAmount)} color="violet" />

          <KpiCard label={t("kpi_receivables")} value={money(SHOW_ZERO_DASHBOARD_BALANCES ? 0 : liveReceivables)} color="indigo" />
          <KpiCard label={t("kpi_payables")} value={money(livePayables)} color="purple" />
          <KpiCard label={t("kpi_stockValue")} value={money(SHOW_ZERO_DASHBOARD_BALANCES ? 0 : liveStockValuation)} color="cyan" />
          <KpiCard label={t("kpi_orders")} value={`${n(totalOrdersCount)} ${pick("طلب / فاتورة", "Orders")}`} color="fuchsia" />
          <KpiCard label={t("kpi_avgTicket")} value={money(avgTicket)} color="teal" />
          <KpiCard label={pick("إجمالي الخصومات اليوم", "Today's Discounts")} value={money(todayDiscountAmount)} color="sky" />
        </div>
      )}

      {/* All Payment Methods Breakdown (Admin & Branch Manager) */}
      <div className="mt-4">
        <Panel
          title={
            isBranchScoped
              ? pick("توزيع طرق الدفع بالفرع اليوم", "Today's Branch Payment Breakdown")
              : pick("توزيع طرق الدفع اليوم (كافة الطرق)", "Today's Payment Methods Breakdown")
          }
          action={
            <span className="text-xs font-mono font-black text-foreground">
              {n(todayPaymentBreakdown.reduce((s, b) => s + b.count, 0))} {pick("طلب", "Orders")} ·{" "}
              {money(todayPaymentBreakdown.reduce((s, b) => s + b.total, 0))}
            </span>
          }
        >
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2">
            {todayPaymentBreakdown.map((b) => (
              <div key={b.key} className="surface-flat rounded-xl border border-border/70 p-3 flex flex-col gap-1">
                <div className="flex items-center justify-between text-xs font-bold text-muted-foreground gap-1">
                  <span className="truncate">{b.icon} {pick(b.ar, b.en)}</span>
                  <span className="font-mono text-[11px] text-foreground shrink-0">{n(b.count)}</span>
                </div>
                <div className="font-mono font-black text-sm text-foreground">{money(b.total)}</div>
              </div>
            ))}
          </div>
        </Panel>
      </div>

      <div className="grid gap-6 lg:grid-cols-3 mt-6">
        {/* Dynamic 7-Day Trend Chart */}
        <Panel title={t("salesTrend")} className={isBranchScoped ? "lg:col-span-3" : "lg:col-span-2"}>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid stroke="var(--border)" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} stroke="var(--muted-foreground)" />
                <YAxis tick={{ fontSize: 11 }} stroke="var(--muted-foreground)" width={54} />
                <Tooltip
                  contentStyle={{
                    background: "var(--card)",
                    border: "2px solid var(--ink)",
                    borderRadius: 6,
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="sales" fill="var(--primary)" radius={[3, 3, 0, 0]} name={pick("المبيعات", "Sales")} />
                {!isBranchScoped && (
                  <Bar dataKey="purchases" fill="var(--brand)" radius={[3, 3, 0, 0]} name={pick("المشتريات", "Purchases")} />
                )}
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-3 border-t border-border/70 pt-4 text-center">
            <div>
              <p className="num text-xl font-bold">{n(totalOrdersCount)}</p>
              <p className="text-[11px] uppercase text-muted-foreground">
                {isBranchScoped ? pick("طلبات اليوم", "Today's Orders") : t("recentInvoices")}
              </p>
            </div>
            <div>
              <p className="num text-xl font-bold">{n(posOrders.length)}</p>
              <p className="text-[11px] uppercase text-muted-foreground">{pick("طلبات الكاشير", "POS Orders")}</p>
            </div>
            <div>
              <p className="num text-xl font-bold">{money(avgTicket)}</p>
              <p className="text-[11px] uppercase text-muted-foreground">{t("kpi_avgTicket")}</p>
            </div>
          </div>
        </Panel>

        {/* Dynamic Live AI Insights Panel (Admin / Executive Only) */}
        {!isBranchScoped && (
          <Panel title={t("aiInsights")} tone="ink" aside={<Sparkles className="size-4" />}>
            <p className="text-xs text-ink-foreground/80">{t("aiInsightsSub")}</p>
            <ul className="mt-4 space-y-3">
              {dynamicAiInsights.map((i, idx) => (
                <li
                  key={idx}
                  className="rounded-xl border border-border/80 bg-card p-3.5 text-sm font-semibold text-card-foreground shadow-sm leading-relaxed"
                >
                  {pick(i.ar, i.en)}
                </li>
              ))}
            </ul>
            <div className="mt-4 rounded-xl bg-amber-500/20 border border-amber-400/40 p-3 text-sm font-bold text-amber-300">
              {pick(`${dynamicIssues.length} تنبيهات وملاحظات تشغيلية تحتاج متابعتك اليوم.`, `${dynamicIssues.length} operational items need your attention today.`)}
            </div>
          </Panel>
        )}
      </div>

      {!isBranchScoped && (
        <div className="grid gap-6 lg:grid-cols-3 mt-6">
          {/* Dynamic Live Problems & Alerts Panel */}
          <Panel title={t("problems")}>
            <ul className="space-y-3 text-sm">
              {dynamicIssues.map((i, idx) => (
                <li key={idx} className="flex gap-2">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-primary" />
                  <span>{pick(i.ar, i.en)}</span>
                </li>
              ))}
            </ul>
          </Panel>

          {/* Dynamic Live Pending Approvals Panel */}
          <Panel title={t("pendingApprovals")}>
            {dynamicApprovals.length > 0 ? (
              <ul className="space-y-3">
                {dynamicApprovals.map((a) => (
                  <li key={a.id} className="surface-flat rounded-md p-3">
                    <p className="text-sm font-semibold">{pick(a.title.ar, a.title.en)}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{pick(a.by.ar, a.by.en)}</p>
                    <div className="mt-2 flex gap-2">
                      <Btn
                        variant="solid"
                        className="px-2 py-1 text-[11px]"
                        onClick={() => {
                          if (a.type === "leave") approveLeaveRequest(a.id, "Hafez Rahim");
                        }}
                      >
                        <CheckCircle2 className="size-3.5" />
                        {t("confirm")}
                      </Btn>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="p-6 text-center text-muted-foreground text-xs">
                <CheckCircle2 className="w-8 h-8 mx-auto text-emerald-500 mb-2 opacity-80" />
                <p>{pick("لا توجد موافقات معلقة حالياً", "No pending approvals")}</p>
              </div>
            )}
          </Panel>

          {/* Dynamic Cash Flow Sparkline Panel */}
          <Panel title={t("kpi_cash")}>
            <div className="h-40">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData}>
                  <CartesianGrid stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} stroke="var(--muted-foreground)" />
                  <Tooltip
                    contentStyle={{
                      background: "var(--card)",
                      border: "2px solid var(--ink)",
                      borderRadius: 6,
                      fontSize: 12,
                    }}
                  />
                  <Line type="monotone" dataKey="sales" stroke="var(--crimson)" strokeWidth={3} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-2 text-center text-xs text-muted-foreground font-semibold">
              {pick("حركة تدفق الإيرادات اليومية المباشرة", "Direct live cash flow telemetry")}
            </div>
          </Panel>
        </div>
      )}

      {/* Live Operations Stat Bar (Admin / Executive Only) */}
      {!isBranchScoped && (
        <div className="grid gap-6 lg:grid-cols-3 my-6">
          <Panel title={pick("إحصاء العمليات المباشرة", "Live Operations Telemetry")} className="lg:col-span-3">
            <div className="grid gap-4 sm:grid-cols-3 text-center">
              <div className="surface-flat rounded-xl p-4 border border-border/60">
                <p className="text-sm font-semibold text-muted-foreground">{pick("طلبات نقاط البيع المباشرة", "Live POS Orders")}</p>
                <p className="mt-2 text-2xl font-bold text-primary">{n(posOrders.length)} <span className="text-sm font-normal text-muted-foreground">{pick("طلب مسجل", "orders")}</span></p>
                <p className="mt-1 text-xs text-emerald-600 font-bold">{money(livePosSales)}</p>
              </div>
              <div className="surface-flat rounded-xl p-4 border border-border/60">
                <p className="text-sm font-semibold text-muted-foreground">{pick("أوامر التصنيع النشطة", "Active Manufacturing Orders")}</p>
                <p className="mt-2 text-2xl font-bold text-brand">{n(workOrders.length)} <span className="text-sm font-normal text-muted-foreground">{pick("أمر تشغيل", "orders")}</span></p>
                <p className="mt-1 text-xs text-emerald-600 font-bold">{workOrders.filter(w => w.status === 'completed').length} {pick("مكتملة", "completed")}</p>
              </div>
              <div className="surface-flat rounded-xl p-4 border border-border/60">
                <p className="text-sm font-semibold text-muted-foreground">{pick("أصناف المخزون المسجلة", "Catalog Products")}</p>
                <p className="mt-2 text-2xl font-bold text-amber-600">{n(products.length)} <span className="text-sm font-normal text-muted-foreground">{pick("صنف", "items")}</span></p>
                <p className="mt-1 text-xs text-primary font-bold">{money(liveStockValuation)}</p>
              </div>
            </div>
          </Panel>
        </div>
      )}

      <div className={isBranchScoped ? "grid gap-6 mt-6 mb-6" : "grid gap-6 lg:grid-cols-2 mb-6"}>
        {/* Live POS Orders Panel */}
        <Panel
          title={pick("آخر طلبات نقاط البيع (Live POS Orders)", "Live POS Terminal Orders")}
          aside={
            <Link
              to={isBranchScoped ? "/branch-manager" : "/sales"}
              className="text-xs font-bold uppercase text-primary hover:underline flex items-center gap-1"
            >
              <Store className="w-3.5 h-3.5 text-amber-500" />
              <span>
                {isBranchScoped
                  ? pick("عرض الكل في لوحة الفرع", "View in Branch Panel")
                  : pick("عرض الكل في المبيعات", "View in Sales")}
              </span>
            </Link>
          }
        >
          {posOrders.length > 0 ? (
            <div className="space-y-2">
              {posOrders.slice(0, 5).map((po) => (
                <div
                  key={po.id}
                  className="p-3 rounded-xl border border-border/70 bg-card hover:bg-muted/40 transition-colors flex items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-center shrink-0">
                      <Store className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    </div>
                    <div className="truncate">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-mono font-black text-foreground">{po.orderNumber}</span>
                        <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-muted text-muted-foreground">
                          📍 {pick(po.branchName.ar, po.branchName.en)}
                        </span>
                      </div>
                      <span className="text-[10px] text-muted-foreground block truncate">
                        👨‍🍳 {po.cashierName} • {po.customerName}
                      </span>
                    </div>
                  </div>

                  <div className="text-end shrink-0">
                    <span className="font-mono font-black text-sm text-[#16A34A] dark:text-emerald-400 block">
                      {money(po.total)}
                    </span>
                    <span className="text-[10px] text-muted-foreground block font-mono" dir="ltr">
                      {formatOrderDateTimeEnglish(po.createdAt || po.formattedDate).split(",")[1]?.trim() || formatOrderDateTimeEnglish(po.createdAt || po.formattedDate)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-6 text-center text-muted-foreground text-xs">
              <Store className="w-8 h-8 mx-auto opacity-30 mb-1" />
              <p>{pick("لا توجد طلبات نقاط بيع مسجلة حالياً", "No POS orders yet")}</p>
            </div>
          )}
        </Panel>

        {/* Live Commercial Sales Invoices Panel */}
        {/* Recent Commercial Invoices (Admin / Executive Only) */}
        {!isBranchScoped && (
          <Panel
            title={t("recentInvoices")}
            aside={
              <Link to="/sales" className="text-xs font-bold uppercase text-primary hover:underline">
                {t("viewAll")}
              </Link>
            }
          >
            {salesInvoices.length > 0 ? (
              <DataTable head={[t("invoice"), t("customer"), t("amount"), t("status")]}>
                {salesInvoices.slice(0, 5).map((inv) => (
                  <tr
                    key={inv.id}
                    className="hover:bg-secondary/70 transition-colors group cursor-pointer"
                  >
                    <Td className="num font-bold">
                      <Link
                        to="/sales/$invoiceId"
                        params={{ invoiceId: inv.id }}
                        className="font-bold text-foreground hover:text-primary transition-colors inline-flex items-center gap-1 group-hover:underline text-primary"
                        title={pick("عرض تفاصيل وبنود الفاتورة", "View invoice details & items")}
                      >
                        <span>{inv.id}</span>
                        <ExternalLink className="size-3 text-primary opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                      </Link>
                    </Td>
                    <Td>
                      <Link
                        to="/sales/$invoiceId"
                        params={{ invoiceId: inv.id }}
                        className="font-bold text-foreground hover:text-primary transition-colors inline-flex items-center gap-1.5 group hover:underline cursor-pointer"
                        title={pick("عرض تفاصيل وبنود الفاتورة", "View invoice details & items")}
                      >
                        <Building2 className="size-3.5 text-muted-foreground group-hover:text-primary transition-colors shrink-0" />
                        <span className="truncate max-w-[120px] block">{pick(inv.party.ar, inv.party.en)}</span>
                      </Link>
                    </Td>
                    <Td className="num font-semibold">{money(inv.amount)}</Td>
                    <Td>
                      <StatusPill status={inv.status} />
                    </Td>
                  </tr>
                ))}
              </DataTable>
            ) : (
              <div className="p-6 text-center text-muted-foreground text-xs">
                <Receipt className="w-8 h-8 mx-auto opacity-30 mb-1" />
                <p>{pick("لا توجد فواتير مبيعات تجارية مسجلة", "No commercial sales invoices")}</p>
              </div>
            )}
          </Panel>
        )}
      </div>
    </>
  );
}
