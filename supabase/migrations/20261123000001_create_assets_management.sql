-- ==============================================================================
-- Migration: 20261123000001_create_assets_management.sql
-- Description: Complete enterprise Assets Management Module tables, relations & RLS
-- ==============================================================================

-- 1. Assets Table
CREATE TABLE IF NOT EXISTS public.assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  asset_tag text UNIQUE NOT NULL,
  name text NOT NULL,
  name_en text,
  category_id text NOT NULL,
  brand text,
  model text,
  serial_number text,
  imei text,
  assigned_employee_id uuid,
  assigned_employee_name text,
  department_id text,
  department_name text,
  location_id text,
  location_name text,
  purchase_date date,
  warranty_expiry date,
  purchase_price numeric(12, 2) NOT NULL DEFAULT 0,
  condition text NOT NULL DEFAULT 'good',
  status text NOT NULL DEFAULT 'available',
  supplier text,
  invoice_ref text,
  image_url text,
  custom_specs jsonb DEFAULT '{}'::jsonb,
  notes text,
  assigned_at timestamptz,
  expected_return_date date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Asset Custody & Assignment History
CREATE TABLE IF NOT EXISTS public.asset_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  asset_id uuid NOT NULL REFERENCES public.assets(id) ON DELETE CASCADE,
  employee_id uuid,
  employee_name text NOT NULL,
  department text,
  assigned_by text,
  assigned_at timestamptz NOT NULL DEFAULT now(),
  expected_return_date date,
  returned_at timestamptz,
  returned_by text,
  condition_at_assignment text DEFAULT 'good',
  condition_at_return text,
  handover_notes text,
  return_notes text,
  status text NOT NULL DEFAULT 'active', -- 'active' | 'returned' | 'transferred'
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 3. Asset Maintenance & Repairs
CREATE TABLE IF NOT EXISTS public.asset_maintenance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  asset_id uuid NOT NULL REFERENCES public.assets(id) ON DELETE CASCADE,
  maintenance_type text NOT NULL DEFAULT 'repair', -- 'preventive' | 'corrective' | 'upgrade' | 'inspection' | 'repair'
  title text NOT NULL,
  description text,
  vendor_service_center text,
  cost numeric(12, 2) NOT NULL DEFAULT 0,
  start_date date NOT NULL DEFAULT CURRENT_DATE,
  completion_date date,
  status text NOT NULL DEFAULT 'in_progress', -- 'scheduled' | 'in_progress' | 'completed' | 'cancelled'
  next_scheduled_date date,
  performed_by text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 4. Asset Audit Trail & Movement History
CREATE TABLE IF NOT EXISTS public.asset_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  asset_id uuid NOT NULL REFERENCES public.assets(id) ON DELETE CASCADE,
  action text NOT NULL, -- 'created' | 'updated' | 'assigned' | 'transferred' | 'returned' | 'maintenance' | 'retired' | 'status_change'
  details text NOT NULL,
  performed_by text NOT NULL DEFAULT 'System',
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Indexes for lightning fast lookups
CREATE INDEX IF NOT EXISTS idx_assets_tag ON public.assets(asset_tag);
CREATE INDEX IF NOT EXISTS idx_assets_category ON public.assets(category_id);
CREATE INDEX IF NOT EXISTS idx_assets_status ON public.assets(status);
CREATE INDEX IF NOT EXISTS idx_assets_assigned_employee ON public.assets(assigned_employee_id);
CREATE INDEX IF NOT EXISTS idx_asset_assignments_asset ON public.asset_assignments(asset_id);
CREATE INDEX IF NOT EXISTS idx_asset_maintenance_asset ON public.asset_maintenance(asset_id);
CREATE INDEX IF NOT EXISTS idx_asset_history_asset ON public.asset_history(asset_id);

-- Enable RLS and permissive policy
ALTER TABLE public.assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.asset_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.asset_maintenance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.asset_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "assets_permit_all" ON public.assets;
CREATE POLICY "assets_permit_all" ON public.assets FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "asset_assignments_permit_all" ON public.asset_assignments;
CREATE POLICY "asset_assignments_permit_all" ON public.asset_assignments FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "asset_maintenance_permit_all" ON public.asset_maintenance;
CREATE POLICY "asset_maintenance_permit_all" ON public.asset_maintenance FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "asset_history_permit_all" ON public.asset_history;
CREATE POLICY "asset_history_permit_all" ON public.asset_history FOR ALL USING (true) WITH CHECK (true);

GRANT ALL ON public.assets TO anon, authenticated, service_role;
GRANT ALL ON public.asset_assignments TO anon, authenticated, service_role;
GRANT ALL ON public.asset_maintenance TO anon, authenticated, service_role;
GRANT ALL ON public.asset_history TO anon, authenticated, service_role;
