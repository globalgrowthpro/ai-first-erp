-- Migration: Wastage, Spoilage & Central Kitchen Variance
-- Date: 2026-11-27

CREATE TABLE IF NOT EXISTS public.wastage_records (
  id text PRIMARY KEY,
  warehouse_id text NOT NULL,
  product_id text NOT NULL,
  product_sku text,
  product_name_ar text NOT NULL,
  product_name_en text NOT NULL,
  quantity numeric(14, 3) NOT NULL CHECK (quantity > 0),
  unit_cost numeric(14, 2) NOT NULL DEFAULT 0,
  total_cost numeric(14, 2) NOT NULL DEFAULT 0,
  reason_code text NOT NULL
    CHECK (reason_code IN ('expired', 'damaged', 'production_loss', 'kitchen_variance', 'quality_reject')),
  recorded_date date NOT NULL DEFAULT CURRENT_DATE,
  recorded_by text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_wastage_records_date ON public.wastage_records (recorded_date DESC);
CREATE INDEX IF NOT EXISTS idx_wastage_records_reason ON public.wastage_records (reason_code);

ALTER TABLE public.wastage_records ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "wastage_records_read_all" ON public.wastage_records;
CREATE POLICY "wastage_records_read_all"
  ON public.wastage_records
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "wastage_records_write_action" ON public.wastage_records;
CREATE POLICY "wastage_records_write_action"
  ON public.wastage_records
  FOR ALL
  TO authenticated
  USING (
    public.has_action('stock.adjust')
    OR public.has_action('manufacturing.manage')
  )
  WITH CHECK (
    public.has_action('stock.adjust')
    OR public.has_action('manufacturing.manage')
  );
