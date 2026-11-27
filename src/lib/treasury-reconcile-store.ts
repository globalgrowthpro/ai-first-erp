import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { TreasuryTransaction } from "./treasury-store";

export type PdcDirection = "receivable" | "payable";
export type PdcStatus = "received" | "deposited" | "cleared" | "bounced";

export interface PostDatedCheck {
  id: string;
  checkNumber: string;
  direction: PdcDirection;
  partyName: string;
  bankName: string;
  amount: number;
  issueDate: string;
  dueDate: string;
  status: PdcStatus;
  safeId?: string | undefined;
  notes?: string | undefined;
  createdAt: string;
}

export interface BankStatementLine {
  id: string;
  bankSafeId: string;
  txDate: string;
  description: string;
  reference?: string | undefined;
  amount: number;
  matchedTxId?: string | undefined;
  status: "unmatched" | "matched";
  createdAt: string;
}

const PDC_STORAGE_KEY = "wazeer_pdc_v1";
const BANK_STMT_STORAGE_KEY = "wazeer_bank_stmt_v1";

let dbPdcs: PostDatedCheck[] = [];
let dbBankLines: BankStatementLine[] = [];
let initialized = false;
const listeners = new Set<() => void>();

function notify() {
  listeners.forEach((fn) => fn());
}

function loadLocal() {
  if (typeof window === "undefined") return;
  try {
    const rawPdc = localStorage.getItem(PDC_STORAGE_KEY);
    if (rawPdc) dbPdcs = JSON.parse(rawPdc);
    const rawStmt = localStorage.getItem(BANK_STMT_STORAGE_KEY);
    if (rawStmt) dbBankLines = JSON.parse(rawStmt);
  } catch {
    // ignore storage errors
  }
}

function saveLocal() {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(PDC_STORAGE_KEY, JSON.stringify(dbPdcs));
    localStorage.setItem(BANK_STMT_STORAGE_KEY, JSON.stringify(dbBankLines));
  } catch {
    // ignore storage errors
  }
}

async function fetchFromSupabase() {
  try {
    const [pdcRes, stmtRes] = await Promise.all([
      supabase.from("post_dated_checks").select("*").order("due_date", { ascending: true }),
      supabase.from("bank_statement_lines").select("*").order("tx_date", { ascending: false }),
    ]);

    if (!pdcRes.error && pdcRes.data) {
      dbPdcs = pdcRes.data.map((r: any) => ({
        id: r.id,
        checkNumber: r.check_number,
        direction: r.direction,
        partyName: r.party_name,
        bankName: r.bank_name,
        amount: Number(r.amount || 0),
        issueDate: r.issue_date,
        dueDate: r.due_date,
        status: r.status,
        safeId: r.safe_id || undefined,
        notes: r.notes || undefined,
        createdAt: r.created_at,
      }));
    }
    if (!stmtRes.error && stmtRes.data) {
      dbBankLines = stmtRes.data.map((r: any) => ({
        id: r.id,
        bankSafeId: r.bank_safe_id,
        txDate: r.tx_date,
        description: r.description,
        reference: r.reference || undefined,
        amount: Number(r.amount || 0),
        matchedTxId: r.matched_tx_id || undefined,
        status: r.status,
        createdAt: r.created_at,
      }));
    }
    saveLocal();
    notify();
  } catch {
    // fallback to localStorage
  }
}

export function useTreasuryReconcileStore() {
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

  const addPdc = useCallback(
    async (params: Omit<PostDatedCheck, "id" | "status" | "createdAt">): Promise<PostDatedCheck> => {
      const id = `PDC-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
      const pdc: PostDatedCheck = {
        ...params,
        id,
        status: "received",
        createdAt: new Date().toISOString(),
      };
      dbPdcs = [pdc, ...dbPdcs];
      saveLocal();
      notify();

      try {
        await supabase.from("post_dated_checks").insert({
          id: pdc.id,
          check_number: pdc.checkNumber,
          direction: pdc.direction,
          party_name: pdc.partyName,
          bank_name: pdc.bankName,
          amount: pdc.amount,
          issue_date: pdc.issueDate,
          due_date: pdc.dueDate,
          status: pdc.status,
          safe_id: pdc.safeId || null,
          notes: pdc.notes || null,
        });
      } catch {
        // localStorage already updated
      }
      return pdc;
    },
    []
  );

  const updatePdcStatus = useCallback(async (id: string, status: PdcStatus) => {
    dbPdcs = dbPdcs.map((p) => (p.id === id ? { ...p, status } : p));
    saveLocal();
    notify();
    try {
      await supabase.from("post_dated_checks").update({ status }).eq("id", id);
    } catch {
      // localStorage already updated
    }
  }, []);

  const importBankLines = useCallback(
    async (
      bankSafeId: string,
      lines: { txDate: string; description: string; reference?: string; amount: number }[]
    ) => {
      const newRows: BankStatementLine[] = lines.map((l, idx) => ({
        id: `BSL-${Date.now()}-${idx}`,
        bankSafeId,
        txDate: l.txDate,
        description: l.description,
        reference: l.reference,
        amount: l.amount,
        status: "unmatched",
        createdAt: new Date().toISOString(),
      }));
      dbBankLines = [...newRows, ...dbBankLines];
      saveLocal();
      notify();

      try {
        await supabase.from("bank_statement_lines").insert(
          newRows.map((r) => ({
            id: r.id,
            bank_safe_id: r.bankSafeId,
            tx_date: r.txDate,
            description: r.description,
            reference: r.reference || null,
            amount: r.amount,
            status: r.status,
          }))
        );
      } catch {
        // localStorage already updated
      }
      return newRows.length;
    },
    []
  );

  const autoMatchBankLines = useCallback(
    async (bankSafeId: string, transactions: TreasuryTransaction[]): Promise<number> => {
      let matchedCount = 0;
      const usedTxIds = new Set(
        dbBankLines.filter((l) => l.matchedTxId).map((l) => l.matchedTxId!)
      );

      const safeTxs = transactions.filter(
        (tx) => tx.safeId === bankSafeId || tx.toSafeId === bankSafeId
      );

      dbBankLines = dbBankLines.map((line) => {
        if (line.bankSafeId !== bankSafeId || line.status === "matched") return line;
        const found = safeTxs.find((tx) => {
          if (usedTxIds.has(tx.id)) return false;
          const signedTxAmt =
            tx.txType === "receipt" || tx.toSafeId === bankSafeId
              ? Number(tx.amount)
              : -Number(tx.amount);
          return Math.abs(signedTxAmt - line.amount) <= 0.5;
        });
        if (found) {
          usedTxIds.add(found.id);
          matchedCount++;
          return { ...line, status: "matched", matchedTxId: found.id };
        }
        return line;
      });

      saveLocal();
      notify();
      return matchedCount;
    },
    []
  );

  const matchBankLineManually = useCallback(async (lineId: string, txId: string) => {
    dbBankLines = dbBankLines.map((l) =>
      l.id === lineId ? { ...l, status: "matched", matchedTxId: txId } : l
    );
    saveLocal();
    notify();
    try {
      await supabase
        .from("bank_statement_lines")
        .update({ status: "matched", matched_tx_id: txId })
        .eq("id", lineId);
    } catch {
      // localStorage already updated
    }
  }, []);

  return {
    pdcs: dbPdcs,
    bankLines: dbBankLines,
    addPdc,
    updatePdcStatus,
    importBankLines,
    autoMatchBankLines,
    matchBankLineManually,
  };
}
