-- 1. Add real multi-branch column on public.products
ALTER TABLE public.products
ADD COLUMN IF NOT EXISTS branch_ids uuid[] DEFAULT '{}'::uuid[];

-- 2. Backfill from existing company_settings.branding.productBranchAssignments
--    (falls back to single branch_id when not in the JSON map)
WITH assignments AS (
  SELECT branding->'productBranchAssignments' AS map
  FROM public.company_settings
  LIMIT 1
)
UPDATE public.products p
SET branch_ids = CASE
  WHEN a.map IS NOT NULL
       AND jsonb_typeof(a.map->upper(trim(p.sku))) = 'array'
       AND jsonb_array_length(a.map->upper(trim(p.sku))) > 0
  THEN ARRAY(
    SELECT (val)::uuid
    FROM jsonb_array_elements_text(a.map->upper(trim(p.sku))) AS val
    WHERE val ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  )
  WHEN p.branch_id IS NOT NULL THEN ARRAY[p.branch_id]
  ELSE '{}'::uuid[]
END
FROM assignments a;
