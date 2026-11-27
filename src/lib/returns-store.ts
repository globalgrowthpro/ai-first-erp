import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";

export type ReturnNoteType = "credit_note" | "debit_note";
export type ReturnDisposition = "restock" | "spoilage";

export interface ReturnNoteItem {
  sku: string;
  productId?: string | undefined;
  name: { ar: string; en: string };
  originalQty: number;
  returnQty: number;
  unitPrice: number;
  costPrice: number;
  total: number;
}

export interface ReturnNote {
  id: string;
  noteType: ReturnNoteType;
  originalDocId: string;
  party: { ar: string; en: string };
  returnDate: string;
  disposition: ReturnDisposition;
  warehouseId?: string | undefined;
  reason?: string | undefined;
  subtotal: number;
  taxAmount: number;
  totalAmount: number;
  items: ReturnNoteItem[];
  createdAt: string;
}

const STORAGE_KEY = "wazeer_return_notes_v1";
let dbReturnNotes: ReturnNote[] = [];
let initialized = false;
const listeners = new Set<() => void>();

function notify() {
  listeners.forEach((fn) => fn());
}

function loadLocal() {
  if (typeof window === "undefined") return;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) dbReturnNotes = JSON.parse(raw);
  } catch {
    // ignore storage errors
  }
}

function saveLocal() {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(dbReturnNotes));
  } catch {
    // ignore storage errors
  }
}

async function fetchFromSupabase() {
  try {
    const { data, error } = await supabase
      .from("return_notes")
      .select("*")
      .order("created_at", { ascending: false });

    if (!error && data) {
      dbReturnNotes = data.map((row: any) => ({
        id: row.id,
        noteType: row.note_type,
        originalDocId: row.original_doc_id,
        party: { ar: row.party_ar, en: row.party_en },
        returnDate: row.return_date,
        disposition: row.disposition || "restock",
        warehouseId: row.warehouse_id || undefined,
        reason: row.reason || undefined,
        subtotal: Number(row.subtotal || 0),
        taxAmount: Number(row.tax_amount || 0),
        totalAmount: Number(row.total_amount || 0),
        items: Array.isArray(row.items) ? row.items : [],
        createdAt: row.created_at,
      }));
      saveLocal();
      notify();
    }
  } catch {
    // fallback to localStorage
  }
}

export function useReturnsStore() {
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

  const addReturnNote = useCallback(
    async (params: {
      noteType: ReturnNoteType;
      originalDocId: string;
      party: { ar: string; en: string };
      returnDate: string;
      disposition: ReturnDisposition;
      warehouseId?: string;
      reason?: string;
      taxRate?: number;
      items: ReturnNoteItem[];
    }): Promise<ReturnNote> => {
      const prefix = params.noteType === "credit_note" ? "CN" : "DN";
      const id = `${prefix}-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
      const subtotal = Math.round(params.items.reduce((s, i) => s + i.total, 0) * 100) / 100;
      const rate = params.taxRate ?? 0;
      const taxAmount = Math.round(subtotal * (rate / 100) * 100) / 100;
      const totalAmount = Math.round((subtotal + taxAmount) * 100) / 100;

      const note: ReturnNote = {
        id,
        noteType: params.noteType,
        originalDocId: params.originalDocId,
        party: params.party,
        returnDate: params.returnDate,
        disposition: params.disposition,
        warehouseId: params.warehouseId,
        reason: params.reason,
        subtotal,
        taxAmount,
        totalAmount,
        items: params.items,
        createdAt: new Date().toISOString(),
      };

      dbReturnNotes = [note, ...dbReturnNotes];
      saveLocal();
      notify();

      try {
        await supabase.from("return_notes").insert({
          id: note.id,
          note_type: note.noteType,
          original_doc_id: note.originalDocId,
          party_ar: note.party.ar,
          party_en: note.party.en,
          return_date: note.returnDate,
          disposition: note.disposition,
          warehouse_id: note.warehouseId || null,
          reason: note.reason || null,
          subtotal: note.subtotal,
          tax_amount: note.taxAmount,
          total_amount: note.totalAmount,
          items: note.items,
        });
      } catch {
        // localStorage already updated
      }

      return note;
    },
    []
  );

  return {
    returnNotes: dbReturnNotes,
    creditNotes: dbReturnNotes.filter((n) => n.noteType === "credit_note"),
    debitNotes: dbReturnNotes.filter((n) => n.noteType === "debit_note"),
    addReturnNote,
  };
}
