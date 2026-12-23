import { useState, useMemo, useRef, useCallback, useEffect } from "react";
import {
  Search,
  X,
  Plus,
  Edit2,
  Trash2,
  AlertTriangle,
  Boxes,
  ArrowUpDown,
  Check,
  Package,
  FileSpreadsheet,
  Upload,
  Download,
  Link,
  ShieldCheck,
  ShieldAlert,
  Loader2,
  RotateCcw,
  ChefHat,
  ChevronDown,
  Sparkles,
  Star,
  DollarSign,
} from "lucide-react";
import * as XLSX from "xlsx";
import { safeDownloadWorkbook, generateProductsBlankTemplate } from "@/lib/excel-utils";
import { toast } from "sonner";
import { useI18n } from "@/lib/i18n";
import { DataTable, Td, Btn, TablePagination, usePagination } from "@/components/kit";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { Switch } from "@/components/ui/switch";
import {
  type InventoryProduct,
  type InventoryCategory,
  type InventoryWarehouse,
  type InventoryUnit,
  type Branch,
  type InventoryBom,
  type ProductTechnicalType,
  type BomComponentItem,
  calculateBuildableQuantity,
  getCategoryStyle,
  parseVipClientEntry,
  formatVipClientEntry,
  hasAnyVipPricing,
  getEffectiveProductBranchIds,
} from "@/lib/inventory-store";
import { usePartnersStore } from "@/lib/partners-store";
import { PriceExcelImportModal, type PriceImportMode } from "@/components/inventory/PriceExcelImportModal";

interface ProductsTabProps {
  products: InventoryProduct[];
  categories: InventoryCategory[];
  warehouses: InventoryWarehouse[];
  units: InventoryUnit[];
  branches?: Branch[];
  boms?: InventoryBom[];
  onAddProduct: (prod: Omit<InventoryProduct, "id">) => Promise<any> | void;
  onUpdateProduct: (id: string, updates: Partial<InventoryProduct>) => Promise<any> | void;
  onDeleteProduct: (id: string) => void;
  onAddBom?: (bom: Omit<InventoryBom, "id">) => Promise<any> | void;
  onUpdateBom?: (id: string, updates: Partial<InventoryBom>) => Promise<any> | void;
  onOpenImport?: (mode?: "preset" | "excel") => void;
}

export function ProductsTab({
  products,
  categories,
  warehouses,
  units,
  branches = [],
  boms = [],
  onAddProduct,
  onUpdateProduct,
  onDeleteProduct,
  onAddBom,
  onUpdateBom,
  onOpenImport,
}: ProductsTabProps) {
  const { t, pick, money, n, dir, lang } = useI18n();

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [selectedWarehouse, setSelectedWarehouse] = useState<string>("all");
  const [selectedGroup, setSelectedGroup] = useState<string>("all");
  const [selectedProductType, setSelectedProductType] = useState<
    "all" | "branch" | "factory" | "on_demand" | "raw" | "finished"
  >("all");
  const [showLowStockOnly, setShowLowStockOnly] = useState(false);
  const [selectedVipFilter, setSelectedVipFilter] = useState<string>("all");

  // ── Bulk Edit State ─────────────────────────────────────────────────
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [bulkEditOpen, setBulkEditOpen] = useState(false);
  const [bulkApplying, setBulkApplying] = useState(false);
  const [bulkCategory, setBulkCategory] = useState<string>("__no_change__");
  const [bulkGroup, setBulkGroup] = useState<string>("");
  const [bulkBranchMode, setBulkBranchMode] = useState<"no_change" | "all" | "specific">("no_change");
  const [bulkBranchIds, setBulkBranchIds] = useState<string[]>([]);
  const [bulkBranchMenuOpen, setBulkBranchMenuOpen] = useState(false);
  const [bulkBranchSearch, setBulkBranchSearch] = useState("");
  const bulkBranchDropdownRef = useRef<HTMLDivElement | null>(null);
  const [bulkSkuPrefix, setBulkSkuPrefix] = useState<string>("");
  const [bulkPriceMode, setBulkPriceMode] = useState<"none" | "set" | "increase_pct" | "decrease_pct">("none");
  const [bulkPriceValue, setBulkPriceValue] = useState<string>("");
  const [bulkCostValue, setBulkCostValue] = useState<string>("");
  const [bulkShowOnPos, setBulkShowOnPos] = useState<"__no_change__" | "true" | "false">("__no_change__");
  const [bulkVipMode, setBulkVipMode] = useState<"none" | "set" | "discount_pct" | "clear">("none");
  const [bulkVipValue, setBulkVipValue] = useState<string>("");
  const [bulkVipClient, setBulkVipClient] = useState<string>("ALL_VIP");
  const [bulkVipValidUntil, setBulkVipValidUntil] = useState<string>("");

  // ── Inline Row Edit State ──────────────────────────────────────────
  const [editingRowId, setEditingRowId] = useState<string | null>(null);
  const [savingRowId, setSavingRowId] = useState<string | null>(null);
  const [inlineBranchMenuOpen, setInlineBranchMenuOpen] = useState(false);
  const [inlineBranchSearch, setInlineBranchSearch] = useState("");
  const inlineBranchDropdownRef = useRef<HTMLDivElement | null>(null);
  const [expandedBranchProductIds, setExpandedBranchProductIds] = useState<Set<string>>(() => new Set());
  const [rowDraft, setRowDraft] = useState<{
    sku: string;
    nameAr: string;
    nameEn: string;
    categoryId: string;
    group: string;
    branchId: string;
    branchIds: string[];
    qty: string;
    costPrice: string;
    sellingPrice: string;
    showOnPos: boolean;
  }>({
    sku: "",
    nameAr: "",
    nameEn: "",
    categoryId: "",
    group: "",
    branchId: "ALL",
    branchIds: [],
    qty: "0",
    costPrice: "0",
    sellingPrice: "0",
    showOnPos: true,
  });

  // Modal states
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<InventoryProduct | null>(null);
  const [deleteCandidate, setDeleteCandidate] = useState<InventoryProduct | null>(null);
  const [vipModalProduct, setVipModalProduct] = useState<InventoryProduct | null>(null);
  const [priceImportModalOpen, setPriceImportModalOpen] = useState(false);
  const [priceImportMode, setPriceImportMode] = useState<PriceImportMode>("price");
  const [quickVipPrice, setQuickVipPrice] = useState<string>("");
  const [quickVipEntries, setQuickVipEntries] = useState<{ clientKey: string; price: string }[]>([]);
  const [quickVipNewClient, setQuickVipNewClient] = useState<string>("");
  const [quickVipNewPrice, setQuickVipNewPrice] = useState<string>("");
  const [quickVipValidUntil, setQuickVipValidUntil] = useState<string>("");
  const [quickVipSaving, setQuickVipSaving] = useState(false);
  const [isImportDropdownOpen, setIsImportDropdownOpen] = useState(false);
  const importDropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (importDropdownRef.current && !importDropdownRef.current.contains(e.target as Node)) {
        setIsImportDropdownOpen(false);
      }
      if (
        inlineBranchDropdownRef.current &&
        !inlineBranchDropdownRef.current.contains(e.target as Node)
      ) {
        setInlineBranchMenuOpen(false);
      }
      if (
        bulkBranchDropdownRef.current &&
        !bulkBranchDropdownRef.current.contains(e.target as Node)
      ) {
        setBulkBranchMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  // Form states
  const [sku, setSku] = useState("");
  const [nameAr, setNameAr] = useState("");
  const [nameEn, setNameEn] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [warehouseId, setWarehouseId] = useState("");
  const [selectedWarehouseIds, setSelectedWarehouseIds] = useState<string[]>([]);
  const [isAllBranches, setIsAllBranches] = useState(false);
  const [warehouseDropdownOpen, setWarehouseDropdownOpen] = useState(false);
  const [unitId, setUnitId] = useState("");
  const [costPrice, setCostPrice] = useState(0);
  const [sellingPrice, setSellingPrice] = useState(0);
  const [qty, setQty] = useState(0);
  const [minStock, setMinStock] = useState(10);
  const [isRawMaterial, setIsRawMaterial] = useState(false);
  const [technicalType, setTechnicalType] = useState<ProductTechnicalType>("ON_DEMAND_ASSEMBLY");
  const [group, setGroup] = useState("");
  const [branchId, setBranchId] = useState("");
  const [showOnPos, setShowOnPos] = useState(true);
  const [imageUrl, setImageUrl] = useState("");
  const [imageSource, setImageSource] = useState<"url" | "upload">("url");
  const [scanStatus, setScanStatus] = useState<"idle" | "scanning" | "safe" | "danger">("idle");
  const [scanMessage, setScanMessage] = useState("");
  const [skuError, setSkuError] = useState<string | null>(null);
  const [formModalTab, setFormModalTab] = useState<"details" | "components">("details");
  const [vat, setVat] = useState<number>(14);
  const [vipPrice, setVipPrice] = useState<number | undefined>(undefined);
  const [selectedVipClientIds, setSelectedVipClientIds] = useState<string[]>([]);
  const [vipValidUntil, setVipValidUntil] = useState<string>("");
  const [vipClientSearch, setVipClientSearch] = useState<string>("");
  const [components, setComponents] = useState<BomComponentItem[]>([]);

  const availableRawMaterials = useMemo(() => {
    return products.filter(
      (p) =>
        (p.isRawMaterial ||
          p.technicalType === "RAW_MATERIAL" ||
          p.technicalType === "SEMI_FINISHED") &&
        (!editingProduct || p.id !== editingProduct.id)
    );
  }, [products, editingProduct]);

  const availableOtherProducts = useMemo(() => {
    return products.filter(
      (p) =>
        !p.isRawMaterial &&
        p.technicalType !== "RAW_MATERIAL" &&
        p.technicalType !== "SEMI_FINISHED" &&
        (!editingProduct || p.id !== editingProduct.id)
    );
  }, [products, editingProduct]);

  const totalComponentsCost = useMemo(() => {
    return components.reduce((acc, c) => {
      const selectedProd = products.find(
        (p) => p.id === (c.componentProductId || c.rawMaterialProductId)
      );
      const unitCost =
        c.unitCost !== undefined ? c.unitCost : selectedProd?.costPrice || 0;
      const lineCost = (c.quantity || 0) * unitCost;
      return acc + (isNaN(lineCost) ? 0 : lineCost);
    }, 0);
  }, [components, products]);

  const handleAddComponentRow = () => {
    const rawList = products.filter(
      (p) =>
        (p.isRawMaterial || p.technicalType === "RAW_MATERIAL") &&
        (!editingProduct || p.id !== editingProduct.id)
    );
    const fallbackList = products.filter(
      (p) => !editingProduct || p.id !== editingProduct.id
    );
    const item = rawList[0] || fallbackList[0];
    if (!item) return;

    setComponents((prev) => [
      ...prev,
      {
        componentProductId: item.id,
        rawMaterialProductId: item.id,
        quantity: 1,
        unitId: item.unitId,
        unitCost: item.costPrice || 0,
        totalCost: item.costPrice || 0,
        wastePercent: 0,
      },
    ]);
  };

  const handleUpdateComponent = (
    index: number,
    field: keyof BomComponentItem,
    value: any
  ) => {
    setComponents((prev) => {
      const next = [...prev];
      const row = { ...next[index]! };

      if (field === "componentProductId") {
        row.componentProductId = value;
        row.rawMaterialProductId = value;
        const selected = products.find((p) => p.id === value);
        if (selected) {
          row.unitId = selected.unitId;
          row.unitCost = selected.costPrice || 0;
          row.totalCost = (row.quantity || 1) * (selected.costPrice || 0);
        }
      } else if (field === "quantity") {
        const qtyVal = Math.max(0, Number(value) || 0);
        row.quantity = qtyVal;
        row.totalCost = qtyVal * (row.unitCost || 0);
      } else if (field === "unitCost") {
        const costVal = Math.max(0, Number(value) || 0);
        row.unitCost = costVal;
        row.totalCost = (row.quantity || 1) * costVal;
      } else if (field === "unitId") {
        row.unitId = value;
      } else if (field === "wastePercent") {
        row.wastePercent = Math.max(0, Number(value) || 0);
      }

      next[index] = row;
      return next;
    });
  };

  const handleRemoveComponent = (index: number) => {
    setComponents((prev) => prev.filter((_, idx) => idx !== index));
  };

  const applyComponentsCostToProduct = () => {
    if (totalComponentsCost > 0) {
      setCostPrice(Number(totalComponentsCost.toFixed(2)));
      toast.success(
        lang === "ar"
          ? `تم اعتماد تكلفة المكونات (${totalComponentsCost.toFixed(2)} ج.م) كسعر تكلفة للصنف`
          : `Applied component cost (${totalComponentsCost.toFixed(2)} EGP) as product cost price`
      );
    }
  };

  const { partners } = usePartnersStore();
  const allClientOptions = useMemo(() => {
    if (!partners || partners.length === 0) return [];
    const seen = new Set<string>();
    const list: Array<{ id: string; name: string; nameEn: string; type: any; phone: string }> = [];
    for (const p of partners) {
      if (p.type === "customer" && !seen.has(p.id)) {
        list.push({
          id: p.id,
          name: p.name.ar,
          nameEn: p.name.en,
          type: p.group || ("retail" as any),
          phone: p.phone,
        });
        seen.add(p.id);
      }
    }
    return list;
  }, [partners]);

  const filteredClientOptions = useMemo(() => {
    if (!vipClientSearch.trim()) return allClientOptions;
    const q = vipClientSearch.trim().toLowerCase();
    return allClientOptions.filter(
      (c) => c.name.toLowerCase().includes(q) || (c.phone && c.phone.includes(q))
    );
  }, [allClientOptions, vipClientSearch]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // ── Image Auto-Compression & Safety helpers ─────────────────────────
  const compressImage = useCallback((file: File, maxDim = 800, quality = 0.82): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            if (width > height) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            } else {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            resolve(e.target?.result as string);
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          const dataUrl = canvas.toDataURL("image/webp", quality) || canvas.toDataURL("image/jpeg", quality);
          resolve(dataUrl);
        };
        img.onerror = () => reject(new Error(pick("فشل معالجة بيانات الصورة", "Failed to decode image data")));
        img.src = e.target?.result as string;
      };
      reader.onerror = () => reject(new Error(pick("فشل قراءة ملف الصورة", "Failed to read image file")));
      reader.readAsDataURL(file);
    });
  }, [pick]);

  const scanFile = useCallback(async (file: File): Promise<string> => {
    if (file.size > 10 * 1024 * 1024) {
      throw new Error(pick("الملف أكبر من 10MB المسموح به", "File exceeds 10MB limit"));
    }
    const allowed = ["image/png", "image/jpeg", "image/webp", "image/jpg"];
    if (!allowed.includes(file.type) && !file.type.startsWith("image/")) {
      throw new Error(pick("نوع الملف غير مدعوم. المسموح: PNG, JPEG, WebP", "Unsupported type. Allowed: PNG, JPEG, WebP"));
    }
    // Auto compress and optimize image to high-performance WebP
    return await compressImage(file);
  }, [compressImage, pick]);

  const scanUrl = useCallback(async (url: string): Promise<void> => {
    if (!url) return;
    // Basic pattern checks on the URL itself
    for (const pat of SUSPICIOUS_PATTERNS) {
      if (pat.test(url)) throw new Error(pick("الرابط يحتوي على نمط مشبوه", "URL contains suspicious pattern"));
    }
    if (!url.startsWith("https://")) throw new Error(pick("يجب أن يبدأ الرابط بـ https://", "URL must use https://"));
    // Check content-type via HEAD request
    try {
      const res = await fetch(url, { method: "HEAD", signal: AbortSignal.timeout(5000) });
      const ct = res.headers.get("content-type") || "";
      if (!ct.startsWith("image/")) throw new Error(pick("الرابط لا يشير إلى صورة صحيحة", "URL does not point to a valid image"));
    } catch (e: unknown) {
      // If fetch fails (CORS etc.) but URL looks like an image path, allow it
      const ext = url.split(".").pop()?.toLowerCase() || "";
      if (!["png", "jpg", "jpeg", "webp"].includes(ext)) {
        throw new Error(pick("تعذر التحقق من الرابط — يجب أن ينتهي بـ png/jpg/webp", "Cannot verify URL — must end with png/jpg/webp"));
      }
    }
  }, [pick]);

  const handleFileUpload = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setScanStatus("scanning");
    setScanMessage(pick("جاري فحص الملف...", "Scanning file..."));
    try {
      const objUrl = await scanFile(file);
      setImageUrl(objUrl);
      setScanStatus("safe");
      setScanMessage(pick("✅ الصورة آمنة وتم رفعها بنجاح", "✅ Image is safe and uploaded"));
    } catch (err: unknown) {
      setScanStatus("danger");
      setScanMessage(String(err));
      setImageUrl("");
    }
    if (fileInputRef.current) fileInputRef.current.value = "";
  }, [scanFile, pick]);

  const handleUrlScan = useCallback(async (url: string) => {
    if (!url) { setScanStatus("idle"); setScanMessage(""); return; }
    setScanStatus("scanning");
    setScanMessage(pick("جاري فحص الرابط...", "Scanning URL..."));
    try {
      await scanUrl(url);
      setScanStatus("safe");
      setScanMessage(pick("✅ الرابط آمن", "✅ URL is safe"));
    } catch (err: unknown) {
      setScanStatus("danger");
      setScanMessage(String(err));
    }
  }, [scanUrl, pick]);

  const generateSkuForType = useCallback(
    (type: "factory" | "branch", existingList = products) => {
      const prefix = type === "factory" ? "FAC-" : "BRN-";
      let maxNum = 1000;
      for (const p of existingList) {
        if (p.sku && p.sku.toUpperCase().startsWith(prefix)) {
          const numPart = parseInt(p.sku.slice(prefix.length), 10);
          if (!isNaN(numPart) && numPart > maxNum) {
            maxNum = numPart;
          }
        }
      }
      let candidate = `${prefix}${maxNum + 1}`;
      let counter = maxNum + 1;
      while (existingList.some((p) => p.sku.toUpperCase() === candidate)) {
        counter++;
        candidate = `${prefix}${counter}`;
      }
      return candidate;
    },
    [products]
  );

  const handleTypeChange = (newIsRaw: boolean) => {
    setIsRawMaterial(newIsRaw);
    if (newIsRaw) {
      setTechnicalType("SEMI_FINISHED");
      setShowOnPos(false);
      if (
        !editingProduct ||
        !sku ||
        sku.startsWith("BRN-") ||
        sku.startsWith("PROD-") ||
        sku.startsWith("FAC-")
      ) {
        setSku(generateSkuForType("factory"));
        setSkuError(null);
      }
    } else {
      setTechnicalType("ON_DEMAND_ASSEMBLY");
      setShowOnPos(true);
      if (
        !editingProduct ||
        !sku ||
        sku.startsWith("FAC-") ||
        sku.startsWith("PROD-") ||
        sku.startsWith("BRN-")
      ) {
        setSku(generateSkuForType("branch"));
        setSkuError(null);
      }
    }
  };

  const handleTechnicalTypeChange = (newTech: ProductTechnicalType) => {
    setTechnicalType(newTech);
    if (newTech === "RAW_MATERIAL") {
      setIsRawMaterial(true);
      setShowOnPos(false);
      setSku(generateSkuForType("factory"));
    } else if (newTech === "SEMI_FINISHED") {
      setIsRawMaterial(true);
      setShowOnPos(false);
      setSku(generateSkuForType("factory"));
    } else if (newTech === "FINISHED") {
      setIsRawMaterial(false);
      setShowOnPos(true);
      setSku(generateSkuForType("branch"));
    } else {
      // ON_DEMAND_ASSEMBLY
      setIsRawMaterial(false);
      setShowOnPos(true);
      setSku(generateSkuForType("branch"));
    }
    setSkuError(null);
  };

  const openAddModal = () => {
    setEditingProduct(null);
    setIsRawMaterial(false);
    setTechnicalType("ON_DEMAND_ASSEMBLY");
    setSku(generateSkuForType("branch"));
    setNameAr("");
    setNameEn("");
    setCategoryId(categories[0]?.id || "");
    const firstWhId = warehouses[0]?.id || "";
    setWarehouseId(firstWhId);
    setSelectedWarehouseIds([]);
    setIsAllBranches(true);
    setWarehouseDropdownOpen(false);
    setUnitId(units[0]?.id || "");
    setCostPrice(30);
    setSellingPrice(60);
    setVat(14);
    setQty(50);
    setMinStock(15);
    setVipPrice(undefined);
    setSelectedVipClientIds([]);
    setVipValidUntil("");
    setGroup("");
    setBranchId("");
    setShowOnPos(true);
    setImageUrl("");
    setImageSource("url");
    setScanStatus("idle");
    setScanMessage("");
    setSkuError(null);
    setFormModalTab("details");
    setComponents([]);
    setIsFormModalOpen(true);
  };

  const openEditModal = (p: InventoryProduct) => {
    setEditingProduct(p);
    setSku(p.sku);
    setNameAr(p.name.ar);
    setNameEn(p.name.en);
    setCategoryId(p.categoryId);
    setWarehouseId(p.warehouseId);
    const effBranchIds = getEffectiveProductBranchIds(p).map((bid) => {
      const matched = branches.find(
        (b) =>
          String(b.id).trim().toLowerCase() === bid ||
          (b.code && String(b.code).trim().toLowerCase() === bid)
      );
      return matched ? matched.id : bid;
    });
    const uniqueBranchIds = Array.from(new Set(effBranchIds));
    if (uniqueBranchIds.length === 0) {
      setIsAllBranches(true);
      setSelectedWarehouseIds([]);
    } else {
      setIsAllBranches(false);
      setSelectedWarehouseIds(uniqueBranchIds);
    }
    setWarehouseDropdownOpen(false);
    setUnitId(p.unitId);
    setCostPrice(p.costPrice);
    setSellingPrice(p.sellingPrice);
    setVat(p.vat !== undefined ? Number(p.vat) : 14);
    setVipPrice(p.vipPrice && p.vipPrice > 0 ? Number(p.vipPrice) : undefined);
    setSelectedVipClientIds(p.vipClientIds || []);
    setVipValidUntil(p.vipValidUntil || "");
    setQty(p.qty);
    const isFactory = p.productType === "factory" || Boolean(p.isRawMaterial);
    setIsRawMaterial(isFactory);
    const techType: ProductTechnicalType =
      p.technicalType ||
      (p.isRawMaterial
        ? "RAW_MATERIAL"
        : p.productType === "factory"
          ? "SEMI_FINISHED"
          : p.sku === "BRN-1041"
            ? "FINISHED"
            : "ON_DEMAND_ASSEMBLY");
    setTechnicalType(techType);
    setGroup(p.group || "");
    setBranchId(p.branchId || "");
    setShowOnPos(p.showOnPos !== undefined ? p.showOnPos : !isFactory);
    setImageUrl(p.image || "");
    setImageSource("url");
    setScanStatus(p.image ? "safe" : "idle");
    setScanMessage(p.image ? pick("✅ صورة محفوظة مسبقاً", "✅ Previously saved image") : "");
    setSkuError(null);
    setFormModalTab("details");

    // Pre-populate components from existing BOM if found
    const existingBom =
      boms.find((b) => b.finishedProductId === p.id && b.status === "active") ||
      boms.find((b) => b.finishedProductId === p.id);
    if (existingBom && existingBom.components && existingBom.components.length > 0) {
      setComponents(
        existingBom.components.map((c) => {
          const raw = products.find(
            (prod) => prod.id === (c.componentProductId || c.rawMaterialProductId)
          );
          const uCost = c.unitCost || raw?.costPrice || 0;
          return {
            ...c,
            componentProductId: c.componentProductId || c.rawMaterialProductId || "",
            unitId: c.unitId || raw?.unitId || "",
            unitCost: uCost,
            totalCost: (c.quantity || 1) * uCost,
          };
        })
      );
    } else {
      setComponents([]);
    }

    setIsFormModalOpen(true);
  };

  const openQuickVipModal = (p: InventoryProduct) => {
    setVipModalProduct(p);
    setQuickVipPrice(p.vipPrice && p.vipPrice > 0 ? String(p.vipPrice) : "");
    const parsedEntries = (p.vipClientIds || [])
      .map((raw) => parseVipClientEntry(raw))
      .filter((e) => e.clientKey && e.clientKey !== "ALL_VIP")
      .map((e) => ({
        clientKey: e.clientKey,
        price: e.price && e.price > 0 ? String(e.price) : String(p.vipPrice || ""),
      }));
    setQuickVipEntries(parsedEntries);
    setQuickVipNewClient("");
    setQuickVipNewPrice(p.sellingPrice ? String(p.sellingPrice) : "");
    setQuickVipValidUntil(p.vipValidUntil || "");
  };

  const handleSaveQuickVip = async () => {
    if (!vipModalProduct) return;
    setQuickVipSaving(true);
    try {
      const defPriceNum = Number(quickVipPrice);
      const formattedEntries: string[] = [];
      for (const row of quickVipEntries) {
        const key = row.clientKey.trim();
        const pr = Number(row.price);
        if (!key) continue;
        if (!isNaN(pr) && pr > 0) {
          formattedEntries.push(formatVipClientEntry(key, Math.round(pr * 100) / 100));
        } else {
          formattedEntries.push(key);
        }
      }
      if (!isNaN(defPriceNum) && defPriceNum > 0 && formattedEntries.length === 0) {
        formattedEntries.push("ALL_VIP");
      }
      await onUpdateProduct(vipModalProduct.id, {
        vipPrice: !isNaN(defPriceNum) && defPriceNum > 0 ? Math.round(defPriceNum * 100) / 100 : undefined,
        vipClientIds: formattedEntries,
        vipValidUntil: quickVipValidUntil || undefined,
      });
      toast.success(
        pick(
          `تم حفظ أسعار VIP للصنف "${vipModalProduct.name.ar}"`,
          `VIP prices saved for "${vipModalProduct.name.en}"`
        )
      );
      setVipModalProduct(null);
    } catch (err) {
      console.error("Quick VIP save failed:", err);
      toast.error(pick("تعذر حفظ أسعار VIP", "Failed to save VIP prices"));
    } finally {
      setQuickVipSaving(false);
    }
  };

  const openEditModalWithComponents = (p: InventoryProduct) => {
    openEditModal(p);
    setFormModalTab("components");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sku || !nameAr) return;

    // Duplicate SKU guard
    const skuTrimmed = sku.trim().toUpperCase();
    const duplicateSku = products.find(
      (p) => p.sku.toUpperCase() === skuTrimmed && p.id !== editingProduct?.id
    );
    if (duplicateSku) {
      setSkuError(
        pick(
          `كود الصنف "${sku}" مستخدم بالفعل في: ${pick(duplicateSku.name.ar, duplicateSku.name.en)}`,
          `SKU "${sku}" already exists: ${pick(duplicateSku.name.ar, duplicateSku.name.en)}`
        )
      );
      return;
    }
    setSkuError(null);

    const isRaw = technicalType === "RAW_MATERIAL";
    const prodType: "factory" | "branch" =
      technicalType === "SEMI_FINISHED" || technicalType === "RAW_MATERIAL" ? "factory" : "branch";
    const isAssembly = technicalType === "ON_DEMAND_ASSEMBLY" || components.length > 0;
    const trackInventory = technicalType !== "ON_DEMAND_ASSEMBLY";

    const effectiveWarehouseId = warehouseId || warehouses[0]?.id || "";
    const effectiveBranchIds = isAllBranches ? [] : selectedWarehouseIds;
    const effectiveBranchId =
      effectiveBranchIds.length > 0 ? effectiveBranchIds[0] : "ALL";

    let targetProductId = editingProduct?.id;

    if (editingProduct) {
      await onUpdateProduct(editingProduct.id, {
        sku: skuTrimmed,
        name: { ar: nameAr, en: nameEn || nameAr },
        categoryId,
        warehouseId: effectiveWarehouseId,
        unitId,
        costPrice: Number(costPrice),
        sellingPrice: Number(sellingPrice),
        vat: vat !== undefined && !isNaN(Number(vat)) ? Number(vat) : 14,
        qty: Number(qty),
        minStock: Number(minStock),
        isRawMaterial: isRaw,
        productType: prodType,
        technicalType,
        isAssemblyProduct: isAssembly,
        trackInventory,
        group: group || undefined,
        branchId: effectiveBranchId,
        branchIds: effectiveBranchIds,
        showOnPos,
        vipPrice: vipPrice && vipPrice > 0 ? vipPrice : undefined,
        vipClientIds: selectedVipClientIds,
        vipValidUntil: vipValidUntil || undefined,
        ...(scanStatus === "safe" && imageUrl.trim() ? { image: imageUrl.trim() } : editingProduct?.image ? { image: editingProduct.image } : {}),
      });
      targetProductId = editingProduct.id;
    } else {
      const created: any = await onAddProduct({
        sku: skuTrimmed,
        name: { ar: nameAr, en: nameEn || nameAr },
        categoryId,
        warehouseId: effectiveWarehouseId,
        unitId,
        costPrice: Number(costPrice),
        sellingPrice: Number(sellingPrice),
        vat: vat !== undefined && !isNaN(Number(vat)) ? Number(vat) : 14,
        qty: Number(qty),
        minStock: Number(minStock),
        isRawMaterial: isRaw,
        productType: prodType,
        technicalType,
        isAssemblyProduct: isAssembly,
        trackInventory,
        group: group || undefined,
        branchId: effectiveBranchId,
        branchIds: effectiveBranchIds,
        showOnPos,
        vipPrice: vipPrice && vipPrice > 0 ? vipPrice : undefined,
        vipClientIds: selectedVipClientIds,
        vipValidUntil: vipValidUntil || undefined,
        ...(imageUrl.trim() ? { image: imageUrl.trim() } : {}),
      });
      targetProductId = created?.id;
    }

    // Save Recipe / Components to BOM
    if (targetProductId) {
      const existingBom =
        boms.find((b) => b.finishedProductId === targetProductId && b.status === "active") ||
        boms.find((b) => b.finishedProductId === targetProductId);

      if (components.length > 0) {
        if (existingBom) {
          await onUpdateBom?.(existingBom.id, {
            name: { ar: `وصفة ${nameAr}`, en: `Recipe ${nameEn || nameAr}` },
            outputYield: 1,
            outputUnitId: unitId,
            components,
            status: "active",
          });
        } else {
          await onAddBom?.({
            code: `BOM-${skuTrimmed}`,
            name: { ar: `وصفة ${nameAr}`, en: `Recipe ${nameEn || nameAr}` },
            finishedProductId: targetProductId,
            outputYield: 1,
            outputUnitId: unitId,
            overheadCost: 0,
            components,
            status: "active",
          });
        }
      } else if (existingBom && components.length === 0) {
        await onUpdateBom?.(existingBom.id, {
          components: [],
        });
      }
    }

    setIsFormModalOpen(false);
    toast.success(
      editingProduct
        ? pick("تم حفظ وتحديث بيانات الصنف بنجاح", "Product updated successfully")
        : pick("تمت إضافة الصنف الجديد بنجاح", "Product added successfully")
    );
  };

  // Unique groups from products list
  const availableGroups = useMemo(() => {
    const set = new Set<string>();
    for (const p of products) {
      if (p.group) set.add(p.group);
    }
    return Array.from(set);
  }, [products]);

  // Filter products
  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const vipClientObj =
      selectedVipFilter !== "all" && selectedVipFilter !== "any_vip" && selectedVipFilter !== "ALL_VIP"
        ? allClientOptions.find((c) => c.id === selectedVipFilter)
        : undefined;

    return products.filter((p) => {
      if (showLowStockOnly && p.qty >= p.minStock) return false;
      if (selectedProductType === "on_demand") {
        if (p.technicalType !== "ON_DEMAND_ASSEMBLY" && !p.isAssemblyProduct) return false;
      }
      if (selectedProductType === "factory") {
        if (!p.isRawMaterial && p.productType !== "factory" && p.technicalType !== "SEMI_FINISHED") return false;
      }
      if (selectedProductType === "branch") {
        if (p.isRawMaterial || p.productType === "factory") return false;
      }
      if (selectedProductType === "raw") {
        if (p.technicalType !== "RAW_MATERIAL" && !p.isRawMaterial) return false;
      }
      if (selectedProductType === "finished") {
        const isFinished =
          p.technicalType === "FINISHED" ||
          (!p.isRawMaterial &&
            p.technicalType !== "ON_DEMAND_ASSEMBLY" &&
            !p.isAssemblyProduct &&
            p.technicalType !== "SEMI_FINISHED" &&
            p.productType !== "factory");
        if (!isFinished) return false;
      }
      if (selectedCategory !== "all" && p.categoryId !== selectedCategory) return false;

      // Support filtering by BOTH Branches (branch::... including multi-branch) and Warehouses (wh::... or raw id)
      if (selectedWarehouse !== "all") {
        const prodBranches = getEffectiveProductBranchIds(p);
        if (selectedWarehouse === "branch::global") {
          if (prodBranches.length > 0) return false;
        } else if (selectedWarehouse.startsWith("branch::")) {
          const targetBranchId = selectedWarehouse.slice("branch::".length).trim().toLowerCase();
          const matchedBr = branches.find((b) => String(b.id).trim().toLowerCase() === targetBranchId);
          const targetCode = matchedBr?.code ? String(matchedBr.code).trim().toLowerCase() : "";
          const matchesBranch =
            prodBranches.includes(targetBranchId) ||
            (Boolean(targetCode) && prodBranches.includes(targetCode));
          if (!matchesBranch) return false;
        } else if (selectedWarehouse.startsWith("wh::")) {
          const targetWhId = selectedWarehouse.slice("wh::".length);
          if (p.warehouseId !== targetWhId) return false;
        } else {
          if (p.warehouseId !== selectedWarehouse && !prodBranches.includes(selectedWarehouse.toLowerCase())) return false;
        }
      }

      if (selectedGroup !== "all" && p.group !== selectedGroup) return false;
      if (selectedVipFilter !== "all") {
        const hasVip = hasAnyVipPricing(p);
        if (!hasVip) return false;
        const ids = (p.vipClientIds || []).map((c) => parseVipClientEntry(c).clientKey.toLowerCase());
        const isGlobalVip = ids.some((c) => c === "all_vip" || c === "*" || c === "all");
        if (selectedVipFilter === "ALL_VIP") {
          if (!isGlobalVip) return false;
        } else if (selectedVipFilter !== "any_vip") {
          const targetKeys = [
            selectedVipFilter.toLowerCase(),
            ...(vipClientObj?.name ? [vipClientObj.name.toLowerCase()] : []),
            ...(vipClientObj?.nameEn ? [vipClientObj.nameEn.toLowerCase()] : []),
          ];
          const matchesClient = ids.some((idKey) => targetKeys.includes(idKey));
          if (!matchesClient && !isGlobalVip) return false;
        }
      }
      if (!q) return true;
      return (
        p.sku.toLowerCase().includes(q) ||
        p.name.ar.toLowerCase().includes(q) ||
        p.name.en.toLowerCase().includes(q) ||
        (p.group && p.group.toLowerCase().includes(q))
      );
    });
  }, [products, branches, allClientOptions, searchQuery, selectedCategory, selectedWarehouse, selectedGroup, selectedProductType, showLowStockOnly, selectedVipFilter]);

  const {
    currentPage: productPage,
    setCurrentPage: setProductPage,
    paginatedItems: paginatedProducts,
  } = usePagination(filteredProducts, 30);

  // Reset pagination to page 1 whenever any filter changes
  useEffect(() => {
    setProductPage(1);
  }, [searchQuery, selectedCategory, selectedWarehouse, selectedGroup, selectedProductType, showLowStockOnly, selectedVipFilter, setProductPage]);

  const selectedIdSet = useMemo(() => new Set(selectedProductIds), [selectedProductIds]);
  const allPageSelected =
    paginatedProducts.length > 0 && paginatedProducts.every((p) => selectedIdSet.has(p.id));

  const toggleProductSelect = (id: string) => {
    setSelectedProductIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleSelectPage = () => {
    if (allPageSelected) {
      const pageIds = new Set(paginatedProducts.map((p) => p.id));
      setSelectedProductIds((prev) => prev.filter((id) => !pageIds.has(id)));
    } else {
      setSelectedProductIds((prev) => {
        const next = new Set(prev);
        for (const p of paginatedProducts) next.add(p.id);
        return Array.from(next);
      });
    }
  };

  const selectAllFiltered = () => {
    setSelectedProductIds(filteredProducts.map((p) => p.id));
  };

  const openBulkEditModal = () => {
    if (selectedProductIds.length === 0) {
      if (filteredProducts.length === 0) {
        toast.info(pick("لا توجد أصناف لتعديلها", "No products to edit"));
        return;
      }
      setSelectedProductIds(paginatedProducts.map((p) => p.id));
    }
    setBulkCategory("__no_change__");
    setBulkGroup("");
    setBulkBranchMode("no_change");
    setBulkBranchIds([]);
    setBulkBranchMenuOpen(false);
    setBulkBranchSearch("");
    setBulkSkuPrefix("");
    setBulkPriceMode("none");
    setBulkPriceValue("");
    setBulkCostValue("");
    setBulkShowOnPos("__no_change__");
    setBulkVipMode("none");
    setBulkVipValue("");
    setBulkVipClient("ALL_VIP");
    setBulkVipValidUntil("");
    setBulkEditOpen(true);
  };

  const handleSelectBySkuPrefix = (rawPrefix?: string) => {
    const prefix = (rawPrefix ?? bulkSkuPrefix).trim().toLowerCase();
    if (!prefix) {
      toast.info(pick("اكتب بادئة الكود أولاً (مثل WAZ)", "Enter a SKU prefix first (e.g. WAZ)"));
      return;
    }
    const matched = products.filter((p) =>
      String(p.sku || "").trim().toLowerCase().startsWith(prefix)
    );
    if (matched.length === 0) {
      toast.info(
        pick(
          `لا توجد أصناف يبدأ كودها بـ "${prefix.toUpperCase()}"`,
          `No products found with SKU starting with "${prefix.toUpperCase()}"`
        )
      );
      return;
    }
    setBulkSkuPrefix(prefix.toUpperCase());
    setSelectedProductIds(matched.map((p) => p.id));
    toast.success(
      pick(
        `تم تحديد ${matched.length} صنف يبدأ كودها بـ ${prefix.toUpperCase()}`,
        `Selected ${matched.length} products starting with ${prefix.toUpperCase()}`
      )
    );
  };

  const handleApplyBulkEdit = async () => {
    if (selectedProductIds.length === 0) return;
    const priceNum = Number(bulkPriceValue);
    const costNum = Number(bulkCostValue);
    const vipNum = Number(bulkVipValue);

    const hasBranchChange =
      bulkBranchMode === "all" || (bulkBranchMode === "specific" && bulkBranchIds.length > 0);
    const hasAnyChange =
      bulkCategory !== "__no_change__" ||
      bulkGroup.trim() !== "" ||
      hasBranchChange ||
      (bulkPriceMode !== "none" && bulkPriceValue.trim() !== "" && !isNaN(priceNum)) ||
      (bulkCostValue.trim() !== "" && !isNaN(costNum)) ||
      bulkShowOnPos !== "__no_change__" ||
      bulkVipMode !== "none";

    if (!hasAnyChange) {
      toast.info(pick("يرجى اختيار حقل واحد على الأقل للتعديل", "Select at least one field to update"));
      return;
    }

    setBulkApplying(true);
    try {
      const targets = products.filter((p) => selectedIdSet.has(p.id));
      for (const prod of targets) {
        const updates: Partial<InventoryProduct> = {};
        if (bulkCategory !== "__no_change__") updates.categoryId = bulkCategory;
        if (bulkGroup.trim() !== "") updates.group = bulkGroup.trim();
        if (bulkBranchMode === "all") {
          updates.branchId = "ALL";
          updates.branchIds = [];
        } else if (bulkBranchMode === "specific" && bulkBranchIds.length > 0) {
          updates.branchId = bulkBranchIds[0];
          updates.branchIds = bulkBranchIds;
        }
        if (bulkCostValue.trim() !== "" && !isNaN(costNum) && costNum >= 0) {
          updates.costPrice = Math.round(costNum * 100) / 100;
        }
        let nextSellingPrice = prod.sellingPrice;
        if (bulkPriceMode === "set" && bulkPriceValue.trim() !== "" && !isNaN(priceNum) && priceNum >= 0) {
          nextSellingPrice = Math.round(priceNum * 100) / 100;
          updates.sellingPrice = nextSellingPrice;
        } else if (bulkPriceMode === "increase_pct" && bulkPriceValue.trim() !== "" && !isNaN(priceNum)) {
          nextSellingPrice = Math.round(prod.sellingPrice * (1 + priceNum / 100) * 100) / 100;
          updates.sellingPrice = nextSellingPrice;
        } else if (bulkPriceMode === "decrease_pct" && bulkPriceValue.trim() !== "" && !isNaN(priceNum)) {
          nextSellingPrice = Math.max(0, Math.round(prod.sellingPrice * (1 - priceNum / 100) * 100) / 100);
          updates.sellingPrice = nextSellingPrice;
        }
        if (bulkShowOnPos === "true") updates.showOnPos = true;
        else if (bulkShowOnPos === "false") updates.showOnPos = false;

        if (bulkVipMode === "clear") {
          updates.vipPrice = undefined;
          updates.vipClientIds = [];
          updates.vipValidUntil = undefined;
        } else if (
          (bulkVipMode === "set" || bulkVipMode === "discount_pct") &&
          bulkVipValue.trim() !== "" &&
          !isNaN(vipNum) &&
          vipNum > 0
        ) {
          const computedVip =
            bulkVipMode === "set"
              ? Math.round(vipNum * 100) / 100
              : Math.max(0, Math.round(nextSellingPrice * (1 - vipNum / 100) * 100) / 100);
          if (bulkVipClient === "ALL_VIP") {
            updates.vipPrice = computedVip;
            updates.vipClientIds = ["ALL_VIP"];
          } else {
            const clientObj = allClientOptions.find((c) => c.id === bulkVipClient || c.name === bulkVipClient);
            const targetKey = clientObj?.name || bulkVipClient;
            const existingEntries = (prod.vipClientIds || []).filter((e) => {
              const k = parseVipClientEntry(e).clientKey;
              return k !== "ALL_VIP" && k !== targetKey && k !== bulkVipClient;
            });
            updates.vipClientIds = [...existingEntries, formatVipClientEntry(targetKey, computedVip)];
            if (!prod.vipPrice || prod.vipPrice <= 0) {
              updates.vipPrice = computedVip;
            }
          }
          if (bulkVipValidUntil) updates.vipValidUntil = bulkVipValidUntil;
        }

        if (Object.keys(updates).length > 0) {
          await onUpdateProduct(prod.id, updates);
        }
      }
      toast.success(
        pick(
          `تم تطبيق التعديل الجماعي على ${targets.length} صنف بنجاح`,
          `Bulk edited ${targets.length} products successfully`
        )
      );
      setBulkEditOpen(false);
      setSelectedProductIds([]);
    } catch (err) {
      console.error("Bulk edit failed:", err);
      toast.error(pick("حدث خطأ أثناء التعديل الجماعي", "Error applying bulk edit"));
    } finally {
      setBulkApplying(false);
    }
  };

  const startInlineEdit = (p: InventoryProduct) => {
    const effIds = getEffectiveProductBranchIds(p).map((bid) => {
      const matched = branches.find(
        (b) =>
          String(b.id).trim().toLowerCase() === bid ||
          (b.code && String(b.code).trim().toLowerCase() === bid)
      );
      return matched ? matched.id : bid;
    });
    const uniqueIds = Array.from(new Set(effIds));
    setEditingRowId(p.id);
    setInlineBranchMenuOpen(false);
    setInlineBranchSearch("");
    setRowDraft({
      sku: p.sku || "",
      nameAr: p.name?.ar || "",
      nameEn: p.name?.en || "",
      categoryId: p.categoryId || "",
      group: p.group || "",
      branchId: uniqueIds.length > 0 ? uniqueIds[0] : "ALL",
      branchIds: uniqueIds,
      qty: String(p.qty ?? 0),
      costPrice: String(p.costPrice ?? 0),
      sellingPrice: String(p.sellingPrice ?? 0),
      showOnPos: Boolean(p.showOnPos),
    });
  };

  const cancelInlineEdit = () => {
    setEditingRowId(null);
    setInlineBranchMenuOpen(false);
    setInlineBranchSearch("");
  };

  const saveInlineRow = async (p: InventoryProduct) => {
    if (savingRowId === p.id) return;
    const nextSku = rowDraft.sku.trim();
    const nextNameAr = rowDraft.nameAr.trim();
    const nextNameEn = rowDraft.nameEn.trim() || nextNameAr;
    const nextCost = Number(rowDraft.costPrice);
    const nextSelling = Number(rowDraft.sellingPrice);
    const nextQty = Number(rowDraft.qty);

    if (!nextSku || !nextNameAr) {
      toast.error(pick("الكود واسم الصنف مطلوبان", "SKU and Product Name are required"));
      return;
    }

    const roundedCost =
      !isNaN(nextCost) && nextCost >= 0 ? Math.round(nextCost * 100) / 100 : p.costPrice;
    const roundedSelling =
      !isNaN(nextSelling) && nextSelling >= 0 ? Math.round(nextSelling * 100) / 100 : p.sellingPrice;

    const updates: Partial<InventoryProduct> = {
      sku: nextSku,
      name: { ar: nextNameAr, en: nextNameEn },
      categoryId: rowDraft.categoryId || undefined,
      group: rowDraft.group.trim(),
      branchId: rowDraft.branchIds.length > 0 ? rowDraft.branchIds[0] : "ALL",
      branchIds: rowDraft.branchIds,
      costPrice: roundedCost,
      sellingPrice: roundedSelling,
      showOnPos: rowDraft.showOnPos,
    };

    const isOnDemand =
      p.technicalType === "ON_DEMAND_ASSEMBLY" ||
      (!p.isRawMaterial && p.sku.startsWith("BRN-") && p.technicalType !== "FINISHED");
    if (!isOnDemand && !isNaN(nextQty) && nextQty >= 0 && nextQty !== p.qty) {
      updates.qty = nextQty;
    }

    // If multiple rows are checked (including this row), propagate every changed shared field to all selected rows
    const otherSelected =
      selectedProductIds.length > 1 && selectedIdSet.has(p.id)
        ? products.filter((other) => other.id !== p.id && selectedIdSet.has(other.id))
        : [];

    const sharedUpdates: Partial<InventoryProduct> = {};
    if (otherSelected.length > 0) {
      if ((rowDraft.categoryId || "") !== (p.categoryId || "")) {
        sharedUpdates.categoryId = rowDraft.categoryId || undefined;
      }
      if (rowDraft.group.trim() !== (p.group || "").trim()) {
        sharedUpdates.group = rowDraft.group.trim();
      }
      const prevEffSorted = getEffectiveProductBranchIds(p).sort().join("|");
      const nextEffSorted = rowDraft.branchIds
        .map((id) => String(id).trim().toLowerCase())
        .filter(Boolean)
        .sort()
        .join("|");
      if (nextEffSorted !== prevEffSorted) {
        sharedUpdates.branchId = rowDraft.branchIds.length > 0 ? rowDraft.branchIds[0] : "ALL";
        sharedUpdates.branchIds = rowDraft.branchIds;
      }
      if (roundedCost !== p.costPrice) {
        sharedUpdates.costPrice = roundedCost;
      }
      if (roundedSelling !== p.sellingPrice) {
        sharedUpdates.sellingPrice = roundedSelling;
      }
      if (rowDraft.showOnPos !== Boolean(p.showOnPos)) {
        sharedUpdates.showOnPos = rowDraft.showOnPos;
      }
      if (updates.qty !== undefined) {
        sharedUpdates.qty = updates.qty;
      }
    }

    setSavingRowId(p.id);
    try {
      await onUpdateProduct(p.id, updates);
      if (otherSelected.length > 0 && Object.keys(sharedUpdates).length > 0) {
        for (const other of otherSelected) {
          const perRowUpdates: Partial<InventoryProduct> = { ...sharedUpdates };
          // Skip qty update on on-demand assembly items
          const otherOnDemand =
            other.technicalType === "ON_DEMAND_ASSEMBLY" ||
            (!other.isRawMaterial && other.sku.startsWith("BRN-") && other.technicalType !== "FINISHED");
          if (otherOnDemand) {
            delete perRowUpdates.qty;
          }
          if (Object.keys(perRowUpdates).length > 0) {
            await onUpdateProduct(other.id, perRowUpdates);
          }
        }
        toast.success(
          pick(
            `تم تطبيق التعديل على ${otherSelected.length + 1} صنف محدد وحفظها في قاعدة البيانات`,
            `Applied changes to ${otherSelected.length + 1} selected items and saved to database`
          )
        );
      } else {
        toast.success(pick("تم حفظ التعديل في قاعدة البيانات", "Row saved to database"));
      }
      setEditingRowId(null);
      setInlineBranchMenuOpen(false);
      setInlineBranchSearch("");
    } catch (err) {
      console.error("Inline row save failed:", err);
      toast.error(pick("تعذر حفظ التعديل في قاعدة البيانات", "Failed to save row to database"));
    } finally {
      setSavingRowId(null);
    }
  };

  const handleRowKeyDown = (e: React.KeyboardEvent, p: InventoryProduct) => {
    if (e.key === "Enter") {
      e.preventDefault();
      saveInlineRow(p);
    } else if (e.key === "Escape") {
      e.preventDefault();
      cancelInlineEdit();
    }
  };

  // ── Export to Excel Handler ─────────────────────────────────────────
  const handleExportExcel = () => {
    if (!filteredProducts || filteredProducts.length === 0) {
      toast.error(pick("لا توجد أصناف مطابقة للتصدير", "No matching products to export"));
      return;
    }

    try {
      const dataToExport = filteredProducts.map((p) => {
        const cat = categories.find((c) => c.id === p.categoryId);
        const wh = warehouses.find((w) => w.id === p.warehouseId);
        const unit = units.find((u) => u.id === p.unitId);

        const isOnDemand =
          p.technicalType === "ON_DEMAND_ASSEMBLY" ||
          (!p.isRawMaterial && p.sku.startsWith("BRN-") && p.technicalType !== "FINISHED");
        const isSemiFinished =
          p.technicalType === "SEMI_FINISHED" || (p.productType === "factory" && !p.isRawMaterial);
        const isRaw = p.technicalType === "RAW_MATERIAL" || p.isRawMaterial;

        let techTypeLabel = pick("منتج تام جاهز مخزن", "Stocked Finished Product");
        if (isOnDemand) techTypeLabel = pick("تجميع عند الطلب بالفرع", "On-Demand Assembly");
        else if (isSemiFinished) techTypeLabel = pick("منتج مصنع (نصف مصنع)", "Factory Semi-Finished");
        else if (isRaw) techTypeLabel = pick("مادة خام أولية", "Raw Material");

        let currentStockVal: number | string = p.qty;
        let buildableInfo = "-";
        if (isOnDemand) {
          const buildable = calculateBuildableQuantity(p, products, boms || []);
          buildableInfo = String(buildable.maxBuildable);
        }

        const totalValue = Math.round((p.qty || 0) * (p.costPrice || 0) * 100) / 100;
        const profitMargin =
          p.sellingPrice > 0 ? Math.round(((p.sellingPrice - p.costPrice) / p.sellingPrice) * 100) : 0;

        const getVipClientsExportLabel = (clientIds?: string[]) => {
          if (!clientIds || clientIds.length === 0) return "-";
          return clientIds
            .map((raw) => {
              const parsed = parseVipClientEntry(raw);
              const cid = parsed.clientKey;
              if (!cid) return "";
              let label = cid;
              if (cid === "ALL_VIP" || cid.toLowerCase() === "all") {
                label = pick("جميع عملاء VIP", "All VIP Clients");
              } else {
                const partner = partners.find(
                  (pt) => pt.id === cid || pt.name.ar === cid || pt.name.en === cid
                );
                if (partner) label = pick(partner.name.ar, partner.name.en);
              }
              return parsed.customPrice && parsed.customPrice > 0
                ? `${label} (${parsed.customPrice})`
                : label;
            })
            .filter(Boolean)
            .join("، ");
        };

        const effBranchIds = getEffectiveProductBranchIds(p);
        const resolvedBranchObjects = effBranchIds.map((bid) =>
          branches.find(
            (b) =>
              String(b.id).trim().toLowerCase() === bid ||
              (b.code && String(b.code).trim().toLowerCase() === bid)
          )
        );
        const branchNamesLabel =
          effBranchIds.length === 0
            ? pick("كل الفروع", "All Branches")
            : effBranchIds
                .map((bid, idx) => {
                  const br = resolvedBranchObjects[idx];
                  if (br) return pick(br.name.ar, br.name.en);
                  const matchedWh = warehouses.find((w) => String(w.id).trim().toLowerCase() === bid);
                  if (matchedWh) return pick(matchedWh.name.ar, matchedWh.name.en);
                  return bid;
                })
                .join("، ");
        const branchCodesLabel =
          effBranchIds.length === 0
            ? "ALL"
            : effBranchIds
                .map((bid, idx) => resolvedBranchObjects[idx]?.code || resolvedBranchObjects[idx]?.id || bid)
                .join(", ");

        const vatNum = p.vat !== undefined ? Number(p.vat) : 14;
        const saleNum = Number(p.sellingPrice || 0);
        const costNum = Number(p.costPrice || 0);

        return {
          [pick("كود الصنف (SKU)", "SKU")]: p.sku,
          [pick("اسم الصنف (بالعربية)", "Product Name (AR)")]: p.name.ar,
          [pick("اسم الصنف (بالإنجليزية)", "Product Name (EN)")]: p.name.en || "",
          [pick("طبيعة الصنف / النوع الفني", "Technical Type")]: techTypeLabel,
          [pick("المجموعة (Group)", "Group")]: p.group || "-",
          [pick("التصنيف", "Category")]: cat ? pick(cat.name.ar, cat.name.en) : "-",
          [pick("الفروع المرتبطة", "Assigned Branches")]: branchNamesLabel,
          [pick("عدد الفروع", "Branches Count")]: effBranchIds.length === 0 ? pick("الكل", "All") : effBranchIds.length,
          [pick("أكواد الفروع", "Branch Codes")]: branchCodesLabel,
          [pick("المخزن", "Warehouse")]: wh ? pick(wh.name.ar, wh.name.en) : "-",
          [pick("الرصيد الفعلي", "Current Stock")]: currentStockVal,
          [pick("وحدة القياس", "Unit")]: unit ? pick(unit.name.ar, unit.name.en) : "-",
          [pick("الكمية القابلة للتجميع بالفرع", "Branch Buildable Qty")]: buildableInfo,
          [pick("حد الأمان (الحد الأدنى)", "Safety Stock (Min)")]: p.minStock,
          [pick("حالة المخزون", "Stock Status")]:
            p.qty <= 0
              ? pick("نفد الرصيد", "Out of Stock")
              : p.qty <= p.minStock
                ? pick("نواقص (أقل من حد الأمان)", "Low Stock")
                : pick("متوفر بشكل كافي", "In Stock"),
          [pick("سعر التكلفة (ج.م)", "Cost Price (EGP)")]: costNum,
          [pick("سعر البيع (ج.م)", "Selling Price (EGP)")]: saleNum,
          [pick("الضريبة المضافة (ج.م)", "VAT (EGP)")]: vatNum,
          [pick("السعر شامل الضريبة (ج.م)", "Price Incl. VAT (EGP)")]: Math.round((saleNum + vatNum) * 100) / 100,
          [pick("سعر العميل المميز (VIP)", "VIP Price (EGP)")]: p.vipPrice ? Number(p.vipPrice) : "-",
          [pick("العملاء المستحقين لـ VIP والأسعار", "VIP Clients & Prices")]: getVipClientsExportLabel(p.vipClientIds),
          [pick("تاريخ سريان سعر VIP", "VIP Valid Until")]: p.vipValidUntil || "-",
          [pick("هامش الربح (%)", "Margin (%)")]: `${profitMargin}%`,
          [pick("إجمالي القيمة المخزنية (ج.م)", "Total Value (EGP)")]: totalValue,
          [pick("عرض في كاشير POS", "Show on POS")]:
            p.showOnPos !== false ? pick("نعم", "Yes") : pick("لا", "No"),
          [pick("رابط الصورة", "Image URL")]:
            p.image && !p.image.startsWith("data:")
              ? p.image.slice(0, 32000)
              : p.image
                ? "[Embedded Image]"
                : "",
        };
      });

      const worksheet = XLSX.utils.json_to_sheet(dataToExport);

      const colWidths = Object.keys(dataToExport[0] || {}).map((key) => ({
        wch: Math.max(key.length * 2, 16),
      }));
      worksheet["!cols"] = colWidths;

      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, pick("أصناف_المخزون", "Inventory_Products"));
      const dateSuffix = new Date().toISOString().slice(0, 10);
      const ok = safeDownloadWorkbook(workbook, `أصناف_المخزون_${dateSuffix}.xlsx`);
      if (!ok) {
        toast.error(pick("فشل تنزيل ملف Excel، يرجى المحاولة مرة أخرى", "Failed to download Excel file, please try again"));
        return;
      }

      toast.success(
        pick(
          `تم تصدير ${dataToExport.length} صنف إلى ملف Excel بنجاح`,
          `Successfully exported ${dataToExport.length} products to Excel`
        )
      );
    } catch (err: any) {
      toast.error(err.message || pick("فشل تصدير ملف الإكسيل", "Failed to export Excel file"));
    }
  };

  const handleDownloadProductsTemplate = () => {
    setIsImportDropdownOpen(false);
    try {
      const wb = generateProductsBlankTemplate({ categories, warehouses, units, branches });
      const filename = "نموذج_إضافة_الأصناف_الكامل_Products_Template.xlsx";
      const ok = safeDownloadWorkbook(wb, filename);
      if (ok) {
        toast.success(
          pick(
            "تم تنزيل نموذج Excel بنجاح بكافة أعمدة ومواصفات شاشة إضافة الصنف!",
            "Excel template with all Add Product columns downloaded successfully!"
          )
        );
      }
    } catch (err: any) {
      toast.error(err.message || pick("فشل تنزيل نموذج Excel", "Failed to download Excel template"));
    }
  };

  const lowStockCount = useMemo(() => products.filter((p) => p.qty < p.minStock).length, [products]);

  return (
    <div className="space-y-4">
      {/* Top Filter & Action Toolbar */}
      <div className="surface-panel rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap lg:flex-nowrap items-center gap-2">
          {/* Search bar */}
          <div className="relative min-w-[180px] flex-[1.4] lg:max-w-xs">
            <Search
              className={cn(
                "absolute top-1/2 -translate-y-1/2 size-4 text-muted-foreground",
                dir === "rtl" ? "right-3" : "left-3",
              )}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={pick(
                "بحث بكود الصنف أو الاسم (نوتيلا، بستاشيو، فتة...)",
                "Search by SKU or item name...",
              )}
              className={cn(
                "w-full rounded-lg border border-border bg-card py-1.5 text-sm font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary",
                dir === "rtl" ? "pr-9 pl-8" : "pl-9 pr-8",
              )}
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery("")}
                className={cn(
                  "absolute top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground",
                  dir === "rtl" ? "left-2.5" : "right-2.5",
                )}
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>

          {/* Technical Type Filter */}
          <select
            value={selectedProductType}
            onChange={(e) => setSelectedProductType(e.target.value as any)}
            className="min-w-0 flex-1 rounded-lg border border-border bg-background px-2 py-1.5 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary cursor-pointer"
          >
            <option value="all">{pick("جميع الأصناف (الكل)", "All Products")}</option>
            <option value="on_demand">{pick("⚡ تجميع عند الطلب بالفرع (On-Demand)", "⚡ Branch On-Demand Assembly")}</option>
            <option value="factory">{pick("🏭 منتجات المصنع (نصف مصنعة)", "🏭 Factory Semi-Finished")}</option>
            <option value="raw">{pick("📦 مواد خام ومستلزمات", "📦 Raw Materials & Packaging")}</option>
            <option value="finished">{pick("🏷️ منتجات تامة جاهزة مخزنة", "🏷️ Stocked Finished Products")}</option>
          </select>

          {/* Category Dropdown */}
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="min-w-0 flex-1 rounded-lg border border-border bg-background px-2 py-1.5 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary"
          >
            <option value="all">{pick("جميع التصنيفات", "All Categories")}</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {pick(c.name.ar, c.name.en)}
              </option>
            ))}
          </select>

          {/* Group Dropdown */}
          {availableGroups.length > 0 && (
            <select
              value={selectedGroup}
              onChange={(e) => setSelectedGroup(e.target.value)}
              className="min-w-0 flex-1 rounded-lg border border-border bg-background px-2 py-1.5 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary"
            >
              <option value="all">{pick("جميع المجموعات", "All Groups")}</option>
              {availableGroups.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          )}

          {/* Warehouse & Branch Dropdown */}
          <select
            value={selectedWarehouse}
            onChange={(e) => setSelectedWarehouse(e.target.value)}
            className="min-w-0 flex-1 rounded-lg border border-border bg-background px-2 py-1.5 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary"
          >
            <option value="all">{pick("جميع المخازن والفروع", "All Warehouses & Branches")}</option>
            {branches.length > 0 && (
              <optgroup label={pick("— الفروع —", "— Branches —")}>
                <option value="branch::global">{pick("🌐 كل الفروع (عام)", "🌐 All Branches (Global)")}</option>
                {branches.map((b) => (
                  <option key={b.id} value={`branch::${b.id}`}>
                    {`🏪 ${pick(b.name.ar, b.name.en)}`}
                  </option>
                ))}
              </optgroup>
            )}
            {warehouses.length > 0 && (
              <optgroup label={pick("— المخازن —", "— Warehouses —")}>
                {warehouses.map((w) => (
                  <option key={w.id} value={`wh::${w.id}`}>
                    {`📦 ${pick(w.name.ar, w.name.en)}`}
                  </option>
                ))}
              </optgroup>
            )}
          </select>

          {/* VIP Client Price Filter */}
          <select
            value={selectedVipFilter}
            onChange={(e) => setSelectedVipFilter(e.target.value)}
            className={cn(
              "min-w-0 flex-1 rounded-lg border px-2 py-1.5 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-amber-500",
              selectedVipFilter !== "all"
                ? "border-amber-500 bg-amber-50 text-amber-900 dark:bg-amber-950/40 dark:text-amber-200"
                : "border-border bg-background text-foreground"
            )}
            title={pick("فلترة الأصناف حسب سعر VIP المخصص للعميل", "Filter products by VIP client price")}
          >
            <option value="all">{pick("⭐ أسعار VIP للعملاء (الكل)", "⭐ VIP Client Prices (All)")}</option>
            <option value="any_vip">{pick("⭐ كل الأصناف ذات سعر VIP فقط", "⭐ All Products with VIP Price")}</option>
            <option value="ALL_VIP">{pick("⭐ جميع عملاء VIP (سعر عام)", "⭐ All VIP Clients (Global)")}</option>
            {allClientOptions.map((c) => (
              <option key={c.id} value={c.id}>
                {`⭐ ${pick(c.name, c.nameEn || c.name)}`}
              </option>
            ))}
          </select>
        </div>

        {/* Row 2: Low Stock Toggle & Action Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/50">
          {/* Low stock toggle */}
          <button
            type="button"
            onClick={() => setShowLowStockOnly(!showLowStockOnly)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition-all shadow-sm",
              showLowStockOnly
                ? "border-destructive bg-destructive text-destructive-foreground"
                : "border-border bg-card text-foreground hover:bg-secondary",
            )}
          >
            <AlertTriangle className="size-3.5" />
            <span>{pick("النواقص فقط", "Low Stock Only")}</span>
            <span className="rounded-full bg-destructive/20 px-1.5 py-0.2 text-[10px] font-mono">
              {lowStockCount}
            </span>
          </button>

          {/* Action Buttons Group (Bulk Edit, Export, Import, Add) */}
          <div className="flex items-center gap-2 ms-auto flex-wrap">
            {/* Bulk Edit Button */}
            <Btn
              type="button"
              onClick={openBulkEditModal}
              variant="outline"
              className={cn(
                "text-xs gap-1.5 font-bold shadow-xs cursor-pointer",
                selectedProductIds.length > 0
                  ? "border-primary bg-primary/10 text-primary hover:bg-primary/20"
                  : "border-indigo-500/40 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/30"
              )}
              title={pick("تعديل جماعي للأصناف المحددة (الأسعار، VIP، التصنيف، POS)", "Bulk edit selected products")}
            >
              <Edit2 className="size-3.5" />
              <span>
                {selectedProductIds.length > 0
                  ? pick(`تعديل جماعي (${selectedProductIds.length})`, `Bulk Edit (${selectedProductIds.length})`)
                  : pick("تعديل جماعي", "Bulk Edit")}
              </span>
            </Btn>

            {/* Export to Excel Button */}
            <Btn
              type="button"
              onClick={handleExportExcel}
              variant="outline"
              className="text-xs gap-1.5 font-bold border-emerald-600/40 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 shadow-xs cursor-pointer"
              title={pick("تصدير قائمة الأصناف المصفاة إلى ملف Excel", "Export filtered products to Excel")}
            >
              <Download className="size-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>{pick("تصدير إلى EXCEL", "Export to EXCEL")}</span>
            </Btn>

            {/* Import Dropdown Button (Template or Import) */}
            {onOpenImport && (
              <div className="relative" ref={importDropdownRef}>
                <Btn
                  type="button"
                  onClick={() => setIsImportDropdownOpen((prev) => !prev)}
                  variant="outline"
                  className={cn(
                    "text-xs gap-1.5 font-bold border-emerald-600/40 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 shadow-xs cursor-pointer",
                    isImportDropdownOpen && "bg-emerald-50 dark:bg-emerald-950/40 ring-1 ring-emerald-500"
                  )}
                  title={pick("خيارات استيراد الأصناف: تحميل النموذج أو استيراد ملف Excel", "Import options: Download template or import Excel")}
                >
                  <FileSpreadsheet className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>{pick("استيراد من EXCEL", "Import from EXCEL")}</span>
                  <ChevronDown className={cn("size-3 transition-transform text-emerald-600 dark:text-emerald-400", isImportDropdownOpen && "rotate-180")} />
                </Btn>

                {isImportDropdownOpen && (
                  <div className="absolute end-0 top-full mt-1.5 w-72 rounded-xl border border-border bg-popover/95 backdrop-blur-md shadow-xl p-1.5 z-50 text-start animate-in fade-in zoom-in-95 duration-100">
                    <div className="px-2.5 py-1 mb-1 border-b border-border/50">
                      <p className="text-[10px] font-black uppercase text-muted-foreground tracking-wider">
                        {pick("خيارات الاستيراد من الإكسيل", "Excel Import Options")}
                      </p>
                    </div>

                    {/* Option 1: Template */}
                    <button
                      type="button"
                      onClick={handleDownloadProductsTemplate}
                      className="w-full flex items-start gap-2.5 p-2 rounded-lg hover:bg-emerald-500/10 transition-colors text-start cursor-pointer group"
                    >
                      <div className="size-8 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0 mt-0.5 group-hover:scale-105 transition-transform">
                        <Download className="size-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-bold text-foreground flex items-center gap-1.5">
                          <span>{pick("تحميل النموذج الفارغ (Template)", "Download Template (.xlsx)")}</span>
                          <span className="text-[8.5px] font-bold px-1 py-0.2 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                            XLSX
                          </span>
                        </div>
                        <p className="text-[10px] text-muted-foreground mt-0.5 leading-tight">
                          {pick(
                            "ملف Excel فارغ يشتمل على كافة خانات شاشة إضافة الصنف (الأسعار، الضريبة، SKU، وغيرها)",
                            "Blank Excel file with all columns matching Add Product form"
                          )}
                        </p>
                      </div>
                    </button>

                    <div className="h-px bg-border/50 my-1" />

                    {/* Option 2: Import File */}
                    <button
                      type="button"
                      onClick={() => {
                        setIsImportDropdownOpen(false);
                        onOpenImport("excel");
                      }}
                      className="w-full flex items-start gap-2.5 p-2 rounded-lg hover:bg-primary/10 transition-colors text-start cursor-pointer group"
                    >
                      <div className="size-8 rounded-lg bg-primary/15 text-primary flex items-center justify-center shrink-0 mt-0.5 group-hover:scale-105 transition-transform">
                        <Upload className="size-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-bold text-foreground">
                          {pick("استيراد ملف Excel (Import)", "Import Excel File")}
                        </div>
                        <p className="text-[10px] text-muted-foreground mt-0.5 leading-tight">
                          {pick(
                            "رفع ملفك المكتمل واستيراد الأصناف مع التحقق والمعاينة قبل الحفظ",
                            "Upload your filled Excel file with validation & preview"
                          )}
                        </p>
                      </div>
                    </button>

                    <div className="h-px bg-border/50 my-1" />

                    {/* Option: Price Only Excel Update */}
                    <button
                      type="button"
                      onClick={() => {
                        setIsImportDropdownOpen(false);
                        setPriceImportMode("price");
                        setPriceImportModalOpen(true);
                      }}
                      className="w-full flex items-start gap-2.5 p-2 rounded-lg hover:bg-blue-500/10 transition-colors text-start cursor-pointer group"
                    >
                      <div className="size-8 rounded-lg bg-blue-500/15 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0 mt-0.5 group-hover:scale-105 transition-transform">
                        <DollarSign className="size-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-bold text-foreground">
                          {pick("تحديث الأسعار فقط (SKU + Price)", "Update Prices Only (SKU + Price)")}
                        </div>
                        <p className="text-[10px] text-muted-foreground mt-0.5 leading-tight">
                          {pick(
                            "تحديث سعر البيع فقط دون لمس الفروع أو المخزون أو الأسماء",
                            "Updates sale price only — never touches branches, stock, or names"
                          )}
                        </p>
                      </div>
                    </button>

                    {/* Option: VIP Price Excel Update */}
                    <button
                      type="button"
                      onClick={() => {
                        setIsImportDropdownOpen(false);
                        setPriceImportMode("vip");
                        setPriceImportModalOpen(true);
                      }}
                      className="w-full flex items-start gap-2.5 p-2 rounded-lg hover:bg-amber-500/10 transition-colors text-start cursor-pointer group"
                    >
                      <div className="size-8 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0 mt-0.5 group-hover:scale-105 transition-transform">
                        <Star className="size-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-bold text-foreground">
                          {pick("تحديث أسعار VIP (SKU + VIP + Client)", "Update VIP Prices (SKU + VIP + Client)")}
                        </div>
                        <p className="text-[10px] text-muted-foreground mt-0.5 leading-tight">
                          {pick(
                            "رفع ملف يحتوي على SKU و Price و VIP Price و Client مع معاينة قبل الحفظ",
                            "Upload SKU, Price, VIP Price & Client with preview before saving"
                          )}
                        </p>
                      </div>
                    </button>

                    <div className="h-px bg-border/50 my-1" />

                    {/* Option 3: Ready Presets (Convenient shortcut) */}
                    <button
                      type="button"
                      onClick={() => {
                        setIsImportDropdownOpen(false);
                        onOpenImport("preset");
                      }}
                      className="w-full flex items-start gap-2.5 p-2 rounded-lg hover:bg-secondary transition-colors text-start cursor-pointer group"
                    >
                      <div className="size-8 rounded-lg bg-secondary text-muted-foreground flex items-center justify-center shrink-0 mt-0.5">
                        <Sparkles className="size-3.5" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-[11px] font-bold text-foreground">
                          {pick("قوالب المصنع الجاهزة (109 صنف)", "Factory Master Presets (109 Items)")}
                        </div>
                        <p className="text-[9.5px] text-muted-foreground leading-tight">
                          {pick("كتالوج مصنع وزير الحلو الكامل 2026", "Wazeer El-Helw 2026 Master Catalog")}
                        </p>
                      </div>
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Add Product Button */}
            <Btn
              type="button"
              onClick={openAddModal}
              variant="solid"
              className="text-xs gap-1.5 shadow-xs cursor-pointer"
            >
              <Plus className="size-3.5" />
              {t("addProduct")}
            </Btn>
          </div>
        </div>
      </div>

      {/* Products Table & Mobile Cards Card */}
      <div className="surface-panel rounded-xl shadow-sm overflow-hidden">
        {/* Mobile Products Cards (< md) */}
        <div className="md:hidden space-y-3 p-3">
          {filteredProducts.length === 0 ? (
            <div className="py-12 text-center text-muted-foreground">
              <Boxes className="mx-auto size-8 opacity-40 mb-2" />
              <p className="font-semibold text-xs">
                {pick("لا توجد أصناف مطابقة للبحث", "No products matching your search")}
              </p>
            </div>
          ) : (
            (paginatedProducts || []).map((p) => {
              const cat = categories.find((c) => c.id === p.categoryId);
              const wh = warehouses.find((w) => w.id === p.warehouseId);
              const unit = units.find((u) => u.id === p.unitId);
              const isLow = p.qty <= p.minStock;
              const itemBom =
                boms.find((b) => b.finishedProductId === p.id && b.status === "active") ||
                boms.find((b) => b.finishedProductId === p.id);
              const compCount = itemBom?.components?.length || 0;

              return (
                <div
                  key={p.id}
                  className="surface-panel rounded-xl p-3 border border-border/80 shadow-xs space-y-2.5 transition-all"
                >
                  {/* Top Row: Image, SKU, Name & Badges */}
                  <div className="flex items-start gap-2.5">
                    {p.image ? (
                      <img
                        src={p.image}
                        alt={pick(p.name.ar, p.name.en)}
                        className="w-12 h-12 rounded-lg object-cover border border-border shadow-xs bg-secondary shrink-0"
                        onError={(e) => {
                          (e.target as HTMLImageElement).style.display = "none";
                        }}
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-lg border border-dashed border-border bg-secondary/60 flex items-center justify-center shrink-0">
                        <Package className="size-5 text-muted-foreground/50" />
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-mono text-[10px] font-bold bg-secondary border border-border px-1.5 py-0.2 rounded">
                          {p.sku}
                        </span>
                        {cat && (
                          <span
                            className={cn(
                              "inline-flex items-center gap-1 rounded border px-1.5 py-0.2 text-[9px] font-bold truncate max-w-[120px]",
                              getCategoryStyle(cat).className
                            )}
                          >
                            <span className={cn("size-1.5 rounded-full shrink-0", getCategoryStyle(cat).dot)} />
                            <span className="truncate">{pick(cat.name.ar, cat.name.en)}</span>
                          </span>
                        )}
                      </div>

                      <p className="font-bold text-foreground text-xs mt-1 truncate">{pick(p.name.ar, p.name.en)}</p>

                      <div className="flex items-center gap-1 flex-wrap mt-1">
                        {p.technicalType === "ON_DEMAND_ASSEMBLY" ||
                          (!p.isRawMaterial && p.sku.startsWith("BRN-") && p.technicalType !== "FINISHED") ? (
                          <span className="inline-flex items-center gap-0.5 rounded bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-500/30 px-1 py-0.2 text-[9px] font-bold">
                            <span>⚡</span>
                            <span>{pick("تجميع بالفرع", "Assembly")}</span>
                          </span>
                        ) : p.technicalType === "SEMI_FINISHED" || (p.productType === "factory" && !p.isRawMaterial) ? (
                          <span className="inline-flex items-center gap-0.5 rounded bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-500/30 px-1 py-0.2 text-[9px] font-bold">
                            <span>🏭</span>
                            <span>{pick("نصف مصنع", "Semi-Fin")}</span>
                          </span>
                        ) : p.technicalType === "RAW_MATERIAL" || p.isRawMaterial ? (
                          <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 px-1 py-0.2 text-[9px] font-bold">
                            <span>📦</span>
                            <span>{pick("مادة خام", "Raw")}</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 px-1 py-0.2 text-[9px] font-bold">
                            <span>🏷️</span>
                            <span>{pick("منتج تام", "Finished")}</span>
                          </span>
                        )}

                        {compCount > 0 && (
                          <button
                            type="button"
                            onClick={() => openEditModalWithComponents(p)}
                            className="inline-flex items-center gap-0.5 rounded bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30 px-1.5 py-0.2 text-[9px] font-bold cursor-pointer"
                          >
                            <span>🍳 {compCount}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Stock & Price Metric Bar */}
                  <div className="grid grid-cols-3 gap-1.5 bg-muted/40 rounded-lg p-2 text-xs border border-border/40 text-center">
                    <div>
                      <span className="text-[9px] text-muted-foreground block">{pick("الرصيد", "Stock")}</span>
                      <div className="flex items-center justify-center gap-1">
                        <span className={cn("font-mono font-bold text-xs", isLow ? "text-destructive" : "text-foreground")}>
                          {n(p.qty)}
                        </span>
                        <span className="text-[10px] text-muted-foreground">{unit ? pick(unit.name.ar, unit.code) : ""}</span>
                      </div>
                      {isLow && (
                        <span className="text-[8px] font-bold text-destructive block">{pick("ناقص", "Low")}</span>
                      )}
                    </div>

                    <div>
                      <span className="text-[9px] text-muted-foreground block">{t("sellingPrice")}</span>
                      <span className="font-mono font-black text-xs text-foreground block">{money(p.sellingPrice)}</span>
                      {p.vat !== undefined && p.vat > 0 && (
                        <span className="text-[8px] text-muted-foreground block">+{money(p.vat)} ضريبة</span>
                      )}
                    </div>

                    <div>
                      <span className="text-[9px] text-muted-foreground block">{t("costPrice")}</span>
                      <span className="font-mono font-semibold text-xs text-muted-foreground block">{money(p.costPrice)}</span>
                      <span className="text-[8px] text-muted-foreground block truncate">{wh ? pick(wh.name.ar, wh.name.en) : "—"}</span>
                    </div>
                  </div>

                  {/* POS Toggle & Actions */}
                  <div className="flex items-center justify-between pt-1 border-t border-border/40">
                    <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                      <span className="text-[10px] text-muted-foreground font-medium">{pick("POS:", "POS:")}</span>
                      <Switch
                        checked={Boolean(p.showOnPos)}
                        onCheckedChange={(checked) => onUpdateProduct(p.id, { showOnPos: checked })}
                      />
                      <span className={cn("text-[10px] font-bold", p.showOnPos ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground")}>
                        {p.showOnPos ? pick("مفعّل", "ON") : pick("إخفاء", "OFF")}
                      </span>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openQuickVipModal(p)}
                        className={cn(
                          "p-1.5 rounded-lg border cursor-pointer",
                          hasAnyVipPricing(p)
                            ? "border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300"
                            : "border-border bg-card text-muted-foreground hover:text-amber-600 hover:border-amber-400"
                        )}
                        title={pick("إضافة سعر VIP / عملاء", "Add VIP Price / Clients")}
                      >
                        <Star className={cn("size-3.5", hasAnyVipPricing(p) && "fill-amber-500 text-amber-500")} />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModalWithComponents(p)}
                        className="p-1.5 rounded-lg border border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-500/20 cursor-pointer"
                        title={pick("إدارة المكونات (Recipe)", "Manage Recipe")}
                      >
                        <ChefHat className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(p)}
                        className="p-1.5 rounded-lg border border-border bg-card text-muted-foreground hover:text-foreground cursor-pointer"
                        title={t("edit")}
                      >
                        <Edit2 className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteCandidate(p)}
                        className="p-1.5 rounded-lg border border-border bg-card text-muted-foreground hover:text-destructive cursor-pointer"
                        title={pick("حذف", "Delete")}
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Selection Bar when products are checked */}
        {selectedProductIds.length > 0 && (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/30 bg-primary/5 px-3.5 py-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-2.5 font-bold text-foreground">
              <span className="rounded-lg bg-primary px-2.5 py-0.5 text-primary-foreground font-mono">
                {selectedProductIds.length}
              </span>
              <span>{pick("صنف محدد للتعديل الجماعي", "products selected for bulk edit")}</span>
              {selectedProductIds.length < filteredProducts.length && (
                <button
                  type="button"
                  onClick={selectAllFiltered}
                  className="text-primary underline hover:opacity-80 cursor-pointer font-bold"
                >
                  {pick(`تحديد كل المصفى (${filteredProducts.length})`, `Select all filtered (${filteredProducts.length})`)}
                </button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Btn
                type="button"
                variant="solid"
                onClick={openBulkEditModal}
                className="text-xs gap-1.5 font-bold cursor-pointer"
              >
                <Edit2 className="size-3.5" />
                <span>{pick("فتح التعديل الجماعي", "Open Bulk Edit")}</span>
              </Btn>
              <Btn
                type="button"
                variant="outline"
                onClick={() => setSelectedProductIds([])}
                className="text-xs font-bold cursor-pointer"
              >
                {pick("إلغاء التحديد", "Clear")}
              </Btn>
            </div>
          </div>
        )}

        {/* Desktop Table View (md+) */}
        <div className="hidden md:block overflow-x-auto">
          <DataTable
            head={[
              <input
                key="select-all"
                type="checkbox"
                checked={allPageSelected}
                onChange={toggleSelectPage}
                className="size-4 accent-primary cursor-pointer rounded"
                title={pick("تحديد كل أصناف الصفحة", "Select all on page")}
              />,
              pick("الصورة والكود", "Image & SKU"),
              pick("اسم الصنف / المنتج", "Product Name"),
              pick("المجموعة والتصنيف", "Group & Category"),
              pick("الموقع / المخزن", "Warehouse"),
              pick("الرصيد والوحدة", "Stock & Unit"),
              t("costPrice"),
              t("sellingPrice"),
              pick("عرض في POS", "Show on POS"),
              t("value"),
              pick("الإجراءات", "Actions"),
            ]}
          >
            {filteredProducts.length === 0 ? (
              <tr>
                <td colSpan={11} className="py-12 text-center text-muted-foreground">
                  <Boxes className="mx-auto size-8 opacity-40 mb-2" />
                  <p className="font-semibold">
                    {pick("لا توجد أصناف مطابقة للبحث", "No products matching your search")}
                  </p>
                </td>
              </tr>
            ) : (
              (paginatedProducts || []).map((p) => {
                const cat = categories.find((c) => c.id === p.categoryId);
                const wh = warehouses.find((w) => w.id === p.warehouseId);
                const unit = units.find((u) => u.id === p.unitId);
                const isLow = p.qty <= p.minStock;
                const margin = p.sellingPrice > 0 ? Math.round(((p.sellingPrice - p.costPrice) / p.sellingPrice) * 100) : 0;
                const isSelected = selectedIdSet.has(p.id);
                const isRowEditing = editingRowId === p.id;
                const isRowSaving = savingRowId === p.id;

                return (
                  <tr
                    key={p.id}
                    className={cn(
                      "hover:bg-secondary/40 transition-colors",
                      isSelected && "bg-primary/5",
                      isRowEditing && "bg-amber-50/60 dark:bg-amber-950/20"
                    )}
                  >
                    {/* Bulk Select Checkbox */}
                    <Td className="w-10">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleProductSelect(p.id)}
                        className="size-4 accent-primary cursor-pointer rounded"
                      />
                    </Td>

                    {/* Image & SKU Combined */}
                    <Td>
                      <div className="flex items-center gap-2">
                        {p.image ? (
                          <img
                            src={p.image}
                            alt={pick(p.name.ar, p.name.en)}
                            className="w-10 h-10 rounded-lg object-cover border border-border shadow-xs bg-secondary shrink-0"
                            onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-lg border border-dashed border-border bg-secondary/60 flex items-center justify-center shrink-0">
                            <Package className="size-4 text-muted-foreground/50" />
                          </div>
                        )}
                        {isRowEditing ? (
                          <input
                            type="text"
                            value={rowDraft.sku}
                            onChange={(e) => setRowDraft((d) => ({ ...d, sku: e.target.value }))}
                            onKeyDown={(e) => handleRowKeyDown(e, p)}
                            className="w-24 font-mono text-xs font-bold bg-background border border-primary/50 px-2 py-1 rounded-md"
                          />
                        ) : (
                          <span
                            onClick={() => startInlineEdit(p)}
                            title={pick("اضغط للتعديل المباشر في الصف", "Click to edit inline")}
                            className="font-mono text-xs font-bold bg-secondary border border-border px-2 py-0.5 rounded-md whitespace-nowrap cursor-pointer hover:border-primary/60"
                          >
                            {p.sku}
                          </span>
                        )}
                      </div>
                    </Td>

                    {/* Name */}
                    <Td className="font-bold text-foreground">
                      <div>
                        {isRowEditing ? (
                          <input
                            type="text"
                            value={lang === "ar" ? rowDraft.nameAr : rowDraft.nameEn}
                            onChange={(e) =>
                              setRowDraft((d) =>
                                lang === "ar" ? { ...d, nameAr: e.target.value } : { ...d, nameEn: e.target.value }
                              )
                            }
                            onKeyDown={(e) => handleRowKeyDown(e, p)}
                            className="w-full min-w-[140px] rounded-md border border-primary/50 bg-background px-2 py-1 text-xs font-bold"
                          />
                        ) : (
                          <p
                            onClick={() => startInlineEdit(p)}
                            title={pick("اضغط للتعديل المباشر في الصف", "Click to edit inline")}
                            className="cursor-pointer hover:text-primary transition-colors"
                          >
                            {pick(p.name.ar, p.name.en)}
                          </p>
                        )}
                        <div className="flex flex-wrap items-center gap-1 mt-0.5">
                          {p.technicalType === "ON_DEMAND_ASSEMBLY" ||
                            (!p.isRawMaterial && p.sku.startsWith("BRN-") && p.technicalType !== "FINISHED") ? (
                            <span className="inline-flex items-center gap-1 rounded bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-500/30 px-1.5 py-0.2 text-[9px] font-bold uppercase">
                              <span>⚡</span>
                              <span>{pick("تجميع عند الطلب بالفرع", "On-Demand Assembly")}</span>
                            </span>
                          ) : p.technicalType === "SEMI_FINISHED" ||
                            (p.productType === "factory" && !p.isRawMaterial) ? (
                            <span className="inline-flex items-center gap-1 rounded bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-500/30 px-1.5 py-0.2 text-[9px] font-bold uppercase">
                              <span>🏭</span>
                              <span>{pick("منتج مصنع (نصف مصنع)", "Factory Semi-Finished")}</span>
                            </span>
                          ) : p.technicalType === "RAW_MATERIAL" || p.isRawMaterial ? (
                            <span className="inline-flex items-center gap-1 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 px-1.5 py-0.2 text-[9px] font-bold uppercase">
                              <span>📦</span>
                              <span>{pick("مادة خام أولية", "Raw Material")}</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 px-1.5 py-0.2 text-[9px] font-bold uppercase">
                              <span>🏷️</span>
                              <span>{pick("منتج تام مخزن", "Stocked Finished")}</span>
                            </span>
                          )}

                          {/* Recipe / Components badge */}
                          {(() => {
                            const itemBom =
                              boms.find((b) => b.finishedProductId === p.id && b.status === "active") ||
                              boms.find((b) => b.finishedProductId === p.id);
                            const compCount = itemBom?.components?.length || 0;
                            if (compCount > 0) {
                              return (
                                <button
                                  type="button"
                                  onClick={() => openEditModalWithComponents(p)}
                                  className="inline-flex items-center gap-1 rounded bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30 px-1.5 py-0.2 text-[9px] font-black uppercase hover:bg-indigo-500/25 transition-colors cursor-pointer"
                                  title={pick("عرض وتعديل مكونات وخامات الصنف", "View and edit recipe components")}
                                >
                                  <span>🍳</span>
                                  <span>{pick(`${compCount} مكونات`, `${compCount} components`)}</span>
                                </button>
                              );
                            }
                            if (
                              p.technicalType === "ON_DEMAND_ASSEMBLY" ||
                              p.technicalType === "SEMI_FINISHED" ||
                              (!p.isRawMaterial && p.sku.startsWith("BRN-"))
                            ) {
                              return (
                                <button
                                  type="button"
                                  onClick={() => openEditModalWithComponents(p)}
                                  className="inline-flex items-center gap-1 rounded bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-dashed border-amber-500/40 px-1.5 py-0.2 text-[9px] font-bold hover:bg-amber-500/20 transition-colors cursor-pointer"
                                  title={pick("اضغط لإضافة مكونات وخامات الصنف", "Click to add product components")}
                                >
                                  <Plus className="size-2.5" />
                                  <span>{pick("إضافة مكونات", "Add Components")}</span>
                                </button>
                              );
                            }
                            return null;
                          })()}
                        </div>
                      </div>
                    </Td>

                    {/* Group & Category Combined */}
                    <Td>
                      {isRowEditing ? (
                        <div className="space-y-1 min-w-[130px]">
                          <select
                            value={rowDraft.categoryId}
                            onChange={(e) => setRowDraft((d) => ({ ...d, categoryId: e.target.value }))}
                            onKeyDown={(e) => handleRowKeyDown(e, p)}
                            className="w-full rounded-md border border-primary/50 bg-background px-2 py-1 text-[11px] font-semibold"
                          >
                            <option value="">{pick("— بدون تصنيف —", "— None —")}</option>
                            {categories.map((c) => (
                              <option key={c.id} value={c.id}>
                                {pick(c.name.ar, c.name.en)}
                              </option>
                            ))}
                          </select>
                          <input
                            type="text"
                            value={rowDraft.group}
                            onChange={(e) => setRowDraft((d) => ({ ...d, group: e.target.value }))}
                            onKeyDown={(e) => handleRowKeyDown(e, p)}
                            placeholder={pick("المجموعة", "Group")}
                            className="w-full rounded-md border border-border bg-background px-2 py-0.5 text-[11px]"
                          />
                        </div>
                      ) : (
                        <div
                          onClick={() => startInlineEdit(p)}
                          title={pick("اضغط للتعديل المباشر في الصف", "Click to edit inline")}
                          className="flex flex-col gap-1 items-start cursor-pointer"
                        >
                          {p.group && (
                            <span className="inline-block rounded-md bg-primary/10 text-primary border border-primary/20 px-2 py-0.5 text-[10px] font-bold whitespace-nowrap">
                              {p.group}
                            </span>
                          )}
                          {cat ? (
                            <span
                              className={cn(
                                "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[10px] font-bold shadow-2xs whitespace-nowrap",
                                getCategoryStyle(cat).className
                              )}
                            >
                              <span
                                className={cn(
                                  "size-1.5 rounded-full shrink-0",
                                  getCategoryStyle(cat).dot
                                )}
                              />
                              <span>{pick(cat.name.ar, cat.name.en)}</span>
                            </span>
                          ) : (
                            !p.group && (
                              <span className="text-muted-foreground text-xs">—</span>
                            )
                          )}
                        </div>
                      )}
                    </Td>

                    {/* Warehouse / Branch Scope */}
                    <Td className="text-xs text-muted-foreground">
                      {isRowEditing ? (
                        <div ref={inlineBranchDropdownRef} className="relative min-w-[155px]">
                          <button
                            type="button"
                            onClick={() => setInlineBranchMenuOpen((o) => !o)}
                            className="w-full flex items-center justify-between gap-1.5 rounded-md border border-primary/50 bg-background px-2 py-1 text-[11px] font-semibold text-foreground hover:border-primary transition-colors"
                          >
                            <span className="truncate">
                              {rowDraft.branchIds.length === 0
                                ? pick("🌐 كل الفروع", "🌐 All Branches")
                                : (() => {
                                    const firstBranch = branches.find(
                                      (b) => b.id === rowDraft.branchIds[0]
                                    );
                                    const firstLabel = firstBranch
                                      ? pick(firstBranch.name.ar, firstBranch.name.en)
                                          .split(/[—–-]/)[0]!
                                          .trim()
                                          .split(/\s+/)
                                          .slice(0, 2)
                                          .join(" ")
                                      : rowDraft.branchIds[0];
                                    return rowDraft.branchIds.length === 1
                                      ? firstLabel
                                      : `${firstLabel} (+${rowDraft.branchIds.length - 1})`;
                                  })()}
                            </span>
                            <ChevronDown className="size-3.5 shrink-0 opacity-70" />
                          </button>

                          {inlineBranchMenuOpen && (
                            <div className="absolute z-50 mt-1 start-0 w-64 rounded-lg border border-border bg-popover text-popover-foreground shadow-xl p-2 space-y-1.5">
                              {/* Search branches */}
                              <div className="relative">
                                <Search className="size-3.5 text-muted-foreground absolute start-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                                <input
                                  type="text"
                                  value={inlineBranchSearch}
                                  onChange={(e) => setInlineBranchSearch(e.target.value)}
                                  placeholder={pick("بحث في الفروع...", "Search branches...")}
                                  className="w-full rounded-md border border-input bg-background ps-7 pe-2 py-1 text-[11px] outline-none focus:ring-1 focus:ring-primary"
                                />
                              </div>

                              {/* All Branches option */}
                              <label className="flex items-center gap-2 rounded-md px-2 py-1.5 text-[11px] font-bold cursor-pointer hover:bg-muted/70 border-b border-border/60">
                                <input
                                  type="checkbox"
                                  checked={rowDraft.branchIds.length === 0}
                                  onChange={() =>
                                    setRowDraft((d) => ({
                                      ...d,
                                      branchId: "ALL",
                                      branchIds: [],
                                    }))
                                  }
                                  className="rounded border-input accent-primary"
                                />
                                <span>{pick("🌐 كل الفروع", "🌐 All Branches")}</span>
                              </label>

                              {/* Individual branches multi-select */}
                              <div className="max-h-52 overflow-y-auto space-y-0.5 pe-0.5">
                                {branches
                                  .filter((b) => {
                                    const q = inlineBranchSearch.trim().toLowerCase();
                                    if (!q) return true;
                                    return (
                                      b.name.ar.toLowerCase().includes(q) ||
                                      b.name.en.toLowerCase().includes(q) ||
                                      (b.code || "").toLowerCase().includes(q)
                                    );
                                  })
                                  .map((b) => {
                                    const checked = rowDraft.branchIds.includes(b.id);
                                    return (
                                      <label
                                        key={b.id}
                                        className={cn(
                                          "flex items-center gap-2 rounded-md px-2 py-1.5 text-[11px] cursor-pointer transition-colors",
                                          checked
                                            ? "bg-primary/10 text-primary font-semibold"
                                            : "hover:bg-muted/60 text-foreground"
                                        )}
                                      >
                                        <input
                                          type="checkbox"
                                          checked={checked}
                                          onChange={() => {
                                            setRowDraft((d) => {
                                              const nextIds = checked
                                                ? d.branchIds.filter((id) => id !== b.id)
                                                : [...d.branchIds, b.id];
                                              return {
                                                ...d,
                                                branchIds: nextIds,
                                                branchId: nextIds.length > 0 ? nextIds[0] : "ALL",
                                              };
                                            });
                                          }}
                                          className="rounded border-input accent-primary shrink-0"
                                        />
                                        <span className="truncate">
                                          📍 {pick(b.name.ar, b.name.en)}
                                        </span>
                                      </label>
                                    );
                                  })}
                              </div>

                              {/* Footer */}
                              <div className="flex items-center justify-between pt-1.5 border-t border-border/60">
                                <span className="text-[10px] text-muted-foreground font-medium">
                                  {rowDraft.branchIds.length === 0
                                    ? pick("كل الفروع", "All branches")
                                    : pick(
                                        `المحدد: ${rowDraft.branchIds.length}`,
                                        `Selected: ${rowDraft.branchIds.length}`
                                      )}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setInlineBranchMenuOpen(false)}
                                  className="rounded-md bg-primary text-primary-foreground px-2.5 py-0.5 text-[11px] font-bold hover:opacity-90"
                                >
                                  {pick("تم", "Done")}
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      ) : (() => {
                        const effBranchIds = getEffectiveProductBranchIds(p);
                        if (effBranchIds.length === 0) {
                          return (
                            <span
                              onClick={() => startInlineEdit(p)}
                              title={pick("اضغط لتغيير الفرع في الصف", "Click to change branch inline")}
                              className="inline-flex items-center gap-1 rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 px-2 py-0.5 text-[11px] font-bold whitespace-nowrap cursor-pointer hover:border-primary/60"
                            >
                              🌐 {pick("كل الفروع", "All Branches")}
                            </span>
                          );
                        }
                        const resolvedNames = effBranchIds.map((bid) => {
                          const matchedBranch = branches.find(
                            (b) =>
                              String(b.id).trim().toLowerCase() === bid ||
                              (b.code && String(b.code).trim().toLowerCase() === bid)
                          );
                          if (matchedBranch) return pick(matchedBranch.name.ar, matchedBranch.name.en);
                          const matchedWh = warehouses.find((w) => String(w.id).trim().toLowerCase() === bid);
                          if (matchedWh) return pick(matchedWh.name.ar, matchedWh.name.en);
                          return wh ? pick(wh.name.ar, wh.name.en) : bid;
                        });
                        const shortTwoWords = (full: string) =>
                          full
                            .split(/[—–-]/)[0]!
                            .trim()
                            .split(/\s+/)
                            .slice(0, 2)
                            .join(" ");
                        const isExpanded = expandedBranchProductIds.has(p.id);
                        const visibleNames = isExpanded ? resolvedNames : resolvedNames.slice(0, 2);
                        const hiddenCount = resolvedNames.length - 2;
                        return (
                          <div
                            onClick={() => startInlineEdit(p)}
                            title={resolvedNames.join(" • ")}
                            className="flex flex-col gap-1 cursor-pointer hover:text-primary"
                          >
                            {visibleNames.map((bName, i) => (
                              <span
                                key={`${p.id}-br-${i}`}
                                title={bName}
                                className={
                                  resolvedNames.length > 1
                                    ? "inline-flex items-center gap-1 rounded-md bg-primary/10 text-primary border border-primary/20 px-2 py-0.5 text-[10px] font-bold w-fit whitespace-nowrap"
                                    : "font-semibold whitespace-nowrap"
                                }
                              >
                                {shortTwoWords(bName)}
                              </span>
                            ))}
                            {hiddenCount > 0 && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setExpandedBranchProductIds((prev) => {
                                    const next = new Set(prev);
                                    if (next.has(p.id)) next.delete(p.id);
                                    else next.add(p.id);
                                    return next;
                                  });
                                }}
                                title={resolvedNames.slice(2).join(" • ")}
                                className="inline-flex items-center gap-1 rounded-md bg-muted hover:bg-primary/15 text-muted-foreground hover:text-primary border border-border px-2 py-0.5 text-[10px] font-bold w-fit whitespace-nowrap cursor-pointer transition-colors"
                              >
                                {isExpanded
                                  ? pick("أقل ▲", "Less ▲")
                                  : pick(`+${hiddenCount} أخرى`, `+${hiddenCount} more`)}
                              </button>
                            )}
                          </div>
                        );
                      })()}
                    </Td>

                    {/* Qty & Unit */}
                    <Td>
                      {p.technicalType === "ON_DEMAND_ASSEMBLY" ||
                        (!p.isRawMaterial && p.sku.startsWith("BRN-") && p.technicalType !== "FINISHED") ? (
                        (() => {
                          const buildable = calculateBuildableQuantity(p, products, boms || []);
                          const isZero = buildable.maxBuildable === 0;
                          return (
                            <div className="space-y-1">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className={cn(
                                    "inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-black shadow-2xs border",
                                    isZero
                                      ? "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30"
                                      : "bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30"
                                  )}
                                  title={
                                    buildable.bottleneck
                                      ? `${pick("المكون المقيد", "Limiting component")}: ${pick(buildable.bottleneck.componentName.ar, buildable.bottleneck.componentName.en)} (${pick("المتاح", "Avail")}: ${buildable.bottleneck.availableQty})`
                                      : undefined
                                  }
                                >
                                  <span>{isZero ? "⚠️" : "✨"}</span>
                                  <span>{pick("متاح للتجهيز", "Buildable")}:</span>
                                  <span className="font-mono text-sm underline decoration-dotted">{n(buildable.maxBuildable)}</span>
                                  <span className="text-[10px] font-normal">{unit ? pick(unit.name.ar, unit.code) : pick("وجبة", "units")}</span>
                                </span>
                              </div>
                              {buildable.bottleneck && (
                                <p className="text-[10px] text-muted-foreground truncate max-w-[200px]">
                                  {isZero ? (
                                    <span className="text-destructive font-medium">
                                      {pick("نقص في", "Shortage in")}: {pick(buildable.bottleneck.componentName.ar, buildable.bottleneck.componentName.en)}
                                    </span>
                                  ) : (
                                    <span>
                                      {pick("مقيد برصيد", "Constrained by")}: {pick(buildable.bottleneck.componentName.ar, buildable.bottleneck.componentName.en)}
                                    </span>
                                  )}
                                </p>
                              )}
                              <p className="text-[9px] text-purple-600/70 dark:text-purple-400/70 font-semibold">
                                {pick("تجميع عند الطلب (بدون رصيد مسبق)", "On-Demand Assembly")}
                              </p>
                            </div>
                          );
                        })()
                      ) : isRowEditing ? (
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={rowDraft.qty}
                            onChange={(e) => setRowDraft((d) => ({ ...d, qty: e.target.value }))}
                            onKeyDown={(e) => handleRowKeyDown(e, p)}
                            className="w-20 rounded-md border border-primary/50 bg-background px-2 py-1 text-xs font-mono font-bold"
                          />
                          <span className="text-[11px] text-muted-foreground">
                            {unit ? pick(unit.name.ar, unit.code) : ""}
                          </span>
                        </div>
                      ) : (
                        <div
                          onClick={() => startInlineEdit(p)}
                          title={pick("اضغط لتعديل الرصيد في الصف", "Click to edit stock inline")}
                          className="cursor-pointer"
                        >
                          <div className="flex items-center gap-1.5">
                            <span
                              className={cn(
                                "num font-extrabold text-sm",
                                isLow ? "text-destructive" : "text-foreground"
                              )}
                            >
                              {n(p.qty)}
                            </span>
                            <span className="text-[11px] text-muted-foreground font-medium">
                              {unit ? pick(unit.name.ar, unit.code) : ""}
                            </span>
                            {isLow && (
                              <span className="ms-1 rounded bg-destructive/15 text-destructive border border-destructive/30 px-1.5 py-0.2 text-[9px] font-bold uppercase">
                                {pick("ناقص", "Low")}
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] text-muted-foreground font-mono">
                            {pick("حد الأمان", "Min")}: {n(p.minStock)}
                          </span>
                        </div>
                      )}
                    </Td>

                    {/* Cost Price */}
                    <Td className="num text-xs text-muted-foreground">
                      {isRowEditing ? (
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={rowDraft.costPrice}
                          onChange={(e) => setRowDraft((d) => ({ ...d, costPrice: e.target.value }))}
                          onKeyDown={(e) => handleRowKeyDown(e, p)}
                          className="w-20 rounded-md border border-primary/50 bg-background px-2 py-1 text-xs font-mono font-bold text-foreground"
                        />
                      ) : (
                        <span
                          onClick={() => startInlineEdit(p)}
                          title={pick("اضغط لتعديل سعر التكلفة في الصف", "Click to edit cost inline")}
                          className="cursor-pointer hover:text-primary"
                        >
                          {money(p.costPrice)}
                        </span>
                      )}
                    </Td>

                    {/* Selling Price */}
                    <Td className="num font-bold text-foreground">
                      {isRowEditing ? (
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={rowDraft.sellingPrice}
                          onChange={(e) => setRowDraft((d) => ({ ...d, sellingPrice: e.target.value }))}
                          onKeyDown={(e) => handleRowKeyDown(e, p)}
                          className="w-24 rounded-md border border-primary/50 bg-background px-2 py-1 text-xs font-mono font-bold"
                        />
                      ) : (
                      <div
                        onClick={() => startInlineEdit(p)}
                        title={pick("اضغط لتعديل سعر البيع في الصف", "Click to edit price inline")}
                        className="cursor-pointer"
                      >
                        <span>{money(p.sellingPrice)}</span>
                        {p.vat !== undefined && p.vat > 0 && (
                          <div
                            className="text-[9.5px] text-muted-foreground font-medium mt-0.5 whitespace-nowrap cursor-help"
                            title={pick(`السعر شامل ضريبة القيمة المضافة: ${money(p.sellingPrice + p.vat)}`, `Price with VAT: ${money(p.sellingPrice + p.vat)}`)}
                          >
                            +{money(p.vat)} {pick("ضريبة", "VAT")}
                          </div>
                        )}
                        {hasAnyVipPricing(p) && (() => {
                          const parsedVipEntries = (p.vipClientIds || [])
                            .map((raw) => parseVipClientEntry(raw))
                            .filter((e) => Boolean(e.clientKey));
                          const customPrices = parsedVipEntries
                            .map((e) => e.customPrice)
                            .filter((pr): pr is number => Boolean(pr && pr > 0));
                          const tooltipEntries = parsedVipEntries.map((e) => {
                            if (e.clientKey === "ALL_VIP") return pick("جميع عملاء VIP", "All VIP Clients");
                            return e.customPrice ? `${e.clientKey}: ${money(e.customPrice)}` : e.clientKey;
                          });
                          const minCustom = customPrices.length > 0 ? Math.min(...customPrices) : 0;
                          const maxCustom = customPrices.length > 0 ? Math.max(...customPrices) : 0;
                          const badgeLabel =
                            customPrices.length > 1 && minCustom !== maxCustom
                              ? `⭐ VIP (${customPrices.length}): ${money(minCustom)}–${money(maxCustom)}`
                              : customPrices.length >= 1
                              ? `⭐ VIP (${customPrices.length}): ${money(customPrices[0]!)}`
                              : `⭐ VIP: ${money(p.vipPrice || 0)}`;
                          return (
                            <div
                              className="flex items-center gap-1 text-[10px] text-amber-600 dark:text-amber-400 font-extrabold mt-0.5 whitespace-nowrap cursor-help"
                              title={pick(
                                `أسعار VIP: ${tooltipEntries.join("، ") || (p.vipPrice ? money(p.vipPrice) : "")}${p.vipValidUntil ? ` — صالح حتى: ${p.vipValidUntil}` : ""}`,
                                `VIP Prices: ${tooltipEntries.join(", ") || (p.vipPrice ? money(p.vipPrice) : "")}${p.vipValidUntil ? ` — Valid until: ${p.vipValidUntil}` : ""}`
                              )}
                            >
                              <span>{badgeLabel}</span>
                            </div>
                          );
                        })()}
                      </div>
                      )}
                    </Td>

                    {/* Show on POS on/off Switch */}
                    <Td className="text-center">
                      <div className="flex items-center justify-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                        <Switch
                          checked={Boolean(p.showOnPos)}
                          onCheckedChange={(checked) => onUpdateProduct(p.id, { showOnPos: checked })}
                        />
                        <span className={cn("text-[10px] font-bold min-w-[28px]", p.showOnPos ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground")}>
                          {p.showOnPos ? pick("مفعّل", "ON") : pick("إخفاء", "OFF")}
                        </span>
                      </div>
                    </Td>

                    {/* Valuation */}
                    <Td className="num font-bold">{money(p.qty * p.costPrice)}</Td>

                    {/* Actions */}
                    <Td className="text-center">
                      <div className="flex items-center justify-center gap-1">
                        {isRowEditing ? (
                          <div className="flex flex-col items-center gap-1">
                            <div className="flex items-center justify-center gap-1">
                              <button
                                type="button"
                                onClick={() => saveInlineRow(p)}
                                disabled={isRowSaving}
                                className="rounded-lg border border-emerald-500/40 bg-emerald-600 text-white p-1 hover:bg-emerald-700 transition-colors shadow-sm cursor-pointer flex items-center gap-1"
                                title={
                                  selectedProductIds.length > 1 && isSelected
                                    ? pick(
                                        `حفظ وتطبيق التعديلات على ${selectedProductIds.length} صنف محدد (Enter)`,
                                        `Save & apply changes to ${selectedProductIds.length} selected items (Enter)`
                                      )
                                    : pick("حفظ التعديل في قاعدة البيانات (Enter)", "Save row to database (Enter)")
                                }
                              >
                                {isRowSaving ? (
                                  <Loader2 className="size-3.5 animate-spin" />
                                ) : (
                                  <Check className="size-3.5" />
                                )}
                                {selectedProductIds.length > 1 && isSelected && (
                                  <span className="text-[10px] font-bold pe-0.5">
                                    ×{selectedProductIds.length}
                                  </span>
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={cancelInlineEdit}
                                disabled={isRowSaving}
                                className="rounded-lg border border-border bg-card p-1 text-muted-foreground hover:bg-muted transition-colors shadow-sm cursor-pointer"
                                title={pick("إلغاء (Esc)", "Cancel (Esc)")}
                              >
                                <X className="size-3.5" />
                              </button>
                            </div>
                            {selectedProductIds.length > 1 && isSelected && (
                              <span className="text-[9px] font-bold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                                {pick(
                                  `يطبق على ${selectedProductIds.length} صنف`,
                                  `Applies to ${selectedProductIds.length}`
                                )}
                              </span>
                            )}
                          </div>
                        ) : (
                          <>
                        <button
                          type="button"
                          onClick={() => openQuickVipModal(p)}
                          className={cn(
                            "rounded-lg border p-1 transition-colors shadow-xs cursor-pointer",
                            hasAnyVipPricing(p)
                              ? "border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300 hover:bg-amber-500 hover:text-white"
                              : "border-border bg-card text-muted-foreground hover:bg-amber-50 dark:hover:bg-amber-950/40 hover:text-amber-600 hover:border-amber-400"
                          )}
                          title={pick("إضافة / تعديل سعر VIP والعملاء", "Add / Edit VIP Price & Clients")}
                        >
                          <Star className={cn("size-3.5", hasAnyVipPricing(p) && "fill-amber-500 text-amber-500")} />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModalWithComponents(p)}
                          className={cn(
                            "rounded-lg border p-1 transition-colors shadow-xs cursor-pointer",
                            boms.some((b) => b.finishedProductId === p.id && b.components && b.components.length > 0)
                              ? "border-indigo-500/40 bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-600 hover:text-white"
                              : "border-border bg-card text-muted-foreground hover:bg-indigo-50 dark:hover:bg-indigo-950/40 hover:text-indigo-600 hover:border-indigo-300"
                          )}
                          title={pick("إدارة مكونات ومقادير الصنف (Recipe BOM)", "Manage Recipe & Components")}
                        >
                          <ChefHat className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(p)}
                          className="rounded-lg border border-border bg-card p-1 text-muted-foreground hover:bg-primary hover:text-primary-foreground hover:border-primary transition-colors shadow-sm"
                          title={t("edit")}
                        >
                          <Edit2 className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteCandidate(p)}
                          className="rounded-lg border border-border bg-card p-1 text-muted-foreground hover:bg-destructive hover:text-destructive-foreground hover:border-destructive transition-colors shadow-sm"
                          title={pick("حذف", "Delete")}
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                          </>
                        )}
                      </div>
                    </Td>
                  </tr>
                );
              })
            )}
          </DataTable>
        </div>
        <TablePagination
          currentPage={productPage}
          totalItems={filteredProducts.length}
          pageSize={30}
          onPageChange={setProductPage}
          itemLabel={{ ar: "صنف", en: "Products" }}
        />
      </div>

      {/* ─── Add / Edit Product Modal ─── */}
      <Dialog open={isFormModalOpen} onOpenChange={setIsFormModalOpen}>
        <DialogContent className="border border-border/70 shadow-2xl rounded-2xl w-[98vw] max-w-[1360px] sm:max-w-[1360px] lg:max-w-[1400px] overflow-hidden p-0 gap-0">

          {/* ── Header ── */}
          <div className={cn(
            "flex items-center gap-3 px-5 py-3 border-b border-border/60 shrink-0",
            editingProduct
              ? "bg-gradient-to-r from-amber-500/8 via-background to-background"
              : "bg-gradient-to-r from-primary/8 via-background to-background"
          )}>
            <div className={cn(
              "flex items-center justify-center w-9 h-9 rounded-xl shadow-sm shrink-0",
              editingProduct
                ? "bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30"
                : "bg-primary/15 text-primary border border-primary/30"
            )}>
              <Package className="size-4" />
            </div>
            <div className="flex-1 min-w-0">
              <DialogTitle className="text-sm font-extrabold text-foreground leading-tight">
                {editingProduct ? pick("تعديل الصنف والمخزون", "Edit Product & Stock") : pick("إضافة صنف جديد", "Add New Product")}
              </DialogTitle>
              <p className="text-[10px] text-muted-foreground">
                {editingProduct
                  ? pick(editingProduct.name.ar, editingProduct.name.en)
                  : pick("أدخل بيانات الصنف الجديد", "Fill in the new product details")}
              </p>
            </div>
            {sellingPrice > 0 && costPrice > 0 && (
              <div className={cn(
                "shrink-0 text-center px-3 py-1 rounded-xl border text-xs font-black",
                ((sellingPrice - costPrice) / sellingPrice) * 100 >= 30
                  ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300"
                  : ((sellingPrice - costPrice) / sellingPrice) * 100 >= 15
                    ? "bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-300"
                    : "bg-red-500/10 border-red-500/30 text-red-600 dark:text-red-400"
              )}>
                <div className="text-[9px] opacity-70">{pick("هامش", "Margin")}</div>
                <div>{Math.round(((sellingPrice - costPrice) / sellingPrice) * 100)}%</div>
              </div>
            )}
          </div>

          {/* ── Body ── */}
          <form onSubmit={handleSubmit} className="flex overflow-hidden" style={{ height: "calc(min(93vh, 760px) - 56px)" }}>

            {/* LEFT: Image + Controls */}
            <div className="w-72 sm:w-80 shrink-0 border-e border-border/60 bg-secondary/30 flex flex-col p-4 gap-3 overflow-y-auto">

              {/* Preview */}
              <div className={cn(
                "w-full aspect-square rounded-xl border-2 border-dashed overflow-hidden flex items-center justify-center bg-background transition-all shrink-0",
                imageUrl ? "border-primary/50" : "border-border/60",
                scanStatus === "danger" && "border-destructive/60 bg-destructive/5",
                scanStatus === "safe" && "border-emerald-500/50"
              )}>
                {imageUrl ? (
                  <img src={imageUrl} alt="preview" className="w-full h-full object-cover"
                    onError={(e) => { (e.target as HTMLImageElement).style.opacity = "0.2"; }} />
                ) : (
                  <div className="flex flex-col items-center gap-1 text-muted-foreground/40">
                    <Package className="size-8" />
                    <span className="text-[9px] font-medium">{pick("لا توجد صورة", "No image")}</span>
                  </div>
                )}
              </div>

              {/* Scan status */}
              {scanStatus !== "idle" && (
                <div className={cn(
                  "flex items-center justify-between gap-1 px-2 py-1 rounded-lg text-[9px] font-bold border leading-tight",
                  scanStatus === "scanning" && "bg-blue-500/10 border-blue-500/30 text-blue-600 dark:text-blue-400",
                  scanStatus === "safe" && "bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300",
                  scanStatus === "danger" && "bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-400"
                )}>
                  <div className="flex items-center gap-1 min-w-0">
                    {scanStatus === "scanning" && <Loader2 className="size-3 animate-spin shrink-0" />}
                    {scanStatus === "safe" && <ShieldCheck className="size-3 shrink-0" />}
                    {scanStatus === "danger" && <ShieldAlert className="size-3 shrink-0" />}
                    <span className="truncate">{scanMessage}</span>
                  </div>
                  {scanStatus === "danger" && (
                    <button
                      type="button"
                      onClick={() => {
                        setScanStatus(editingProduct?.image ? "safe" : "idle");
                        setScanMessage(editingProduct?.image ? pick("✅ صورة محفوظة مسبقاً", "✅ Previously saved image") : "");
                        setImageUrl(editingProduct?.image || "");
                      }}
                      className="px-1.5 py-0.5 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-800 dark:text-amber-200 text-[8px] font-bold shrink-0 cursor-pointer"
                    >
                      {pick("استعادة السابقة", "Revert")}
                    </button>
                  )}
                </div>
              )}

              {/* URL / Upload tabs */}
              <div className="border border-border/60 rounded-xl overflow-hidden shrink-0">
                <div className="flex">
                  {(["url", "upload"] as const).map(src => (
                    <button key={src} type="button" onClick={() => setImageSource(src)}
                      className={cn("flex-1 flex items-center justify-center gap-1 py-1 text-[9px] font-bold transition-all",
                        imageSource === src ? "bg-primary/15 text-primary border-b-2 border-primary" : "text-muted-foreground hover:bg-secondary"
                      )}>
                      {src === "url" ? <Link className="size-2.5" /> : <Upload className="size-2.5" />}
                      {src === "url" ? pick("رابط", "URL") : pick("رفع", "Upload")}
                    </button>
                  ))}
                </div>
                <div className="p-1.5">
                  {imageSource === "url" ? (
                    <div className="flex gap-1">
                      <input type="url" value={imageUrl} onChange={(e) => setImageUrl(e.target.value)}
                        placeholder="https://..." dir="ltr"
                        className="flex-1 min-w-0 rounded-lg border border-border bg-background px-2 py-1 text-[9px] focus:outline-none focus:ring-1 focus:ring-primary" />
                      <button type="button" onClick={() => handleUrlScan(imageUrl)}
                        disabled={!imageUrl || scanStatus === "scanning"}
                        title={pick("فحص الرابط", "Scan URL")}
                        className="shrink-0 flex items-center justify-center w-6 h-6 rounded-lg bg-primary/10 border border-primary/30 text-primary hover:bg-primary/20 disabled:opacity-40 transition-all">
                        {scanStatus === "scanning" ? <Loader2 className="size-3 animate-spin" /> : <ShieldCheck className="size-3" />}
                      </button>
                    </div>
                  ) : (
                    <>
                      <input ref={fileInputRef} type="file"
                        accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
                        onChange={handleFileUpload} className="hidden" />
                      <button type="button" onClick={() => fileInputRef.current?.click()}
                        disabled={scanStatus === "scanning"}
                        className="w-full flex items-center justify-center gap-1 py-1.5 rounded-lg border border-dashed border-border text-[9px] font-bold text-muted-foreground hover:bg-background hover:border-primary/40 transition-all disabled:opacity-40">
                        {scanStatus === "scanning" ? <Loader2 className="size-3 animate-spin" /> : <Upload className="size-3" />}
                        {pick("رفع صورة (ضغط فوري تلقائي)", "Upload Photo (Auto-Compressed)")}
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Type toggle */}
              <div className="shrink-0 space-y-2">
                <div>
                  <p className="text-[9px] font-black uppercase text-muted-foreground mb-1 text-center tracking-widest">{pick("جهة الإنتاج / التكويد", "Production / Coding")}</p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {[
                      { v: "factory", isRaw: true, ar: "منتج مصنع", en: "Factory Product", icon: "🏭", prefix: "FAC-" },
                      { v: "branch", isRaw: false, ar: "منتج فرع", en: "Branch Product", icon: "🏪", prefix: "BRN-" },
                    ].map(opt => {
                      const isSelected = (isRawMaterial ? "factory" : "branch") === opt.v;
                      return (
                        <button key={opt.v} type="button" onClick={() => handleTypeChange(opt.isRaw)}
                          className={cn(
                            "flex flex-col items-center justify-center text-center gap-0.5 py-1.5 px-1 rounded-xl border text-[9px] font-bold transition-all cursor-pointer leading-tight",
                            isSelected
                              ? "bg-primary/15 border-primary/50 text-primary shadow-xs ring-1 ring-primary/25 font-black"
                              : "bg-background border-border text-muted-foreground hover:bg-secondary hover:text-foreground"
                          )}>
                          <span className="text-sm">{opt.icon}</span>
                          <span className="leading-tight">{pick(opt.ar, opt.en)}</span>
                          <span className={cn(
                            "text-[8px] font-mono font-extrabold px-1.5 py-0.2 rounded mt-0.5",
                            isSelected ? "bg-primary/20 text-primary" : "bg-muted text-muted-foreground"
                          )}>
                            {opt.prefix}#
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Technical Classification (ERP Guide Standard) */}
                <div>
                  <p className="text-[9px] font-black uppercase text-muted-foreground mb-1 text-center tracking-widest">{pick("التصنيف الفني (دليل ERP)", "Technical Type")}</p>
                  <div className="space-y-1">
                    {[
                      {
                        type: "ON_DEMAND_ASSEMBLY" as ProductTechnicalType,
                        icon: "⚡",
                        ar: "تجميع عند الطلب (فرع)",
                        en: "On-Demand Assembly",
                        descAr: "يُجمع عند طلب العميل دون رصيد مسبق",
                        descEn: "Assembled upon sale order",
                      },
                      {
                        type: "SEMI_FINISHED" as ProductTechnicalType,
                        icon: "🏭",
                        ar: "نصف مصنّع (مصنع)",
                        en: "Semi-Finished",
                        descAr: "ينتجه المصنع ويحوله للفروع",
                        descEn: "Produced and transferred",
                      },
                      {
                        type: "RAW_MATERIAL" as ProductTechnicalType,
                        icon: "📦",
                        ar: "مادة خام ومستلزمات",
                        en: "Raw Material",
                        descAr: "خامات مشتراة من الموردين",
                        descEn: "Purchased raw items",
                      },
                      {
                        type: "FINISHED" as ProductTechnicalType,
                        icon: "🏷️",
                        ar: "منتج تام جاهز مخزن",
                        en: "Stocked Finished",
                        descAr: "مخزن برصيد مادي تقليدي",
                        descEn: "Standard stocked items",
                      },
                    ].map((opt) => {
                      const isSel = technicalType === opt.type;
                      return (
                        <button
                          key={opt.type}
                          type="button"
                          onClick={() => handleTechnicalTypeChange(opt.type)}
                          className={cn(
                            "w-full flex items-center gap-1.5 p-1.5 rounded-lg border text-start transition-all cursor-pointer",
                            isSel
                              ? "bg-primary/10 border-primary/40 text-foreground ring-1 ring-primary/30"
                              : "bg-background/80 border-border/70 text-muted-foreground hover:bg-secondary/70 hover:text-foreground"
                          )}
                        >
                          <span className="text-xs shrink-0">{opt.icon}</span>
                          <div className="min-w-0 flex-1">
                            <p className="text-[9px] font-black leading-tight truncate">{pick(opt.ar, opt.en)}</p>
                            <p className="text-[8px] text-muted-foreground leading-tight truncate">{pick(opt.descAr, opt.descEn)}</p>
                          </div>
                          {isSel && <Check className="size-2.5 text-primary shrink-0" />}
                        </button>
                      );
                    })}
                  </div>

                  {/* Direct Shortcut to Recipe / Components */}
                  <button
                    type="button"
                    onClick={() => setFormModalTab("components")}
                    className={cn(
                      "w-full mt-2 py-1.5 px-2.5 rounded-lg border text-xs font-black transition-all flex items-center justify-between cursor-pointer shadow-2xs",
                      formModalTab === "components"
                        ? "bg-indigo-600 text-white border-indigo-600 shadow-sm"
                        : "bg-indigo-500/10 border-indigo-500/30 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-500/20"
                    )}
                  >
                    <span className="flex items-center gap-1.5">
                      <span>🍳</span>
                      <span>{pick("مكونات ومقادير الصنف", "Product Components")}</span>
                    </span>
                    <span className={cn(
                      "px-1.5 py-0.2 rounded-md text-[10px] font-mono font-bold",
                      formModalTab === "components" ? "bg-white/20 text-white" : "bg-indigo-500/20 text-indigo-700 dark:text-indigo-300"
                    )}>
                      {components.length}
                    </span>
                  </button>
                </div>
              </div>

              {/* POS toggle */}
              <button type="button" onClick={() => setShowOnPos(!showOnPos)}
                className={cn(
                  "shrink-0 w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl border text-[9px] font-bold transition-all",
                  showOnPos
                    ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300"
                    : "bg-secondary border-border text-muted-foreground"
                )}>
                <Switch checked={showOnPos} onCheckedChange={setShowOnPos} onClick={(e) => e.stopPropagation()} />
                <span>{showOnPos ? pick("🟢 ظاهر في POS", "🟢 On POS") : pick("⚫ مخفي من POS", "⚫ Off POS")}</span>
              </button>
            </div>

            {/* RIGHT: Form Fields */}
            <div className="flex-1 flex flex-col overflow-hidden">
              {/* Tab Switcher Header */}
              <div className="flex items-center justify-between px-6 pt-2.5 pb-0 border-b border-border/70 bg-secondary/30 shrink-0">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setFormModalTab("details")}
                    className={cn(
                      "flex items-center gap-2 px-4 py-2 text-xs font-black border-b-2 transition-all cursor-pointer",
                      formModalTab === "details"
                        ? "border-primary text-primary bg-background shadow-xs rounded-t-lg -mb-[1px]"
                        : "border-transparent text-muted-foreground hover:text-foreground"
                    )}
                  >
                    <Boxes className="size-3.5" />
                    <span>{pick("بيانات الصنف والتسعير", "Product Info & Pricing")}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormModalTab("components")}
                    className={cn(
                      "flex items-center gap-2 px-4 py-2 text-xs font-black border-b-2 transition-all cursor-pointer relative",
                      formModalTab === "components"
                        ? "border-indigo-600 text-indigo-600 dark:text-indigo-400 bg-background shadow-xs rounded-t-lg -mb-[1px]"
                        : "border-transparent text-muted-foreground hover:text-foreground"
                    )}
                  >
                    <ChefHat className="size-3.5 text-indigo-500" />
                    <span>{pick("مكونات وخامات الصنف (Recipe / BOM)", "Recipe & Components")}</span>
                    <span className={cn(
                      "px-1.5 py-0.5 rounded-full text-[10px] font-black leading-none",
                      components.length > 0
                        ? "bg-indigo-600 text-white shadow-xs"
                        : "bg-muted text-muted-foreground"
                    )}>
                      {components.length}
                    </span>
                  </button>
                </div>

                {/* Materials cost indicator in header */}
                {components.length > 0 && (
                  <div className="hidden sm:flex items-center gap-2 text-xs pe-2">
                    <span className="text-[10px] text-muted-foreground">{pick("تكلفة الخامات:", "Materials Cost:")}</span>
                    <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">{Number(totalComponentsCost.toFixed(2))} {pick("ج.م", "EGP")}</span>
                  </div>
                )}
              </div>

              {/* DETAILS TAB CONTENT */}
              {formModalTab === "details" && (
                <div className="flex-1 overflow-y-auto px-6 py-4 space-y-3.5">

                  {/* Identity section */}
                  <div className="flex items-center gap-2">
                    <div className="h-px flex-1 bg-border/50" />
                    <span className="text-[9px] font-black uppercase text-muted-foreground tracking-widest">{pick("هوية الصنف", "Product Identity")}</span>
                    <div className="h-px flex-1 bg-border/50" />
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-[10px] font-bold uppercase text-muted-foreground">
                          {pick("كود SKU", "SKU")} <span className="text-destructive">*</span>
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            const next = generateSkuForType(isRawMaterial ? "factory" : "branch");
                            setSku(next);
                            setSkuError(null);
                          }}
                          className="text-[9px] font-extrabold text-primary hover:underline flex items-center gap-0.5 cursor-pointer"
                          title={pick("توليد كود تلقائي متسلسل", "Generate sequential SKU")}
                        >
                          <RotateCcw className="size-2.5" />
                          <span>{isRawMaterial ? "FAC-#" : "BRN-#"}</span>
                        </button>
                      </div>
                      <input type="text" required value={sku}
                        onChange={(e) => { setSku(e.target.value.toUpperCase()); setSkuError(null); }}
                        placeholder={isRawMaterial ? "FAC-1001" : "BRN-1001"}
                        className={cn(
                          "w-full rounded-lg border bg-background px-2.5 py-1.5 text-xs font-mono font-extrabold tracking-wider focus:outline-none focus:ring-1 focus:ring-primary transition-all uppercase",
                          skuError ? "border-destructive bg-destructive/5" : "border-border hover:border-primary/40"
                        )} />
                      <div className="flex items-center justify-between mt-0.5">
                        <span className="text-[8.5px] text-muted-foreground font-semibold">
                          {isRawMaterial
                            ? pick("🏭 كود المصنع (يبدأ بـ FAC-)", "🏭 Factory SKU (starts with FAC-)")
                            : pick("🏪 كود الفرع (يبدأ بـ BRN-)", "🏪 Branch SKU (starts with BRN-)")}
                        </span>
                      </div>
                      {skuError && <p className="mt-0.5 text-[9px] text-destructive font-bold">{skuError}</p>}
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-muted-foreground mb-1">
                        {pick("اسم (عربي)", "Name (AR)")} <span className="text-destructive">*</span>
                      </label>
                      <input type="text" required dir="rtl" value={nameAr}
                        onChange={(e) => setNameAr(e.target.value)} placeholder="كشري حلو كيندر"
                        className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-medium hover:border-primary/40 focus:outline-none focus:ring-1 focus:ring-primary transition-all" />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-muted-foreground mb-1">{pick("اسم (إنجليزي)", "Name (EN)")}</label>
                      <input type="text" dir="ltr" value={nameEn}
                        onChange={(e) => setNameEn(e.target.value)} placeholder="Sweet Koshary Kinder"
                        className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-medium hover:border-primary/40 focus:outline-none focus:ring-1 focus:ring-primary transition-all" />
                    </div>
                  </div>

                  {/* Classification section */}
                  <div className="flex items-center gap-2">
                    <div className="h-px flex-1 bg-border/50" />
                    <span className="text-[9px] font-black uppercase text-muted-foreground tracking-widest">{pick("التصنيف والموقع", "Classification & Location")}</span>
                    <div className="h-px flex-1 bg-border/50" />
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-muted-foreground mb-1">{pick("التصنيف", "Category")}</label>
                      <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}
                        className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-medium hover:border-primary/40 focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer">
                        {categories.map(c => <option key={c.id} value={c.id}>{pick(c.name.ar, c.name.en)}</option>)}
                      </select>
                    </div>
                    <div className="relative">
                      <label className="block text-[10px] font-bold uppercase text-muted-foreground mb-1">
                        {pick("المخزن / الفروع (متعدد)", "Warehouse / Branches (Multi)")}
                      </label>
                      <button
                        type="button"
                        onClick={() => setWarehouseDropdownOpen((o) => !o)}
                        className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-medium hover:border-primary/40 focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer flex items-center justify-between gap-1 text-start"
                      >
                        <span className="truncate">
                          {isAllBranches || selectedWarehouseIds.length === 0
                            ? pick("🌐 كل الفروع", "🌐 All Branches")
                            : selectedWarehouseIds.length === 1
                              ? (() => {
                                  const b = branches.find((x) => x.id === selectedWarehouseIds[0]);
                                  return b ? pick(b.name.ar, b.name.en) : selectedWarehouseIds[0];
                                })()
                              : pick(
                                  `تم تحديد ${selectedWarehouseIds.length} فروع`,
                                  `${selectedWarehouseIds.length} branches selected`
                                )}
                        </span>
                        <span className="text-[10px] text-muted-foreground shrink-0">▾</span>
                      </button>

                      {warehouseDropdownOpen && (
                        <div className="absolute z-50 mt-1 w-full min-w-[240px] rounded-xl border border-border bg-popover text-popover-foreground shadow-lg p-2 space-y-1.5 max-h-64 overflow-y-auto">
                          <label className="flex items-center gap-2 px-2 py-1.5 rounded-lg bg-primary/10 text-primary font-bold text-xs cursor-pointer hover:bg-primary/15">
                            <input
                              type="checkbox"
                              checked={isAllBranches || selectedWarehouseIds.length === 0}
                              onChange={(e) => {
                                const checked = e.target.checked;
                                setIsAllBranches(checked);
                                if (checked) {
                                  setSelectedWarehouseIds([]);
                                }
                              }}
                              className="rounded border-primary text-primary"
                            />
                            <span>{pick("🌐 كل الفروع", "🌐 All Branches")}</span>
                          </label>

                          <div className="border-t border-border/60 pt-1 space-y-0.5">
                            {branches.map((b) => {
                              const checked = !isAllBranches && selectedWarehouseIds.includes(b.id);
                              return (
                                <label
                                  key={b.id}
                                  className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-muted text-xs cursor-pointer"
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={(e) => {
                                      setIsAllBranches(false);
                                      if (e.target.checked) {
                                        const next = Array.from(new Set([...selectedWarehouseIds, b.id]));
                                        setSelectedWarehouseIds(next);
                                      } else {
                                        const next = selectedWarehouseIds.filter((id) => id !== b.id);
                                        setSelectedWarehouseIds(next);
                                        if (next.length === 0) setIsAllBranches(true);
                                      }
                                    }}
                                    className="rounded border-border text-primary"
                                  />
                                  <span className="truncate">📍 {pick(b.name.ar, b.name.en)}</span>
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-muted-foreground mb-1">{pick("الوحدة", "Unit")}</label>
                      <select value={unitId} onChange={(e) => setUnitId(e.target.value)}
                        className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-medium hover:border-primary/40 focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer">
                        {units.map(u => <option key={u.id} value={u.id}>{pick(u.name.ar, u.name.en)} ({u.code})</option>)}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-muted-foreground mb-1">{pick("المجموعة (Group)", "Product Group")}</label>
                      <input type="text" value={group} onChange={(e) => setGroup(e.target.value)}
                        list="product-group-suggestions"
                        placeholder={pick("مثال: عشاق الرز...", "e.g. Rice Pudding...")}
                        className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-medium hover:border-primary/40 focus:outline-none focus:ring-1 focus:ring-primary transition-all" />
                      <datalist id="product-group-suggestions">
                        {["عشاق الرز", "الفتة الملكية", "دنيا الدلع", "طواجن ساخنة", "شاورما الحلو", "كيك وتشييز", "كشري الحلو", "القشطوطة الأصلية", "علب الهدايا", "مشروبات وإضافات"].map(g => <option key={g} value={g} />)}
                      </datalist>
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-muted-foreground mb-1">{pick("الفرع (اختياري)", "Branch (Optional)")}</label>
                      <select value={branchId} onChange={(e) => setBranchId(e.target.value)}
                        className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-medium hover:border-primary/40 focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer">
                        <option value="">{pick("🌐 جميع الفروع", "🌐 All Branches")}</option>
                        {branches.map(b => <option key={b.id} value={b.id}>📍 {pick(b.name.ar, b.name.en)} {b.isWazeerOwned ? "" : pick("(فرنشايز)", "(Franchise)")}</option>)}
                      </select>
                    </div>
                  </div>

                  {/* Pricing & Stock section */}
                  <div className="flex items-center gap-2">
                    <div className="h-px flex-1 bg-border/50" />
                    <span className="text-[9px] font-black uppercase text-muted-foreground tracking-widest">{pick("الأسعار والمخزون", "Pricing & Stock")}</span>
                    <div className="h-px flex-1 bg-border/50" />
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    {/* Cost Price — EGP badge addon */}
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-muted-foreground mb-1">
                        {pick("سعر التكلفة", "Cost")} <span className="text-destructive">*</span>
                      </label>
                      <div className="flex rounded-lg border border-border overflow-hidden hover:border-primary/40 focus-within:ring-1 focus-within:ring-primary focus-within:border-primary transition-all bg-background">
                        <span className="flex items-center px-2 bg-muted border-e border-border text-[10px] font-black text-muted-foreground shrink-0 select-none whitespace-nowrap">
                          {pick("ج.م", "EGP")}
                        </span>
                        <input type="number" required min={0} step="any" value={costPrice}
                          onChange={(e) => setCostPrice(Number(e.target.value))}
                          className="flex-1 min-w-0 bg-transparent px-2 py-1.5 text-sm num font-extrabold focus:outline-none" />
                      </div>
                    </div>

                    {/* Selling Price — EGP badge addon */}
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-muted-foreground mb-1">
                        {pick("سعر البيع", "Sell")} <span className="text-destructive">*</span>
                      </label>
                      <div className="flex rounded-lg border border-border overflow-hidden hover:border-primary/40 focus-within:ring-1 focus-within:ring-primary focus-within:border-primary transition-all bg-background">
                        <span className="flex items-center px-2 bg-muted border-e border-border text-[10px] font-black text-muted-foreground shrink-0 select-none whitespace-nowrap">
                          {pick("ج.م", "EGP")}
                        </span>
                        <input type="number" required min={0} step="any" value={sellingPrice}
                          onChange={(e) => setSellingPrice(Number(e.target.value))}
                          className="flex-1 min-w-0 bg-transparent px-2 py-1.5 text-sm num font-extrabold focus:outline-none" />
                      </div>
                    </div>

                    {/* VAT — EGP badge addon (Default 14 EGP) */}
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-[10px] font-bold uppercase text-muted-foreground truncate">
                          {pick("ضريبة VAT", "VAT")}
                        </label>
                        {sellingPrice > 0 && vat > 0 && (
                          <span className="text-[9px] font-bold text-primary/80">
                            {((vat / sellingPrice) * 100).toFixed(0)}%
                          </span>
                        )}
                      </div>
                      <div className="flex rounded-lg border border-border overflow-hidden hover:border-primary/40 focus-within:ring-1 focus-within:ring-primary focus-within:border-primary transition-all bg-background">
                        <span className="flex items-center px-2 bg-muted border-e border-border text-[10px] font-black text-muted-foreground shrink-0 select-none whitespace-nowrap">
                          {pick("ج.م", "EGP")}
                        </span>
                        <input type="number" min={0} step="any" value={vat}
                          onChange={(e) => setVat(e.target.value === "" ? 0 : Number(e.target.value))}
                          placeholder="14"
                          className="flex-1 min-w-0 bg-transparent px-2 py-1.5 text-sm num font-extrabold focus:outline-none" />
                      </div>
                      {sellingPrice > 0 && (
                        <p className="mt-0.5 text-[8.5px] text-muted-foreground truncate" title={pick(`شامل الضريبة: ${(sellingPrice + (Number(vat) || 0)).toFixed(2)} ج.م`, `Total with VAT: ${(sellingPrice + (Number(vat) || 0)).toFixed(2)} EGP`)}>
                          {pick(`شامل: ${(sellingPrice + (Number(vat) || 0)).toFixed(1)} ج.م`, `Total: ${(sellingPrice + (Number(vat) || 0)).toFixed(1)}`)}
                        </p>
                      )}
                    </div>

                    {/* Qty */}
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-muted-foreground mb-1">
                        {pick("الرصيد", "Qty")} <span className="text-destructive">*</span>
                      </label>
                      <input type="number" required min={0} value={qty}
                        onChange={(e) => setQty(Number(e.target.value))}
                        className={cn(
                          "w-full rounded-lg border bg-background px-2.5 py-1.5 text-sm num font-extrabold hover:border-primary/40 focus:outline-none focus:ring-1 focus:ring-primary transition-all",
                          qty <= minStock && qty > 0 ? "border-amber-400 bg-amber-500/5" : qty === 0 ? "border-destructive/50 bg-destructive/5" : "border-border"
                        )} />
                      {qty <= minStock && qty > 0 && <p className="mt-0.5 text-[9px] text-amber-600 font-bold">⚠ {pick("تحت حد الأمان", "Below min")}</p>}
                      {qty === 0 && <p className="mt-0.5 text-[9px] text-destructive font-bold">❌ {pick("نفد", "Out of stock")}</p>}
                    </div>

                    {/* Min Stock */}
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-muted-foreground mb-1">
                        {pick("حد الأمان", "Min Stock")} <span className="text-destructive">*</span>
                      </label>
                      <input type="number" required min={0} value={minStock}
                        onChange={(e) => setMinStock(Number(e.target.value))}
                        className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-sm num font-extrabold hover:border-primary/40 focus:outline-none focus:ring-1 focus:ring-primary transition-all" />
                    </div>
                  </div>

                  {/* ── VIP Client Pricing Card ── */}
                  <div className="rounded-xl border border-amber-500/35 bg-gradient-to-br from-amber-500/10 via-amber-500/5 to-transparent p-3.5 space-y-3.5 shadow-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/20 pb-2">
                      <div className="flex items-center gap-2">
                        <div className="size-7 rounded-lg bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center font-bold text-sm shadow-xs border border-amber-500/30">
                          ⭐
                        </div>
                        <div>
                          <h4 className="text-xs font-black text-foreground flex items-center gap-1.5">
                            <span>{pick("سعر العميل المميز VIP (اختيار متعدد للعملاء)", "VIP Client Pricing (Multi-Client)")}</span>
                            <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-300 bg-amber-500/15 border border-amber-500/30 px-1.5 py-0.2 rounded-md">
                              {pick("تلقائي عند الطلب", "Auto-Applied on Order")}
                            </span>
                          </h4>
                          <p className="text-[10px] text-muted-foreground mt-0.5">
                            {pick(
                              "عند اختيار أي من هؤلاء العملاء في فاتورة المبيعات أو شاشة الكاشير، يُطبّق سعر VIP تلقائياً بعد التحقق من تاريخ الصلاحية",
                              "When any of these clients has an order/invoice, system automatically checks valid date and applies this VIP price"
                            )}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Top row: VIP Price + Valid Date */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {/* VIP Price Input */}
                      <div>
                        <label className="block text-[10px] font-bold uppercase text-muted-foreground mb-1">
                          {pick("سعر VIP للعملاء المحددين (ج.م)", "VIP Price for Selected Clients (EGP)")}
                        </label>
                        <div className="flex rounded-lg border border-amber-500/50 overflow-hidden hover:border-amber-500 focus-within:ring-1 focus-within:ring-amber-500 transition-all bg-background shadow-2xs">
                          <span className="flex items-center px-2.5 bg-amber-500/15 border-e border-amber-500/30 text-[10px] font-black text-amber-700 dark:text-amber-300 shrink-0 select-none">
                            VIP
                          </span>
                          <input
                            type="number"
                            min={0}
                            step="any"
                            value={vipPrice !== undefined ? vipPrice : ""}
                            onChange={(e) => setVipPrice(e.target.value ? Number(e.target.value) : undefined)}
                            placeholder={sellingPrice ? String(Math.round(sellingPrice * 0.85)) : "0"}
                            className="flex-1 min-w-0 bg-transparent px-2.5 py-1.5 text-sm num font-extrabold focus:outline-none"
                          />
                        </div>
                        {vipPrice !== undefined && sellingPrice > 0 && (
                          <p className="mt-1 text-[9.5px] font-bold text-emerald-600 dark:text-emerald-400">
                            {vipPrice < sellingPrice
                              ? pick(
                                `🏷️ خصم ${Math.round(((sellingPrice - vipPrice) / sellingPrice) * 100)}% عن السعر العادي (${sellingPrice - vipPrice} ج.م توفير)`,
                                `${Math.round(((sellingPrice - vipPrice) / sellingPrice) * 100)}% discount vs standard (${sellingPrice - vipPrice} EGP savings)`
                              )
                              : pick("سعر مخصص للعملاء المحددين", "Custom client rate")}
                          </p>
                        )}
                      </div>

                      {/* Valid Until Expiry Date */}
                      <div>
                        <label className="block text-[10px] font-bold uppercase text-muted-foreground mb-1">
                          {pick("تاريخ الصلاحية (صالح حتى)", "Price Valid Until")}
                        </label>
                        <input
                          type="date"
                          value={vipValidUntil}
                          onChange={(e) => setVipValidUntil(e.target.value)}
                          className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-mono font-bold hover:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500 cursor-pointer shadow-2xs"
                        />
                        {vipValidUntil ? (
                          <div className="mt-1 text-[9.5px]">
                            {new Date().toISOString().slice(0, 10) > vipValidUntil ? (
                              <span className="text-destructive font-bold">❌ {pick("انتهت صلاحية السعر", "Price expired")}</span>
                            ) : (
                              <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                                ✔ {pick(`سارٍ حتى ${vipValidUntil}`, `Valid until ${vipValidUntil}`)}
                              </span>
                            )}
                          </div>
                        ) : (
                          <p className="mt-1 text-[9px] text-muted-foreground">
                            {pick("اتركه فارغاً لصلاحية مفتوحة ودائمة", "Leave blank for permanent validity")}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Multi-client selection box */}
                    <div className="space-y-2 pt-1">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <label className="block text-[10px] font-bold uppercase text-muted-foreground">
                          {pick("العملاء المصرح لهم بسعر VIP (اختيار متعدد)", "Eligible VIP Clients (Multi-Select)")}
                        </label>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              if (selectedVipClientIds.includes("ALL_VIP")) {
                                setSelectedVipClientIds([]);
                              } else {
                                setSelectedVipClientIds(["ALL_VIP"]);
                              }
                            }}
                            className={cn(
                              "px-2 py-0.5 rounded text-[10px] font-extrabold transition-colors border cursor-pointer",
                              selectedVipClientIds.includes("ALL_VIP")
                                ? "bg-amber-500 text-white border-amber-600 shadow-xs"
                                : "bg-background text-amber-600 border-amber-500/40 hover:bg-amber-500/10"
                            )}
                          >
                            {pick("⭐ كل عملاء VIP (شامل)", "⭐ All VIP Clients")}
                          </button>
                          {selectedVipClientIds.length > 0 && !selectedVipClientIds.includes("ALL_VIP") && (
                            <button
                              type="button"
                              onClick={() => setSelectedVipClientIds([])}
                              className="text-muted-foreground hover:text-destructive text-[10px] font-bold underline px-1 cursor-pointer"
                            >
                              {pick("إلغاء التحديد", "Clear all")}
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Selected Chips with Per-Client Custom VIP Price */}
                      {selectedVipClientIds.length > 0 && (
                        <div className="flex flex-col gap-1.5 p-2 rounded-lg bg-amber-500/10 border border-amber-500/25 max-h-44 overflow-y-auto">
                          {selectedVipClientIds.some((e) => parseVipClientEntry(e).clientKey === "ALL_VIP") ? (
                            <span className="inline-flex items-center justify-between gap-1.5 px-2.5 py-1 rounded-md bg-amber-500 text-white text-[10px] font-bold shadow-xs">
                              <span>⭐ {pick("جميع عملاء VIP المسجلين في النظام", "All VIP Clients System-wide")}</span>
                              <button
                                type="button"
                                onClick={() => setSelectedVipClientIds([])}
                                className="hover:bg-amber-600 rounded p-0.5 cursor-pointer"
                                title={pick("إلغاء", "Remove")}
                              >
                                <X className="size-2.5" />
                              </button>
                            </span>
                          ) : (
                            <>
                              <div className="text-[10px] font-bold text-amber-800 dark:text-amber-300">
                                {pick(
                                  "💡 يمكنك تعيين سعر مخصص مختلف لكل عميل (أو تركه فارغاً لاستخدام السعر الافتراضي أعلاه):",
                                  "💡 Set a custom price per client (or leave blank to use the default VIP price above):"
                                )}
                              </div>
                              {selectedVipClientIds.map((rawEntry) => {
                                const parsed = parseVipClientEntry(rawEntry);
                                const clientKey = parsed.clientKey;
                                const clientObj = allClientOptions.find((c) => c.name === clientKey || c.id === clientKey);
                                const displayName = clientObj?.name || clientKey;
                                return (
                                  <div
                                    key={clientKey}
                                    className="flex items-center justify-between gap-2 px-2 py-1 rounded-md bg-background border border-amber-500/35 text-foreground text-[11px] font-extrabold shadow-2xs"
                                  >
                                    <span className="truncate flex-1">🏢 {displayName}</span>
                                    <div className="flex items-center gap-1 shrink-0">
                                      <input
                                        type="number"
                                        min={0}
                                        step="any"
                                        value={parsed.customPrice !== undefined ? parsed.customPrice : ""}
                                        onChange={(e) => {
                                          const rawVal = e.target.value;
                                          const numVal = rawVal !== "" ? Number(rawVal) : undefined;
                                          const nextEntry = formatVipClientEntry(clientKey, numVal);
                                          setSelectedVipClientIds((prev) =>
                                            prev.map((item) =>
                                              parseVipClientEntry(item).clientKey === clientKey ? nextEntry : item
                                            )
                                          );
                                        }}
                                        placeholder={vipPrice !== undefined ? String(vipPrice) : String(sellingPrice || 0)}
                                        className="w-20 rounded border border-amber-500/50 bg-secondary/30 px-2 py-0.5 text-xs font-mono font-bold text-center focus:outline-none focus:ring-1 focus:ring-amber-500"
                                      />
                                      <span className="text-[10px] text-muted-foreground font-bold">
                                        {pick("ج.م", "EGP")}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setSelectedVipClientIds((prev) =>
                                            prev.filter((item) => parseVipClientEntry(item).clientKey !== clientKey)
                                          )
                                        }
                                        className="text-muted-foreground hover:text-destructive rounded p-0.5 cursor-pointer"
                                        title={pick("إزالة", "Remove")}
                                      >
                                        <X className="size-3" />
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </>
                          )}
                        </div>
                      )}

                      {/* Client List with Search */}
                      {!selectedVipClientIds.some((e) => parseVipClientEntry(e).clientKey === "ALL_VIP") && (
                        <div className="rounded-lg border border-border bg-background p-2 space-y-2">
                          <div className="relative">
                            <Search className="absolute start-2.5 top-1/2 -translate-y-1/2 size-3 text-muted-foreground" />
                            <input
                              type="text"
                              placeholder={pick("ابحث عن عميل بالاسم أو الهاتف...", "Search client by name or phone...")}
                              value={vipClientSearch}
                              onChange={(e) => setVipClientSearch(e.target.value)}
                              className="w-full rounded-md border border-border/80 bg-secondary/30 ps-7 pe-2 py-1 text-[11px] font-medium focus:outline-none focus:ring-1 focus:ring-amber-500"
                            />
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-40 overflow-y-auto pe-1">
                            {filteredClientOptions.length === 0 ? (
                              <div className="col-span-full py-4 text-center text-[11px] text-muted-foreground">
                                {pick("لا يوجد عملاء مسجلون في قاعدة البيانات بعد", "No customers found in database yet")}
                              </div>
                            ) : (
                              filteredClientOptions.map((c) => {
                                const isSelected = selectedVipClientIds.some((item) => {
                                  const k = parseVipClientEntry(item).clientKey;
                                  return k === c.name || (Boolean(c.id) && k === c.id);
                                });
                                return (
                                  <label
                                    key={c.id || c.name}
                                    className={cn(
                                      "flex items-center gap-2 p-1.5 rounded-md text-xs cursor-pointer transition-colors border select-none",
                                      isSelected
                                        ? "bg-amber-500/15 border-amber-500/50 font-bold text-amber-950 dark:text-amber-100 shadow-2xs"
                                        : "bg-card border-border/50 hover:bg-secondary/70 text-foreground"
                                    )}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={isSelected}
                                      onChange={(e) => {
                                        const val = c.name;
                                        if (e.target.checked) {
                                          setSelectedVipClientIds((prev) => [
                                            ...prev.filter((item) => parseVipClientEntry(item).clientKey !== "ALL_VIP"),
                                            formatVipClientEntry(val, vipPrice),
                                          ]);
                                        } else {
                                          setSelectedVipClientIds((prev) =>
                                            prev.filter((item) => {
                                              const k = parseVipClientEntry(item).clientKey;
                                              return k !== val && k !== c.id;
                                            })
                                          );
                                        }
                                      }}
                                      className="rounded border-border text-amber-600 focus:ring-amber-500 size-3.5 cursor-pointer shrink-0"
                                    />
                                    <div className="flex-1 min-w-0">
                                      <div className="truncate text-[11px] font-bold">🏢 {c.name}</div>
                                      {c.phone && (
                                        <div className="text-[9.5px] text-muted-foreground font-mono leading-none">
                                          {c.phone}
                                        </div>
                                      )}
                                    </div>
                                  </label>
                                );
                              })
                            )}
                          </div>
                        </div>
                      )}

                      <p className="text-[9.5px] text-muted-foreground font-medium">
                        {pick(
                          `تم تحديد (${selectedVipClientIds.includes("ALL_VIP") ? pick("كل عملاء VIP", "All VIP Clients") : selectedVipClientIds.length}) عملاء. سيتم تطبيق سعر VIP تلقائياً عند طلب العميل عبر الفواتير أو الكاشير.`,
                          `(${selectedVipClientIds.includes("ALL_VIP") ? "All VIP" : selectedVipClientIds.length}) clients selected. Price applies automatically on sales invoices & POS.`
                        )}
                      </p>
                    </div>
                  </div>

                  {/* ── Recipe / Components Shortcut Card ── */}
                  <div className="rounded-xl border border-indigo-500/35 bg-gradient-to-r from-indigo-500/10 via-background to-background p-3.5 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
                    <div className="flex items-center gap-3">
                      <div className="size-9 rounded-xl bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold text-lg shadow-xs border border-indigo-500/30 shrink-0">
                        🍳
                      </div>
                      <div>
                        <h4 className="text-xs font-black text-foreground flex items-center gap-2">
                          <span>{pick("مكونات ومقادير الصنف (Recipe / BOM)", "Product Components & Recipe")}</span>
                          <span className={cn(
                            "text-[10px] font-bold px-2 py-0.2 rounded-full border",
                            components.length > 0
                              ? "bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 border-indigo-500/40 font-extrabold"
                              : "bg-muted border-border text-muted-foreground"
                          )}>
                            {components.length > 0 ? pick(`${components.length} مكونات مضافة`, `${components.length} components`) : pick("اختياري", "Optional")}
                          </span>
                        </h4>
                        <p className="text-[10px] text-muted-foreground mt-0.5">
                          {components.length > 0
                            ? pick(`إجمالي تكلفة المكونات: ${totalComponentsCost.toFixed(2)} ج.م — تخصم آلياً من المخزن عند كل بيع بالفرع`, `Materials cost: ${totalComponentsCost.toFixed(2)} EGP — auto deducted upon branch sale`)
                            : pick("أضف خامات ومستلزمات الصنف لحساب تكلفته وخصم المقادير آلياً من المخزن", "Add ingredients to auto deduct inventory on sale and calculate exact cost")}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setFormModalTab("components")}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-all shadow-xs cursor-pointer shrink-0"
                    >
                      <ChefHat className="size-3.5" />
                      <span>{components.length > 0 ? pick("عرض وتعديل المكونات ➔", "Edit Components ➔") : pick("+ إضافة وتحديد المكونات ➔", "+ Add Components ➔")}</span>
                    </button>
                  </div>

                  {/* Margin bar */}
                  {sellingPrice > 0 && (
                    <div className="rounded-lg bg-secondary/60 border border-border/60 px-3 py-1.5">
                      <div className="flex items-center justify-between text-[10px] font-bold mb-1">
                        <span className="text-muted-foreground">{pick("هامش الربح", "Net Margin")}</span>
                        <span className={cn("font-extrabold",
                          ((sellingPrice - costPrice) / sellingPrice) * 100 >= 30 ? "text-emerald-600 dark:text-emerald-400"
                            : ((sellingPrice - costPrice) / sellingPrice) * 100 >= 15 ? "text-amber-600 dark:text-amber-400"
                              : "text-red-600 dark:text-red-400")}>
                          {Math.round(((sellingPrice - costPrice) / sellingPrice) * 100)}%
                          &nbsp;·&nbsp;{pick("ربح", "profit")}: {sellingPrice - costPrice} {pick("ج.م", "EGP")}
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-border overflow-hidden">
                        <div className={cn("h-full rounded-full transition-all duration-500",
                          ((sellingPrice - costPrice) / sellingPrice) * 100 >= 30 ? "bg-emerald-500"
                            : ((sellingPrice - costPrice) / sellingPrice) * 100 >= 15 ? "bg-amber-500" : "bg-red-500"
                        )} style={{ width: `${Math.min(100, Math.max(0, Math.round(((sellingPrice - costPrice) / sellingPrice) * 100)))}%` }} />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* ── COMPONENTS TAB CONTENT ── */}
              {formModalTab === "components" && (
                <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
                  {/* Product Quick Info Header */}
                  <div className="rounded-xl border border-indigo-500/35 bg-gradient-to-r from-indigo-500/10 via-primary/5 to-transparent p-4 flex flex-wrap items-center justify-between gap-3 shadow-xs">
                    <div className="flex items-center gap-3">
                      <div className="size-11 rounded-xl bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold text-xl shadow-xs border border-indigo-500/30 shrink-0">
                        🍳
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-sm font-black text-foreground">
                            {nameAr || pick("صنف بدون اسم", "Unnamed Product")}
                          </h3>
                          <span className="font-mono text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-secondary border border-border">
                            {sku}
                          </span>
                        </div>
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                          {pick("تحديد خامات ومقادير تحضير هذا الصنف لخصمها آلياً من المخزن عند كل عملية بيع وحساب تكلفة الإنتاج", "Define ingredients to auto-deduct from stock upon sale & calculate exact recipe cost")}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="text-end px-3 py-1.5 rounded-lg bg-background border border-border">
                        <div className="text-[10px] text-muted-foreground font-bold">{pick("تكلفة المكونات", "Recipe Cost")}</div>
                        <div className="text-sm font-black font-mono text-indigo-600 dark:text-indigo-400">{Number(totalComponentsCost.toFixed(2))} {pick("ج.م", "EGP")}</div>
                      </div>
                      <div className="text-end px-3 py-1.5 rounded-lg bg-background border border-border">
                        <div className="text-[10px] text-muted-foreground font-bold">{pick("سعر التكلفة الحالي", "Current Cost")}</div>
                        <div className="text-sm font-black font-mono text-foreground">{costPrice || 0} {pick("ج.م", "EGP")}</div>
                      </div>
                      {totalComponentsCost > 0 && totalComponentsCost !== costPrice && (
                        <button
                          type="button"
                          onClick={applyComponentsCostToProduct}
                          className="px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-all shadow-xs cursor-pointer flex items-center gap-1.5 shrink-0"
                        >
                          <RotateCcw className="size-3.5" />
                          <span>{pick("اعتماد كتكلفة للصنف", "Apply as Cost Price")}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Components Table & Add Row */}
                  <div className="rounded-xl border border-border/80 bg-background overflow-hidden shadow-xs">
                    <div className="p-3 bg-muted/40 border-b border-border/60 flex items-center justify-between">
                      <span className="text-xs font-black flex items-center gap-2">
                        <span>{pick("قائمة المواد الخام والمستلزمات الداخلة في التكوين", "Ingredients & Raw Materials List")}</span>
                        <span className="px-2 py-0.5 rounded-md bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 text-[10px] font-mono font-bold">
                          {components.length} {pick("مكونات", "items")}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={handleAddComponentRow}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 text-xs font-extrabold transition-all shadow-xs cursor-pointer"
                      >
                        <Plus className="size-3.5" />
                        <span>{pick("+ إضافة مكوّن", "+ Add Component")}</span>
                      </button>
                    </div>

                    {components.length === 0 ? (
                      <div className="text-center py-10 px-4">
                        <ChefHat className="size-12 text-muted-foreground/30 mx-auto mb-2" />
                        <h4 className="text-sm font-bold text-foreground">
                          {pick("لم تقم بإضافة مكونات لهذا الصنف بعد", "No components added for this item yet")}
                        </h4>
                        <p className="text-xs text-muted-foreground mt-1 max-w-md mx-auto">
                          {pick(
                            "أضف المواد الخام، الشوكولاتة، الأرز، العلب أو المستلزمات لتتبع رصيدها الفعلي وحساب تكلفة الصنف تلقائياً.",
                            "Add raw materials, packaging, and ingredients to track live inventory and calculate exact cost."
                          )}
                        </p>
                        <button
                          type="button"
                          onClick={handleAddComponentRow}
                          className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 text-xs font-black transition-all shadow-sm cursor-pointer"
                        >
                          <Plus className="size-4" />
                          <span>{pick("+ إضافة أول مكوّن الآن", "+ Add First Component Now")}</span>
                        </button>
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-xs text-start">
                          <thead className="bg-muted/70 text-[10px] uppercase font-black text-muted-foreground border-b border-border/60">
                            <tr>
                              <th className="py-2 px-3 text-start">{pick("المكون / الخامة", "Component / Raw Material")}</th>
                              <th className="py-2 px-2 text-center w-28">{pick("الكمية المطلوبة", "Quantity")}</th>
                              <th className="py-2 px-2 text-center w-28">{pick("الوحدة", "Unit")}</th>
                              <th className="py-2 px-2 text-center w-28">{pick("سعر الوحدة", "Unit Cost")}</th>
                              <th className="py-2 px-2 text-center w-28">{pick("إجمالي التكلفة", "Total Cost")}</th>
                              <th className="py-2 px-2 text-center w-12">{pick("حذف", "Delete")}</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border/40 font-medium">
                            {components.map((comp, idx) => {
                              const rawMatId = comp.componentProductId || comp.rawMaterialProductId || "";
                              const selectedProd = products.find((p) => p.id === rawMatId);
                              const selectedUnit = units.find((u) => u.id === (comp.unitId || selectedProd?.unitId));
                              const lineTotal = (comp.quantity || 0) * (comp.unitCost !== undefined ? comp.unitCost : (selectedProd?.costPrice || 0));

                              return (
                                <tr key={idx} className="hover:bg-muted/30 transition-colors">
                                  {/* Component Select */}
                                  <td className="py-2 px-3">
                                    <select
                                      value={rawMatId}
                                      onChange={(e) => handleUpdateComponent(idx, "componentProductId", e.target.value)}
                                      className="w-full h-9 px-2 text-xs font-bold rounded-lg border border-border/80 bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer"
                                    >
                                      <option value="">{pick("-- اختر المكون أو الخامة --", "-- Select Component --")}</option>
                                      <optgroup label={pick("مواد خام ومستلزمات", "Raw Materials & Supplies")}>
                                        {availableRawMaterials.map((p) => (
                                          <option key={p.id} value={p.id}>
                                            {p.sku} — {pick(p.name.ar, p.name.en)} ({p.costPrice} {pick("ج.م", "EGP")})
                                          </option>
                                        ))}
                                      </optgroup>
                                      {availableOtherProducts.length > 0 && (
                                        <optgroup label={pick("أصناف ومنتجات أخرى", "Other Products")}>
                                          {availableOtherProducts.map((p) => (
                                            <option key={p.id} value={p.id}>
                                              {p.sku} — {pick(p.name.ar, p.name.en)} ({p.costPrice} {pick("ج.م", "EGP")})
                                            </option>
                                          ))}
                                        </optgroup>
                                      )}
                                    </select>
                                  </td>

                                  {/* Quantity */}
                                  <td className="py-2 px-2">
                                    <input
                                      type="number"
                                      min={0.001}
                                      step="any"
                                      required
                                      value={comp.quantity || ""}
                                      onChange={(e) => handleUpdateComponent(idx, "quantity", e.target.value)}
                                      className="w-full h-9 px-2 text-center text-xs font-mono font-bold rounded-lg border border-border/80 bg-background focus:outline-none focus:ring-1 focus:ring-primary"
                                      placeholder="1"
                                    />
                                  </td>

                                  {/* Unit */}
                                  <td className="py-2 px-2 text-center">
                                    <span className="inline-block px-2 py-1 rounded-md bg-muted/70 text-[11px] font-bold text-muted-foreground border border-border/60 truncate max-w-[100px]" title={selectedUnit ? pick(selectedUnit.name.ar, selectedUnit.name.en) : "-"}>
                                      {selectedUnit ? pick(selectedUnit.name.ar, selectedUnit.name.en) : "-"}
                                    </span>
                                  </td>

                                  {/* Unit Cost */}
                                  <td className="py-2 px-2 text-center font-mono text-xs font-bold text-muted-foreground">
                                    <span>{comp.unitCost !== undefined ? comp.unitCost : (selectedProd?.costPrice || 0)}</span>
                                    <span className="text-[10px] ms-0.5 opacity-70">{pick("ج.م", "EGP")}</span>
                                  </td>

                                  {/* Total */}
                                  <td className="py-2 px-2 text-center font-mono text-xs font-black text-foreground">
                                    <span>{Number(lineTotal.toFixed(2))}</span>
                                    <span className="text-[10px] ms-0.5 opacity-70">{pick("ج.م", "EGP")}</span>
                                  </td>

                                  {/* Remove button */}
                                  <td className="py-2 px-2 text-center">
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveComponent(idx)}
                                      className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors cursor-pointer"
                                      title={pick("حذف المكون", "Remove component")}
                                    >
                                      <Trash2 className="size-4" />
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {/* Table Footer */}
                    {components.length > 0 && (
                      <div className="p-3 bg-muted/30 border-t border-border/60 flex flex-wrap items-center justify-between gap-3">
                        <button
                          type="button"
                          onClick={handleAddComponentRow}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-background hover:bg-secondary text-xs font-bold transition-colors cursor-pointer"
                        >
                          <Plus className="size-3.5" />
                          <span>{pick("+ إضافة مكوّن آخر", "+ Add Another Component")}</span>
                        </button>

                        <div className="flex items-center gap-3">
                          <span className="text-xs text-muted-foreground font-bold">
                            {pick("إجمالي تكلفة المكونات والخامات:", "Total Materials Cost:")}
                          </span>
                          <span className="font-mono font-black text-base text-indigo-600 dark:text-indigo-400">
                            {Number(totalComponentsCost.toFixed(2))} {pick("ج.م", "EGP")}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Return to details shortcut */}
                  <div className="flex justify-end pt-2">
                    <button
                      type="button"
                      onClick={() => setFormModalTab("details")}
                      className="text-xs font-bold text-primary hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <span>{pick("⬅ العودة إلى بيانات الصنف والتسعير", "⬅ Return to Product Info & Pricing")}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Footer */}
              <div className="shrink-0 bg-background/95 backdrop-blur-sm border-t border-border/70 px-4 py-2.5 flex items-center justify-between gap-3">
                <p className="text-[9px] text-muted-foreground flex items-center gap-2">
                  <span><span className="text-destructive font-bold">*</span> {pick("حقول مطلوبة", "Required fields")}</span>
                  {scanStatus === "danger" && <span className="text-amber-600 dark:text-amber-400 font-bold">{pick("⚠ تنبيه: سيتم الاحتفاظ بالصورة السابقة", "⚠ Notice: Previous image will be retained")}</span>}
                </p>
                <div className="flex items-center gap-2">
                  <Btn type="button" variant="outline" onClick={() => setIsFormModalOpen(false)} className="text-xs h-8">{t("cancel")}</Btn>
                  <Btn type="submit" variant="solid"
                    disabled={scanStatus === "scanning"}
                    className="text-xs h-8 gap-1.5 px-4">
                    <Check className="size-3.5" />
                    {editingProduct ? pick("حفظ التعديلات", "Save Changes") : pick("إضافة للمخزون", "Add Product")}
                  </Btn>
                </div>
              </div>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={Boolean(deleteCandidate)} onOpenChange={(open) => !open && setDeleteCandidate(null)}>
        <DialogContent className="border border-border/80 shadow-2xl rounded-2xl sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-destructive flex items-center gap-2">
              <AlertTriangle className="size-5" />
              {t("deleteConfirmTitle")}
            </DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground py-2 leading-relaxed">
            {t("deleteConfirmMsg")}
          </p>
          {deleteCandidate && (
            <div className="rounded-xl border border-border bg-secondary/50 p-3 text-xs font-mono font-bold">
              {deleteCandidate.sku} — {pick(deleteCandidate.name.ar, deleteCandidate.name.en)}
            </div>
          )}
          <div className="mt-4 flex items-center justify-end gap-2 pt-2 border-t border-border/70">
            <Btn variant="outline" onClick={() => setDeleteCandidate(null)}>
              {t("cancel")}
            </Btn>
            <Btn
              variant="solid"
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (deleteCandidate) {
                  onDeleteProduct(deleteCandidate.id);
                  setDeleteCandidate(null);
                }
              }}
            >
              {pick("نعم، احذف الصنف", "Yes, Delete Product")}
            </Btn>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Bulk Edit Modal ─────────────────────────────────────────── */}
      <Dialog open={bulkEditOpen} onOpenChange={(o) => !o && setBulkEditOpen(false)}>
        <DialogContent className="border border-border/80 shadow-2xl rounded-2xl sm:max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-foreground flex items-center gap-2">
              <Edit2 className="size-5 text-primary" />
              <span>
                {pick(
                  `تعديل جماعي للأصناف (${selectedProductIds.length} صنف)`,
                  `Bulk Edit Products (${selectedProductIds.length} items)`
                )}
              </span>
            </DialogTitle>
          </DialogHeader>

          <p className="text-xs text-muted-foreground">
            {pick(
              "الحقول التي تتركها على «لا تغيير» أو فارغة لن تتأثر. سيتم تطبيق الحقول المعدلة فقط على كافة الأصناف المحددة.",
              "Fields left as 'No Change' or blank will remain untouched. Only modified fields will be applied."
            )}
          </p>

          <div className="space-y-4 py-2 text-xs">
            {/* Quick Select by SKU Prefix (e.g. WAZ) */}
            <div className="rounded-xl border border-primary/25 bg-primary/5 p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="font-bold text-foreground">
                  🔍 {pick("تحديد سريع ببادئة الكود (SKU Prefix)", "Quick Select by SKU Prefix")}
                </label>
                <div className="flex items-center gap-1.5">
                  {["WAZ", "BRN", "RAW"].map((pfx) => (
                    <button
                      key={pfx}
                      type="button"
                      onClick={() => handleSelectBySkuPrefix(pfx)}
                      className="px-2 py-0.5 rounded-md border border-primary/30 bg-background hover:bg-primary hover:text-primary-foreground font-mono text-[11px] font-bold transition-colors cursor-pointer"
                    >
                      {pfx}*
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={bulkSkuPrefix}
                  onChange={(e) => setBulkSkuPrefix(e.target.value)}
                  placeholder={pick("مثال: WAZ أو BRN", "e.g. WAZ or BRN")}
                  className="flex-1 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-mono font-semibold uppercase"
                />
                <Btn
                  type="button"
                  variant="outline"
                  onClick={() => handleSelectBySkuPrefix()}
                  className="text-xs font-bold shrink-0 cursor-pointer"
                >
                  {pick("تحديد المطابق", "Select Matching")}
                </Btn>
              </div>
            </div>

            {/* Category, Group & Branch */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-bold mb-1">{pick("التصنيف", "Category")}</label>
                <select
                  value={bulkCategory}
                  onChange={(e) => setBulkCategory(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs font-semibold"
                >
                  <option value="__no_change__">{pick("— لا تغيير —", "— No Change —")}</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {pick(c.name.ar, c.name.en)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold mb-1">{pick("المجموعة (Group)", "Group")}</label>
                <input
                  type="text"
                  value={bulkGroup}
                  onChange={(e) => setBulkGroup(e.target.value)}
                  placeholder={pick("اتركه فارغاً لعدم التغيير", "Leave blank for no change")}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs font-semibold"
                />
              </div>
              <div ref={bulkBranchDropdownRef} className="relative">
                <label className="block font-bold mb-1">{pick("الفرع / النطاق", "Branch / Scope")}</label>
                <button
                  type="button"
                  onClick={() => setBulkBranchMenuOpen((o) => !o)}
                  className="w-full flex items-center justify-between gap-2 rounded-lg border border-border bg-background px-3 py-2 text-xs font-semibold text-foreground hover:border-primary/60 transition-colors"
                >
                  <span className="truncate">
                    {bulkBranchMode === "no_change"
                      ? pick("— لا تغيير —", "— No Change —")
                      : bulkBranchMode === "all"
                        ? pick("🌐 كل الفروع", "🌐 All Branches")
                        : bulkBranchIds.length === 0
                          ? pick("— لا تغيير —", "— No Change —")
                          : (() => {
                              const firstBranch = branches.find((b) => b.id === bulkBranchIds[0]);
                              const firstLabel = firstBranch
                                ? pick(firstBranch.name.ar, firstBranch.name.en)
                                    .split(/[—–-]/)[0]!
                                    .trim()
                                    .split(/\s+/)
                                    .slice(0, 2)
                                    .join(" ")
                                : bulkBranchIds[0];
                              return bulkBranchIds.length === 1
                                ? firstLabel
                                : `${firstLabel} (+${bulkBranchIds.length - 1})`;
                            })()}
                  </span>
                  <ChevronDown className="size-3.5 shrink-0 opacity-70" />
                </button>

                {bulkBranchMenuOpen && (
                  <div className="absolute z-50 mt-1 start-0 w-full min-w-[240px] rounded-lg border border-border bg-popover text-popover-foreground shadow-xl p-2 space-y-1.5">
                    <div className="relative">
                      <Search className="size-3.5 text-muted-foreground absolute start-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={bulkBranchSearch}
                        onChange={(e) => setBulkBranchSearch(e.target.value)}
                        placeholder={pick("بحث في الفروع...", "Search branches...")}
                        className="w-full rounded-md border border-input bg-background ps-7 pe-2 py-1 text-[11px] outline-none focus:ring-1 focus:ring-primary"
                      />
                    </div>

                    <div className="space-y-0.5 border-b border-border/60 pb-1">
                      <label className="flex items-center gap-2 rounded-md px-2 py-1 text-[11px] font-semibold cursor-pointer hover:bg-muted/70">
                        <input
                          type="checkbox"
                          checked={bulkBranchMode === "no_change"}
                          onChange={() => {
                            setBulkBranchMode("no_change");
                            setBulkBranchIds([]);
                          }}
                          className="rounded border-input accent-primary"
                        />
                        <span>{pick("— لا تغيير —", "— No Change —")}</span>
                      </label>
                      <label className="flex items-center gap-2 rounded-md px-2 py-1 text-[11px] font-bold cursor-pointer hover:bg-muted/70">
                        <input
                          type="checkbox"
                          checked={bulkBranchMode === "all"}
                          onChange={() => {
                            setBulkBranchMode("all");
                            setBulkBranchIds([]);
                          }}
                          className="rounded border-input accent-primary"
                        />
                        <span>{pick("🌐 كل الفروع", "🌐 All Branches")}</span>
                      </label>
                    </div>

                    <div className="max-h-48 overflow-y-auto space-y-0.5 pe-0.5">
                      {branches
                        .filter((b) => {
                          const q = bulkBranchSearch.trim().toLowerCase();
                          if (!q) return true;
                          return (
                            b.name.ar.toLowerCase().includes(q) ||
                            b.name.en.toLowerCase().includes(q) ||
                            (b.code || "").toLowerCase().includes(q)
                          );
                        })
                        .map((b) => {
                          const checked = bulkBranchMode === "specific" && bulkBranchIds.includes(b.id);
                          return (
                            <label
                              key={b.id}
                              className={cn(
                                "flex items-center gap-2 rounded-md px-2 py-1 text-[11px] cursor-pointer transition-colors",
                                checked
                                  ? "bg-primary/10 text-primary font-semibold"
                                  : "hover:bg-muted/60 text-foreground"
                              )}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => {
                                  const nextIds = checked
                                    ? bulkBranchIds.filter((id) => id !== b.id)
                                    : [...bulkBranchIds, b.id];
                                  setBulkBranchIds(nextIds);
                                  setBulkBranchMode(nextIds.length > 0 ? "specific" : "no_change");
                                }}
                                className="rounded border-input accent-primary shrink-0"
                              />
                              <span className="truncate">
                                📍 {pick(b.name.ar, b.name.en)}{" "}
                                {b.isWazeerOwned ? "" : pick("(فرنشايز)", "(Franchise)")}
                              </span>
                            </label>
                          );
                        })}
                    </div>

                    <div className="flex items-center justify-between pt-1 border-t border-border/60">
                      <span className="text-[10px] text-muted-foreground font-medium">
                        {bulkBranchMode === "no_change"
                          ? pick("لا تغيير", "No change")
                          : bulkBranchMode === "all"
                            ? pick("كل الفروع", "All branches")
                            : pick(`المحدد: ${bulkBranchIds.length}`, `Selected: ${bulkBranchIds.length}`)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setBulkBranchMenuOpen(false)}
                        className="rounded-md bg-primary text-primary-foreground px-2.5 py-0.5 text-[11px] font-bold hover:opacity-90"
                      >
                        {pick("تم", "Done")}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Selling Price & Cost Price */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-border/70 bg-secondary/30 p-3">
              <div className="space-y-2">
                <label className="block font-bold">{pick("سعر البيع", "Selling Price")}</label>
                <select
                  value={bulkPriceMode}
                  onChange={(e) => setBulkPriceMode(e.target.value as any)}
                  className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-semibold"
                >
                  <option value="none">{pick("— لا تغيير —", "— No Change —")}</option>
                  <option value="set">{pick("تعيين سعر ثابت (ج.م)", "Set Fixed Price (EGP)")}</option>
                  <option value="increase_pct">{pick("زيادة بنسبة (%)", "Increase by (%)")}</option>
                  <option value="decrease_pct">{pick("تخفيض بنسبة (%)", "Decrease by (%)")}</option>
                </select>
                {bulkPriceMode !== "none" && (
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={bulkPriceValue}
                    onChange={(e) => setBulkPriceValue(e.target.value)}
                    placeholder={bulkPriceMode === "set" ? "0.00" : "10%"}
                    className="w-full rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-mono font-bold"
                  />
                )}
              </div>

              <div className="space-y-2">
                <label className="block font-bold">{pick("سعر التكلفة (ج.م)", "Cost Price (EGP)")}</label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={bulkCostValue}
                  onChange={(e) => setBulkCostValue(e.target.value)}
                  placeholder={pick("اتركه فارغاً لعدم التغيير", "Leave blank for no change")}
                  className="w-full rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-mono font-bold"
                />
                <label className="block font-bold pt-1">{pick("عرض في POS", "Show on POS")}</label>
                <select
                  value={bulkShowOnPos}
                  onChange={(e) => setBulkShowOnPos(e.target.value as any)}
                  className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-semibold"
                >
                  <option value="__no_change__">{pick("— لا تغيير —", "— No Change —")}</option>
                  <option value="true">{pick("مفعّل (عرض في الكاشير)", "Enabled (Show on POS)")}</option>
                  <option value="false">{pick("مخفي (إخفاء من الكاشير)", "Hidden (Hide from POS)")}</option>
                </select>
              </div>
            </div>

            {/* VIP Client Pricing Bulk Editor */}
            <div className="rounded-xl border border-amber-500/30 bg-amber-50/50 dark:bg-amber-950/20 p-3 space-y-2.5">
              <div className="font-bold text-amber-800 dark:text-amber-300">
                ⭐ {pick("سعر العميل المميز (VIP) جماعي", "Bulk VIP Client Pricing")}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <select
                  value={bulkVipMode}
                  onChange={(e) => setBulkVipMode(e.target.value as any)}
                  className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-semibold"
                >
                  <option value="none">{pick("— لا تغيير —", "— No Change —")}</option>
                  <option value="set">{pick("تعيين سعر VIP ثابت (ج.م)", "Set Fixed VIP Price (EGP)")}</option>
                  <option value="discount_pct">{pick("خصم VIP بنسبة (%) من البيع", "VIP Discount (%) off Selling Price")}</option>
                  <option value="clear">{pick("إزالة سعر VIP من المحدد", "Remove VIP Price")}</option>
                </select>
                {(bulkVipMode === "set" || bulkVipMode === "discount_pct") && (
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={bulkVipValue}
                    onChange={(e) => setBulkVipValue(e.target.value)}
                    placeholder={bulkVipMode === "set" ? pick("سعر VIP (ج.م)", "VIP Price (EGP)") : pick("نسبة الخصم %", "Discount %")}
                    className="w-full rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-mono font-bold"
                  />
                )}
              </div>
              {(bulkVipMode === "set" || bulkVipMode === "discount_pct") && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold mb-1">
                      {pick("العميل المستحق لـ VIP", "VIP Eligible Client")}
                    </label>
                    <select
                      value={bulkVipClient}
                      onChange={(e) => setBulkVipClient(e.target.value)}
                      className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-semibold"
                    >
                      <option value="ALL_VIP">{pick("⭐ جميع عملاء VIP", "⭐ All VIP Clients")}</option>
                      {allClientOptions.map((c) => (
                        <option key={c.id} value={c.id}>
                          {pick(c.name, c.nameEn || c.name)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold mb-1">
                      {pick("صالح حتى (اختياري)", "Valid Until (Optional)")}
                    </label>
                    <input
                      type="date"
                      value={bulkVipValidUntil}
                      onChange={(e) => setBulkVipValidUntil(e.target.value)}
                      className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-mono"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="mt-4 flex items-center justify-end gap-2 pt-3 border-t border-border/70">
            <Btn variant="outline" onClick={() => setBulkEditOpen(false)} disabled={bulkApplying}>
              {t("cancel")}
            </Btn>
            <Btn variant="solid" onClick={handleApplyBulkEdit} disabled={bulkApplying}>
              {bulkApplying
                ? pick("جاري التطبيق...", "Applying...")
                : pick(`تطبيق على ${selectedProductIds.length} صنف`, `Apply to ${selectedProductIds.length} Products`)}
            </Btn>
          </div>
        </DialogContent>
      </Dialog>

      {/* Quick VIP Price & Clients Dialog */}
      <Dialog open={Boolean(vipModalProduct)} onOpenChange={(open) => !open && setVipModalProduct(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-black">
              <Star className="size-4 text-amber-500 fill-amber-500" />
              <span>
                {pick("أسعار VIP والعملاء المخصصين", "VIP Price & Clients")}
              </span>
            </DialogTitle>
          </DialogHeader>

          {vipModalProduct && (
            <div className="space-y-4 text-xs">
              <div className="rounded-xl bg-muted/50 border border-border/70 px-3 py-2 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-black text-foreground truncate">
                    {pick(vipModalProduct.name.ar, vipModalProduct.name.en)}
                  </div>
                  <div className="text-[10px] font-mono text-muted-foreground">
                    {vipModalProduct.sku}
                  </div>
                </div>
                <span className="font-mono font-bold text-muted-foreground shrink-0">
                  {pick("السعر العادي:", "Normal:")} {money(vipModalProduct.sellingPrice)}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">
                    {pick("سعر VIP افتراضي (ج.م)", "Default VIP Price (EGP)")}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={quickVipPrice}
                    onChange={(e) => setQuickVipPrice(e.target.value)}
                    placeholder={pick("مثال: 50", "e.g. 50")}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">
                    {pick("ساري حتى تاريخ (اختياري)", "Valid Until (Optional)")}
                  </label>
                  <input
                    type="date"
                    value={quickVipValidUntil}
                    onChange={(e) => setQuickVipValidUntil(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono"
                  />
                </div>
              </div>

              {/* Add Client-Specific VIP Price */}
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 space-y-2.5">
                <div className="font-black text-amber-800 dark:text-amber-200">
                  {pick("إضافة سعر مخصص لعميل", "Add Client-Specific Price")}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={quickVipNewClient}
                    onChange={(e) => setQuickVipNewClient(e.target.value)}
                    className="flex-1 min-w-[160px] rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-semibold"
                  >
                    <option value="">{pick("اختر العميل...", "Select client...")}</option>
                    {allClientOptions.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={quickVipNewPrice}
                    onChange={(e) => setQuickVipNewPrice(e.target.value)}
                    placeholder={pick("السعر", "Price")}
                    className="w-24 rounded-lg border border-border bg-background px-2.5 py-1.5 font-mono font-bold"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const key = quickVipNewClient.trim();
                      if (!key) return;
                      setQuickVipEntries((prev) => {
                        const filtered = prev.filter((x) => x.clientKey !== key);
                        return [...filtered, { clientKey: key, price: quickVipNewPrice }];
                      });
                      setQuickVipNewClient("");
                    }}
                    className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white font-black text-xs inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="size-3.5" />
                    {pick("إضافة", "Add")}
                  </button>
                </div>

                {/* Existing Client Price List (resolved to real client names) */}
                {quickVipEntries.length > 0 ? (
                  <div className="rounded-xl border border-border bg-background overflow-hidden">
                    <div className="max-h-52 overflow-y-auto">
                      <table className="w-full text-xs">
                        <thead className="bg-muted/50 text-muted-foreground border-b border-border sticky top-0">
                          <tr>
                            <th className="p-2 text-center w-8">#</th>
                            <th className="p-2 text-start">{pick("اسم العميل", "Client Name")}</th>
                            <th className="p-2 text-center w-28">{pick("سعر VIP (ج.م)", "VIP Price")}</th>
                            <th className="p-2 text-center w-12">{pick("حذف", "Del")}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border/50">
                          {quickVipEntries.map((row, idx) => {
                            const keyLow = String(row.clientKey || "").trim().toLowerCase();
                            const matchedClient = allClientOptions.find(
                              (c) =>
                                String(c.id || "").trim().toLowerCase() === keyLow ||
                                String(c.name || "").trim().toLowerCase() === keyLow ||
                                (c.nameEn && String(c.nameEn).trim().toLowerCase() === keyLow)
                            );
                            const displayName = matchedClient
                              ? pick(matchedClient.name, matchedClient.nameEn || matchedClient.name)
                              : row.clientKey;
                            return (
                              <tr key={`${row.clientKey}-${idx}`} className="hover:bg-muted/30">
                                <td className="p-2 text-center font-mono text-muted-foreground">
                                  {idx + 1}
                                </td>
                                <td className="p-2 font-bold text-foreground">
                                  {displayName}
                                </td>
                                <td className="p-2 text-center">
                                  <input
                                    type="number"
                                    min="0"
                                    step="any"
                                    value={row.price}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      setQuickVipEntries((prev) =>
                                        prev.map((x, i) => (i === idx ? { ...x, price: val } : x))
                                      );
                                    }}
                                    className="w-24 rounded-lg border border-border bg-background px-2 py-1 font-mono font-bold text-center"
                                  />
                                </td>
                                <td className="p-2 text-center">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setQuickVipEntries((prev) => prev.filter((_, i) => i !== idx))
                                    }
                                    className="p-1 text-rose-600 hover:bg-rose-500/10 rounded cursor-pointer"
                                  >
                                    <Trash2 className="size-3.5" />
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-border bg-background/60 p-3 text-center text-[11px] text-muted-foreground">
                    {pick(
                      "لا توجد أسعار مخصصة لعملاء بعد — اختر عميلاً وأضف سعره بالأعلى",
                      "No client-specific prices yet — select a client and add a price above"
                    )}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-border/70">
                <button
                  type="button"
                  onClick={() => {
                    setQuickVipPrice("");
                    setQuickVipEntries([]);
                    setQuickVipValidUntil("");
                  }}
                  className="text-xs font-bold text-rose-600 hover:underline cursor-pointer"
                >
                  {pick("مسح كل أسعار VIP", "Clear all VIP prices")}
                </button>
                <div className="flex items-center gap-2">
                  <Btn
                    variant="outline"
                    onClick={() => setVipModalProduct(null)}
                    disabled={quickVipSaving}
                  >
                    {t("cancel")}
                  </Btn>
                  <Btn
                    variant="solid"
                    onClick={() => void handleSaveQuickVip()}
                    disabled={quickVipSaving}
                  >
                    {quickVipSaving ? pick("جاري الحفظ...", "Saving...") : pick("حفظ أسعار VIP", "Save VIP Prices")}
                  </Btn>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <PriceExcelImportModal
        open={priceImportModalOpen}
        initialMode={priceImportMode}
        products={products}
        clients={allClientOptions}
        onClose={() => setPriceImportModalOpen(false)}
        onUpdateProduct={onUpdateProduct}
      />
    </div>
  );
}
