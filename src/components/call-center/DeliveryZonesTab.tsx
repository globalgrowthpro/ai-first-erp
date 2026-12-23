import { useState, useMemo, useRef, useEffect } from "react";
import {
  MapPin,
  CheckCircle2,
  Ban,
  Truck,
  Search,
  Plus,
  Edit3,
  ArrowLeftRight,
  Trash2,
  X,
  Store,
  RotateCcw,
  MoreHorizontal,
  Save,
  ChevronLeft,
  ChevronRight,
  Coins,
  FileSpreadsheet,
  Upload,
  Download,
  Loader2,
} from "lucide-react";
import * as XLSX from "xlsx";
import { safeDownloadWorkbook } from "@/lib/excel-utils";
import { useI18n } from "@/lib/i18n";
import { Switch } from "@/components/ui/switch";
import { SearchableSelect } from "@/components/ui/SearchableSelect";
import type { Branch } from "@/lib/inventory-store";
import {
  resolveZoneBranch,
  type DeliveryZone,
} from "@/lib/call-center-store";
import { toast } from "sonner";

interface Props {
  zones: DeliveryZone[];
  branches: Branch[];
  actorName: string;
  onAddZone: (zone: Omit<DeliveryZone, "id" | "updatedAt">) => Promise<any>;
  onUpdateZone: (id: string, patch: Partial<DeliveryZone>) => Promise<any>;
  onDeleteZone: (id: string) => Promise<void>;
}

export function DeliveryZonesTab({
  zones,
  branches,
  actorName,
  onAddZone,
  onUpdateZone,
  onDeleteZone,
}: Props) {
  const { pick, money, n, lang } = useI18n();
  const [search, setSearch] = useState("");
  const [branchFilter, setBranchFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");

  // Selection & Pagination
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);
  const [importMenuOpen, setImportMenuOpen] = useState(false);
  const [importing, setImporting] = useState(false);
  const importMenuRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Add / Edit Zone Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingZone, setEditingZone] = useState<DeliveryZone | null>(null);
  const [nameAr, setNameAr] = useState("");
  const [nameEn, setNameEn] = useState("");
  const [branchId, setBranchId] = useState(branches[0]?.id || "");
  const [deliveryFee, setDeliveryFee] = useState("20");
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);

  // Bulk / Single Transfer Modal
  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [transferTargetBranchId, setTransferTargetBranchId] = useState(branches[0]?.id || "");
  const [transferring, setTransferring] = useState(false);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setMoreMenuOpen(false);
      }
      if (importMenuRef.current && !importMenuRef.current.contains(e.target as Node)) {
        setImportMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, []);

  const activeCount = useMemo(() => zones.filter((z) => z.isActive).length, [zones]);
  const inactiveCount = zones.length - activeCount;

  const filteredZones = useMemo(() => {
    const q = search.trim().toLowerCase();
    return zones.filter((z) => {
      const resolvedBr = resolveZoneBranch(z, branches);
      const effectiveBranchId = resolvedBr?.id || z.branchId;
      if (branchFilter !== "all" && effectiveBranchId !== branchFilter && z.branchId !== branchFilter) {
        return false;
      }
      if (statusFilter === "active" && !z.isActive) return false;
      if (statusFilter === "inactive" && z.isActive) return false;
      if (!q) return true;
      const bAr = resolvedBr?.name.ar || z.branchNameAr;
      const bEn = resolvedBr?.name.en || z.branchNameEn;
      return (
        z.nameAr.toLowerCase().includes(q) ||
        z.nameEn.toLowerCase().includes(q) ||
        bAr.toLowerCase().includes(q) ||
        bEn.toLowerCase().includes(q)
      );
    });
  }, [zones, branches, search, branchFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredZones.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedZones = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredZones.slice(start, start + pageSize);
  }, [filteredZones, safePage, pageSize]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const allPageSelected =
    paginatedZones.length > 0 && paginatedZones.every((z) => selectedSet.has(z.id));

  const toggleSelectAllPage = () => {
    if (allPageSelected) {
      const pageIds = new Set(paginatedZones.map((z) => z.id));
      setSelectedIds((prev) => prev.filter((id) => !pageIds.has(id)));
    } else {
      const merged = new Set([...selectedIds, ...paginatedZones.map((z) => z.id)]);
      setSelectedIds(Array.from(merged));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const openAdd = () => {
    setEditingZone(null);
    setNameAr("");
    setNameEn("");
    setBranchId(branches[0]?.id || "");
    setDeliveryFee("20");
    setIsActive(true);
    setModalOpen(true);
  };

  const openEdit = (z: DeliveryZone) => {
    const resolvedBr = resolveZoneBranch(z, branches);
    setEditingZone(z);
    setNameAr(z.nameAr);
    setNameEn(z.nameEn);
    setBranchId(resolvedBr?.id || z.branchId);
    setDeliveryFee(String(z.deliveryFee));
    setIsActive(z.isActive);
    setModalOpen(true);
  };

  const handleToolbarEdit = () => {
    if (selectedIds.length === 0) {
      toast.info(pick("حدد منطقة واحدة للتعديل أولاً", "Select a zone to edit first"));
      return;
    }
    const target = zones.find((z) => z.id === selectedIds[0]);
    if (target) openEdit(target);
  };

  const handleToolbarTransfer = () => {
    if (selectedIds.length === 0) {
      toast.info(pick("حدد منطقة أو أكثر لتحويلها لفرع آخر", "Select one or more zones to transfer"));
      return;
    }
    setTransferTargetBranchId(branches[0]?.id || "");
    setTransferModalOpen(true);
  };

  const handleConfirmTransfer = async () => {
    if (!transferTargetBranchId || selectedIds.length === 0) return;
    const br = branches.find((b) => b.id === transferTargetBranchId);
    if (!br) return;
    setTransferring(true);
    try {
      for (const id of selectedIds) {
        await onUpdateZone(id, {
          branchId: br.id,
          branchNameAr: br.name.ar,
          branchNameEn: br.name.en,
          updatedBy: actorName,
        });
      }
      toast.success(
        pick(
          `تم تحويل ${selectedIds.length} منطقة إلى ${br.name.ar}`,
          `Transferred ${selectedIds.length} zone(s) to ${br.name.en}`
        )
      );
      setTransferModalOpen(false);
      setSelectedIds([]);
    } finally {
      setTransferring(false);
    }
  };

  const handleBulkStatus = async (nextActive: boolean) => {
    if (selectedIds.length === 0) {
      toast.info(pick("حدد منطقة أو أكثر أولاً", "Select one or more zones first"));
      return;
    }
    for (const id of selectedIds) {
      await onUpdateZone(id, { isActive: nextActive, updatedBy: actorName });
    }
    toast.success(
      nextActive
        ? pick(`تم تفعيل ${selectedIds.length} منطقة`, `Activated ${selectedIds.length} zone(s)`)
        : pick(`تم تعطيل ${selectedIds.length} منطقة`, `Deactivated ${selectedIds.length} zone(s)`)
    );
    setMoreMenuOpen(false);
    setSelectedIds([]);
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) {
      toast.info(pick("حدد منطقة أو أكثر للحذف", "Select one or more zones to delete"));
      return;
    }
    if (
      !confirm(
        pick(
          `هل تريد حذف ${selectedIds.length} منطقة محددة؟`,
          `Delete ${selectedIds.length} selected zone(s)?`
        )
      )
    ) {
      return;
    }
    for (const id of selectedIds) {
      await onDeleteZone(id);
    }
    toast.success(pick(`تم حذف ${selectedIds.length} منطقة`, `Deleted ${selectedIds.length} zone(s)`));
    setMoreMenuOpen(false);
    setSelectedIds([]);
  };

  const handleSave = async () => {
    if (!nameAr.trim() || !branchId) return;
    setSaving(true);
    try {
      const br = branches.find((b) => b.id === branchId);
      const payload = {
        nameAr: nameAr.trim(),
        nameEn: nameEn.trim() || nameAr.trim(),
        branchId,
        branchNameAr: br?.name.ar || branchId,
        branchNameEn: br?.name.en || branchId,
        deliveryFee: Math.max(0, Number(deliveryFee) || 0),
        isActive,
        updatedBy: actorName,
      };

      if (editingZone) {
        await onUpdateZone(editingZone.id, payload);
        toast.success(pick("تم تحديث بيانات المنطقة بنجاح", "Zone updated successfully"));
      } else {
        await onAddZone(payload);
        toast.success(pick("تم إضافة المنطقة الجديدة بنجاح", "New zone added successfully"));
      }
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadTemplate = () => {
    const firstBr = branches[0];
    const sampleRows = [
      {
        "اسم المنطقة (عربي)": "مدينة نصر",
        "اسم المنطقة (إنجليزي)": "Nasr City",
        "الفرع المرتبط": firstBr ? firstBr.name.ar : "فرع الكوربة",
        "سعر التوصيل": 25,
        "الحالة": "مفعلة",
      },
      {
        "اسم المنطقة (عربي)": "التجمع الخامس",
        "اسم المنطقة (إنجليزي)": "New Cairo",
        "الفرع المرتبط": firstBr ? firstBr.name.ar : "فرع الكوربة",
        "سعر التوصيل": 35,
        "الحالة": "مفعلة",
      },
    ];
    const ws = XLSX.utils.json_to_sheet(sampleRows);
    ws["!cols"] = [{ wch: 24 }, { wch: 22 }, { wch: 28 }, { wch: 14 }, { wch: 12 }];

    const branchesSheetRows = branches.map((b) => ({
      "كود الفرع": b.code || b.id,
      "اسم الفرع (عربي)": b.name.ar,
      "اسم الفرع (إنجليزي)": b.name.en,
    }));
    const wsBranches = XLSX.utils.json_to_sheet(branchesSheetRows);
    wsBranches["!cols"] = [{ wch: 16 }, { wch: 30 }, { wch: 30 }];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Zones");
    XLSX.utils.book_append_sheet(wb, wsBranches, "Branches_List");
    safeDownloadWorkbook(wb, "delivery-zones-template.xlsx");
    setImportMenuOpen(false);
    toast.success(
      pick(
        "تم تحميل نموذج مناطق التوصيل بنجاح",
        "Delivery zones template downloaded"
      )
    );
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    setImportMenuOpen(false);
    setImporting(true);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });
      const firstSheet = wb.SheetNames[0];
      if (!firstSheet) {
        toast.error(pick("الملف فارغ", "File is empty"));
        return;
      }
      const rows = XLSX.utils.sheet_to_json<Record<string, any>>(wb.Sheets[firstSheet], {
        defval: "",
      });
      if (!rows.length) {
        toast.error(pick("لا توجد صفوف بيانات في الملف", "No data rows found in file"));
        return;
      }

      const norm = (v: any) => String(v ?? "").trim();
      const getField = (row: Record<string, any>, keys: string[]) => {
        for (const k of Object.keys(row)) {
          const kl = k.trim().toLowerCase();
          if (keys.some((target) => kl === target.toLowerCase() || kl.includes(target.toLowerCase()))) {
            return norm(row[k]);
          }
        }
        return "";
      };

      const resolveBranch = (raw: string) => {
        const q = raw.trim().toLowerCase();
        if (!q) return branches[0];
        return (
          branches.find(
            (b) =>
              b.id.toLowerCase() === q ||
              (b.code || "").toLowerCase() === q ||
              b.name.ar.toLowerCase() === q ||
              b.name.en.toLowerCase() === q
          ) ||
          branches.find(
            (b) =>
              b.name.ar.toLowerCase().includes(q) ||
              b.name.en.toLowerCase().includes(q) ||
              q.includes(b.name.ar.split(/[—–-]/)[0]!.trim().toLowerCase())
          ) ||
          branches[0]
        );
      };

      let added = 0;
      let updated = 0;
      let skipped = 0;

      for (const row of rows) {
        const zNameAr = getField(row, ["اسم المنطقة (عربي)", "المنطقة (عربي)", "zone (ar)", "name_ar", "zone_ar", "اسم المنطقة"]);
        const zNameEn =
          getField(row, ["اسم المنطقة (إنجليزي)", "المنطقة (إنجليزي)", "zone (en)", "name_en", "zone_en"]) ||
          zNameAr;
        if (!zNameAr) {
          skipped++;
          continue;
        }

        const rawBranch = getField(row, ["الفرع المرتبط", "الفرع", "branch", "branch_id", "branch_name"]);
        const matchedBranch = resolveBranch(rawBranch);
        if (!matchedBranch) {
          skipped++;
          continue;
        }

        const rawFee = getField(row, ["سعر التوصيل", "التوصيل", "delivery fee", "delivery_fee", "fee", "price"]);
        const feeNum = Math.max(0, Number(String(rawFee).replace(/[^0-9.-]/g, "")) || 0);

        const rawStatus = getField(row, ["الحالة", "تفعيل", "status", "is_active", "active"]).toLowerCase();
        const activeVal =
          rawStatus === ""
            ? true
            : !["غير مفعلة", "معطلة", "inactive", "false", "0", "no", "لا"].includes(rawStatus);

        const existing = zones.find(
          (z) =>
            z.nameAr.trim().toLowerCase() === zNameAr.toLowerCase() ||
            (zNameEn && z.nameEn.trim().toLowerCase() === zNameEn.toLowerCase())
        );

        const payload = {
          nameAr: zNameAr,
          nameEn: zNameEn,
          branchId: matchedBranch.id,
          branchNameAr: matchedBranch.name.ar,
          branchNameEn: matchedBranch.name.en,
          deliveryFee: feeNum,
          isActive: activeVal,
          updatedBy: actorName,
        };

        if (existing) {
          await onUpdateZone(existing.id, payload);
          updated++;
        } else {
          await onAddZone(payload);
          added++;
        }
      }

      toast.success(
        pick(
          `تم الاستيراد بنجاح: إضافة ${added} منطقة، تحديث ${updated}${skipped > 0 ? `، تخطي ${skipped}` : ""}`,
          `Import complete: ${added} added, ${updated} updated${skipped > 0 ? `, ${skipped} skipped` : ""}`
        )
      );
    } catch (err) {
      console.error("Delivery zones import error:", err);
      toast.error(pick("تعذر قراءة ملف Excel، تأكد من تنسيق الأعمدة", "Failed to read Excel file"));
    } finally {
      setImporting(false);
    }
  };

  const formatUpdatedDate = (iso: string) => {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return { date: "—", time: "" };
    const date = d.toISOString().slice(0, 10);
    const time = d.toLocaleTimeString("en-US", {
      timeZone: "Africa/Cairo",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
    return { date, time };
  };

  const BreadcrumbArrow = lang === "ar" ? ChevronLeft : ChevronRight;
  const startIdx = filteredZones.length === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endIdx = Math.min(safePage * pageSize, filteredZones.length);

  return (
    <div className="space-y-4">
      {/* Breadcrumb & Section Header (Matching Reference Mockup) */}
      <div className="space-y-1">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground">
          <span>{pick("الكول سنتر", "Call Center")}</span>
          <BreadcrumbArrow className="w-3.5 h-3.5 opacity-60" />
          <span>{pick("إعدادات التوصيل", "Delivery Settings")}</span>
          <BreadcrumbArrow className="w-3.5 h-3.5 opacity-60" />
          <span className="text-foreground font-bold">
            {pick("إدارة مناطق التوصيل", "Delivery Zones")}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <MapPin className="w-6 h-6 text-indigo-600 shrink-0" />
          <h2 className="text-xl font-black text-foreground tracking-tight">
            {pick("إدارة مناطق التوصيل", "Delivery Zones Management")}
          </h2>
        </div>
        <p className="text-xs text-muted-foreground">
          {pick(
            "إضافة وتعديل مناطق التوصيل، تحديد سعر التوصيل، وربط كل منطقة بالفرع المناسب.",
            "Add and edit delivery zones, set delivery fees, and link each zone to its branch."
          )}
        </p>
      </div>

      {/* 4 KPI Cards (Matching Delivery Zones Mockup) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-indigo-200/80 dark:border-indigo-900/60 bg-indigo-50/70 dark:bg-indigo-950/25 p-4 flex items-center justify-between shadow-xs">
          <div>
            <p className="text-2xl font-black font-mono text-foreground">{n(zones.length)}</p>
            <p className="text-xs font-bold text-muted-foreground">
              {pick("إجمالي المناطق", "Total Zones")}
            </p>
          </div>
          <div className="size-11 rounded-2xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
            <MapPin className="w-5 h-5" />
          </div>
        </div>

        <div className="rounded-2xl border border-emerald-200/80 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/25 p-4 flex items-center justify-between shadow-xs">
          <div>
            <p className="text-2xl font-black font-mono text-emerald-700 dark:text-emerald-300">
              {n(activeCount)}
            </p>
            <p className="text-xs font-bold text-muted-foreground">
              {pick("مناطق مفعلة", "Active Zones")}
            </p>
          </div>
          <div className="size-11 rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>

        <div className="rounded-2xl border border-purple-200/80 dark:border-purple-900/60 bg-purple-50/70 dark:bg-purple-950/25 p-4 flex items-center justify-between shadow-xs">
          <div>
            <p className="text-2xl font-black font-mono text-purple-700 dark:text-purple-300">
              {n(inactiveCount)}
            </p>
            <p className="text-xs font-bold text-muted-foreground">
              {pick("مناطق غير مفعلة", "Inactive Zones")}
            </p>
          </div>
          <div className="size-11 rounded-2xl bg-purple-500/15 text-purple-600 dark:text-purple-400 flex items-center justify-center">
            <Ban className="w-5 h-5" />
          </div>
        </div>

        <div className="rounded-2xl border border-sky-200/80 dark:border-sky-900/60 bg-sky-50/70 dark:bg-sky-950/25 p-4 flex items-center justify-between shadow-xs">
          <div>
            <p className="text-2xl font-black font-mono text-foreground">{n(branches.length)}</p>
            <p className="text-xs font-bold text-muted-foreground">{pick("فرع", "Branches")}</p>
          </div>
          <div className="size-11 rounded-2xl bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center">
            <Truck className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Controls & Zones Table */}
      <div className="rounded-2xl border border-border/80 bg-card p-4 shadow-xs space-y-4">
        {/* Toolbar: Row 1 = Filters, Row 2 = Actions */}
        <div className="space-y-2.5">
          {/* Row 1: Search, Branch filter, Status filter, Reset */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder={pick(
                  "البحث عن منطقة (عربي أو إنجليزي)...",
                  "Search zone (Arabic or English)..."
                )}
                className="w-full ps-9 pe-3 py-2 rounded-xl border border-border bg-background text-xs outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>

            <select
              value={branchFilter}
              onChange={(e) => {
                setBranchFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-xl border border-border bg-background px-3 py-2 text-xs font-bold whitespace-nowrap"
            >
              <option value="all">{pick("الفرع: الكل", "Branch: All")}</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {pick(b.name.ar, b.name.en)}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as any);
                setPage(1);
              }}
              className="rounded-xl border border-border bg-background px-3 py-2 text-xs font-bold whitespace-nowrap"
            >
              <option value="all">{pick("الحالة: الكل", "Status: All")}</option>
              <option value="active">{pick("مفعلة", "Active")}</option>
              <option value="inactive">{pick("غير مفعلة", "Inactive")}</option>
            </select>

            <button
              type="button"
              onClick={() => {
                setSearch("");
                setBranchFilter("all");
                setStatusFilter("all");
                setSelectedIds([]);
                setPage(1);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/10 cursor-pointer transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{pick("إعادة تعيين", "Reset")}</span>
            </button>
          </div>

          {/* Row 2: Actions */}
          <div className="flex flex-wrap items-center justify-end gap-1.5 pt-2 border-t border-border/50">
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={(e) => void handleImportFile(e)}
              className="hidden"
            />

            <div ref={importMenuRef} className="relative">
              <button
                type="button"
                disabled={importing}
                onClick={() => setImportMenuOpen((o) => !o)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-xs font-bold cursor-pointer transition-colors disabled:opacity-50"
              >
                {importing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                )}
                <span>{pick("استيراد من Excel", "Import Excel")}</span>
              </button>

              {importMenuOpen && (
                <div className="absolute z-40 mt-1 end-0 w-56 rounded-xl border border-border bg-popover text-popover-foreground shadow-xl p-1.5 space-y-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg hover:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-bold cursor-pointer text-start"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{pick("رفع ملف Excel / CSV", "Upload Excel / CSV")}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadTemplate}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg hover:bg-muted text-foreground font-bold cursor-pointer text-start"
                  >
                    <Download className="w-3.5 h-3.5 text-indigo-600" />
                    <span>{pick("تحميل نموذج Excel جاهز", "Download Template")}</span>
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={openAdd}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black shadow-xs cursor-pointer transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>{pick("إضافة منطقة", "Add Zone")}</span>
            </button>

            <button
              type="button"
              onClick={handleToolbarEdit}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border bg-background hover:bg-muted text-foreground text-xs font-bold cursor-pointer transition-colors"
            >
              <Edit3 className="w-3.5 h-3.5 text-indigo-600" />
              <span>{pick("تعديل", "Edit")}</span>
            </button>

            <button
              type="button"
              onClick={handleToolbarTransfer}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border bg-background hover:bg-muted text-foreground text-xs font-bold cursor-pointer transition-colors"
            >
              <ArrowLeftRight className="w-3.5 h-3.5 text-indigo-600" />
              <span>{pick("تحويل منطقة", "Transfer Zone")}</span>
              {selectedIds.length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 text-[10px] font-mono">
                  {n(selectedIds.length)}
                </span>
              )}
            </button>

            <div ref={moreMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setMoreMenuOpen((o) => !o)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border bg-background hover:bg-muted text-foreground text-xs font-bold cursor-pointer transition-colors"
              >
                <MoreHorizontal className="w-4 h-4" />
                <span>{pick("المزيد", "More")}</span>
              </button>

              {moreMenuOpen && (
                <div className="absolute z-40 mt-1 end-0 w-48 rounded-xl border border-border bg-popover text-popover-foreground shadow-xl p-1.5 space-y-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => void handleBulkStatus(true)}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg hover:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-bold cursor-pointer text-start"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{pick("تفعيل المحدد", "Activate Selected")}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleBulkStatus(false)}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg hover:bg-amber-500/10 text-amber-700 dark:text-amber-300 font-bold cursor-pointer text-start"
                  >
                    <Ban className="w-3.5 h-3.5" />
                    <span>{pick("تعطيل المحدد", "Deactivate Selected")}</span>
                  </button>
                  <div className="border-t border-border/60 my-1" />
                  <button
                    type="button"
                    onClick={() => void handleBulkDelete()}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg hover:bg-rose-500/10 text-rose-600 font-bold cursor-pointer text-start"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{pick("حذف المحدد", "Delete Selected")}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Zones Table */}
        <div className="overflow-x-auto rounded-xl border border-border/70">
          <table className="w-full text-xs">
            <thead className="bg-muted/40 text-muted-foreground border-b border-border">
              <tr>
                <th className="p-3 text-center w-10">
                  <input
                    type="checkbox"
                    checked={allPageSelected}
                    onChange={toggleSelectAllPage}
                    className="rounded border-input accent-indigo-600 cursor-pointer"
                  />
                </th>
                <th className="p-3 text-center w-10">#</th>
                <th className="p-3 text-start">{pick("اسم المنطقة (عربي)", "Zone (Arabic)")}</th>
                <th className="p-3 text-start">{pick("اسم المنطقة (إنجليزي)", "Zone (English)")}</th>
                <th className="p-3 text-start">{pick("الفرع المرتبط", "Linked Branch")}</th>
                <th className="p-3 text-center">{pick("سعر التوصيل", "Delivery Fee")}</th>
                <th className="p-3 text-center">{pick("الحالة", "Status")}</th>
                <th className="p-3 text-center">{pick("تاريخ التحديث", "Updated At")}</th>
                <th className="p-3 text-end">{pick("إجراءات", "Actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {paginatedZones.map((z, idx) => {
                const rowNum = (safePage - 1) * pageSize + idx + 1;
                const checked = selectedSet.has(z.id);
                const upd = formatUpdatedDate(z.updatedAt);
                return (
                  <tr
                    key={z.id}
                    className={`transition ${
                      checked ? "bg-indigo-500/5" : "hover:bg-muted/30"
                    }`}
                  >
                    <td className="p-3 text-center">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleSelectOne(z.id)}
                        className="rounded border-input accent-indigo-600 cursor-pointer"
                      />
                    </td>
                    <td className="p-3 text-center font-mono text-muted-foreground">{n(rowNum)}</td>
                    <td className="p-3 font-black text-foreground">{z.nameAr}</td>
                    <td className="p-3 text-muted-foreground font-medium">{z.nameEn}</td>
                    <td className="p-3">
                      <span className="inline-flex items-center gap-1.5 font-bold text-foreground">
                        <Store className="w-3.5 h-3.5 text-indigo-600" />
                        {(() => {
                          const resolvedBr = resolveZoneBranch(z, branches);
                          return resolvedBr
                            ? pick(resolvedBr.name.ar, resolvedBr.name.en)
                            : pick(z.branchNameAr, z.branchNameEn);
                        })()}
                      </span>
                    </td>
                    <td className="p-3 text-center font-mono font-black text-foreground">
                      {money(z.deliveryFee)}
                    </td>
                    <td className="p-3 text-center">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateZone(z.id, { isActive: !z.isActive, updatedBy: actorName })
                        }
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer transition-colors ${
                          z.isActive
                            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25"
                            : "bg-rose-500/15 text-rose-700 dark:text-rose-300 hover:bg-rose-500/25"
                        }`}
                      >
                        {z.isActive ? pick("● مفعلة", "● Active") : pick("غير مفعلة", "Inactive")}
                      </button>
                    </td>
                    <td className="p-3 text-center font-mono text-[11px] text-muted-foreground">
                      <div>{upd.date}</div>
                      {upd.time && <div className="text-[10px] opacity-75">{upd.time}</div>}
                    </td>
                    <td className="p-3 text-end">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(z)}
                          className="p-1.5 rounded-lg text-indigo-600 hover:bg-indigo-500/10 cursor-pointer"
                          title={pick("تعديل المنطقة", "Edit zone")}
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedIds([z.id]);
                            setTransferTargetBranchId(z.branchId || branches[0]?.id || "");
                            setTransferModalOpen(true);
                          }}
                          className="p-1.5 rounded-lg text-sky-600 hover:bg-sky-500/10 cursor-pointer"
                          title={pick("تحويل إلى فرع آخر", "Transfer to another branch")}
                        >
                          <ArrowLeftRight className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (
                              confirm(
                                pick(`حذف المنطقة "${z.nameAr}"؟`, `Delete zone "${z.nameEn}"?`)
                              )
                            ) {
                              void onDeleteZone(z.id);
                            }
                          }}
                          className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                          title={pick("حذف", "Delete")}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {paginatedZones.length === 0 && (
                <tr>
                  <td colSpan={9} className="p-8 text-center text-muted-foreground">
                    {pick("لا توجد مناطق مطابقة للبحث", "No matching zones found")}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer (Matching Reference Mockup) */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs">
          <div className="text-muted-foreground font-medium">
            {pick(
              `عرض ${n(startIdx)} - ${n(endIdx)} من إجمالي ${n(filteredZones.length)} منطقة`,
              `Showing ${n(startIdx)} - ${n(endIdx)} of ${n(filteredZones.length)} zones`
            )}
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="size-8 rounded-lg border border-border bg-background hover:bg-muted disabled:opacity-40 flex items-center justify-center cursor-pointer"
            >
              {lang === "ar" ? (
                <ChevronRight className="w-4 h-4" />
              ) : (
                <ChevronLeft className="w-4 h-4" />
              )}
            </button>
            {Array.from({ length: totalPages }, (_, i) => i + 1)
              .slice(Math.max(0, safePage - 3), Math.min(totalPages, safePage + 2))
              .map((pNum) => (
                <button
                  key={pNum}
                  type="button"
                  onClick={() => setPage(pNum)}
                  className={`size-8 rounded-lg text-xs font-mono font-bold transition cursor-pointer ${
                    pNum === safePage
                      ? "bg-indigo-600 text-white shadow-xs"
                      : "border border-border bg-background hover:bg-muted text-foreground"
                  }`}
                >
                  {n(pNum)}
                </button>
              ))}
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="size-8 rounded-lg border border-border bg-background hover:bg-muted disabled:opacity-40 flex items-center justify-center cursor-pointer"
            >
              {lang === "ar" ? (
                <ChevronLeft className="w-4 h-4" />
              ) : (
                <ChevronRight className="w-4 h-4" />
              )}
            </button>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-muted-foreground font-medium">{pick("عرض", "Show")}</span>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
              className="rounded-lg border border-border bg-background px-2 py-1 text-xs font-mono font-bold"
            >
              <option value={10}>10</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
            </select>
          </div>
        </div>
      </div>

      {/* Add / Edit Zone Modal (Matching Reference Mockup Card) */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-5 shadow-2xl space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="text-base font-black flex items-center gap-2 text-foreground">
                <MapPin className="w-5 h-5 text-indigo-600" />
                {editingZone
                  ? pick("إضافة / تعديل منطقة", "Edit Delivery Zone")
                  : pick("إضافة / تعديل منطقة", "Add Delivery Zone")}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold mb-1.5">
                  {pick("اسم المنطقة (بالعربية)", "Zone Name (Arabic)")}{" "}
                  <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  value={nameAr}
                  onChange={(e) => setNameAr(e.target.value)}
                  placeholder={pick("مثال: مدينة العبور", "e.g. Obour City")}
                  className="w-full rounded-xl border border-border bg-background px-3 py-2.5 font-bold outline-none focus:ring-2 focus:ring-indigo-500/30"
                />
              </div>
              <div>
                <label className="block font-bold mb-1.5">
                  {pick("اسم المنطقة (بالإنجليزية)", "Zone Name (English)")}{" "}
                  <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  value={nameEn}
                  onChange={(e) => setNameEn(e.target.value)}
                  placeholder="Obour City"
                  className="w-full rounded-xl border border-border bg-background px-3 py-2.5 font-medium outline-none focus:ring-2 focus:ring-indigo-500/30"
                />
              </div>
            </div>

            <div>
              <label className="block font-bold mb-1.5">
                {pick("الفرع المرتبط", "Linked Branch")} <span className="text-rose-600">*</span>
              </label>
              <SearchableSelect
                value={branchId}
                onChange={setBranchId}
                searchPlaceholder={pick("ابحث عن الفرع...", "Search branch...")}
                options={branches.map((b) => ({
                  value: b.id,
                  label: pick(b.name.ar, b.name.en),
                  searchText: `${b.name.ar} ${b.name.en}`,
                }))}
              />
            </div>

            <div className="space-y-2">
              <label className="block font-bold">
                {pick("سعر التوصيل (ج.م)", "Delivery Fee (EGP)")}{" "}
                <span className="text-rose-600">*</span>
              </label>
              <div className="relative">
                <Coins className="w-4 h-4 text-muted-foreground absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={deliveryFee}
                  onChange={(e) => setDeliveryFee(e.target.value)}
                  className="w-full rounded-xl border border-border bg-background ps-9 pe-3 py-2.5 font-mono font-black outline-none focus:ring-2 focus:ring-indigo-500/30"
                />
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {[15, 20, 25, 30, 40].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setDeliveryFee(String(preset))}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold border transition cursor-pointer ${
                      Number(deliveryFee) === preset
                        ? "bg-indigo-600 text-white border-indigo-600"
                        : "bg-muted/50 text-foreground border-border hover:bg-muted"
                    }`}
                  >
                    {preset} {pick("ج.م", "EGP")}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block font-bold text-muted-foreground">
                {pick("حالة التفعيل", "Activation Status")}
              </label>
              <div
                onClick={() => setIsActive((v) => !v)}
                className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 cursor-pointer transition-colors ${
                  isActive
                    ? "bg-emerald-500/10 border-emerald-500/25"
                    : "bg-muted/50 border-border"
                }`}
              >
                <span
                  className={`font-black text-xs ${
                    isActive
                      ? "text-emerald-700 dark:text-emerald-300"
                      : "text-muted-foreground"
                  }`}
                >
                  {isActive ? pick("● مفعلة", "● Active") : pick("● غير مفعلة", "● Inactive")}
                </span>
                <Switch checked={isActive} onCheckedChange={setIsActive} />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
              <button
                type="button"
                disabled={!nameAr.trim() || !branchId || saving}
                onClick={() => void handleSave()}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-black text-xs shadow-sm cursor-pointer transition-colors"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{pick("حفظ", "Save")}</span>
              </button>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2.5 rounded-xl border border-border bg-background hover:bg-muted text-foreground font-bold text-xs cursor-pointer transition-colors"
              >
                {pick("إلغاء", "Cancel")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Transfer Zone(s) to Another Branch Modal */}
      {transferModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-5 shadow-2xl space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="text-base font-black flex items-center gap-2 text-foreground">
                <ArrowLeftRight className="w-5 h-5 text-indigo-600" />
                {pick("تحويل منطقة إلى فرع آخر", "Transfer Zone(s) to Branch")}
              </h3>
              <button
                type="button"
                onClick={() => setTransferModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-muted-foreground">
              {pick(
                `سيتم تحويل ${n(selectedIds.length)} منطقة محددة إلى الفرع الجديد المختار أدناه:`,
                `Transferring ${n(selectedIds.length)} selected zone(s) to the target branch below:`
              )}
            </p>

            <div>
              <label className="block font-bold mb-1.5">
                {pick("الفرع الجديد *", "Target Branch *")}
              </label>
              <SearchableSelect
                value={transferTargetBranchId}
                onChange={setTransferTargetBranchId}
                searchPlaceholder={pick("ابحث عن الفرع...", "Search branch...")}
                options={branches.map((b) => ({
                  value: b.id,
                  label: pick(b.name.ar, b.name.en),
                  searchText: `${b.name.ar} ${b.name.en}`,
                }))}
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
              <button
                type="button"
                disabled={!transferTargetBranchId || transferring}
                onClick={() => void handleConfirmTransfer()}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-black text-xs shadow-sm cursor-pointer"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                <span>{pick("تأكيد التحويل", "Confirm Transfer")}</span>
              </button>
              <button
                type="button"
                onClick={() => setTransferModalOpen(false)}
                className="px-4 py-2.5 rounded-xl border border-border bg-background hover:bg-muted text-foreground font-bold text-xs cursor-pointer"
              >
                {pick("إلغاء", "Cancel")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
