-- Migration: Treasury Bank Reconciliation & Post-Dated Checks (PDC)
-- Date: 2026-11-27

CREATE TABLE IF NOT EXISTS public.post_dated_checks (
  id text PRIMARY KEY,
  check_number text NOT NULL,
  direction text NOT NULL CHECK (direction IN ('receivable', 'payable')),
  party_name text NOT NULL,
  bank_name text NOT NULL,
  amount numeric(14, 2) NOT NULL CHECK (amount > 0),
  issue_date date NOT NULL,
  due_date date NOT NULL,
  status text NOT NULL DEFAULT 'received'
    CHECK (status IN ('received', 'deposited', 'cleared', 'bounced')),
  safe_id text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_pdc_status_due ON public.post_dated_checks (status, due_date);

CREATE TABLE IF NOT EXISTS public.bank_statement_lines (
  id text PRIMARY KEY,
  bank_safe_id text NOT NULL,
  tx_date date NOT NULL,
  description text NOT NULL,
  reference text,
  amount numeric(14, 2) NOT NULL,
  matched_tx_id text,
  status text NOT NULL DEFAULT 'unmatched' CHECK (status IN ('unmatched', 'matched')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_bank_stmt_safe ON public.bank_statement_lines (bank_safe_id, status);

ALTER TABLE public.post_dated_checks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bank_statement_lines ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "pdc_read_all" ON public.post_dated_checks;
CREATE POLICY "pdc_read_all"
  ON public.post_dated_checks FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "pdc_write_action" ON public.post_dated_checks;
CREATE POLICY "pdc_write_action"
  ON public.post_dated_checks FOR ALL TO authenticated
  USING (public.has_action('payment.approve') OR public.has_action('accounting.edit'))
  WITH CHECK (public.has_action('payment.approve') OR public.has_action('accounting.edit'));

DROP POLICY IF EXISTS "bank_stmt_read_all" ON public.bank_statement_lines;
CREATE POLICY "bank_stmt_read_all"
  ON public.bank_statement_lines FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "bank_stmt_write_action" ON public.bank_statement_lines;
CREATE POLICY "bank_stmt_write_action"
  ON public.bank_statement_lines FOR ALL TO authenticated
  USING (public.has_action('payment.approve') OR public.has_action('accounting.edit'))
  WITH CHECK (public.has_action('payment.approve') OR public.has_action('accounting.edit'));
