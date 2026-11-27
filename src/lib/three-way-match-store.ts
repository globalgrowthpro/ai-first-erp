import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";

export type ThreeWayMatchStatus =
  | "pending_grn"
  | "pending_bill"
  | "matched"
  | "discrepancy"
  | "override_approved";

export interface GrnItem {
  sku: string;
  productId?: string | undefined;
  name: { ar: string; en: string };
  orderedQty: number;
  receivedQty: number;
  unitCost: number;
  totalCost: number;
}

export interface GoodsReceiptNote {
  id: string;
  poId: string;
  warehouseId: string;
  receivedDate: string;
  receivedBy: string;
  notes?: string | undefined;
  items: GrnItem[];
  totalReceivedValue: number;
  createdAt: string;
}

export interface ThreeWayMatchRecord {
  poId: string;
  poAmount: number;
  grnId?: string | undefined;
  grnAmount?: number | undefined;
  vendorBillNo?: string | undefined;
  vendorBillAmount?: number | undefined;
  status: ThreeWayMatchStatus;
  variance: number;
  overrideReason?: string | undefined;
  updatedAt: string;
}

const GRN_STORAGE_KEY = "wazeer_grn_v1";
const MATCH_STORAGE_KEY = "wazeer_three_way_match_v1";
const TOLERANCE_EGP = 0.5;

let dbGrns: GoodsReceiptNote[] = [];
let dbMatches: Record<string, ThreeWayMatchRecord> = {};
let initialized = false;
const listeners = new Set<() => void>();

function notify() {
  listeners.forEach((fn) => fn());
}

function loadLocal() {
  if (typeof window === "undefined") return;
  try {
    const rawGrns = localStorage.getItem(GRN_STORAGE_KEY);
    if (rawGrns) dbGrns = JSON.parse(rawGrns);
    const rawMatches = localStorage.getItem(MATCH_STORAGE_KEY);
    if (rawMatches) dbMatches = JSON.parse(rawMatches);
  } catch {
    // ignore storage errors
  }
}

function saveLocal() {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(GRN_STORAGE_KEY, JSON.stringify(dbGrns));
    localStorage.setItem(MATCH_STORAGE_KEY, JSON.stringify(dbMatches));
  } catch {
    // ignore storage errors
  }
}

function evaluateThreeWayStatus(
  poAmount: number,
  grnAmount: number | undefined,
  vendorBillAmount: number | undefined,
  overrideReason?: string
): { status: ThreeWayMatchStatus; variance: number } {
  if (overrideReason && overrideReason.trim().length > 0) {
    const ref = grnAmount ?? poAmount;
    const variance = Math.round(((vendorBillAmount ?? ref) - ref) * 100) / 100;
    return { status: "override_approved", variance };
  }
  if (grnAmount === undefined) {
    return { status: "pending_grn", variance: 0 };
  }
  if (vendorBillAmount === undefined) {
    return { status: "pending_bill", variance: Math.round((grnAmount - poAmount) * 100) / 100 };
  }

  const poVsGrn = Math.abs(poAmount - grnAmount);
  const grnVsBill = Math.abs(grnAmount - vendorBillAmount);
  const poVsBill = Math.abs(poAmount - vendorBillAmount);
  const maxDiff = Math.max(poVsGrn, grnVsBill, poVsBill);
  const variance = Math.round((vendorBillAmount - grnAmount) * 100) / 100;

  if (maxDiff <= TOLERANCE_EGP) {
    return { status: "matched", variance: 0 };
  }
  return { status: "discrepancy", variance };
}

async function fetchFromSupabase() {
  try {
    const { data, error } = await supabase
      .from("goods_receipts")
      .select("*")
      .order("created_at", { ascending: false });

    if (!error && data) {
      dbGrns = data.map((row: any) => ({
        id: row.id,
        poId: row.po_id,
        warehouseId: row.warehouse_id || "",
        receivedDate: row.received_date,
        receivedBy: row.received_by || "",
        notes: row.notes || undefined,
        items: Array.isArray(row.items) ? row.items : [],
        totalReceivedValue: Number(row.total_received_value || 0),
        createdAt: row.created_at,
      }));
      saveLocal();
      notify();
    }
  } catch {
    // Fallback to localStorage already loaded
  }
}

export function canPayPurchaseOrder(
  poId: string,
  poStatus?: string
): { allowed: boolean; status: ThreeWayMatchStatus; reason?: { ar: string; en: string } } {
  // Already paid POs don't need gating
  if (poStatus === "paid") {
    return { allowed: true, status: "matched" };
  }
  const rec = dbMatches[poId];
  if (!rec || rec.status === "pending_grn") {
    return {
      allowed: false,
      status: "pending_grn",
      reason: {
        ar: "لا يمكن سداد أمر الشراء قبل تسجيل إذن الاستلام المخزني (GRN) والمطابقة الثلاثية.",
        en: "Cannot pay Purchase Order before recording a Goods Receipt Note (GRN) and 3-Way Match.",
      },
    };
  }
  if (rec.status === "pending_bill") {
    return {
      allowed: false,
      status: "pending_bill",
      reason: {
        ar: "تم الاستلام المخزني، ولكن يجب إدخال ومطابقة فاتورة المورد أولاً (3-Way Match).",
        en: "GRN recorded, but Vendor Bill must be matched before payment.",
      },
    };
  }
  if (rec.status === "discrepancy") {
    return {
      allowed: false,
      status: "discrepancy",
      reason: {
        ar: `يوجد فارق مطابقة بقيمة ${rec.variance} ج.م بين أمر الشراء والاستلام وفاتورة المورد. يلزم اعتماد الفارق أولاً.`,
        en: `3-Way Match discrepancy of ${rec.variance} EGP detected. Manager override approval required.`,
      },
    };
  }
  return { allowed: true, status: rec.status };
}

export function useThreeWayMatchStore() {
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

  const recordGrn = useCallback(
    async (params: {
      poId: string;
      poAmount: number;
      warehouseId: string;
      receivedDate: string;
      receivedBy: string;
      notes?: string;
      items: GrnItem[];
    }): Promise<GoodsReceiptNote> => {
      const totalReceivedValue =
        Math.round(params.items.reduce((s, i) => s + i.totalCost, 0) * 100) / 100;
      const grnId = `GRN-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

      const grn: GoodsReceiptNote = {
        id: grnId,
        poId: params.poId,
        warehouseId: params.warehouseId,
        receivedDate: params.receivedDate,
        receivedBy: params.receivedBy,
        notes: params.notes,
        items: params.items,
        totalReceivedValue,
        createdAt: new Date().toISOString(),
      };

      dbGrns = [grn, ...dbGrns];

      const existingMatch = dbMatches[params.poId];
      const { status, variance } = evaluateThreeWayStatus(
        params.poAmount,
        totalReceivedValue,
        existingMatch?.vendorBillAmount,
        existingMatch?.overrideReason
      );

      dbMatches[params.poId] = {
        poId: params.poId,
        poAmount: params.poAmount,
        grnId,
        grnAmount: totalReceivedValue,
        vendorBillNo: existingMatch?.vendorBillNo,
        vendorBillAmount: existingMatch?.vendorBillAmount,
        status,
        variance,
        overrideReason: existingMatch?.overrideReason,
        updatedAt: new Date().toISOString(),
      };

      saveLocal();
      notify();

      try {
        await supabase.from("goods_receipts").insert({
          id: grn.id,
          po_id: grn.poId,
          warehouse_id: grn.warehouseId,
          received_date: grn.receivedDate,
          received_by: grn.receivedBy,
          notes: grn.notes || null,
          items: grn.items,
          total_received_value: grn.totalReceivedValue,
        });
        await supabase
          .from("purchase_orders")
          .update({
            grn_id: grn.id,
            three_way_match_status: status,
            match_variance: variance,
          })
          .eq("id", params.poId);
      } catch {
        // localStorage already updated
      }

      return grn;
    },
    []
  );

  const recordVendorBillMatch = useCallback(
    async (params: {
      poId: string;
      poAmount: number;
      vendorBillNo: string;
      vendorBillAmount: number;
    }): Promise<ThreeWayMatchRecord> => {
      const existing = dbMatches[params.poId];
      const grnAmount = existing?.grnAmount;
      const { status, variance } = evaluateThreeWayStatus(
        params.poAmount,
        grnAmount,
        params.vendorBillAmount
      );

      const updated: ThreeWayMatchRecord = {
        poId: params.poId,
        poAmount: params.poAmount,
        grnId: existing?.grnId,
        grnAmount,
        vendorBillNo: params.vendorBillNo,
        vendorBillAmount: params.vendorBillAmount,
        status,
        variance,
        updatedAt: new Date().toISOString(),
      };

      dbMatches[params.poId] = updated;
      saveLocal();
      notify();

      try {
        await supabase
          .from("purchase_orders")
          .update({
            vendor_bill_no: params.vendorBillNo,
            vendor_bill_amount: params.vendorBillAmount,
            three_way_match_status: status,
            match_variance: variance,
          })
          .eq("id", params.poId);
      } catch {
        // localStorage already updated
      }

      return updated;
    },
    []
  );

  const overrideMatchDiscrepancy = useCallback(
    async (poId: string, reason: string) => {
      const existing = dbMatches[poId];
      if (!existing) return;

      const updated: ThreeWayMatchRecord = {
        ...existing,
        status: "override_approved",
        overrideReason: reason,
        updatedAt: new Date().toISOString(),
      };
      dbMatches[poId] = updated;
      saveLocal();
      notify();

      try {
        await supabase
          .from("purchase_orders")
          .update({
            three_way_match_status: "override_approved",
            match_override_reason: reason,
          })
          .eq("id", poId);
      } catch {
        // localStorage already updated
      }
    },
    []
  );

  const getMatchForPo = useCallback(
    (poId: string): ThreeWayMatchRecord | undefined => dbMatches[poId],
    []
  );

  const getGrnsForPo = useCallback(
    (poId: string): GoodsReceiptNote[] => dbGrns.filter((g) => g.poId === poId),
    []
  );

  return {
    grns: dbGrns,
    matches: dbMatches,
    recordGrn,
    recordVendorBillMatch,
    overrideMatchDiscrepancy,
    getMatchForPo,
    getGrnsForPo,
  };
}
