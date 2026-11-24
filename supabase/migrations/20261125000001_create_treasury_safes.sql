-- ==============================================================================
-- Migration: 20261125000001_create_treasury_safes.sql
-- Description: Treasury Safes, Bank Accounts & Cash Movements (سندات القبض والصرف والتحويلات)
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Treasury Safes & Bank Accounts
CREATE TABLE IF NOT EXISTS public.treasury_safes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  name_ar text NOT NULL,
  name_en text NOT NULL,
  safe_type text NOT NULL DEFAULT 'cash' CHECK (safe_type IN ('cash', 'bank', 'branch_safe', 'wallet')),
  branch_id text DEFAULT NULL,
  account_code text DEFAULT '1111',
  currency text NOT NULL DEFAULT 'EGP',
  opening_balance numeric(14,2) NOT NULL DEFAULT 0,
  current_balance numeric(14,2) NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Treasury Cash & Bank Movements (سند قبض / سند صرف / تحويل)
CREATE TABLE IF NOT EXISTS public.treasury_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  voucher_no text NOT NULL UNIQUE,
  safe_id uuid NOT NULL REFERENCES public.treasury_safes(id) ON DELETE CASCADE,
  target_safe_id uuid DEFAULT NULL REFERENCES public.treasury_safes(id) ON DELETE SET NULL,
  tx_type text NOT NULL CHECK (tx_type IN ('receipt', 'payment', 'transfer_in', 'transfer_out', 'pos_settlement')),
  amount numeric(14,2) NOT NULL CHECK (amount > 0),
  balance_before numeric(14,2) NOT NULL DEFAULT 0,
  balance_after numeric(14,2) NOT NULL DEFAULT 0,
  party_name text DEFAULT '',
  counter_account_code text DEFAULT '',
  payment_method text NOT NULL DEFAULT 'cash',
  reference text DEFAULT '',
  notes text DEFAULT '',
  tx_date timestamptz NOT NULL DEFAULT now(),
  created_by text DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_treasury_tx_safe_id ON public.treasury_transactions(safe_id);
CREATE INDEX IF NOT EXISTS idx_treasury_tx_date ON public.treasury_transactions(tx_date DESC);

-- 3. Open RLS policies (matching existing ERP tables)
ALTER TABLE public.treasury_safes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.treasury_transactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow all on treasury_safes" ON public.treasury_safes;
CREATE POLICY "Allow all on treasury_safes" ON public.treasury_safes
  FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow all on treasury_transactions" ON public.treasury_transactions;
CREATE POLICY "Allow all on treasury_transactions" ON public.treasury_transactions
  FOR ALL USING (true) WITH CHECK (true);

-- 4. Enable Supabase Realtime
DO $$
DECLARE
  t text;
  tables text[] := ARRAY['treasury_safes', 'treasury_transactions'];
BEGIN
  FOREACH t IN ARRAY tables LOOP
    BEGIN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
    EXCEPTION WHEN duplicate_object THEN
      NULL;
    END;
  END LOOP;
END $$;

-- 5. Default Safes & Bank Accounts (Starting at 0.00 Balance)
INSERT INTO public.treasury_safes (code, name_ar, name_en, safe_type, account_code, opening_balance, current_balance)
VALUES
  ('SAFE-MAIN', 'الخزينة الرئيسية — الإدارة', 'Main Cash Safe — HQ', 'cash', '1111', 0, 0),
  ('SAFE-KORBA', 'خزينة فرع الكوربة', 'Korba Branch Safe', 'branch_safe', '1112', 0, 0),
  ('BANK-CIB', 'حساب البنك التجاري الدولي (CIB)', 'CIB Bank Account', 'bank', '1113', 0, 0),
  ('BANK-NBE', 'حساب البنك الأهلي المصري (NBE)', 'National Bank of Egypt (NBE)', 'bank', '1114', 0, 0),
  ('WALLET-INSTA', 'محفظة إنستاباي وفودافون كاش', 'InstaPay & Vodafone Cash Wallet', 'wallet', '1115', 0, 0)
ON CONFLICT (code) DO NOTHING;
