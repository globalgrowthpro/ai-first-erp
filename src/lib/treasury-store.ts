import { useState, useEffect, useCallback, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";

export type SafeType = "cash" | "bank" | "branch_safe" | "wallet";
export type TreasuryTxType = "receipt" | "payment" | "transfer_in" | "transfer_out" | "pos_settlement";

export interface TreasurySafe {
  id: string;
  code: string;
  nameAr: string;
  nameEn: string;
  safeType: SafeType;
  branchId?: string;
  accountCode: string;
  currency: string;
  openingBalance: number;
  currentBalance: number;
  isActive: boolean;
  createdAt: string;
}

export interface TreasuryTransaction {
  id: string;
  voucherNo: string;
  safeId: string;
  targetSafeId?: string;
  txType: TreasuryTxType;
  amount: number;
  balanceBefore: number;
  balanceAfter: number;
  partyName: string;
  counterAccountCode: string;
  paymentMethod: string;
  reference: string;
  notes: string;
  txDate: string;
  createdBy: string;
  createdAt: string;
}

export interface CreateSafePayload {
  code: string;
  nameAr: string;
  nameEn: string;
  safeType: SafeType;
  branchId?: string;
  accountCode?: string;
  openingBalance?: number;
}

export interface RecordTreasuryTxPayload {
  mode: "receipt" | "payment" | "transfer";
  safeId: string;
  targetSafeId?: string;
  amount: number;
  partyName?: string;
  counterAccountCode?: string;
  paymentMethod?: string;
  reference?: string;
  notes?: string;
  txDate?: string;
  createdBy?: string;
}

const TREASURY_CAIRO_DATETIME_FMT = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Africa/Cairo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
});

const TREASURY_CAIRO_YMD_FMT = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Africa/Cairo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function formatCairoDateTime(raw?: string): string {
  if (!raw) return "";
  const d = new Date(raw);
  if (isNaN(d.getTime())) return String(raw);
  return TREASURY_CAIRO_DATETIME_FMT.format(d);
}

export function toCairoDateYmd(raw?: string | Date): string {
  const d = raw ? new Date(raw) : new Date();
  if (isNaN(d.getTime())) return "";
  return TREASURY_CAIRO_YMD_FMT.format(d);
}

export function useTreasuryStore() {
  const [safes, setSafes] = useState<TreasurySafe[]>([]);
  const [transactions, setTransactions] = useState<TreasuryTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchTreasury = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [safesRes, txRes] = await Promise.all([
        (supabase as any).from("treasury_safes").select("*").order("code"),
        (supabase as any)
          .from("treasury_transactions")
          .select("*")
          .order("tx_date", { ascending: false })
          .limit(500),
      ]);

      if (safesRes.error) {
        setError(safesRes.error.message);
      } else if (Array.isArray(safesRes.data)) {
        setSafes(
          safesRes.data.map((s: any) => ({
            id: s.id,
            code: s.code,
            nameAr: s.name_ar,
            nameEn: s.name_en,
            safeType: (s.safe_type || "cash") as SafeType,
            branchId: s.branch_id || undefined,
            accountCode: s.account_code || "1111",
            currency: s.currency || "EGP",
            openingBalance: Number(s.opening_balance || 0),
            currentBalance: Number(s.current_balance || 0),
            isActive: s.is_active !== false,
            createdAt: s.created_at,
          }))
        );
      }

      if (!txRes.error && Array.isArray(txRes.data)) {
        setTransactions(
          txRes.data.map((t: any) => ({
            id: t.id,
            voucherNo: t.voucher_no,
            safeId: t.safe_id,
            targetSafeId: t.target_safe_id || undefined,
            txType: t.tx_type as TreasuryTxType,
            amount: Number(t.amount || 0),
            balanceBefore: Number(t.balance_before || 0),
            balanceAfter: Number(t.balance_after || 0),
            partyName: t.party_name || "",
            counterAccountCode: t.counter_account_code || "",
            paymentMethod: t.payment_method || "cash",
            reference: t.reference || "",
            notes: t.notes || "",
            txDate: t.tx_date || t.created_at,
            createdBy: t.created_by || "",
            createdAt: t.created_at,
          }))
        );
      }
    } catch (err: any) {
      setError(err?.message || "Failed to load treasury data");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchTreasury();
    const channel = supabase
      .channel(`treasury_live_${Math.random().toString(36).slice(2, 8)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "treasury_safes" }, () => {
        fetchTreasury();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "treasury_transactions" }, () => {
        fetchTreasury();
      })
      .subscribe();

    return () => {
      try {
        supabase.removeChannel(channel);
      } catch {}
    };
  }, [fetchTreasury]);

  const createSafe = useCallback(
    async (payload: CreateSafePayload) => {
      const opening = Number(payload.openingBalance || 0);
      const { data, error: insErr } = await (supabase as any)
        .from("treasury_safes")
        .insert({
          code: payload.code.trim(),
          name_ar: payload.nameAr.trim(),
          name_en: (payload.nameEn || payload.nameAr).trim(),
          safe_type: payload.safeType,
          branch_id: payload.branchId || null,
          account_code: payload.accountCode || "1111",
          opening_balance: opening,
          current_balance: opening,
          is_active: true,
        })
        .select()
        .single();

      if (insErr) throw new Error(insErr.message);
      await fetchTreasury();
      return data;
    },
    [fetchTreasury]
  );

  const deleteSafe = useCallback(
    async (safeId: string) => {
      const { error: delErr } = await (supabase as any)
        .from("treasury_safes")
        .delete()
        .eq("id", safeId);
      if (delErr) throw new Error(delErr.message);
      await fetchTreasury();
    },
    [fetchTreasury]
  );

  const recordTransaction = useCallback(
    async (payload: RecordTreasuryTxPayload) => {
      const amount = Number(payload.amount || 0);
      if (amount <= 0) throw new Error("المبلغ يجب أن يكون أكبر من صفر");

      const sourceSafe = safes.find((s) => s.id === payload.safeId);
      if (!sourceSafe) throw new Error("الخزنة المختارة غير موجودة");

      const txDateIso = payload.txDate ? new Date(payload.txDate).toISOString() : new Date().toISOString();
      const voucherPrefix = payload.mode === "receipt" ? "RCV" : payload.mode === "payment" ? "PAY" : "TRF";
      const baseVoucher = `${voucherPrefix}-${Date.now().toString().slice(-6)}${Math.floor(10 + Math.random() * 89)}`;

      if (payload.mode === "transfer") {
        if (!payload.targetSafeId || payload.targetSafeId === payload.safeId) {
          throw new Error("يرجى اختيار خزنة مستلمة مختلفة للتحويل");
        }
        const targetSafe = safes.find((s) => s.id === payload.targetSafeId);
        if (!targetSafe) throw new Error("الخزنة المستلمة غير موجودة");

        const srcBefore = sourceSafe.currentBalance;
        const srcAfter = srcBefore - amount;
        const tgtBefore = targetSafe.currentBalance;
        const tgtAfter = tgtBefore + amount;

        const { error: outErr } = await (supabase as any).from("treasury_transactions").insert({
          voucher_no: `${baseVoucher}-OUT`,
          safe_id: sourceSafe.id,
          target_safe_id: targetSafe.id,
          tx_type: "transfer_out",
          amount,
          balance_before: srcBefore,
          balance_after: srcAfter,
          party_name: targetSafe.nameAr,
          counter_account_code: targetSafe.accountCode,
          payment_method: payload.paymentMethod || "cash",
          reference: payload.reference || baseVoucher,
          notes: payload.notes || `تحويل إلى ${targetSafe.nameAr}`,
          tx_date: txDateIso,
          created_by: payload.createdBy || "Admin",
        });
        if (outErr) throw new Error(outErr.message);

        const { error: inErr } = await (supabase as any).from("treasury_transactions").insert({
          voucher_no: `${baseVoucher}-IN`,
          safe_id: targetSafe.id,
          target_safe_id: sourceSafe.id,
          tx_type: "transfer_in",
          amount,
          balance_before: tgtBefore,
          balance_after: tgtAfter,
          party_name: sourceSafe.nameAr,
          counter_account_code: sourceSafe.accountCode,
          payment_method: payload.paymentMethod || "cash",
          reference: payload.reference || baseVoucher,
          notes: payload.notes || `تحويل وارد من ${sourceSafe.nameAr}`,
          tx_date: txDateIso,
          created_by: payload.createdBy || "Admin",
        });
        if (inErr) throw new Error(inErr.message);

        await Promise.all([
          (supabase as any)
            .from("treasury_safes")
            .update({ current_balance: srcAfter, updated_at: new Date().toISOString() })
            .eq("id", sourceSafe.id),
          (supabase as any)
            .from("treasury_safes")
            .update({ current_balance: tgtAfter, updated_at: new Date().toISOString() })
            .eq("id", targetSafe.id),
        ]);
      } else {
        const isReceipt = payload.mode === "receipt";
        const before = sourceSafe.currentBalance;
        const after = isReceipt ? before + amount : before - amount;

        const { error: txErr } = await (supabase as any).from("treasury_transactions").insert({
          voucher_no: baseVoucher,
          safe_id: sourceSafe.id,
          tx_type: payload.mode,
          amount,
          balance_before: before,
          balance_after: after,
          party_name: payload.partyName || "",
          counter_account_code: payload.counterAccountCode || (isReceipt ? "1121" : "5200"),
          payment_method: payload.paymentMethod || "cash",
          reference: payload.reference || "",
          notes: payload.notes || "",
          tx_date: txDateIso,
          created_by: payload.createdBy || "Admin",
        });
        if (txErr) throw new Error(txErr.message);

        const { error: updErr } = await (supabase as any)
          .from("treasury_safes")
          .update({ current_balance: after, updated_at: new Date().toISOString() })
          .eq("id", sourceSafe.id);
        if (updErr) throw new Error(updErr.message);

        // Post automatic double-entry to journal_entries if available
        try {
          const { data: jeData } = await (supabase as any)
            .from("journal_entries")
            .insert({
              entry_no: `JV-${baseVoucher}`,
              entry_date: toCairoDateYmd(txDateIso),
              reference: baseVoucher,
              description_ar: `${isReceipt ? "سند قبض" : "سند صرف"} - ${sourceSafe.nameAr}${payload.partyName ? ` (${payload.partyName})` : ""}`,
              description_en: `${isReceipt ? "Receipt Voucher" : "Payment Voucher"} - ${sourceSafe.nameEn}`,
              total_amount: amount,
              status: "posted",
              is_posted: true,
            })
            .select()
            .maybeSingle();

          if (jeData?.id) {
            const counterCode = payload.counterAccountCode || (isReceipt ? "1121" : "5200");
            await (supabase as any).from("journal_entry_lines").insert([
              {
                entry_id: jeData.id,
                account_code: sourceSafe.accountCode,
                account_name_ar: sourceSafe.nameAr,
                account_name_en: sourceSafe.nameEn,
                debit: isReceipt ? amount : 0,
                credit: isReceipt ? 0 : amount,
                line_order: 1,
              },
              {
                entry_id: jeData.id,
                account_code: counterCode,
                account_name_ar: payload.partyName || (isReceipt ? "حساب مقابل مقبوضات" : "حساب مقابل مصروفات"),
                account_name_en: payload.partyName || "Counter Account",
                debit: isReceipt ? 0 : amount,
                credit: isReceipt ? amount : 0,
                line_order: 2,
              },
            ]);
          }
        } catch (jeErr) {
          console.warn("Treasury journal auto-post notice:", jeErr);
        }
      }

      await fetchTreasury();
      return baseVoucher;
    },
    [safes, fetchTreasury]
  );

  const metrics = useMemo(() => {
    const todayYmd = toCairoDateYmd(new Date());
    const totalBalance = safes.reduce((s, item) => s + item.currentBalance, 0);
    const cashSafesBalance = safes
      .filter((s) => s.safeType === "cash" || s.safeType === "branch_safe")
      .reduce((s, item) => s + item.currentBalance, 0);
    const bankBalance = safes
      .filter((s) => s.safeType === "bank")
      .reduce((s, item) => s + item.currentBalance, 0);

    const todayTx = transactions.filter((t) => toCairoDateYmd(t.txDate) === todayYmd);
    const todayReceipts = todayTx
      .filter((t) => t.txType === "receipt" || t.txType === "pos_settlement")
      .reduce((s, t) => s + t.amount, 0);
    const todayPayments = todayTx
      .filter((t) => t.txType === "payment")
      .reduce((s, t) => s + t.amount, 0);

    return {
      totalBalance,
      cashSafesBalance,
      bankBalance,
      todayReceipts,
      todayPayments,
      safesCount: safes.length,
      txCount: transactions.length,
    };
  }, [safes, transactions]);

  const seedDefaultSafes = useCallback(async () => {
    const defaults = [
      { code: "SAFE-MAIN", name_ar: "الخزينة الرئيسية — الإدارة", name_en: "Main Cash Safe — HQ", safe_type: "cash", account_code: "1111", opening_balance: 0, current_balance: 0, is_active: true },
      { code: "SAFE-KORBA", name_ar: "خزينة فرع الكوربة", name_en: "Korba Branch Safe", safe_type: "branch_safe", account_code: "1112", opening_balance: 0, current_balance: 0, is_active: true },
      { code: "BANK-CIB", name_ar: "حساب البنك التجاري الدولي (CIB)", name_en: "CIB Bank Account", safe_type: "bank", account_code: "1113", opening_balance: 0, current_balance: 0, is_active: true },
      { code: "BANK-NBE", name_ar: "حساب البنك الأهلي المصري (NBE)", name_en: "National Bank of Egypt (NBE)", safe_type: "bank", account_code: "1114", opening_balance: 0, current_balance: 0, is_active: true },
      { code: "WALLET-INSTA", name_ar: "محفظة إنستاباي وفودافون كاش", name_en: "InstaPay & Vodafone Cash Wallet", safe_type: "wallet", account_code: "1115", opening_balance: 0, current_balance: 0, is_active: true },
    ];
    const { error: upErr } = await (supabase as any)
      .from("treasury_safes")
      .upsert(defaults, { onConflict: "code", ignoreDuplicates: true });
    if (upErr) throw new Error(upErr.message);
    await fetchTreasury();
  }, [fetchTreasury]);

  return {
    safes,
    transactions,
    loading,
    error,
    metrics,
    refresh: fetchTreasury,
    createSafe,
    deleteSafe,
    seedDefaultSafes,
    recordTransaction,
  };
}
