-- Migration: Call Center Management System (Delivery Zones & Call Center Orders)
-- Supports zone-to-branch routing, full order lifecycle, live edits with audit log,
-- order & delivery discounts, payment cashing, cancellations/returns, and daily closing.
-- Date: 2026-12-17

-- 1. Delivery Zones (linked to branches with editable delivery fees)
CREATE TABLE IF NOT EXISTS public.delivery_zones (
  id text PRIMARY KEY,
  name_ar text NOT NULL,
  name_en text NOT NULL,
  branch_id text NOT NULL,
  branch_name_ar text NOT NULL,
  branch_name_en text NOT NULL,
  delivery_fee numeric(12, 2) NOT NULL DEFAULT 25,
  is_active boolean NOT NULL DEFAULT true,
  updated_by text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_delivery_zones_branch ON public.delivery_zones (branch_id);
CREATE INDEX IF NOT EXISTS idx_delivery_zones_active ON public.delivery_zones (is_active);

-- 2. Call Center Orders
CREATE TABLE IF NOT EXISTS public.call_center_orders (
  id text PRIMARY KEY,
  order_number text NOT NULL UNIQUE,
  customer_id text,
  customer_name text NOT NULL,
  phone_primary text NOT NULL,
  phone_secondary text,
  address text NOT NULL,
  building text,
  floor text,
  apartment text,
  landmark text,
  zone_id text,
  zone_name_ar text,
  zone_name_en text,
  branch_id text NOT NULL,
  branch_name_ar text NOT NULL,
  branch_name_en text NOT NULL,
  status text NOT NULL DEFAULT 'new'
    CHECK (status IN ('draft', 'new', 'accepted', 'preparing', 'out_for_delivery', 'delivered', 'cancelled', 'returned')),
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  subtotal numeric(14, 2) NOT NULL DEFAULT 0,
  discount_type text NOT NULL DEFAULT 'fixed' CHECK (discount_type IN ('fixed', 'percent')),
  discount_value numeric(14, 2) NOT NULL DEFAULT 0,
  discount_amount numeric(14, 2) NOT NULL DEFAULT 0,
  delivery_fee numeric(12, 2) NOT NULL DEFAULT 0,
  delivery_discount numeric(12, 2) NOT NULL DEFAULT 0,
  total_amount numeric(14, 2) NOT NULL DEFAULT 0,
  payment_method text NOT NULL DEFAULT 'cash',
  is_cashed boolean NOT NULL DEFAULT false,
  cashed_at timestamptz,
  cashed_by text,
  notes text,
  cancel_reason text,
  return_reason text,
  agent_id text,
  agent_name text NOT NULL,
  driver_name text,
  edit_history jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_cc_orders_branch ON public.call_center_orders (branch_id);
CREATE INDEX IF NOT EXISTS idx_cc_orders_status ON public.call_center_orders (status);
CREATE INDEX IF NOT EXISTS idx_cc_orders_phone ON public.call_center_orders (phone_primary);
CREATE INDEX IF NOT EXISTS idx_cc_orders_created ON public.call_center_orders (created_at DESC);

-- 3. Row-Level Security (RLS)
ALTER TABLE public.delivery_zones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.call_center_orders ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "delivery_zones_read_all" ON public.delivery_zones;
CREATE POLICY "delivery_zones_read_all"
  ON public.delivery_zones
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "delivery_zones_write_auth" ON public.delivery_zones;
CREATE POLICY "delivery_zones_write_auth"
  ON public.delivery_zones
  FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "call_center_orders_read_all" ON public.call_center_orders;
CREATE POLICY "call_center_orders_read_all"
  ON public.call_center_orders
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "call_center_orders_write_auth" ON public.call_center_orders;
CREATE POLICY "call_center_orders_write_auth"
  ON public.call_center_orders
  FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);
