-- Migration: CRM Credit Limits, Loyalty Points, Customer Wallet & Gift Vouchers
-- Date: 2026-11-27

DO $$
BEGIN
  IF to_regclass('public.partners') IS NOT NULL THEN
    ALTER TABLE public.partners
      ADD COLUMN IF NOT EXISTS credit_policy text NOT NULL DEFAULT 'hard_block'
        CHECK (credit_policy IN ('hard_block', 'soft_warn')),
      ADD COLUMN IF NOT EXISTS loyalty_points integer NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS wallet_balance numeric(14, 2) NOT NULL DEFAULT 0;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.gift_vouchers (
  code text PRIMARY KEY,
  initial_amount numeric(14, 2) NOT NULL CHECK (initial_amount > 0),
  remaining_amount numeric(14, 2) NOT NULL CHECK (remaining_amount >= 0),
  customer_name text,
  expires_at date,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'redeemed', 'expired')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.loyalty_transactions (
  id text PRIMARY KEY,
  partner_id text NOT NULL,
  tx_type text NOT NULL CHECK (tx_type IN ('earn', 'redeem', 'wallet_topup', 'wallet_spend')),
  points integer NOT NULL DEFAULT 0,
  amount numeric(14, 2) NOT NULL DEFAULT 0,
  reference text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.gift_vouchers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loyalty_transactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "gift_vouchers_read_all" ON public.gift_vouchers;
CREATE POLICY "gift_vouchers_read_all"
  ON public.gift_vouchers FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "gift_vouchers_write_all" ON public.gift_vouchers;
CREATE POLICY "gift_vouchers_write_all"
  ON public.gift_vouchers FOR ALL TO authenticated
  USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "loyalty_tx_read_all" ON public.loyalty_transactions;
CREATE POLICY "loyalty_tx_read_all"
  ON public.loyalty_transactions FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "loyalty_tx_write_all" ON public.loyalty_transactions;
CREATE POLICY "loyalty_tx_write_all"
  ON public.loyalty_transactions FOR ALL TO authenticated
  USING (true) WITH CHECK (true);
