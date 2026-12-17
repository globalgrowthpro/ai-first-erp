-- Migration: Branch Inventory Control & Multi-Stage Approval Workflow
-- Supports per-branch stock balances, low-stock replenishment requests,
-- branch item returns, and stock count adjustments — all routed through
-- auditable approval stages.
-- Date: 2026-12-17

-- 1. Per-branch stock levels & minimum stock thresholds
CREATE TABLE IF NOT EXISTS public.branch_inventory (
  id text PRIMARY KEY, -- format: "<branch_id>::<product_id>"
  branch_id text NOT NULL,
  product_id text NOT NULL,
  sku text NOT NULL,
  qty numeric(14, 3) NOT NULL DEFAULT 0,
  min_stock numeric(14, 3) NOT NULL DEFAULT 5,
  updated_by text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_branch_inventory_branch_id ON public.branch_inventory (branch_id);
CREATE INDEX IF NOT EXISTS idx_branch_inventory_product_id ON public.branch_inventory (product_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_branch_inventory_branch_product ON public.branch_inventory (branch_id, product_id);

-- 2. Branch inventory approval requests (replenishment, return, adjustment)
CREATE TABLE IF NOT EXISTS public.branch_inventory_requests (
  id text PRIMARY KEY,
  branch_id text NOT NULL,
  branch_name_ar text NOT NULL,
  branch_name_en text NOT NULL,
  warehouse_id text,
  request_type text NOT NULL CHECK (request_type IN ('replenishment', 'return', 'adjustment')),
  status text NOT NULL DEFAULT 'pending_approval'
    CHECK (status IN ('pending_approval', 'approved', 'in_transit', 'completed', 'rejected', 'cancelled')),
  priority text NOT NULL DEFAULT 'normal' CHECK (priority IN ('normal', 'urgent')),
  reason text,
  disposition text CHECK (disposition IS NULL OR disposition IN ('restock', 'spoilage')),
  notes text,
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  total_value numeric(14, 2) NOT NULL DEFAULT 0,
  requested_by text NOT NULL,
  requested_by_role text,
  requested_at timestamptz NOT NULL DEFAULT now(),
  approved_by text,
  approved_at timestamptz,
  dispatched_by text,
  driver_name text,
  dispatched_at timestamptz,
  received_by text,
  received_at timestamptz,
  rejected_by text,
  rejected_at timestamptz,
  rejection_reason text,
  approval_history jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_branch_inv_req_branch ON public.branch_inventory_requests (branch_id);
CREATE INDEX IF NOT EXISTS idx_branch_inv_req_status ON public.branch_inventory_requests (status);
CREATE INDEX IF NOT EXISTS idx_branch_inv_req_type ON public.branch_inventory_requests (request_type);
CREATE INDEX IF NOT EXISTS idx_branch_inv_req_created ON public.branch_inventory_requests (created_at DESC);

-- 3. Row-Level Security (RLS)
ALTER TABLE public.branch_inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.branch_inventory_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "branch_inventory_read_all" ON public.branch_inventory;
CREATE POLICY "branch_inventory_read_all"
  ON public.branch_inventory
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "branch_inventory_write_auth" ON public.branch_inventory;
CREATE POLICY "branch_inventory_write_auth"
  ON public.branch_inventory
  FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "branch_inv_req_read_all" ON public.branch_inventory_requests;
CREATE POLICY "branch_inv_req_read_all"
  ON public.branch_inventory_requests
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "branch_inv_req_write_auth" ON public.branch_inventory_requests;
CREATE POLICY "branch_inv_req_write_auth"
  ON public.branch_inventory_requests
  FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);
