-- ==============================================================================
-- Migration: Per-branch POS receipt branding (logo, name, subtitle, phone, footer)
--   1. Adds dedicated receipt branding columns on public.branches
--   2. Adds SECURITY DEFINER RPC `public.upsert_branch_receipt_branding` so
--      both Admins and Branch Managers can persist their branch receipt branding
--      directly to PostgreSQL without loosening admin-only RLS on company_settings.
-- ==============================================================================

ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS logo_url text DEFAULT NULL;
ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS receipt_name_ar text DEFAULT NULL;
ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS receipt_name_en text DEFAULT NULL;
ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS receipt_subtitle text DEFAULT NULL;
ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS receipt_phone text DEFAULT NULL;
ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS receipt_footer_text text DEFAULT NULL;

COMMENT ON COLUMN public.branches.logo_url IS 'Custom receipt logo URL/data-URI for this branch; falls back to company_settings.logo_url when empty';
COMMENT ON COLUMN public.branches.receipt_name_ar IS 'Optional custom Arabic brand/company name on this branch POS receipt';
COMMENT ON COLUMN public.branches.receipt_name_en IS 'Optional custom English brand/company name on this branch POS receipt';
COMMENT ON COLUMN public.branches.receipt_subtitle IS 'Optional custom branch title/address on this branch POS receipt';
COMMENT ON COLUMN public.branches.receipt_phone IS 'Optional custom phone number on this branch POS receipt';
COMMENT ON COLUMN public.branches.receipt_footer_text IS 'Optional custom footer text on this branch POS receipt';

CREATE OR REPLACE FUNCTION public.upsert_branch_receipt_branding(
  p_branch_id text DEFAULT NULL,
  p_branch_code text DEFAULT NULL,
  p_logo_url text DEFAULT NULL,
  p_update_logo boolean DEFAULT false,
  p_name_ar text DEFAULT NULL,
  p_name_en text DEFAULT NULL,
  p_branch_subtitle text DEFAULT NULL,
  p_phone text DEFAULT NULL,
  p_footer_text text DEFAULT NULL,
  p_update_text boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_allowed boolean := false;
  v_branch_row record;
  v_cs_id uuid;
  v_branding jsonb;
  v_logos jsonb;
  v_br_map jsonb;
  v_keys text[] := ARRAY[]::text[];
  v_key text;
  v_entry jsonb;
  v_clean_logo text;
  v_effective_logo text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  -- Allow admins or branch managers (role is stored as text in user_roles)
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = auth.uid()
      AND lower(trim(ur.role::text)) IN ('admin', 'super_admin', 'owner', 'branch_manager', 'manager')
  ) OR public.is_admin_user()
  INTO v_is_allowed;

  IF NOT v_is_allowed THEN
    RAISE EXCEPTION 'Not authorized to update branch receipt branding';
  END IF;

  -- Find matching branch row
  SELECT id, code, logo_url, receipt_name_ar, receipt_name_en, receipt_subtitle, receipt_phone, receipt_footer_text
  INTO v_branch_row
  FROM public.branches
  WHERE (p_branch_id IS NOT NULL AND id::text = trim(p_branch_id))
     OR (p_branch_code IS NOT NULL AND lower(trim(code)) = lower(trim(p_branch_code)))
     OR (p_branch_id IS NOT NULL AND lower(trim(code)) = lower(trim(p_branch_id)))
  LIMIT 1;

  IF v_branch_row.id IS NOT NULL THEN
    v_keys := array_append(v_keys, lower(trim(v_branch_row.id::text)));
    IF v_branch_row.code IS NOT NULL AND trim(v_branch_row.code) <> '' THEN
      v_keys := array_append(v_keys, lower(trim(v_branch_row.code)));
    END IF;

    UPDATE public.branches
    SET
      logo_url = CASE WHEN p_update_logo THEN NULLIF(trim(COALESCE(p_logo_url, '')), '') ELSE logo_url END,
      receipt_name_ar = CASE WHEN p_update_text THEN NULLIF(trim(COALESCE(p_name_ar, '')), '') ELSE receipt_name_ar END,
      receipt_name_en = CASE WHEN p_update_text THEN NULLIF(trim(COALESCE(p_name_en, '')), '') ELSE receipt_name_en END,
      receipt_subtitle = CASE WHEN p_update_text THEN NULLIF(trim(COALESCE(p_branch_subtitle, '')), '') ELSE receipt_subtitle END,
      receipt_phone = CASE WHEN p_update_text THEN NULLIF(trim(COALESCE(p_phone, '')), '') ELSE receipt_phone END,
      receipt_footer_text = CASE WHEN p_update_text THEN NULLIF(trim(COALESCE(p_footer_text, '')), '') ELSE receipt_footer_text END,
      updated_at = now()
    WHERE id = v_branch_row.id;
  ELSE
    IF p_branch_id IS NOT NULL AND trim(p_branch_id) <> '' THEN
      v_keys := array_append(v_keys, lower(trim(p_branch_id)));
    END IF;
    IF p_branch_code IS NOT NULL AND trim(p_branch_code) <> '' AND lower(trim(p_branch_code)) <> lower(trim(COALESCE(p_branch_id, ''))) THEN
      v_keys := array_append(v_keys, lower(trim(p_branch_code)));
    END IF;
  END IF;

  IF array_length(v_keys, 1) IS NULL THEN
    RAISE EXCEPTION 'Branch identifier is required';
  END IF;

  -- Mirror into company_settings.branding for fast cross-device sync (Online & Offline POS)
  SELECT id, COALESCE(branding, '{}'::jsonb)
  INTO v_cs_id, v_branding
  FROM public.company_settings
  LIMIT 1;

  IF v_cs_id IS NOT NULL THEN
    v_logos := COALESCE(v_branding->'branchLogos', '{}'::jsonb);
    v_br_map := COALESCE(v_branding->'branchReceiptBranding', '{}'::jsonb);
    v_clean_logo := NULLIF(trim(COALESCE(p_logo_url, '')), '');

    FOREACH v_key IN ARRAY v_keys LOOP
      v_entry := COALESCE(v_br_map->v_key, '{}'::jsonb);

      IF p_update_logo THEN
        IF v_clean_logo IS NOT NULL THEN
          v_logos := jsonb_set(v_logos, ARRAY[v_key], to_jsonb(v_clean_logo), true);
          v_entry := jsonb_set(v_entry, ARRAY['logoUrl'], to_jsonb(v_clean_logo), true);
        ELSE
          v_logos := v_logos - v_key;
          v_entry := v_entry - 'logoUrl';
        END IF;
      END IF;

      IF p_update_text THEN
        v_effective_logo := COALESCE(NULLIF(trim(COALESCE(v_entry->>'logoUrl', '')), ''), NULLIF(trim(COALESCE(v_logos->>v_key, '')), ''));
        v_entry := '{}'::jsonb;
        IF v_effective_logo IS NOT NULL THEN
          v_entry := jsonb_set(v_entry, ARRAY['logoUrl'], to_jsonb(v_effective_logo), true);
        END IF;
        IF NULLIF(trim(COALESCE(p_name_ar, '')), '') IS NOT NULL THEN
          v_entry := jsonb_set(v_entry, ARRAY['nameAr'], to_jsonb(trim(p_name_ar)), true);
        END IF;
        IF NULLIF(trim(COALESCE(p_name_en, '')), '') IS NOT NULL THEN
          v_entry := jsonb_set(v_entry, ARRAY['nameEn'], to_jsonb(trim(p_name_en)), true);
        END IF;
        IF NULLIF(trim(COALESCE(p_branch_subtitle, '')), '') IS NOT NULL THEN
          v_entry := jsonb_set(v_entry, ARRAY['branchSubtitle'], to_jsonb(trim(p_branch_subtitle)), true);
        END IF;
        IF NULLIF(trim(COALESCE(p_phone, '')), '') IS NOT NULL THEN
          v_entry := jsonb_set(v_entry, ARRAY['phone'], to_jsonb(trim(p_phone)), true);
        END IF;
        IF NULLIF(trim(COALESCE(p_footer_text, '')), '') IS NOT NULL THEN
          v_entry := jsonb_set(v_entry, ARRAY['footerText'], to_jsonb(trim(p_footer_text)), true);
        END IF;
      END IF;

      IF v_entry = '{}'::jsonb THEN
        v_br_map := v_br_map - v_key;
      ELSE
        v_br_map := jsonb_set(v_br_map, ARRAY[v_key], v_entry, true);
      END IF;
    END LOOP;

    v_branding := jsonb_set(v_branding, ARRAY['branchLogos'], v_logos, true);
    v_branding := jsonb_set(v_branding, ARRAY['branchReceiptBranding'], v_br_map, true);

    UPDATE public.company_settings
    SET branding = v_branding,
        updated_at = now()
    WHERE id = v_cs_id;
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'branch_id', v_branch_row.id,
    'branch_code', v_branch_row.code
  );
END;
$$;

REVOKE ALL ON FUNCTION public.upsert_branch_receipt_branding(text, text, text, boolean, text, text, text, text, text, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.upsert_branch_receipt_branding(text, text, text, boolean, text, text, text, text, text, boolean) TO authenticated;
