import { useState, useMemo } from "react";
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
} from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { Btn } from "@/components/kit";
import { SearchableSelect } from "@/components/ui/SearchableSelect";
import type { Branch } from "@/lib/inventory-store";
import type { DeliveryZone } from "@/lib/call-center-store";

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
  const { pick, money, n } = useI18n();
  const [search, setSearch] = useState("");
  const [branchFilter, setBranchFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");

  // Add / Edit Zone Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingZone, setEditingZone] = useState<DeliveryZone | null>(null);
  const [nameAr, setNameAr] = useState("");
  const [nameEn, setNameEn] = useState("");
  const [branchId, setBranchId] = useState(branches[0]?.id || "");
  const [deliveryFee, setDeliveryFee] = useState("25");
  const [isActive, setIsActive] = useState(true);

  const activeCount = useMemo(() => zones.filter((z) => z.isActive).length, [zones]);
  const inactiveCount = zones.length - activeCount;

  const filteredZones = useMemo(() => {
    const q = search.trim().toLowerCase();
    return zones.filter((z) => {
      if (branchFilter !== "all" && z.branchId !== branchFilter) return false;
      if (statusFilter === "active" && !z.isActive) return false;
      if (statusFilter === "inactive" && z.isActive) return false;
      if (!q) return true;
      return (
        z.nameAr.toLowerCase().includes(q) ||
        z.nameEn.toLowerCase().includes(q) ||
        z.branchNameAr.toLowerCase().includes(q)
      );
    });
  }, [zones, search, branchFilter, statusFilter]);

  const openAdd = () => {
    setEditingZone(null);
    setNameAr("");
    setNameEn("");
    setBranchId(branches[0]?.id || "");
    setDeliveryFee("25");
    setIsActive(true);
    setModalOpen(true);
  };

  const openEdit = (z: DeliveryZone) => {
    setEditingZone(z);
    setNameAr(z.nameAr);
    setNameEn(z.nameEn);
    setBranchId(z.branchId);
    setDeliveryFee(String(z.deliveryFee));
    setIsActive(z.isActive);
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (!nameAr.trim() || !branchId) return;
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
    } else {
      await onAddZone(payload);
    }
    setModalOpen(false);
  };

  return (
    <div className="space-y-5">
      {/* 4 KPI Cards (Matching Delivery Zones Mockup) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-blue-200/80 bg-blue-50/70 dark:bg-blue-950/25 p-4 flex items-center justify-between">
          <div>
            <p className="text-2xl font-black font-mono">{n(zones.length)}</p>
            <p className="text-xs font-bold text-muted-foreground">{pick("إجمالي المناطق", "Total Zones")}</p>
          </div>
          <MapPin className="w-6 h-6 text-blue-600" />
        </div>
        <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/70 dark:bg-emerald-950/25 p-4 flex items-center justify-between">
          <div>
            <p className="text-2xl font-black font-mono text-emerald-700 dark:text-emerald-300">{n(activeCount)}</p>
            <p className="text-xs font-bold text-muted-foreground">{pick("مناطق مفعلة", "Active Zones")}</p>
          </div>
          <CheckCircle2 className="w-6 h-6 text-emerald-600" />
        </div>
        <div className="rounded-2xl border border-purple-200/80 bg-purple-50/70 dark:bg-purple-950/25 p-4 flex items-center justify-between">
          <div>
            <p className="text-2xl font-black font-mono text-purple-700 dark:text-purple-300">{n(inactiveCount)}</p>
            <p className="text-xs font-bold text-muted-foreground">{pick("مناطق غير مفعلة", "Inactive Zones")}</p>
          </div>
          <Ban className="w-6 h-6 text-purple-600" />
        </div>
        <div className="rounded-2xl border border-sky-200/80 bg-sky-50/70 dark:bg-sky-950/25 p-4 flex items-center justify-between">
          <div>
            <p className="text-2xl font-black font-mono">{n(branches.length)}</p>
            <p className="text-xs font-bold text-muted-foreground">{pick("عدد الفروع", "Branches")}</p>
          </div>
          <Truck className="w-6 h-6 text-sky-600" />
        </div>
      </div>

      {/* Controls & Zones Table */}
      <div className="rounded-2xl border border-border/80 bg-card p-4 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[260px]">
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <Search className="w-4 h-4 absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={pick("البحث عن منطقة (عربي أو إنجليزي)...", "Search zone (Arabic or English)...")}
                className="w-full ps-9 pe-3 py-2 rounded-xl border border-border bg-background text-xs"
              />
            </div>

            <select
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              className="rounded-xl border border-border bg-background px-3 py-2 text-xs font-bold"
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
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="rounded-xl border border-border bg-background px-3 py-2 text-xs font-bold"
            >
              <option value="all">{pick("الحالة: الكل", "Status: All")}</option>
              <option value="active">{pick("مفعلة", "Active")}</option>
              <option value="inactive">{pick("غير مفعلة", "Inactive")}</option>
            </select>

            {(search || branchFilter !== "all" || statusFilter !== "all") && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setBranchFilter("all");
                  setStatusFilter("all");
                }}
                className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                {pick("إعادة تعيين", "Reset")}
              </button>
            )}
          </div>

          <Btn variant="solid" size="sm" onClick={openAdd} className="gap-1.5 text-xs">
            <Plus className="w-4 h-4" />
            {pick("إضافة منطقة جديدة", "Add New Zone")}
          </Btn>
        </div>

        <div className="overflow-x-auto rounded-xl border border-border/70">
          <table className="w-full text-xs">
            <thead className="bg-muted/40 text-muted-foreground border-b border-border">
              <tr>
                <th className="p-3 text-start">#</th>
                <th className="p-3 text-start">{pick("اسم المنطقة (عربي)", "Zone (AR)")}</th>
                <th className="p-3 text-start">{pick("اسم المنطقة (إنجليزي)", "Zone (EN)")}</th>
                <th className="p-3 text-start">{pick("الفرع المرتبط", "Linked Branch")}</th>
                <th className="p-3 text-center">{pick("سعر التوصيل", "Delivery Fee")}</th>
                <th className="p-3 text-center">{pick("الحالة", "Status")}</th>
                <th className="p-3 text-center">{pick("تاريخ التحديث", "Updated")}</th>
                <th className="p-3 text-end">{pick("إجراءات", "Actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {filteredZones.map((z, idx) => (
                <tr key={z.id} className="hover:bg-muted/30 transition">
                  <td className="p-3 font-mono text-muted-foreground">{idx + 1}</td>
                  <td className="p-3 font-bold text-foreground">{z.nameAr}</td>
                  <td className="p-3 text-muted-foreground">{z.nameEn}</td>
                  <td className="p-3">
                    <span className="inline-flex items-center gap-1.5 font-bold text-foreground">
                      <Store className="w-3.5 h-3.5 text-primary" />
                      {pick(z.branchNameAr, z.branchNameEn)}
                    </span>
                  </td>
                  <td className="p-3 text-center font-mono font-black text-primary">
                    {money(z.deliveryFee)}
                  </td>
                  <td className="p-3 text-center">
                    <button
                      type="button"
                      onClick={() => onUpdateZone(z.id, { isActive: !z.isActive, updatedBy: actorName })}
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold cursor-pointer ${
                        z.isActive
                          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                          : "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                      }`}
                    >
                      {z.isActive ? pick("● مفعلة", "● Active") : pick("● غير مفعلة", "● Inactive")}
                    </button>
                  </td>
                  <td className="p-3 text-center font-mono text-[11px] text-muted-foreground">
                    {new Date(z.updatedAt).toLocaleDateString()}
                  </td>
                  <td className="p-3 text-end">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(z)}
                        className="px-2 py-1 rounded-lg bg-primary/10 text-primary hover:bg-primary/20 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        title={pick("تعديل الاسم / السعر / تحويل الفرع", "Edit / Transfer Branch")}
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>{pick("تعديل / تحويل", "Edit / Transfer")}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (confirm(pick(`حذف المنطقة "${z.nameAr}"؟`, `Delete zone "${z.nameEn}"?`))) {
                            onDeleteZone(z.id);
                          }
                        }}
                        className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {filteredZones.length === 0 && (
                <tr>
                  <td colSpan={8} className="p-8 text-center text-muted-foreground">
                    {pick("لا توجد مناطق مطابقة للبحث", "No matching zones found")}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit / Transfer Zone Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-5 shadow-2xl space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="text-base font-black flex items-center gap-2">
                <ArrowLeftRight className="w-4 h-4 text-primary" />
                {editingZone
                  ? pick("تعديل / تحويل منطقة توصيل", "Edit / Transfer Delivery Zone")
                  : pick("إضافة منطقة توصيل جديدة", "Add New Delivery Zone")}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)} className="p-1 rounded hover:bg-muted cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold mb-1">{pick("اسم المنطقة (بالعربية) *", "Zone Name (Arabic) *")}</label>
                <input
                  type="text"
                  value={nameAr}
                  onChange={(e) => setNameAr(e.target.value)}
                  placeholder={pick("مثال: ميدان لبنان", "e.g. Lebanon Square")}
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 font-bold"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">{pick("اسم المنطقة (بالإنجليزية)", "Zone Name (English)")}</label>
                <input
                  type="text"
                  value={nameEn}
                  onChange={(e) => setNameEn(e.target.value)}
                  placeholder="Lebanon Square"
                  className="w-full rounded-xl border border-border bg-background px-3 py-2"
                />
              </div>
            </div>

            <div>
              <label className="block font-bold mb-1">{pick("الفرع المرتبط *", "Linked Branch *")}</label>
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

            <div>
              <label className="block font-bold mb-1">{pick("سعر التوصيل (ج.م) *", "Delivery Fee (EGP) *")}</label>
              <input
                type="number"
                min={0}
                value={deliveryFee}
                onChange={(e) => setDeliveryFee(e.target.value)}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 font-mono font-bold"
              />
            </div>

            <label className="flex items-center justify-between rounded-xl bg-emerald-500/10 border border-emerald-500/25 px-3 py-2.5 cursor-pointer">
              <span className="font-bold text-emerald-800 dark:text-emerald-200">
                {pick("حالة التفعيل (متاحة للاستخدام في الكول سنتر)", "Active Status")}
              </span>
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="accent-emerald-600 size-4"
              />
            </label>

            <div className="flex justify-end gap-2 pt-2 border-t border-border">
              <Btn variant="outline" onClick={() => setModalOpen(false)}>
                {pick("إلغاء", "Cancel")}
              </Btn>
              <Btn variant="solid" disabled={!nameAr.trim() || !branchId} onClick={handleSave}>
                {pick("حفظ", "Save Zone")}
              </Btn>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
