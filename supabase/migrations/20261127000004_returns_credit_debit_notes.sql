-- Migration: Sales Returns (Credit Notes) & Purchase Returns (Debit Notes)
-- Date: 2026-11-27

CREATE TABLE IF NOT EXISTS public.return_notes (
  id text PRIMARY KEY,
  note_type text NOT NULL CHECK (note_type IN ('credit_note', 'debit_note')),
  original_doc_id text NOT NULL,
  party_ar text NOT NULL,
  party_en text NOT NULL,
  return_date date NOT NULL DEFAULT CURRENT_DATE,
  disposition text NOT NULL DEFAULT 'restock' CHECK (disposition IN ('restock', 'spoilage')),
  warehouse_id text,
  reason text,
  subtotal numeric(14, 2) NOT NULL DEFAULT 0,
  tax_amount numeric(14, 2) NOT NULL DEFAULT 0,
  total_amount numeric(14, 2) NOT NULL DEFAULT 0,
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_return_notes_type ON public.return_notes (note_type);
CREATE INDEX IF NOT EXISTS idx_return_notes_original_doc ON public.return_notes (original_doc_id);

ALTER TABLE public.return_notes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "return_notes_read_all" ON public.return_notes;
CREATE POLICY "return_notes_read_all"
  ON public.return_notes
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "return_notes_write_action" ON public.return_notes;
CREATE POLICY "return_notes_write_action"
  ON public.return_notes
  FOR ALL
  TO authenticated
  USING (
    public.has_action('invoice.create')
    OR public.has_action('purchase.create')
  )
  WITH CHECK (
    public.has_action('invoice.create')
    OR public.has_action('purchase.create')
  );
