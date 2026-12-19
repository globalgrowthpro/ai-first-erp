import { useState, useMemo, useEffect } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  Headphones,
  Plus,
  LayoutDashboard,
  MapPin,
  FileSpreadsheet,
  Store,
  ClipboardList,
  ShoppingCart,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { useAuthStore } from "@/lib/auth-store";
import { useInventoryStore } from "@/lib/inventory-store";
import { usePartnersStore } from "@/lib/partners-store";
import {
  useCallCenterStore,
  type CallCenterOrder,
  type CallCenterOrderStatus,
} from "@/lib/call-center-store";
import { Btn } from "@/components/kit";
import { CallCenterDashboardTab } from "@/components/call-center/CallCenterDashboardTab";
import { CallCenterOrderFormModal } from "@/components/call-center/CallCenterOrderFormModal";
import { CallCenterOrderDetailsModal } from "@/components/call-center/CallCenterOrderDetailsModal";
import { DeliveryZonesTab } from "@/components/call-center/DeliveryZonesTab";
import { CallCenterDailyClosingTab } from "@/components/call-center/CallCenterDailyClosingTab";
import { BranchCallCenterOrdersTab } from "@/components/call-center/BranchCallCenterOrdersTab";
import { toast } from "sonner";

export const Route = createFileRoute("/call-center")({
  head: () => ({
    meta: [
      { title: "Call Center — مركز الاتصال" },
      {
        name: "description",
        content:
          "Call Center order taking, delivery zones routing, live branch order tracking, and daily closing reports.",
      },
    ],
  }),
  component: CallCenterPage,
});

type CallCenterScreen =
  | "dashboard"
  | "new_order"
  | "order_details"
  | "zones"
  | "branch_queue"
  | "daily_closing";

function CallCenterPage() {
  const { pick, n } = useI18n();
  const { currentUser } = useAuthStore();
  const { branches, products, categories } = useInventoryStore();
  const { partners } = usePartnersStore();
  const {
    zones,
    orders,
    refresh,
    addZone,
    updateZone,
    deleteZone,
    createOrder,
    updateOrder,
    updateOrderStatus,
    markOrderCashed,
  } = useCallCenterStore();

  const [activeTab, setActiveTab] = useState<CallCenterScreen>("dashboard");
  const [selectedBranchFilter, setSelectedBranchFilter] = useState("all");

  // Active Order for Full-Page Create/Edit & Full-Page Details
  const [editingOrder, setEditingOrder] = useState<CallCenterOrder | null>(null);
  const [viewingOrderId, setViewingOrderId] = useState<string | null>(null);
  const [viewingInitialAction, setViewingInitialAction] = useState<"cancelled" | "returned" | null>(
    null
  );

  // Auto-refresh every 10s for live branch updates
  useEffect(() => {
    const id = setInterval(() => {
      void refresh();
    }, 10000);
    return () => clearInterval(id);
  }, [refresh]);

  const customers = useMemo(
    () => partners.filter((p) => p.type === "customer"),
    [partners]
  );

  const actorName = pick(currentUser.name.ar, currentUser.name.en);

  const viewingOrder = useMemo(() => {
    if (viewingOrderId) {
      return orders.find((o) => o.id === viewingOrderId) || orders[0] || null;
    }
    return orders[0] || null;
  }, [viewingOrderId, orders]);

  const newOrdersCount = useMemo(
    () => orders.filter((o) => o.status === "new").length,
    [orders]
  );

  const selectedBranchObj = useMemo(() => {
    const found = branches.find((b) => b.id === selectedBranchFilter);
    return found ? found.name : { ar: "جميع الفروع", en: "All Branches" };
  }, [branches, selectedBranchFilter]);

  const handleOpenNewOrder = () => {
    setEditingOrder(null);
    setActiveTab("new_order");
  };

  const handleOpenEditOrder = (order: CallCenterOrder) => {
    setEditingOrder(order);
    setActiveTab("new_order");
  };

  const handleOpenOrderDetails = (
    order: CallCenterOrder,
    initialAction: "cancelled" | "returned" | null = null
  ) => {
    setViewingOrderId(order.id);
    setViewingInitialAction(initialAction);
    setActiveTab("order_details");
  };

  const handleSubmitOrderForm = async (data: {
    isEdit: boolean;
    orderId?: string;
    payload: Omit<
      CallCenterOrder,
      "id" | "orderNumber" | "subtotal" | "discountAmount" | "totalAmount" | "isCashed" | "editHistory" | "createdAt" | "updatedAt"
    >;
  }) => {
    if (data.isEdit && data.orderId) {
      const updated = await updateOrder(data.orderId, data.payload, actorName);
      if (updated) {
        toast.success(
          pick(
            `تم تحديث الأوردر #${updated.orderNumber} وإشعار الفرع`,
            `Order #${updated.orderNumber} updated and branch notified`
          )
        );
        setViewingOrderId(updated.id);
        setEditingOrder(null);
        setActiveTab("order_details");
      }
    } else {
      const created = await createOrder(data.payload);
      toast.success(
        pick(
          `تم تسجيل الأوردر #${created.orderNumber} وإرساله إلى ${created.branchNameAr}`,
          `Order #${created.orderNumber} sent to ${created.branchNameEn}`
        )
      );
      setViewingOrderId(created.id);
      setActiveTab("order_details");
    }
  };

  const handleStatusChange = async (
    order: CallCenterOrder,
    status: CallCenterOrderStatus,
    reason?: string
  ) => {
    const updated = await updateOrderStatus(order.id, status, actorName, reason ? { reason } : undefined);
    if (updated) {
      toast.success(
        pick(
          `تم تحديث حالة الأوردر #${updated.orderNumber}`,
          `Updated status for order #${updated.orderNumber}`
        )
      );
    }
  };

  const handleMarkCashed = async (order: CallCenterOrder) => {
    const updated = await markOrderCashed(order.id, actorName);
    if (updated) {
      toast.success(
        pick(
          `تم تكييش وتحصيل الأوردر #${updated.orderNumber}`,
          `Order #${updated.orderNumber} marked as cashed`
        )
      );
    }
  };

  return (
    <div className="space-y-5 pb-10">
      {/* Top Page Header (Matching Reference Call Center Dashboard) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="size-11 rounded-2xl bg-indigo-600 text-white shadow-md flex items-center justify-center shrink-0">
            <Headphones className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-black text-foreground tracking-tight">
              {pick("مركز الاتصال (الكول سنتر)", "Call Center Hub")}
            </h1>
            <p className="text-xs text-muted-foreground">
              {pick(
                "إدارة واستقبال طلبات العملاء، مناطق التوصيل، شاشة متابعة الفروع، والتقفيل اليومي",
                "Customer order intake, delivery zones, live branch queue, and daily closing reports"
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Store className="w-3.5 h-3.5 absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
            <select
              value={selectedBranchFilter}
              onChange={(e) => setSelectedBranchFilter(e.target.value)}
              className="ps-8 pe-3 py-2 rounded-xl border border-border bg-card text-xs font-bold"
            >
              <option value="all">{pick("كل الفروع", "All Branches")}</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {pick(b.name.ar, b.name.en)}
                </option>
              ))}
            </select>
          </div>

          <Btn
            variant="solid"
            onClick={handleOpenNewOrder}
            className="gap-1.5 text-xs font-black px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white"
          >
            <Plus className="w-4 h-4" />
            {pick("تسجيل أوردر جديد", "New Order")}
          </Btn>
        </div>
      </div>

      {/* 6 Full-Page UI/UX Navigation Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {(
          [
            {
              id: "dashboard",
              icon: <LayoutDashboard className="w-4 h-4" />,
              label: pick("لوحة التحكم", "Dashboard"),
              badge: n(orders.length),
            },
            {
              id: "new_order",
              icon: <Plus className="w-4 h-4" />,
              label: editingOrder
                ? pick(`تعديل #${editingOrder.orderNumber}`, `Edit #${editingOrder.orderNumber}`)
                : pick("إنشاء أوردر جديد", "New Order"),
              badge: pick("طلب", "Form"),
            },
            {
              id: "order_details",
              icon: <ClipboardList className="w-4 h-4" />,
              label: pick("تفاصيل الأوردر", "Order Details"),
              badge: viewingOrder ? `#${viewingOrder.orderNumber}` : "—",
            },
            {
              id: "branch_queue",
              icon: <ShoppingCart className="w-4 h-4" />,
              label: pick("أوردرات الفروع (POS)", "Branch POS Queue"),
              badge: newOrdersCount > 0 ? pick(`${n(newOrdersCount)} جديد`, `${n(newOrdersCount)} new`) : n(orders.length),
            },
            {
              id: "zones",
              icon: <MapPin className="w-4 h-4" />,
              label: pick("مناطق التوصيل (Zones)", "Delivery Zones"),
              badge: n(zones.length),
            },
            {
              id: "daily_closing",
              icon: <FileSpreadsheet className="w-4 h-4" />,
              label: pick("تقرير التقفيل اليومي", "Daily Closing"),
              badge: pick("9 ص – 5 ص", "9AM–5AM"),
            },
          ] as const
        ).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                if (tab.id === "new_order" && activeTab !== "new_order") {
                  setEditingOrder(null);
                }
                setActiveTab(tab.id);
              }}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap border transition cursor-pointer ${
                active
                  ? "bg-indigo-600 text-white border-indigo-600 shadow-sm"
                  : "bg-card text-muted-foreground border-border/80 hover:bg-muted hover:text-foreground"
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono ${
                  active ? "bg-white/20 text-white" : "bg-muted text-foreground"
                }`}
              >
                {tab.badge}
              </span>
            </button>
          );
        })}
      </div>

      {/* Screen 1: Main Call Center Dashboard */}
      {activeTab === "dashboard" && (
        <CallCenterDashboardTab
          orders={orders}
          branches={branches}
          selectedBranchFilter={selectedBranchFilter}
          onBranchFilterChange={setSelectedBranchFilter}
          onViewOrder={(ord) => handleOpenOrderDetails(ord, null)}
          onEditOrder={handleOpenEditOrder}
          onChangeStatus={(ord, next) => void handleStatusChange(ord, next)}
          onCancelOrReturn={(ord, mode) => handleOpenOrderDetails(ord, mode)}
          onRefresh={() => void refresh()}
        />
      )}

      {/* Screen 2: Full-Page Create / Edit Order */}
      {activeTab === "new_order" && (
        <CallCenterOrderFormModal
          asPage
          editingOrder={editingOrder}
          zones={zones}
          branches={branches}
          products={products}
          categories={categories}
          customers={customers}
          existingOrders={orders}
          agentName={actorName}
          agentId={currentUser.id}
          onClose={() => {
            setEditingOrder(null);
            setActiveTab("dashboard");
          }}
          onSubmit={handleSubmitOrderForm}
        />
      )}

      {/* Screen 3: Full-Page Order Details & Timeline */}
      {activeTab === "order_details" && (
        viewingOrder ? (
          <CallCenterOrderDetailsModal
            asPage
            order={viewingOrder}
            allOrders={orders}
            onSelectOrder={(ord) => {
              setViewingOrderId(ord.id);
              setViewingInitialAction(null);
            }}
            initialAction={viewingInitialAction}
            onClose={() => {
              setViewingInitialAction(null);
              setActiveTab("dashboard");
            }}
            onEdit={handleOpenEditOrder}
            onChangeStatus={handleStatusChange}
            onMarkCashed={handleMarkCashed}
          />
        ) : (
          <div className="rounded-2xl border border-dashed border-border bg-card p-12 text-center space-y-3">
            <p className="text-sm font-bold text-foreground">
              {pick("لا يوجد أوردر محدد للعرض حالياً", "No order selected to view yet")}
            </p>
            <Btn variant="solid" onClick={handleOpenNewOrder} className="gap-1.5 text-xs">
              <Plus className="w-4 h-4" />
              {pick("إنشاء أول أوردر الآن", "Create First Order")}
            </Btn>
          </div>
        )
      )}

      {/* Screen 4: Full-Page Branch / POS Incoming Orders Queue */}
      {activeTab === "branch_queue" && (
        <BranchCallCenterOrdersTab
          branchId={selectedBranchFilter}
          branchName={selectedBranchObj}
          actorName={actorName}
          onEditOrder={handleOpenEditOrder}
        />
      )}

      {/* Screen 5: Full-Page Delivery Zones Management */}
      {activeTab === "zones" && (
        <DeliveryZonesTab
          zones={zones}
          branches={branches}
          actorName={actorName}
          onAddZone={addZone}
          onUpdateZone={updateZone}
          onDeleteZone={deleteZone}
        />
      )}

      {/* Screen 6: Full-Page Daily Closing Report with Charts */}
      {activeTab === "daily_closing" && (
        <CallCenterDailyClosingTab orders={orders} branches={branches} />
      )}
    </div>
  );
}
