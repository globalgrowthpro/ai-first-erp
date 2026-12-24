import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Bike, Building2, Headphones, RefreshCw, ShoppingCart } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { useAuthStore } from "@/lib/auth-store";
import { useInventoryStore } from "@/lib/inventory-store";
import {
  useCallCenterStore,
  orderMatchesBranch,
  playCallCenterChime,
} from "@/lib/call-center-store";
import { BranchCallCenterOrdersTab } from "@/components/call-center/BranchCallCenterOrdersTab";
import { BranchDriversTab } from "@/components/call-center/BranchDriversTab";
import {
  IncomingOrderPopupModal,
  type IncomingCcOrderAlert,
} from "@/components/call-center/IncomingOrderPopupModal";
import { toast } from "sonner";

export const Route = createFileRoute("/branch-call-center-orders")({
  head: () => ({
    meta: [
      { title: "أوردرات الكول سنتر للفرع — وزير الحلو — Hafez ERP" },
      {
        name: "description",
        content: "شاشة مخصصة للفرع لاستقبال وتجهيز وتوصيل أوردرات الكول سنتر ومتابعة الطيارين.",
      },
    ],
  }),
  component: BranchCallCenterOrdersPage,
});

function BranchCallCenterOrdersPage() {
  const { pick, money, n } = useI18n();
  const { currentUser } = useAuthStore();
  const isAdmin = currentUser.role === "admin";
  const { branches } = useInventoryStore();
  const { orders, refresh } = useCallCenterStore();

  const userAssignedBranch =
    currentUser.branch || currentUser.branchCode || currentUser.helpdeskBranch;
  const activeBranches = useMemo(
    () => branches.filter((b) => b.isActive !== false),
    [branches]
  );
  const [selectedBranchId, setSelectedBranchId] = useState<string>(() =>
    userAssignedBranch || ""
  );
  const [activeSubTab, setActiveSubTab] = useState<"orders" | "drivers">("orders");
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    if (!isAdmin && userAssignedBranch && selectedBranchId !== userAssignedBranch) {
      setSelectedBranchId(userAssignedBranch);
    } else if (isAdmin && !selectedBranchId && activeBranches.length > 0) {
      setSelectedBranchId(activeBranches[0].code || activeBranches[0].id);
    }
  }, [isAdmin, userAssignedBranch, selectedBranchId, activeBranches]);

  const selectedBranchInfo = useMemo(() => {
    if (!selectedBranchId) {
      return { ar: "غير محدد", en: "Unassigned" };
    }
    const target = selectedBranchId.trim().toLowerCase();
    const matched = branches.find(
      (b) =>
        String(b.id).toLowerCase() === target ||
        String(b.code || "").toLowerCase() === target
    );
    if (matched) {
      return { ar: matched.name.ar, en: matched.name.en };
    }
    return { ar: selectedBranchId, en: selectedBranchId };
  }, [selectedBranchId, branches]);

  const newOrdersCount = useMemo(
    () =>
      orders.filter(
        (o) => o.status === "new" && orderMatchesBranch(o, selectedBranchId, branches)
      ).length,
    [orders, selectedBranchId, branches]
  );

  // Live sound chime + header bell + toast + popup modal for new/updated orders
  const [incomingAlert, setIncomingAlert] = useState<IncomingCcOrderAlert | null>(null);
  const seenRef = useRef<Map<string, string>>(new Map());
  const baselineReadyRef = useRef(false);

  const notifyOrder = (
    payload: {
      id: string;
      orderNumber: string;
      branchId: string;
      customerName: string;
      phonePrimary?: string;
      zoneNameAr?: string;
      zoneNameEn?: string;
      address?: string;
      items?: any[];
      totalAmount: number;
      status: string;
    },
    isUpdate = false
  ) => {
    if (payload.status === "draft") return;
    if (!orderMatchesBranch(payload, selectedBranchId, branches)) return;

    playCallCenterChime();
    setIncomingAlert({
      id: payload.id,
      orderNumber: payload.orderNumber,
      branchId: payload.branchId,
      customerName: payload.customerName,
      phonePrimary: payload.phonePrimary,
      zoneName: pick(payload.zoneNameAr || "", payload.zoneNameEn || "") || undefined,
      address: payload.address,
      totalAmount: payload.totalAmount,
      itemsCount: Array.isArray(payload.items) ? payload.items.length : undefined,
      isUpdate,
    });

    const titleAr = isUpdate
      ? `تم تعديل أوردر كول سنتر #${payload.orderNumber}`
      : `أوردر كول سنتر جديد #${payload.orderNumber}`;
    const titleEn = isUpdate
      ? `Call Center Order Updated #${payload.orderNumber}`
      : `New Call Center Order #${payload.orderNumber}`;
    const descAr = `${payload.customerName} — الإجمالي: ${money(payload.totalAmount)}`;
    const descEn = `${payload.customerName} — Total: ${money(payload.totalAmount)}`;

    toast.info(pick(titleAr, titleEn), {
      description: pick(descAr, descEn),
      duration: 8000,
    });

    window.dispatchEvent(
      new CustomEvent("hafez-system-notification", {
        detail: {
          id: `cc-br-${payload.id}-${isUpdate ? Date.now() : "new"}`,
          title: { ar: titleAr, en: titleEn },
          desc: { ar: descAr, en: descEn },
          time: { ar: "الآن", en: "Just now" },
          type: isUpdate ? "info" : "success",
          read: false,
        },
      })
    );
  };

  useEffect(() => {
    const id = setInterval(() => {
      void refresh();
    }, 10000);
    return () => clearInterval(id);
  }, [refresh]);

  useEffect(() => {
    if (!baselineReadyRef.current) {
      orders.forEach((o) => {
        seenRef.current.set(o.id, o.updatedAt || o.createdAt);
      });
      if (orders.length > 0) baselineReadyRef.current = true;
      return;
    }
    for (const o of orders) {
      const stamp = o.updatedAt || o.createdAt;
      const prev = seenRef.current.get(o.id);
      if (!prev) {
        seenRef.current.set(o.id, stamp);
        if (o.status === "new") notifyOrder(o, false);
      } else if (prev !== stamp) {
        seenRef.current.set(o.id, stamp);
      }
    }
  }, [orders, selectedBranchId, branches]);

  useEffect(() => {
    const onRealtime = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (!detail?.id) return;
      const prev = seenRef.current.get(detail.id);
      const isInsert = detail.eventType === "INSERT" || !prev;
      seenRef.current.set(detail.id, detail.updatedAt || new Date().toISOString());
      baselineReadyRef.current = true;
      if (isInsert && detail.status === "new") {
        notifyOrder(detail, false);
      } else if (detail.eventType === "UPDATE" && prev && prev !== detail.updatedAt) {
        notifyOrder(detail, true);
      }
    };
    window.addEventListener("call-center-order-event", onRealtime);
    return () => window.removeEventListener("call-center-order-event", onRealtime);
  }, [selectedBranchId, branches]);

  const handleManualRefresh = async () => {
    setRefreshing(true);
    try {
      await refresh();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div className="space-y-4 font-bold [&_.font-normal]:font-bold [&_.font-medium]:font-bold [&_.font-semibold]:font-extrabold [&_td]:font-bold [&_th]:font-extrabold [&_label]:font-bold [&_input]:font-bold [&_select]:font-bold [&_button]:font-bold">
      {/* Header */}
      <div className="rounded-2xl border border-border bg-card p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="size-10 rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center border border-rose-500/25">
            <Headphones className="size-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-black text-foreground">
                {pick("أوردرات الكول سنتر للفرع", "Branch Call Center Orders")}
              </h1>
              {newOrdersCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-rose-500 text-white text-[11px] font-mono font-black animate-pulse">
                  {n(newOrdersCount)} {pick("جديد", "new")}
                </span>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              {pick(
                `استقبال وتجهيز وتوصيل طلبات الكول سنتر — ${selectedBranchInfo.ar}`,
                `Receive, prepare, and dispatch call center orders — ${selectedBranchInfo.en}`
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin ? (
            <div className="flex items-center gap-1.5 rounded-xl border border-border bg-background px-2.5 py-1.5 text-xs">
              <Building2 className="size-3.5 text-muted-foreground shrink-0" />
              <select
                value={selectedBranchId}
                onChange={(e) => setSelectedBranchId(e.target.value)}
                className="bg-transparent font-bold text-foreground focus:outline-none cursor-pointer"
              >
                {activeBranches.map((b) => (
                  <option key={b.id} value={b.code || b.id}>
                    {pick(b.name.ar, b.name.en)}
                  </option>
                ))}
              </select>
            </div>
          ) : selectedBranchId ? (
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-muted/50 px-3 py-1.5 text-xs font-bold text-foreground">
              <Building2 className="size-3.5 text-primary" />
              {pick(selectedBranchInfo.ar, selectedBranchInfo.en)}
            </span>
          ) : null}

          <button
            type="button"
            onClick={() => void handleManualRefresh()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-background hover:bg-muted px-3 py-1.5 text-xs font-bold cursor-pointer"
          >
            <RefreshCw className={`size-3.5 ${refreshing ? "animate-spin" : ""}`} />
            <span>{pick("تحديث", "Refresh")}</span>
          </button>
        </div>
      </div>

      {/* Sub-tabs: Incoming Orders vs Delivery Drivers */}
      <div className="inline-flex rounded-xl border border-border bg-card p-1 gap-1 shadow-2xs">
        <button
          type="button"
          onClick={() => setActiveSubTab("orders")}
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
            activeSubTab === "orders"
              ? "bg-primary text-primary-foreground shadow-xs"
              : "text-muted-foreground hover:text-foreground hover:bg-muted"
          }`}
        >
          <ShoppingCart className="size-4" />
          <span>{pick("الأوردرات الواردة", "Incoming Orders")}</span>
          {newOrdersCount > 0 && (
            <span
              className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-black ${
                activeSubTab === "orders"
                  ? "bg-white/25 text-white"
                  : "bg-rose-500 text-white"
              }`}
            >
              {n(newOrdersCount)}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab("drivers")}
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
            activeSubTab === "drivers"
              ? "bg-primary text-primary-foreground shadow-xs"
              : "text-muted-foreground hover:text-foreground hover:bg-muted"
          }`}
        >
          <Bike className="size-4" />
          <span>{pick("الطيارين والتكييش", "Delivery Drivers & COD")}</span>
        </button>
      </div>

      {/* Workspace */}
      {activeSubTab === "orders" ? (
        <BranchCallCenterOrdersTab
          branchId={selectedBranchId}
          branchName={selectedBranchInfo}
          actorName={pick(currentUser.name.ar, currentUser.name.en)}
        />
      ) : (
        <BranchDriversTab
          branchId={selectedBranchId}
          branchName={selectedBranchInfo}
          branches={branches}
          actorName={pick(currentUser.name.ar, currentUser.name.en)}
        />
      )}

      <IncomingOrderPopupModal
        order={incomingAlert}
        onDismiss={() => setIncomingAlert(null)}
        onViewOrder={() => {
          setIncomingAlert(null);
          setActiveSubTab("orders");
        }}
      />
    </div>
  );
}
