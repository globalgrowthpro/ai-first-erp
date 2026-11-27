import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";

export type WastageReasonCode =
  | "expired"
  | "damaged"
  | "production_loss"
  | "kitchen_variance"
  | "quality_reject";

export const WASTAGE_REASONS: Record<
  WastageReasonCode,
  { ar: string; en: string }
> = {
  expired: { ar: "انتهاء صلاحية", en: "Expired / Shelf-life" },
  damaged: { ar: "تلف أثناء النقل أو العرض", en: "Damaged in Handling/Display" },
  production_loss: { ar: "فاقد تشغيل بالمطبخ المركزي", en: "Central Kitchen Production Loss" },
  kitchen_variance: { ar: "فارق وصفة / عجز مطبخ", en: "Kitchen Recipe / Batch Variance" },
  quality_reject: { ar: "مرفوض جودة", en: "Quality Control Reject" },
};

export interface WastageRecord {
  id: string;
  warehouseId: string;
  productId: string;
  productSku: string;
  productName: { ar: string; en: string };
  quantity: number;
  unitCost: number;
  totalCost: number;
  reasonCode: WastageReasonCode;
  recordedDate: string;
  recordedBy: string;
  notes?: string | undefined;
  createdAt: string;
}

const STORAGE_KEY = "wazeer_wastage_records_v1";
let dbWastage: WastageRecord[] = [];
let initialized = false;
const listeners = new Set<() => void>();

function notify() {
  listeners.forEach((fn) => fn());
}

function loadLocal() {
  if (typeof window === "undefined") return;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) dbWastage = JSON.parse(raw);
  } catch {
    // ignore storage errors
  }
}

function saveLocal() {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(dbWastage));
  } catch {
    // ignore storage errors
  }
}

async function fetchFromSupabase() {
  try {
    const { data, error } = await supabase
      .from("wastage_records")
      .select("*")
      .order("created_at", { ascending: false });

    if (!error && data) {
      dbWastage = data.map((row: any) => ({
        id: row.id,
        warehouseId: row.warehouse_id,
        productId: row.product_id,
        productSku: row.product_sku || "",
        productName: { ar: row.product_name_ar, en: row.product_name_en },
        quantity: Number(row.quantity || 0),
        unitCost: Number(row.unit_cost || 0),
        totalCost: Number(row.total_cost || 0),
        reasonCode: row.reason_code,
        recordedDate: row.recorded_date,
        recordedBy: row.recorded_by || "",
        notes: row.notes || undefined,
        createdAt: row.created_at,
      }));
      saveLocal();
      notify();
    }
  } catch {
    // fallback to localStorage
  }
}

export function useWastageStore() {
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

  const addWastageRecord = useCallback(
    async (params: {
      warehouseId: string;
      productId: string;
      productSku: string;
      productName: { ar: string; en: string };
      quantity: number;
      unitCost: number;
      reasonCode: WastageReasonCode;
      recordedDate: string;
      recordedBy: string;
      notes?: string;
    }): Promise<WastageRecord> => {
      const id = `WST-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
      const qty = Math.max(0.001, Number(params.quantity) || 0);
      const uCost = Math.max(0, Number(params.unitCost) || 0);
      const totalCost = Math.round(qty * uCost * 100) / 100;

      const rec: WastageRecord = {
        id,
        warehouseId: params.warehouseId,
        productId: params.productId,
        productSku: params.productSku,
        productName: params.productName,
        quantity: qty,
        unitCost: uCost,
        totalCost,
        reasonCode: params.reasonCode,
        recordedDate: params.recordedDate,
        recordedBy: params.recordedBy,
        notes: params.notes,
        createdAt: new Date().toISOString(),
      };

      dbWastage = [rec, ...dbWastage];
      saveLocal();
      notify();

      try {
        await supabase.from("wastage_records").insert({
          id: rec.id,
          warehouse_id: rec.warehouseId,
          product_id: rec.productId,
          product_sku: rec.productSku,
          product_name_ar: rec.productName.ar,
          product_name_en: rec.productName.en,
          quantity: rec.quantity,
          unit_cost: rec.unitCost,
          total_cost: rec.totalCost,
          reason_code: rec.reasonCode,
          recorded_date: rec.recordedDate,
          recorded_by: rec.recordedBy,
          notes: rec.notes || null,
        });
      } catch {
        // localStorage already updated
      }

      return rec;
    },
    []
  );

  return {
    records: dbWastage,
    addWastageRecord,
  };
}
