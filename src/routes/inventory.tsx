import { useState, useMemo } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  Package,
  Tag,
  Building2,
  Scale,
  ChefHat,
  AlertTriangle,
  RotateCcw,
  Sparkles,
  Layers,
  ArrowUpRight,
  FileSpreadsheet,
  Store,
  ArrowLeftRight,
  ClipboardCheck,
  Flame,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { PageHeader, KpiCard, Btn } from "@/components/kit";
import { cn } from "@/lib/utils";
import { useInventoryStore } from "@/lib/inventory-store";
import { ProductsTab } from "@/components/inventory/ProductsTab";
import { CategoriesTab } from "@/components/inventory/CategoriesTab";
import { WarehousesTab } from "@/components/inventory/WarehousesTab";
import { BranchesTab } from "@/components/inventory/BranchesTab";
import { UnitsTab } from "@/components/inventory/UnitsTab";
import { BomTab } from "@/components/inventory/BomTab";
import { StockMovementsTab } from "@/components/inventory/StockMovementsTab";
import { StocktakingTab } from "@/components/inventory/StocktakingTab";
import { BranchReplenishmentTab } from "@/components/inventory/BranchReplenishmentTab";
import { WastageTab } from "@/components/inventory/WastageTab";
import { BranchInventoryPanel } from "@/components/branch/BranchInventoryPanel";
import { useBranchInventoryStore } from "@/lib/branch-inventory-store";
import {
  InventoryImportModal,
  type InventoryImportTarget,
} from "@/components/inventory/InventoryImportModal";

export const Route = createFileRoute("/inventory")({
  head: () => ({
    meta: [
      { title: "Inventory & Manufacturing (BOM) — Wazeer El-Helw ERP" },
      {
        name: "description",
        content:
          "Manage confectionery products, categories, branches & warehouses, units of measure, and BOM manufacturing recipes.",
      },
      {
        property: "og:title",
        content: "Inventory & Manufacturing (BOM) — Wazeer El-Helw ERP",
      },
      {
        property: "og:description",
        content:
          "End-to-end inventory control, branch facilities, units, and sweet confectionery recipes.",
      },
    ],
  }),
  component: InventoryPage,
});

type InventorySubTab = "products" | "categories" | "warehouses" | "branches" | "units" | "bom" | "stock_movements" | "stocktaking" | "replenishment" | "branch_approvals" | "wastage";

function InventoryPage() {
  const { t, pick, money, n, dir } = useI18n();
  const { requests: branchApprovalRequests } = useBranchInventoryStore();
  const pendingBranchApprovals = branchApprovalRequests.filter(
    (r) => r.status === "pending_approval"
  ).length;
  const [activeTab, setActiveTab] = useState<InventorySubTab>(() => {
    if (typeof window !== "undefined") {
      const p = new URLSearchParams(window.location.search).get("tab");
      if (
        p === "stock_movements" ||
        p === "movements" ||
        p === "stocktaking" ||
        p === "replenishment" ||
        p === "branch_approvals" ||
        p === "wastage" ||
        p === "products" ||
        p === "categories" ||
        p === "warehouses" ||
        p === "branches" ||
        p === "units" ||
        p === "bom"
      ) {
        return p === "movements" ? "stock_movements" : (p as InventorySubTab);
      }
    }
    return "products";
  });

  const handleTabChange = (tabId: InventorySubTab) => {
    setActiveTab(tabId);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("tab", tabId);
      window.history.replaceState({}, "", url.toString());
    }
  };

  const {
    products,
    categories,
    warehouses,
    branches,
    units,
    boms,
    stockMoves,
    recordStockMove,
    refreshStockMoves,
    addProduct,
    updateProduct,
    deleteProduct,
    importProducts,
    addCategory,
    updateCategory,
    deleteCategory,
    importCategories,
    addWarehouse,
    updateWarehouse,
    deleteWarehouse,
    importWarehouses,
    addUnit,
    updateUnit,
    deleteUnit,
    importUnits,
    addBom,
    updateBom,
    deleteBom,
    importBoms,
    resetToSeed,
  } = useInventoryStore();

  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [importTarget, setImportTarget] = useState<InventoryImportTarget>("products");
  const [importInitialMode, setImportInitialMode] = useState<"preset" | "excel">("preset");

  const handleOpenImport = (target: InventoryImportTarget, mode: "preset" | "excel" = "preset") => {
    setImportTarget(target);
    setImportInitialMode(mode);
    setIsImportModalOpen(true);
  };

  // Inventory KPI calculations
  const totalValuation = useMemo(() => {
    return products.reduce((sum, p) => sum + p.qty * p.costPrice, 0);
  }, [products]);

  const finishedProductsCount = useMemo(() => {
    return products.filter((p) => !p.isRawMaterial).length;
  }, [products]);

  const rawMaterialsCount = useMemo(() => {
    return products.filter((p) => p.isRawMaterial).length;
  }, [products]);

  const lowStockItems = useMemo(() => {
    return products.filter((p) => p.qty < p.minStock);
  }, [products]);

  // Tab definitions
  const tabs: {
    id: InventorySubTab;
    label: { ar: string; en: string };
    icon: any;
    badge?: number;
  }[] = [
    {
      id: "products",
      label: { ar: "المنتجات والأصناف", en: "Products & Stock" },
      icon: Package,
      badge: products.length,
    },
    {
      id: "stock_movements",
      label: { ar: "حركات المخزون", en: "Stock Movements" },
      icon: ArrowLeftRight,
    },
    {
      id: "stocktaking",
      label: { ar: "جرد الفروع", en: "Branch Stocktake" },
      icon: ClipboardCheck,
    },
    {
      id: "branch_approvals",
      label: { ar: "موافقات مخزون الفروع", en: "Branch Stock Approvals" },
      icon: ClipboardCheck,
      ...(pendingBranchApprovals > 0 ? { badge: pendingBranchApprovals } : {}),
    },
    {
      id: "replenishment",
      label: { ar: "طلبات الفروع والتحويلات", en: "Branch Replenishment" },
      icon: ArrowLeftRight,
    },
    {
      id: "wastage",
      label: { ar: "الهالك والتالف", en: "Wastage & Spoilage" },
      icon: Flame,
    },
    {
      id: "warehouses",
      label: { ar: "المستودعات", en: "Warehouses" },
      icon: Building2,
      badge: warehouses.length,
    },
    {
      id: "branches",
      label: { ar: "الفروع والملكيات", en: "Branches" },
      icon: Store,
      badge: branches.length,
    },
    {
      id: "categories",
      label: { ar: "التصنيفات", en: "Categories" },
      icon: Tag,
      badge: categories.length,
    },
    {
      id: "units",
      label: { ar: "وحدات القياس", en: "Units" },
      icon: Scale,
      badge: units.length,
    },
    {
      id: "bom",
      label: { ar: "الوصفات (BOM)", en: "Recipes (BOM)" },
      icon: ChefHat,
      badge: boms.length,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <PageHeader
          title={pick({
            ar: "إدارة المخزون والتصنيع (BOM)",
            en: "Inventory & Production (BOM)",
          })}
          subtitle={pick({
            ar: "المنتجات، حركات المخزون، المستودعات، وحدات القياس، وشجرة مكونات الحلويات",
            en: "Products, stock movements, facilities, units of measure, and sweet confectionery recipes",
          })}
        />

        <div className="flex items-center gap-2 flex-wrap self-start sm:self-auto">
          {/* Quick Tab Jump to Stock Movements */}
          <Btn
            variant={activeTab === "stock_movements" ? "solid" : "outline"}
            size="sm"
            onClick={() => handleTabChange("stock_movements")}
            className={cn(
              "gap-1.5 text-xs font-bold shadow-xs cursor-pointer",
              activeTab === "stock_movements"
                ? "bg-primary text-primary-foreground"
                : "border-primary/40 text-primary hover:bg-primary/10"
            )}
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            <span>{pick({ ar: "حركات المخزون", en: "Stock Movements" })}</span>
          </Btn>

          {activeTab !== "branches" && activeTab !== "stock_movements" && activeTab !== "stocktaking" && activeTab !== "branch_approvals" && (
            <Btn
              variant="outline"
              size="sm"
              onClick={() => handleOpenImport(activeTab as InventoryImportTarget)}
              className="gap-1.5 text-xs font-bold border-primary/30 text-primary hover:bg-primary/10 shadow-xs cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              <span>
                {pick(
                  "استيراد من قالب جاهز / Excel",
                  "Import from Ready Template / Excel"
                )}
              </span>
            </Btn>
          )}

          <Btn
            variant="outline"
            size="sm"
            onClick={resetToSeed}
            className="gap-1.5 text-xs text-muted-foreground hover:text-foreground"
            title={pick({
              ar: "مزامنة وتحديث البيانات من قاعدة البيانات المباشرة",
              en: "Sync live data from database",
            })}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{pick({ ar: "تحديث قاعدة البيانات", en: "Sync Database" })}</span>
          </Btn>
        </div>
      </div>

      {/* Global Inventory KPIs (matching pastel gradient + corner wave UI/UX) */}
      <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-6">
        {[
          {
            key: "valuation",
            title: pick({ ar: "قيمة المخزون (بالتكلفة)", en: "Total Stock Valuation" }),
            value: money(totalValuation),
            sub: `${n(products.reduce((sum, p) => sum + p.qty, 0))} ${pick({ ar: "قطعة / وحدة", en: "total units" })}`,
            cardCls:
              "border-emerald-200/90 dark:border-emerald-800/60 bg-gradient-to-br from-emerald-50/90 via-white to-emerald-100/70 dark:from-emerald-950/30 dark:via-card dark:to-emerald-900/20",
            titleCls: "text-emerald-700 dark:text-emerald-300",
            iconBoxCls: "bg-emerald-100/90 text-emerald-600 dark:bg-emerald-900/40 dark:text-emerald-300",
            waveColor: "#34d399",
            IconComp: Layers,
          },
          {
            key: "movements",
            title: pick({ ar: "حركات المخزون", en: "Stock Movements" }),
            value: n(stockMoves.length),
            sub: pick({ ar: "انقر لفتح السجل", en: "Open movement ledger" }),
            cardCls: cn(
              "border-blue-200/90 dark:border-blue-800/60 bg-gradient-to-br from-blue-50/90 via-white to-blue-100/70 dark:from-blue-950/30 dark:via-card dark:to-blue-900/20 cursor-pointer",
              activeTab === "stock_movements" && "ring-2 ring-blue-500/35"
            ),
            titleCls: "text-blue-700 dark:text-blue-300",
            iconBoxCls: "bg-blue-100/90 text-blue-600 dark:bg-blue-900/40 dark:text-blue-300",
            waveColor: "#60a5fa",
            IconComp: ArrowLeftRight,
            onClick: () => handleTabChange("stock_movements"),
          },
          {
            key: "branch_products",
            title: pick({ ar: "منتجات الفروع", en: "Branch Products" }),
            value: n(finishedProductsCount),
            sub: pick({ ar: "أصناف جاهزة للبيع", en: "Ready for retail sale" }),
            cardCls:
              "border-purple-200/90 dark:border-purple-800/60 bg-gradient-to-br from-purple-50/90 via-white to-purple-100/70 dark:from-purple-950/30 dark:via-card dark:to-purple-900/20",
            titleCls: "text-purple-700 dark:text-purple-300",
            iconBoxCls: "bg-purple-100/90 text-purple-600 dark:bg-purple-900/40 dark:text-purple-300",
            waveColor: "#a855f7",
            IconComp: Store,
          },
          {
            key: "factory_products",
            title: pick({ ar: "منتجات المصنع", en: "Factory Products" }),
            value: n(rawMaterialsCount),
            sub: pick({ ar: "خامات وتصنيع", en: "Factory & kitchen" }),
            cardCls:
              "border-amber-200/90 dark:border-amber-800/60 bg-gradient-to-br from-amber-50/90 via-white to-amber-100/70 dark:from-amber-950/30 dark:via-card dark:to-amber-900/20",
            titleCls: "text-amber-700 dark:text-amber-300",
            iconBoxCls: "bg-amber-100/90 text-amber-600 dark:bg-amber-900/40 dark:text-amber-300",
            waveColor: "#fbbf24",
            IconComp: Package,
          },
          {
            key: "low_stock",
            title: pick({ ar: "نواقص المخزون", en: "Low Stock Items" }),
            value: n(lowStockItems.length),
            sub:
              lowStockItems.length > 0
                ? pick({ ar: "تحت الحد الأدنى", en: "below threshold" })
                : pick({ ar: "جميع الأرصدة كافية", en: "all stocks healthy" }),
            cardCls:
              "border-rose-200/90 dark:border-rose-800/60 bg-gradient-to-br from-rose-50/90 via-white to-rose-100/70 dark:from-rose-950/30 dark:via-card dark:to-rose-900/20",
            titleCls: "text-rose-700 dark:text-rose-300",
            iconBoxCls: "bg-rose-100/90 text-rose-600 dark:bg-rose-900/40 dark:text-rose-300",
            waveColor: "#fb7185",
            IconComp: AlertTriangle,
          },
          {
            key: "boms",
            title: pick({ ar: "وصفات التصنيع (BOM)", en: "Active BOM Recipes" }),
            value: n(boms.length),
            sub: `${n(warehouses.length)} ${pick({ ar: "فروع ومطابخ", en: "facilities" })}`,
            cardCls:
              "border-indigo-200/90 dark:border-indigo-800/60 bg-gradient-to-br from-indigo-50/90 via-white to-indigo-100/70 dark:from-indigo-950/30 dark:via-card dark:to-indigo-900/20",
            titleCls: "text-indigo-700 dark:text-indigo-300",
            iconBoxCls: "bg-indigo-100/90 text-indigo-600 dark:bg-indigo-900/40 dark:text-indigo-300",
            waveColor: "#818cf8",
            IconComp: ChefHat,
          },
        ].map((card) => {
          const IconComp = card.IconComp;
          const Tag = card.onClick ? "button" : "div";
          return (
            <Tag
              key={card.key}
              {...(card.onClick ? { type: "button" as const, onClick: card.onClick } : {})}
              className={cn(
                "relative overflow-hidden rounded-2xl border p-3.5 shadow-xs transition-all hover:shadow-sm text-start flex flex-col justify-between",
                card.cardCls
              )}
            >
              <div className="flex items-start justify-between gap-2 relative z-10">
                <div className="min-w-0">
                  <span className={cn("text-[11px] font-black block truncate", card.titleCls)}>
                    {card.title}
                  </span>
                  <div className="mt-1 text-lg sm:text-xl font-mono font-black text-foreground truncate">
                    {card.value}
                  </div>
                </div>
                <div className={cn("w-8 h-8 rounded-xl flex items-center justify-center shrink-0", card.iconBoxCls)}>
                  <IconComp className="w-4 h-4" />
                </div>
              </div>
              <span className="mt-1.5 text-[10px] font-semibold text-muted-foreground block truncate relative z-10">
                {card.sub}
              </span>
              <svg
                viewBox="0 0 120 48"
                fill="none"
                aria-hidden="true"
                className="pointer-events-none absolute bottom-0 end-0 w-20 h-9 opacity-70"
              >
                <path
                  d="M0 48 C 35 44, 52 20, 82 18 C 102 16, 112 6, 120 0 L 120 48 Z"
                  fill={card.waveColor}
                  fillOpacity="0.35"
                />
              </svg>
            </Tag>
          );
        })}
      </div>

      {/* Sub-module Tabs Strip - Single Clean Row (No 2nd Line) */}
      <div className="surface-panel rounded-2xl p-1.5 shadow-sm border border-border/60 overflow-hidden">
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar whitespace-nowrap">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            const isStockMove = tab.id === "stock_movements";
            return (
              <button
                key={tab.id}
                onClick={() => handleTabChange(tab.id)}
                className={cn(
                  "flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all duration-200 cursor-pointer shrink-0 whitespace-nowrap",
                  isActive
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : isStockMove
                    ? "text-primary hover:bg-primary/10 border border-primary/30"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted/70"
                )}
              >
                <tab.icon className={cn("w-3.5 h-3.5 shrink-0", isStockMove && !isActive && "text-primary")} />
                <span>{pick(tab.label)}</span>
                {tab.badge !== undefined && (
                  <span
                    className={cn(
                      "px-1.5 py-0.2 text-[10px] rounded-full font-mono font-medium",
                      isActive
                        ? "bg-primary-foreground/20 text-primary-foreground"
                        : isStockMove
                        ? "bg-primary/15 text-primary"
                        : "bg-muted text-muted-foreground"
                    )}
                  >
                    {n(tab.badge)}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab Content Display */}
      <div>
        {activeTab === "products" && (
          <ProductsTab
            products={products}
            categories={categories}
            warehouses={warehouses}
            branches={branches}
            units={units}
            boms={boms}
            onAddProduct={addProduct}
            onUpdateProduct={updateProduct}
            onDeleteProduct={deleteProduct}
            onAddBom={addBom}
            onUpdateBom={updateBom}
            onOpenImport={(mode?: "preset" | "excel") => handleOpenImport("products", mode || "preset")}
          />
        )}

        {activeTab === "categories" && (
          <CategoriesTab
            categories={categories}
            products={products}
            onAddCategory={addCategory}
            onUpdateCategory={updateCategory}
            onDeleteCategory={deleteCategory}
            onOpenImport={() => handleOpenImport("categories")}
          />
        )}

        {activeTab === "warehouses" && (
          <WarehousesTab
            warehouses={warehouses}
            products={products}
            onAddWarehouse={addWarehouse}
            onUpdateWarehouse={updateWarehouse}
            onDeleteWarehouse={deleteWarehouse}
            onOpenImport={() => handleOpenImport("warehouses")}
          />
        )}

        {activeTab === "branches" && (
          <BranchesTab
            branches={branches}
            onRefresh={resetToSeed}
          />
        )}

        {activeTab === "units" && (
          <UnitsTab
            units={units}
            products={products}
            onAddUnit={addUnit}
            onUpdateUnit={updateUnit}
            onDeleteUnit={deleteUnit}
            onOpenImport={() => handleOpenImport("units")}
          />
        )}

        {activeTab === "bom" && (
          <BomTab
            boms={boms}
            products={products}
            units={units}
            warehouses={warehouses}
            onAddBom={addBom}
            onUpdateBom={updateBom}
            onDeleteBom={deleteBom}
            onOpenImport={() => handleOpenImport("bom")}
          />
        )}

        {activeTab === "stock_movements" && (
          <StockMovementsTab
            movements={stockMoves}
            products={products}
            warehouses={warehouses}
            onRecordMove={recordStockMove}
            onRefresh={refreshStockMoves}
          />
        )}

        {activeTab === "stocktaking" && (
          <StocktakingTab
            products={products}
            warehouses={warehouses}
            onRecordMove={recordStockMove}
            onRefresh={refreshStockMoves}
          />
        )}

        {activeTab === "branch_approvals" && (
          <BranchInventoryPanel
            mode="central"
            branches={branches}
            products={products}
            categories={categories}
            warehouses={warehouses}
            onRecordMove={recordStockMove}
            onRefreshInventory={refreshStockMoves}
          />
        )}

        {activeTab === "replenishment" && (
          <BranchReplenishmentTab
            products={products}
            warehouses={warehouses}
            onRecordMove={recordStockMove}
            onRefresh={refreshStockMoves}
          />
        )}

        {activeTab === "wastage" && (
          <WastageTab
            products={products}
            warehouses={warehouses}
            onRecordMove={recordStockMove}
            onRefresh={refreshStockMoves}
          />
        )}
      </div>

      {/* Bulk Import from Ready-Made Templates / Excel Modal */}
      <InventoryImportModal
        open={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        initialTarget={importTarget}
        initialMode={importInitialMode}
        categories={categories}
        warehouses={warehouses}
        branches={branches}
        units={units}
        products={products}
        onImportProducts={importProducts}
        onImportCategories={importCategories}
        onImportWarehouses={importWarehouses}
        onImportUnits={importUnits}
        onImportBoms={importBoms}
      />
    </div>
  );
}
