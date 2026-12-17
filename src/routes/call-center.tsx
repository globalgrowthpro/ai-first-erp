import { useState, useMemo, useEffect } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  Headphones,
  Plus,
  LayoutDashboard,
  MapPin,
  FileSpreadsheet,
  Store,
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

function CallCenterPage() {
  const { pick, n } = useI18n();
  const { currentUser } = useAuthStore();
  const { branches, products } = useInventoryStore();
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

  const [activeTab, setActiveTab] = useState<"dashboard" | "zones" | "daily_closing">("dashboard");
  const [selectedBranchFilter, setSelectedBranchFilter] = useState("all");

  // Modals
  const [orderFormOpen, setOrderFormOpen] = useState(false);
  const [editingOrder, setEditingOrder] = useState<CallCenterOrder | null>(null);
  const [viewingOrderId, setViewingOrderId] = useState<string | null>(null);
  const [viewingInitialAction, setViewingInitialAction] = useState<"cancelled" | "returned" | null>(
    null
  );

  // Auto-refresh every 15s for live branch updates
  useEffect(() => {
    const id = setInterval(() => {
      void refresh();
    }, 15000);
    return () => clearInterval(id);
  }, [refresh]);

  const customers = useMemo(
    () => partners.filter((p) => p.type === "customer"),
    [partners]
  );

  const actorName = pick(currentUser.name.ar, currentUser.name.en);

  const viewingOrder = useMemo(
    () => (viewingOrderId ? orders.find((o) => o.id === viewingOrderId) || null : null),
    [viewingOrderId, orders]
  );

  const handleOpenNewOrder = () => {
    setEditingOrder(null);
    setOrderFormOpen(true);
  };

  const handleOpenEditOrder = (order: CallCenterOrder) => {
    setViewingOrderId(null);
    setEditingOrder(order);
    setOrderFormOpen(true);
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
      }
    } else {
      const created = await createOrder(data.payload);
      toast.success(
        pick(
          `تم تسجيل الأوردر #${created.orderNumber} وإرساله إلى ${created.branchNameAr}`,
          `Order #${created.orderNumber} sent to ${created.branchNameEn}`
        )
      );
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
          <div className="size-11 rounded-2xl bg-primary/15 border border-primary/25 text-primary flex items-center justify-center shrink-0">
            <Headphones className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-black text-foreground tracking-tight">
              {pick("مركز الاتصال (الكول سنتر)", "Call Center Hub")}
            </h1>
            <p className="text-xs text-muted-foreground">
              {pick(
                "إدارة واستقبال طلبات العملاء، ربط مناطق التوصيل بالفروع، ومتابعة التنفيذ والتقفيل اليومي",
                "Manage customer orders, zone-to-branch routing, live tracking, and daily closing reports"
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

          <Btn variant="solid" onClick={handleOpenNewOrder} className="gap-1.5 text-xs font-black px-4 py-2.5">
            <Plus className="w-4 h-4" />
            {pick("تسجيل أوردر جديد", "New Order")}
          </Btn>
        </div>
      </div>

      {/* Main Navigation Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {(
          [
            {
              id: "dashboard",
              icon: <LayoutDashboard className="w-4 h-4" />,
              label: pick("لوحة التحكم والأوردرات المباشرة", "Dashboard & Live Orders"),
              badge: n(orders.length),
            },
            {
              id: "zones",
              icon: <MapPin className="w-4 h-4" />,
              label: pick("إدارة مناطق التوصيل (Zones)", "Delivery Zones"),
              badge: n(zones.length),
            },
            {
              id: "daily_closing",
              icon: <FileSpreadsheet className="w-4 h-4" />,
              label: pick("تقرير التقفيل اليومي", "Daily Closing Report"),
              badge: pick("9 ص – 5 ص", "9AM–5AM"),
            },
          ] as const
        ).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap border transition cursor-pointer ${
                active
                  ? "bg-primary text-primary-foreground border-primary shadow-sm"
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

      {/* Active Tab Content */}
      {activeTab === "dashboard" && (
        <CallCenterDashboardTab
          orders={orders}
          branches={branches}
          selectedBranchFilter={selectedBranchFilter}
          onBranchFilterChange={setSelectedBranchFilter}
          onViewOrder={(ord) => {
            setViewingInitialAction(null);
            setViewingOrderId(ord.id);
          }}
          onEditOrder={handleOpenEditOrder}
          onChangeStatus={(ord, next) => void handleStatusChange(ord, next)}
          onCancelOrReturn={(ord, mode) => {
            setViewingInitialAction(mode);
            setViewingOrderId(ord.id);
          }}
          onRefresh={() => void refresh()}
        />
      )}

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

      {activeTab === "daily_closing" && (
        <CallCenterDailyClosingTab orders={orders} branches={branches} />
      )}

      {/* Create / Edit Order Modal */}
      {orderFormOpen && (
        <CallCenterOrderFormModal
          editingOrder={editingOrder}
          zones={zones}
          branches={branches}
          products={products}
          customers={customers}
          existingOrders={orders}
          agentName={actorName}
          agentId={currentUser.id}
          onClose={() => {
            setOrderFormOpen(false);
            setEditingOrder(null);
          }}
          onSubmit={handleSubmitOrderForm}
        />
      )}

      {/* Order Details & Timeline Modal */}
      {viewingOrder && (
        <CallCenterOrderDetailsModal
          order={viewingOrder}
          initialAction={viewingInitialAction}
          onClose={() => {
            setViewingOrderId(null);
            setViewingInitialAction(null);
          }}
          onEdit={handleOpenEditOrder}
          onChangeStatus={handleStatusChange}
          onMarkCashed={handleMarkCashed}
        />
      )}
    </div>
  );
}
