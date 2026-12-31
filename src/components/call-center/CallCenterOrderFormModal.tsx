import { useState, useMemo, useEffect } from "react";
import {
  User,
  Phone,
  MapPin,
  Search,
  Plus,
  Minus,
  Trash2,
  X,
  Send,
  Save,
  CheckCircle2,
  Tag,
  Truck,
  CreditCard,
  StickyNote,
  Package,
  ShoppingBag,
  ShoppingCart,
  RotateCcw,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { Btn } from "@/components/kit";
import { SearchableSelect } from "@/components/ui/SearchableSelect";
import {
  getEffectiveProductBranchIds,
  resolveProductImage,
  type Branch,
  type InventoryCategory,
  type InventoryProduct,
} from "@/lib/inventory-store";
import type { PartnerItem } from "@/lib/partners-store";
import {
  computeOrderTotals,
  resolveZoneBranch,
  useCallCenterPaymentMethods,
  type CallCenterOrder,
  type CallCenterOrderItem,
  type DeliveryZone,
} from "@/lib/call-center-store";

interface Props {
  asPage?: boolean;
  editingOrder?: CallCenterOrder | null;
  zones: DeliveryZone[];
  branches: Branch[];
  products: InventoryProduct[];
  categories?: InventoryCategory[];
  customers: PartnerItem[];
  existingOrders: CallCenterOrder[];
  agentName: string;
  agentId?: string;
  onClose: () => void;
  onSubmit: (data: {
    isEdit: boolean;
    orderId?: string;
    payload: Omit<
      CallCenterOrder,
      "id" | "orderNumber" | "subtotal" | "discountAmount" | "totalAmount" | "isCashed" | "editHistory" | "createdAt" | "updatedAt"
    >;
  }) => Promise<void>;
}

function normalizeEgyptPhone(raw: string): string {
  // Convert Arabic-Indic / Persian digits to ASCII digits
  let s = String(raw || "")
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/\D/g, "");
  // Strip Egypt country code prefix (0020 or 20) when pasted
  if (s.startsWith("0020") && s.length > 11) {
    s = "0" + s.slice(4);
  } else if (s.startsWith("20") && s.length >= 12) {
    s = "0" + s.slice(2);
  }
  return s.slice(0, 11);
}

export function CallCenterOrderFormModal({
  asPage = false,
  editingOrder,
  zones,
  branches,
  products,
  categories = [],
  customers,
  existingOrders,
  agentName,
  agentId,
  onClose,
  onSubmit,
}: Props) {
  const { pick, money, n, lang } = useI18n();
  const { paymentMethods } = useCallCenterPaymentMethods();
  const isEdit = Boolean(editingOrder);
  const itemsLocked = Boolean(
    editingOrder &&
      (editingOrder.status === "out_for_delivery" || editingOrder.status === "delivered")
  );

  // Customer & Phone lookup
  const [phoneLookup, setPhoneLookup] = useState(editingOrder?.phonePrimary || "");
  const [customerFound, setCustomerFound] = useState(Boolean(editingOrder?.customerId));
  const [customerId, setCustomerId] = useState<string | undefined>(editingOrder?.customerId);
  const [customerName, setCustomerName] = useState(editingOrder?.customerName || "");
  const [phonePrimary, setPhonePrimary] = useState(editingOrder?.phonePrimary || "");
  const [phoneSecondary, setPhoneSecondary] = useState(editingOrder?.phoneSecondary || "");

  // Address
  const [address, setAddress] = useState(editingOrder?.address || "");
  const [building, setBuilding] = useState(editingOrder?.building || "");
  const [floor, setFloor] = useState(editingOrder?.floor || "");
  const [apartment, setApartment] = useState(editingOrder?.apartment || "");
  const [landmark, setLandmark] = useState(editingOrder?.landmark || "");

  // Zone & Branch
  const activeZones = useMemo(() => zones.filter((z) => z.isActive), [zones]);
  const [zoneId, setZoneId] = useState(editingOrder?.zoneId || activeZones[0]?.id || "");
  const [branchId, setBranchId] = useState(() => {
    if (editingOrder?.branchId) return editingOrder.branchId;
    if (activeZones[0]) {
      return resolveZoneBranch(activeZones[0], branches)?.id || activeZones[0].branchId;
    }
    return branches[0]?.id || "";
  });
  const [deliveryFee, setDeliveryFee] = useState<number>(
    editingOrder?.deliveryFee ?? activeZones[0]?.deliveryFee ?? 25
  );
  const [autoLinkedZone, setAutoLinkedZone] = useState(!isEdit);

  // Items / Mini POS
  const [items, setItems] = useState<CallCenterOrderItem[]>(editingOrder?.items || []);
  const [prodQuery, setProdQuery] = useState("");
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("all");

  // Discounts & Payment
  const [discountType, setDiscountType] = useState<"fixed" | "percent">(
    editingOrder?.discountType || "fixed"
  );
  const [discountValue, setDiscountValue] = useState<number>(editingOrder?.discountValue || 0);
  const [hasDeliveryDiscount, setHasDeliveryDiscount] = useState<boolean>(
    Boolean(editingOrder && editingOrder.deliveryDiscount > 0)
  );
  const [deliveryDiscount, setDeliveryDiscount] = useState<number>(
    editingOrder?.deliveryDiscount || 0
  );
  const [paymentMethod, setPaymentMethod] = useState<string>(
    editingOrder?.paymentMethod || "cash"
  );
  const [notes, setNotes] = useState(editingOrder?.notes || "");
  const [saving, setSaving] = useState(false);

  // Auto-lookup customer by phone number
  useEffect(() => {
    const clean = phoneLookup.replace(/\s+/g, "").trim();
    if (clean.length < 7 || isEdit) return;
    setPhonePrimary(clean);

    // Search previous call center orders first for address & zone history
    const prevOrder = existingOrders.find(
      (o) => o.phonePrimary.replace(/\s+/g, "") === clean || o.phoneSecondary?.replace(/\s+/g, "") === clean
    );
    if (prevOrder) {
      setCustomerFound(true);
      setCustomerName(prevOrder.customerName);
      if (prevOrder.phoneSecondary) setPhoneSecondary(prevOrder.phoneSecondary);
      setAddress(prevOrder.address);
      if (prevOrder.building) setBuilding(prevOrder.building);
      if (prevOrder.floor) setFloor(prevOrder.floor);
      if (prevOrder.apartment) setApartment(prevOrder.apartment);
      if (prevOrder.landmark) setLandmark(prevOrder.landmark);
      if (prevOrder.zoneId) {
        const z = zones.find((x) => x.id === prevOrder.zoneId);
        if (z) {
          setZoneId(z.id);
          const resolvedBr = resolveZoneBranch(z, branches);
          setBranchId(resolvedBr?.id || z.branchId);
          setDeliveryFee(z.deliveryFee);
          setAutoLinkedZone(true);
        }
      }
      return;
    }

    // Fallback to ERP partners/customers
    const partner = customers.find(
      (c) => (c.phone || "").replace(/\s+/g, "").includes(clean)
    );
    if (partner) {
      setCustomerFound(true);
      setCustomerId(partner.id);
      setCustomerName(pick(partner.name.ar, partner.name.en));
      if (partner.address?.ar || partner.address?.en) {
        setAddress(pick(partner.address.ar, partner.address.en));
      }
    } else {
      setCustomerFound(false);
    }
  }, [phoneLookup, isEdit, existingOrders, customers, zones, pick]);

  const handleZoneChange = (newZoneId: string) => {
    setZoneId(newZoneId);
    const z = zones.find((x) => x.id === newZoneId);
    if (z) {
      const resolvedBr = resolveZoneBranch(z, branches);
      setBranchId(resolvedBr?.id || z.branchId);
      setDeliveryFee(z.deliveryFee);
      setSelectedCategoryId("all");
      setAutoLinkedZone(true);
    }
  };

  // Automatically keep assigned branch & delivery fee synced with selected zone
  // whenever live Supabase zones/branches finish loading (until user overrides branch manually)
  useEffect(() => {
    if (isEdit) return;
    if (!zoneId && activeZones[0]) {
      setZoneId(activeZones[0].id);
      return;
    }
    if (!autoLinkedZone) return;
    const z = zones.find((x) => x.id === zoneId) || activeZones[0];
    if (!z) return;
    const resolvedBr = resolveZoneBranch(z, branches);
    const nextBranchId = resolvedBr?.id || z.branchId;
    if (nextBranchId && nextBranchId !== branchId) {
      setBranchId(nextBranchId);
    }
    if (typeof z.deliveryFee === "number" && z.deliveryFee !== deliveryFee) {
      setDeliveryFee(z.deliveryFee);
    }
  }, [branches, zones, activeZones, isEdit, zoneId, autoLinkedZone, branchId, deliveryFee]);

  const branchSellableProducts = useMemo(() => {
    const activeBr = branches.find((b) => b.id === branchId);
    const activeBranchKeys = new Set<string>(
      [
        branchId ? String(branchId).trim().toLowerCase() : "",
        activeBr?.id ? String(activeBr.id).trim().toLowerCase() : "",
        activeBr?.code ? String(activeBr.code).trim().toLowerCase() : "",
      ].filter(Boolean)
    );
    return products.filter((p) => {
      if (p.isRawMaterial || p.showOnPos === false) return false;
      const prodBranches = getEffectiveProductBranchIds(p);
      // If product is assigned to All Branches (empty), show in all branches;
      // otherwise only show when the selected branch is in its assigned branches.
      if (prodBranches.length > 0 && activeBranchKeys.size > 0) {
        if (!prodBranches.some((br) => activeBranchKeys.has(br))) return false;
      }
      return true;
    });
  }, [products, branchId, branches]);

  const availableCategories = useMemo(() => {
    const countByCat = new Map<string, number>();
    for (const p of branchSellableProducts) {
      if (p.categoryId) {
        countByCat.set(p.categoryId, (countByCat.get(p.categoryId) || 0) + 1);
      }
    }
    return categories
      .filter((c) => (countByCat.get(c.id) || 0) > 0)
      .map((c) => ({ ...c, count: countByCat.get(c.id) || 0 }));
  }, [branchSellableProducts, categories]);

  const sellableProducts = useMemo(() => {
    const q = prodQuery.trim().toLowerCase();
    return branchSellableProducts.filter((p) => {
      if (selectedCategoryId !== "all" && p.categoryId !== selectedCategoryId) return false;
      if (!q) return true;
      return (
        p.name.ar.toLowerCase().includes(q) ||
        p.name.en.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q)
      );
    });
  }, [branchSellableProducts, prodQuery, selectedCategoryId]);

  const cartQtyByProductId = useMemo(() => {
    const map = new Map<string, number>();
    for (const it of items) map.set(it.productId, it.qty);
    return map;
  }, [items]);

  const addProduct = (p: InventoryProduct) => {
    if (itemsLocked) return;
    setItems((prev) => {
      const existing = prev.find((i) => i.productId === p.id);
      if (existing) {
        return prev.map((i) =>
          i.productId === p.id
            ? { ...i, qty: i.qty + 1, total: (i.qty + 1) * i.unitPrice - i.discount }
            : i
        );
      }
      const price = Number(p.sellingPrice || p.costPrice || 0);
      return [
        ...prev,
        {
          productId: p.id,
          sku: p.sku,
          nameAr: p.name.ar,
          nameEn: p.name.en,
          qty: 1,
          unitPrice: price,
          discount: 0,
          total: price,
        },
      ];
    });
  };

  const updateItemQty = (productId: string, nextQty: number) => {
    if (itemsLocked) return;
    if (nextQty <= 0) {
      setItems((prev) => prev.filter((i) => i.productId !== productId));
      return;
    }
    setItems((prev) =>
      prev.map((i) =>
        i.productId === productId
          ? { ...i, qty: nextQty, total: Math.max(0, nextQty * i.unitPrice - i.discount) }
          : i
      )
    );
  };

  const effectiveDeliveryDiscount = hasDeliveryDiscount ? Math.min(deliveryFee, Math.max(0, deliveryDiscount)) : 0;

  const totals = useMemo(
    () =>
      computeOrderTotals({
        items,
        discountType,
        discountValue,
        deliveryFee,
        deliveryDiscount: effectiveDeliveryDiscount,
      }),
    [items, discountType, discountValue, deliveryFee, effectiveDeliveryDiscount]
  );

  const selectedZone = zones.find((z) => z.id === zoneId);
  const selectedBranch = branches.find((b) => b.id === branchId);

  const handleSave = async (asDraft = false) => {
    if (!customerName.trim() || !phonePrimary.trim() || !address.trim() || items.length === 0) {
      return;
    }
    setSaving(true);
    try {
      await onSubmit({
        isEdit,
        orderId: editingOrder?.id,
        payload: {
          customerId,
          customerName: customerName.trim(),
          phonePrimary: phonePrimary.trim(),
          phoneSecondary: phoneSecondary.trim() || undefined,
          address: address.trim(),
          building: building.trim() || undefined,
          floor: floor.trim() || undefined,
          apartment: apartment.trim() || undefined,
          landmark: landmark.trim() || undefined,
          zoneId: selectedZone?.id,
          zoneNameAr: selectedZone?.nameAr,
          zoneNameEn: selectedZone?.nameEn,
          branchId: selectedBranch?.id || branchId || "main",
          branchNameAr: selectedBranch?.name.ar || selectedZone?.branchNameAr || "الفرع الرئيسي",
          branchNameEn: selectedBranch?.name.en || selectedZone?.branchNameEn || "Main Branch",
          status: isEdit ? editingOrder!.status : asDraft ? "draft" : "new",
          items: itemsLocked ? editingOrder!.items : items,
          discountType,
          discountValue,
          deliveryFee,
          deliveryDiscount: effectiveDeliveryDiscount,
          paymentMethod,
          notes: notes.trim() || undefined,
          agentId,
          agentName,
        },
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const content = (
    <div
      className={
        asPage
          ? "w-full rounded-2xl border border-border/80 bg-card/40 shadow-xs overflow-hidden flex flex-col"
          : "w-full max-w-6xl rounded-2xl border border-border bg-background shadow-2xl overflow-hidden my-auto max-h-[94vh] flex flex-col"
      }
    >
      {/* Top Workspace Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-border bg-card shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="size-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <ShoppingBag className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-black text-foreground">
              {isEdit
                ? pick(`تعديل الأوردر #${editingOrder?.orderNumber}`, `Edit Order #${editingOrder?.orderNumber}`)
                : pick("إنشاء أوردر جديد — كول سنتر POS", "New Call Center Order — Mini POS")}
            </h2>
            <p className="text-[11px] text-muted-foreground">
              {pick(
                "أدخل بيانات العميل واختر الأصناف مباشرة من نقطة البيع المصغرة لإرسالها للفرع",
                "Enter customer details and tap items from the Mini POS to dispatch directly to the branch"
              )}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {customerFound && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">
              <CheckCircle2 className="w-3.5 h-3.5" />
              {pick("عميل مسجل", "Registered")}
            </span>
          )}
          {autoLinkedZone && (
            <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/25">
              ✓ {pick("توجيه تلقائي بالمنطقة", "Auto-routed")}
            </span>
          )}
          {!asPage && (
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl hover:bg-muted text-muted-foreground cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* 2-Pane Split Workspace: Main (Customer/Zone + Full Mini POS) | Sticky Cart & Checkout */}
      <div className="flex-1 overflow-y-auto p-3 sm:p-4 grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* MAIN PANE (8 cols): Compact Customer/Address/Zone Strip + Full-Height Mini POS Catalog */}
        <div className="xl:col-span-8 space-y-3.5">
          {/* Compact Customer, Zone & Delivery Bar */}
          <div className="rounded-2xl border border-border/80 bg-card p-3.5 space-y-2.5 text-xs shadow-xs">
            {/* Row 1: Phone (Lookup + Primary) | Alt Phone | Customer Name */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div className="sm:col-span-4">
                <label className="flex items-center justify-between gap-1 font-bold text-[11px] mb-1 text-foreground">
                  <span className="flex items-center gap-1">
                    <Phone className="w-3 h-3 text-primary" />
                    {pick("الهاتف الأساسي (بحث تلقائي) *", "Primary Phone (Auto-lookup) *")}
                  </span>
                  {(() => {
                    const len = (isEdit ? phonePrimary : phoneLookup).length;
                    if (len === 0) return null;
                    return (
                      <span
                        className={`font-mono text-[10px] font-black px-1.5 py-0.2 rounded ${
                          len === 11
                            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                            : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                        }`}
                      >
                        {len}/11
                      </span>
                    );
                  })()}
                </label>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute start-2.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
                  <input
                    type="tel"
                    inputMode="numeric"
                    dir="ltr"
                    value={isEdit ? phonePrimary : phoneLookup}
                    onChange={(e) => {
                      const v = normalizeEgyptPhone(e.target.value);
                      if (!isEdit) setPhoneLookup(v);
                      setPhonePrimary(v);
                    }}
                    placeholder="01012345678"
                    className="w-full ps-8 pe-2.5 py-1.5 rounded-xl border border-primary/35 bg-primary/5 font-mono font-bold outline-none focus:ring-2 focus:ring-primary/25 text-start"
                  />
                </div>
              </div>

              <div className="sm:col-span-3">
                <label className="flex items-center justify-between font-bold text-[11px] mb-1 text-muted-foreground">
                  <span>{pick("هاتف إضافي", "Alt Phone")}</span>
                  {phoneSecondary.length > 0 && (
                    <span
                      className={`font-mono text-[10px] font-bold ${
                        phoneSecondary.length === 11 ? "text-emerald-600" : "text-amber-600"
                      }`}
                    >
                      {phoneSecondary.length}/11
                    </span>
                  )}
                </label>
                <input
                  type="tel"
                  inputMode="numeric"
                  dir="ltr"
                  value={phoneSecondary}
                  onChange={(e) => setPhoneSecondary(normalizeEgyptPhone(e.target.value))}
                  placeholder={pick("اختياري", "Optional")}
                  className="w-full rounded-xl border border-border bg-background px-2.5 py-1.5 font-mono outline-none focus:ring-2 focus:ring-primary/20 text-start"
                />
              </div>

              <div className="sm:col-span-5">
                <label className="flex items-center gap-1 font-bold text-[11px] mb-1 text-foreground">
                  <User className="w-3 h-3 text-primary" />
                  {pick("اسم العميل *", "Customer Name *")}
                </label>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder={pick("مثال: أحمد محمد علي", "e.g. Ahmed Mohamed")}
                  className="w-full rounded-xl border border-border bg-background px-2.5 py-1.5 font-bold outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>
            </div>

            {/* Row 2: Zone | Branch | Delivery Fee */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-1 border-t border-border/50">
              <div className="sm:col-span-5">
                <label className="flex items-center gap-1 font-bold text-[11px] mb-1 text-foreground">
                  <Truck className="w-3 h-3 text-primary" />
                  {pick("المنطقة (Zone) *", "Delivery Zone *")}
                </label>
                <SearchableSelect
                  value={zoneId}
                  onChange={handleZoneChange}
                  searchPlaceholder={pick("ابحث عن المنطقة...", "Search zone...")}
                  options={activeZones.map((z) => ({
                    value: z.id,
                    label: `${pick(z.nameAr, z.nameEn)} (${money(z.deliveryFee)})`,
                    searchText: `${z.nameAr} ${z.nameEn} ${z.branchNameAr}`,
                  }))}
                />
              </div>

              <div className="sm:col-span-5">
                <label className="flex items-center justify-between gap-1 font-bold text-[11px] mb-1 text-foreground">
                  <span>{pick("الفرع المختص *", "Assigned Branch *")}</span>
                  {autoLinkedZone && (
                    <span className="px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                      {pick("تلقائي", "Auto")}
                    </span>
                  )}
                </label>
                <SearchableSelect
                  value={branchId}
                  onChange={(val) => {
                    setBranchId(val);
                    setSelectedCategoryId("all");
                    setAutoLinkedZone(false);
                  }}
                  searchPlaceholder={pick("ابحث عن الفرع...", "Search branch...")}
                  options={branches.map((b) => ({
                    value: b.id,
                    label: pick(b.name.ar, b.name.en),
                    searchText: `${b.name.ar} ${b.name.en}`,
                  }))}
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block font-bold text-[11px] mb-1 text-foreground">
                  {pick("التوصيل", "Fee")}
                </label>
                <input
                  type="number"
                  min={0}
                  value={deliveryFee}
                  onChange={(e) => setDeliveryFee(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full rounded-xl border border-border bg-background px-2.5 py-1.5 font-mono font-black text-center outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>
            </div>

            {/* Row 3: Compact Address Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-12 gap-2 pt-1 border-t border-border/50">
              <div className="col-span-2 sm:col-span-5">
                <label className="flex items-center gap-1 font-bold text-[11px] mb-1 text-foreground">
                  <MapPin className="w-3 h-3 text-primary" />
                  {pick("العنوان التفصيلي *", "Street Address *")}
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder={pick("الشارع والمنطقة...", "Street address...")}
                  className="w-full rounded-xl border border-border bg-background px-2.5 py-1.5 outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>
              <div className="sm:col-span-1">
                <label className="block font-bold text-[11px] mb-1 text-muted-foreground">{pick("عمارة", "Bldg")}</label>
                <input
                  type="text"
                  value={building}
                  onChange={(e) => setBuilding(e.target.value)}
                  placeholder="12"
                  className="w-full rounded-xl border border-border bg-background px-2 py-1.5 text-center"
                />
              </div>
              <div className="sm:col-span-1">
                <label className="block font-bold text-[11px] mb-1 text-muted-foreground">{pick("دور", "Flr")}</label>
                <input
                  type="text"
                  value={floor}
                  onChange={(e) => setFloor(e.target.value)}
                  placeholder="3"
                  className="w-full rounded-xl border border-border bg-background px-2 py-1.5 text-center"
                />
              </div>
              <div className="sm:col-span-1">
                <label className="block font-bold text-[11px] mb-1 text-muted-foreground">{pick("شقة", "Apt")}</label>
                <input
                  type="text"
                  value={apartment}
                  onChange={(e) => setApartment(e.target.value)}
                  placeholder="7"
                  className="w-full rounded-xl border border-border bg-background px-2 py-1.5 text-center"
                />
              </div>
              <div className="col-span-2 sm:col-span-4">
                <label className="block font-bold text-[11px] mb-1 text-muted-foreground">{pick("علامة مميزة", "Landmark")}</label>
                <input
                  type="text"
                  value={landmark}
                  onChange={(e) => setLandmark(e.target.value)}
                  placeholder={pick("بجوار صيدلية / مول...", "Near landmark...")}
                  className="w-full rounded-xl border border-border bg-background px-2.5 py-1.5"
                />
              </div>
            </div>
          </div>

          {/* Full-Height Mini POS Catalog */}
          <div className="rounded-2xl border border-border/80 bg-card p-3.5 space-y-3 text-xs shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-4 h-4 absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="text"
                  value={prodQuery}
                  onChange={(e) => setProdQuery(e.target.value)}
                  placeholder={pick(
                    "ابحث عن منتج بالاسم أو الكود لإضافته فوراً...",
                    "Search product by name or SKU to add..."
                  )}
                  className="w-full ps-9 pe-9 py-2 rounded-xl border border-border bg-background text-xs font-medium outline-none focus:ring-2 focus:ring-primary/25"
                />
                {prodQuery && (
                  <button
                    type="button"
                    onClick={() => setProdQuery("")}
                    className="absolute end-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded hover:bg-muted text-muted-foreground cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <span className="px-2.5 py-1.5 rounded-xl bg-primary/10 text-primary font-mono font-bold text-[11px] shrink-0">
                {pick(
                  `${n(sellableProducts.length)} صنف`,
                  `${n(sellableProducts.length)} items`
                )}
              </span>
            </div>

            {/* Category Filter Pills */}
            {availableCategories.length > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => setSelectedCategoryId("all")}
                  className={`px-3 py-1.5 rounded-full text-[11px] font-bold whitespace-nowrap border transition cursor-pointer ${
                    selectedCategoryId === "all"
                      ? "bg-primary text-primary-foreground border-primary shadow-xs"
                      : "bg-background text-muted-foreground border-border hover:bg-muted hover:text-foreground"
                  }`}
                >
                  {pick("الكل", "All")} ({n(branchSellableProducts.length)})
                </button>
                {availableCategories.map((cat) => {
                  const active = selectedCategoryId === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setSelectedCategoryId(cat.id)}
                      className={`px-3 py-1.5 rounded-full text-[11px] font-bold whitespace-nowrap border transition cursor-pointer ${
                        active
                          ? "bg-primary text-primary-foreground border-primary shadow-xs"
                          : "bg-background text-muted-foreground border-border hover:bg-muted hover:text-foreground"
                      }`}
                    >
                      {pick(cat.name.ar, cat.name.en)} ({n(cat.count)})
                    </button>
                  );
                })}
              </div>
            )}

            {/* Product Cards Grid */}
            <div className="rounded-xl border border-border/60 bg-muted/20 p-2.5 max-h-[500px] overflow-y-auto">
              {sellableProducts.length > 0 ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                  {sellableProducts.map((p) => {
                    const inCartQty = cartQtyByProductId.get(p.id) || 0;
                    const price = Number(p.sellingPrice || p.costPrice || 0);
                    return (
                      <div
                        key={p.id}
                        onClick={() => addProduct(p)}
                        className={`group rounded-xl border bg-card p-2 flex flex-col justify-between gap-2 transition cursor-pointer select-none ${
                          inCartQty > 0
                            ? "border-primary ring-2 ring-primary/20 shadow-sm"
                            : "border-border/70 hover:border-primary/50 hover:shadow-sm"
                        }`}
                      >
                        <div className="relative w-full aspect-4/3 rounded-lg overflow-hidden bg-muted/50 border border-border/40">
                          <img
                            src={resolveProductImage(p)}
                            alt={pick(p.name.ar, p.name.en)}
                            loading="lazy"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                            onError={(e) => {
                              (e.currentTarget as HTMLImageElement).src = "/products/rice-pistachio.jpg";
                            }}
                          />
                          {inCartQty > 0 && (
                            <span className="absolute top-1.5 end-1.5 min-w-[22px] h-[22px] px-1.5 rounded-full bg-primary text-primary-foreground font-mono font-black text-[11px] flex items-center justify-center shadow">
                              ×{n(inCartQty)}
                            </span>
                          )}
                        </div>

                        <div className="space-y-1">
                          <div className="font-bold text-[11px] text-foreground line-clamp-2 leading-snug min-h-[2.2em]">
                            {pick(p.name.ar, p.name.en)}
                          </div>
                          <div className="flex items-center justify-between gap-1 pt-0.5">
                            <span className="font-mono font-black text-primary text-xs">
                              {money(price)}
                            </span>
                            {inCartQty > 0 ? (
                              <div
                                className="inline-flex items-center gap-0.5 rounded-lg border border-primary/40 bg-primary/10 px-0.5 py-0.5"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <button
                                  type="button"
                                  onClick={() => updateItemQty(p.id, inCartQty - 1)}
                                  className="size-5 rounded flex items-center justify-center hover:bg-primary/20 text-primary cursor-pointer"
                                >
                                  <Minus className="w-3 h-3" />
                                </button>
                                <span className="px-1 font-mono font-black text-[11px] text-primary">
                                  {n(inCartQty)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => updateItemQty(p.id, inCartQty + 1)}
                                  className="size-5 rounded flex items-center justify-center hover:bg-primary/20 text-primary cursor-pointer"
                                >
                                  <Plus className="w-3 h-3" />
                                </button>
                              </div>
                            ) : (
                              <span className="size-6 rounded-lg bg-primary text-primary-foreground flex items-center justify-center group-hover:scale-105 transition-transform">
                                <Plus className="w-3.5 h-3.5" />
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="p-10 text-center space-y-2 text-muted-foreground">
                  <Package className="w-8 h-8 mx-auto opacity-35" />
                  <div className="font-bold text-xs text-foreground">
                    {prodQuery.trim() || selectedCategoryId !== "all"
                      ? pick("لا توجد منتجات مطابقة للبحث أو التصنيف", "No products match your search or category")
                      : pick(
                          "لا توجد منتجات متاحة لهذا الفرع حالياً",
                          "No sellable products available for this branch"
                        )}
                  </div>
                  {(prodQuery.trim() || selectedCategoryId !== "all") && (
                    <button
                      type="button"
                      onClick={() => {
                        setProdQuery("");
                        setSelectedCategoryId("all");
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-border bg-background hover:bg-muted text-xs font-bold text-primary cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      {pick("إعادة تعيين البحث", "Reset Filters")}
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* STICKY CHECKOUT SIDEBAR (4 cols): Live Cart + Discounts + Totals + Payment Grid + CTA */}
        <div className="xl:col-span-4 space-y-3 xl:sticky xl:top-3">
          {/* Live Order Cart */}
          <div className="rounded-2xl border border-border/80 bg-card p-3.5 space-y-2.5 text-xs shadow-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-black flex items-center gap-1.5 text-foreground">
                <ShoppingCart className="w-4 h-4 text-primary" />
                <span>{pick("سلة الأوردر", "Order Cart")}</span>
                {itemsLocked && (
                  <span className="ms-auto rounded-full bg-amber-500/15 border border-amber-500/40 px-2 py-0.5 text-[10px] font-black text-amber-800 dark:text-amber-300">
                    {editingOrder?.status === "out_for_delivery"
                      ? pick("مقفولة — خرج مع الطيار", "Locked — Out for Delivery")
                      : pick("مقفولة — تم التسليم", "Locked — Delivered")}
                  </span>
                )}
                <span className="px-1.5 py-0.5 rounded-full bg-primary/10 text-primary font-mono text-[10px]">
                  {n(items.reduce((s, i) => s + i.qty, 0))}
                </span>
              </h3>
              {items.length > 0 && (
                <button
                  type="button"
                  onClick={() => setItems([])}
                  className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                >
                  {pick("مسح السلة", "Clear")}
                </button>
              )}
            </div>

            <div className="max-h-56 overflow-y-auto divide-y divide-border/50 rounded-xl border border-border/60 bg-background">
              {items.map((it) => (
                <div key={it.productId} className="p-2 flex items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-[11px] text-foreground truncate">
                      {lang === "ar" ? it.nameAr : it.nameEn}
                    </div>
                    <div className="text-[10px] font-mono text-muted-foreground">
                      {money(it.unitPrice)} × {n(it.qty)}
                    </div>
                  </div>
                  <div className="inline-flex items-center gap-0.5 rounded-lg border border-border bg-muted/30 px-0.5 py-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => updateItemQty(it.productId, it.qty - 1)}
                      className="size-5 rounded flex items-center justify-center hover:bg-muted cursor-pointer"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="w-5 text-center font-mono font-black text-[11px]">{n(it.qty)}</span>
                    <button
                      type="button"
                      onClick={() => updateItemQty(it.productId, it.qty + 1)}
                      className="size-5 rounded flex items-center justify-center hover:bg-muted cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                  <span className="font-mono font-black text-[11px] min-w-[54px] text-end shrink-0">
                    {money(it.total)}
                  </span>
                  <button
                    type="button"
                    onClick={() => updateItemQty(it.productId, 0)}
                    className="p-1 text-rose-600 hover:bg-rose-500/10 rounded cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
              {items.length === 0 && (
                <div className="p-6 text-center text-muted-foreground text-[11px]">
                  <ShoppingBag className="w-6 h-6 mx-auto mb-1 opacity-30" />
                  {pick("اضغط على أي منتج لإضافته إلى السلة", "Tap any product to add it to the cart")}
                </div>
              )}
            </div>

            {/* Compact Discounts Row */}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <div className="space-y-1">
                <label className="text-[10px] font-bold flex items-center gap-1 text-muted-foreground">
                  <Tag className="w-3 h-3 text-primary" />
                  {pick("خصم الأوردر", "Discount")}
                </label>
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    min={0}
                    value={discountValue}
                    onChange={(e) => setDiscountValue(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full min-w-0 rounded-lg border border-border bg-background px-2 py-1 text-[11px] font-mono font-bold"
                  />
                  <button
                    type="button"
                    onClick={() => setDiscountType((t) => (t === "fixed" ? "percent" : "fixed"))}
                    className="px-2 py-1 rounded-lg text-[10px] font-black border border-primary/30 bg-primary/10 text-primary shrink-0 cursor-pointer"
                  >
                    {discountType === "fixed" ? pick("ج.م", "EGP") : "%"}
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-[10px] font-bold text-muted-foreground">
                    {pick("خصم توصيل", "Deliv. Disc.")}
                  </label>
                  <input
                    type="checkbox"
                    checked={hasDeliveryDiscount}
                    onChange={(e) => {
                      setHasDeliveryDiscount(e.target.checked);
                      if (e.target.checked && deliveryDiscount === 0) {
                        setDeliveryDiscount(deliveryFee);
                      }
                    }}
                    className="accent-primary cursor-pointer"
                  />
                </div>
                <input
                  type="number"
                  min={0}
                  max={deliveryFee}
                  disabled={!hasDeliveryDiscount}
                  value={hasDeliveryDiscount ? deliveryDiscount : 0}
                  onChange={(e) =>
                    setDeliveryDiscount(Math.min(deliveryFee, Math.max(0, Number(e.target.value) || 0)))
                  }
                  className="w-full rounded-lg border border-border bg-background px-2 py-1 text-[11px] font-mono font-bold disabled:opacity-45"
                />
              </div>
            </div>
          </div>

          {/* Totals Summary Card */}
          <div className="rounded-2xl border border-border/80 bg-card p-3.5 space-y-2 text-xs shadow-xs">
            <div className="flex justify-between">
              <span className="text-muted-foreground">{pick("إجمالي المنتجات", "Subtotal")}</span>
              <span className="font-mono font-bold">{money(totals.subtotal)}</span>
            </div>
            {totals.discountAmount > 0 && (
              <div className="flex justify-between text-rose-600 font-bold">
                <span>{pick("خصم الأوردر", "Discount")}</span>
                <span className="font-mono">-{money(totals.discountAmount)}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-muted-foreground">{pick("مصاريف التوصيل", "Delivery")}</span>
              <span className="font-mono font-bold">{money(deliveryFee)}</span>
            </div>
            {effectiveDeliveryDiscount > 0 && (
              <div className="flex justify-between text-rose-600 font-bold">
                <span>{pick("خصم التوصيل", "Delivery Disc.")}</span>
                <span className="font-mono">-{money(effectiveDeliveryDiscount)}</span>
              </div>
            )}
            <div className="rounded-xl bg-primary/10 border border-primary/25 px-3 py-2.5 flex items-center justify-between mt-1">
              <span className="text-xs font-black text-foreground">{pick("الإجمالي النهائي", "Grand Total")}</span>
              <span className="text-lg font-black font-mono text-primary">{money(totals.totalAmount)}</span>
            </div>
          </div>

          {/* Dynamic Payment Method (Compact 2-Column Pill Grid) */}
          <div className="rounded-2xl border border-border/80 bg-card p-3.5 space-y-2 text-xs shadow-xs">
            <h3 className="text-xs font-black flex items-center gap-1.5">
              <CreditCard className="w-4 h-4 text-primary" />
              <span>{pick("طريقة الدفع *", "Payment Method *")}</span>
            </h3>
            <div className="grid grid-cols-2 gap-1.5 max-h-44 overflow-y-auto pe-0.5">
              {paymentMethods.map((pm) => {
                const selected =
                  paymentMethod === pm.id ||
                  (paymentMethod === "cod" && pm.id === "cash") ||
                  (paymentMethod === "visa" && pm.id === "card");
                return (
                  <button
                    key={pm.id}
                    type="button"
                    onClick={() => setPaymentMethod(pm.id)}
                    className={`px-2.5 py-2 rounded-xl border text-start font-bold flex items-center gap-1.5 transition cursor-pointer ${
                      selected
                        ? "border-primary bg-primary text-primary-foreground shadow-xs"
                        : "border-border/70 bg-background hover:bg-muted text-foreground"
                    }`}
                  >
                    <span className="text-xs shrink-0">{pm.icon}</span>
                    <span className="truncate text-[11px]">{pick(pm.ar, pm.en)}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Notes + Submit Buttons */}
          <div className="rounded-2xl border border-border/80 bg-card p-3.5 space-y-2.5 text-xs shadow-xs">
            <div>
              <label className="font-black flex items-center gap-1.5 mb-1">
                <StickyNote className="w-3.5 h-3.5 text-primary" />
                <span>{pick("ملاحظات على الأوردر", "Order Notes")}</span>
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={pick("ملاحظات للفرع أو المندوب...", "Notes for branch or driver...")}
                className="w-full rounded-xl border border-border bg-background p-2 text-xs outline-none focus:ring-2 focus:ring-primary/20"
              />
            </div>

            <Btn
              variant="solid"
              disabled={saving || !customerName.trim() || !phonePrimary.trim() || !address.trim() || items.length === 0}
              onClick={() => handleSave(false)}
              className="w-full justify-center gap-2 py-2.5 text-sm font-black shadow-sm"
            >
              <Send className="w-4 h-4" />
              {isEdit
                ? pick("حفظ التعديلات وإشعار الفرع", "Save Changes & Notify Branch")
                : pick("إرسال الأوردر للفرع", "Send Order to Branch")}
            </Btn>
            {!isEdit && (
              <Btn
                variant="outline"
                disabled={saving || !customerName.trim() || items.length === 0}
                onClick={() => handleSave(true)}
                className="w-full justify-center gap-2 py-1.5 text-xs"
              >
                <Save className="w-3.5 h-3.5" />
                {pick("حفظ كمسودة", "Save as Draft")}
              </Btn>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  if (asPage) return content;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-5 overflow-y-auto">
      {content}
    </div>
  );
}
