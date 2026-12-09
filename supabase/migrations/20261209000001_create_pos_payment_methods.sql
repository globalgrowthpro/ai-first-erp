-- ============================================================================
-- Migration: 20261209000001_create_pos_payment_methods.sql
-- Description: Dedicated POS Payment Methods table + seed of all default methods
--              (including Visa Bank Misr & Visa Talabat) + RLS policies.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.pos_payment_methods (
  id text PRIMARY KEY,
  name_ar text NOT NULL,
  name_en text NOT NULL,
  icon text NOT NULL DEFAULT '💳',
  badge_class text NOT NULL DEFAULT 'bg-teal-500/15 border-teal-500/40 text-teal-700 dark:text-teal-300',
  shortcut text,
  category text NOT NULL DEFAULT 'custom',
  description_ar text DEFAULT '',
  description_en text DEFAULT '',
  is_custom boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 100,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_pos_payment_methods_sort
  ON public.pos_payment_methods (is_active, sort_order, created_at);

-- Enable RLS
ALTER TABLE public.pos_payment_methods ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.pos_payment_methods FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.pos_payment_methods TO authenticated, service_role;

DROP POLICY IF EXISTS "pos_payment_methods_read_auth" ON public.pos_payment_methods;
CREATE POLICY "pos_payment_methods_read_auth"
  ON public.pos_payment_methods
  FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS "pos_payment_methods_write_mgr" ON public.pos_payment_methods;
CREATE POLICY "pos_payment_methods_write_mgr"
  ON public.pos_payment_methods
  FOR ALL TO authenticated
  USING (public.is_manager_or_admin())
  WITH CHECK (public.is_manager_or_admin());

-- Seed current POS payment methods
INSERT INTO public.pos_payment_methods (
  id, name_ar, name_en, icon, badge_class, shortcut, category, description_ar, description_en, is_custom, is_active, sort_order
)
VALUES
  ('cash', 'نقداً (كاش)', 'Cash', '💵', 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300', 'F4', 'cash', 'سداد نقدي مباشر بدرج الكاشير', 'Direct cash drawer payment', false, true, 1),
  ('card', 'فيزا / شبكة', 'Card POS', '💳', 'bg-blue-500/15 border-blue-500/40 text-blue-700 dark:text-blue-300', 'F5', 'card', 'ماكينة نقاط البيع POS / مدى', 'Debit & Credit Card POS Terminal', false, true, 2),
  ('visa_bank_misr', 'فيزا بنك مصر', 'Visa Bank Misr', '🏦', 'bg-sky-500/15 border-sky-500/40 text-sky-700 dark:text-sky-300', NULL, 'card', 'ماكينة فيزا بنك مصر', 'Banque Misr Card Terminal', false, true, 3),
  ('visa_talabat', 'فيزا طلبات', 'Visa Talabat', '🛵', 'bg-orange-500/15 border-orange-500/40 text-orange-700 dark:text-orange-300', NULL, 'card', 'دفع فيزا عبر طلبات', 'Talabat Visa / Card Payment', false, true, 4),
  ('wallet', 'إنستاباي / محفظة', 'InstaPay / Wallet', '📱', 'bg-purple-500/15 border-purple-500/40 text-purple-700 dark:text-purple-300', 'F6', 'wallet', 'تحويل إنستاباي أو المحافظ الذكية', 'InstaPay or Mobile e-Wallet', false, true, 5),
  ('waffarha_voucher', 'قسيمة وفرها', 'Waffarha Voucher', '🎟️', 'bg-red-500/15 border-red-500/40 text-red-700 dark:text-red-300', 'F7', 'voucher', 'كوبون أو قسيمة خصم وفرها', 'Waffarha promotional coupon', false, true, 6),
  ('talabat', 'تطبيق طلبات', 'Talabat App', '🛵', 'bg-orange-500/15 border-orange-500/40 text-orange-700 dark:text-orange-300', NULL, 'wallet', 'تحصيل وسداد عبر تطبيق طلبات', 'Talabat delivery app payment', false, true, 7),
  ('split', 'دفع مجزأ', 'Split Pay', '🔄', 'bg-teal-500/15 border-teal-500/40 text-teal-700 dark:text-teal-300', 'F8', 'split', 'تقسيم الحساب بين الكاش والفيزا', 'Split between Cash & Card', false, true, 8),
  ('fawry', 'فوري / أمان', 'Fawry / Aman', '⚡', 'bg-yellow-500/15 border-yellow-500/40 text-yellow-700 dark:text-yellow-400', NULL, 'wallet', 'سداد عبر كود فوري أو أمان', 'Fawry Pay or Aman POS', false, true, 9),
  ('credit', 'آجل / حساب عميل', 'On Account', '🏢', 'bg-amber-500/15 border-amber-500/40 text-amber-700 dark:text-amber-300', NULL, 'credit', 'تسجيل المديونية على حساب العميل', 'Charge to customer credit ledger', false, true, 10),
  ('valu', 'تقسيط (ValU)', 'ValU BNPL', '🛍️', 'bg-indigo-500/15 border-indigo-500/40 text-indigo-700 dark:text-indigo-300', NULL, 'card', 'تقسيط عبر فاليو أو سهولة', 'Buy Now Pay Later Installment', false, true, 11),
  ('bank_transfer', 'تحويل بنكي', 'Bank Transfer', '🏦', 'bg-cyan-500/15 border-cyan-500/40 text-cyan-700 dark:text-cyan-300', NULL, 'wallet', 'تحويل بنكي مباشر', 'Direct Bank Transfer', false, true, 12)
ON CONFLICT (id) DO NOTHING;
