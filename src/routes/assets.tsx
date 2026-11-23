import { useState, useEffect, useMemo, useRef } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  Laptop,
  Monitor,
  Smartphone,
  Printer,
  Wifi,
  Server,
  Package,
  Plus,
  Search,
  Filter,
  RotateCcw,
  Download,
  Calendar,
  AlertTriangle,
  Clock,
  CheckCircle2,
  AlertCircle,
  FileSpreadsheet,
  Edit2,
  Trash2,
  Eye,
  UserCheck,
  UserX,
  Wrench,
  Printer as PrintIcon,
  ShieldCheck,
  Building2,
  MapPin,
  Barcode,
  Layers,
  ChevronRight,
  ChevronLeft,
  X,
  Copy,
  Check,
  ArrowRightLeft,
  DollarSign,
  Activity,
  History,
  FileText,
  ShieldAlert,
  SlidersHorizontal,
  Home,
  MoreHorizontal,
  ChevronDown,
  ChevronsLeft,
  ChevronsRight,
  ExternalLink,
} from "lucide-react";
import { toast } from "sonner";
import * as XLSX from "xlsx";
import { safeDownloadWorkbook } from "@/lib/excel-utils";
import { useI18n } from "@/lib/i18n";
import { Btn, DataTable, Panel, Td, TablePagination, usePagination } from "@/components/kit";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { useHrStore } from "@/lib/hr-store";
import { useOrgStore } from "@/lib/org-store";
import { useInventoryStore } from "@/lib/inventory-store";
import {
  useAssetsStore,
  type AssetRecord,
  type AssetCategory,
  type AssetStatus,
  type AssetCondition,
  type MaintenanceType,
  type MaintenanceStatus,
  type CustomSpecs,
  ASSET_CATEGORIES,
  ASSET_STATUSES,
  ASSET_CONDITIONS,
} from "@/lib/assets-store";

export const Route = createFileRoute("/assets")({
  head: () => ({
    meta: [
      { title: "إدارة ومتابعة أصول الشركة (Assets) — وزير الحلو ERP" },
      {
        name: "description",
        content: "إدارة وتسجيل ومتابعة عهد الأجهزة والمعدات، الصيانة، وتتبع الأصول التقنية والمكتبية",
      },
    ],
  }),
  component: AssetsPage,
});

// Helper Donut Chart Component
function DonutChart({
  data,
  total,
  label = "Total",
  size = 130,
}: {
  data: Array<{ label: string; value: number; color: string; percent: number }>;
  total: number;
  label?: string;
  size?: number;
}) {
  const strokeWidth = 18;
  const radius = 45;
  const circumference = 2 * Math.PI * radius; // ~282.74
  let accumulatedPercent = 0;

  return (
    <div className="relative flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg viewBox="0 0 130 130" className="w-full h-full -rotate-90">
        <circle
          cx="65"
          cy="65"
          r={radius}
          className="stroke-muted/30"
          strokeWidth={strokeWidth}
          fill="none"
        />
        {data.map((item, idx) => {
          const dashLength = (item.percent / 100) * circumference;
          const strokeDashoffset = -((accumulatedPercent / 100) * circumference);
          accumulatedPercent += item.percent;

          return (
            <circle
              key={idx}
              cx="65"
              cy="65"
              r={radius}
              stroke={item.color}
              strokeWidth={strokeWidth}
              strokeDasharray={`${dashLength} ${circumference}`}
              strokeDashoffset={strokeDashoffset}
              fill="none"
              className="transition-all duration-500"
            />
          );
        })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none select-none text-center">
        <span className="font-mono font-black text-lg text-foreground leading-none">{total}</span>
        <span className="text-[10px] text-muted-foreground font-bold mt-0.5">{label}</span>
      </div>
    </div>
  );
}

type TabView = "assets" | "assignments" | "maintenance" | "reports";

export function AssetsPage() {
  const { lang, t, n, money, pick } = useI18n();
  const {
    assets,
    assignments,
    maintenance,
    history,
    addAsset,
    updateAsset,
    deleteAsset,
    assignAsset,
    returnAsset,
    addMaintenanceRecord,
    completeMaintenanceRecord,
    refreshAssets,
  } = useAssetsStore();

  const { employees } = useHrStore();
  const { departments } = useOrgStore();
  const { warehouses, branches } = useInventoryStore();

  // Active top view
  const [activeTab, setActiveTab] = useState<TabView>("assets");

  // Selection
  const [selectedAssetIds, setSelectedAssetIds] = useState<string[]>([]);
  const toggleSelectAsset = (id: string) => {
    setSelectedAssetIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };
  const toggleSelectAll = () => {
    if (selectedAssetIds.length === paginatedAssets.length) {
      setSelectedAssetIds([]);
    } else {
      setSelectedAssetIds(paginatedAssets.map((a) => a.id));
    }
  };

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [selectedStatus, setSelectedStatus] = useState<string>("all");
  const [selectedCondition, setSelectedCondition] = useState<string>("all");
  const [selectedDepartment, setSelectedDepartment] = useState<string>("all");
  const [selectedWarranty, setSelectedWarranty] = useState<string>("all"); // 'all' | 'valid' | 'expiring' | 'expired'
  const [actionMenuOpenId, setActionMenuOpenId] = useState<string | null>(null);

  // Modals state
  const [isAddEditOpen, setIsAddEditOpen] = useState(false);
  const [editingAsset, setEditingAsset] = useState<AssetRecord | null>(null);

  const [isAssignOpen, setIsAssignOpen] = useState(false);
  const [assigningAsset, setAssigningAsset] = useState<AssetRecord | null>(null);

  const [isReturnOpen, setIsReturnOpen] = useState(false);
  const [returningAsset, setReturningAsset] = useState<AssetRecord | null>(null);

  const [isMaintenanceOpen, setIsMaintenanceOpen] = useState(false);
  const [maintenanceAsset, setMaintenanceAsset] = useState<AssetRecord | null>(null);

  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [detailedAsset, setDetailedAsset] = useState<AssetRecord | null>(null);

  const [isHandoverPrintOpen, setIsHandoverPrintOpen] = useState(false);
  const [printAsset, setPrintAsset] = useState<AssetRecord | null>(null);

  const [copiedTag, setCopiedTag] = useState<string | null>(null);

  const handleCopy = (text: string, tag: string) => {
    navigator.clipboard.writeText(text);
    setCopiedTag(tag);
    toast.success(lang === "ar" ? `تم نسخ "${text}"` : `Copied "${text}"`);
    setTimeout(() => setCopiedTag(null), 2000);
  };

  // Warranty helpers
  const getWarrantyStatus = (expiryDate?: string): "valid" | "expiring" | "expired" | "none" => {
    if (!expiryDate) return "none";
    const now = new Date();
    const expiry = new Date(expiryDate);
    const diffDays = Math.ceil((expiry.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays < 0) return "expired";
    if (diffDays <= 30) return "expiring";
    return "valid";
  };

  // Filtered Assets
  const filteredAssets = useMemo(() => {
    return assets.filter((asset) => {
      // Search
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const matchesTag = asset.assetTag.toLowerCase().includes(q);
        const matchesNameAr = asset.name.ar.toLowerCase().includes(q);
        const matchesNameEn = asset.name.en?.toLowerCase().includes(q);
        const matchesBrand = asset.brand?.toLowerCase().includes(q);
        const matchesModel = asset.model?.toLowerCase().includes(q);
        const matchesSerial = asset.serialNumber?.toLowerCase().includes(q);
        const matchesImei = asset.imei?.toLowerCase().includes(q);
        const matchesEmp = asset.assignedEmployeeName?.toLowerCase().includes(q);
        if (
          !matchesTag &&
          !matchesNameAr &&
          !matchesNameEn &&
          !matchesBrand &&
          !matchesModel &&
          !matchesSerial &&
          !matchesImei &&
          !matchesEmp
        ) {
          return false;
        }
      }

      // Category
      if (selectedCategory !== "all" && asset.categoryId !== selectedCategory) {
        return false;
      }

      // Status
      if (selectedStatus !== "all" && asset.status !== selectedStatus) {
        return false;
      }

      // Condition
      if (selectedCondition !== "all" && asset.condition !== selectedCondition) {
        return false;
      }

      // Department
      if (selectedDepartment !== "all" && asset.departmentName !== selectedDepartment) {
        return false;
      }

      // Warranty
      if (selectedWarranty !== "all") {
        const wStatus = getWarrantyStatus(asset.warrantyExpiry);
        if (selectedWarranty !== wStatus) return false;
      }

      return true;
    });
  }, [
    assets,
    searchQuery,
    selectedCategory,
    selectedStatus,
    selectedCondition,
    selectedDepartment,
    selectedWarranty,
  ]);

  // Pagination for main table
  const {
    paginatedItems: paginatedAssets,
    page,
    totalPages,
    pageSize,
    totalItems,
    setPage,
    setPageSize,
  } = usePagination(filteredAssets, 10);

  // KPIs
  const kpis = useMemo(() => {
    const totalCount = assets.length;
    const totalValuation = assets.reduce((sum, a) => sum + (a.purchasePrice || 0), 0);
    const availableCount = assets.filter((a) => a.status === "available").length;
    const assignedCount = assets.filter((a) => a.status === "assigned").length;
    const maintenanceCount = assets.filter((a) => a.status === "under_maintenance").length;
    const damagedLostCount = assets.filter(
      (a) => a.status === "damaged" || a.status === "lost"
    ).length;
    const retiredCount = assets.filter((a) => a.status === "retired").length;

    const expiringWarrantyCount = assets.filter(
      (a) => getWarrantyStatus(a.warrantyExpiry) === "expiring"
    ).length;
    const expiredWarrantyCount = assets.filter(
      (a) => getWarrantyStatus(a.warrantyExpiry) === "expired"
    ).length;

    return {
      totalCount,
      totalValuation,
      availableCount,
      assignedCount,
      maintenanceCount,
      damagedLostCount,
      retiredCount,
      expiringWarrantyCount,
      expiredWarrantyCount,
    };
  }, [assets]);

  // Export to Excel
    // Dynamic Assets by Type (Donut & Legend)
  const assetsByType = useMemo(() => {
    const total = assets.length;
    if (total === 0) return { donutData: [], legend: [] };

    const colors: Record<string, { hex: string; bg: string }> = {
      laptop: { hex: "#8b5cf6", bg: "bg-purple-500" },
      pc_desktop: { hex: "#3b82f6", bg: "bg-blue-500" },
      mobile_phone: { hex: "#f59e0b", bg: "bg-amber-500" },
      sim_card: { hex: "#ef4444", bg: "bg-rose-500" },
      printer_scanner: { hex: "#06b6d4", bg: "bg-cyan-500" },
      monitor: { hex: "#6366f1", bg: "bg-indigo-500" },
      server: { hex: "#10b981", bg: "bg-emerald-500" },
      network_device: { hex: "#14b8a6", bg: "bg-teal-500" },
      tablet: { hex: "#ec4899", bg: "bg-pink-500" },
      other: { hex: "#94a3b8", bg: "bg-slate-400" },
    };

    const counts: Record<string, number> = {};
    assets.forEach((a) => {
      counts[a.categoryId] = (counts[a.categoryId] || 0) + 1;
    });

    const entries = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    const donutData = entries.map(([catId, count]) => {
      const cat = ASSET_CATEGORIES.find((c) => c.id === catId);
      const percent = Math.round((count / total) * 100);
      return {
        label: cat?.name.en || catId,
        value: count,
        percent,
        color: colors[catId]?.hex || "#94a3b8",
      };
    });

    const legend = entries.map(([catId, count]) => {
      const cat = ASSET_CATEGORIES.find((c) => c.id === catId);
      const percent = Math.round((count / total) * 100);
      return {
        name: pick(cat?.name.ar || catId, cat?.name.en || catId),
        count,
        percent: `${percent}%`,
        color: colors[catId]?.bg || "bg-slate-400",
      };
    });

    return { donutData, legend };
  }, [assets, pick]);

  // Dynamic Assets by Status (Donut & Legend)
  const assetsByStatus = useMemo(() => {
    const total = assets.length;
    if (total === 0) return { donutData: [], legend: [] };

    const statusConfig: Record<string, { label: { ar: string; en: string }; hex: string; bg: string }> = {
      assigned: { label: { ar: "معهود لموظفين", en: "Assigned" }, hex: "#10b981", bg: "bg-emerald-500" },
      available: { label: { ar: "متاح بالمخزن", en: "Available" }, hex: "#3b82f6", bg: "bg-blue-500" },
      under_maintenance: { label: { ar: "تحت الصيانة", en: "Under Maintenance" }, hex: "#f59e0b", bg: "bg-amber-500" },
      damaged: { label: { ar: "معطل / تالف", en: "Damaged" }, hex: "#ef4444", bg: "bg-rose-500" },
      lost: { label: { ar: "مفقود", en: "Lost" }, hex: "#e11d48", bg: "bg-rose-600" },
      retired: { label: { ar: "مكّهن", en: "Retired" }, hex: "#8b5cf6", bg: "bg-purple-500" },
    };

    const counts: Record<string, number> = {};
    assets.forEach((a) => {
      counts[a.status] = (counts[a.status] || 0) + 1;
    });

    const entries = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    const donutData = entries.map(([statusId, count]) => {
      const cfg = statusConfig[statusId] || { label: { ar: statusId, en: statusId }, hex: "#94a3b8" };
      const percent = Math.round((count / total) * 100);
      return {
        label: cfg.label.en,
        value: count,
        percent,
        color: cfg.hex,
      };
    });

    const legend = entries.map(([statusId, count]) => {
      const cfg = statusConfig[statusId] || { label: { ar: statusId, en: statusId }, bg: "bg-slate-400" };
      const percent = Math.round((count / total) * 100);
      return {
        name: pick(cfg.label.ar, cfg.label.en),
        count,
        percent: `${percent}%`,
        color: cfg.bg,
      };
    });

    return { donutData, legend };
  }, [assets, pick]);

  // Dynamic Warranty Expiring Soon
  const expiringAssets = useMemo(() => {
    const now = new Date();
    return assets
      .filter((a) => {
        if (!a.warrantyExpiry) return false;
        const expiry = new Date(a.warrantyExpiry);
        const diffDays = Math.ceil((expiry.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
        return diffDays >= 0 && diffDays <= 60;
      })
      .map((a) => {
        const diffDays = Math.ceil(
          (new Date(a.warrantyExpiry!).getTime() - now.getTime()) / (1000 * 60 * 60 * 24)
        );
        return {
          id: a.assetTag,
          model: `${a.brand || ""} ${a.model || ""}`.trim() || pick(a.name.ar, a.name.en || a.name.ar),
          days: diffDays,
          categoryId: a.categoryId,
        };
      })
      .sort((a, b) => a.days - b.days)
      .slice(0, 5);
  }, [assets, pick]);

  const handleExportExcel = () => {
    const rows = filteredAssets.map((a, idx) => ({
      "#": idx + 1,
      "كود الأصل (Asset Tag)": a.assetTag,
      "اسم الأصل (العربي)": a.name.ar,
      "اسم الأصل (English)": a.name.en || "",
      "التصنيف (Category)":
        ASSET_CATEGORIES.find((c) => c.id === a.categoryId)?.name.ar || a.categoryId,
      "الماركة (Brand)": a.brand,
      "الموديل (Model)": a.model,
      "الرقم التسلسلي (S/N)": a.serialNumber || "-",
      "معرف IMEI": a.imei || "-",
      "الموظف المستلم (العهدة)": a.assignedEmployeeName || "المستودع (غير معهود)",
      "الإدارة / القسم": a.departmentName || "-",
      "المقر / الفرع": a.locationName || "-",
      "حالة الأصل":
        ASSET_STATUSES.find((s) => s.id === a.status)?.name.ar || a.status,
      "الحالة الفنية (Condition)":
        ASSET_CONDITIONS.find((c) => c.id === a.condition)?.name.ar || a.condition,
      "سعر الشراء (ج.م)": a.purchasePrice,
      "تاريخ الشراء": a.purchaseDate || "-",
      "انتهاء الضمان": a.warrantyExpiry || "-",
      "المورد": a.supplier || "-",
      "المواصفات الفنية": Object.entries(a.customSpecs || {})
        .map(([k, v]) => `${k}: ${v}`)
        .join(" | "),
      "ملاحظات": a.notes || "-",
    }));

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Assets_List");
    safeDownloadWorkbook(wb, `سجل_أصول_وزير_الحلو_${new Date().toISOString().slice(0, 10)}.xlsx`);
    toast.success(lang === "ar" ? "تم تصدير ملف الأصول بنجاح" : "Assets exported successfully");
  };

  // Helper for Category Badge Style
  const getCategoryBadge = (catId: string) => {
    switch (catId) {
      case "laptop":
        return { label: "Laptop", bg: "bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300", icon: Laptop };
      case "pc_desktop":
        return { label: "PC", bg: "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300", icon: Monitor };
      case "mobile_phone":
        return { label: "Phone", bg: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300", icon: Smartphone };
      case "sim_card":
        return { label: "SIM", bg: "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300", icon: Wifi };
      case "printer_scanner":
        return { label: "Printer", bg: "bg-cyan-100 text-cyan-700 dark:bg-cyan-900/40 dark:text-cyan-300", icon: Printer };
      case "monitor":
        return { label: "Monitor", bg: "bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300", icon: Monitor };
      case "server":
        return { label: "Server", bg: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300", icon: Server };
      default:
        return { label: "Asset", bg: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300", icon: Package };
    }
  };

  return (
    <div className="space-y-4">
      {/* ── Breadcrumb Bar (Matching Mockup) ── */}
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground select-none">
        <Home className="size-3.5" />
        <span>&gt;</span>
        <span>{pick("الأصول", "Assets")}</span>
        <span>&gt;</span>
        <span className="text-foreground font-bold">{pick("إدارة الأصول والعهد", "Assets Management")}</span>
      </div>

      {/* ── Page Header (Matching Mockup) ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="size-10 rounded-2xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800/80 flex items-center justify-center font-black text-xl shadow-xs shrink-0">
            <Laptop className="size-5" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-foreground tracking-tight">
              {pick("إدارة الأصول", "Assets Management")}
            </h1>
            <p className="text-xs text-muted-foreground mt-0.5">
              {pick(
                "إدارة ومتابعة أصول الشركة، عهد الموظفين، الصيانة، والضمان.",
                "Manage company assets, assignments (custody), maintenance, and warranty."
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <Btn
            variant="solid"
            size="sm"
            onClick={() => {
              setEditingAsset(null);
              setIsAddEditOpen(true);
            }}
            className="gap-1.5 text-xs font-black shadow-sm bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer px-4 py-2 rounded-xl"
          >
            <Plus className="size-4" />
            <span>{pick("+ تسجيل أصل جديد", "+ Add Asset")}</span>
          </Btn>
        </div>
      </div>

      {/* ── Top Navigation Tabs (Matching Mockup) ── */}
      <div className="border-b border-border/80 flex items-center gap-1 overflow-x-auto no-scrollbar">
        {[
          { id: "assets", label: { ar: "الأصول", en: "Assets" }, icon: Package, count: assets.length },
          { id: "assignments", label: { ar: "العهد والتسليم", en: "Assignments (Custody)" }, icon: UserCheck, count: assignments.filter((a) => a.status === "active").length },
          { id: "maintenance", label: { ar: "الصيانة", en: "Maintenance" }, icon: Wrench, count: maintenance.length },
          { id: "reports", label: { ar: "التقارير", en: "Reports" }, icon: FileText },
        ].map((tab) => {
          const isActive = activeTab === tab.id;
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as TabView)}
              className={cn(
                "flex items-center gap-2 px-4 py-2.5 text-xs font-black transition-all cursor-pointer whitespace-nowrap border-b-2 -mb-px",
                isActive
                  ? "border-indigo-600 text-indigo-600 dark:text-indigo-400 bg-indigo-50/60 dark:bg-indigo-950/30 rounded-t-xl"
                  : "border-transparent text-muted-foreground hover:text-foreground hover:bg-secondary/40 rounded-t-xl"
              )}
            >
              <Icon className="size-4" />
              <span>{pick(tab.label.ar, tab.label.en)}</span>
              {tab.count !== undefined && (
                <span
                  className={cn(
                    "px-1.5 py-0.2 rounded-full text-[10px] font-mono",
                    isActive
                      ? "bg-indigo-600 text-white font-black"
                      : "bg-muted text-muted-foreground"
                  )}
                >
                  {n(tab.count)}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* ===================================================================== */}
      {/* TAB 1: ASSETS (MATCHING MOCKUP LAYOUT WITH TABLE & BOTTOM WIDGETS)   */}
      {/* ===================================================================== */}
      {activeTab === "assets" && (
        <div className="space-y-4">
          {/* ── KPI Summary Cards Strip (6 Cards Matching Mockup) ── */}
          <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-6">
            {/* Total Assets */}
            <div className="surface-panel rounded-2xl p-4 shadow-2xs border border-border/70 flex items-center justify-between">
              <div className="space-y-1">
                <div className="text-muted-foreground text-[11px] font-bold">
                  {pick("إجمالي الأصول", "Total Assets")}
                </div>
                <div className="text-2xl font-mono font-black text-foreground">
                  {n(kpis.totalCount)}
                </div>
              </div>
              <div className="size-10 rounded-xl bg-purple-50 dark:bg-purple-950/50 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
                <Layers className="size-5" />
              </div>
            </div>

            {/* Available */}
            <div className="surface-panel rounded-2xl p-4 shadow-2xs border border-border/70 flex items-center justify-between">
              <div className="space-y-1">
                <div className="text-muted-foreground text-[11px] font-bold">
                  {pick("متاح بالمخزن", "Available")}
                </div>
                <div className="text-2xl font-mono font-black text-emerald-600 dark:text-emerald-400">
                  {n(kpis.availableCount)}
                </div>
              </div>
              <div className="size-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <CheckCircle2 className="size-5" />
              </div>
            </div>

            {/* Assigned */}
            <div className="surface-panel rounded-2xl p-4 shadow-2xs border border-border/70 flex items-center justify-between">
              <div className="space-y-1">
                <div className="text-muted-foreground text-[11px] font-bold">
                  {pick("معهود لموظفين", "Assigned")}
                </div>
                <div className="text-2xl font-mono font-black text-blue-600 dark:text-blue-400">
                  {n(kpis.assignedCount)}
                </div>
              </div>
              <div className="size-10 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                <UserCheck className="size-5" />
              </div>
            </div>

            {/* Under Maintenance */}
            <div className="surface-panel rounded-2xl p-4 shadow-2xs border border-border/70 flex items-center justify-between">
              <div className="space-y-1">
                <div className="text-muted-foreground text-[11px] font-bold">
                  {pick("تحت الصيانة", "Under Maintenance")}
                </div>
                <div className="text-2xl font-mono font-black text-amber-600 dark:text-amber-400">
                  {n(kpis.maintenanceCount)}
                </div>
              </div>
              <div className="size-10 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                <Wrench className="size-5" />
              </div>
            </div>

            {/* Damaged / Lost */}
            <div className="surface-panel rounded-2xl p-4 shadow-2xs border border-border/70 flex items-center justify-between">
              <div className="space-y-1">
                <div className="text-muted-foreground text-[11px] font-bold">
                  {pick("معطل / مفقود", "Damaged / Lost")}
                </div>
                <div className="text-2xl font-mono font-black text-rose-600 dark:text-rose-400">
                  {n(kpis.damagedLostCount)}
                </div>
              </div>
              <div className="size-10 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="size-5" />
              </div>
            </div>

            {/* Retired */}
            <div className="surface-panel rounded-2xl p-4 shadow-2xs border border-border/70 flex items-center justify-between">
              <div className="space-y-1">
                <div className="text-muted-foreground text-[11px] font-bold">
                  {pick("مكّهن / خردة", "Retired")}
                </div>
                <div className="text-2xl font-mono font-black text-slate-600 dark:text-slate-400">
                  {n(kpis.retiredCount)}
                </div>
              </div>
              <div className="size-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 flex items-center justify-center shrink-0">
                <Package className="size-5" />
              </div>
            </div>
          </div>

          {/* ── Filters & Search Toolbar (Single Row Matching Mockup) ── */}
          <div className="surface-panel rounded-2xl p-3 shadow-2xs border border-border/70 flex flex-col md:flex-row items-center justify-between gap-3">
            {/* Search Input */}
            <div className="relative flex-1 w-full min-w-[240px]">
              <Search className="absolute start-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
              <input
                type="text"
                placeholder={pick(
                  "بحث بكود الأصل، السيريال، الموديل، أو اسم الموظف...",
                  "Search by Asset ID, Serial, Model, or Employee..."
                )}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full text-xs ps-9 pe-8 py-2 rounded-xl border border-border bg-background focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery("")}
                  className="absolute end-2.5 top-1/2 -translate-y-1/2 p-0.5 text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </div>

            {/* Dropdowns & Actions */}
            <div className="flex items-center gap-2 flex-wrap w-full md:w-auto">
              {/* Type Dropdown */}
              <div className="flex items-center gap-1.5 text-xs">
                <span className="text-muted-foreground font-bold whitespace-nowrap">{pick("النوع:", "Type:")}</span>
                <select
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value)}
                  className="text-xs font-bold py-1.5 px-2.5 rounded-xl border border-border bg-background focus:outline-none focus:border-indigo-500 cursor-pointer"
                >
                  <option value="all">{pick("كل الأنواع", "All Types")}</option>
                  {ASSET_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {pick(c.name.ar, c.name.en)}
                    </option>
                  ))}
                </select>
              </div>

              {/* Status Dropdown */}
              <div className="flex items-center gap-1.5 text-xs">
                <span className="text-muted-foreground font-bold whitespace-nowrap">{pick("الحالة:", "Status:")}</span>
                <select
                  value={selectedStatus}
                  onChange={(e) => setSelectedStatus(e.target.value)}
                  className="text-xs font-bold py-1.5 px-2.5 rounded-xl border border-border bg-background focus:outline-none focus:border-indigo-500 cursor-pointer"
                >
                  <option value="all">{pick("كل الحالات", "All Statuses")}</option>
                  {ASSET_STATUSES.map((s) => (
                    <option key={s.id} value={s.id}>
                      {pick(s.name.ar, s.name.en)}
                    </option>
                  ))}
                </select>
              </div>

              {/* Department Dropdown */}
              <div className="flex items-center gap-1.5 text-xs">
                <span className="text-muted-foreground font-bold whitespace-nowrap">{pick("القسم:", "Department:")}</span>
                <select
                  value={selectedDepartment}
                  onChange={(e) => setSelectedDepartment(e.target.value)}
                  className="text-xs font-bold py-1.5 px-2.5 rounded-xl border border-border bg-background focus:outline-none focus:border-indigo-500 cursor-pointer"
                >
                  <option value="all">{pick("كل الأقسام", "All Departments")}</option>
                  <option value="IT">IT</option>
                  <option value="Operations">Operations</option>
                  <option value="Sales">Sales</option>
                  <option value="HR">HR</option>
                  <option value="Finance">Finance</option>
                </select>
              </div>

              {/* Clear Button */}
              <Btn
                variant="outline"
                size="sm"
                onClick={() => {
                  setSearchQuery("");
                  setSelectedCategory("all");
                  setSelectedStatus("all");
                  setSelectedCondition("all");
                  setSelectedDepartment("all");
                  setSelectedWarranty("all");
                }}
                className="text-xs font-bold border-border gap-1 py-1.5 px-3 rounded-xl cursor-pointer"
              >
                <RotateCcw className="size-3.5" />
                <span>{pick("مسح", "Clear")}</span>
              </Btn>

              {/* Export Button */}
              <Btn
                variant="outline"
                size="sm"
                onClick={handleExportExcel}
                className="text-xs font-bold border-border gap-1.5 py-1.5 px-3 rounded-xl cursor-pointer text-emerald-600 hover:text-emerald-700"
              >
                <FileSpreadsheet className="size-3.5" />
                <span>{pick("تصدير", "Export")}</span>
                <ChevronDown className="size-3" />
              </Btn>
            </div>
          </div>

          {/* ── Assets Table (Matching Exact Columns & Badges from Mockup) ── */}
          <div className="surface-panel rounded-2xl border border-border/70 overflow-hidden shadow-2xs">
            {filteredAssets.length === 0 ? (
              <div className="text-center py-16 px-4">
                <Laptop className="size-12 text-muted-foreground/30 mx-auto mb-3" />
                <h3 className="text-sm font-bold text-foreground">
                  {pick("لم يتم العثور على أصول تطابق البحث", "No matching assets found")}
                </h3>
                <p className="text-xs text-muted-foreground mt-1 max-w-sm mx-auto">
                  {pick(
                    "جرّب تغيير كلمات البحث أو إعادة تعيين الفلاتر لعرض كافة أجهزة ومعدات الشركة.",
                    "Try adjusting search keywords or clearing filters to view all recorded assets."
                  )}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-start">
                  <thead className="bg-muted/70 text-[10px] uppercase font-black text-muted-foreground border-b border-border/60 select-none">
                    <tr>
                      <th className="py-2.5 px-3 text-center w-8">
                        <input
                          type="checkbox"
                          checked={selectedAssetIds.length === paginatedAssets.length && paginatedAssets.length > 0}
                          onChange={toggleSelectAll}
                          className="rounded border-border size-3.5 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                        />
                      </th>
                      <th className="py-2.5 px-3 text-start">{pick("كود الأصل (ID)", "Asset ID")}</th>
                      <th className="py-2.5 px-3 text-start">{pick("اسم الأصل", "Asset Name")}</th>
                      <th className="py-2.5 px-2.5 text-start">{pick("النوع", "Type")}</th>
                      <th className="py-2.5 px-2.5 text-start">{pick("الماركة والموديل", "Brand / Model")}</th>
                      <th className="py-2.5 px-2.5 text-start">{pick("الرقم التسلسلي / IMEI", "Serial Number")}</th>
                      <th className="py-2.5 px-2.5 text-start">{pick("الحالة", "Status")}</th>
                      <th className="py-2.5 px-3 text-start">{pick("المستلم", "Assigned To")}</th>
                      <th className="py-2.5 px-2.5 text-start">{pick("القسم", "Department")}</th>
                      <th className="py-2.5 px-2.5 text-start">{pick("الموقع", "Location")}</th>
                      <th className="py-2.5 px-2 text-start">{pick("تاريخ انتهاء الضمان", "Warranty End")}</th>
                      <th className="py-2.5 px-3 text-center">{pick("الإجراءات", "Actions")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/40 font-medium">
                    {paginatedAssets.map((asset) => {
                      const typeInfo = getCategoryBadge(asset.categoryId);
                      const TypeIcon = typeInfo.icon;
                      const isSelected = selectedAssetIds.includes(asset.id);

                      // Status Badge format
                      let statusBadge = {
                        label: "Available",
                        bg: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:border-blue-900",
                        dot: "bg-blue-500",
                        icon: "✓",
                      };
                      if (asset.status === "assigned") {
                        statusBadge = {
                          label: "Assigned",
                          bg: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:border-emerald-900",
                          dot: "bg-emerald-500",
                          icon: "👤",
                        };
                      } else if (asset.status === "under_maintenance") {
                        statusBadge = {
                          label: "In Maintenance",
                          bg: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:border-amber-900",
                          dot: "bg-amber-500",
                          icon: "🔧",
                        };
                      } else if (asset.status === "retired") {
                        statusBadge = {
                          label: "Retired",
                          bg: "bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/40 dark:border-purple-900",
                          dot: "bg-purple-500",
                          icon: "📦",
                        };
                      } else if (asset.status === "damaged" || asset.status === "lost") {
                        statusBadge = {
                          label: "Damaged / Lost",
                          bg: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:border-rose-900",
                          dot: "bg-rose-500",
                          icon: "⚠️",
                        };
                      }

                      // Serial formatting
                      let displaySerial = asset.serialNumber || "—";
                      if (asset.imei) {
                        displaySerial = `IMEI: ${asset.imei}`;
                      } else if (asset.customSpecs?.iccid) {
                        displaySerial = `ICCID: ${asset.customSpecs.iccid}`;
                      }

                      // Warranty date formatting
                      let warrantyLabel = "—";
                      if (asset.warrantyExpiry) {
                        try {
                          const wDate = new Date(asset.warrantyExpiry);
                          warrantyLabel = wDate.toLocaleDateString("en-US", {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                          });
                        } catch {
                          warrantyLabel = asset.warrantyExpiry;
                        }
                      }

                      return (
                        <tr
                          key={asset.id}
                          className={cn(
                            "hover:bg-muted/30 transition-colors group",
                            isSelected && "bg-indigo-50/40 dark:bg-indigo-950/20"
                          )}
                        >
                          {/* Checkbox */}
                          <td className="py-2.5 px-3 text-center">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleSelectAsset(asset.id)}
                              className="rounded border-border size-3.5 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                            />
                          </td>

                          {/* Asset ID */}
                          <td className="py-2.5 px-3 whitespace-nowrap font-mono font-bold text-xs text-foreground">
                            {asset.assetTag}
                          </td>

                          {/* Asset Name with device thumbnail */}
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <div className="flex items-center gap-2.5">
                              <div className="size-8 rounded-lg bg-secondary/80 border border-border/80 flex items-center justify-center shrink-0">
                                <TypeIcon className="size-4 text-muted-foreground" />
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  setDetailedAsset(asset);
                                  setIsDetailOpen(true);
                                }}
                                className="font-bold text-xs text-foreground hover:text-indigo-600 transition truncate max-w-[140px] text-start cursor-pointer"
                              >
                                {pick(asset.name.ar, asset.name.en || asset.name.ar)}
                              </button>
                            </div>
                          </td>

                          {/* Type Pill */}
                          <td className="py-2.5 px-2.5 whitespace-nowrap">
                            <span className={cn("px-2 py-0.5 rounded-md text-[10px] font-black", typeInfo.bg)}>
                              {typeInfo.label}
                            </span>
                          </td>

                          {/* Brand / Model */}
                          <td className="py-2.5 px-2.5 whitespace-nowrap text-xs text-foreground font-medium">
                            {asset.model || asset.brand}
                          </td>

                          {/* Serial Number / IMEI */}
                          <td className="py-2.5 px-2.5 whitespace-nowrap font-mono text-[11px] text-muted-foreground">
                            {displaySerial}
                          </td>

                          {/* Status Badge */}
                          <td className="py-2.5 px-2.5 whitespace-nowrap">
                            <span className={cn("inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold border", statusBadge.bg)}>
                              <span className={cn("size-1.5 rounded-full", statusBadge.dot)}></span>
                              <span>{statusBadge.label}</span>
                            </span>
                          </td>

                          {/* Assigned To */}
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            {asset.assignedEmployeeName ? (
                              <div className="flex items-center gap-2">
                                <div className="size-6 rounded-full bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300 font-bold text-[10px] flex items-center justify-center shrink-0">
                                  {asset.assignedEmployeeName.slice(0, 1)}
                                </div>
                                <span className="text-xs font-bold text-foreground">
                                  {asset.assignedEmployeeName}
                                </span>
                              </div>
                            ) : (
                              <span className="text-muted-foreground font-bold">—</span>
                            )}
                          </td>

                          {/* Department */}
                          <td className="py-2.5 px-2.5 whitespace-nowrap text-xs text-muted-foreground">
                            {asset.departmentName || "—"}
                          </td>

                          {/* Location */}
                          <td className="py-2.5 px-2.5 whitespace-nowrap text-xs text-muted-foreground">
                            {asset.locationName || "—"}
                          </td>

                          {/* Warranty End */}
                          <td className="py-2.5 px-2 whitespace-nowrap text-xs text-muted-foreground">
                            {asset.warrantyExpiry ? (
                              <div className="flex items-center gap-1.5">
                                <Calendar className="size-3 text-muted-foreground" />
                                <span>{warrantyLabel}</span>
                              </div>
                            ) : (
                              <span>—</span>
                            )}
                          </td>

                          {/* Actions */}
                          <td className="py-2.5 px-3 text-center whitespace-nowrap">
                            <div className="flex items-center justify-center gap-1">
                              {/* View */}
                              <button
                                type="button"
                                onClick={() => {
                                  setDetailedAsset(asset);
                                  setIsDetailOpen(true);
                                }}
                                className="p-1 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition cursor-pointer"
                                title={pick("معاينة التفاصيل", "View Details")}
                              >
                                <Eye className="size-3.5" />
                              </button>

                              {/* Edit */}
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingAsset(asset);
                                  setIsAddEditOpen(true);
                                }}
                                className="p-1 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition cursor-pointer"
                                title={pick("تعديل الأصل", "Edit Asset")}
                              >
                                <Edit2 className="size-3.5" />
                              </button>

                              {/* More Dropdown */}
                              <div className="relative inline-block">
                                <button
                                  type="button"
                                  onClick={() => setActionMenuOpenId(actionMenuOpenId === asset.id ? null : asset.id)}
                                  className="p-1 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition cursor-pointer"
                                  title={pick("المزيد من الإجراءات", "More Actions")}
                                >
                                  <MoreHorizontal className="size-3.5" />
                                </button>

                                {actionMenuOpenId === asset.id && (
                                  <div
                                    className="absolute end-0 mt-1 w-44 rounded-xl bg-popover border border-border shadow-xl p-1 z-50 space-y-0.5 text-xs text-start"
                                    onMouseLeave={() => setActionMenuOpenId(null)}
                                  >
                                    <button
                                      onClick={() => {
                                        setActionMenuOpenId(null);
                                        setAssigningAsset(asset);
                                        setIsAssignOpen(true);
                                      }}
                                      className="w-full px-2.5 py-1.5 rounded-lg hover:bg-secondary text-foreground flex items-center gap-2 cursor-pointer"
                                    >
                                      <UserCheck className="size-3.5 text-blue-600" />
                                      <span>{pick("تسليم عهدة", "Assign Custody")}</span>
                                    </button>
                                    <button
                                      onClick={() => {
                                        setActionMenuOpenId(null);
                                        setReturningAsset(asset);
                                        setIsReturnOpen(true);
                                      }}
                                      className="w-full px-2.5 py-1.5 rounded-lg hover:bg-secondary text-foreground flex items-center gap-2 cursor-pointer"
                                    >
                                      <RotateCcw className="size-3.5 text-emerald-600" />
                                      <span>{pick("استرجاع للمستودع", "Return Asset")}</span>
                                    </button>
                                    <button
                                      onClick={() => {
                                        setActionMenuOpenId(null);
                                        setMaintenanceAsset(asset);
                                        setIsMaintenanceOpen(true);
                                      }}
                                      className="w-full px-2.5 py-1.5 rounded-lg hover:bg-secondary text-foreground flex items-center gap-2 cursor-pointer"
                                    >
                                      <Wrench className="size-3.5 text-amber-600" />
                                      <span>{pick("تسجيل صيانة", "Log Maintenance")}</span>
                                    </button>
                                    <button
                                      onClick={() => {
                                        setActionMenuOpenId(null);
                                        setPrintAsset(asset);
                                        setIsHandoverPrintOpen(true);
                                      }}
                                      className="w-full px-2.5 py-1.5 rounded-lg hover:bg-secondary text-foreground flex items-center gap-2 cursor-pointer"
                                    >
                                      <PrintIcon className="size-3.5 text-indigo-600" />
                                      <span>{pick("طباعة إقرار استلام", "Print Protocol")}</span>
                                    </button>
                                    <div className="h-px bg-border/60 my-1"></div>
                                    <button
                                      onClick={() => {
                                        setActionMenuOpenId(null);
                                        if (confirm(pick(`هل ترغب في حذف الأصل ${asset.assetTag}؟`, `Delete ${asset.assetTag}?`))) {
                                          deleteAsset(asset.id);
                                          toast.success(pick("تم الحذف بنجاح", "Deleted successfully"));
                                        }
                                      }}
                                      className="w-full px-2.5 py-1.5 rounded-lg hover:bg-destructive/10 text-destructive flex items-center gap-2 cursor-pointer"
                                    >
                                      <Trash2 className="size-3.5" />
                                      <span>{pick("حذف الأصل", "Delete Asset")}</span>
                                    </button>
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* Pagination Footer (Matching Mockup) */}
            <div className="p-3 bg-muted/20 border-t border-border/60 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
              <div className="text-muted-foreground font-medium">
                {pick(
                  `عرض 1–${paginatedAssets.length} من إجمالي ${n(kpis.totalCount)} أصل`,
                  `Showing 1–${paginatedAssets.length} of ${n(kpis.totalCount)} assets`
                )}
              </div>
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1.5 text-muted-foreground">
                  <select
                    value={pageSize}
                    onChange={(e) => setPageSize(Number(e.target.value))}
                    className="py-1 px-2 rounded-lg border border-border bg-background text-xs cursor-pointer"
                  >
                    <option value={10}>10 per page</option>
                    <option value={20}>20 per page</option>
                    <option value={50}>50 per page</option>
                  </select>
                </div>
                <TablePagination
                  page={page}
                  totalPages={totalPages}
                  onPageChange={setPage}
                  pageSize={pageSize}
                  onPageSizeChange={setPageSize}
                  totalItems={totalItems}
                />
              </div>
            </div>
          </div>

          {/* ── Bottom Analytics Widgets Row (100% Dynamic from Assets) ── */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
            {/* Card 1: Assets by Type */}
            <div className="surface-panel rounded-2xl p-4 border border-border/70 shadow-2xs space-y-3">
              <h3 className="text-xs font-black text-foreground">
                {pick("الأصول حسب النوع", "Assets by Type")}
              </h3>
              {assets.length === 0 ? (
                <div className="py-8 text-center text-xs text-muted-foreground">
                  {pick("لا توجد أصول مسجلة بعد", "No assets registered yet")}
                </div>
              ) : (
                <div className="flex items-center gap-4">
                  <DonutChart
                    total={assets.length}
                    data={assetsByType.donutData}
                    label={pick("إجمالي", "Total")}
                  />

                  <div className="flex-1 space-y-1 text-xs font-bold max-h-36 overflow-y-auto pr-1">
                    {assetsByType.legend.map((item, idx) => (
                      <div key={idx} className="flex items-center justify-between text-[11px]">
                        <div className="flex items-center gap-1.5 truncate">
                          <span className={cn("size-2 rounded-full shrink-0", item.color)}></span>
                          <span className="text-muted-foreground truncate">{item.name}</span>
                        </div>
                        <span className="font-mono text-foreground font-black whitespace-nowrap">{item.percent} ({item.count})</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Card 2: Assets by Status */}
            <div className="surface-panel rounded-2xl p-4 border border-border/70 shadow-2xs space-y-3">
              <h3 className="text-xs font-black text-foreground">
                {pick("الأصول حسب الحالة", "Assets by Status")}
              </h3>
              {assets.length === 0 ? (
                <div className="py-8 text-center text-xs text-muted-foreground">
                  {pick("لا توجد أصول مسجلة بعد", "No assets registered yet")}
                </div>
              ) : (
                <div className="flex items-center gap-4">
                  <DonutChart
                    total={assets.length}
                    data={assetsByStatus.donutData}
                    label={pick("إجمالي", "Total")}
                  />

                  <div className="flex-1 space-y-1 text-xs font-bold max-h-36 overflow-y-auto pr-1">
                    {assetsByStatus.legend.map((item, idx) => (
                      <div key={idx} className="flex items-center justify-between text-[11px]">
                        <div className="flex items-center gap-1.5 truncate">
                          <span className={cn("size-2 rounded-full shrink-0", item.color)}></span>
                          <span className="text-muted-foreground truncate">{item.name}</span>
                        </div>
                        <span className="font-mono text-foreground font-black whitespace-nowrap">{item.percent} ({item.count})</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Card 3: Warranty Expiring Soon */}
            <div className="surface-panel rounded-2xl p-4 border border-border/70 shadow-2xs space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-black text-foreground flex items-center gap-1.5">
                  <Calendar className="size-4 text-muted-foreground" />
                  <span>{pick("أجهزة يوشك ضمانها على الانتهاء", "Warranty Expiring Soon")}</span>
                </h3>
                {expiringAssets.length > 0 && (
                  <button
                    onClick={() => setSelectedWarranty("expiring")}
                    className="text-[11px] font-bold text-indigo-600 hover:text-indigo-700 hover:underline cursor-pointer"
                  >
                    {pick("عرض الكل", "View All")}
                  </button>
                )}
              </div>

              {expiringAssets.length === 0 ? (
                <div className="py-8 text-center text-xs text-muted-foreground">
                  {pick("لا توجد أجهزة ينتهي ضمانها قريباً (جميع الأجهزة سليمة)", "No assets expiring soon (All healthy)")}
                </div>
              ) : (
                <div className="space-y-2 pt-0.5">
                  {expiringAssets.map((item, idx) => {
                    const typeInfo = getCategoryBadge(item.categoryId);
                    const ItemIcon = typeInfo.icon;
                    return (
                      <div
                        key={idx}
                        className="flex items-center justify-between p-2.5 rounded-xl border border-border/60 bg-secondary/30 hover:bg-secondary/60 transition"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="size-7 rounded-lg bg-background border border-border/60 flex items-center justify-center text-muted-foreground shrink-0">
                            <ItemIcon className="size-3.5" />
                          </div>
                          <div className="min-w-0">
                            <div className="font-mono font-bold text-xs text-foreground">{item.id}</div>
                            <div className="text-[11px] text-muted-foreground truncate max-w-[130px]">{item.model}</div>
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-50 text-rose-600 border border-rose-200 dark:bg-rose-950/40 dark:border-rose-900 shrink-0">
                          {pick(`خلال ${item.days} يوم`, `In ${item.days} days`)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: ASSIGNMENTS (CUSTODY)                                          */}
      {/* ===================================================================== */}
      {activeTab === "assignments" && (
        <div className="space-y-4">
          <div className="surface-panel rounded-2xl border border-border/70 overflow-hidden shadow-2xs p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-black text-foreground flex items-center gap-2">
                <span>👤</span>
                <span>{pick("سجل عهد الموظفين النشطة", "Active Employee Custody Register")}</span>
              </h3>
              <span className="text-[10px] font-bold text-muted-foreground">
                {assignments.filter((a) => a.status === "active").length} {pick("عهدة نشطة", "Active Assignments")}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-start">
                <thead className="bg-muted/70 text-[10px] uppercase font-black text-muted-foreground border-b border-border/60">
                  <tr>
                    <th className="py-2 px-3 text-start">{pick("الموظف المستلم", "Employee")}</th>
                    <th className="py-2 px-3 text-start">{pick("القسم / الفرع", "Department")}</th>
                    <th className="py-2 px-3 text-start">{pick("الأجهزة والمعدات المعهودة", "Custody Assets")}</th>
                    <th className="py-2 px-2 text-center">{pick("إجمالي القيمة", "Total Value")}</th>
                    <th className="py-2 px-2 text-center">{pick("عدد الأصول", "Asset Count")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/40 font-medium">
                  {Array.from(
                    new Set(
                      assets
                        .filter((a) => a.status === "assigned" && a.assignedEmployeeName)
                        .map((a) => a.assignedEmployeeName!)
                    )
                  ).map((empName) => {
                    const empAssets = assets.filter((a) => a.assignedEmployeeName === empName);
                    const totalVal = empAssets.reduce((s, a) => s + (a.purchasePrice || 0), 0);
                    const dept = empAssets[0]?.departmentName || "-";

                    return (
                      <tr key={empName} className="hover:bg-muted/30 transition-colors">
                        <td className="py-2.5 px-3 font-bold text-foreground">{empName}</td>
                        <td className="py-2.5 px-3 text-muted-foreground">{dept}</td>
                        <td className="py-2.5 px-3">
                          <div className="flex flex-wrap gap-1">
                            {empAssets.map((ea) => (
                              <span
                                key={ea.id}
                                className="px-2 py-0.5 rounded-md bg-secondary text-[10px] font-bold text-foreground border border-border flex items-center gap-1"
                              >
                                <span>{ASSET_CATEGORIES.find((c) => c.id === ea.categoryId)?.icon}</span>
                                <span>{ea.assetTag}</span>
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="py-2.5 px-2 text-center font-mono font-bold text-foreground">
                          {money(totalVal)}
                        </td>
                        <td className="py-2.5 px-2 text-center font-mono font-black text-indigo-600">
                          {empAssets.length}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: MAINTENANCE & REPAIRS                                          */}
      {/* ===================================================================== */}
      {activeTab === "maintenance" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-black text-foreground flex items-center gap-2">
              <span>🔧</span>
              <span>{pick("سجل أعمال الصيانة والإصلاحات الدورية", "Maintenance & Repairs Register")}</span>
            </h3>

            <Btn
              variant="solid"
              size="sm"
              onClick={() => {
                setMaintenanceAsset(null);
                setIsMaintenanceOpen(true);
              }}
              className="gap-1.5 text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white cursor-pointer rounded-xl"
            >
              <Plus className="size-3.5" />
              <span>{pick("+ تسجيل طلب صيانة جديد", "+ Log Maintenance")}</span>
            </Btn>
          </div>

          <div className="surface-panel rounded-2xl border border-border/70 overflow-hidden shadow-2xs">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-start">
                <thead className="bg-muted/70 text-[10px] uppercase font-black text-muted-foreground border-b border-border/60">
                  <tr>
                    <th className="py-2.5 px-3 text-start">{pick("كود الأصل", "Asset Tag")}</th>
                    <th className="py-2.5 px-3 text-start">{pick("نوع الصيانة", "Type")}</th>
                    <th className="py-2.5 px-3 text-start">{pick("المشكلة / العطل", "Issue / Fault")}</th>
                    <th className="py-2.5 px-2.5 text-start">{pick("مركز الخدمة / الفني", "Service Center")}</th>
                    <th className="py-2.5 px-2 text-center">{pick("تاريخ البدء", "Start Date")}</th>
                    <th className="py-2.5 px-2 text-center">{pick("التكلفة", "Cost")}</th>
                    <th className="py-2.5 px-2 text-center">{pick("الحالة", "Status")}</th>
                    <th className="py-2.5 px-3 text-center">{pick("الإجراء", "Action")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/40 font-medium">
                  {maintenance.map((m) => {
                    const target = assets.find((a) => a.id === m.assetId);
                    return (
                      <tr key={m.id} className="hover:bg-muted/30 transition-colors">
                        <td className="py-2.5 px-3 font-mono font-bold text-indigo-600">
                          {target?.assetTag || "AST-0000"}
                        </td>
                        <td className="py-2.5 px-3">
                          <span className="px-2 py-0.5 rounded-md bg-secondary text-[10px] font-bold">
                            {m.type === "corrective"
                              ? pick("علاجي (إصلاح عطل)", "Corrective")
                              : m.type === "preventive"
                              ? pick("وقائي (فحص دوري)", "Preventive")
                              : pick("ترقية", "Upgrade")}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-foreground font-medium max-w-[200px] truncate">
                          {m.issueDescription}
                        </td>
                        <td className="py-2.5 px-2.5 text-muted-foreground">{m.serviceCenter || "-"}</td>
                        <td className="py-2.5 px-2 text-center font-mono text-[11px] text-muted-foreground">
                          {m.startDate}
                        </td>
                        <td className="py-2.5 px-2 text-center font-mono font-bold text-foreground">
                          {money(m.cost || 0)}
                        </td>
                        <td className="py-2.5 px-2 text-center">
                          <span
                            className={cn(
                              "px-2 py-0.5 rounded-full text-[10px] font-bold border",
                              m.status === "completed"
                                ? "bg-emerald-500/10 text-emerald-700 border-emerald-500/30"
                                : m.status === "in_progress"
                                ? "bg-amber-500/10 text-amber-700 border-amber-500/30"
                                : "bg-blue-500/10 text-blue-700 border-blue-500/30"
                            )}
                          >
                            {m.status === "completed"
                              ? pick("مكتمل ✓", "Completed")
                              : m.status === "in_progress"
                              ? pick("قيد التنفيذ", "In Progress")
                              : pick("مجدول", "Scheduled")}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          {m.status !== "completed" && (
                            <button
                              onClick={() => {
                                completeMaintenanceRecord(
                                  m.id,
                                  new Date().toISOString().slice(0, 10),
                                  m.cost || 0,
                                  "تم استلام الجهاز بحالة تشغيلية ممتازة بعد الإصلاح"
                                );
                                toast.success(
                                  pick(
                                    "تم تأكيد اكتمال الصيانة وإعادة الأصل للمستودع",
                                    "Maintenance completed, asset returned to stock"
                                  )
                                );
                              }}
                              className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold transition cursor-pointer"
                            >
                              {pick("تأكيد الاكتمال ✓", "Mark Done")}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 4: REPORTS & ANALYTICS                                            */}
      {/* ===================================================================== */}
      {activeTab === "reports" && (
        <div className="space-y-4">
          <div className="surface-panel rounded-2xl p-4 border border-border/70 shadow-2xs space-y-3">
            <h3 className="text-xs font-black text-foreground flex items-center gap-2">
              <span>📊</span>
              <span>{pick("توزيع الأصول حسب التصنيف والقيمة", "Assets by Category & Valuation")}</span>
            </h3>

            <div className="space-y-2.5">
              {ASSET_CATEGORIES.map((cat) => {
                const count = assets.filter((a) => a.categoryId === cat.id).length;
                if (count === 0) return null;
                const percent = Math.round((count / (assets.length || 1)) * 100);
                const totalCost = assets
                  .filter((a) => a.categoryId === cat.id)
                  .reduce((sum, a) => sum + (a.purchasePrice || 0), 0);

                return (
                  <div key={cat.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span className="flex items-center gap-1.5">
                        <span>{cat.icon}</span>
                        <span className="text-foreground">{pick(cat.name.ar, cat.name.en)}</span>
                      </span>
                      <div className="flex items-center gap-2 font-mono">
                        <span className="text-muted-foreground text-[10px]">{money(totalCost)}</span>
                        <span className="text-foreground font-black">{count}</span>
                      </div>
                    </div>
                    <div className="h-2 w-full rounded-full bg-secondary overflow-hidden">
                      <div
                        className="h-full rounded-full bg-indigo-600 transition-all duration-500"
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
{/* MODAL 1: ADD / EDIT ASSET FORM (WITH DYNAMIC CATEGORY SPECS)          */}
      {/* ===================================================================== */}
      <AddEditAssetModal
        open={isAddEditOpen}
        onOpenChange={setIsAddEditOpen}
        editingAsset={editingAsset}
        employees={employees}
        departments={departments}
        locations={warehouses}
        onSave={async (assetData) => {
          if (editingAsset) {
            await updateAsset(editingAsset.id, assetData);
            toast.success(lang === "ar" ? "تم تحديث بيانات الأصل بنجاح" : "Asset updated successfully");
          } else {
            await addAsset(assetData);
            toast.success(lang === "ar" ? "تم تسجيل الأصل الجديد بنجاح" : "Asset created successfully");
          }
          setIsAddEditOpen(false);
        }}
      />

      {/* ===================================================================== */}
      {/* MODAL 2: ASSIGN CUSTODY MODAL                                         */}
      {/* ===================================================================== */}
      <AssignAssetModal
        open={isAssignOpen}
        onOpenChange={setIsAssignOpen}
        asset={assigningAsset}
        employees={employees}
        onAssign={async (params) => {
          await assignAsset(params);
          toast.success(lang === "ar" ? "تم تسليم العهدة رسمياً بنجاح" : "Asset assigned successfully");
          setIsAssignOpen(false);
        }}
      />

      {/* ===================================================================== */}
      {/* MODAL 3: RETURN CUSTODY MODAL                                         */}
      {/* ===================================================================== */}
      <ReturnAssetModal
        open={isReturnOpen}
        onOpenChange={setIsReturnOpen}
        asset={returningAsset}
        onReturn={async (params) => {
          await returnAsset(params);
          toast.success(lang === "ar" ? "تم استرجاع الأصل للمستودع بنجاح" : "Asset returned successfully");
          setIsReturnOpen(false);
        }}
      />

      {/* ===================================================================== */}
      {/* MODAL 4: MAINTENANCE LOG MODAL                                        */}
      {/* ===================================================================== */}
      <MaintenanceModal
        open={isMaintenanceOpen}
        onOpenChange={setIsMaintenanceOpen}
        asset={maintenanceAsset}
        assetsList={assets}
        onSave={async (mRecord) => {
          await addMaintenanceRecord(mRecord);
          toast.success(lang === "ar" ? "تم تسجيل أمر الصيانة بنجاح" : "Maintenance logged successfully");
          setIsMaintenanceOpen(false);
        }}
      />

      {/* ===================================================================== */}
      {/* MODAL 5: OFFICIAL PRINTABLE HANDOVER FORM                             */}
      {/* ===================================================================== */}
      <HandoverPrintModal
        open={isHandoverPrintOpen}
        onOpenChange={setIsHandoverPrintOpen}
        asset={printAsset}
        assignment={assignments.find(
          (a) => a.assetId === printAsset?.id && a.status === "active"
        )}
      />

      {/* ===================================================================== */}
      {/* MODAL 6: ASSET DETAILS DRAWER                                         */}
      {/* ===================================================================== */}
      <AssetDetailModal
        open={isDetailOpen}
        onOpenChange={setIsDetailOpen}
        asset={detailedAsset}
        assignments={assignments.filter((a) => a.assetId === detailedAsset?.id)}
        maintenanceLogs={maintenance.filter((m) => m.assetId === detailedAsset?.id)}
      />
    </div>
  );
}

// =============================================================================
// SUB-COMPONENT: ADD / EDIT ASSET MODAL
// =============================================================================

function AddEditAssetModal({
  open,
  onOpenChange,
  editingAsset,
  employees,
  departments,
  locations,
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingAsset: AssetRecord | null;
  employees: any[];
  departments: any[];
  locations: any[];
  onSave: (data: any) => Promise<void>;
}) {
  const { lang, pick } = useI18n();

  const [nameAr, setNameAr] = useState("");
  const [nameEn, setNameEn] = useState("");
  const [customAssetTag, setCustomAssetTag] = useState("");
  const [categoryId, setCategoryId] = useState<AssetCategory>("laptop");
  const [brand, setBrand] = useState("");
  const [model, setModel] = useState("");
  const [serialNumber, setSerialNumber] = useState("");
  const [imei, setImei] = useState("");
  const [purchasePrice, setPurchasePrice] = useState<number>(0);
  const [purchaseDate, setPurchaseDate] = useState("");
  const [warrantyExpiry, setWarrantyExpiry] = useState("");
  const [supplier, setSupplier] = useState("");
  const [locationName, setLocationName] = useState("");
  const [departmentName, setDepartmentName] = useState("");
  const [condition, setCondition] = useState<AssetCondition>("good");
  const [status, setStatus] = useState<AssetStatus>("available");
  const [assignedEmployeeId, setAssignedEmployeeId] = useState("");
  const [assignedEmployeeName, setAssignedEmployeeName] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [notes, setNotes] = useState("");
  const [customSpecs, setCustomSpecs] = useState<CustomSpecs>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Sync state on open / edit
  useEffect(() => {
    if (editingAsset) {
      setNameAr(editingAsset.name.ar);
      setNameEn(editingAsset.name.en || "");
      setCustomAssetTag(editingAsset.assetTag);
      setCategoryId(editingAsset.categoryId);
      setBrand(editingAsset.brand);
      setModel(editingAsset.model);
      setSerialNumber(editingAsset.serialNumber || "");
      setImei(editingAsset.imei || "");
      setPurchasePrice(editingAsset.purchasePrice || 0);
      setPurchaseDate(editingAsset.purchaseDate || "");
      setWarrantyExpiry(editingAsset.warrantyExpiry || "");
      setSupplier(editingAsset.supplier || "");
      setLocationName(editingAsset.locationName || "");
      setDepartmentName(editingAsset.departmentName || "");
      setCondition(editingAsset.condition);
      setStatus(editingAsset.status);
      setAssignedEmployeeId(editingAsset.assignedEmployeeId || "");
      setAssignedEmployeeName(editingAsset.assignedEmployeeName || "");
      setImageUrl(editingAsset.imageUrl || "");
      setNotes(editingAsset.notes || "");
      setCustomSpecs(editingAsset.customSpecs || {});
    } else {
      setNameAr("");
      setNameEn("");
      setCustomAssetTag("");
      setCategoryId("laptop");
      setBrand("");
      setModel("");
      setSerialNumber("");
      setImei("");
      setPurchasePrice(0);
      setPurchaseDate(new Date().toISOString().slice(0, 10));
      setWarrantyExpiry("");
      setSupplier("");
      setLocationName("");
      setDepartmentName("");
      setCondition("new");
      setStatus("available");
      setAssignedEmployeeId("");
      setAssignedEmployeeName("");
      setImageUrl("");
      setNotes("");
      setCustomSpecs({});
    }
  }, [editingAsset, open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameAr.trim()) {
      toast.error(lang === "ar" ? "يرجى كتابة اسم الأصل بالعربية" : "Please enter asset name");
      return;
    }

    setIsSubmitting(true);
    try {
      await onSave({
        name: { ar: nameAr.trim(), en: nameEn.trim() || nameAr.trim() },
        customAssetTag: customAssetTag.trim() || undefined,
        categoryId,
        brand: brand.trim(),
        model: model.trim(),
        serialNumber: serialNumber.trim() || undefined,
        imei: imei.trim() || undefined,
        purchasePrice: Number(purchasePrice || 0),
        purchaseDate: purchaseDate || undefined,
        warrantyExpiry: warrantyExpiry || undefined,
        supplier: supplier.trim() || undefined,
        locationName: locationName.trim() || undefined,
        departmentName: departmentName.trim() || undefined,
        condition,
        status,
        assignedEmployeeId: status === "assigned" ? assignedEmployeeId || undefined : undefined,
        assignedEmployeeName: status === "assigned" ? assignedEmployeeName || undefined : undefined,
        imageUrl: imageUrl.trim() || undefined,
        notes: notes.trim() || undefined,
        customSpecs,
      });
      onOpenChange(false);
    } catch (err) {
      console.error(err);
      toast.error(lang === "ar" ? "حدث خطأ أثناء حفظ الأصل" : "Failed to save asset");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto p-0 rounded-2xl border border-border shadow-2xl">
        <form onSubmit={handleSubmit}>
          {/* Header */}
          <div className="p-4 sm:p-5 bg-gradient-to-r from-indigo-500/10 via-primary/10 to-background border-b border-border/70 sticky top-0 bg-background/95 backdrop-blur-md z-10">
            <DialogHeader>
              <DialogTitle className="text-base font-black text-foreground flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <span>{editingAsset ? "✏️" : "✨"}</span>
                  <span>
                    {editingAsset
                      ? pick(`تعديل الأصل (${editingAsset.assetTag})`, `Edit Asset (${editingAsset.assetTag})`)
                      : pick("تسجيل وإضافة أصل جديد للشركة", "Register New Company Asset")}
                  </span>
                </span>
                {editingAsset && (
                  <span className="text-xs font-mono font-bold px-2.5 py-0.5 rounded-lg bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300 border border-indigo-200">
                    {editingAsset.assetTag}
                  </span>
                )}
              </DialogTitle>
            </DialogHeader>
            <p className="text-xs text-muted-foreground mt-1">
              {pick(
                "أدخل كافة تفاصيل الجهاز والمواصفات الفنية، الضمان، المورد، وحالة العهدة للمزامنة مع قاعدة البيانات.",
                "Fill in all technical specifications, warranty, vendor, and custody assignment details."
              )}
            </p>
          </div>

          <div className="p-4 sm:p-6 space-y-4 text-xs">
            {/* Category Select Pills */}
            <div>
              <label className="block text-xs font-bold text-foreground mb-1.5 flex items-center justify-between">
                <span>{pick("تصنيف الأصل الرئيسي *", "Asset Category *")}</span>
                <span className="text-[10px] text-muted-foreground">
                  {pick("المواصفات الفنية تتغير ديناميكياً حسب التصنيف", "Specs update dynamically per category")}
                </span>
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2">
                {ASSET_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoryId(cat.id)}
                    className={cn(
                      "p-2 rounded-xl border text-start flex items-center gap-2 transition-all cursor-pointer",
                      categoryId === cat.id
                        ? "bg-indigo-600 text-white border-indigo-600 font-black shadow-xs scale-102"
                        : "bg-background border-border text-muted-foreground hover:bg-secondary hover:text-foreground"
                    )}
                  >
                    <span className="text-base">{cat.icon}</span>
                    <span className="truncate text-[11px]">{pick(cat.name.ar, cat.name.en)}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Asset Tag & Names */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-bold text-foreground mb-1">
                  {pick("كود الأصل (ID Tag)", "Asset ID / Tag")}
                </label>
                <input
                  type="text"
                  value={customAssetTag}
                  onChange={(e) => setCustomAssetTag(e.target.value)}
                  placeholder={editingAsset ? editingAsset.assetTag : pick("تلقائي (مثل AST-1001)", "Auto (e.g. AST-1001)")}
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono font-bold"
                />
              </div>
              <div>
                <label className="block font-bold text-foreground mb-1">
                  {pick("اسم الأصل (عربي) *", "Asset Name (Arabic) *")}
                </label>
                <input
                  type="text"
                  required
                  value={nameAr}
                  onChange={(e) => setNameAr(e.target.value)}
                  placeholder="مثال: لابتوب ديل لاتيتيود 5540"
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background focus:outline-none focus:ring-1 focus:ring-indigo-500 font-bold"
                />
              </div>
              <div>
                <label className="block font-bold text-foreground mb-1">
                  {pick("اسم الأصل (English)", "Asset Name (English)")}
                </label>
                <input
                  type="text"
                  value={nameEn}
                  onChange={(e) => setNameEn(e.target.value)}
                  placeholder="e.g. Dell Latitude 5540 Laptop"
                  dir="ltr"
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background focus:outline-none focus:ring-1 focus:ring-indigo-500 font-medium"
                />
              </div>
            </div>

            {/* Brand, Model, Serial Number, IMEI */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
              <div>
                <label className="block font-bold text-foreground mb-1">
                  {pick("الماركة / المصنع", "Brand")}
                </label>
                <input
                  type="text"
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  placeholder="Dell, HP, Apple, Epson..."
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background focus:outline-none focus:ring-1 focus:ring-indigo-500 font-medium"
                />
              </div>
              <div>
                <label className="block font-bold text-foreground mb-1">
                  {pick("الموديل / الطراز", "Model")}
                </label>
                <input
                  type="text"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  placeholder="Latitude 5540, TM-T88VI..."
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background focus:outline-none focus:ring-1 focus:ring-indigo-500 font-medium"
                />
              </div>
              <div>
                <label className="block font-bold text-foreground mb-1">
                  {pick("الرقم التسلسلي S/N", "Serial Number")}
                </label>
                <input
                  type="text"
                  value={serialNumber}
                  onChange={(e) => setSerialNumber(e.target.value)}
                  placeholder="DL5540-9K3B7"
                  dir="ltr"
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono"
                />
              </div>
              <div>
                <label className="block font-bold text-foreground mb-1">
                  {pick("معرف IMEI / ICCID", "IMEI / ICCID")}
                </label>
                <input
                  type="text"
                  value={imei}
                  onChange={(e) => setImei(e.target.value)}
                  placeholder="356781234567890"
                  dir="ltr"
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono"
                />
              </div>
            </div>

            {/* Dynamic Category Specifications Box */}
            <div className="rounded-2xl border border-indigo-500/30 bg-gradient-to-r from-indigo-500/5 via-indigo-500/10 to-transparent p-4 space-y-3">
              <h4 className="font-black text-indigo-700 dark:text-indigo-300 text-xs flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <span>⚙️</span>
                  <span>
                    {pick(
                      `المواصفات الفنية التفصيلية — تصنيف (${ASSET_CATEGORIES.find((c) => c.id === categoryId)?.name.ar || categoryId})`,
                      `Technical Specifications — (${ASSET_CATEGORIES.find((c) => c.id === categoryId)?.name.en || categoryId})`
                    )}
                  </span>
                </span>
                <span className="text-[10px] text-indigo-600 font-mono">Dynamic Fields</span>
              </h4>

              {/* PC & Laptop: CPU, RAM, Storage, OS, Graphics */}
              {(categoryId === "pc_desktop" || categoryId === "laptop") && (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-foreground mb-0.5">المعالج (CPU)</label>
                    <input
                      type="text"
                      placeholder="e.g. Intel Core i7-1365U"
                      value={customSpecs.cpu || ""}
                      onChange={(e) => setCustomSpecs({ ...customSpecs, cpu: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-background text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-foreground mb-0.5">الذاكرة (RAM)</label>
                    <input
                      type="text"
                      placeholder="e.g. 16 GB DDR5"
                      value={customSpecs.ram || ""}
                      onChange={(e) => setCustomSpecs({ ...customSpecs, ram: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-background text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-foreground mb-0.5">سعة التخزين (SSD/HDD)</label>
                    <input
                      type="text"
                      placeholder="e.g. 512 GB NVMe SSD"
                      value={customSpecs.storage || ""}
                      onChange={(e) => setCustomSpecs({ ...customSpecs, storage: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-background text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-foreground mb-0.5">نظام التشغيل (OS)</label>
                    <input
                      type="text"
                      placeholder="Windows 11 Pro 64-bit"
                      value={customSpecs.os || ""}
                      onChange={(e) => setCustomSpecs({ ...customSpecs, os: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-background text-xs font-mono"
                    />
                  </div>
                </div>
              )}

              {/* Mobile & Tablet: Phone number, Storage, Color */}
              {(categoryId === "mobile_phone" || categoryId === "tablet") && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-foreground mb-0.5">رقم الهاتف المرتبط</label>
                    <input
                      type="text"
                      placeholder="010xxxxxxxx"
                      value={customSpecs.phoneNumber || ""}
                      onChange={(e) => setCustomSpecs({ ...customSpecs, phoneNumber: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-background text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-foreground mb-0.5">سعة التخزين</label>
                    <input
                      type="text"
                      placeholder="256 GB"
                      value={customSpecs.storage || ""}
                      onChange={(e) => setCustomSpecs({ ...customSpecs, storage: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-background text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-foreground mb-0.5">اللون والمظهر</label>
                    <input
                      type="text"
                      placeholder="Black / Titanium"
                      value={customSpecs.color || ""}
                      onChange={(e) => setCustomSpecs({ ...customSpecs, color: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-background text-xs"
                    />
                  </div>
                </div>
              )}

              {/* SIM Card: Carrier, Phone, ICCID, Package */}
              {categoryId === "sim_card" && (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-foreground mb-0.5">الشركة المزودة (Carrier)</label>
                    <input
                      type="text"
                      placeholder="Vodafone, Orange, WE, Etisalat"
                      value={customSpecs.carrier || ""}
                      onChange={(e) => setCustomSpecs({ ...customSpecs, carrier: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-background text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-foreground mb-0.5">رقم خط الشريحة</label>
                    <input
                      type="text"
                      placeholder="010xxxxxxxx"
                      value={customSpecs.phoneNumber || ""}
                      onChange={(e) => setCustomSpecs({ ...customSpecs, phoneNumber: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-background text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-foreground mb-0.5">كود الشريحة (ICCID)</label>
                    <input
                      type="text"
                      placeholder="8920023412345678901"
                      value={customSpecs.iccid || ""}
                      onChange={(e) => setCustomSpecs({ ...customSpecs, iccid: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-background text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-foreground mb-0.5">نوع الباقة الشهرية</label>
                    <input
                      type="text"
                      placeholder="باقة أعمال 50 جيجا"
                      value={customSpecs.packagePlan || ""}
                      onChange={(e) => setCustomSpecs({ ...customSpecs, packagePlan: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-background text-xs"
                    />
                  </div>
                </div>
              )}

              {/* Printer / Scanner: IP, Cartridge */}
              {categoryId === "printer_scanner" && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-foreground mb-0.5">عنوان الشبكة (IP Address)</label>
                    <input
                      type="text"
                      placeholder="192.168.1.150"
                      value={customSpecs.ipAddress || ""}
                      onChange={(e) => setCustomSpecs({ ...customSpecs, ipAddress: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-background text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-foreground mb-0.5">موديل الحبر أو الورق (Cartridge)</label>
                    <input
                      type="text"
                      placeholder="HP 58A / ورق حراري 80 مم"
                      value={customSpecs.cartridgeType || ""}
                      onChange={(e) => setCustomSpecs({ ...customSpecs, cartridgeType: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-background text-xs"
                    />
                  </div>
                </div>
              )}

              {/* Network Router & Server */}
              {(categoryId === "network_router" || categoryId === "server") && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-foreground mb-0.5">عنوان الشبكة (IP Address)</label>
                    <input
                      type="text"
                      placeholder="192.168.1.1"
                      value={customSpecs.ipAddress || ""}
                      onChange={(e) => setCustomSpecs({ ...customSpecs, ipAddress: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-background text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-foreground mb-0.5">عنوان الماك (MAC) أو الدور</label>
                    <input
                      type="text"
                      placeholder="00:1B:44:11:3A:B7 / Database Server"
                      value={customSpecs.macAddress || customSpecs.serverRole || ""}
                      onChange={(e) => setCustomSpecs({ ...customSpecs, macAddress: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-background text-xs font-mono"
                    />
                  </div>
                </div>
              )}

              {/* Monitor */}
              {categoryId === "monitor" && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-foreground mb-0.5">دقة العرض (Resolution)</label>
                    <input
                      type="text"
                      placeholder="2560 x 1440 QHD 2K"
                      value={customSpecs.resolution || ""}
                      onChange={(e) => setCustomSpecs({ ...customSpecs, resolution: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-background text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-foreground mb-0.5">معدل التحديث (Refresh Rate)</label>
                    <input
                      type="text"
                      placeholder="75Hz IPS"
                      value={customSpecs.refreshRate || ""}
                      onChange={(e) => setCustomSpecs({ ...customSpecs, refreshRate: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-background text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-foreground mb-0.5">المنافذ (Ports)</label>
                    <input
                      type="text"
                      placeholder="HDMI, DP, USB-C"
                      value={customSpecs.ports || ""}
                      onChange={(e) => setCustomSpecs({ ...customSpecs, ports: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-background text-xs"
                    />
                  </div>
                </div>
              )}

              {/* Other Accessories */}
              {categoryId !== "pc_desktop" &&
                categoryId !== "laptop" &&
                categoryId !== "mobile_phone" &&
                categoryId !== "tablet" &&
                categoryId !== "sim_card" &&
                categoryId !== "printer_scanner" &&
                categoryId !== "network_router" &&
                categoryId !== "server" &&
                categoryId !== "monitor" && (
                  <div>
                    <label className="block text-[11px] font-bold text-foreground mb-0.5">المواصفات الفنية المرفقة</label>
                    <input
                      type="text"
                      placeholder="الحجم، السعة، الملحقات الإضافية..."
                      value={customSpecs.notes || ""}
                      onChange={(e) => setCustomSpecs({ ...customSpecs, notes: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-background text-xs"
                    />
                  </div>
                )}
            </div>

            {/* Financial & Warranty Details */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-bold text-foreground mb-1">
                  {pick("سعر الشراء (ج.م) *", "Purchase Price (EGP) *")}
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={purchasePrice || ""}
                  onChange={(e) => setPurchasePrice(Number(e.target.value))}
                  placeholder="0.00"
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono font-bold"
                />
              </div>

              <div>
                <label className="block font-bold text-foreground mb-1">
                  {pick("تاريخ الشراء", "Purchase Date")}
                </label>
                <input
                  type="date"
                  value={purchaseDate}
                  onChange={(e) => setPurchaseDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono text-xs"
                />
              </div>

              <div>
                <label className="block font-bold text-foreground mb-1">
                  {pick("تاريخ انتهاء الضمان", "Warranty Expiry Date")}
                </label>
                <input
                  type="date"
                  value={warrantyExpiry}
                  onChange={(e) => setWarrantyExpiry(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono text-xs"
                />
              </div>
            </div>

            {/* Location & Department with Auto-suggestions */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-foreground mb-1">
                  {pick("المقر / الفرع / المستودع", "Location / Branch")}
                </label>
                <input
                  type="text"
                  list="locations-datalist"
                  value={locationName}
                  onChange={(e) => setLocationName(e.target.value)}
                  placeholder="اختر أو اكتب الموقع (المقر الرئيسي، فرع الكوربة...)"
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background focus:outline-none focus:ring-1 focus:ring-indigo-500 font-medium"
                />
                <datalist id="locations-datalist">
                  {locations.map((loc: any, i: number) => (
                    <option key={i} value={loc.name?.ar || loc.name || loc.branchNameAr} />
                  ))}
                  <option value="المقر الرئيسي — القاهرة" />
                  <option value="فرع الكوربة — مصر الجديدة" />
                  <option value="فرع عباس العقاد — مدينة نصر" />
                  <option value="فرع الحلمية" />
                  <option value="فرع حدائق أكتوبر" />
                  <option value="المخزن والمصنع المركزي" />
                  <option value="Storage" />
                </datalist>
              </div>

              <div>
                <label className="block font-bold text-foreground mb-1">
                  {pick("الإدارة / القسم التابع له", "Department")}
                </label>
                <input
                  type="text"
                  list="departments-datalist"
                  value={departmentName}
                  onChange={(e) => setDepartmentName(e.target.value)}
                  placeholder="اختر أو اكتب الإدارة (تقنية المعلومات، المبيعات...)"
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background focus:outline-none focus:ring-1 focus:ring-indigo-500 font-medium"
                />
                <datalist id="departments-datalist">
                  {departments.map((dept: any, i: number) => (
                    <option key={i} value={dept.name?.ar || dept.name} />
                  ))}
                  <option value="IT" />
                  <option value="Operations" />
                  <option value="Sales" />
                  <option value="HR" />
                  <option value="Finance" />
                  <option value="الإدارة العامة" />
                  <option value="الحركة والأسطول" />
                </datalist>
              </div>
            </div>

            {/* Condition & Status */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-foreground mb-1">
                  {pick("الحالة الفنية للأصل", "Asset Condition")}
                </label>
                <select
                  value={condition}
                  onChange={(e) => setCondition(e.target.value as AssetCondition)}
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background focus:outline-none focus:ring-1 focus:ring-indigo-500 font-bold cursor-pointer"
                >
                  {ASSET_CONDITIONS.map((c) => (
                    <option key={c.id} value={c.id}>
                      {pick(c.name.ar, c.name.en)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-foreground mb-1">
                  {pick("حالة الأصل الحالية", "Asset Status")}
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as AssetStatus)}
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background focus:outline-none focus:ring-1 focus:ring-indigo-500 font-bold cursor-pointer"
                >
                  {ASSET_STATUSES.map((s) => (
                    <option key={s.id} value={s.id}>
                      {pick(s.name.ar, s.name.en)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* If Status is Assigned, select Employee */}
            {status === "assigned" && (
              <div className="p-3.5 rounded-2xl border border-blue-500/30 bg-blue-500/5 space-y-2 animate-in fade-in">
                <label className="block font-black text-blue-700 dark:text-blue-300 text-xs flex items-center gap-1.5">
                  <UserCheck className="size-4" />
                  <span>{pick("الموظف المستلم للعهدة *", "Assigned Custody Employee *")}</span>
                </label>
                <select
                  value={assignedEmployeeId}
                  onChange={(e) => {
                    const empId = e.target.value;
                    setAssignedEmployeeId(empId);
                    const emp = employees.find((x: any) => x.id === empId);
                    if (emp) {
                      const name = emp.name?.ar || emp.name || emp.fullName || "";
                      setAssignedEmployeeName(name);
                      if (emp.department && !departmentName) {
                        setDepartmentName(emp.department?.ar || emp.department || "");
                      }
                    }
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background focus:outline-none focus:ring-1 focus:ring-blue-500 font-bold cursor-pointer text-xs"
                >
                  <option value="">{pick("-- اختر الموظف المستلم --", "-- Select Assigned Employee --")}</option>
                  {employees.map((emp: any) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.name?.ar || emp.name || emp.fullName} — ({emp.position?.ar || emp.position || "موظف"})
                    </option>
                  ))}
                  {assignedEmployeeName && !employees.some((e: any) => e.id === assignedEmployeeId) && (
                    <option value={assignedEmployeeId || "custom"}>
                      {assignedEmployeeName} (حالي)
                    </option>
                  )}
                </select>
              </div>
            )}

            {/* Supplier & Image URL */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-foreground mb-1">
                  {pick("المورد / جهة الشراء", "Supplier / Vendor")}
                </label>
                <input
                  type="text"
                  value={supplier}
                  onChange={(e) => setSupplier(e.target.value)}
                  placeholder="راية للتوزيع، تريد لاين، مترو..."
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block font-bold text-foreground mb-1">
                  {pick("رابط صورة الأصل (Image URL)", "Asset Image URL")}
                </label>
                <input
                  type="url"
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  placeholder="https://..."
                  dir="ltr"
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>
            </div>

            {/* Notes */}
            <div>
              <label className="block font-bold text-foreground mb-1">
                {pick("ملاحظات إضافية وتفاصيل المشتملات", "Notes & Accessories")}
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="الملحقات المرفقة، حالة الضمان، الشاحن، الكابلات، الشنطة..."
                className="w-full px-3 py-2 rounded-xl border border-border bg-background focus:outline-none focus:ring-1 focus:ring-indigo-500 resize-none font-medium"
              />
            </div>
          </div>

          {/* Footer Actions */}
          <div className="p-4 bg-muted/30 border-t border-border flex items-center justify-end gap-2 sticky bottom-0 bg-background/95 backdrop-blur-md">
            <Btn
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              className="text-xs font-bold rounded-xl cursor-pointer"
              disabled={isSubmitting}
            >
              {pick("إلغاء", "Cancel")}
            </Btn>
            <Btn
              type="submit"
              variant="solid"
              size="sm"
              disabled={isSubmitting}
              className="text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white gap-1.5 px-5 rounded-xl cursor-pointer shadow-md"
            >
              <Check className="size-3.5" />
              <span>
                {isSubmitting
                  ? pick("جاري الحفظ...", "Saving...")
                  : editingAsset
                  ? pick("حفظ التعديلات", "Save Changes")
                  : pick("تسجيل الأصل", "Create Asset")}
              </span>
            </Btn>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
// =============================================================================
// SUB-COMPONENT: ASSIGN ASSET MODAL (تسليم العهدة لموظف)
// =============================================================================

function AssignAssetModal({
  open,
  onOpenChange,
  asset,
  employees,
  onAssign,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  asset: AssetRecord | null;
  employees: any[];
  onAssign: (params: any) => Promise<void>;
}) {
  const { lang, pick } = useI18n();

  const [selectedEmpId, setSelectedEmpId] = useState("");
  const [customEmpName, setCustomEmpName] = useState("");
  const [department, setDepartment] = useState("");
  const [expectedReturnDate, setExpectedReturnDate] = useState("");
  const [condition, setCondition] = useState<AssetCondition>("good");
  const [handoverNotes, setHandoverNotes] = useState("");

  useEffect(() => {
    if (asset) {
      setCondition(asset.condition || "good");
      setDepartment(asset.departmentName || "");
      setSelectedEmpId("");
      setCustomEmpName("");
      setExpectedReturnDate("");
      setHandoverNotes("");
    }
  }, [asset, open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!asset) return;

    let finalEmpName = customEmpName.trim();
    let finalEmpId: string | undefined = undefined;

    if (selectedEmpId) {
      const emp = employees.find((e) => e.id === selectedEmpId);
      if (emp) {
        finalEmpName = emp.name.ar || emp.name.en;
        finalEmpId = emp.id;
      }
    }

    if (!finalEmpName) {
      toast.error(lang === "ar" ? "يرجى تحديد أو كتابة اسم الموظف المستلم" : "Please select or type employee name");
      return;
    }

    await onAssign({
      assetId: asset.id,
      employeeId: finalEmpId,
      employeeName: finalEmpName,
      department: department.trim() || undefined,
      expectedReturnDate: expectedReturnDate || undefined,
      condition,
      handoverNotes: handoverNotes.trim() || undefined,
    });
  };

  if (!asset) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg p-0 rounded-2xl border border-border">
        <form onSubmit={handleSubmit}>
          <div className="p-4 sm:p-5 bg-gradient-to-r from-blue-500/10 via-background to-background border-b border-border/60">
            <DialogHeader>
              <DialogTitle className="text-base font-black text-foreground flex items-center gap-2">
                <span>🤝</span>
                <span>{pick("تسليم عهدة أصل لموظف", "Assign Asset to Employee")}</span>
              </DialogTitle>
            </DialogHeader>
            <p className="text-xs text-muted-foreground mt-1">
              {pick(
                `تسجيل إقرار تسليم الأصل: ${asset.name.ar} (${asset.assetTag}) في عهدة الموظف رسمياً.`,
                `Handover asset ${asset.assetTag} to employee custody.`
              )}
            </p>
          </div>

          <div className="p-4 sm:p-5 space-y-3.5 text-xs">
            {/* Asset Quick Summary Card */}
            <div className="p-3 rounded-xl bg-secondary/60 border border-border flex items-center justify-between">
              <div>
                <div className="font-mono font-bold text-xs text-primary">{asset.assetTag}</div>
                <div className="font-bold text-foreground">{asset.name.ar}</div>
                <div className="text-[10px] text-muted-foreground">
                  {asset.brand} {asset.model} • S/N: {asset.serialNumber || "N/A"}
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                {pick("متاح للتسليم", "Available")}
              </span>
            </div>

            {/* Select Employee */}
            <div>
              <label className="block font-bold text-foreground mb-1">
                {pick("اختر الموظف المستلم (من قاعدة بيانات HR) *", "Select Employee (from HR) *")}
              </label>
              <select
                value={selectedEmpId}
                onChange={(e) => {
                  const id = e.target.value;
                  setSelectedEmpId(id);
                  const emp = employees.find((emp) => emp.id === id);
                  if (emp) {
                    setDepartment(emp.departmentName?.ar || emp.departmentName || "");
                    setCustomEmpName(emp.name.ar);
                  }
                }}
                className="w-full px-3 py-2 rounded-xl border border-border bg-background focus:outline-none focus:ring-1 focus:ring-primary font-bold cursor-pointer"
              >
                <option value="">{pick("-- اختر موظفاً من قائمة موظفي الشركة --", "-- Select Employee --")}</option>
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.name.ar} ({emp.code}) — {emp.positionName?.ar || emp.departmentName?.ar || ""}
                  </option>
                ))}
              </select>
            </div>

            {/* Or Type Custom Employee Name */}
            <div>
              <label className="block font-bold text-foreground mb-1">
                {pick("أو اسم الموظف يدوياً (في حال تعذر الاختيار):", "Or Employee Name manually:")}
              </label>
              <input
                type="text"
                value={customEmpName}
                onChange={(e) => setCustomEmpName(e.target.value)}
                placeholder="اسم الموظف المستلم رباعياً..."
                className="w-full px-3 py-2 rounded-xl border border-border bg-background focus:outline-none focus:ring-1 focus:ring-primary font-medium"
              />
            </div>

            {/* Department & Expected Return Date */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-foreground mb-1">
                  {pick("القسم / الإدارة", "Department")}
                </label>
                <input
                  type="text"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  placeholder="المبيعات، التشغيل، IT..."
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>

              <div>
                <label className="block font-bold text-foreground mb-1">
                  {pick("تاريخ الاسترجاع المتوقع (اختياري)", "Expected Return Date")}
                </label>
                <input
                  type="date"
                  value={expectedReturnDate}
                  onChange={(e) => setExpectedReturnDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background focus:outline-none focus:ring-1 focus:ring-primary font-mono text-xs"
                />
              </div>
            </div>

            {/* Condition at Handover */}
            <div>
              <label className="block font-bold text-foreground mb-1">
                {pick("الحالة الفنية عند التسليم", "Condition at Handover")}
              </label>
              <select
                value={condition}
                onChange={(e) => setCondition(e.target.value as AssetCondition)}
                className="w-full px-3 py-2 rounded-xl border border-border bg-background focus:outline-none focus:ring-1 focus:ring-primary font-bold cursor-pointer"
              >
                {ASSET_CONDITIONS.map((c) => (
                  <option key={c.id} value={c.id}>
                    {pick(c.name.ar, c.name.en)}
                  </option>
                ))}
              </select>
            </div>

            {/* Notes */}
            <div>
              <label className="block font-bold text-foreground mb-1">
                {pick("ملاحظات إقرار التسليم (المشتملات والشواحن)", "Handover Notes")}
              </label>
              <textarea
                rows={2}
                value={handoverNotes}
                onChange={(e) => setHandoverNotes(e.target.value)}
                placeholder="تسليم الجهاز مع الشاحن الأصلي، الفأرة، والشنطة بحالة ممتازة..."
                className="w-full px-3 py-2 rounded-xl border border-border bg-background focus:outline-none focus:ring-1 focus:ring-primary resize-none"
              />
            </div>
          </div>

          <div className="p-4 bg-muted/30 border-t border-border flex items-center justify-end gap-2">
            <Btn
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              className="text-xs"
            >
              {pick("إلغاء", "Cancel")}
            </Btn>
            <Btn
              type="submit"
              variant="solid"
              size="sm"
              className="text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white gap-1.5 px-4 cursor-pointer"
            >
              <UserCheck className="size-3.5" />
              <span>{pick("تأكيد التسليم والعهدة", "Confirm Assignment")}</span>
            </Btn>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// =============================================================================
// SUB-COMPONENT: RETURN ASSET MODAL (إقرار استرجاع العهدة للمستودع)
// =============================================================================

function ReturnAssetModal({
  open,
  onOpenChange,
  asset,
  onReturn,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  asset: AssetRecord | null;
  onReturn: (params: any) => Promise<void>;
}) {
  const { pick } = useI18n();

  const [conditionAtReturn, setConditionAtReturn] = useState<AssetCondition>("good");
  const [returnNotes, setReturnNotes] = useState("");

  useEffect(() => {
    if (asset) {
      setConditionAtReturn(asset.condition || "good");
      setReturnNotes("");
    }
  }, [asset, open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!asset) return;

    await onReturn({
      assetId: asset.id,
      conditionAtReturn,
      returnNotes: returnNotes.trim() || undefined,
    });
  };

  if (!asset) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md p-0 rounded-2xl border border-border">
        <form onSubmit={handleSubmit}>
          <div className="p-4 sm:p-5 bg-gradient-to-r from-emerald-500/10 via-background to-background border-b border-border/60">
            <DialogHeader>
              <DialogTitle className="text-base font-black text-foreground flex items-center gap-2">
                <span>📥</span>
                <span>{pick("استرجاع الأصل للمستودع وإخلاء العهدة", "Return Asset to Inventory")}</span>
              </DialogTitle>
            </DialogHeader>
            <p className="text-xs text-muted-foreground mt-1">
              {pick(
                `تسجيل فحص واستلام الأصل من الموظف: ${asset.assignedEmployeeName || "-"} وإعادته لرصيد المستودع.`,
                `Return asset from employee to inventory.`
              )}
            </p>
          </div>

          <div className="p-4 sm:p-5 space-y-3.5 text-xs">
            <div className="p-3 rounded-xl bg-secondary/60 border border-border">
              <div className="font-mono font-bold text-xs text-primary">{asset.assetTag}</div>
              <div className="font-bold text-foreground">{asset.name.ar}</div>
              <div className="text-[10px] text-muted-foreground">
                الموظف المسترجع منه: <span className="font-bold text-foreground">{asset.assignedEmployeeName}</span>
              </div>
            </div>

            <div>
              <label className="block font-bold text-foreground mb-1">
                {pick("الحالة الفنية للجهاز عند الاستلام والفحص *", "Condition upon Return *")}
              </label>
              <select
                value={conditionAtReturn}
                onChange={(e) => setConditionAtReturn(e.target.value as AssetCondition)}
                className="w-full px-3 py-2 rounded-xl border border-border bg-background focus:outline-none focus:ring-1 focus:ring-primary font-bold cursor-pointer"
              >
                {ASSET_CONDITIONS.map((c) => (
                  <option key={c.id} value={c.id}>
                    {pick(c.name.ar, c.name.en)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold text-foreground mb-1">
                {pick("ملاحظات الفحص والاستلام (إخلاء الطرف)", "Return & Clearance Notes")}
              </label>
              <textarea
                rows={3}
                value={returnNotes}
                onChange={(e) => setReturnNotes(e.target.value)}
                placeholder="تم فحص الشاشة، لوحة المفاتيح، الشاحن، والجهاز يعمل بكفاءة ودون أي كسور أو تلف..."
                className="w-full px-3 py-2 rounded-xl border border-border bg-background focus:outline-none focus:ring-1 focus:ring-primary resize-none"
              />
            </div>
          </div>

          <div className="p-4 bg-muted/30 border-t border-border flex items-center justify-end gap-2">
            <Btn
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              className="text-xs"
            >
              {pick("إلغاء", "Cancel")}
            </Btn>
            <Btn
              type="submit"
              variant="solid"
              size="sm"
              className="text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5 px-4 cursor-pointer"
            >
              <CheckCircle2 className="size-3.5" />
              <span>{pick("تأكيد الاسترجاع وإخلاء الطرف", "Confirm Return")}</span>
            </Btn>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// =============================================================================
// SUB-COMPONENT: MAINTENANCE MODAL
// =============================================================================

function MaintenanceModal({
  open,
  onOpenChange,
  asset,
  assetsList,
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  asset: AssetRecord | null;
  assetsList: AssetRecord[];
  onSave: (params: any) => Promise<void>;
}) {
  const { lang, pick } = useI18n();

  const [selectedAssetId, setSelectedAssetId] = useState("");
  const [maintenanceType, setMaintenanceType] = useState<MaintenanceType>("repair");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [vendorServiceCenter, setVendorServiceCenter] = useState("");
  const [cost, setCost] = useState<number>(0);
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [status, setStatus] = useState<MaintenanceStatus>("in_progress");
  const [updateAssetStatus, setUpdateAssetStatus] = useState(true);

  useEffect(() => {
    if (asset) {
      setSelectedAssetId(asset.id);
      setTitle(`صيانة لجهاز ${asset.name.ar}`);
    } else {
      setSelectedAssetId(assetsList[0]?.id || "");
      setTitle("");
    }
    setDescription("");
    setVendorServiceCenter("");
    setCost(0);
    setStartDate(new Date().toISOString().slice(0, 10));
    setStatus("in_progress");
    setUpdateAssetStatus(true);
  }, [asset, open, assetsList]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetId = asset ? asset.id : selectedAssetId;
    if (!targetId || !title.trim()) {
      toast.error(lang === "ar" ? "يرجى تحديد الأصل وعنوان الصيانة" : "Please specify asset and title");
      return;
    }

    await onSave({
      assetId: targetId,
      maintenanceType,
      title: title.trim(),
      description: description.trim() || undefined,
      vendorServiceCenter: vendorServiceCenter.trim() || undefined,
      cost: Number(cost || 0),
      startDate,
      status,
      updateAssetStatusToMaintenance: updateAssetStatus,
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md p-0 rounded-2xl border border-border">
        <form onSubmit={handleSubmit}>
          <div className="p-4 sm:p-5 bg-gradient-to-r from-amber-500/10 via-background to-background border-b border-border/60">
            <DialogHeader>
              <DialogTitle className="text-base font-black text-foreground flex items-center gap-2">
                <span>🔧</span>
                <span>{pick("تسجيل أمر صيانة أو إصلاح دوري", "Log Maintenance & Service")}</span>
              </DialogTitle>
            </DialogHeader>
          </div>

          <div className="p-4 sm:p-5 space-y-3.5 text-xs">
            {!asset && (
              <div>
                <label className="block font-bold text-foreground mb-1">
                  {pick("اختر الأصل المطلوب صيانته *", "Select Asset *")}
                </label>
                <select
                  value={selectedAssetId}
                  onChange={(e) => setSelectedAssetId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background focus:outline-none focus:ring-1 focus:ring-primary font-bold cursor-pointer"
                >
                  {assetsList.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.assetTag} — {a.name.ar} ({a.brand})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block font-bold text-foreground mb-1">
                {pick("نوع الصيانة", "Maintenance Type")}
              </label>
              <select
                value={maintenanceType}
                onChange={(e) => setMaintenanceType(e.target.value as MaintenanceType)}
                className="w-full px-3 py-2 rounded-xl border border-border bg-background focus:outline-none focus:ring-1 focus:ring-primary font-bold cursor-pointer"
              >
                <option value="repair">{pick("إصلاح أعطال طارئة (Repair)", "Repair")}</option>
                <option value="preventive">{pick("صيانة وقائية دورية (Preventive)", "Preventive")}</option>
                <option value="upgrade">{pick("ترقية وتطوير قطع (Upgrade)", "Upgrade")}</option>
                <option value="inspection">{pick("فحص فني واختبار (Inspection)", "Inspection")}</option>
              </select>
            </div>

            <div>
              <label className="block font-bold text-foreground mb-1">
                {pick("عنوان الصيانة / العطل *", "Title / Issue Description *")}
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="مثال: تغيير شاشة مكسورة / تنظيف دوري لمراوح السيرفر"
                className="w-full px-3 py-2 rounded-xl border border-border bg-background focus:outline-none focus:ring-1 focus:ring-primary font-medium"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-foreground mb-1">
                  {pick("مركز الخدمة / التوكيل", "Service Center / Vendor")}
                </label>
                <input
                  type="text"
                  value={vendorServiceCenter}
                  onChange={(e) => setVendorServiceCenter(e.target.value)}
                  placeholder="توكيل ديل، فني الدعم الداخلي..."
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>

              <div>
                <label className="block font-bold text-foreground mb-1">
                  {pick("التكلفة التقديرية (ج.م)", "Cost (EGP)")}
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={cost || ""}
                  onChange={(e) => setCost(Number(e.target.value))}
                  placeholder="0"
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background focus:outline-none focus:ring-1 focus:ring-primary font-mono font-bold"
                />
              </div>
            </div>

            <div>
              <label className="block font-bold text-foreground mb-1">
                {pick("تفاصيل العطل والقطع المطلوبة", "Details")}
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="تفاصيل الفحص، قطع الغيار، وملاحظات الاستلام..."
                className="w-full px-3 py-2 rounded-xl border border-border bg-background focus:outline-none focus:ring-1 focus:ring-primary resize-none"
              />
            </div>

            <label className="flex items-center gap-2 p-2.5 rounded-xl border border-border bg-secondary/50 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={updateAssetStatus}
                onChange={(e) => setUpdateAssetStatus(e.target.checked)}
                className="rounded border-border text-primary focus:ring-primary size-4"
              />
              <span className="font-bold text-foreground">
                {pick("تغيير حالة الأصل تلقائياً إلى 'تحت الصيانة'", "Set asset status to 'Under Maintenance'")}
              </span>
            </label>
          </div>

          <div className="p-4 bg-muted/30 border-t border-border flex items-center justify-end gap-2">
            <Btn
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              className="text-xs"
            >
              {pick("إلغاء", "Cancel")}
            </Btn>
            <Btn
              type="submit"
              variant="solid"
              size="sm"
              className="text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white gap-1.5 px-4 cursor-pointer"
            >
              <Wrench className="size-3.5" />
              <span>{pick("تسجيل أمر الصيانة", "Save Record")}</span>
            </Btn>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// =============================================================================
// SUB-COMPONENT: OFFICIAL PRINTABLE HANDOVER RECEIPT (إقرار تسليم عهدة رسمي)
// =============================================================================

function HandoverPrintModal({
  open,
  onOpenChange,
  asset,
  assignment,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  asset: AssetRecord | null;
  assignment?: any;
}) {
  const { lang, pick } = useI18n();
  const printRef = useRef<HTMLDivElement>(null);

  if (!asset) return null;

  const handlePrint = () => {
    window.print();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[92vh] overflow-y-auto p-0 rounded-2xl border border-border">
        <div className="p-4 bg-muted/40 border-b border-border flex items-center justify-between">
          <div className="flex items-center gap-2 font-black text-sm">
            <PrintIcon className="size-4 text-primary" />
            <span>{pick("إقرار استلام وتسليم عهدة أجهزة رسمية", "Official Asset Handover Receipt")}</span>
          </div>

          <div className="flex items-center gap-2">
            <Btn
              type="button"
              variant="solid"
              size="sm"
              onClick={handlePrint}
              className="gap-1.5 text-xs font-black bg-primary hover:bg-primary/90 text-primary-foreground shadow-sm cursor-pointer"
            >
              <PrintIcon className="size-3.5" />
              <span>{pick("طباعة الإقرار فوراً (Print)", "Print Document")}</span>
            </Btn>
            <Btn
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              className="text-xs"
            >
              {pick("إغلاق", "Close")}
            </Btn>
          </div>
        </div>

        {/* Printable Paper Area */}
        <div ref={printRef} className="p-8 bg-white text-slate-900 font-sans space-y-6 select-text print:p-0">
          {/* Header */}
          <div className="border-b-2 border-slate-900 pb-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="size-14 rounded-2xl bg-[#D10056] text-white flex items-center justify-center font-black text-2xl shadow-sm">
                👑
              </div>
              <div>
                <h2 className="text-xl font-black text-slate-950">سلسلة حلويات وزير الحلو ش.م.م</h2>
                <p className="text-xs text-slate-600 font-bold">إدارة تكنولوجيا المعلومات والموارد البشرية — قسم العهد والأصول</p>
              </div>
            </div>

            <div className="text-end font-mono text-xs">
              <div className="font-bold text-slate-900">REF: {asset.assetTag}</div>
              <div className="text-slate-500">
                DATE: {new Date().toLocaleDateString("ar-EG", { year: "numeric", month: "long", day: "numeric" })}
              </div>
            </div>
          </div>

          {/* Title */}
          <div className="text-center py-2 bg-slate-100 rounded-xl border border-slate-300">
            <h3 className="text-base font-black text-slate-900">
              نموذج إقرار استلام عهدة أجهزة ومعدات تقنية (Handover Protocol)
            </h3>
          </div>

          {/* Employee & Receiver Info */}
          <div className="grid grid-cols-2 gap-4 text-xs">
            <div className="p-3 rounded-xl border border-slate-300 bg-slate-50 space-y-1">
              <span className="text-[10px] font-bold text-slate-500 uppercase">بيانات الموظف المستلم (العهدة):</span>
              <div className="font-black text-sm text-slate-900">{asset.assignedEmployeeName || "غير محدد"}</div>
              <div className="text-slate-600">الإدارة / القسم: <span className="font-bold">{asset.departmentName || "-"}</span></div>
              <div className="text-slate-600">المقر / الفرع: <span className="font-bold">{asset.locationName || "-"}</span></div>
            </div>

            <div className="p-3 rounded-xl border border-slate-300 bg-slate-50 space-y-1">
              <span className="text-[10px] font-bold text-slate-500 uppercase">بيانات مسؤول التسليم:</span>
              <div className="font-black text-sm text-slate-900">{assignment?.assignedBy || "أدمين النظام — إدارة الـ IT"}</div>
              <div className="text-slate-600">تاريخ التسليم: <span className="font-bold font-mono">{assignment?.assignedAt?.slice(0, 10) || new Date().toISOString().slice(0, 10)}</span></div>
              <div className="text-slate-600">تاريخ الإرجاع المتوقع: <span className="font-bold font-mono">{assignment?.expectedReturnDate || "حسب مدة العمل"}</span></div>
            </div>
          </div>

          {/* Asset Specs Table */}
          <div className="space-y-2">
            <h4 className="font-bold text-xs text-slate-900">تفاصيل ومواصفات الأصل المسلّم:</h4>
            <table className="w-full text-xs border-collapse border border-slate-300">
              <tbody>
                <tr className="border-b border-slate-300 bg-slate-100 font-bold">
                  <td className="p-2 border-e border-slate-300 w-1/4">كود الأصل (Asset Tag)</td>
                  <td className="p-2 border-e border-slate-300 font-mono font-bold text-slate-900">{asset.assetTag}</td>
                  <td className="p-2 border-e border-slate-300 w-1/4">التصنيف الرئيسي</td>
                  <td className="p-2">{ASSET_CATEGORIES.find((c) => c.id === asset.categoryId)?.name.ar}</td>
                </tr>
                <tr className="border-b border-slate-300">
                  <td className="p-2 border-e border-slate-300 font-bold bg-slate-50">اسم وموديل الجهاز</td>
                  <td className="p-2 border-e border-slate-300">{asset.name.ar} ({asset.brand} {asset.model})</td>
                  <td className="p-2 border-e border-slate-300 font-bold bg-slate-50">الرقم التسلسلي (S/N)</td>
                  <td className="p-2 font-mono">{asset.serialNumber || "-"}</td>
                </tr>
                <tr className="border-b border-slate-300">
                  <td className="p-2 border-e border-slate-300 font-bold bg-slate-50">معرف IMEI أو كود الخط</td>
                  <td className="p-2 border-e border-slate-300 font-mono">{asset.imei || asset.customSpecs?.phoneNumber || "-"}</td>
                  <td className="p-2 border-e border-slate-300 font-bold bg-slate-50">الحالة الفنية عند التسليم</td>
                  <td className="p-2 font-bold text-emerald-700">
                    {ASSET_CONDITIONS.find((c) => c.id === (assignment?.conditionAtAssignment || asset.condition))?.name.ar}
                  </td>
                </tr>
                <tr>
                  <td className="p-2 border-e border-slate-300 font-bold bg-slate-50">المواصفات التقنية والمرفقات</td>
                  <td colSpan={3} className="p-2 text-slate-700 leading-relaxed">
                    {Object.entries(asset.customSpecs || {})
                      .map(([k, v]) => `${k}: ${v}`)
                      .join(" • ") || "لا توجد مواصفات إضافية"}
                    {asset.notes ? ` — ملاحظات: ${asset.notes}` : ""}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Legal Declaration */}
          <div className="p-3.5 rounded-xl border border-slate-300 bg-slate-50 text-[11px] text-slate-800 leading-relaxed space-y-1.5">
            <div className="font-bold text-slate-950">إقرار وتعهد استلام العهدة:</div>
            <p>
              أقر أنا الموقع أدناه بأنني قد تسلمت الجهاز الموضح مواصفاته أعلاه بحالة تشغيلية جيدة وسليمة تماماً بكامل مشتملاته
              وملحقاته، وأتعهد بالمحافظة التامة عليه واستخدامه في أغراض وأعمال الشركة الرسمية فقط، كما أتعهد بإعادته فور طلب الإدارة
              أو عند إخلاء الطرف أو انتهاء علاقة العمل، وأتحمل كامل المسؤولية القانونية والمادية في حال فقدانه أو التسبب في تلفه نتيجة
              الإهمال أو سوء الاستخدام.
            </p>
          </div>

          {/* Signatures */}
          <div className="grid grid-cols-3 gap-6 pt-6 text-center text-xs">
            <div className="space-y-8">
              <div className="font-bold text-slate-900">توقيع الموظف المستلم (العهدة)</div>
              <div className="border-b border-slate-400 w-3/4 mx-auto"></div>
              <div className="text-[10px] text-slate-500">التوقيع / البصمة</div>
            </div>

            <div className="space-y-8">
              <div className="font-bold text-slate-900">مسؤول تكنولوجيا المعلومات (IT)</div>
              <div className="border-b border-slate-400 w-3/4 mx-auto"></div>
              <div className="text-[10px] text-slate-500">الفحص الفني والتسليم</div>
            </div>

            <div className="space-y-8">
              <div className="font-bold text-slate-900">مدير الموارد البشرية والعهد (HR)</div>
              <div className="border-b border-slate-400 w-3/4 mx-auto"></div>
              <div className="text-[10px] text-slate-500">الاعتماد والختم الرسمي</div>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// =============================================================================
// SUB-COMPONENT: ASSET DETAIL MODAL (TECHNICAL DRAWER)
// =============================================================================

function AssetDetailModal({
  open,
  onOpenChange,
  asset,
  assignments,
  maintenanceLogs,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  asset: AssetRecord | null;
  assignments: any[];
  maintenanceLogs: any[];
}) {
  const { lang, money, pick } = useI18n();

  if (!asset) return null;

  const catInfo = ASSET_CATEGORIES.find((c) => c.id === asset.categoryId);
  const statusInfo = ASSET_STATUSES.find((s) => s.id === asset.status);
  const condInfo = ASSET_CONDITIONS.find((c) => c.id === asset.condition);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto p-0 rounded-2xl border border-border">
        {/* Header */}
        <div className="p-5 bg-gradient-to-r from-primary/10 via-secondary/20 to-background border-b border-border/60">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              {asset.imageUrl ? (
                <img
                  src={asset.imageUrl}
                  alt={asset.name.ar}
                  className="size-14 rounded-2xl object-cover border border-border shadow-xs"
                />
              ) : (
                <div className="size-14 rounded-2xl bg-secondary flex items-center justify-center text-2xl border border-border">
                  {catInfo?.icon || "📦"}
                </div>
              )}
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-black text-sm text-primary bg-primary/10 px-2 py-0.5 rounded-lg border border-primary/20">
                    {asset.assetTag}
                  </span>
                  <span className={cn("px-2.5 py-0.5 rounded-full text-[10px] font-bold border", statusInfo?.badgeClass)}>
                    {statusInfo ? pick(statusInfo.name.ar, statusInfo.name.en) : asset.status}
                  </span>
                </div>
                <h3 className="text-base font-black text-foreground mt-1">{pick(asset.name.ar, asset.name.en)}</h3>
                <p className="text-xs text-muted-foreground">{asset.brand} {asset.model}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="p-5 space-y-4 text-xs">
          {/* Quick Info Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            <div className="p-2.5 rounded-xl bg-secondary/50 border border-border space-y-0.5">
              <span className="text-[10px] text-muted-foreground font-bold">الرقم التسلسلي</span>
              <div className="font-mono font-bold text-foreground truncate">{asset.serialNumber || "-"}</div>
            </div>

            <div className="p-2.5 rounded-xl bg-secondary/50 border border-border space-y-0.5">
              <span className="text-[10px] text-muted-foreground font-bold">الحالة الفنية</span>
              <div className="font-bold text-foreground">{condInfo?.name.ar}</div>
            </div>

            <div className="p-2.5 rounded-xl bg-secondary/50 border border-border space-y-0.5">
              <span className="text-[10px] text-muted-foreground font-bold">سعر الشراء</span>
              <div className="font-mono font-bold text-foreground">{money(asset.purchasePrice)}</div>
            </div>

            <div className="p-2.5 rounded-xl bg-secondary/50 border border-border space-y-0.5">
              <span className="text-[10px] text-muted-foreground font-bold">المقر / الفرع</span>
              <div className="font-bold text-foreground truncate">{asset.locationName || "-"}</div>
            </div>

            <div className="p-2.5 rounded-xl bg-secondary/50 border border-border space-y-0.5">
              <span className="text-[10px] text-muted-foreground font-bold">انتهاء الضمان</span>
              <div className="font-mono font-bold text-foreground">{asset.warrantyExpiry || "-"}</div>
            </div>

            <div className="p-2.5 rounded-xl bg-secondary/50 border border-border space-y-0.5">
              <span className="text-[10px] text-muted-foreground font-bold">المورد</span>
              <div className="font-bold text-foreground truncate">{asset.supplier || "-"}</div>
            </div>
          </div>

          {/* Current Custody Card */}
          <div className="p-3.5 rounded-xl border border-blue-500/30 bg-blue-500/5 space-y-1.5">
            <div className="flex items-center justify-between text-xs font-bold text-blue-700 dark:text-blue-300">
              <span className="flex items-center gap-1.5">
                <span>👤</span>
                <span>حالة العهدة الحالية:</span>
              </span>
              <span className="font-mono text-[10px]">
                {asset.status === "assigned" ? "في عهدة نشطة" : "متاح بالمخزن"}
              </span>
            </div>

            {asset.status === "assigned" && asset.assignedEmployeeName ? (
              <div className="text-xs">
                <div className="font-black text-foreground">{asset.assignedEmployeeName}</div>
                <div className="text-[10px] text-muted-foreground">
                  القسم: {asset.departmentName || "-"} • تاريخ التسليم: {asset.assignedAt?.slice(0, 10)}
                </div>
              </div>
            ) : (
              <div className="text-[11px] text-muted-foreground">
                الجهاز متاح حالياً في رصيد المستودع وغير مسند لأي موظف.
              </div>
            )}
          </div>

          {/* Custom Specifications */}
          {Object.keys(asset.customSpecs || {}).length > 0 && (
            <div className="space-y-1.5">
              <h4 className="font-bold text-xs text-foreground flex items-center gap-1.5">
                <span>⚙️</span>
                <span>المواصفات الفنية التفصيلية:</span>
              </h4>
              <div className="p-3 rounded-xl bg-secondary/40 border border-border divide-y divide-border/60">
                {Object.entries(asset.customSpecs).map(([key, val]) => (
                  <div key={key} className="py-1.5 flex items-center justify-between text-xs first:pt-0 last:pb-0">
                    <span className="text-muted-foreground font-mono text-[11px]">{key}:</span>
                    <span className="font-mono font-bold text-foreground text-end">{String(val)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Custody History */}
          {assignments.length > 0 && (
            <div className="space-y-1.5">
              <h4 className="font-bold text-xs text-foreground flex items-center gap-1.5">
                <span>📜</span>
                <span>سجل العهد والمستلمين السابقين:</span>
              </h4>
              <div className="space-y-1.5 max-h-36 overflow-y-auto">
                {assignments.map((asg) => (
                  <div key={asg.id} className="p-2.5 rounded-lg border border-border bg-background text-[11px] flex items-center justify-between">
                    <div>
                      <div className="font-bold text-foreground">{asg.employeeName}</div>
                      <div className="text-[10px] text-muted-foreground">{asg.department || "القسم"} • استلام: {asg.assignedAt?.slice(0, 10)}</div>
                    </div>
                    <span className={cn("px-2 py-0.5 rounded-full text-[9px] font-bold border", asg.status === "active" ? "bg-blue-500/10 text-blue-700 border-blue-500/20" : "bg-secondary text-muted-foreground")}>
                      {asg.status === "active" ? "عهدة نشطة" : "تم الاسترجاع"}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="p-4 bg-muted/30 border-t border-border flex justify-end">
          <Btn
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            className="text-xs"
          >
            {pick("إغلاق", "Close")}
          </Btn>
        </div>
      </DialogContent>
    </Dialog>
  );
}
