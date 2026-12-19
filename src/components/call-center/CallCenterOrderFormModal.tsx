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
  const [branchId, setBranchId] = useState(
    editingOrder?.branchId || activeZones[0]?.branchId || branches[0]?.id || ""
  );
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
          setBranchId(z.branchId);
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
      setBranchId(z.branchId);
      setDeliveryFee(z.deliveryFee);
      setAutoLinkedZone(true);
    }
  };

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
          items,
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
      {/* Top Header */}
      <div className="flex items-center justify-between px-5 py-3.5 border-b border-border bg-card shrink-0">
        <div>
          <h2 className="text-base font-black text-foreground">
            {isEdit
              ? pick(`تعديل الأوردر #${editingOrder?.orderNumber}`, `Edit Order #${editingOrder?.orderNumber}`)
              : pick("إنشاء أوردر جديد", "Create New Call Center Order")}
          </h2>
          <p className="text-[11px] text-muted-foreground">
            {pick("تسجيل طلب جديد وإرساله إلى الفرع المختص", "Enter customer, zone & products to dispatch directly to the assigned branch")}
          </p>
        </div>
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

        {/* 2-Column Body (Matching Reference SaaS Order Form) */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Main Form Column (8 cols) */}
          <div className="lg:col-span-8 space-y-4">
            {/* 1. Customer Details Card */}
            <div className="rounded-2xl border border-border/80 bg-card p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-black flex items-center gap-1.5 text-foreground">
                  <User className="w-4 h-4 text-primary" />
                  <span>{pick("بيانات العميل", "Customer Information")}</span>
                </h3>
                {customerFound && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {pick("عميل مسجل", "Registered Customer")}
                  </span>
                )}
              </div>

              {!isEdit && (
                <div className="relative">
                  <Search className="w-4 h-4 absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <input
                    type="text"
                    value={phoneLookup}
                    onChange={(e) => setPhoneLookup(e.target.value)}
                    placeholder={pick("ابحث عن العميل برقم الهاتف (تعبئة تلقائية)...", "Lookup customer by phone number...")}
                    className="w-full ps-9 pe-3 py-2 rounded-xl border border-primary/30 bg-primary/5 text-xs font-mono font-bold"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="block font-bold mb-1">
                    {pick("رقم الهاتف الأساسي *", "Primary Phone *")}
                  </label>
                  <input
                    type="tel"
                    value={phonePrimary}
                    onChange={(e) => setPhonePrimary(e.target.value)}
                    placeholder="01012345678"
                    className="w-full rounded-xl border border-border bg-background px-3 py-2 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1 flex items-center gap-1">
                    <Phone className="w-3 h-3 text-muted-foreground" />
                    {pick("رقم هاتف إضافي", "Secondary Phone")}
                  </label>
                  <input
                    type="tel"
                    value={phoneSecondary}
                    onChange={(e) => setPhoneSecondary(e.target.value)}
                    placeholder={pick("اختياري...", "Optional...")}
                    className="w-full rounded-xl border border-border bg-background px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">
                    {pick("اسم العميل *", "Customer Name *")}
                  </label>
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder={pick("مثال: أحمد محمد علي", "e.g. Ahmed Mohamed")}
                    className="w-full rounded-xl border border-border bg-background px-3 py-2 font-bold"
                  />
                </div>
              </div>
            </div>

            {/* 2. Address Details Card */}
            <div className="rounded-2xl border border-border/80 bg-card p-4 space-y-3 text-xs">
              <h3 className="text-xs font-black flex items-center gap-1.5 text-foreground">
                <MapPin className="w-4 h-4 text-primary" />
                <span>{pick("بيانات العنوان", "Delivery Address")}</span>
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
                <div className="col-span-2 sm:col-span-3">
                  <label className="block font-bold mb-1">{pick("العنوان التفصيلي *", "Street Address *")}</label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder={pick("شارع النصر الرئيسي...", "Street name...")}
                    className="w-full rounded-xl border border-border bg-background px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">{pick("العمارة", "Building")}</label>
                  <input
                    type="text"
                    value={building}
                    onChange={(e) => setBuilding(e.target.value)}
                    placeholder="12"
                    className="w-full rounded-xl border border-border bg-background px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">{pick("الدور", "Floor")}</label>
                  <input
                    type="text"
                    value={floor}
                    onChange={(e) => setFloor(e.target.value)}
                    placeholder="3"
                    className="w-full rounded-xl border border-border bg-background px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">{pick("الشقة", "Apt")}</label>
                  <input
                    type="text"
                    value={apartment}
                    onChange={(e) => setApartment(e.target.value)}
                    placeholder="7"
                    className="w-full rounded-xl border border-border bg-background px-3 py-2"
                  />
                </div>
                <div className="col-span-2 sm:col-span-6">
                  <label className="block font-bold mb-1">{pick("علامة مميزة", "Landmark")}</label>
                  <input
                    type="text"
                    value={landmark}
                    onChange={(e) => setLandmark(e.target.value)}
                    placeholder={pick("بجوار صيدلية / مسجد / مول...", "Near pharmacy / mall...")}
                    className="w-full rounded-xl border border-border bg-background px-3 py-2"
                  />
                </div>
              </div>
            </div>

            {/* 3. Zone & Auto-Linked Branch Card */}
            <div className="rounded-2xl border border-border/80 bg-card p-4 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-black flex items-center gap-1.5 text-foreground">
                  <Truck className="w-4 h-4 text-primary" />
                  <span>{pick("المنطقة (Zone) والفرع المختص", "Delivery Zone & Assigned Branch")}</span>
                </h3>
                {autoLinkedZone && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                    ✓ {pick("تم تحديد الفرع وسعر التوصيل تلقائياً", "Auto-routed by Zone")}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold mb-1">{pick("المنطقة (Zone) *", "Zone *")}</label>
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
                <div>
                  <label className="block font-bold mb-1">{pick("الفرع المختص *", "Assigned Branch *")}</label>
                  <SearchableSelect
                    value={branchId}
                    onChange={(val) => {
                      setBranchId(val);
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
                <div>
                  <label className="block font-bold mb-1">{pick("مصاريف التوصيل (ج.م)", "Delivery Fee")}</label>
                  <input
                    type="number"
                    min={0}
                    value={deliveryFee}
                    onChange={(e) => setDeliveryFee(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full rounded-xl border border-border bg-background px-3 py-2 font-mono font-bold"
                  />
                </div>
              </div>
            </div>

            {/* 4. Mini POS Products Catalog & Discounts Card */}
            <div className="rounded-2xl border border-border/80 bg-card p-4 space-y-3.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-black flex items-center gap-1.5 text-foreground">
                  <ShoppingBag className="w-4 h-4 text-primary" />
                  <span>{pick("المنتجات (نقطة بيع مصغرة)", "Products (Mini POS)")}</span>
                </h3>
                <span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary font-mono font-bold text-[10px]">
                  {pick(
                    `${n(sellableProducts.length)} صنف متاح`,
                    `${n(sellableProducts.length)} items available`
                  )}
                </span>
              </div>

              {/* Search Bar */}
              <div className="relative">
                <Search className="w-4 h-4 absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="text"
                  value={prodQuery}
                  onChange={(e) => setProdQuery(e.target.value)}
                  placeholder={pick(
                    "ابحث عن منتج بالاسم أو الكود لإضافته...",
                    "Search product by name or SKU to add..."
                  )}
                  className="w-full ps-9 pe-9 py-2 rounded-xl border border-border bg-background text-xs outline-none focus:ring-2 focus:ring-primary/25"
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

              {/* Mini POS Product Cards Grid */}
              <div className="rounded-xl border border-border/70 bg-muted/20 p-2.5 max-h-[340px] overflow-y-auto">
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
                            <div className="text-[10px] font-mono text-muted-foreground truncate">
                              {p.sku}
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
                  <div className="p-8 text-center space-y-2 text-muted-foreground">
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

              {/* Selected Items Table */}
              <div className="space-y-1.5 pt-1">
                <div className="flex items-center justify-between text-[11px] font-black text-muted-foreground">
                  <span>{pick("المنتجات المضافة للأوردر", "Selected Order Items")}</span>
                  <span className="font-mono">{n(items.reduce((s, i) => s + i.qty, 0))} {pick("قطعة", "pcs")}</span>
                </div>
                <div className="rounded-xl border border-border/70 overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-muted/40 text-muted-foreground border-b border-border">
                    <tr>
                      <th className="p-2 text-start">#</th>
                      <th className="p-2 text-start">{pick("المنتج", "Product")}</th>
                      <th className="p-2 text-center">{pick("السعر", "Price")}</th>
                      <th className="p-2 text-center">{pick("الكمية", "Qty")}</th>
                      <th className="p-2 text-center">{pick("الإجمالي", "Total")}</th>
                      <th className="p-2"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {items.map((it, idx) => (
                      <tr key={it.productId}>
                        <td className="p-2 font-mono text-muted-foreground">{idx + 1}</td>
                        <td className="p-2 font-bold">
                          <div>{lang === "ar" ? it.nameAr : it.nameEn}</div>
                          <div className="text-[10px] font-mono text-muted-foreground">{it.sku}</div>
                        </td>
                        <td className="p-2 text-center font-mono">{money(it.unitPrice)}</td>
                        <td className="p-2 text-center">
                          <div className="inline-flex items-center gap-1 rounded-lg border border-border px-1 py-0.5">
                            <button
                              type="button"
                              onClick={() => updateItemQty(it.productId, it.qty - 1)}
                              className="p-1 hover:bg-muted rounded cursor-pointer"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="w-7 text-center font-mono font-black">{n(it.qty)}</span>
                            <button
                              type="button"
                              onClick={() => updateItemQty(it.productId, it.qty + 1)}
                              className="p-1 hover:bg-muted rounded cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>
                        </td>
                        <td className="p-2 text-center font-mono font-black">{money(it.total)}</td>
                        <td className="p-2 text-center">
                          <button
                            type="button"
                            onClick={() => updateItemQty(it.productId, 0)}
                            className="p-1 text-rose-600 hover:bg-rose-500/10 rounded cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                    {items.length === 0 && (
                      <tr>
                        <td colSpan={6} className="p-6 text-center text-muted-foreground">
                          {pick("اضغط على أي منتج بالأعلى لإضافته للأوردر", "Click any product above to add it to this order")}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
                </div>
              </div>

              {/* Order Discount + Delivery Discount Controls */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div className="rounded-xl border border-border/70 bg-muted/20 p-3 space-y-2">
                  <label className="font-bold flex items-center gap-1.5">
                    <Tag className="w-3.5 h-3.5 text-primary" />
                    {pick("خصم على الأوردر", "Order Discount")}
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={0}
                      value={discountValue}
                      onChange={(e) => setDiscountValue(Math.max(0, Number(e.target.value) || 0))}
                      className="flex-1 rounded-lg border border-border bg-background px-2.5 py-1.5 font-mono font-bold"
                    />
                    <button
                      type="button"
                      onClick={() => setDiscountType("fixed")}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                        discountType === "fixed" ? "bg-primary text-primary-foreground border-primary" : "bg-background border-border"
                      }`}
                    >
                      {pick("ج.م", "EGP")}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDiscountType("percent")}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                        discountType === "percent" ? "bg-primary text-primary-foreground border-primary" : "bg-background border-border"
                      }`}
                    >
                      %
                    </button>
                  </div>
                </div>

                <div className="rounded-xl border border-border/70 bg-muted/20 p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="font-bold flex items-center gap-1.5">
                      <Truck className="w-3.5 h-3.5 text-primary" />
                      {pick("خصم على التوصيل", "Delivery Discount")}
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={hasDeliveryDiscount}
                        onChange={(e) => {
                          setHasDeliveryDiscount(e.target.checked);
                          if (e.target.checked && deliveryDiscount === 0) {
                            setDeliveryDiscount(deliveryFee);
                          }
                        }}
                        className="accent-primary"
                      />
                      <span className="text-[11px] font-bold">
                        {pick("تفعيل", "Enable")}
                      </span>
                    </label>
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
                    className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 font-mono font-bold disabled:opacity-50"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Sticky Summary Sidebar (4 cols) */}
          <div className="lg:col-span-4 space-y-4">
            {/* Totals Box */}
            <div className="rounded-2xl border border-border/80 bg-card p-4 space-y-3 text-xs">
              <h3 className="text-sm font-black">{pick("ملخص الحساب", "Order Summary")}</h3>
              <div className="space-y-2">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{pick("إجمالي المنتجات", "Products Subtotal")}</span>
                  <span className="font-mono font-bold">{money(totals.subtotal)}</span>
                </div>
                {totals.discountAmount > 0 && (
                  <div className="flex justify-between text-rose-600 font-bold">
                    <span>{pick("الخصم على الأوردر", "Order Discount")}</span>
                    <span className="font-mono">-{money(totals.discountAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{pick("مصاريف التوصيل", "Delivery Fee")}</span>
                  <span className="font-mono font-bold">{money(deliveryFee)}</span>
                </div>
                {effectiveDeliveryDiscount > 0 && (
                  <div className="flex justify-between text-rose-600 font-bold">
                    <span>{pick("خصم على التوصيل", "Delivery Discount")}</span>
                    <span className="font-mono">-{money(effectiveDeliveryDiscount)}</span>
                  </div>
                )}
              </div>
              <div className="rounded-xl bg-primary/10 border border-primary/25 p-3 flex items-center justify-between">
                <span className="text-sm font-black text-foreground">{pick("الإجمالي النهائي", "Grand Total")}</span>
                <span className="text-lg font-black font-mono text-primary">{money(totals.totalAmount)}</span>
              </div>
            </div>

            {/* Payment Method Cards (Dynamic from pos_payment_methods) */}
            <div className="rounded-2xl border border-border/80 bg-card p-4 space-y-2.5 text-xs">
              <h3 className="text-xs font-black flex items-center gap-1.5">
                <CreditCard className="w-4 h-4 text-primary" />
                <span>{pick("طريقة الدفع *", "Payment Method *")}</span>
              </h3>
              <div className="space-y-1.5 max-h-72 overflow-y-auto pe-0.5">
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
                      className={`w-full px-3 py-2.5 rounded-xl border text-start font-bold flex items-center justify-between gap-2 transition cursor-pointer ${
                        selected
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border/70 bg-background hover:bg-muted text-foreground"
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <span className="text-sm shrink-0">{pm.icon}</span>
                        <span className="truncate">{pick(pm.ar, pm.en)}</span>
                      </span>
                      <span
                        className={`size-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                          selected ? "border-primary" : "border-muted-foreground/40"
                        }`}
                      >
                        {selected && <span className="size-2 rounded-full bg-primary" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Notes */}
            <div className="rounded-2xl border border-border/80 bg-card p-4 space-y-2 text-xs">
              <label className="font-black flex items-center gap-1.5">
                <StickyNote className="w-4 h-4 text-primary" />
                <span>{pick("ملاحظات على الأوردر", "Order Notes")}</span>
              </label>
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={pick("أي ملاحظات إضافية للفرع أو المندوب...", "Additional notes for branch or driver...")}
                className="w-full rounded-xl border border-border bg-background p-2.5 text-xs"
              />
            </div>

            {/* Submit Buttons */}
            <div className="space-y-2">
              <Btn
                variant="solid"
                disabled={saving || !customerName.trim() || !phonePrimary.trim() || !address.trim() || items.length === 0}
                onClick={() => handleSave(false)}
                className="w-full justify-center gap-2 py-2.5 text-sm font-black"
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
                  className="w-full justify-center gap-2 py-2 text-xs"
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
