import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";

export type TransferStatus =
  | "requested"
  | "approved"
  | "in_transit"
  | "received"
  | "variance"
  | "cancelled";

export interface TransferItem {
  productId: string;
  sku: string;
  name: { ar: string; en: string };
  requestedQty: number;
  dispatchedQty: number;
  receivedQty: number;
  unitCost: number;
}

export interface BranchTransfer {
  id: string;
  fromWarehouseId: string;
  toWarehouseId: string;
  status: TransferStatus;
  requestedBy: string;
  approvedBy?: string | undefined;
  driverName?: string | undefined;
  requestedAt: string;
  dispatchedAt?: string | undefined;
  receivedAt?: string | undefined;
  notes?: string | undefined;
  items: TransferItem[];
  varianceValue: number;
}

const STORAGE_KEY = "wazeer_branch_transfers_v1";
let dbTransfers: BranchTransfer[] = [];
let initialized = false;
const listeners = new Set<() => void>();

function notify() {
  listeners.forEach((fn) => fn());
}

function loadLocal() {
  if (typeof window === "undefined") return;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) dbTransfers = JSON.parse(raw);
  } catch {
    // ignore storage errors
  }
}

function saveLocal() {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(dbTransfers));
  } catch {
    // ignore storage errors
  }
}

async function fetchFromSupabase() {
  try {
    const { data, error } = await supabase
      .from("branch_transfers")
      .select("*")
      .order("created_at", { ascending: false });

    if (!error && data) {
      dbTransfers = data.map((row: any) => ({
        id: row.id,
        fromWarehouseId: row.from_warehouse_id,
        toWarehouseId: row.to_warehouse_id,
        status: row.status,
        requestedBy: row.requested_by || "",
        approvedBy: row.approved_by || undefined,
        driverName: row.driver_name || undefined,
        requestedAt: row.requested_at || row.created_at,
        dispatchedAt: row.dispatched_at || undefined,
        receivedAt: row.received_at || undefined,
        notes: row.notes || undefined,
        items: Array.isArray(row.items) ? row.items : [],
        varianceValue: Number(row.variance_value || 0),
      }));
      saveLocal();
      notify();
    }
  } catch {
    // fallback to localStorage
  }
}

export function useBranchTransferStore() {
  const [, setTick] = useState(0);

  useEffect(() => {
    const listener = () => setTick((t) => t + 1);
    listeners.add(listener);
    if (!initialized) {
      initialized = true;
      loadLocal();
      void fetchFromSupabase();
    }
    return () => {
      listeners.delete(listener);
    };
  }, []);

  const createRequest = useCallback(
    async (params: {
      fromWarehouseId: string;
      toWarehouseId: string;
      requestedBy: string;
      notes?: string;
      items: TransferItem[];
    }): Promise<BranchTransfer> => {
      const id = `TRF-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
      const trf: BranchTransfer = {
        id,
        fromWarehouseId: params.fromWarehouseId,
        toWarehouseId: params.toWarehouseId,
        status: "requested",
        requestedBy: params.requestedBy,
        requestedAt: new Date().toISOString(),
        notes: params.notes,
        items: params.items,
        varianceValue: 0,
      };
      dbTransfers = [trf, ...dbTransfers];
      saveLocal();
      notify();

      try {
        await supabase.from("branch_transfers").insert({
          id: trf.id,
          from_warehouse_id: trf.fromWarehouseId,
          to_warehouse_id: trf.toWarehouseId,
          status: trf.status,
          requested_by: trf.requestedBy,
          notes: trf.notes || null,
          items: trf.items,
          variance_value: 0,
        });
      } catch {
        // localStorage already updated
      }
      return trf;
    },
    []
  );

  const dispatchTransfer = useCallback(
    async (
      id: string,
      params: { approvedBy: string; driverName: string; dispatchedQtyMap: Record<string, number> }
    ): Promise<BranchTransfer | undefined> => {
      const existing = dbTransfers.find((t) => t.id === id);
      if (!existing) return undefined;

      const updatedItems = existing.items.map((it) => ({
        ...it,
        dispatchedQty: Math.max(0, Number(params.dispatchedQtyMap[it.productId] ?? it.requestedQty)),
      }));
      const dispatchedAt = new Date().toISOString();

      const updated: BranchTransfer = {
        ...existing,
        status: "in_transit",
        approvedBy: params.approvedBy,
        driverName: params.driverName,
        dispatchedAt,
        items: updatedItems,
      };
      dbTransfers = dbTransfers.map((t) => (t.id === id ? updated : t));
      saveLocal();
      notify();

      try {
        await supabase
          .from("branch_transfers")
          .update({
            status: "in_transit",
            approved_by: params.approvedBy,
            driver_name: params.driverName,
            dispatched_at: dispatchedAt,
            items: updatedItems,
          })
          .eq("id", id);
      } catch {
        // localStorage already updated
      }
      return updated;
    },
    []
  );

  const receiveTransfer = useCallback(
    async (
      id: string,
      receivedQtyMap: Record<string, number>
    ): Promise<BranchTransfer | undefined> => {
      const existing = dbTransfers.find((t) => t.id === id);
      if (!existing) return undefined;

      let varianceValue = 0;
      let hasVariance = false;
      const updatedItems = existing.items.map((it) => {
        const recQty = Math.max(0, Number(receivedQtyMap[it.productId] ?? it.dispatchedQty));
        const diff = it.dispatchedQty - recQty;
        if (Math.abs(diff) > 0.001) {
          hasVariance = true;
          varianceValue += Math.round(diff * it.unitCost * 100) / 100;
        }
        return { ...it, receivedQty: recQty };
      });
      varianceValue = Math.round(varianceValue * 100) / 100;
      const status: TransferStatus = hasVariance ? "variance" : "received";
      const receivedAt = new Date().toISOString();

      const updated: BranchTransfer = {
        ...existing,
        status,
        receivedAt,
        items: updatedItems,
        varianceValue,
      };
      dbTransfers = dbTransfers.map((t) => (t.id === id ? updated : t));
      saveLocal();
      notify();

      try {
        await supabase
          .from("branch_transfers")
          .update({
            status,
            received_at: receivedAt,
            items: updatedItems,
            variance_value: varianceValue,
          })
          .eq("id", id);
      } catch {
        // localStorage already updated
      }
      return updated;
    },
    []
  );

  return {
    transfers: dbTransfers,
    createRequest,
    dispatchTransfer,
    receiveTransfer,
  };
}
