-- ==============================================================================
-- Migration: Add logo_url column to public.branches for per-branch POS receipts
-- When set, POS receipts (Online & Offline) display the branch's custom logo.
-- When NULL / empty, receipts automatically fall back to company_settings.logo_url.
-- ==============================================================================

ALTER TABLE public.branches
  ADD COLUMN IF NOT EXISTS logo_url text DEFAULT NULL;

COMMENT ON COLUMN public.branches.logo_url IS 'Custom receipt logo URL/data-URI for this branch; falls back to company_settings.logo_url when empty';
