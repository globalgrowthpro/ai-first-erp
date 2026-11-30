-- ==============================================================================
-- Migration: 20261130000002_create_discounts_table.sql
-- Create public.discounts table for real-time ERP & POS promotions persistence
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.discounts (
  id text PRIMARY KEY,
  code text NOT NULL,
  name_ar text NOT NULL,
  name_en text NOT NULL,
  description_ar text DEFAULT '',
  description_en text DEFAULT '',
  type text NOT NULL DEFAULT 'percentage',
  value numeric NOT NULL DEFAULT 0,
  scope text NOT NULL DEFAULT 'all_products',
  category_ids text[] DEFAULT '{}'::text[],
  category_names jsonb DEFAULT '[]'::jsonb,
  product_ids text[] DEFAULT '{}'::text[],
  product_names jsonb DEFAULT '[]'::jsonb,
  branch_ids text[] DEFAULT ARRAY['all']::text[],
  start_date text NOT NULL,
  end_date text NOT NULL,
  min_order_amount numeric DEFAULT 0,
  max_discount_amount numeric DEFAULT 0,
  coupon_code text,
  is_active boolean NOT NULL DEFAULT true,
  priority integer NOT NULL DEFAULT 1,
  usage_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.discounts TO anon;
GRANT ALL ON public.discounts TO authenticated, service_role;

ALTER TABLE public.discounts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "discounts_read_all" ON public.discounts;
DROP POLICY IF EXISTS "discounts_authenticated_write" ON public.discounts;

CREATE POLICY "discounts_read_all"
  ON public.discounts FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "discounts_authenticated_write"
  ON public.discounts FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'discounts'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.discounts;
  END IF;
EXCEPTION
  WHEN undefined_object THEN NULL;
END $$;
