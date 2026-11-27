import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { Partner } from "./partners-store";

export interface GiftVoucher {
  code: string;
  initialAmount: number;
  remainingAmount: number;
  customerName?: string | undefined;
  expiresAt?: string | undefined;
  status: "active" | "redeemed" | "expired";
  createdAt: string;
}

export interface LoyaltyTransaction {
  id: string;
  partnerId: string;
  txType: "earn" | "redeem" | "wallet_topup" | "wallet_spend";
  points: number;
  amount: number;
  reference?: string | undefined;
  createdAt: string;
}

const VOUCHER_KEY = "wazeer_gift_vouchers_v1";
const LOYALTY_KEY = "wazeer_loyalty_tx_v1";

let dbVouchers: GiftVoucher[] = [];
let dbLoyaltyTx: LoyaltyTransaction[] = [];
let initialized = false;
const listeners = new Set<() => void>();

function notify() {
  listeners.forEach((fn) => fn());
}

function loadLocal() {
  if (typeof window === "undefined") return;
  try {
    const v = localStorage.getItem(VOUCHER_KEY);
    if (v) dbVouchers = JSON.parse(v);
    const l = localStorage.getItem(LOYALTY_KEY);
    if (l) dbLoyaltyTx = JSON.parse(l);
  } catch {
    // ignore storage errors
  }
}

function saveLocal() {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(VOUCHER_KEY, JSON.stringify(dbVouchers));
    localStorage.setItem(LOYALTY_KEY, JSON.stringify(dbLoyaltyTx));
  } catch {
    // ignore storage errors
  }
}

async function fetchFromSupabase() {
  try {
    const [vRes, lRes] = await Promise.all([
      supabase.from("gift_vouchers").select("*").order("created_at", { ascending: false }),
      supabase.from("loyalty_transactions").select("*").order("created_at", { ascending: false }).limit(200),
    ]);
    if (!vRes.error && vRes.data) {
      dbVouchers = vRes.data.map((r: any) => ({
        code: r.code,
        initialAmount: Number(r.initial_amount || 0),
        remainingAmount: Number(r.remaining_amount || 0),
        customerName: r.customer_name || undefined,
        expiresAt: r.expires_at || undefined,
        status: r.status,
        createdAt: r.created_at,
      }));
    }
    if (!lRes.error && lRes.data) {
      dbLoyaltyTx = lRes.data.map((r: any) => ({
        id: r.id,
        partnerId: r.partner_id,
        txType: r.tx_type,
        points: Number(r.points || 0),
        amount: Number(r.amount || 0),
        reference: r.reference || undefined,
        createdAt: r.created_at,
      }));
    }
    saveLocal();
    notify();
  } catch {
    // fallback to localStorage
  }
}

export function checkCustomerCreditLimit(
  partner: Partner | undefined,
  newUnpaidAmount: number
): {
  allowed: boolean;
  warningOnly: boolean;
  projectedBalance: number;
  excess: number;
  message?: { ar: string; en: string };
} {
  if (!partner || partner.creditLimit <= 0 || newUnpaidAmount <= 0) {
    return { allowed: true, warningOnly: false, projectedBalance: partner?.balance || 0, excess: 0 };
  }
  const projectedBalance = Math.round((partner.balance + newUnpaidAmount) * 100) / 100;
  const excess = Math.round((projectedBalance - partner.creditLimit) * 100) / 100;
  if (excess <= 0) {
    return { allowed: true, warningOnly: false, projectedBalance, excess: 0 };
  }
  const policy = partner.creditPolicy || "hard_block";
  if (policy === "soft_warn") {
    return {
      allowed: true,
      warningOnly: true,
      projectedBalance,
      excess,
      message: {
        ar: `تحذير ائتمان: الرصيد المتوقع (${projectedBalance} ج.م) يتجاوز الحد الائتماني (${partner.creditLimit} ج.م) بمقدار ${excess} ج.م.`,
        en: `Credit warning: Projected balance (${projectedBalance} EGP) exceeds credit limit (${partner.creditLimit} EGP) by ${excess} EGP.`,
      },
    };
  }
  return {
    allowed: false,
    warningOnly: false,
    projectedBalance,
    excess,
    message: {
      ar: `تم حظر الفاتورة: تجاوز الحد الائتماني للعميل (${partner.creditLimit} ج.م). الرصيد المتوقع ${projectedBalance} ج.م (تجاوز ${excess} ج.م).`,
      en: `Invoice blocked: Customer credit limit (${partner.creditLimit} EGP) exceeded. Projected balance ${projectedBalance} EGP (over by ${excess} EGP).`,
    },
  };
}

export function useLoyaltyStore() {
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

  const issueVoucher = useCallback(
    async (params: { amount: number; customerName?: string; expiresAt?: string }): Promise<GiftVoucher> => {
      const code = `GIFT-${Math.floor(100000 + Math.random() * 900000)}`;
      const voucher: GiftVoucher = {
        code,
        initialAmount: params.amount,
        remainingAmount: params.amount,
        customerName: params.customerName,
        expiresAt: params.expiresAt,
        status: "active",
        createdAt: new Date().toISOString(),
      };
      dbVouchers = [voucher, ...dbVouchers];
      saveLocal();
      notify();

      try {
        await supabase.from("gift_vouchers").insert({
          code: voucher.code,
          initial_amount: voucher.initialAmount,
          remaining_amount: voucher.remainingAmount,
          customer_name: voucher.customerName || null,
          expires_at: voucher.expiresAt || null,
          status: "active",
        });
      } catch {
        // localStorage already updated
      }
      return voucher;
    },
    []
  );

  const findActiveVoucher = useCallback((code: string): GiftVoucher | undefined => {
    const clean = code.trim().toUpperCase();
    const v = dbVouchers.find((x) => x.code.toUpperCase() === clean);
    if (!v || v.status !== "active" || v.remainingAmount <= 0) return undefined;
    if (v.expiresAt && v.expiresAt < new Date().toISOString().slice(0, 10)) return undefined;
    return v;
  }, []);

  const redeemVoucher = useCallback(async (code: string, amountUsed: number): Promise<number> => {
    const clean = code.trim().toUpperCase();
    const v = dbVouchers.find((x) => x.code.toUpperCase() === clean);
    if (!v || v.status !== "active") return 0;
    const deducted = Math.min(v.remainingAmount, Math.max(0, amountUsed));
    const remaining = Math.round((v.remainingAmount - deducted) * 100) / 100;
    const nextStatus = remaining <= 0 ? "redeemed" : "active";

    dbVouchers = dbVouchers.map((x) =>
      x.code === v.code ? { ...x, remainingAmount: remaining, status: nextStatus } : x
    );
    saveLocal();
    notify();

    try {
      await supabase
        .from("gift_vouchers")
        .update({ remaining_amount: remaining, status: nextStatus })
        .eq("code", v.code);
    } catch {
      // localStorage already updated
    }
    return deducted;
  }, []);

  const recordLoyaltyPoints = useCallback(
    async (params: {
      partnerId: string;
      txType: "earn" | "redeem" | "wallet_topup" | "wallet_spend";
      points: number;
      amount: number;
      reference?: string;
    }) => {
      const tx: LoyaltyTransaction = {
        id: `LOY-${Date.now()}`,
        partnerId: params.partnerId,
        txType: params.txType,
        points: params.points,
        amount: params.amount,
        reference: params.reference,
        createdAt: new Date().toISOString(),
      };
      dbLoyaltyTx = [tx, ...dbLoyaltyTx];
      saveLocal();
      notify();

      try {
        await supabase.from("loyalty_transactions").insert({
          id: tx.id,
          partner_id: tx.partnerId,
          tx_type: tx.txType,
          points: tx.points,
          amount: tx.amount,
          reference: tx.reference || null,
        });
      } catch {
        // localStorage already updated
      }
      return tx;
    },
    []
  );

  return {
    vouchers: dbVouchers,
    loyaltyTransactions: dbLoyaltyTx,
    issueVoucher,
    findActiveVoucher,
    redeemVoucher,
    recordLoyaltyPoints,
  };
}
