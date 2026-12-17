import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { InventoryProduct } from "@/lib/inventory-store";

export type BranchRequestType = "replenishment" | "return" | "adjustment";

export type BranchApprovalStatus =
  | "pending_approval"
  | "approved"
  | "in_transit"
  | "completed"
  | "rejected"
  | "cancelled";

export interface BranchStockRecord {
  id: string; // `${branchId}::${productId}`
  branchId: string;
  productId: string;
  sku: string;
  qty: number;
  minStock: number;
  updatedBy?: string | undefined;
  updatedAt: string;
}

export interface BranchRequestItem {
  productId: string;
  sku: string;
  name: { ar: string; en: string };
  currentQty: number;
  requestedQty: number; // For adjustment: requested delta (can be + or -) or target qty stored cleanly
  targetQty?: number | undefined; // Used for adjustment requests
  approvedQty: number;
  dispatchedQty: number;
  receivedQty: number;
  unitCost: number;
}

export interface ApprovalStageLog {
  stage:
    | "submitted"
    | "approved"
    | "in_transit"
    | "completed"
    | "rejected"
    | "cancelled";
  actor: string;
  actorRole?: string | undefined;
  at: string;
  note?: string | undefined;
}

export interface BranchInventoryRequest {
  id: string;
  branchId: string;
  branchNameAr: string;
  branchNameEn: string;
  warehouseId?: string | undefined;
  requestType: BranchRequestType;
  status: BranchApprovalStatus;
  priority: "normal" | "urgent";
  reason?: string | undefined;
  disposition?: "restock" | "spoilage" | undefined;
  notes?: string | undefined;
  items: BranchRequestItem[];
  totalValue: number;
  requestedBy: string;
  requestedByRole?: string | undefined;
  requestedAt: string;
  approvedBy?: string | undefined;
  approvedAt?: string | undefined;
  dispatchedBy?: string | undefined;
  driverName?: string | undefined;
  dispatchedAt?: string | undefined;
  receivedBy?: string | undefined;
  receivedAt?: string | undefined;
  rejectedBy?: string | undefined;
  rejectedAt?: string | undefined;
  rejectionReason?: string | undefined;
  approvalHistory: ApprovalStageLog[];
}

const STOCK_STORAGE_KEY = "wazeer_branch_inventory_v1";
const REQ_STORAGE_KEY = "wazeer_branch_inventory_requests_v1";

let stockMap = new Map<string, BranchStockRecord>();
let requestsList: BranchInventoryRequest[] = [];
let initialized = false;
const listeners = new Set<() => void>();

function emit() {
  for (const fn of listeners) fn();
}

function loadLocal() {
  if (typeof window === "undefined") return;
  try {
    const rawStock = localStorage.getItem(STOCK_STORAGE_KEY);
    if (rawStock) {
      const parsed: BranchStockRecord[] = JSON.parse(rawStock);
      if (Array.isArray(parsed)) {
        stockMap = new Map(parsed.map((r) => [r.id, r]));
      }
    }
  } catch {
    // ignore
  }
  try {
    const rawReqs = localStorage.getItem(REQ_STORAGE_KEY);
    if (rawReqs) {
      const parsed: BranchInventoryRequest[] = JSON.parse(rawReqs);
      if (Array.isArray(parsed)) {
        requestsList = parsed;
      }
    }
  } catch {
    // ignore
  }
}

function saveLocal() {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STOCK_STORAGE_KEY, JSON.stringify(Array.from(stockMap.values())));
    localStorage.setItem(REQ_STORAGE_KEY, JSON.stringify(requestsList));
  } catch {
    // ignore quota errors
  }
}

async function fetchFromSupabase() {
  try {
    const [stockRes, reqRes] = await Promise.all([
      (supabase as any).from("branch_inventory").select("*"),
      (supabase as any)
        .from("branch_inventory_requests")
        .select("*")
        .order("created_at", { ascending: false }),
    ]);

    if (!stockRes.error && Array.isArray(stockRes.data)) {
      const nextMap = new Map<string, BranchStockRecord>();
      for (const row of stockRes.data) {
        const rec: BranchStockRecord = {
          id: row.id,
          branchId: row.branch_id,
          productId: row.product_id,
          sku: row.sku,
          qty: Number(row.qty ?? 0),
          minStock: Number(row.min_stock ?? 5),
          updatedBy: row.updated_by || undefined,
          updatedAt: row.updated_at || row.created_at || new Date().toISOString(),
        };
        nextMap.set(rec.id, rec);
      }
      if (nextMap.size > 0 || stockMap.size === 0) {
        stockMap = nextMap;
      }
    }

    if (!reqRes.error && Array.isArray(reqRes.data)) {
      const mapped: BranchInventoryRequest[] = reqRes.data.map((row: any) => ({
        id: row.id,
        branchId: row.branch_id,
        branchNameAr: row.branch_name_ar || row.branch_id,
        branchNameEn: row.branch_name_en || row.branch_id,
        warehouseId: row.warehouse_id || undefined,
        requestType: row.request_type,
        status: row.status,
        priority: row.priority || "normal",
        reason: row.reason || undefined,
        disposition: row.disposition || undefined,
        notes: row.notes || undefined,
        items: Array.isArray(row.items) ? row.items : [],
        totalValue: Number(row.total_value || 0),
        requestedBy: row.requested_by || "",
        requestedByRole: row.requested_by_role || undefined,
        requestedAt: row.requested_at || row.created_at,
        approvedBy: row.approved_by || undefined,
        approvedAt: row.approved_at || undefined,
        dispatchedBy: row.dispatched_by || undefined,
        driverName: row.driver_name || undefined,
        dispatchedAt: row.dispatched_at || undefined,
        receivedBy: row.received_by || undefined,
        receivedAt: row.received_at || undefined,
        rejectedBy: row.rejected_by || undefined,
        rejectedAt: row.rejected_at || undefined,
        rejectionReason: row.rejection_reason || undefined,
        approvalHistory: Array.isArray(row.approval_history) ? row.approval_history : [],
      }));
      if (mapped.length > 0 || requestsList.length === 0) {
        requestsList = mapped;
      }
    }

    saveLocal();
    emit();
  } catch {
    // keep local cache when table not yet migrated or offline
  }
}

function makeStockKey(branchId: string, productId: string): string {
  return `${branchId}::${productId}`;
}

async function upsertBranchStockRecord(rec: BranchStockRecord) {
  stockMap.set(rec.id, rec);
  saveLocal();
  emit();

  try {
    await (supabase as any).from("branch_inventory").upsert(
      {
        id: rec.id,
        branch_id: rec.branchId,
        product_id: rec.productId,
        sku: rec.sku,
        qty: rec.qty,
        min_stock: rec.minStock,
        updated_by: rec.updatedBy || null,
        updated_at: rec.updatedAt,
      },
      { onConflict: "id" }
    );
  } catch {
    // local cache already updated
  }
}

async function persistRequestUpdate(req: BranchInventoryRequest) {
  requestsList = requestsList.map((r) => (r.id === req.id ? req : r));
  saveLocal();
  emit();

  try {
    await (supabase as any)
      .from("branch_inventory_requests")
      .update({
        status: req.status,
        items: req.items,
        total_value: req.totalValue,
        approved_by: req.approvedBy || null,
        approved_at: req.approvedAt || null,
        dispatched_by: req.dispatchedBy || null,
        driver_name: req.driverName || null,
        dispatched_at: req.dispatchedAt || null,
        received_by: req.receivedBy || null,
        received_at: req.receivedAt || null,
        rejected_by: req.rejectedBy || null,
        rejected_at: req.rejectedAt || null,
        rejection_reason: req.rejectionReason || null,
        approval_history: req.approvalHistory,
        updated_at: new Date().toISOString(),
      })
      .eq("id", req.id);
  } catch {
    // local cache already updated
  }
}

function computeItemsTotalValue(items: BranchRequestItem[], type: BranchRequestType): number {
  return Math.round(
    items.reduce((sum, it) => {
      const qty =
        type === "adjustment"
          ? Math.abs((it.targetQty ?? it.currentQty) - it.currentQty)
          : it.receivedQty > 0
            ? it.receivedQty
            : it.dispatchedQty > 0
              ? it.dispatchedQty
              : it.approvedQty > 0
                ? it.approvedQty
                : it.requestedQty;
      return sum + qty * (Number(it.unitCost) || 0);
    }, 0) * 100
  ) / 100;
}

export function useBranchInventoryStore() {
  const [, setTick] = useState(0);

  useEffect(() => {
    const listener = () => setTick((t) => t + 1);
    listeners.add(listener);
    if (!initialized) {
      initialized = true;
      loadLocal();
      emit();
      void fetchFromSupabase();
    }
    return () => {
      listeners.delete(listener);
    };
  }, []);

  const refresh = useCallback(async () => {
    await fetchFromSupabase();
  }, []);

  /**
   * Returns strictly isolated per-branch stock qty & minStock for a given branch + product.
   * Each branch starts at 0 until stock is allocated or received via approved replenishment/adjustment.
   */
  const getBranchStock = useCallback(
    (branchId: string, product: Pick<InventoryProduct, "id" | "sku" | "qty" | "minStock">) => {
      const rec = stockMap.get(makeStockKey(branchId, product.id));
      if (rec) {
        return {
          qty: rec.qty,
          minStock: rec.minStock,
          hasBranchRecord: true,
          updatedAt: rec.updatedAt,
        };
      }
      return {
        qty: 0,
        minStock: Number(product.minStock ?? 5),
        hasBranchRecord: false,
        updatedAt: undefined,
      };
    },
    []
  );

  const setBranchMinStock = useCallback(
    async (
      branchId: string,
      product: Pick<InventoryProduct, "id" | "sku" | "qty" | "minStock">,
      newMinStock: number,
      updatedBy: string
    ) => {
      const key = makeStockKey(branchId, product.id);
      const existing = stockMap.get(key);
      const rec: BranchStockRecord = {
        id: key,
        branchId,
        productId: product.id,
        sku: product.sku,
        qty: existing ? existing.qty : 0,
        minStock: Math.max(0, Number(newMinStock) || 0),
        updatedBy,
        updatedAt: new Date().toISOString(),
      };
      await upsertBranchStockRecord(rec);
    },
    []
  );

  /**
   * Admin opening stock allocation for a specific branch (does not affect other branches).
   */
  const setBranchOpeningStock = useCallback(
    async (
      branchId: string,
      product: Pick<InventoryProduct, "id" | "sku" | "minStock">,
      newQty: number,
      updatedBy: string
    ) => {
      const key = makeStockKey(branchId, product.id);
      const existing = stockMap.get(key);
      const rec: BranchStockRecord = {
        id: key,
        branchId,
        productId: product.id,
        sku: product.sku,
        qty: Math.max(0, Math.round((Number(newQty) || 0) * 1000) / 1000),
        minStock: existing ? existing.minStock : Number(product.minStock ?? 5),
        updatedBy,
        updatedAt: new Date().toISOString(),
      };
      await upsertBranchStockRecord(rec);
    },
    []
  );

  /**
   * Deducts sold quantity strictly from the selling branch's own stock balance (called on POS checkout).
   */
  const deductBranchStock = useCallback(
    async (
      branchId: string,
      product: Pick<InventoryProduct, "id" | "sku" | "minStock">,
      qtySold: number,
      updatedBy?: string
    ) => {
      if (!branchId || qtySold <= 0) return;
      const key = makeStockKey(branchId, product.id);
      const existing = stockMap.get(key);
      const currentQty = existing ? existing.qty : 0;
      const nextQty = Math.max(0, Math.round((currentQty - qtySold) * 1000) / 1000);
      await upsertBranchStockRecord({
        id: key,
        branchId,
        productId: product.id,
        sku: product.sku,
        qty: nextQty,
        minStock: existing ? existing.minStock : Number(product.minStock ?? 5),
        updatedBy: updatedBy || "POS Checkout",
        updatedAt: new Date().toISOString(),
      });
    },
    []
  );

  const createRequest = useCallback(
    async (params: {
      branchId: string;
      branchNameAr: string;
      branchNameEn: string;
      warehouseId?: string | undefined;
      requestType: BranchRequestType;
      priority?: "normal" | "urgent";
      reason?: string | undefined;
      disposition?: "restock" | "spoilage" | undefined;
      notes?: string | undefined;
      items: BranchRequestItem[];
      requestedBy: string;
      requestedByRole?: string | undefined;
    }): Promise<BranchInventoryRequest> => {
      const prefix =
        params.requestType === "replenishment"
          ? "BRQ"
          : params.requestType === "return"
            ? "BRT"
            : "BAD";
      const id = `${prefix}-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`;
      const now = new Date().toISOString();
      const totalValue = computeItemsTotalValue(params.items, params.requestType);

      const req: BranchInventoryRequest = {
        id,
        branchId: params.branchId,
        branchNameAr: params.branchNameAr,
        branchNameEn: params.branchNameEn,
        warehouseId: params.warehouseId,
        requestType: params.requestType,
        status: "pending_approval",
        priority: params.priority || "normal",
        reason: params.reason,
        disposition: params.disposition,
        notes: params.notes,
        items: params.items,
        totalValue,
        requestedBy: params.requestedBy,
        requestedByRole: params.requestedByRole,
        requestedAt: now,
        approvalHistory: [
          {
            stage: "submitted",
            actor: params.requestedBy,
            actorRole: params.requestedByRole,
            at: now,
            note: params.notes || params.reason || undefined,
          },
        ],
      };

      requestsList = [req, ...requestsList];
      saveLocal();
      emit();

      try {
        await (supabase as any).from("branch_inventory_requests").insert({
          id: req.id,
          branch_id: req.branchId,
          branch_name_ar: req.branchNameAr,
          branch_name_en: req.branchNameEn,
          warehouse_id: req.warehouseId || null,
          request_type: req.requestType,
          status: req.status,
          priority: req.priority,
          reason: req.reason || null,
          disposition: req.disposition || null,
          notes: req.notes || null,
          items: req.items,
          total_value: req.totalValue,
          requested_by: req.requestedBy,
          requested_by_role: req.requestedByRole || null,
          requested_at: req.requestedAt,
          approval_history: req.approvalHistory,
        });
      } catch {
        // local cache already updated
      }

      return req;
    },
    []
  );

  const approveRequest = useCallback(
    async (
      id: string,
      params: {
        approvedBy: string;
        approvedByRole?: string | undefined;
        approvedQtyMap?: Record<string, number> | undefined;
        note?: string | undefined;
      }
    ): Promise<BranchInventoryRequest | undefined> => {
      const existing = requestsList.find((r) => r.id === id);
      if (!existing || existing.status !== "pending_approval") return undefined;

      const now = new Date().toISOString();
      const updatedItems = existing.items.map((it) => {
        if (existing.requestType === "adjustment") {
          const target =
            params.approvedQtyMap && params.approvedQtyMap[it.productId] !== undefined
              ? Math.max(0, Number(params.approvedQtyMap[it.productId]))
              : it.targetQty ?? it.currentQty;
          return {
            ...it,
            targetQty: target,
            approvedQty: target,
            receivedQty: target,
          };
        }
        const qty =
          params.approvedQtyMap && params.approvedQtyMap[it.productId] !== undefined
            ? Math.max(0, Number(params.approvedQtyMap[it.productId]))
            : it.requestedQty;
        return {
          ...it,
          approvedQty: qty,
          dispatchedQty: qty,
        };
      });

      const isAdjustment = existing.requestType === "adjustment";
      const nextStatus: BranchApprovalStatus = isAdjustment ? "completed" : "approved";

      const history: ApprovalStageLog[] = [
        ...existing.approvalHistory,
        {
          stage: "approved",
          actor: params.approvedBy,
          actorRole: params.approvedByRole,
          at: now,
          note: params.note,
        },
        ...(isAdjustment
          ? [
              {
                stage: "completed" as const,
                actor: params.approvedBy,
                actorRole: params.approvedByRole,
                at: now,
                note: "Stock balance updated upon approval",
              },
            ]
          : []),
      ];

      const updated: BranchInventoryRequest = {
        ...existing,
        status: nextStatus,
        items: updatedItems,
        totalValue: computeItemsTotalValue(updatedItems, existing.requestType),
        approvedBy: params.approvedBy,
        approvedAt: now,
        receivedBy: isAdjustment ? params.approvedBy : existing.receivedBy,
        receivedAt: isAdjustment ? now : existing.receivedAt,
        approvalHistory: history,
      };

      // If adjustment, immediately apply new stock balance to branch_inventory
      if (isAdjustment) {
        for (const it of updatedItems) {
          const key = makeStockKey(existing.branchId, it.productId);
          const cur = stockMap.get(key);
          await upsertBranchStockRecord({
            id: key,
            branchId: existing.branchId,
            productId: it.productId,
            sku: it.sku,
            qty: Math.max(0, Number(it.targetQty ?? it.approvedQty)),
            minStock: cur ? cur.minStock : 5,
            updatedBy: params.approvedBy,
            updatedAt: now,
          });
        }
      }

      await persistRequestUpdate(updated);
      return updated;
    },
    []
  );

  const rejectRequest = useCallback(
    async (
      id: string,
      params: {
        rejectedBy: string;
        rejectedByRole?: string | undefined;
        rejectionReason: string;
      }
    ): Promise<BranchInventoryRequest | undefined> => {
      const existing = requestsList.find((r) => r.id === id);
      if (!existing) return undefined;

      const now = new Date().toISOString();
      const updated: BranchInventoryRequest = {
        ...existing,
        status: "rejected",
        rejectedBy: params.rejectedBy,
        rejectedAt: now,
        rejectionReason: params.rejectionReason,
        approvalHistory: [
          ...existing.approvalHistory,
          {
            stage: "rejected",
            actor: params.rejectedBy,
            actorRole: params.rejectedByRole,
            at: now,
            note: params.rejectionReason,
          },
        ],
      };

      await persistRequestUpdate(updated);
      return updated;
    },
    []
  );

  const dispatchRequest = useCallback(
    async (
      id: string,
      params: {
        dispatchedBy: string;
        dispatchedByRole?: string | undefined;
        driverName: string;
        dispatchedQtyMap: Record<string, number>;
        note?: string | undefined;
      }
    ): Promise<BranchInventoryRequest | undefined> => {
      const existing = requestsList.find((r) => r.id === id);
      if (!existing || existing.status !== "approved") return undefined;

      const now = new Date().toISOString();
      const updatedItems = existing.items.map((it) => ({
        ...it,
        dispatchedQty: Math.max(
          0,
          Number(params.dispatchedQtyMap[it.productId] ?? it.approvedQty ?? it.requestedQty)
        ),
      }));

      const updated: BranchInventoryRequest = {
        ...existing,
        status: "in_transit",
        items: updatedItems,
        totalValue: computeItemsTotalValue(updatedItems, existing.requestType),
        dispatchedBy: params.dispatchedBy,
        driverName: params.driverName,
        dispatchedAt: now,
        approvalHistory: [
          ...existing.approvalHistory,
          {
            stage: "in_transit",
            actor: params.dispatchedBy,
            actorRole: params.dispatchedByRole,
            at: now,
            note: params.driverName
              ? `${params.driverName}${params.note ? ` — ${params.note}` : ""}`
              : params.note,
          },
        ],
      };

      await persistRequestUpdate(updated);
      return updated;
    },
    []
  );

  const completeRequest = useCallback(
    async (
      id: string,
      params: {
        receivedBy: string;
        receivedByRole?: string | undefined;
        receivedQtyMap: Record<string, number>;
        note?: string | undefined;
      }
    ): Promise<BranchInventoryRequest | undefined> => {
      const existing = requestsList.find((r) => r.id === id);
      if (!existing || existing.status !== "in_transit") return undefined;

      const now = new Date().toISOString();
      const updatedItems = existing.items.map((it) => ({
        ...it,
        receivedQty: Math.max(0, Number(params.receivedQtyMap[it.productId] ?? it.dispatchedQty)),
      }));

      // Update per-branch stock balances
      for (const it of updatedItems) {
        if (it.receivedQty <= 0) continue;
        const key = makeStockKey(existing.branchId, it.productId);
        const cur = stockMap.get(key);
        const baseQty = cur ? cur.qty : 0;
        const nextQty =
          existing.requestType === "replenishment"
            ? baseQty + it.receivedQty
            : Math.max(0, baseQty - it.receivedQty);

        await upsertBranchStockRecord({
          id: key,
          branchId: existing.branchId,
          productId: it.productId,
          sku: it.sku,
          qty: Math.round(nextQty * 1000) / 1000,
          minStock: cur ? cur.minStock : 5,
          updatedBy: params.receivedBy,
          updatedAt: now,
        });
      }

      const updated: BranchInventoryRequest = {
        ...existing,
        status: "completed",
        items: updatedItems,
        totalValue: computeItemsTotalValue(updatedItems, existing.requestType),
        receivedBy: params.receivedBy,
        receivedAt: now,
        approvalHistory: [
          ...existing.approvalHistory,
          {
            stage: "completed",
            actor: params.receivedBy,
            actorRole: params.receivedByRole,
            at: now,
            note: params.note,
          },
        ],
      };

      await persistRequestUpdate(updated);
      return updated;
    },
    []
  );

  const cancelRequest = useCallback(
    async (
      id: string,
      params: { cancelledBy: string; note?: string | undefined }
    ): Promise<BranchInventoryRequest | undefined> => {
      const existing = requestsList.find((r) => r.id === id);
      if (!existing || existing.status !== "pending_approval") return undefined;

      const now = new Date().toISOString();
      const updated: BranchInventoryRequest = {
        ...existing,
        status: "cancelled",
        approvalHistory: [
          ...existing.approvalHistory,
          {
            stage: "cancelled",
            actor: params.cancelledBy,
            at: now,
            note: params.note,
          },
        ],
      };

      await persistRequestUpdate(updated);
      return updated;
    },
    []
  );

  return {
    stockRecords: Array.from(stockMap.values()),
    requests: requestsList,
    getBranchStock,
    setBranchMinStock,
    setBranchOpeningStock,
    deductBranchStock,
    createRequest,
    approveRequest,
    rejectRequest,
    dispatchRequest,
    completeRequest,
    cancelRequest,
    refresh,
  };
}
