import { useState, useMemo } from "react";
import {
  Package,
  AlertTriangle,
  ArrowDownToLine,
  RotateCcw,
  SlidersHorizontal,
  CheckCircle2,
  XCircle,
  Truck,
  Clock,
  Search,
  Plus,
  Trash2,
  X,
  History,
  ShieldCheck,
  PackageCheck,
  Sparkles,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { useAuthStore, usePermission } from "@/lib/auth-store";
import { Btn, KpiCard, Panel } from "@/components/kit";
import { getEffectiveProductBranchIds } from "@/lib/inventory-store";
import type {
  InventoryProduct,
  InventoryWarehouse,
  InventoryCategory,
  NewStockMovePayload,
  Branch,
} from "@/lib/inventory-store";
import {
  useBranchInventoryStore,
  type BranchInventoryRequest,
  type BranchRequestItem,
  type BranchRequestType,
  type BranchApprovalStatus,
} from "@/lib/branch-inventory-store";

interface BranchInventoryPanelProps {
  /** "branch" = inside Branch Manager (scoped to one branch); "central" = inside Inventory (all branches approval queue + per-branch stock) */
  mode?: "branch" | "central";
  branchId?: string;
  branchName?: { ar: string; en: string };
  branches?: Branch[];
  products: InventoryProduct[];
  categories?: InventoryCategory[];
  warehouses: InventoryWarehouse[];
  onRecordMove?: (payload: NewStockMovePayload) => Promise<any>;
  onRefreshInventory?: () => Promise<void>;
}

const RETURN_REASONS = [
  { id: "excess", ar: "فائض مخزون غير مطلوب", en: "Excess / Overstock" },
  { id: "near_expiry", ar: "قرب انتهاء الصلاحية", en: "Near Expiry" },
  { id: "damaged", ar: "أصناف تالفة أو معيبة", en: "Damaged / Defective" },
  { id: "wrong_delivery", ar: "خطأ في التوريد / صنف غير مطابق", en: "Wrong Delivery Item" },
];

const ADJUSTMENT_REASONS = [
  { id: "stocktake", ar: "فرق جرد فعلي", en: "Physical Stocktake Variance" },
  { id: "spoilage", ar: "هالك / تلف تشغيلي", en: "Operational Spoilage / Wastage" },
  { id: "sample", ar: "ضيافة وعينات فرع", en: "Branch Tasting / Samples" },
  { id: "correction", ar: "تصحيح رصيد دفتري", en: "Ledger Balance Correction" },
];

export function BranchInventoryPanel({
  mode = "branch",
  branchId = "main",
  branchName = { ar: "الفرع الرئيسي", en: "Main Branch" },
  branches = [],
  products,
  categories = [],
  warehouses,
  onRecordMove,
  onRefreshInventory,
}: BranchInventoryPanelProps) {
  const { pick, money, n } = useI18n();
  const { currentUser } = useAuthStore();
  const { canPerformAction } = usePermission();

  const isAdmin = currentUser.role === "admin";
  const canApproveRequests =
    isAdmin || canPerformAction("stock.adjust") || canPerformAction("dispatch.manage");
  const canSubmitRequests =
    isAdmin ||
    currentUser.role === "branch_manager" ||
    canPerformAction("branch.manage") ||
    canPerformAction("stock.adjust");

  const actorName = pick(currentUser.name.ar, currentUser.name.en);
  const actorRole = pick(currentUser.roleLabel.ar, currentUser.roleLabel.en);

  const {
    requests,
    getBranchStock,
    setBranchMinStock,
    setBranchOpeningStock,
    createRequest,
    approveRequest,
    rejectRequest,
    dispatchRequest,
    completeRequest,
    cancelRequest,
  } = useBranchInventoryStore();

  // In central mode, allow Admin to switch which branch's independent stock to inspect
  const [centralSelectedBranchId, setCentralSelectedBranchId] = useState<string>(
    branches[0]?.id || branchId
  );
  const activeBranchId = mode === "central" ? (centralSelectedBranchId || branches[0]?.id || branchId) : branchId;
  const activeBranchObj = useMemo(() => {
    if (mode === "central") {
      const found = branches.find((b) => b.id === activeBranchId);
      if (found) return found.name;
    }
    return branchName;
  }, [mode, branches, activeBranchId, branchName]);

  // Inline opening stock editor (Admin only)
  const [editingQtyId, setEditingQtyId] = useState<string | null>(null);
  const [editingQtyVal, setEditingQtyVal] = useState<string>("");

  const [subTab, setSubTab] = useState<"stock" | "requests">(
    mode === "central" ? "requests" : "stock"
  );
  const [stockSearch, setStockSearch] = useState("");
  const [stockFilter, setStockFilter] = useState<"all" | "low" | "out">("all");
  const [reqTypeFilter, setReqTypeFilter] = useState<"all" | BranchRequestType>("all");
  const [reqStatusFilter, setReqStatusFilter] = useState<"all" | BranchApprovalStatus>("all");
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );

  // Inline minStock editor
  const [editingMinId, setEditingMinId] = useState<string | null>(null);
  const [editingMinVal, setEditingMinVal] = useState<string>("");

  // Create Request Modal
  const [createType, setCreateType] = useState<BranchRequestType | null>(null);
  const [selectedProdId, setSelectedProdId] = useState<string>("");
  const [itemQtyInput, setItemQtyInput] = useState<string>("10");
  const [draftItems, setDraftItems] = useState<BranchRequestItem[]>([]);
  const [reqWarehouseId, setReqWarehouseId] = useState<string>(warehouses[0]?.id || "");
  const [reqPriority, setReqPriority] = useState<"normal" | "urgent">("normal");
  const [reqReason, setReqReason] = useState<string>("");
  const [reqDisposition, setReqDisposition] = useState<"restock" | "spoilage">("restock");
  const [reqNotes, setReqNotes] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);

  // Stage Action Modals
  const [approveModalReq, setApproveModalReq] = useState<BranchInventoryRequest | null>(null);
  const [approveQtyMap, setApproveQtyMap] = useState<Record<string, number>>({});
  const [approveNote, setApproveNote] = useState("");

  const [rejectModalReq, setRejectModalReq] = useState<BranchInventoryRequest | null>(null);
  const [rejectReasonInput, setRejectReasonInput] = useState("");

  const [dispatchModalReq, setDispatchModalReq] = useState<BranchInventoryRequest | null>(null);
  const [dispatchDriver, setDispatchDriver] = useState("");
  const [dispatchQtyMap, setDispatchQtyMap] = useState<Record<string, number>>({});

  const [receiveModalReq, setReceiveModalReq] = useState<BranchInventoryRequest | null>(null);
  const [receiveQtyMap, setReceiveQtyMap] = useState<Record<string, number>>({});
  const [receiveNote, setReceiveNote] = useState("");

  const showToast = (text: string, type: "success" | "error" = "success") => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback(null), 4000);
  };

  // Sellable / trackable branch products with strictly isolated per-branch stock & multi-branch assignments
  const branchStockRows = useMemo(() => {
    const catMap = new Map(categories.map((c) => [c.id, c]));
    const activeKeys = new Set<string>();
    const rawActive = String(activeBranchId || "").trim();
    if (rawActive) {
      activeKeys.add(rawActive);
      activeKeys.add(rawActive.toLowerCase());
    }
    const matchedBranch = (branches || []).find(
      (b: any) =>
        b.id === activeBranchId ||
        String(b.code || "").toLowerCase() === rawActive.toLowerCase() ||
        String(b.name?.ar || "").trim() === String(branchName?.ar || "").trim()
    );
    if (matchedBranch) {
      if (matchedBranch.id) {
        activeKeys.add(String(matchedBranch.id));
        activeKeys.add(String(matchedBranch.id).toLowerCase());
      }
      if (matchedBranch.code) {
        activeKeys.add(String(matchedBranch.code));
        activeKeys.add(String(matchedBranch.code).toLowerCase());
      }
    }

    return products
      .filter((p) => !p.isRawMaterial)
      .filter((p) => {
        if (!rawActive || rawActive === "all") return true;
        const assigned = getEffectiveProductBranchIds(p);
        if (assigned.length === 0) return true; // Assigned to all branches
        if (assigned.some((id) => String(id).toLowerCase() === "all")) return true;
        return assigned.some((id) => {
          const clean = String(id || "").trim();
          return activeKeys.has(clean) || activeKeys.has(clean.toLowerCase());
        });
      })
      .map((p) => {
        const st = getBranchStock(activeBranchId, p);
        const cat = catMap.get(p.categoryId);
        const status: "out" | "low" | "ok" =
          st.qty <= 0 ? "out" : st.qty <= st.minStock ? "low" : "ok";
        return {
          product: p,
          qty: st.qty,
          centralQty: Number(p.qty ?? 0),
          minStock: st.minStock,
          hasBranchRecord: st.hasBranchRecord,
          status,
          categoryLabel: cat ? pick(cat.name.ar, cat.name.en) : p.group || "—",
          stockValue: st.qty * (Number(p.costPrice) || 0),
        };
      });
  }, [products, categories, branches, branchName, activeBranchId, getBranchStock, pick]);

  const lowStockRows = useMemo(
    () => branchStockRows.filter((r) => r.status === "low" || r.status === "out"),
    [branchStockRows]
  );

  const outOfStockRows = useMemo(
    () => branchStockRows.filter((r) => r.status === "out"),
    [branchStockRows]
  );

  const filteredStockRows = useMemo(() => {
    const q = stockSearch.trim().toLowerCase();
    return branchStockRows.filter((r) => {
      if (stockFilter === "low" && r.status !== "low" && r.status !== "out") return false;
      if (stockFilter === "out" && r.status !== "out") return false;
      if (!q) return true;
      return (
        r.product.name.ar.toLowerCase().includes(q) ||
        r.product.name.en.toLowerCase().includes(q) ||
        r.product.sku.toLowerCase().includes(q) ||
        r.categoryLabel.toLowerCase().includes(q)
      );
    });
  }, [branchStockRows, stockSearch, stockFilter]);

  const STOCK_PAGE_SIZE = 40;
  const [stockPage, setStockPage] = useState(1);
  const stockTotalPages = Math.max(1, Math.ceil(filteredStockRows.length / STOCK_PAGE_SIZE));
  const safeStockPage = Math.min(stockPage, stockTotalPages);
  const paginatedStockRows = useMemo(() => {
    const start = (safeStockPage - 1) * STOCK_PAGE_SIZE;
    return filteredStockRows.slice(start, start + STOCK_PAGE_SIZE);
  }, [filteredStockRows, safeStockPage]);

  // Scoped requests (branch mode = only this branch; central mode = all branches)
  const scopedRequests = useMemo(() => {
    if (mode === "central") return requests;
    return requests.filter((r) => r.branchId === branchId);
  }, [requests, mode, branchId]);

  const pendingApprovalsCount = useMemo(
    () => scopedRequests.filter((r) => r.status === "pending_approval").length,
    [scopedRequests]
  );

  const inTransitCount = useMemo(
    () => scopedRequests.filter((r) => r.status === "in_transit").length,
    [scopedRequests]
  );

  const filteredRequests = useMemo(() => {
    return scopedRequests.filter((r) => {
      if (reqTypeFilter !== "all" && r.requestType !== reqTypeFilter) return false;
      if (reqStatusFilter !== "all" && r.status !== reqStatusFilter) return false;
      return true;
    });
  }, [scopedRequests, reqTypeFilter, reqStatusFilter]);

  const totalBranchValue = useMemo(
    () => branchStockRows.reduce((s, r) => s + r.stockValue, 0),
    [branchStockRows]
  );

  // Open Create Modal helpers
  const openCreateModal = (type: BranchRequestType, prefillRows?: typeof branchStockRows) => {
    setCreateType(type);
    setReqWarehouseId(warehouses[0]?.id || "");
    setReqPriority(type === "replenishment" && prefillRows && prefillRows.some((r) => r.status === "out") ? "urgent" : "normal");
    setReqReason(
      type === "return"
        ? RETURN_REASONS[0]!.id
        : type === "adjustment"
          ? ADJUSTMENT_REASONS[0]!.id
          : ""
    );
    setReqDisposition("restock");
    setReqNotes("");
    setSelectedProdId(branchStockRows[0]?.product.id || "");
    setItemQtyInput("10");

    if (prefillRows && prefillRows.length > 0) {
      setDraftItems(
        prefillRows.map((row) => {
          const suggested = Math.max(1, Math.ceil(row.minStock * 2 - row.qty));
          return {
            productId: row.product.id,
            sku: row.product.sku,
            name: row.product.name,
            currentQty: row.qty,
            requestedQty: type === "replenishment" ? suggested : Math.min(Math.max(1, row.qty), 5),
            targetQty: type === "adjustment" ? row.qty : undefined,
            approvedQty: 0,
            dispatchedQty: 0,
            receivedQty: 0,
            unitCost: Number(row.product.costPrice) || 0,
          };
        })
      );
    } else {
      setDraftItems([]);
    }
  };

  const addDraftItem = () => {
    const row = branchStockRows.find((r) => r.product.id === selectedProdId);
    if (!row || !createType) return;
    const qtyVal = Math.max(0, Number(itemQtyInput) || 0);
    if (createType !== "adjustment" && qtyVal <= 0) return;

    setDraftItems((prev) => {
      const existing = prev.find((i) => i.productId === row.product.id);
      if (existing) {
        return prev.map((i) =>
          i.productId === row.product.id
            ? {
                ...i,
                requestedQty: createType === "adjustment" ? qtyVal - row.qty : i.requestedQty + qtyVal,
                targetQty: createType === "adjustment" ? qtyVal : undefined,
              }
            : i
        );
      }
      return [
        ...prev,
        {
          productId: row.product.id,
          sku: row.product.sku,
          name: row.product.name,
          currentQty: row.qty,
          requestedQty: createType === "adjustment" ? qtyVal - row.qty : qtyVal,
          targetQty: createType === "adjustment" ? qtyVal : undefined,
          approvedQty: 0,
          dispatchedQty: 0,
          receivedQty: 0,
          unitCost: Number(row.product.costPrice) || 0,
        },
      ];
    });
  };

  const handleSubmitRequest = async () => {
    if (!createType || draftItems.length === 0) return;
    setSubmitting(true);
    try {
      const reasonObj =
        createType === "return"
          ? RETURN_REASONS.find((r) => r.id === reqReason)
          : createType === "adjustment"
            ? ADJUSTMENT_REASONS.find((r) => r.id === reqReason)
            : undefined;
      const created = await createRequest({
        branchId: activeBranchId,
        branchNameAr: activeBranchObj.ar,
        branchNameEn: activeBranchObj.en,
        warehouseId: reqWarehouseId || undefined,
        requestType: createType,
        priority: reqPriority,
        reason: reasonObj ? pick(reasonObj.ar, reasonObj.en) : reqReason || undefined,
        disposition: createType === "return" ? reqDisposition : undefined,
        notes: reqNotes.trim() || undefined,
        items: draftItems,
        requestedBy: actorName,
        requestedByRole: actorRole,
      });
      setCreateType(null);
      setDraftItems([]);
      setSubTab("requests");
      showToast(
        pick(
          `تم إرسال الطلب ${created.id} بنجاح — المرحلة الحالية: بانتظار موافقة الإدارة`,
          `Request ${created.id} submitted — Stage: Pending Admin Approval`
        )
      );
    } finally {
      setSubmitting(false);
    }
  };

  // Stage 1: Admin Approve
  const openApproveModal = (req: BranchInventoryRequest) => {
    const map: Record<string, number> = {};
    req.items.forEach((it) => {
      map[it.productId] =
        req.requestType === "adjustment" ? (it.targetQty ?? it.currentQty) : it.requestedQty;
    });
    setApproveQtyMap(map);
    setApproveNote("");
    setApproveModalReq(req);
  };

  const handleConfirmApprove = async () => {
    if (!approveModalReq) return;
    const updated = await approveRequest(approveModalReq.id, {
      approvedBy: actorName,
      approvedByRole: actorRole,
      approvedQtyMap: approveQtyMap,
      note: approveNote.trim() || undefined,
    });

    if (updated && updated.requestType === "adjustment" && onRecordMove) {
      for (const it of updated.items) {
        const delta = (it.targetQty ?? it.currentQty) - it.currentQty;
        if (Math.abs(delta) > 0.0001) {
          try {
            await onRecordMove({
              moveType: "adjustment",
              productId: it.productId,
              quantity: Math.abs(delta),
              toWarehouseId: updated.warehouseId || warehouses[0]?.id,
              unitCost: it.unitCost,
              reference: `${updated.id} (${updated.branchNameAr})`,
              notes: updated.reason || updated.notes,
            });
          } catch {
            // continue
          }
        }
      }
      await onRefreshInventory?.();
    }

    setApproveModalReq(null);
    showToast(
      updated?.status === "completed"
        ? pick(
            `تم اعتماد التسوية ${updated.id} وتحديث رصيد الفرع فوراً`,
            `Adjustment ${updated.id} approved and branch stock updated`
          )
        : pick(
            `تمت الموافقة على الطلب ${approveModalReq.id} — جاهز لمرحلة الشحن/التسليم`,
            `Request ${approveModalReq.id} approved — ready for dispatch`
          )
    );
  };

  // Stage 1b: Admin Reject
  const handleConfirmReject = async () => {
    if (!rejectModalReq || !rejectReasonInput.trim()) return;
    await rejectRequest(rejectModalReq.id, {
      rejectedBy: actorName,
      rejectedByRole: actorRole,
      rejectionReason: rejectReasonInput.trim(),
    });
    setRejectModalReq(null);
    setRejectReasonInput("");
    showToast(
      pick(
        `تم رفض الطلب ${rejectModalReq.id} وتسجيل السبب في السجل`,
        `Request ${rejectModalReq.id} rejected`
      ),
      "error"
    );
  };

  // Stage 2: Dispatch (Admin for replenishment, Branch Manager for return)
  const openDispatchModal = (req: BranchInventoryRequest) => {
    const map: Record<string, number> = {};
    req.items.forEach((it) => {
      map[it.productId] = it.approvedQty > 0 ? it.approvedQty : it.requestedQty;
    });
    setDispatchQtyMap(map);
    setDispatchDriver("");
    setDispatchModalReq(req);
  };

  const handleConfirmDispatch = async () => {
    if (!dispatchModalReq) return;
    const updated = await dispatchRequest(dispatchModalReq.id, {
      dispatchedBy: actorName,
      dispatchedByRole: actorRole,
      driverName: dispatchDriver.trim() || pick("مندوب التوصيل", "Fleet Driver"),
      dispatchedQtyMap: dispatchQtyMap,
    });

    if (updated && updated.requestType === "replenishment" && onRecordMove) {
      for (const it of updated.items) {
        if (it.dispatchedQty > 0) {
          try {
            await onRecordMove({
              moveType: "out",
              productId: it.productId,
              quantity: it.dispatchedQty,
              fromWarehouseId: updated.warehouseId || warehouses[0]?.id,
              unitCost: it.unitCost,
              reference: `${updated.id} (DISPATCH -> ${updated.branchNameAr})`,
            });
          } catch {
            // continue
          }
        }
      }
      await onRefreshInventory?.();
    }

    setDispatchModalReq(null);
    showToast(
      pick(
        `تم شحن الطلب ${dispatchModalReq.id} — الحالة الآن: قيد النقل`,
        `Request ${dispatchModalReq.id} dispatched — now In Transit`
      )
    );
  };

  // Stage 3: Confirm Receipt & Update Stock
  const openReceiveModal = (req: BranchInventoryRequest) => {
    const map: Record<string, number> = {};
    req.items.forEach((it) => {
      map[it.productId] = it.dispatchedQty > 0 ? it.dispatchedQty : it.approvedQty;
    });
    setReceiveQtyMap(map);
    setReceiveNote("");
    setReceiveModalReq(req);
  };

  const handleConfirmReceive = async () => {
    if (!receiveModalReq) return;
    const updated = await completeRequest(receiveModalReq.id, {
      receivedBy: actorName,
      receivedByRole: actorRole,
      receivedQtyMap: receiveQtyMap,
      note: receiveNote.trim() || undefined,
    });

    if (updated && onRecordMove) {
      for (const it of updated.items) {
        if (it.receivedQty > 0) {
          try {
            if (updated.requestType === "replenishment") {
              await onRecordMove({
                moveType: "in",
                productId: it.productId,
                quantity: it.receivedQty,
                toWarehouseId: updated.warehouseId || warehouses[0]?.id,
                unitCost: it.unitCost,
                reference: `${updated.id} (RECEIVED @ ${updated.branchNameAr})`,
              });
            } else if (updated.requestType === "return") {
              await onRecordMove({
                moveType: updated.disposition === "spoilage" ? "adjustment" : "in",
                productId: it.productId,
                quantity: it.receivedQty,
                toWarehouseId: updated.warehouseId || warehouses[0]?.id,
                unitCost: it.unitCost,
                reference: `${updated.id} (RETURN FROM ${updated.branchNameAr})`,
                notes: updated.reason,
              });
            }
          } catch {
            // continue
          }
        }
      }
      await onRefreshInventory?.();
    }

    setReceiveModalReq(null);
    showToast(
      pick(
        `تم تأكيد الاستلام للطلب ${receiveModalReq.id} وتحديث أرصدة المخزون بنجاح`,
        `Receipt confirmed for ${receiveModalReq.id} and stock updated`
      )
    );
  };

  const renderTypeBadge = (type: BranchRequestType) => {
    if (type === "replenishment") {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-500/25">
          <ArrowDownToLine className="w-3 h-3" />
          {pick("طلب تزويد مخزون", "Restock Request")}
        </span>
      );
    }
    if (type === "return") {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/25">
          <RotateCcw className="w-3 h-3" />
          {pick("مرتجع أصناف", "Item Return")}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-500/25">
        <SlidersHorizontal className="w-3 h-3" />
        {pick("تسوية / جرد مخزون", "Stock Adjustment")}
      </span>
    );
  };

  const renderStatusBadge = (status: BranchApprovalStatus) => {
    const styles: Record<BranchApprovalStatus, { cls: string; ar: string; en: string }> = {
      pending_approval: {
        cls: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
        ar: "بانتظار موافقة الإدارة",
        en: "Pending Approval",
      },
      approved: {
        cls: "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30",
        ar: "تمت الموافقة — جاهز للشحن",
        en: "Approved — Ready to Ship",
      },
      in_transit: {
        cls: "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30",
        ar: "قيد الشحن والنقل",
        en: "In Transit",
      },
      completed: {
        cls: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
        ar: "مكتمل — تم تحديث المخزون",
        en: "Completed — Stock Updated",
      },
      rejected: {
        cls: "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30",
        ar: "مرفوض",
        en: "Rejected",
      },
      cancelled: {
        cls: "bg-muted text-muted-foreground border-border",
        ar: "ملغي",
        en: "Cancelled",
      },
    };
    const s = styles[status];
    return (
      <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${s.cls}`}>
        {pick(s.ar, s.en)}
      </span>
    );
  };

  const renderApprovalStepper = (req: BranchInventoryRequest) => {
    const isAdjustment = req.requestType === "adjustment";
    const steps = isAdjustment
      ? [
          { key: "submitted", ar: "تقديم الطلب", en: "Submitted" },
          { key: "approved", ar: "موافقة الإدارة", en: "Admin Approval" },
          { key: "completed", ar: "تحديث الرصيد", en: "Stock Updated" },
        ]
      : [
          { key: "submitted", ar: "تقديم الطلب", en: "Submitted" },
          { key: "approved", ar: "موافقة الإدارة", en: "Admin Approval" },
          {
            key: "in_transit",
            ar: req.requestType === "return" ? "تسليم المرتجع" : "شحن من المخزن",
            en: req.requestType === "return" ? "Return Dispatched" : "Dispatched",
          },
          {
            key: "completed",
            ar: req.requestType === "return" ? "استلام بالمخزن" : "استلام بالفرع",
            en: req.requestType === "return" ? "Warehouse Received" : "Branch Received",
          },
        ];

    const stageIndex =
      req.status === "pending_approval"
        ? 0
        : req.status === "approved"
          ? 1
          : req.status === "in_transit"
            ? 2
            : req.status === "completed"
              ? steps.length - 1
              : -1;

    return (
      <div className="flex items-center gap-1.5 overflow-x-auto py-1">
        {steps.map((st, idx) => {
          const isRejected = req.status === "rejected" && idx === 1;
          const isCancelled = req.status === "cancelled" && idx === 0;
          const isDone = stageIndex >= idx && req.status !== "rejected" && req.status !== "cancelled";
          const isCurrent =
            (req.status === "pending_approval" && idx === 1) ||
            (req.status === "approved" && idx === 2) ||
            (req.status === "in_transit" && idx === 3);

          return (
            <div key={st.key} className="flex items-center gap-1.5 shrink-0">
              <div
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold border ${
                  isRejected
                    ? "bg-rose-500/15 text-rose-700 border-rose-500/30"
                    : isCancelled
                      ? "bg-muted text-muted-foreground border-border"
                      : isDone
                        ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                        : isCurrent
                          ? "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/40 ring-1 ring-amber-500/30"
                          : "bg-muted/40 text-muted-foreground border-border/60"
                }`}
              >
                <span className="font-mono">{idx + 1}.</span>
                <span>{pick(st.ar, st.en)}</span>
              </div>
              {idx < steps.length - 1 && (
                <span className="text-muted-foreground/50 text-xs">←</span>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs font-bold flex items-center justify-between gap-2 ${
            feedback.type === "error"
              ? "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300"
              : "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {mode === "branch" && (
          <KpiCard
            label={pick("إجمالي أصناف الفرع", "Branch SKUs")}
            value={n(branchStockRows.length)}
            color="blue"
          />
        )}
        <KpiCard
          label={pick("تنبيهات نقص المخزون", "Low Stock Alerts")}
          value={n(lowStockRows.length)}
          color={lowStockRows.length > 0 ? "amber" : "emerald"}
        />
        {mode === "branch" && (
          <KpiCard
            label={pick("أصناف نافذة (صفر)", "Out of Stock")}
            value={n(outOfStockRows.length)}
            color={outOfStockRows.length > 0 ? "rose" : "emerald"}
          />
        )}
        <KpiCard
          label={pick("بانتظار الموافقة", "Pending Approval")}
          value={n(pendingApprovalsCount)}
          color={pendingApprovalsCount > 0 ? "amber" : "slate"}
        />
        <KpiCard
          label={pick("شحنات قيد النقل", "In Transit")}
          value={n(inTransitCount)}
          color="fuchsia"
        />
        {mode === "central" && (
          <KpiCard
            label={pick("إجمالي الطلبات", "Total Requests")}
            value={n(scopedRequests.length)}
            color="blue"
          />
        )}
      </div>

      {/* Sub-navigation & Quick Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab("stock")}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
              subTab === "stock"
                ? "bg-primary text-primary-foreground border-primary shadow-sm"
                : "bg-card text-muted-foreground border-border hover:bg-muted"
            }`}
          >
            <Package className="w-4 h-4" />
            <span>
              {mode === "central"
                ? pick("مخزون كل فرع على حدة", "Per-Branch Stock")
                : pick("رصيد مخزون الفرع", "Branch Stock Levels")}
            </span>
            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono bg-black/10">
              {n(branchStockRows.length)}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab("requests")}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
              subTab === "requests"
                ? "bg-primary text-primary-foreground border-primary shadow-sm"
                : "bg-card text-muted-foreground border-border hover:bg-muted"
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>{pick("مراحل الموافقات والطلبات", "Approval Stages & Requests")}</span>
            {pendingApprovalsCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono bg-amber-500 text-white">
                {n(pendingApprovalsCount)}
              </span>
            )}
          </button>
        </div>

        {/* Branch Manager Quick Actions */}
        {mode === "branch" && canSubmitRequests && (
          <div className="flex flex-wrap items-center gap-2">
            {lowStockRows.length > 0 && (
              <Btn
                variant="solid"
                size="sm"
                onClick={() => openCreateModal("replenishment", lowStockRows.slice(0, 25))}
                className="gap-1.5 text-xs bg-amber-600 hover:bg-amber-700 text-white"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {pick(
                  `طلب تزويد النواقص (${lowStockRows.length})`,
                  `Request All Low Stock (${lowStockRows.length})`
                )}
              </Btn>
            )}
            <Btn
              variant="solid"
              size="sm"
              onClick={() => openCreateModal("replenishment")}
              className="gap-1.5 text-xs"
            >
              <ArrowDownToLine className="w-3.5 h-3.5" />
              {pick("طلب تزويد مخزون", "Request Stock")}
            </Btn>
            <Btn
              variant="outline"
              size="sm"
              onClick={() => openCreateModal("return")}
              className="gap-1.5 text-xs"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {pick("طلب مرتجع أصناف", "Return Items")}
            </Btn>
            <Btn
              variant="outline"
              size="sm"
              onClick={() => openCreateModal("adjustment")}
              className="gap-1.5 text-xs"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              {pick("طلب تسوية رصيد", "Stock Adjustment")}
            </Btn>
          </div>
        )}
      </div>

      {/* ================================================================= */}
      {/* TAB 1: BRANCH STOCK TABLE (INDEPENDENT PER BRANCH)                */}
      {/* ================================================================= */}
      {subTab === "stock" && (
        <Panel
          title={pick(
            `مخزون ${activeBranchObj.ar} (رصيد مستقل للفرع) — القيمة: ${money(totalBranchValue)}`,
            `${activeBranchObj.en} Stock (Independent Branch Balance) — Value: ${money(totalBranchValue)}`
          )}
        >
          <div className="space-y-4">
            {/* Search & Filter Row */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              {mode === "central" && branches.length > 0 && (
                <select
                  value={activeBranchId}
                  onChange={(e) => setCentralSelectedBranchId(e.target.value)}
                  className="rounded-xl border border-primary/40 bg-primary/5 px-3 py-2 text-xs font-bold text-foreground"
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {pick(b.name.ar, b.name.en)}
                    </option>
                  ))}
                </select>
              )}
              <div className="relative flex-1 min-w-[220px] max-w-md">
                <Search className="w-4 h-4 absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="text"
                  value={stockSearch}
                  onChange={(e) => setStockSearch(e.target.value)}
                  placeholder={pick("بحث باسم الصنف أو الكود SKU...", "Search product name or SKU...")}
                  className="w-full ps-9 pe-3 py-2 rounded-xl border border-border bg-background text-xs font-medium"
                />
              </div>

              <div className="flex items-center gap-1.5">
                {(
                  [
                    { id: "all", ar: `الكل (${branchStockRows.length})`, en: `All (${branchStockRows.length})` },
                    { id: "low", ar: `منخفض (${lowStockRows.length})`, en: `Low Stock (${lowStockRows.length})` },
                    { id: "out", ar: `نافذ (${outOfStockRows.length})`, en: `Out of Stock (${outOfStockRows.length})` },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setStockFilter(f.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                      stockFilter === f.id
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-card text-muted-foreground border-border hover:bg-muted"
                    }`}
                  >
                    {pick(f.ar, f.en)}
                  </button>
                ))}
              </div>
            </div>

            {/* Stock Table */}
            <div className="overflow-x-auto rounded-xl border border-border/70">
              <table className="w-full text-xs">
                <thead className="bg-muted/50 text-muted-foreground border-b border-border">
                  <tr>
                    <th className="p-2.5 text-start font-bold">SKU</th>
                    <th className="p-2.5 text-start font-bold">{pick("الصنف", "Product")}</th>
                    <th className="p-2.5 text-start font-bold">{pick("القسم", "Category")}</th>
                    <th className="p-2.5 text-center font-bold">{pick("رصيد الفرع", "Branch Stock")}</th>
                    <th className="p-2.5 text-center font-bold">{pick("المخزن الرئيسي", "Central Stock")}</th>
                    <th className="p-2.5 text-center font-bold">{pick("حد الطلب (الأدنى)", "Min Stock Alert")}</th>
                    <th className="p-2.5 text-center font-bold">{pick("الحالة", "Status")}</th>
                    <th className="p-2.5 text-end font-bold">{pick("إجراءات سريعة", "Quick Actions")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {paginatedStockRows.map((row) => (
                    <tr
                      key={row.product.id}
                      className={`hover:bg-muted/30 transition ${
                        row.status === "out"
                          ? "bg-rose-500/5"
                          : row.status === "low"
                            ? "bg-amber-500/5"
                            : ""
                      }`}
                    >
                      <td className="p-2.5 font-mono font-bold text-muted-foreground">
                        {row.product.sku}
                      </td>
                      <td className="p-2.5 font-bold text-foreground">
                        {pick(row.product.name.ar, row.product.name.en)}
                      </td>
                      <td className="p-2.5 text-muted-foreground">{row.categoryLabel}</td>
                      <td className="p-2.5 text-center font-mono font-black text-sm">
                        {editingQtyId === row.product.id ? (
                          <div className="inline-flex items-center gap-1">
                            <input
                              type="number"
                              min={0}
                              value={editingQtyVal}
                              onChange={(e) => setEditingQtyVal(e.target.value)}
                              className="w-16 rounded-lg border border-primary bg-background px-1.5 py-0.5 text-center font-mono text-xs"
                              autoFocus
                            />
                            <button
                              type="button"
                              onClick={async () => {
                                await setBranchOpeningStock(
                                  activeBranchId,
                                  row.product,
                                  Number(editingQtyVal) || 0,
                                  actorName
                                );
                                setEditingQtyId(null);
                                showToast(
                                  pick(
                                    `تم تحديث رصيد ${activeBranchObj.ar} بنجاح`,
                                    `Updated stock for ${activeBranchObj.en}`
                                  )
                                );
                              }}
                              className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold cursor-pointer"
                            >
                              ✓
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingQtyId(null)}
                              className="px-1.5 py-0.5 rounded bg-muted text-foreground text-[10px] cursor-pointer"
                            >
                              ✕
                            </button>
                          </div>
                        ) : isAdmin ? (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingQtyId(row.product.id);
                              setEditingQtyVal(String(row.qty));
                            }}
                            title={pick("تعديل رصيد الفرع الافتتاحي (للإدارة)", "Edit branch opening stock (Admin)")}
                            className="px-2.5 py-0.5 rounded-lg bg-primary/10 hover:bg-primary/20 text-primary font-mono font-black cursor-pointer"
                          >
                            {n(row.qty)}
                          </button>
                        ) : (
                          <span>{n(row.qty)}</span>
                        )}
                      </td>
                      <td className="p-2.5 text-center font-mono text-xs text-muted-foreground">
                        {n(row.centralQty)}
                      </td>
                      <td className="p-2.5 text-center">
                        {editingMinId === row.product.id ? (
                          <div className="inline-flex items-center gap-1">
                            <input
                              type="number"
                              min={0}
                              value={editingMinVal}
                              onChange={(e) => setEditingMinVal(e.target.value)}
                              className="w-16 rounded-lg border border-primary bg-background px-1.5 py-0.5 text-center font-mono text-xs"
                              autoFocus
                            />
                            <button
                              type="button"
                              onClick={async () => {
                                await setBranchMinStock(
                                  activeBranchId,
                                  row.product,
                                  Number(editingMinVal) || 0,
                                  actorName
                                );
                                setEditingMinId(null);
                                showToast(pick("تم تحديث حد التنبيه بنجاح", "Min stock threshold updated"));
                              }}
                              className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold cursor-pointer"
                            >
                              ✓
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingMinId(null)}
                              className="px-1.5 py-0.5 rounded bg-muted text-foreground text-[10px] cursor-pointer"
                            >
                              ✕
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              if (!canSubmitRequests) return;
                              setEditingMinId(row.product.id);
                              setEditingMinVal(String(row.minStock));
                            }}
                            title={pick("اضغط لتعديل حد التنبيه", "Click to edit min stock threshold")}
                            className="px-2 py-0.5 rounded-lg bg-muted/70 hover:bg-muted font-mono font-bold cursor-pointer"
                          >
                            {n(row.minStock)}
                          </button>
                        )}
                      </td>
                      <td className="p-2.5 text-center">
                        {row.status === "out" ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/15 text-rose-700 dark:text-rose-300">
                            <AlertTriangle className="w-3 h-3" />
                            {pick("نافذ", "Out")}
                          </span>
                        ) : row.status === "low" ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300">
                            <AlertTriangle className="w-3 h-3" />
                            {pick("منخفض", "Low")}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                            <CheckCircle2 className="w-3 h-3" />
                            {pick("متوفر", "OK")}
                          </span>
                        )}
                      </td>
                      <td className="p-2.5 text-end">
                        {canSubmitRequests && (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openCreateModal("replenishment", [row])}
                              className="px-2 py-1 rounded-lg bg-blue-500/10 hover:bg-blue-500/20 text-blue-700 dark:text-blue-300 text-[11px] font-bold cursor-pointer"
                              title={pick("طلب تزويد", "Request Restock")}
                            >
                              {pick("تزويد", "Restock")}
                            </button>
                            <button
                              type="button"
                              onClick={() => openCreateModal("return", [row])}
                              className="px-2 py-1 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 text-[11px] font-bold cursor-pointer"
                              title={pick("مرتجع", "Return")}
                            >
                              {pick("مرتجع", "Return")}
                            </button>
                            <button
                              type="button"
                              onClick={() => openCreateModal("adjustment", [row])}
                              className="px-2 py-1 rounded-lg bg-purple-500/10 hover:bg-purple-500/20 text-purple-700 dark:text-purple-300 text-[11px] font-bold cursor-pointer"
                              title={pick("تسوية", "Adjust")}
                            >
                              {pick("تسوية", "Adjust")}
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                  {filteredStockRows.length === 0 && (
                    <tr>
                      <td colSpan={8} className="p-8 text-center text-muted-foreground">
                        {pick("لا توجد أصناف مطابقة للبحث", "No matching items found")}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            {filteredStockRows.length > STOCK_PAGE_SIZE && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 bg-muted/20 px-4 py-2.5 text-xs font-bold">
                <span className="text-muted-foreground font-mono">
                  {pick(
                    `عرض ${(safeStockPage - 1) * STOCK_PAGE_SIZE + 1}–${Math.min(safeStockPage * STOCK_PAGE_SIZE, filteredStockRows.length)} من ${filteredStockRows.length} صنف`,
                    `Showing ${(safeStockPage - 1) * STOCK_PAGE_SIZE + 1}–${Math.min(safeStockPage * STOCK_PAGE_SIZE, filteredStockRows.length)} of ${filteredStockRows.length}`
                  )}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safeStockPage <= 1}
                    onClick={() => setStockPage((p) => Math.max(1, p - 1))}
                    className="rounded-lg border border-border bg-background px-3 py-1 hover:bg-muted disabled:opacity-40 cursor-pointer"
                  >
                    {pick("السابق", "Prev")}
                  </button>
                  <span className="px-2 font-mono text-foreground">
                    {safeStockPage} / {stockTotalPages}
                  </span>
                  <button
                    type="button"
                    disabled={safeStockPage >= stockTotalPages}
                    onClick={() => setStockPage((p) => Math.min(stockTotalPages, p + 1))}
                    className="rounded-lg border border-border bg-background px-3 py-1 hover:bg-muted disabled:opacity-40 cursor-pointer"
                  >
                    {pick("التالي", "Next")}
                  </button>
                </div>
              </div>
            )}
          </div>
        </Panel>
      )}

      {/* ================================================================= */}
      {/* TAB 2: MULTI-STAGE APPROVAL REQUESTS QUEUE                        */}
      {/* ================================================================= */}
      {subTab === "requests" && (
        <div className="space-y-4">
          {/* Filters */}
          <div className="flex flex-wrap items-center justify-between gap-2 bg-card border border-border/70 rounded-2xl p-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: "all", ar: "كل الأنواع", en: "All Types" },
                  { id: "replenishment", ar: "طلبات التزويد", en: "Replenishment" },
                  { id: "return", ar: "طلبات المرتجع", en: "Returns" },
                  { id: "adjustment", ar: "تسويات الجرد", en: "Adjustments" },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setReqTypeFilter(t.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    reqTypeFilter === t.id
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-background text-muted-foreground border-border hover:bg-muted"
                  }`}
                >
                  {pick(t.ar, t.en)}
                </button>
              ))}
            </div>

            <select
              value={reqStatusFilter}
              onChange={(e) => setReqStatusFilter(e.target.value as any)}
              className="rounded-xl border border-border bg-background px-3 py-1.5 text-xs font-bold"
            >
              <option value="all">{pick("كل المراحل والحالات", "All Stages")}</option>
              <option value="pending_approval">{pick("بانتظار الموافقة", "Pending Approval")}</option>
              <option value="approved">{pick("تمت الموافقة (جاهز للشحن)", "Approved")}</option>
              <option value="in_transit">{pick("قيد الشحن والنقل", "In Transit")}</option>
              <option value="completed">{pick("مكتمل", "Completed")}</option>
              <option value="rejected">{pick("مرفوض", "Rejected")}</option>
              <option value="cancelled">{pick("ملغي", "Cancelled")}</option>
            </select>
          </div>

          {/* Requests Cards */}
          {filteredRequests.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center space-y-2">
              <PackageCheck className="w-10 h-10 mx-auto text-muted-foreground/50" />
              <p className="text-sm font-bold text-foreground">
                {pick("لا توجد طلبات مخزون في هذه القائمة", "No branch inventory requests found")}
              </p>
              <p className="text-xs text-muted-foreground">
                {pick(
                  "يمكن لمدير الفرع إنشاء طلب تزويد أو مرتجع أو تسوية مخزون وسيمر بمراحل الاعتماد تلقائياً.",
                  "Branch managers can submit restock, return, or adjustment requests which flow through approval stages."
                )}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredRequests.map((req) => {
                const canDispatchThis =
                  req.status === "approved" &&
                  ((req.requestType === "replenishment" && canApproveRequests) ||
                    (req.requestType === "return" && canSubmitRequests));

                const canCompleteThis =
                  req.status === "in_transit" &&
                  ((req.requestType === "replenishment" && canSubmitRequests) ||
                    (req.requestType === "return" && canApproveRequests));

                return (
                  <div
                    key={req.id}
                    className="rounded-2xl border border-border/80 bg-card p-4 shadow-xs space-y-3"
                  >
                    {/* Header Row */}
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-black text-primary">
                            {req.id}
                          </span>
                          {renderTypeBadge(req.requestType)}
                          {renderStatusBadge(req.status)}
                          {req.priority === "urgent" && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-600 text-white">
                              {pick("عاجل", "URGENT")}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
                          <span className="font-bold text-foreground">
                            {pick(req.branchNameAr, req.branchNameEn)}
                          </span>
                          <span>•</span>
                          <span>
                            {pick("مقدم الطلب:", "Requested by:")} <strong>{req.requestedBy}</strong>
                          </span>
                          <span>•</span>
                          <span className="font-mono">
                            {new Date(req.requestedAt).toLocaleString()}
                          </span>
                          {req.driverName && (
                            <>
                              <span>•</span>
                              <span>
                                {pick("المندوب:", "Driver:")} <strong>{req.driverName}</strong>
                              </span>
                            </>
                          )}
                        </div>
                        {(req.reason || req.notes) && (
                          <p className="text-xs text-muted-foreground">
                            {req.reason && (
                              <span className="font-bold text-foreground">{req.reason}</span>
                            )}
                            {req.reason && req.notes && " — "}
                            {req.notes}
                          </p>
                        )}
                        {req.rejectionReason && (
                          <div className="rounded-lg bg-rose-500/10 border border-rose-500/25 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-bold">
                            {pick("سبب الرفض:", "Rejection Reason:")} {req.rejectionReason}
                          </div>
                        )}
                      </div>

                      {/* Stage Action Buttons */}
                      <div className="flex flex-wrap items-center gap-2">
                        {req.status === "pending_approval" && canApproveRequests && (
                          <>
                            <Btn
                              size="sm"
                              variant="solid"
                              onClick={() => openApproveModal(req)}
                              className="gap-1.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              {pick("موافقة واعتماد", "Approve")}
                            </Btn>
                            <Btn
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setRejectModalReq(req);
                                setRejectReasonInput("");
                              }}
                              className="gap-1.5 text-xs text-rose-600 border-rose-500/40 hover:bg-rose-500/10"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              {pick("رفض", "Reject")}
                            </Btn>
                          </>
                        )}

                        {canDispatchThis && (
                          <Btn
                            size="sm"
                            variant="solid"
                            onClick={() => openDispatchModal(req)}
                            className="gap-1.5 text-xs"
                          >
                            <Truck className="w-3.5 h-3.5" />
                            {req.requestType === "return"
                              ? pick("تسليم المرتجع للمندوب", "Dispatch Return")
                              : pick("شحن الأصناف للفرع", "Dispatch Shipment")}
                          </Btn>
                        )}

                        {canCompleteThis && (
                          <Btn
                            size="sm"
                            variant="solid"
                            onClick={() => openReceiveModal(req)}
                            className="gap-1.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                          >
                            <PackageCheck className="w-3.5 h-3.5" />
                            {req.requestType === "return"
                              ? pick("تأكيد استلام المرتجع بالمخزن", "Confirm Return Receipt")
                              : pick("تأكيد الاستلام وتحديث الرصيد", "Confirm Receipt")}
                          </Btn>
                        )}

                        {req.status === "pending_approval" && canSubmitRequests && (
                          <Btn
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              cancelRequest(req.id, {
                                cancelledBy: actorName,
                                note: pick("تم الإلغاء بواسطة مقدم الطلب", "Cancelled by requester"),
                              })
                            }
                            className="text-xs text-muted-foreground"
                          >
                            {pick("إلغاء", "Cancel")}
                          </Btn>
                        )}
                      </div>
                    </div>

                    {/* Visual Approval Stages Stepper */}
                    {renderApprovalStepper(req)}

                    {/* Items Summary Table */}
                    <div className="overflow-x-auto rounded-xl border border-border/60">
                      <table className="w-full text-xs">
                        <thead className="bg-muted/40 text-muted-foreground border-b border-border/60">
                          <tr>
                            <th className="p-2 text-start">{pick("الصنف", "Item")}</th>
                            <th className="p-2 text-center">{pick("الرصيد وقت الطلب", "Stock Then")}</th>
                            <th className="p-2 text-center">
                              {req.requestType === "adjustment"
                                ? pick("الرصيد المقترح", "Target Qty")
                                : pick("المطلوب", "Requested")}
                            </th>
                            <th className="p-2 text-center">{pick("المعتمد", "Approved")}</th>
                            {req.requestType !== "adjustment" && (
                              <>
                                <th className="p-2 text-center">{pick("المشحون", "Dispatched")}</th>
                                <th className="p-2 text-center">{pick("المستلم", "Received")}</th>
                              </>
                            )}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border/40">
                          {req.items.map((it) => (
                            <tr key={it.productId}>
                              <td className="p-2 font-bold">
                                <span className="font-mono text-[10px] text-muted-foreground me-1.5">
                                  {it.sku}
                                </span>
                                {pick(it.name.ar, it.name.en)}
                              </td>
                              <td className="p-2 text-center font-mono text-muted-foreground">
                                {n(it.currentQty)}
                              </td>
                              <td className="p-2 text-center font-mono font-bold">
                                {req.requestType === "adjustment"
                                  ? n(it.targetQty ?? it.currentQty)
                                  : n(it.requestedQty)}
                              </td>
                              <td className="p-2 text-center font-mono font-bold text-emerald-700 dark:text-emerald-300">
                                {req.status === "pending_approval" ? "—" : n(it.approvedQty)}
                              </td>
                              {req.requestType !== "adjustment" && (
                                <>
                                  <td className="p-2 text-center font-mono">
                                    {req.status === "in_transit" || req.status === "completed"
                                      ? n(it.dispatchedQty)
                                      : "—"}
                                  </td>
                                  <td className="p-2 text-center font-mono font-black text-primary">
                                    {req.status === "completed" ? n(it.receivedQty) : "—"}
                                  </td>
                                </>
                              )}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* Footer: Total Value + Approval History Toggle */}
                    <div className="flex items-center justify-between text-[11px] pt-1">
                      <span className="text-muted-foreground">
                        {pick("إجمالي القيمة التقديرية:", "Estimated Value:")}{" "}
                        <strong className="font-mono text-foreground">{money(req.totalValue)}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedHistoryId(expandedHistoryId === req.id ? null : req.id)
                        }
                        className="inline-flex items-center gap-1 font-bold text-primary hover:underline cursor-pointer"
                      >
                        <History className="w-3.5 h-3.5" />
                        {pick(
                          `سجل مراحل الموافقة (${req.approvalHistory.length})`,
                          `Approval Audit Log (${req.approvalHistory.length})`
                        )}
                      </button>
                    </div>

                    {expandedHistoryId === req.id && (
                      <div className="rounded-xl bg-muted/40 border border-border/60 p-3 space-y-2">
                        {req.approvalHistory.map((log, idx) => (
                          <div
                            key={idx}
                            className="flex flex-wrap items-center justify-between gap-2 text-[11px] border-b last:border-b-0 border-border/40 pb-1.5 last:pb-0"
                          >
                            <div className="flex items-center gap-2">
                              <Clock className="w-3 h-3 text-muted-foreground" />
                              <span className="font-bold uppercase text-primary">{log.stage}</span>
                              <span className="font-bold text-foreground">{log.actor}</span>
                              {log.actorRole && (
                                <span className="text-muted-foreground">({log.actorRole})</span>
                              )}
                              {log.note && (
                                <span className="text-muted-foreground">— {log.note}</span>
                              )}
                            </div>
                            <span className="font-mono text-[10px] text-muted-foreground">
                              {new Date(log.at).toLocaleString()}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL 1: CREATE REQUEST (RESTOCK / RETURN / ADJUSTMENT)           */}
      {/* ================================================================= */}
      {createType && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-2xl rounded-2xl border border-border bg-card p-5 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <h3 className="text-base font-black text-foreground">
                  {createType === "replenishment"
                    ? pick("طلب تزويد مخزون للفرع", "New Branch Replenishment Request")
                    : createType === "return"
                      ? pick("طلب مرتجع أصناف للمخزن الرئيسي", "New Branch Return Request")
                      : pick("طلب تسوية رصيد مخزون الفرع", "New Branch Stock Adjustment Request")}
                </h3>
                <p className="text-xs text-muted-foreground">
                  {pick(
                    "سيدخل الطلب في مرحلة موافقة الإدارة أولاً قبل التنفيذ وتعديل الأرصدة.",
                    "This request will go through Admin approval stages before stock is updated."
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCreateType(null)}
                className="p-1.5 rounded-lg hover:bg-muted cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-bold mb-1">
                  {createType === "return"
                    ? pick("المخزن المستلم للمرتجع", "Destination Warehouse")
                    : pick("المخزن المصدر / المطبخ المركزي", "Source Warehouse")}
                </label>
                <select
                  value={reqWarehouseId}
                  onChange={(e) => setReqWarehouseId(e.target.value)}
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 font-medium"
                >
                  {warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {pick(w.name.ar, w.name.en)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold mb-1">{pick("الأولوية", "Priority")}</label>
                <select
                  value={reqPriority}
                  onChange={(e) => setReqPriority(e.target.value as "normal" | "urgent")}
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 font-medium"
                >
                  <option value="normal">{pick("عادي", "Normal")}</option>
                  <option value="urgent">{pick("عاجل (نقص حاد)", "Urgent (Critical Stock)")}</option>
                </select>
              </div>

              {createType === "return" && (
                <>
                  <div>
                    <label className="block font-bold mb-1">{pick("سبب المرتجع", "Return Reason")}</label>
                    <select
                      value={reqReason}
                      onChange={(e) => setReqReason(e.target.value)}
                      className="w-full rounded-xl border border-border bg-background px-3 py-2 font-medium"
                    >
                      {RETURN_REASONS.map((r) => (
                        <option key={r.id} value={r.id}>
                          {pick(r.ar, r.en)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold mb-1">{pick("التصرف بالمرتجع", "Disposition")}</label>
                    <select
                      value={reqDisposition}
                      onChange={(e) => setReqDisposition(e.target.value as "restock" | "spoilage")}
                      className="w-full rounded-xl border border-border bg-background px-3 py-2 font-medium"
                    >
                      <option value="restock">{pick("إعادة لرصيد المخزن الرئيسي", "Restock to Main Warehouse")}</option>
                      <option value="spoilage">{pick("إعدام / هالك غير صالح للبيع", "Spoilage / Write-off")}</option>
                    </select>
                  </div>
                </>
              )}

              {createType === "adjustment" && (
                <div className="sm:col-span-2">
                  <label className="block font-bold mb-1">{pick("سبب التسوية", "Adjustment Reason")}</label>
                  <select
                    value={reqReason}
                    onChange={(e) => setReqReason(e.target.value)}
                    className="w-full rounded-xl border border-border bg-background px-3 py-2 font-medium"
                  >
                    {ADJUSTMENT_REASONS.map((r) => (
                      <option key={r.id} value={r.id}>
                        {pick(r.ar, r.en)}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Add Item Row */}
            <div className="flex flex-wrap items-end gap-2 rounded-xl bg-muted/40 border border-border/70 p-3 text-xs">
              <div className="flex-1 min-w-[200px]">
                <label className="block font-bold mb-1">{pick("إضافة صنف", "Add Item")}</label>
                <select
                  value={selectedProdId}
                  onChange={(e) => setSelectedProdId(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-2.5 py-2"
                >
                  {branchStockRows.map((r) => (
                    <option key={r.product.id} value={r.product.id}>
                      {r.product.sku} — {pick(r.product.name.ar, r.product.name.en)} ({pick("الرصيد:", "Qty:")} {r.qty})
                    </option>
                  ))}
                </select>
              </div>
              <div className="w-28">
                <label className="block font-bold mb-1">
                  {createType === "adjustment"
                    ? pick("الرصيد الفعلي", "Actual Qty")
                    : pick("الكمية", "Quantity")}
                </label>
                <input
                  type="number"
                  min={createType === "adjustment" ? 0 : 1}
                  value={itemQtyInput}
                  onChange={(e) => setItemQtyInput(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-2.5 py-2 font-mono"
                />
              </div>
              <Btn type="button" size="sm" onClick={addDraftItem} className="gap-1">
                <Plus className="w-3.5 h-3.5" />
                {pick("إضافة", "Add")}
              </Btn>
            </div>

            {/* Draft Items List */}
            {draftItems.length > 0 && (
              <div className="rounded-xl border border-border overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-muted/50 text-muted-foreground border-b border-border">
                    <tr>
                      <th className="p-2 text-start">{pick("الصنف", "Item")}</th>
                      <th className="p-2 text-center">{pick("الرصيد الحالي", "Current")}</th>
                      <th className="p-2 text-center">
                        {createType === "adjustment"
                          ? pick("الرصيد الجديد", "New Target")
                          : pick("الكمية المطلوبة", "Qty")}
                      </th>
                      <th className="p-2 text-center"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {draftItems.map((it) => (
                      <tr key={it.productId}>
                        <td className="p-2 font-bold">
                          <span className="font-mono text-[10px] text-muted-foreground me-1">
                            {it.sku}
                          </span>
                          {pick(it.name.ar, it.name.en)}
                        </td>
                        <td className="p-2 text-center font-mono">{n(it.currentQty)}</td>
                        <td className="p-2 text-center">
                          <input
                            type="number"
                            min={createType === "adjustment" ? 0 : 1}
                            value={createType === "adjustment" ? (it.targetQty ?? it.currentQty) : it.requestedQty}
                            onChange={(e) => {
                              const val = Math.max(0, Number(e.target.value) || 0);
                              setDraftItems((prev) =>
                                prev.map((row) =>
                                  row.productId === it.productId
                                    ? {
                                        ...row,
                                        requestedQty: createType === "adjustment" ? val - row.currentQty : val,
                                        targetQty: createType === "adjustment" ? val : undefined,
                                      }
                                    : row
                                )
                              );
                            }}
                            className="w-20 rounded-lg border border-border bg-background px-2 py-1 text-center font-mono font-bold"
                          />
                        </td>
                        <td className="p-2 text-center">
                          <button
                            type="button"
                            onClick={() =>
                              setDraftItems((prev) => prev.filter((x) => x.productId !== it.productId))
                            }
                            className="text-rose-600 hover:bg-rose-500/10 p-1 rounded cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold mb-1">{pick("ملاحظات إضافية", "Additional Notes")}</label>
              <textarea
                rows={2}
                value={reqNotes}
                onChange={(e) => setReqNotes(e.target.value)}
                placeholder={pick("أضف أي تفاصيل لمسؤول المخزن أو الإدارة...", "Optional notes for approval...")}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-border">
              <Btn variant="outline" onClick={() => setCreateType(null)}>
                {pick("إلغاء", "Cancel")}
              </Btn>
              <Btn
                variant="solid"
                disabled={submitting || draftItems.length === 0}
                onClick={handleSubmitRequest}
              >
                {pick("إرسال للموافقة", "Submit for Approval")}
              </Btn>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL 2: ADMIN APPROVE STAGE                                      */}
      {/* ================================================================= */}
      {approveModalReq && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-border bg-card p-5 shadow-2xl space-y-4">
            <h3 className="text-base font-black">
              {pick(`موافقة واعتماد الطلب ${approveModalReq.id}`, `Approve Request ${approveModalReq.id}`)}
            </h3>
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {approveModalReq.items.map((it) => (
                <div
                  key={it.productId}
                  className="flex items-center justify-between gap-2 rounded-xl border border-border/70 p-2.5 text-xs"
                >
                  <div>
                    <div className="font-bold">{pick(it.name.ar, it.name.en)}</div>
                    <div className="text-[10px] text-muted-foreground font-mono">
                      {it.sku} •{" "}
                      {approveModalReq.requestType === "adjustment"
                        ? `${pick("الحالي", "Curr")}: ${it.currentQty} → ${pick("المقترح", "Target")}: ${it.targetQty}`
                        : `${pick("المطلوب", "Req")}: ${it.requestedQty}`}
                    </div>
                  </div>
                  <input
                    type="number"
                    min={0}
                    value={approveQtyMap[it.productId] ?? it.requestedQty}
                    onChange={(e) =>
                      setApproveQtyMap((prev) => ({
                        ...prev,
                        [it.productId]: Math.max(0, Number(e.target.value) || 0),
                      }))
                    }
                    className="w-24 rounded-lg border border-border bg-background px-2 py-1 text-center font-mono font-bold"
                  />
                </div>
              ))}
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">{pick("ملاحظة الاعتماد (اختياري)", "Approval Note")}</label>
              <input
                type="text"
                value={approveNote}
                onChange={(e) => setApproveNote(e.target.value)}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Btn variant="outline" onClick={() => setApproveModalReq(null)}>
                {pick("إلغاء", "Cancel")}
              </Btn>
              <Btn
                variant="solid"
                onClick={handleConfirmApprove}
                className="bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                {pick("تأكيد الموافقة", "Confirm Approval")}
              </Btn>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL 3: REJECT STAGE                                             */}
      {/* ================================================================= */}
      {rejectModalReq && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-5 shadow-2xl space-y-4">
            <h3 className="text-base font-black text-rose-600">
              {pick(`رفض الطلب ${rejectModalReq.id}`, `Reject Request ${rejectModalReq.id}`)}
            </h3>
            <div>
              <label className="block text-xs font-bold mb-1">
                {pick("سبب الرفض (إلزامي)", "Rejection Reason (Required)")}
              </label>
              <textarea
                rows={3}
                value={rejectReasonInput}
                onChange={(e) => setRejectReasonInput(e.target.value)}
                placeholder={pick("اكتب سبب الرفض ليظهر لمدير الفرع...", "Enter reason for rejection...")}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Btn variant="outline" onClick={() => setRejectModalReq(null)}>
                {pick("إلغاء", "Cancel")}
              </Btn>
              <Btn
                variant="solid"
                disabled={!rejectReasonInput.trim()}
                onClick={handleConfirmReject}
                className="bg-rose-600 hover:bg-rose-700 text-white"
              >
                {pick("تأكيد الرفض", "Confirm Rejection")}
              </Btn>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL 4: DISPATCH STAGE                                           */}
      {/* ================================================================= */}
      {dispatchModalReq && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-border bg-card p-5 shadow-2xl space-y-4">
            <h3 className="text-base font-black">
              {dispatchModalReq.requestType === "return"
                ? pick(`تسليم المرتجع ${dispatchModalReq.id} للمندوب`, `Dispatch Return ${dispatchModalReq.id}`)
                : pick(`شحن الطلب ${dispatchModalReq.id} للفرع`, `Dispatch Shipment ${dispatchModalReq.id}`)}
            </h3>
            <div>
              <label className="block text-xs font-bold mb-1">
                {pick("اسم السائق / مندوب التوصيل", "Driver / Courier Name")}
              </label>
              <input
                type="text"
                value={dispatchDriver}
                onChange={(e) => setDispatchDriver(e.target.value)}
                placeholder={pick("مثال: أحمد علي — سيارة 142", "e.g. Ahmed Ali — Van 142")}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs"
              />
            </div>
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {dispatchModalReq.items.map((it) => (
                <div
                  key={it.productId}
                  className="flex items-center justify-between gap-2 rounded-xl border border-border/70 p-2.5 text-xs"
                >
                  <div>
                    <div className="font-bold">{pick(it.name.ar, it.name.en)}</div>
                    <div className="text-[10px] text-muted-foreground font-mono">
                      {pick("المعتمد:", "Approved:")} {it.approvedQty}
                    </div>
                  </div>
                  <input
                    type="number"
                    min={0}
                    value={dispatchQtyMap[it.productId] ?? it.approvedQty}
                    onChange={(e) =>
                      setDispatchQtyMap((prev) => ({
                        ...prev,
                        [it.productId]: Math.max(0, Number(e.target.value) || 0),
                      }))
                    }
                    className="w-24 rounded-lg border border-border bg-background px-2 py-1 text-center font-mono font-bold"
                  />
                </div>
              ))}
            </div>
            <div className="flex justify-end gap-2">
              <Btn variant="outline" onClick={() => setDispatchModalReq(null)}>
                {pick("إلغاء", "Cancel")}
              </Btn>
              <Btn variant="solid" onClick={handleConfirmDispatch}>
                {pick("تأكيد الشحن (قيد النقل)", "Confirm Dispatch")}
              </Btn>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL 5: CONFIRM RECEIPT STAGE                                    */}
      {/* ================================================================= */}
      {receiveModalReq && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-border bg-card p-5 shadow-2xl space-y-4">
            <h3 className="text-base font-black">
              {pick(`تأكيد الاستلام الفعلي — ${receiveModalReq.id}`, `Confirm Actual Receipt — ${receiveModalReq.id}`)}
            </h3>
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {receiveModalReq.items.map((it) => (
                <div
                  key={it.productId}
                  className="flex items-center justify-between gap-2 rounded-xl border border-border/70 p-2.5 text-xs"
                >
                  <div>
                    <div className="font-bold">{pick(it.name.ar, it.name.en)}</div>
                    <div className="text-[10px] text-muted-foreground font-mono">
                      {pick("المشحون:", "Dispatched:")} {it.dispatchedQty}
                    </div>
                  </div>
                  <input
                    type="number"
                    min={0}
                    value={receiveQtyMap[it.productId] ?? it.dispatchedQty}
                    onChange={(e) =>
                      setReceiveQtyMap((prev) => ({
                        ...prev,
                        [it.productId]: Math.max(0, Number(e.target.value) || 0),
                      }))
                    }
                    className="w-24 rounded-lg border border-border bg-background px-2 py-1 text-center font-mono font-bold"
                  />
                </div>
              ))}
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">{pick("ملاحظة الاستلام (اختياري)", "Receipt Note")}</label>
              <input
                type="text"
                value={receiveNote}
                onChange={(e) => setReceiveNote(e.target.value)}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Btn variant="outline" onClick={() => setReceiveModalReq(null)}>
                {pick("إلغاء", "Cancel")}
              </Btn>
              <Btn
                variant="solid"
                onClick={handleConfirmReceive}
                className="bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                {pick("تأكيد الاستلام وتحديث المخزون", "Confirm Receipt & Update Stock")}
              </Btn>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
