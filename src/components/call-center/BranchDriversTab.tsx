import { useState, useMemo, useEffect } from "react";
import {
  Bike,
  Plus,
  Edit3,
  Trash2,
  Phone,
  MessageCircle,
  CheckCircle2,
  Coins,
  Search,
  X,
  Save,
  Truck,
  Ban,
  Store,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { Switch } from "@/components/ui/switch";
import {
  useCallCenterStore,
  useDeliveryDrivers,
  resolveDriverBranch,
  orderMatchesBranch,
  type DeliveryDriver,
} from "@/lib/call-center-store";
import type { Branch } from "@/lib/inventory-store";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

interface Props {
  branchId: string;
  branchName: { ar: string; en: string };
  branches: Branch[];
  actorName: string;
}

const VEHICLE_OPTIONS = [
  { id: "موتوسيكل", ar: "موتوسيكل", en: "Motorcycle" },
  { id: "سكوتر", ar: "سكوتر", en: "Scooter" },
  { id: "سيارة", ar: "سيارة", en: "Car" },
  { id: "دراجة", ar: "دراجة", en: "Bicycle" },
];

export function BranchDriversTab({ branchId, branchName, branches, actorName }: Props) {
  const { pick, money, n } = useI18n();
  const { drivers, addDriver, updateDriver, deleteDriver } = useDeliveryDrivers();
  const { orders, markOrderCashed } = useCallCenterStore();

  const [liveBranches, setLiveBranches] = useState<Branch[]>([]);

  useEffect(() => {
    let active = true;
    const loadBranches = async () => {
      try {
        const { data, error } = await supabase
          .from("branches")
          .select("id, code, name_ar, name_en, is_active")
          .eq("is_active", true)
          .order("created_at", { ascending: true });
        if (!error && Array.isArray(data) && active) {
          setLiveBranches(
            data.map((b: any) => ({
              id: String(b.id),
              code: b.code ? String(b.code) : String(b.id),
              name: {
                ar: String(b.name_ar || b.code || b.id || ""),
                en: String(b.name_en || b.name_ar || b.code || b.id || ""),
              },
              isActive: b.is_active !== false,
            })) as Branch[]
          );
        }
      } catch {}
    };
    loadBranches();
    const { data: authSub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" || event === "INITIAL_SESSION" || event === "TOKEN_REFRESHED") {
        loadBranches();
      }
    });
    return () => {
      active = false;
      authSub?.subscription?.unsubscribe();
    };
  }, []);

  const effectiveBranches = useMemo(() => {
    if (liveBranches.length > 0) return liveBranches;
    return branches;
  }, [liveBranches, branches]);

  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingDriver, setEditingDriver] = useState<DeliveryDriver | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [vehicle, setVehicle] = useState("موتوسيكل");
  const [driverBranchId, setDriverBranchId] = useState(branchId === "all" ? effectiveBranches[0]?.id || "" : branchId);
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [settlingId, setSettlingId] = useState<string | null>(null);

  const matchesBranch = (d: DeliveryDriver, targetBranchId: string) => {
    if (targetBranchId === "all") return true;
    const t = targetBranchId.trim().toLowerCase();
    const resolved = resolveDriverBranch(d, effectiveBranches);
    if (resolved) {
      if (resolved.id.toLowerCase() === t) return true;
      if ((resolved.code || "").toLowerCase() === t) return true;
    }
    return (d.branchId || "").trim().toLowerCase() === t;
  };

  const branchDrivers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return drivers.filter((d) => {
      if (!matchesBranch(d, branchId)) {
        return false;
      }
      if (!q) return true;
      return (
        d.name.toLowerCase().includes(q) ||
        d.phone.includes(q) ||
        (d.vehicle || "").toLowerCase().includes(q)
      );
    });
  }, [drivers, effectiveBranches, branchId, search]);

  const driverStatsMap = useMemo(() => {
    const map = new Map<
      string,
      { onRoad: number; delivered: number; uncashedCount: number; uncashedAmount: number; uncashedIds: string[] }
    >();
    for (const o of orders) {
      if (!o.driverName) continue;
      if (!orderMatchesBranch(o, branchId, effectiveBranches)) continue;
      const key = o.driverName.trim().toLowerCase();
      if (!map.has(key)) {
        map.set(key, { onRoad: 0, delivered: 0, uncashedCount: 0, uncashedAmount: 0, uncashedIds: [] });
      }
      const st = map.get(key)!;
      if (o.status === "out_for_delivery") st.onRoad += 1;
      if (o.status === "delivered") {
        st.delivered += 1;
        if (!o.isCashed) {
          st.uncashedCount += 1;
          st.uncashedAmount += Number(o.totalAmount || 0);
          st.uncashedIds.push(o.id);
        }
      }
    }
    return map;
  }, [orders, branchId, effectiveBranches]);

  const totalOnRoad = Array.from(driverStatsMap.values()).reduce((s, v) => s + v.onRoad, 0);
  const totalUncashed = Array.from(driverStatsMap.values()).reduce((s, v) => s + v.uncashedAmount, 0);
  const activeCount = branchDrivers.filter((d) => d.isActive).length;

  const openAdd = () => {
    setEditingDriver(null);
    setName("");
    setPhone("");
    setVehicle("موتوسيكل");
    const matched = effectiveBranches.find(
      (b) => b.id.toLowerCase() === branchId.toLowerCase() || (b.code || "").toLowerCase() === branchId.toLowerCase()
    );
    setDriverBranchId(branchId === "all" ? effectiveBranches[0]?.id || "" : matched?.id || branchId);
    setIsActive(true);
    setModalOpen(true);
  };

  const openEdit = (d: DeliveryDriver) => {
    const resolved = resolveDriverBranch(d, effectiveBranches);
    setEditingDriver(d);
    setName(d.name);
    setPhone(d.phone);
    setVehicle(d.vehicle || "موتوسيكل");
    setDriverBranchId(resolved?.id || d.branchId);
    setIsActive(d.isActive);
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (!name.trim() || !phone.trim()) return;
    setSaving(true);
    try {
      const br = effectiveBranches.find(
        (b) => b.id === driverBranchId || (b.code || "").toLowerCase() === driverBranchId.toLowerCase()
      );
      const payload = {
        name: name.trim(),
        phone: phone.trim(),
        vehicle,
        branchId: driverBranchId || branchId,
        branchNameAr: br?.name.ar || branchName.ar,
        branchNameEn: br?.name.en || branchName.en,
        isActive,
      };
      if (editingDriver) {
        await updateDriver(editingDriver.id, payload);
        toast.success(pick(`تم تحديث بيانات الطيار "${payload.name}"`, `Driver "${payload.name}" updated`));
      } else {
        await addDriver(payload);
        toast.success(pick(`تم إضافة الطيار "${payload.name}"`, `Driver "${payload.name}" added`));
      }
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleSettleDriver = async (d: DeliveryDriver) => {
    const st = driverStatsMap.get(d.name.trim().toLowerCase());
    if (!st || st.uncashedIds.length === 0) return;
    setSettlingId(d.id);
    try {
      for (const orderId of st.uncashedIds) {
        await markOrderCashed(orderId, actorName);
      }
      toast.success(
        pick(
          `تم تكييش وتحصيل ${n(st.uncashedIds.length)} أوردر من ${d.name} (${money(st.uncashedAmount)})`,
          `Settled ${n(st.uncashedIds.length)} orders from ${d.name} (${money(st.uncashedAmount)})`
        )
      );
    } finally {
      setSettlingId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-indigo-200/80 dark:border-indigo-900/60 bg-indigo-50/70 dark:bg-indigo-950/25 p-4 flex items-center justify-between shadow-xs">
          <div>
            <p className="text-2xl font-black font-mono text-foreground">{n(branchDrivers.length)}</p>
            <p className="text-xs font-bold text-muted-foreground">{pick("إجمالي الطيارين", "Total Drivers")}</p>
          </div>
          <div className="size-10 rounded-xl bg-indigo-500/15 text-indigo-600 flex items-center justify-center">
            <Bike className="w-5 h-5" />
          </div>
        </div>

        <div className="rounded-2xl border border-emerald-200/80 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/25 p-4 flex items-center justify-between shadow-xs">
          <div>
            <p className="text-2xl font-black font-mono text-emerald-700 dark:text-emerald-300">{n(activeCount)}</p>
            <p className="text-xs font-bold text-muted-foreground">{pick("طيارين متاحين", "Active Drivers")}</p>
          </div>
          <div className="size-10 rounded-xl bg-emerald-500/15 text-emerald-600 flex items-center justify-center">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>

        <div className="rounded-2xl border border-sky-200/80 dark:border-sky-900/60 bg-sky-50/70 dark:bg-sky-950/25 p-4 flex items-center justify-between shadow-xs">
          <div>
            <p className="text-2xl font-black font-mono text-sky-700 dark:text-sky-300">{n(totalOnRoad)}</p>
            <p className="text-xs font-bold text-muted-foreground">{pick("أوردرات مع الطيارين", "Out for Delivery")}</p>
          </div>
          <div className="size-10 rounded-xl bg-sky-500/15 text-sky-600 flex items-center justify-center">
            <Truck className="w-5 h-5" />
          </div>
        </div>

        <div className="rounded-2xl border border-amber-200/80 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/25 p-4 flex items-center justify-between shadow-xs">
          <div>
            <p className="text-xl font-black font-mono text-amber-700 dark:text-amber-300">{money(totalUncashed)}</p>
            <p className="text-xs font-bold text-muted-foreground">{pick("كاش مستحق للتوريد", "Pending COD Cash")}</p>
          </div>
          <div className="size-10 rounded-xl bg-amber-500/15 text-amber-600 flex items-center justify-center">
            <Coins className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Controls & Drivers Table */}
      <div className="rounded-2xl border border-border/80 bg-card p-4 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-4 h-4 absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={pick("ابحث باسم الطيار أو الهاتف...", "Search driver name or phone...")}
              className="w-full ps-9 pe-3 py-2 rounded-xl border border-border bg-background text-xs outline-none focus:ring-2 focus:ring-primary/30"
            />
          </div>

          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary hover:opacity-90 text-primary-foreground text-xs font-black shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{pick("إضافة طيار جديد", "Add Driver")}</span>
          </button>
        </div>

        <div className="overflow-x-auto rounded-xl border border-border/70">
          <table className="w-full text-xs">
            <thead className="bg-muted/40 text-muted-foreground border-b border-border">
              <tr>
                <th className="p-3 text-center w-10">#</th>
                <th className="p-3 text-start">{pick("الطيار / المندوب", "Driver")}</th>
                <th className="p-3 text-start">{pick("الهاتف", "Phone")}</th>
                <th className="p-3 text-start">{pick("الفرع", "Branch")}</th>
                <th className="p-3 text-center">{pick("المركبة", "Vehicle")}</th>
                <th className="p-3 text-center">{pick("في الطريق", "On Road")}</th>
                <th className="p-3 text-center">{pick("تم تسليمه", "Delivered")}</th>
                <th className="p-3 text-center">{pick("كاش مستحق", "COD Owed")}</th>
                <th className="p-3 text-center">{pick("الحالة", "Status")}</th>
                <th className="p-3 text-end">{pick("إجراءات", "Actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {branchDrivers.map((d, idx) => {
                const st = driverStatsMap.get(d.name.trim().toLowerCase()) || {
                  onRoad: 0,
                  delivered: 0,
                  uncashedCount: 0,
                  uncashedAmount: 0,
                  uncashedIds: [],
                };
                const resolvedBr = resolveDriverBranch(d, effectiveBranches);
                return (
                  <tr key={d.id} className="hover:bg-muted/30 transition">
                    <td className="p-3 text-center font-mono text-muted-foreground">{n(idx + 1)}</td>
                    <td className="p-3 font-black text-foreground">{d.name}</td>
                    <td className="p-3">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-bold" dir="ltr">{d.phone}</span>
                        <a
                          href={`tel:${d.phone}`}
                          className="p-1 rounded-md bg-sky-500/15 text-sky-600 hover:bg-sky-500/25"
                          title={pick("اتصال", "Call")}
                        >
                          <Phone className="w-3 h-3" />
                        </a>
                        <a
                          href={`https://wa.me/2${d.phone.replace(/^0/, "").replace(/\s+/g, "")}`}
                          target="_blank"
                          rel="noreferrer"
                          className="p-1 rounded-md bg-emerald-500/15 text-emerald-600 hover:bg-emerald-500/25"
                          title={pick("واتساب", "WhatsApp")}
                        >
                          <MessageCircle className="w-3 h-3" />
                        </a>
                      </div>
                    </td>
                    <td className="p-3">
                      <span className="inline-flex items-center gap-1 font-semibold text-foreground/90">
                        <Store className="w-3 h-3 text-primary" />
                        {resolvedBr ? pick(resolvedBr.name.ar, resolvedBr.name.en) : pick(d.branchNameAr || d.branchId, d.branchNameEn || d.branchId)}
                      </span>
                    </td>
                    <td className="p-3 text-center font-semibold text-muted-foreground">{d.vehicle || "—"}</td>
                    <td className="p-3 text-center">
                      <span className={`px-2 py-0.5 rounded-full font-mono font-bold text-[11px] ${st.onRoad > 0 ? "bg-sky-500/15 text-sky-700 dark:text-sky-300" : "bg-muted text-muted-foreground"}`}>
                        {n(st.onRoad)}
                      </span>
                    </td>
                    <td className="p-3 text-center font-mono font-bold text-emerald-700 dark:text-emerald-300">
                      {n(st.delivered)}
                    </td>
                    <td className="p-3 text-center">
                      {st.uncashedAmount > 0 ? (
                        <button
                          type="button"
                          disabled={settlingId === d.id}
                          onClick={() => void handleSettleDriver(d)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-800 dark:text-amber-300 font-mono font-black text-[11px] cursor-pointer disabled:opacity-50"
                          title={pick("اضغط لتكييش وتحصيل المبلغ", "Click to settle cash")}
                        >
                          <Coins className="w-3 h-3" />
                          <span>{money(st.uncashedAmount)}</span>
                        </button>
                      ) : (
                        <span className="font-mono text-muted-foreground">{money(0)}</span>
                      )}
                    </td>
                    <td className="p-3 text-center">
                      <button
                        type="button"
                        onClick={() => void updateDriver(d.id, { isActive: !d.isActive })}
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold cursor-pointer ${
                          d.isActive
                            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                            : "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                        }`}
                      >
                        {d.isActive ? pick("● متاح", "● Active") : pick("غير متاح", "Inactive")}
                      </button>
                    </td>
                    <td className="p-3 text-end">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(d)}
                          className="p-1.5 rounded-lg text-primary hover:bg-primary/10 cursor-pointer"
                          title={pick("تعديل", "Edit")}
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (confirm(pick(`حذف الطيار "${d.name}"؟`, `Delete driver "${d.name}"?`))) {
                              void deleteDriver(d.id);
                              toast.success(pick("تم حذف الطيار", "Driver deleted"));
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
              {branchDrivers.length === 0 && (
                <tr>
                  <td colSpan={10} className="p-10 text-center text-muted-foreground space-y-2">
                    <Ban className="w-7 h-7 mx-auto opacity-35" />
                    <div>{pick("لا يوجد طيارين مسجلين لهذا الفرع حالياً", "No drivers registered for this branch yet")}</div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Driver Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-5 shadow-2xl space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="text-base font-black flex items-center gap-2 text-foreground">
                <Bike className="w-5 h-5 text-primary" />
                {editingDriver ? pick("تعديل بيانات الطيار", "Edit Driver") : pick("إضافة طيار جديد", "Add New Driver")}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block font-bold mb-1">{pick("اسم الطيار *", "Driver Name *")}</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={pick("مثال: أحمد حسن", "e.g. Ahmed Hassan")}
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 font-bold"
                />
              </div>

              <div>
                <label className="block font-bold mb-1">{pick("رقم الهاتف *", "Phone Number *")}</label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="01012345678"
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 font-mono font-bold"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">{pick("الفرع", "Branch")}</label>
                  <select
                    value={driverBranchId}
                    onChange={(e) => setDriverBranchId(e.target.value)}
                    className="w-full rounded-xl border border-border bg-background px-3 py-2 font-bold"
                  >
                    {effectiveBranches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {pick(b.name.ar, b.name.en)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold mb-1">{pick("المركبة", "Vehicle")}</label>
                  <select
                    value={vehicle}
                    onChange={(e) => setVehicle(e.target.value)}
                    className="w-full rounded-xl border border-border bg-background px-3 py-2 font-bold"
                  >
                    {VEHICLE_OPTIONS.map((v) => (
                      <option key={v.id} value={v.id}>
                        {pick(v.ar, v.en)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div
                onClick={() => setIsActive((v) => !v)}
                className="flex items-center justify-between rounded-xl border border-border bg-muted/30 px-3 py-2.5 cursor-pointer"
              >
                <span className="font-bold">
                  {isActive ? pick("متاح لاستلام الطلبات", "Available for deliveries") : pick("غير متاح حالياً", "Unavailable")}
                </span>
                <Switch checked={isActive} onCheckedChange={setIsActive} />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
              <button
                type="button"
                disabled={!name.trim() || !phone.trim() || saving}
                onClick={() => void handleSave()}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-primary hover:opacity-90 disabled:opacity-50 text-primary-foreground font-black cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                {pick("حفظ", "Save")}
              </button>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-border bg-background hover:bg-muted font-bold cursor-pointer"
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
