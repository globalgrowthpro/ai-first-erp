import { useState, useMemo, useRef } from "react";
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

type TabView = "all" | "dashboard" | "maintenance" | "history";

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
  const [activeTab, setActiveTab] = useState<TabView>("all");

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [selectedStatus, setSelectedStatus] = useState<string>("all");
  const [selectedCondition, setSelectedCondition] = useState<string>("all");
  const [selectedDepartment, setSelectedDepartment] = useState<string>("all");
  const [selectedWarranty, setSelectedWarranty] = useState<string>("all"); // 'all' | 'valid' | 'expiring' | 'expired'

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
      expiringWarrantyCount,
      expiredWarrantyCount,
    };
  }, [assets]);

  // Export to Excel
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

  return (
    <div className="space-y-6">
      {/* ── Page Header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <div className="size-11 rounded-2xl bg-gradient-to-br from-indigo-500 to-primary text-white flex items-center justify-center font-black text-xl shadow-md shrink-0">
              💻
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-black text-foreground tracking-tight">
                  {pick("إدارة ومتابعة أصول الشركة (Assets Management)", "Company Assets Management")}
                </h1>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary/10 text-primary border border-primary/20">
                  {n(assets.length)} {pick("أصل مسجل", "Assets")}
                </span>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                {pick(
                  "تسجيل، جرد، تتبع عهد الموظفين، صيانة المعدات وأجهزة تكنولوجيا المعلومات وشبكات الفروع",
                  "Register, audit, employee custody, hardware maintenance and IT infrastructure tracking"
                )}
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap self-start sm:self-auto">
          <Btn
            variant="solid"
            size="sm"
            onClick={() => {
              setEditingAsset(null);
              setIsAddEditOpen(true);
            }}
            className="gap-1.5 text-xs font-black shadow-sm bg-primary hover:bg-primary/90 text-primary-foreground cursor-pointer"
          >
            <Plus className="size-3.5" />
            <span>{pick("+ تسجيل أصل جديد", "+ Register New Asset")}</span>
          </Btn>

          <Btn
            variant="outline"
            size="sm"
            onClick={handleExportExcel}
            className="gap-1.5 text-xs font-bold border-border hover:bg-secondary cursor-pointer shadow-2xs"
          >
            <FileSpreadsheet className="size-3.5 text-emerald-600" />
            <span>{pick("تصدير Excel", "Export Excel")}</span>
          </Btn>

          <Btn
            variant="outline"
            size="sm"
            onClick={() => {
              refreshAssets();
              toast.success(lang === "ar" ? "جاري تحديث بيانات الأصول..." : "Refreshing assets...");
            }}
            className="gap-1.5 text-xs font-bold border-border hover:bg-secondary cursor-pointer shadow-2xs text-muted-foreground hover:text-foreground"
            title={pick("تحديث ومزامنة البيانات", "Sync data")}
          >
            <RotateCcw className="size-3.5" />
            <span className="hidden md:inline">{pick("مزامنة", "Sync")}</span>
          </Btn>
        </div>
      </div>

      {/* ── KPI Summary Cards Strip ── */}
      <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-6">
        {/* Total Assets */}
        <div className="surface-panel rounded-2xl p-3.5 shadow-2xs border border-border/70 space-y-1">
          <div className="flex items-center justify-between text-muted-foreground text-[11px] font-bold">
            <span>{pick("إجمالي الأصول", "Total Assets")}</span>
            <span className="text-xs">📦</span>
          </div>
          <div className="text-xl font-mono font-black text-foreground">
            {n(kpis.totalCount)}
          </div>
          <div className="text-[10px] text-muted-foreground truncate">
            {money(kpis.totalValuation)} {pick("قيمة دفترية", "Book Value")}
          </div>
        </div>

        {/* Available in Stock */}
        <div className="surface-panel rounded-2xl p-3.5 shadow-2xs border border-border/70 space-y-1">
          <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400 text-[11px] font-bold">
            <span>{pick("متاح بالمخزن", "Available Stock")}</span>
            <span className="size-2 rounded-full bg-emerald-500"></span>
          </div>
          <div className="text-xl font-mono font-black text-emerald-600 dark:text-emerald-400">
            {n(kpis.availableCount)}
          </div>
          <div className="text-[10px] text-muted-foreground truncate">
            {Math.round((kpis.availableCount / (kpis.totalCount || 1)) * 100)}% {pick("جاهز للتسليم", "Ready")}
          </div>
        </div>

        {/* Assigned to Employees */}
        <div className="surface-panel rounded-2xl p-3.5 shadow-2xs border border-border/70 space-y-1">
          <div className="flex items-center justify-between text-blue-600 dark:text-blue-400 text-[11px] font-bold">
            <span>{pick("معهود لموظفين", "Assigned Custody")}</span>
            <span className="size-2 rounded-full bg-blue-500"></span>
          </div>
          <div className="text-xl font-mono font-black text-blue-600 dark:text-blue-400">
            {n(kpis.assignedCount)}
          </div>
          <div className="text-[10px] text-muted-foreground truncate">
            {pick("في عهدة الطواقم والفروع", "With Staff / Stores")}
          </div>
        </div>

        {/* Under Maintenance */}
        <div className="surface-panel rounded-2xl p-3.5 shadow-2xs border border-border/70 space-y-1">
          <div className="flex items-center justify-between text-amber-600 dark:text-amber-400 text-[11px] font-bold">
            <span>{pick("تحت الصيانة", "In Maintenance")}</span>
            <span className="size-2 rounded-full bg-amber-500"></span>
          </div>
          <div className="text-xl font-mono font-black text-amber-600 dark:text-amber-400">
            {n(kpis.maintenanceCount)}
          </div>
          <div className="text-[10px] text-muted-foreground truncate">
            {pick("مراكز الخدمة والتوكيلات", "Service Centers")}
          </div>
        </div>

        {/* Damaged or Lost */}
        <div className="surface-panel rounded-2xl p-3.5 shadow-2xs border border-border/70 space-y-1">
          <div className="flex items-center justify-between text-rose-600 dark:text-rose-400 text-[11px] font-bold">
            <span>{pick("معطل / تالف", "Damaged / Lost")}</span>
            <span className="size-2 rounded-full bg-rose-500"></span>
          </div>
          <div className="text-xl font-mono font-black text-rose-600 dark:text-rose-400">
            {n(kpis.damagedLostCount)}
          </div>
          <div className="text-[10px] text-muted-foreground truncate">
            {pick("يتطلب استبدال أو تكهين", "Requires Action")}
          </div>
        </div>

        {/* Warranty Expirations */}
        <div className="surface-panel rounded-2xl p-3.5 shadow-2xs border border-border/70 space-y-1">
          <div className="flex items-center justify-between text-purple-600 dark:text-purple-400 text-[11px] font-bold">
            <span>{pick("تنبيهات الضمان", "Warranty Alerts")}</span>
            <ShieldAlert className="size-3.5 text-purple-600" />
          </div>
          <div className="text-xl font-mono font-black text-purple-600 dark:text-purple-400">
            {n(kpis.expiringWarrantyCount + kpis.expiredWarrantyCount)}
          </div>
          <div className="text-[10px] text-muted-foreground truncate">
            {kpis.expiringWarrantyCount > 0
              ? pick(`${kpis.expiringWarrantyCount} ينتهي قريباً`, `${kpis.expiringWarrantyCount} Expiring Soon`)
              : pick("لا توجد تحذيرات حرجة", "All Healthy")}
          </div>
        </div>
      </div>

      {/* ── Navigation Tabs ── */}
      <div className="surface-panel rounded-2xl p-1.5 shadow-2xs border border-border/70 flex items-center gap-1 overflow-x-auto no-scrollbar">
        {[
          { id: "all", label: { ar: "📋 سجل الأصول والعهد", en: "Assets Registry" }, count: assets.length },
          { id: "dashboard", label: { ar: "📊 لوحة المؤشرات والتحليلات", en: "Dashboard & Analytics" } },
          { id: "maintenance", label: { ar: "🔧 سجل الصيانة والإصلاحات", en: "Maintenance & Repairs" }, count: maintenance.length },
          { id: "history", label: { ar: "📜 سجل الحركات والتدقيق", en: "Audit & Movement History" }, count: history.length },
        ].map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as TabView)}
              className={cn(
                "flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0",
                isActive
                  ? "bg-primary text-primary-foreground shadow-2xs"
                  : "text-muted-foreground hover:text-foreground hover:bg-secondary/70"
              )}
            >
              <span>{pick(tab.label.ar, tab.label.en)}</span>
              {tab.count !== undefined && (
                <span
                  className={cn(
                    "px-1.5 py-0.2 rounded-full text-[10px] font-mono",
                    isActive
                      ? "bg-primary-foreground/20 text-primary-foreground font-black"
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
      {/* TAB 1: ALL ASSETS & REGISTRY                                          */}
      {/* ===================================================================== */}
      {activeTab === "all" && (
        <div className="space-y-4">
          {/* Filters & Search Toolbar */}
          <div className="surface-panel rounded-2xl p-3.5 shadow-2xs border border-border/70 space-y-3">
            <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
              {/* Search Box */}
              <div className="relative flex-1 min-w-[240px]">
                <Search className="absolute start-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                <input
                  type="text"
                  placeholder={pick(
                    "بحث بكود الأصل، الاسم، الموديل، السيريال S/N، IMEI، أو اسم الموظف المستلم...",
                    "Search by Asset Tag, Name, Model, Serial, IMEI, or Employee..."
                  )}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full text-xs font-medium ps-9 pe-8 py-2 rounded-xl border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition"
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

              {/* Status & Condition Dropdowns */}
              <div className="flex items-center gap-2 flex-wrap">
                {/* Status Dropdown */}
                <select
                  value={selectedStatus}
                  onChange={(e) => setSelectedStatus(e.target.value)}
                  className="text-xs font-bold py-1.5 px-2.5 rounded-xl border border-border bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer"
                >
                  <option value="all">{pick("جميع الحالات (All Statuses)", "All Statuses")}</option>
                  {ASSET_STATUSES.map((s) => (
                    <option key={s.id} value={s.id}>
                      {pick(s.name.ar, s.name.en)}
                    </option>
                  ))}
                </select>

                {/* Condition Dropdown */}
                <select
                  value={selectedCondition}
                  onChange={(e) => setSelectedCondition(e.target.value)}
                  className="text-xs font-bold py-1.5 px-2.5 rounded-xl border border-border bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer"
                >
                  <option value="all">{pick("جميع الحالات الفنية", "All Conditions")}</option>
                  {ASSET_CONDITIONS.map((c) => (
                    <option key={c.id} value={c.id}>
                      {pick(c.name.ar, c.name.en)}
                    </option>
                  ))}
                </select>

                {/* Warranty Filter */}
                <select
                  value={selectedWarranty}
                  onChange={(e) => setSelectedWarranty(e.target.value)}
                  className="text-xs font-bold py-1.5 px-2.5 rounded-xl border border-border bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer"
                >
                  <option value="all">{pick("حالة الضمان: الكل", "Warranty: All")}</option>
                  <option value="valid">{pick("ضمان ساري (Active)", "Valid Warranty")}</option>
                  <option value="expiring">{pick("ينتهي قريباً (أقل من شهر)", "Expiring Soon (<30d)")}</option>
                  <option value="expired">{pick("منتهي الضمان (Expired)", "Expired")}</option>
                </select>

                {(searchQuery ||
                  selectedCategory !== "all" ||
                  selectedStatus !== "all" ||
                  selectedCondition !== "all" ||
                  selectedWarranty !== "all") && (
                  <button
                    onClick={() => {
                      setSearchQuery("");
                      setSelectedCategory("all");
                      setSelectedStatus("all");
                      setSelectedCondition("all");
                      setSelectedWarranty("all");
                    }}
                    className="p-1.5 rounded-xl border border-border bg-secondary hover:bg-secondary/80 text-muted-foreground hover:text-foreground text-xs font-bold flex items-center gap-1 cursor-pointer"
                    title={pick("إعادة تعيين الفلاتر", "Reset filters")}
                  >
                    <RotateCcw className="size-3" />
                    <span>{pick("مسح", "Reset")}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Category Filter Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-1">
              <button
                onClick={() => setSelectedCategory("all")}
                className={cn(
                  "px-2.5 py-1 rounded-xl text-[11px] font-bold border transition-all cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1",
                  selectedCategory === "all"
                    ? "bg-primary text-primary-foreground border-primary shadow-2xs"
                    : "bg-background border-border text-muted-foreground hover:bg-secondary"
                )}
              >
                <span>{pick("كل التصنيفات", "All Categories")}</span>
                <span className="font-mono text-[9px] px-1 py-0.2 rounded-full bg-black/10 dark:bg-white/10">
                  {assets.length}
                </span>
              </button>

              {ASSET_CATEGORIES.map((cat) => {
                const isSel = selectedCategory === cat.id;
                const count = assets.filter((a) => a.categoryId === cat.id).length;
                return (
                  <button
                    key={cat.id}
                    onClick={() => setSelectedCategory(cat.id)}
                    className={cn(
                      "px-2.5 py-1 rounded-xl text-[11px] font-bold border transition-all cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5",
                      isSel
                        ? "bg-primary text-primary-foreground border-primary shadow-2xs"
                        : "bg-background border-border text-muted-foreground hover:bg-secondary hover:text-foreground"
                    )}
                  >
                    <span>{cat.icon}</span>
                    <span>{pick(cat.name.ar, cat.name.en)}</span>
                    <span className="font-mono text-[9px] px-1 py-0.2 rounded-full bg-black/10 dark:bg-white/10">
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Table Container */}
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
                <Btn
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setSearchQuery("");
                    setSelectedCategory("all");
                    setSelectedStatus("all");
                    setSelectedCondition("all");
                    setSelectedWarranty("all");
                  }}
                  className="mt-4 gap-1.5 text-xs font-bold"
                >
                  <RotateCcw className="size-3" />
                  <span>{pick("إعادة ضبط الفلاتر", "Clear Filters")}</span>
                </Btn>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-start">
                  <thead className="bg-muted/70 text-[10px] uppercase font-black text-muted-foreground border-b border-border/60 select-none">
                    <tr>
                      <th className="py-2.5 px-3 text-start">{pick("كود الأصل (ID)", "Asset Tag")}</th>
                      <th className="py-2.5 px-3 text-start">{pick("اسم الأصل والمواصفات", "Asset Name & Specs")}</th>
                      <th className="py-2.5 px-2.5 text-center">{pick("التصنيف", "Category")}</th>
                      <th className="py-2.5 px-2.5 text-start">{pick("الماركة والموديل", "Brand / Model")}</th>
                      <th className="py-2.5 px-2.5 text-start">{pick("السيريال / IMEI", "Serial / IMEI")}</th>
                      <th className="py-2.5 px-3 text-start">{pick("المستلم (العهدة)", "Assigned To")}</th>
                      <th className="py-2.5 px-2.5 text-start">{pick("المقر / الفرع", "Location")}</th>
                      <th className="py-2.5 px-2 text-center">{pick("تاريخ الشراء", "Purchase")}</th>
                      <th className="py-2.5 px-2 text-center">{pick("الضمان", "Warranty")}</th>
                      <th className="py-2.5 px-2.5 text-center">{pick("سعر الشراء", "Cost")}</th>
                      <th className="py-2.5 px-2 text-center">{pick("الحالة الفنية", "Condition")}</th>
                      <th className="py-2.5 px-2.5 text-center">{pick("حالة الأصل", "Status")}</th>
                      <th className="py-2.5 px-3 text-center">{pick("الإجراءات", "Actions")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/40 font-medium">
                    {paginatedAssets.map((asset) => {
                      const catInfo = ASSET_CATEGORIES.find((c) => c.id === asset.categoryId);
                      const statusInfo = ASSET_STATUSES.find((s) => s.id === asset.status);
                      const condInfo = ASSET_CONDITIONS.find((c) => c.id === asset.condition);
                      const wStatus = getWarrantyStatus(asset.warrantyExpiry);

                      return (
                        <tr
                          key={asset.id}
                          className="hover:bg-muted/30 transition-colors group"
                        >
                          {/* 1. Asset ID */}
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono font-black text-xs text-foreground bg-secondary/80 px-2 py-0.5 rounded-lg border border-border">
                                {asset.assetTag}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleCopy(asset.assetTag, asset.id)}
                                title={pick("نسخ الكود", "Copy Tag")}
                                className="text-muted-foreground hover:text-foreground p-0.5 rounded transition cursor-pointer"
                              >
                                {copiedTag === asset.id ? (
                                  <Check className="size-3 text-emerald-600" />
                                ) : (
                                  <Copy className="size-3" />
                                )}
                              </button>
                            </div>
                          </td>

                          {/* 2. Asset Name & Image */}
                          <td className="py-2.5 px-3 min-w-[200px]">
                            <div className="flex items-center gap-2.5">
                              {asset.imageUrl ? (
                                <img
                                  src={asset.imageUrl}
                                  alt={asset.name.ar}
                                  className="size-8 rounded-lg object-cover border border-border shrink-0 shadow-2xs"
                                  onError={(e) => {
                                    (e.target as HTMLElement).style.display = "none";
                                  }}
                                />
                              ) : (
                                <div className="size-8 rounded-lg bg-secondary flex items-center justify-center text-sm shrink-0 border border-border">
                                  {catInfo?.icon || "📦"}
                                </div>
                              )}
                              <div className="min-w-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDetailedAsset(asset);
                                    setIsDetailOpen(true);
                                  }}
                                  className="text-start font-black text-foreground hover:text-primary transition truncate block text-xs cursor-pointer"
                                >
                                  {pick(asset.name.ar, asset.name.en)}
                                </button>
                                {asset.customSpecs?.cpu && (
                                  <div className="text-[10px] text-muted-foreground font-mono truncate">
                                    {asset.customSpecs.cpu} • {asset.customSpecs.ram}
                                  </div>
                                )}
                                {asset.customSpecs?.phoneNumber && (
                                  <div className="text-[10px] text-muted-foreground font-mono truncate">
                                    📞 {asset.customSpecs.phoneNumber}
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>

                          {/* 3. Category */}
                          <td className="py-2.5 px-2.5 text-center whitespace-nowrap">
                            <span
                              className={cn(
                                "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border",
                                catInfo?.color || "bg-muted text-muted-foreground"
                              )}
                            >
                              <span>{catInfo?.icon}</span>
                              <span>{catInfo ? pick(catInfo.name.ar, catInfo.name.en) : asset.categoryId}</span>
                            </span>
                          </td>

                          {/* 4. Brand / Model */}
                          <td className="py-2.5 px-2.5 whitespace-nowrap">
                            <div className="text-xs font-bold text-foreground">{asset.brand}</div>
                            <div className="text-[10px] text-muted-foreground">{asset.model}</div>
                          </td>

                          {/* 5. Serial / IMEI */}
                          <td className="py-2.5 px-2.5 whitespace-nowrap font-mono text-[11px]">
                            {asset.serialNumber ? (
                              <div className="text-foreground">{asset.serialNumber}</div>
                            ) : asset.imei ? (
                              <div className="text-foreground">IMEI: {asset.imei}</div>
                            ) : (
                              <span className="text-muted-foreground">-</span>
                            )}
                          </td>

                          {/* 6. Assigned Employee */}
                          <td className="py-2.5 px-3 min-w-[150px]">
                            {asset.status === "assigned" && asset.assignedEmployeeName ? (
                              <div className="flex items-center gap-1.5">
                                <div className="size-6 rounded-full bg-blue-500/20 text-blue-600 flex items-center justify-center font-bold text-[10px] shrink-0">
                                  👤
                                </div>
                                <div className="min-w-0">
                                  <div className="text-xs font-bold text-foreground truncate">
                                    {asset.assignedEmployeeName}
                                  </div>
                                  <div className="text-[10px] text-muted-foreground truncate">
                                    {asset.departmentName || "موظف معتمد"}
                                  </div>
                                </div>
                              </div>
                            ) : (
                              <span className="inline-block px-2 py-0.5 rounded-md bg-secondary text-muted-foreground text-[10px] font-bold">
                                {pick("المستودع (متاح)", "Warehouse (Stock)")}
                              </span>
                            )}
                          </td>

                          {/* 7. Location / Branch */}
                          <td className="py-2.5 px-2.5 whitespace-nowrap text-xs text-muted-foreground">
                            {asset.locationName ? (
                              <div className="flex items-center gap-1">
                                <MapPin className="size-3 text-muted-foreground shrink-0" />
                                <span className="truncate max-w-[130px]" title={asset.locationName}>
                                  {asset.locationName}
                                </span>
                              </div>
                            ) : (
                              "-"
                            )}
                          </td>

                          {/* 8. Purchase Date */}
                          <td className="py-2.5 px-2 text-center whitespace-nowrap font-mono text-[11px] text-muted-foreground">
                            {asset.purchaseDate || "-"}
                          </td>

                          {/* 9. Warranty Expiry */}
                          <td className="py-2.5 px-2 text-center whitespace-nowrap">
                            {asset.warrantyExpiry ? (
                              <span
                                className={cn(
                                  "px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border inline-block",
                                  wStatus === "valid"
                                    ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                                    : wStatus === "expiring"
                                    ? "bg-amber-500/15 text-amber-800 dark:text-amber-200 border-amber-500/40 animate-pulse"
                                    : "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/30"
                                )}
                                title={
                                  wStatus === "expiring"
                                    ? pick("ينتهي الضمان خلال 30 يوماً!", "Warranty expiring within 30 days!")
                                    : undefined
                                }
                              >
                                {asset.warrantyExpiry}
                              </span>
                            ) : (
                              <span className="text-muted-foreground">-</span>
                            )}
                          </td>

                          {/* 10. Purchase Cost */}
                          <td className="py-2.5 px-2.5 text-center whitespace-nowrap font-mono font-bold text-xs text-foreground">
                            {money(asset.purchasePrice)}
                          </td>

                          {/* 11. Condition */}
                          <td className="py-2.5 px-2 text-center whitespace-nowrap">
                            <span
                              className={cn(
                                "px-2 py-0.5 rounded-full text-[10px] font-bold border",
                                condInfo?.color || "bg-secondary text-muted-foreground"
                              )}
                            >
                              {condInfo ? pick(condInfo.name.ar, condInfo.name.en) : asset.condition}
                            </span>
                          </td>

                          {/* 12. Status */}
                          <td className="py-2.5 px-2.5 text-center whitespace-nowrap">
                            <span
                              className={cn(
                                "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black border",
                                statusInfo?.badgeClass || "bg-secondary text-muted-foreground"
                              )}
                            >
                              <span className={cn("size-1.5 rounded-full", statusInfo?.dotColor || "bg-muted-foreground")}></span>
                              <span>{statusInfo ? pick(statusInfo.name.ar, statusInfo.name.en) : asset.status}</span>
                            </span>
                          </td>

                          {/* 13. Actions */}
                          <td className="py-2.5 px-3 text-center whitespace-nowrap">
                            <div className="flex items-center justify-center gap-1">
                              {/* View Details */}
                              <button
                                type="button"
                                onClick={() => {
                                  setDetailedAsset(asset);
                                  setIsDetailOpen(true);
                                }}
                                className="p-1 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition cursor-pointer"
                                title={pick("عرض التفاصيل الفنية وتاريخ العهدة", "View Details & Specs")}
                              >
                                <Eye className="size-3.5" />
                              </button>

                              {/* Assign / Return Custody */}
                              {asset.status === "available" ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setAssigningAsset(asset);
                                    setIsAssignOpen(true);
                                  }}
                                  className="p-1 rounded-lg text-blue-600 hover:text-blue-700 hover:bg-blue-500/10 transition cursor-pointer"
                                  title={pick("تسليم كعهدة لموظف", "Assign to Employee")}
                                >
                                  <UserCheck className="size-3.5" />
                                </button>
                              ) : asset.status === "assigned" ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setReturningAsset(asset);
                                      setIsReturnOpen(true);
                                    }}
                                    className="p-1 rounded-lg text-emerald-600 hover:text-emerald-700 hover:bg-emerald-500/10 transition cursor-pointer"
                                    title={pick("إقرار استرجاع العهدة للمستودع", "Return Asset to Inventory")}
                                  >
                                    <UserX className="size-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setPrintAsset(asset);
                                      setIsHandoverPrintOpen(true);
                                    }}
                                    className="p-1 rounded-lg text-indigo-600 hover:text-indigo-700 hover:bg-indigo-500/10 transition cursor-pointer"
                                    title={pick("طباعة إقرار استلام العهدة الرسمي", "Print Handover Receipt")}
                                  >
                                    <PrintIcon className="size-3.5" />
                                  </button>
                                </>
                              ) : null}

                              {/* Maintenance */}
                              <button
                                type="button"
                                onClick={() => {
                                  setMaintenanceAsset(asset);
                                  setIsMaintenanceOpen(true);
                                }}
                                className="p-1 rounded-lg text-amber-600 hover:text-amber-700 hover:bg-amber-500/10 transition cursor-pointer"
                                title={pick("تسجيل صيانة أو إصلاح", "Log Maintenance")}
                              >
                                <Wrench className="size-3.5" />
                              </button>

                              {/* Edit */}
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingAsset(asset);
                                  setIsAddEditOpen(true);
                                }}
                                className="p-1 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition cursor-pointer"
                                title={pick("تعديل بيانات الأصل والمواصفات", "Edit Asset")}
                              >
                                <Edit2 className="size-3.5" />
                              </button>

                              {/* Delete */}
                              <button
                                type="button"
                                onClick={() => {
                                  if (
                                    confirm(
                                      pick(
                                        `هل أنت متأكد من حذف الأصل "${asset.name.ar}" (${asset.assetTag}) نهائياً؟`,
                                        `Are you sure you want to delete asset "${asset.name.en || asset.name.ar}" (${asset.assetTag})?`
                                      )
                                    )
                                  ) {
                                    deleteAsset(asset.id);
                                    toast.success(
                                      pick("تم حذف الأصل بنجاح", "Asset deleted successfully")
                                    );
                                  }
                                }}
                                className="p-1 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition cursor-pointer"
                                title={pick("حذف الأصل", "Delete Asset")}
                              >
                                <Trash2 className="size-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* Pagination Footer */}
            {filteredAssets.length > 0 && (
              <div className="p-3 bg-muted/20 border-t border-border/60 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
                <div className="text-muted-foreground font-medium">
                  {pick(
                    `عرض ${paginatedAssets.length} من إجمالي ${filteredAssets.length} أصل`,
                    `Showing ${paginatedAssets.length} of ${filteredAssets.length} assets`
                  )}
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
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: DASHBOARD & ANALYTICS                                          */}
      {/* ===================================================================== */}
      {activeTab === "dashboard" && (
        <div className="space-y-6">
          {/* Warranty Warnings Banner */}
          {kpis.expiringWarrantyCount > 0 && (
            <div className="rounded-2xl border border-amber-500/40 bg-gradient-to-r from-amber-500/15 via-background to-background p-4 flex items-center justify-between gap-3 shadow-xs">
              <div className="flex items-center gap-3">
                <div className="size-10 rounded-xl bg-amber-500/20 text-amber-600 flex items-center justify-center font-bold text-lg shrink-0">
                  ⚠️
                </div>
                <div>
                  <h4 className="text-xs font-black text-foreground">
                    {pick(
                      `يوجد (${kpis.expiringWarrantyCount}) أصول ينتهي ضمانها خلال أقل من 30 يوماً`,
                      `(${kpis.expiringWarrantyCount}) assets have warranties expiring within 30 days`
                    )}
                  </h4>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    {pick(
                      "يرجى مراجعة حالة الأجهزة وتجديد عقود الصيانة أو إجراء الفحص الدوري قبل انقضاء فترة الضمان المعتمدة.",
                      "Please inspect hardware health and renew service SLAs before vendor warranty ends."
                    )}
                  </p>
                </div>
              </div>

              <Btn
                variant="outline"
                size="sm"
                onClick={() => {
                  setActiveTab("all");
                  setSelectedWarranty("expiring");
                }}
                className="text-xs font-bold border-amber-500/40 text-amber-800 dark:text-amber-200 hover:bg-amber-500/10 shrink-0"
              >
                {pick("عرض الأجهزة المشمولة ➔", "View Assets ➔")}
              </Btn>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Category Breakdown */}
            <div className="surface-panel rounded-2xl p-4 border border-border/70 shadow-2xs space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-black text-foreground flex items-center gap-2">
                  <span>📊</span>
                  <span>{pick("توزيع الأصول حسب التصنيف", "Assets by Category")}</span>
                </h3>
                <span className="text-[10px] text-muted-foreground font-bold">
                  {ASSET_CATEGORIES.length} {pick("تصنيفات", "Categories")}
                </span>
              </div>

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
                          className="h-full rounded-full bg-primary transition-all duration-500"
                          style={{ width: `${percent}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Department Breakdown */}
            <div className="surface-panel rounded-2xl p-4 border border-border/70 shadow-2xs space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-black text-foreground flex items-center gap-2">
                  <span>🏢</span>
                  <span>{pick("توزيع الأصول حسب الإدارات والأقسام", "Assets by Department")}</span>
                </h3>
              </div>

              <div className="space-y-2.5">
                {Array.from(
                  new Set(assets.map((a) => a.departmentName || pick("المستودع العام", "Central Stock")))
                ).map((deptName) => {
                  const count = assets.filter(
                    (a) => (a.departmentName || pick("المستودع العام", "Central Stock")) === deptName
                  ).length;
                  const percent = Math.round((count / (assets.length || 1)) * 100);
                  const totalCost = assets
                    .filter((a) => (a.departmentName || pick("المستودع العام", "Central Stock")) === deptName)
                    .reduce((sum, a) => sum + (a.purchasePrice || 0), 0);

                  return (
                    <div key={deptName} className="space-y-1">
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span className="text-foreground truncate max-w-[200px]">{deptName}</span>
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

          {/* Employee Custody Table */}
          <div className="surface-panel rounded-2xl border border-border/70 overflow-hidden shadow-2xs p-4 space-y-3">
            <h3 className="text-xs font-black text-foreground flex items-center gap-2">
              <span>👤</span>
              <span>{pick("سجل عهد الموظفين النشطة", "Active Employee Custody Register")}</span>
            </h3>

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
                        <td className="py-2.5 px-2 text-center font-mono font-black text-primary">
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
              className="gap-1.5 text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white cursor-pointer"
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
                    <th className="py-2.5 px-3 text-start">{pick("كود الأصل والجهاز", "Asset Tag & Name")}</th>
                    <th className="py-2.5 px-3 text-start">{pick("عنوان الصيانة والعطل", "Maintenance Title")}</th>
                    <th className="py-2.5 px-2.5 text-center">{pick("نوع الصيانة", "Type")}</th>
                    <th className="py-2.5 px-3 text-start">{pick("مركز الصيانة / الفني", "Vendor / Center")}</th>
                    <th className="py-2.5 px-2 text-center">{pick("تاريخ البدء", "Start Date")}</th>
                    <th className="py-2.5 px-2 text-center">{pick("تاريخ الإنجاز", "Completion")}</th>
                    <th className="py-2.5 px-2.5 text-center">{pick("التكلفة (ج.م)", "Cost")}</th>
                    <th className="py-2.5 px-2 text-center">{pick("الحالة", "Status")}</th>
                    <th className="py-2.5 px-3 text-center">{pick("الإجراء", "Action")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/40 font-medium">
                  {maintenance.map((m) => {
                    const targetAsset = assets.find((a) => a.id === m.assetId);
                    return (
                      <tr key={m.id} className="hover:bg-muted/30 transition-colors">
                        <td className="py-2.5 px-3">
                          <div className="font-mono font-black text-xs text-foreground">
                            {targetAsset?.assetTag || "AST-N/A"}
                          </div>
                          <div className="text-[10px] text-muted-foreground truncate max-w-[150px]">
                            {targetAsset?.name.ar || "-"}
                          </div>
                        </td>

                        <td className="py-2.5 px-3">
                          <div className="font-bold text-foreground">{m.title}</div>
                          {m.description && (
                            <div className="text-[10px] text-muted-foreground line-clamp-1">
                              {m.description}
                            </div>
                          )}
                        </td>

                        <td className="py-2.5 px-2.5 text-center">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-secondary text-foreground border border-border">
                            {m.maintenanceType === "repair"
                              ? pick("إصلاح أعطال", "Repair")
                              : m.maintenanceType === "preventive"
                              ? pick("وقائية دورية", "Preventive")
                              : m.maintenanceType === "upgrade"
                              ? pick("ترقية وتطوير", "Upgrade")
                              : pick("فحص واختبار", "Inspection")}
                          </span>
                        </td>

                        <td className="py-2.5 px-3 text-muted-foreground">
                          {m.vendorServiceCenter || m.performedBy || "-"}
                        </td>

                        <td className="py-2.5 px-2 text-center font-mono text-[11px] text-muted-foreground">
                          {m.startDate}
                        </td>

                        <td className="py-2.5 px-2 text-center font-mono text-[11px] text-muted-foreground">
                          {m.completionDate || "-"}
                        </td>

                        <td className="py-2.5 px-2.5 text-center font-mono font-black text-foreground">
                          {money(m.cost)}
                        </td>

                        <td className="py-2.5 px-2 text-center">
                          <span
                            className={cn(
                              "px-2 py-0.5 rounded-full text-[10px] font-bold border",
                              m.status === "completed"
                                ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                                : m.status === "in_progress"
                                ? "bg-amber-500/15 text-amber-800 dark:text-amber-200 border-amber-500/30"
                                : "bg-secondary text-muted-foreground"
                            )}
                          >
                            {m.status === "completed"
                              ? pick("مكتملة ✅", "Completed")
                              : m.status === "in_progress"
                              ? pick("قيد التنفيذ ⏳", "In Progress")
                              : pick("مجدولة", "Scheduled")}
                          </span>
                        </td>

                        <td className="py-2.5 px-3 text-center">
                          {m.status === "in_progress" && (
                            <button
                              type="button"
                              onClick={() => {
                                completeMaintenanceRecord(
                                  m.id,
                                  m.assetId,
                                  new Date().toISOString().slice(0, 10),
                                  m.cost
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
      {/* TAB 4: AUDIT & MOVEMENT HISTORY                                       */}
      {/* ===================================================================== */}
      {activeTab === "history" && (
        <div className="surface-panel rounded-2xl border border-border/70 overflow-hidden shadow-2xs p-4 space-y-3">
          <h3 className="text-sm font-black text-foreground flex items-center gap-2">
            <span>📜</span>
            <span>{pick("سجل الحركات وتدقيق تسليم واسترجاع العهد", "Asset Movement & Audit Trail")}</span>
          </h3>

          <div className="space-y-2">
            {history.map((hist) => {
              const target = assets.find((a) => a.id === hist.assetId);
              return (
                <div
                  key={hist.id}
                  className="p-3 rounded-xl bg-background border border-border/80 flex items-start justify-between gap-3 text-xs"
                >
                  <div className="flex items-start gap-3">
                    <div className="size-8 rounded-lg bg-secondary flex items-center justify-center font-bold text-sm shrink-0 border border-border">
                      {hist.action === "assigned"
                        ? "🤝"
                        : hist.action === "returned"
                        ? "📥"
                        : hist.action === "maintenance"
                        ? "🔧"
                        : hist.action === "created"
                        ? "✨"
                        : "📝"}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-[11px] text-primary">
                          {target?.assetTag || "AST"}
                        </span>
                        <span className="font-black text-foreground">{hist.details}</span>
                      </div>
                      <div className="text-[10px] text-muted-foreground mt-0.5">
                        {pick("المنفذ:", "Actor:")} {hist.performedBy}
                      </div>
                    </div>
                  </div>

                  <div className="text-[10px] font-mono text-muted-foreground whitespace-nowrap">
                    {new Date(hist.createdAt).toLocaleDateString(lang === "ar" ? "ar-EG" : "en-US", {
                      year: "numeric",
                      month: "short",
                      day: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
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
  const [imageUrl, setImageUrl] = useState("");
  const [notes, setNotes] = useState("");
  const [customSpecs, setCustomSpecs] = useState<CustomSpecs>({});

  // Sync state on open / edit
  useEffect(() => {
    if (editingAsset) {
      setNameAr(editingAsset.name.ar);
      setNameEn(editingAsset.name.en || "");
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
      setImageUrl(editingAsset.imageUrl || "");
      setNotes(editingAsset.notes || "");
      setCustomSpecs(editingAsset.customSpecs || {});
    } else {
      setNameAr("");
      setNameEn("");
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

    await onSave({
      name: { ar: nameAr.trim(), en: nameEn.trim() || nameAr.trim() },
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
      imageUrl: imageUrl.trim() || undefined,
      notes: notes.trim() || undefined,
      customSpecs,
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto p-0 rounded-2xl border border-border">
        <form onSubmit={handleSubmit}>
          <div className="p-4 sm:p-5 bg-gradient-to-r from-primary/10 via-secondary/20 to-background border-b border-border/60">
            <DialogHeader>
              <DialogTitle className="text-base font-black text-foreground flex items-center gap-2">
                <span>{editingAsset ? "✏️" : "✨"}</span>
                <span>
                  {editingAsset
                    ? pick("تعديل بيانات الأصل والمواصفات", "Edit Asset Details")
                    : pick("تسجيل أصل جديد في النظام", "Register New Company Asset")}
                </span>
              </DialogTitle>
            </DialogHeader>
            <p className="text-xs text-muted-foreground mt-1">
              {pick(
                "أدخل تفاصيل ومواصفات الجهاز أو الأصل التقني/المكتبي لحفظه في قاعدة البيانات المركزية.",
                "Enter hardware specifications, warranty and inventory details."
              )}
            </p>
          </div>

          <div className="p-4 sm:p-6 space-y-4 text-xs">
            {/* Category Select */}
            <div>
              <label className="block text-xs font-bold text-foreground mb-1.5">
                {pick("تصنيف الأصل الرئيسي *", "Asset Category *")}
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {ASSET_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoryId(cat.id)}
                    className={cn(
                      "p-2 rounded-xl border text-start flex items-center gap-2 transition-all cursor-pointer",
                      categoryId === cat.id
                        ? "bg-primary/15 border-primary text-primary font-black shadow-2xs"
                        : "bg-background border-border text-muted-foreground hover:bg-secondary"
                    )}
                  >
                    <span className="text-base">{cat.icon}</span>
                    <span className="truncate text-[11px]">{pick(cat.name.ar, cat.name.en)}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Asset Names */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background focus:outline-none focus:ring-1 focus:ring-primary font-medium"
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
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background focus:outline-none focus:ring-1 focus:ring-primary font-medium"
                />
              </div>
            </div>

            {/* Brand, Model, Serial, IMEI */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-foreground mb-1">
                  {pick("الماركة / الشركة المصنعة", "Brand / Manufacturer")}
                </label>
                <input
                  type="text"
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  placeholder="Dell, HP, Apple, Samsung, Epson..."
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background focus:outline-none focus:ring-1 focus:ring-primary font-medium"
                />
              </div>
              <div>
                <label className="block font-bold text-foreground mb-1">
                  {pick("الموديل / الطراز", "Model Number")}
                </label>
                <input
                  type="text"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  placeholder="Latitude 5540, TM-T88VI, S23..."
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background focus:outline-none focus:ring-1 focus:ring-primary font-medium"
                />
              </div>
              <div>
                <label className="block font-bold text-foreground mb-1">
                  {pick("الرقم التسلسلي (Serial Number S/N)", "Serial Number S/N")}
                </label>
                <input
                  type="text"
                  value={serialNumber}
                  onChange={(e) => setSerialNumber(e.target.value)}
                  placeholder="SN-123456789"
                  dir="ltr"
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background focus:outline-none focus:ring-1 focus:ring-primary font-mono"
                />
              </div>
              <div>
                <label className="block font-bold text-foreground mb-1">
                  {pick("معرف IMEI (للهواتف والتابلت)", "IMEI (For Phones/Tablets)")}
                </label>
                <input
                  type="text"
                  value={imei}
                  onChange={(e) => setImei(e.target.value)}
                  placeholder="358992019948211"
                  dir="ltr"
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background focus:outline-none focus:ring-1 focus:ring-primary font-mono"
                />
              </div>
            </div>

            {/* Dynamic Category Specs Box */}
            <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/5 p-3.5 space-y-3">
              <h4 className="font-black text-indigo-700 dark:text-indigo-300 text-xs flex items-center gap-1.5">
                <span>⚙️</span>
                <span>{pick("المواصفات الفنية المتقدمة (حسب التصنيف)", "Dynamic Technical Specifications")}</span>
              </h4>

              {/* PC & Laptop */}
              {(categoryId === "pc_desktop" || categoryId === "laptop") && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-foreground mb-0.5">المعالج (CPU)</label>
                    <input
                      type="text"
                      placeholder="e.g. Intel Core i7-13700H"
                      value={customSpecs.cpu || ""}
                      onChange={(e) => setCustomSpecs({ ...customSpecs, cpu: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-background text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-foreground mb-0.5">الذاكرة العشوائية (RAM)</label>
                    <input
                      type="text"
                      placeholder="e.g. 16 GB DDR5"
                      value={customSpecs.ram || ""}
                      onChange={(e) => setCustomSpecs({ ...customSpecs, ram: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-background text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-foreground mb-0.5">سعة التخزين (Storage)</label>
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

              {/* Mobile & Tablet */}
              {(categoryId === "mobile_phone" || categoryId === "tablet") && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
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
                    <label className="block text-[11px] font-bold text-foreground mb-0.5">سعة التخزين واللون</label>
                    <input
                      type="text"
                      placeholder="256GB - Phantom Black"
                      value={customSpecs.storage || ""}
                      onChange={(e) => setCustomSpecs({ ...customSpecs, storage: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-background text-xs"
                    />
                  </div>
                </div>
              )}

              {/* SIM Card */}
              {categoryId === "sim_card" && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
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
                    <label className="block text-[11px] font-bold text-foreground mb-0.5">رقم خط الشريحة (Phone No)</label>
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
                      placeholder="89200..."
                      value={customSpecs.iccid || ""}
                      onChange={(e) => setCustomSpecs({ ...customSpecs, iccid: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-background text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-foreground mb-0.5">نوع الباقة الشهرية</label>
                    <input
                      type="text"
                      placeholder="باقة أعمال 40 جيجا"
                      value={customSpecs.packagePlan || ""}
                      onChange={(e) => setCustomSpecs({ ...customSpecs, packagePlan: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-background text-xs"
                    />
                  </div>
                </div>
              )}

              {/* Printer / Scanner */}
              {categoryId === "printer_scanner" && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-foreground mb-0.5">عنوان الشبكة (IP Address)</label>
                    <input
                      type="text"
                      placeholder="192.168.1.120"
                      value={customSpecs.ipAddress || ""}
                      onChange={(e) => setCustomSpecs({ ...customSpecs, ipAddress: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-background text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-foreground mb-0.5">موديل الحبر / الخرطوشة (Cartridge)</label>
                    <input
                      type="text"
                      placeholder="HP 107A Black / ورق حراري 80مم"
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
                    <label className="block text-[11px] font-bold text-foreground mb-0.5">عنوان الـ IP</label>
                    <input
                      type="text"
                      placeholder="192.168.1.1"
                      value={customSpecs.ipAddress || ""}
                      onChange={(e) => setCustomSpecs({ ...customSpecs, ipAddress: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-background text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-foreground mb-0.5">عنوان الماك (MAC Address) أو الدور</label>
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

              {/* Fallback for other categories */}
              {categoryId !== "pc_desktop" &&
                categoryId !== "laptop" &&
                categoryId !== "mobile_phone" &&
                categoryId !== "tablet" &&
                categoryId !== "sim_card" &&
                categoryId !== "printer_scanner" &&
                categoryId !== "network_router" &&
                categoryId !== "server" && (
                  <div>
                    <label className="block text-[11px] font-bold text-foreground mb-0.5">مواصفات إضافية</label>
                    <input
                      type="text"
                      placeholder="الحجم، الدقة، الملحقات المرفقة..."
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
                  placeholder="0"
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background focus:outline-none focus:ring-1 focus:ring-primary font-mono font-bold"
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
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background focus:outline-none focus:ring-1 focus:ring-primary font-mono text-xs"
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
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background focus:outline-none focus:ring-1 focus:ring-primary font-mono text-xs"
                />
              </div>
            </div>

            {/* Location & Department */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-foreground mb-1">
                  {pick("المقر / الفرع / المستودع", "Location / Branch")}
                </label>
                <input
                  type="text"
                  value={locationName}
                  onChange={(e) => setLocationName(e.target.value)}
                  placeholder="المقر الرئيسي، فرع الكوربة، المصنع..."
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background focus:outline-none focus:ring-1 focus:ring-primary font-medium"
                />
              </div>

              <div>
                <label className="block font-bold text-foreground mb-1">
                  {pick("الإدارة / القسم التابع له", "Department")}
                </label>
                <input
                  type="text"
                  value={departmentName}
                  onChange={(e) => setDepartmentName(e.target.value)}
                  placeholder="تقنية المعلومات، المالية، المبيعات..."
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background focus:outline-none focus:ring-1 focus:ring-primary font-medium"
                />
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
                  {pick("حالة الأصل الحالية", "Asset Status")}
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as AssetStatus)}
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background focus:outline-none focus:ring-1 focus:ring-primary font-bold cursor-pointer"
                >
                  {ASSET_STATUSES.map((s) => (
                    <option key={s.id} value={s.id}>
                      {pick(s.name.ar, s.name.en)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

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
                  placeholder="راية للتوزيع، تريدلاين، مترو..."
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background focus:outline-none focus:ring-1 focus:ring-primary"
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
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>
            </div>

            {/* Notes */}
            <div>
              <label className="block font-bold text-foreground mb-1">
                {pick("ملاحظات إضافية وتفاصيل العهدة", "Notes & Details")}
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="أي ملحقات إضافية (شاحن، كابلات، شنطة، شريحة)..."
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
              className="text-xs font-bold bg-primary hover:bg-primary/90 text-primary-foreground gap-1.5 px-4"
            >
              <Check className="size-3.5" />
              <span>{editingAsset ? pick("حفظ التعديلات", "Save Changes") : pick("تسجيل الأصل", "Create Asset")}</span>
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
