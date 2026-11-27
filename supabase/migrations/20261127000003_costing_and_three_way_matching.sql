-- Migration: Automated Weighted Average Costing & 3-Way Matching (PO <-> GRN <-> Vendor Bill)
-- Date: 2026-11-27

-- 1. Goods Receipt Notes (GRN) table
CREATE TABLE IF NOT EXISTS public.goods_receipts (
  id text PRIMARY KEY,
  po_id text NOT NULL,
  warehouse_id text,
  received_date date NOT NULL DEFAULT CURRENT_DATE,
  received_by text,
  notes text,
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  total_received_value numeric(14, 2) NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_goods_receipts_po_id ON public.goods_receipts (po_id);

-- 2. Extend purchase_orders with 3-Way Matching columns (safe if table exists)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'purchase_orders'
  ) THEN
    ALTER TABLE public.purchase_orders
      ADD COLUMN IF NOT EXISTS grn_id text,
      ADD COLUMN IF NOT EXISTS vendor_bill_no text,
      ADD COLUMN IF NOT EXISTS vendor_bill_amount numeric(14, 2),
      ADD COLUMN IF NOT EXISTS three_way_match_status text NOT NULL DEFAULT 'pending_grn',
      ADD COLUMN IF NOT EXISTS match_variance numeric(14, 2) NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS match_override_reason text;
  END IF;
END $$;

-- 3. RLS Policies for goods_receipts
ALTER TABLE public.goods_receipts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "goods_receipts_read_all" ON public.goods_receipts;
CREATE POLICY "goods_receipts_read_all"
  ON public.goods_receipts
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "goods_receipts_write_action" ON public.goods_receipts;
CREATE POLICY "goods_receipts_write_action"
  ON public.goods_receipts
  FOR ALL
  TO authenticated
  USING (
    public.has_action_permission('purchase.create')
    OR public.has_action_permission('stock.adjust')
  )
  WITH CHECK (
    public.has_action_permission('purchase.create')
    OR public.has_action_permission('stock.adjust')
  );
