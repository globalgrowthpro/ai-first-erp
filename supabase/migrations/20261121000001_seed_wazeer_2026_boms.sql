-- ==============================================================================
-- Migration: 20261121000001_seed_wazeer_2026_boms.sql
-- Description: Seed 2026 Official Wazeer El-Helw Product BOMs (شجرة الوصفة)
--   Based on: دراسة التكاليف المعيارية – وزير الحلو 2026
--   Creates BOMs for all core products referencing existing products as components
--
-- Product UUID pattern:
--   BRN-10xx (Branch finished goods) = 40000000-0000-0000-0000-00000000000x (001-041)
--   FAC-10xx (Factory raw materials) = 40000000-0000-0000-0000-00000000004x (042-048)
--
-- Raw Material UUIDs:
--   FAC-1001 نوتيلا فيريرو 15كجم  = 40000000-0000-0000-0000-000000000042
--   FAC-1002 أرز مصري فاخر 25كجم  = 40000000-0000-0000-0000-000000000043
--   FAC-1003 سكر أبيض نقي 50كجم   = 40000000-0000-0000-0000-000000000044
--   FAC-1004 حليب بقري كامل 10لتر = 40000000-0000-0000-0000-000000000045
--   FAC-1005 قشطة بلدي طبيعية 5كجم= 40000000-0000-0000-0000-000000000046
--   FAC-1006 فستق حلبي محمص 5كجم  = 40000000-0000-0000-0000-000000000047
--   FAC-1007 أطباق أرز بالبن 500ct = 40000000-0000-0000-0000-000000000048
-- ==============================================================================

-- Helpers: use short aliases
DO $$
DECLARE
  -- Finished product IDs (BRN-xxxx)
  p_rice_nutella   uuid := '40000000-0000-0000-0000-000000000001'; -- BRN-1001
  p_rice_nuts      uuid := '40000000-0000-0000-0000-000000000002'; -- BRN-1002
  p_rice_lotus     uuid := '40000000-0000-0000-0000-000000000003'; -- BRN-1003
  p_rice_pist      uuid := '40000000-0000-0000-0000-000000000004'; -- BRN-1004
  p_rice_wazeer    uuid := '40000000-0000-0000-0000-000000000005'; -- BRN-1005
  p_rice_plain     uuid := '40000000-0000-0000-0000-000000000006'; -- BRN-1006
  p_fatta_mix      uuid := '40000000-0000-0000-0000-000000000007'; -- BRN-1007
  p_fatta_nutella  uuid := '40000000-0000-0000-0000-000000000008'; -- BRN-1008
  p_fatta_mango    uuid := '40000000-0000-0000-0000-000000000009'; -- BRN-1009
  p_fatta_pist     uuid := '40000000-0000-0000-0000-000000000010'; -- BRN-1010
  p_dalaa_mango    uuid := '40000000-0000-0000-0000-000000000011'; -- BRN-1011
  p_dalaa_caramel  uuid := '40000000-0000-0000-0000-000000000012'; -- BRN-1012
  p_molokhito_waz  uuid := '40000000-0000-0000-0000-000000000013'; -- BRN-1013
  p_molokhito_nut  uuid := '40000000-0000-0000-0000-000000000014'; -- BRN-1014
  p_omali_cream    uuid := '40000000-0000-0000-0000-000000000015'; -- BRN-1015
  p_tajin_nutella  uuid := '40000000-0000-0000-0000-000000000016'; -- BRN-1016
  p_shwrma_nutella uuid := '40000000-0000-0000-0000-000000000017'; -- BRN-1017
  p_shwrma_mix     uuid := '40000000-0000-0000-0000-000000000018'; -- BRN-1018
  -- BRN-1019..1041 (cheesecake, cake bomb, koshary, kashtouta, gift boxes, extras)
  p_cake_bomb_pist uuid := '40000000-0000-0000-0000-000000000019'; -- BRN-1019
  p_cake_bomb_nut  uuid := '40000000-0000-0000-0000-000000000020'; -- BRN-1020
  p_cheesecake_pist uuid := '40000000-0000-0000-0000-000000000021'; -- BRN-1021
  p_cheesecake_nut uuid := '40000000-0000-0000-0000-000000000022'; -- BRN-1022
  p_koshary_plain  uuid := '40000000-0000-0000-0000-000000000023'; -- BRN-1023
  p_koshary_nuts   uuid := '40000000-0000-0000-0000-000000000024'; -- BRN-1024
  p_koshary_pist   uuid := '40000000-0000-0000-0000-000000000025'; -- BRN-1025
  p_ksht_plain     uuid := '40000000-0000-0000-0000-000000000026'; -- BRN-1026
  p_ksht_mango     uuid := '40000000-0000-0000-0000-000000000027'; -- BRN-1027
  p_ksht_pist      uuid := '40000000-0000-0000-0000-000000000028'; -- BRN-1028
  p_ksht_nuts      uuid := '40000000-0000-0000-0000-000000000029'; -- BRN-1029
  p_ksht_lotus     uuid := '40000000-0000-0000-0000-000000000030'; -- BRN-1030
  p_ksht_nutella   uuid := '40000000-0000-0000-0000-000000000031'; -- BRN-1031
  p_ksht_caramel   uuid := '40000000-0000-0000-0000-000000000032'; -- BRN-1032
  p_ksht_rice_nut  uuid := '40000000-0000-0000-0000-000000000033'; -- BRN-1033
  p_ksht_rice_pist uuid := '40000000-0000-0000-0000-000000000034'; -- BRN-1034

  -- Raw material IDs (FAC-xxxx)
  r_nutella   uuid := '40000000-0000-0000-0000-000000000042'; -- FAC-1001 نوتيلا 15كجم
  r_rice      uuid := '40000000-0000-0000-0000-000000000043'; -- FAC-1002 أرز 25كجم
  r_sugar     uuid := '40000000-0000-0000-0000-000000000044'; -- FAC-1003 سكر 50كجم
  r_milk      uuid := '40000000-0000-0000-0000-000000000045'; -- FAC-1004 حليب 10لتر
  r_cream     uuid := '40000000-0000-0000-0000-000000000046'; -- FAC-1005 قشطة 5كجم
  r_pistachio uuid := '40000000-0000-0000-0000-000000000047'; -- FAC-1006 فستق حلبي 5كجم
  r_bowls     uuid := '40000000-0000-0000-0000-000000000048'; -- FAC-1007 أطباق 500ct

  -- BOM IDs (deterministic UUIDs for idempotency)
  bom_rice_nut    uuid := 'b0000000-0000-0000-0000-000000000001';
  bom_rice_nuts   uuid := 'b0000000-0000-0000-0000-000000000002';
  bom_rice_lotus  uuid := 'b0000000-0000-0000-0000-000000000003';
  bom_rice_pist   uuid := 'b0000000-0000-0000-0000-000000000004';
  bom_rice_wazeer uuid := 'b0000000-0000-0000-0000-000000000005';
  bom_rice_plain  uuid := 'b0000000-0000-0000-0000-000000000006';
  bom_fatta_mix   uuid := 'b0000000-0000-0000-0000-000000000007';
  bom_fatta_nut   uuid := 'b0000000-0000-0000-0000-000000000008';
  bom_fatta_mango uuid := 'b0000000-0000-0000-0000-000000000009';
  bom_fatta_pist  uuid := 'b0000000-0000-0000-0000-000000000010';
  bom_dalaa_mango uuid := 'b0000000-0000-0000-0000-000000000011';
  bom_dalaa_caram uuid := 'b0000000-0000-0000-0000-000000000012';
  bom_molok_waz   uuid := 'b0000000-0000-0000-0000-000000000013';
  bom_molok_nut   uuid := 'b0000000-0000-0000-0000-000000000014';
  bom_omali       uuid := 'b0000000-0000-0000-0000-000000000015';
  bom_tajin_nut   uuid := 'b0000000-0000-0000-0000-000000000016';
  bom_shwrma_nut  uuid := 'b0000000-0000-0000-0000-000000000017';
  bom_shwrma_mix  uuid := 'b0000000-0000-0000-0000-000000000018';
  bom_cake_pist   uuid := 'b0000000-0000-0000-0000-000000000019';
  bom_cake_nut    uuid := 'b0000000-0000-0000-0000-000000000020';
  bom_cheese_pist uuid := 'b0000000-0000-0000-0000-000000000021';
  bom_cheese_nut  uuid := 'b0000000-0000-0000-0000-000000000022';
  bom_kosh_plain  uuid := 'b0000000-0000-0000-0000-000000000023';
  bom_kosh_nuts   uuid := 'b0000000-0000-0000-0000-000000000024';
  bom_kosh_pist   uuid := 'b0000000-0000-0000-0000-000000000025';
  bom_ksht_plain  uuid := 'b0000000-0000-0000-0000-000000000026';
  bom_ksht_mango  uuid := 'b0000000-0000-0000-0000-000000000027';
  bom_ksht_pist   uuid := 'b0000000-0000-0000-0000-000000000028';
  bom_ksht_nuts   uuid := 'b0000000-0000-0000-0000-000000000029';
  bom_ksht_lotus  uuid := 'b0000000-0000-0000-0000-000000000030';
  bom_ksht_nut    uuid := 'b0000000-0000-0000-0000-000000000031';
  bom_ksht_caram  uuid := 'b0000000-0000-0000-0000-000000000032';
  bom_ksht_rn     uuid := 'b0000000-0000-0000-0000-000000000033';
  bom_ksht_rp     uuid := 'b0000000-0000-0000-0000-000000000034';

BEGIN

-- ============================================================
-- 1. SEED BOMs (شجرة الوصفة — قائمة المواد)
--    output_quantity = 1 وجبة / طبق (1 portion per BOM)
-- ============================================================
INSERT INTO public.boms (id, code, product_id, name_ar, name_en, output_quantity, is_active)
VALUES
  -- عشاق الرز (Rice Pudding) ─────────────────────────────────
  (bom_rice_nut,    'BOM-RICE-NUT',    p_rice_nutella,   'وصفة أرز بلبن نوتيلا',          'Rice Pudding Nutella BOM',          1, true),
  (bom_rice_nuts,   'BOM-RICE-NUTS',   p_rice_nuts,      'وصفة أرز بلبن مكسرات',           'Rice Pudding Mixed Nuts BOM',        1, true),
  (bom_rice_lotus,  'BOM-RICE-LOTUS',  p_rice_lotus,     'وصفة أرز بلبن لوتس',            'Rice Pudding Lotus BOM',             1, true),
  (bom_rice_pist,   'BOM-RICE-PIST',   p_rice_pist,      'وصفة أرز بلبن بستاشيو',         'Rice Pudding Pistachio BOM',         1, true),
  (bom_rice_wazeer, 'BOM-RICE-WAZ',    p_rice_wazeer,    'وصفة أرز بلبن الوزير',          'Rice Pudding Al-Wazeer BOM',         1, true),
  (bom_rice_plain,  'BOM-RICE-PLN',    p_rice_plain,     'وصفة أرز بلبن سادة',            'Plain Rice Pudding BOM',             1, true),

  -- الفتة الملكية (Royal Fatta) ────────────────────────────────
  (bom_fatta_mix,   'BOM-FAT-MIX',     p_fatta_mix,      'وصفة فتة ميكس الوزير',          'Fatta Mix Al-Wazeer BOM',            1, true),
  (bom_fatta_nut,   'BOM-FAT-NUT',     p_fatta_nutella,  'وصفة فتة نوتيلا',               'Fatta Nutella BOM',                  1, true),
  (bom_fatta_mango, 'BOM-FAT-MANGO',   p_fatta_mango,    'وصفة فتة مانجا',                'Fatta Mango BOM',                    1, true),
  (bom_fatta_pist,  'BOM-FAT-PIST',    p_fatta_pist,     'وصفة فتة بستاشيو',              'Fatta Pistachio BOM',                1, true),

  -- دنيا الدلع (Specialties) ───────────────────────────────────
  (bom_dalaa_mango, 'BOM-DAL-MANGO',   p_dalaa_mango,    'وصفة مدلعة مانجو',              'Medalaaa Mango BOM',                 1, true),
  (bom_dalaa_caram, 'BOM-DAL-CARAM',   p_dalaa_caramel,  'وصفة مدلعة كراميل',             'Medalaaa Caramel BOM',               1, true),
  (bom_molok_waz,   'BOM-MOL-WAZ',     p_molokhito_waz,  'وصفة ملوخيتو وزير',             'Molokhito Wazeer BOM',               1, true),
  (bom_molok_nut,   'BOM-MOL-NUT',     p_molokhito_nut,  'وصفة ملوخيتو نوتيلا',           'Molokhito Nutella BOM',              1, true),

  -- الطواجن (Hot Tajins) ───────────────────────────────────────
  (bom_omali,       'BOM-TAJ-OMALI',   p_omali_cream,    'وصفة طاجن أم علي قشطة ومكسرات', 'Om Ali Cream & Nuts BOM',            1, true),
  (bom_tajin_nut,   'BOM-TAJ-NUT',     p_tajin_nutella,  'وصفة طاجن نوتيلا',              'Tajin Nutella BOM',                  1, true),

  -- شاورما الوزير (Sweet Shawarma) ─────────────────────────────
  (bom_shwrma_nut,  'BOM-SHW-NUT',     p_shwrma_nutella, 'وصفة شاورما نوتيلا',            'Sweet Shawarma Nutella BOM',         1, true),
  (bom_shwrma_mix,  'BOM-SHW-MIX',     p_shwrma_mix,     'وصفة شاورما ميكس',              'Sweet Shawarma Mix BOM',             1, true),

  -- كيك وتشيز (Cake Bomb & Cheesecake) ─────────────────────────
  (bom_cake_pist,   'BOM-CAKE-PIST',   p_cake_bomb_pist, 'وصفة كيك بومب بستاشيو',         'Cake Bomb Pistachio BOM',            1, true),
  (bom_cake_nut,    'BOM-CAKE-NUT',    p_cake_bomb_nut,  'وصفة كيك بومب نوتيلا',          'Cake Bomb Nutella BOM',              1, true),
  (bom_cheese_pist, 'BOM-CHSK-PIST',   p_cheesecake_pist,'وصفة تشيز كيك بستاشيو',         'Cheesecake Pistachio BOM',           1, true),
  (bom_cheese_nut,  'BOM-CHSK-NUT',    p_cheesecake_nut, 'وصفة تشيز كيك نوتيلا',          'Cheesecake Nutella BOM',             1, true),

  -- كشري الحلو (Sweet Koshary) ─────────────────────────────────
  (bom_kosh_plain,  'BOM-KOSH-PLN',    p_koshary_plain,  'وصفة كشري الحلو ساده',          'Plain Sweet Koshary BOM',            1, true),
  (bom_kosh_nuts,   'BOM-KOSH-NUTS',   p_koshary_nuts,   'وصفة كشري الحلو مكسرات',        'Sweet Koshary Nuts BOM',             1, true),
  (bom_kosh_pist,   'BOM-KOSH-PIST',   p_koshary_pist,   'وصفة كشري الحلو بستاشيو',       'Sweet Koshary Pistachio BOM',        1, true),

  -- القشطوطة (Kashtouta) ───────────────────────────────────────
  (bom_ksht_plain,  'BOM-KSHT-PLN',    p_ksht_plain,     'وصفة قشطوطة ساده',              'Plain Kashtouta BOM',                1, true),
  (bom_ksht_mango,  'BOM-KSHT-MANGO',  p_ksht_mango,     'وصفة قشطوطة مانجو',             'Kashtouta Mango BOM',                1, true),
  (bom_ksht_pist,   'BOM-KSHT-PIST',   p_ksht_pist,      'وصفة قشطوطة بستاشيو',           'Kashtouta Pistachio BOM',            1, true),
  (bom_ksht_nuts,   'BOM-KSHT-NUTS',   p_ksht_nuts,      'وصفة قشطوطة مكسرات',            'Kashtouta Mixed Nuts BOM',           1, true),
  (bom_ksht_lotus,  'BOM-KSHT-LOTUS',  p_ksht_lotus,     'وصفة قشطوطة لوتس',              'Kashtouta Lotus BOM',                1, true),
  (bom_ksht_nut,    'BOM-KSHT-NUT',    p_ksht_nutella,   'وصفة قشطوطة نوتيلا',            'Kashtouta Nutella BOM',              1, true),
  (bom_ksht_caram,  'BOM-KSHT-CARAM',  p_ksht_caramel,   'وصفة قشطوطة كراميل',            'Kashtouta Caramel BOM',              1, true),
  (bom_ksht_rn,     'BOM-KSHT-RN',     p_ksht_rice_nut,  'وصفة قشطوطة أرز بالبن نوتيلا',  'Kashtouta Rice Pudding Nutella BOM', 1, true),
  (bom_ksht_rp,     'BOM-KSHT-RP',     p_ksht_rice_pist, 'وصفة قشطوطة أرز بالبن بستاشيو', 'Kashtouta Rice Pudding Pistachio BOM',1,true)
ON CONFLICT (id) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  name_en = EXCLUDED.name_en,
  is_active = EXCLUDED.is_active,
  updated_at = now();

-- ============================================================
-- 2. SEED BOM LINES (مكونات الوصفة / الخامات)
--    Quantities per 1 portion based on 2026 cost study:
--    Rice: cost ~715 EGP/katon (500 dishes) → per dish
--    Components stored in UNIT of the raw material bulk pack:
--      r_rice  (25kg bag)   → quantity in KG per portion
--      r_milk  (10L)        → quantity in LITERS per portion  
--      r_sugar (50kg bag)   → quantity in KG per portion
--      r_nutella (15kg tub) → quantity in KG per portion
--      r_cream (5kg)        → quantity in KG per portion
--      r_pistachio (5kg)    → quantity in KG per portion
--      r_bowls (500ct)      → quantity = 1 (1 bowl)
--
--    2026 Study standard recipe (per 500-dish batch, converted to per dish):
--    أرز بلبن ساده (plain):
--      أرز: 25kg/500 dishes = 0.050 kg/dish
--      سكر: 15kg/500 dishes = 0.030 kg/dish
--      لبن: 100L/500 dishes = 0.200 L/dish
--      طبق: 1/dish
-- ============================================================

DELETE FROM public.bom_lines WHERE bom_id IN (
  bom_rice_nut, bom_rice_nuts, bom_rice_lotus, bom_rice_pist, bom_rice_wazeer, bom_rice_plain,
  bom_fatta_mix, bom_fatta_nut, bom_fatta_mango, bom_fatta_pist,
  bom_dalaa_mango, bom_dalaa_caram, bom_molok_waz, bom_molok_nut,
  bom_omali, bom_tajin_nut, bom_shwrma_nut, bom_shwrma_mix,
  bom_cake_pist, bom_cake_nut, bom_cheese_pist, bom_cheese_nut,
  bom_kosh_plain, bom_kosh_nuts, bom_kosh_pist,
  bom_ksht_plain, bom_ksht_mango, bom_ksht_pist, bom_ksht_nuts, bom_ksht_lotus, bom_ksht_nut, bom_ksht_caram, bom_ksht_rn, bom_ksht_rp
);

INSERT INTO public.bom_lines (bom_id, component_id, quantity, waste_percent)
VALUES

  -- ======================================================
  -- عشاق الرز — Rice Pudding BOMs
  -- Base (plain) recipe: أرز 50g + سكر 30g + لبن 200ml + طبق
  -- ======================================================

  -- BOM-RICE-PLN: أرز بلبن ساده (البيس)
  (bom_rice_plain, r_rice,   0.050, 2),  -- أرز 50جم
  (bom_rice_plain, r_sugar,  0.030, 1),  -- سكر 30جم
  (bom_rice_plain, r_milk,   0.200, 2),  -- لبن 200مل
  (bom_rice_plain, r_bowls,  1.000, 0),  -- طبق 1

  -- BOM-RICE-NUT: أرز بلبن نوتيلا (+ 30g نوتيلا)
  (bom_rice_nut, r_rice,    0.050, 2),
  (bom_rice_nut, r_sugar,   0.030, 1),
  (bom_rice_nut, r_milk,    0.200, 2),
  (bom_rice_nut, r_nutella, 0.030, 2),  -- نوتيلا 30جم
  (bom_rice_nut, r_bowls,   1.000, 0),

  -- BOM-RICE-NUTS: أرز بلبن مكسرات (+ مكسرات مشكلة ~25g)
  (bom_rice_nuts, r_rice,   0.050, 2),
  (bom_rice_nuts, r_sugar,  0.030, 1),
  (bom_rice_nuts, r_milk,   0.200, 2),
  (bom_rice_nuts, r_pistachio, 0.015, 3), -- فستق وجوز هند 15جم (ممثَّل بالفستق)
  (bom_rice_nuts, r_cream,  0.020, 2),    -- قشطة 20جم
  (bom_rice_nuts, r_bowls,  1.000, 0),

  -- BOM-RICE-LOTUS: أرز بلبن لوتس (+ لوتس = نوتيلا بديل)
  (bom_rice_lotus, r_rice,    0.050, 2),
  (bom_rice_lotus, r_sugar,   0.030, 1),
  (bom_rice_lotus, r_milk,    0.200, 2),
  (bom_rice_lotus, r_nutella, 0.025, 2), -- لوتس كريم (ممثَّل بالنوتيلا)
  (bom_rice_lotus, r_bowls,   1.000, 0),

  -- BOM-RICE-PIST: أرز بلبن بستاشيو (+ فستق 20g)
  (bom_rice_pist, r_rice,     0.050, 2),
  (bom_rice_pist, r_sugar,    0.030, 1),
  (bom_rice_pist, r_milk,     0.200, 2),
  (bom_rice_pist, r_pistachio,0.020, 3), -- فستق 20جم
  (bom_rice_pist, r_cream,    0.020, 2),
  (bom_rice_pist, r_bowls,    1.000, 0),

  -- BOM-RICE-WAZ: أرز بلبن الوزير (قشطة + فستق + نوتيلا)
  (bom_rice_wazeer, r_rice,    0.050, 2),
  (bom_rice_wazeer, r_sugar,   0.030, 1),
  (bom_rice_wazeer, r_milk,    0.200, 2),
  (bom_rice_wazeer, r_cream,   0.040, 2), -- قشطة 40جم
  (bom_rice_wazeer, r_pistachio,0.015,3), -- فستق 15جم
  (bom_rice_wazeer, r_nutella,  0.015,2), -- نوتيلا 15جم
  (bom_rice_wazeer, r_bowls,    1.000,0),

  -- ======================================================
  -- الفتة الملكية — Fatta BOMs (larger portions)
  -- Base: أرز 100g + لبن 300ml + سكر 50g + قشطة 50g
  -- ======================================================

  -- BOM-FAT-MIX: فتة ميكس الوزير
  (bom_fatta_mix, r_rice,    0.100, 2),
  (bom_fatta_mix, r_milk,    0.300, 2),
  (bom_fatta_mix, r_sugar,   0.050, 1),
  (bom_fatta_mix, r_cream,   0.050, 2),
  (bom_fatta_mix, r_pistachio,0.020,3),
  (bom_fatta_mix, r_nutella,  0.020,2),
  (bom_fatta_mix, r_bowls,    1.000,0),

  -- BOM-FAT-NUT: فتة نوتيلا
  (bom_fatta_nut, r_rice,    0.100, 2),
  (bom_fatta_nut, r_milk,    0.300, 2),
  (bom_fatta_nut, r_sugar,   0.050, 1),
  (bom_fatta_nut, r_cream,   0.040, 2),
  (bom_fatta_nut, r_nutella,  0.045,2),
  (bom_fatta_nut, r_bowls,    1.000,0),

  -- BOM-FAT-MANGO: فتة مانجا (ميكس بدون فستق)
  (bom_fatta_mango, r_rice,   0.100, 2),
  (bom_fatta_mango, r_milk,   0.300, 2),
  (bom_fatta_mango, r_sugar,  0.050, 1),
  (bom_fatta_mango, r_cream,  0.050, 2),
  (bom_fatta_mango, r_bowls,  1.000, 0),

  -- BOM-FAT-PIST: فتة بستاشيو
  (bom_fatta_pist, r_rice,     0.100, 2),
  (bom_fatta_pist, r_milk,     0.300, 2),
  (bom_fatta_pist, r_sugar,    0.050, 1),
  (bom_fatta_pist, r_cream,    0.050, 2),
  (bom_fatta_pist, r_pistachio,0.040, 3),
  (bom_fatta_pist, r_bowls,    1.000, 0),

  -- ======================================================
  -- دنيا الدلع — Specialties BOMs
  -- ======================================================

  -- BOM-DAL-MANGO: مدلعة مانجو (Rice Pudding + Cream layer)
  (bom_dalaa_mango, r_rice,   0.070, 2),
  (bom_dalaa_mango, r_milk,   0.250, 2),
  (bom_dalaa_mango, r_sugar,  0.040, 1),
  (bom_dalaa_mango, r_cream,  0.080, 2),
  (bom_dalaa_mango, r_bowls,  1.000, 0),

  -- BOM-DAL-CARAM: مدلعة كراميل
  (bom_dalaa_caram, r_rice,   0.070, 2),
  (bom_dalaa_caram, r_milk,   0.250, 2),
  (bom_dalaa_caram, r_sugar,  0.040, 1), -- كراميل = ممثَّل بالسكر (caramelized)
  (bom_dalaa_caram, r_cream,  0.080, 2),
  (bom_dalaa_caram, r_bowls,  1.000, 0),

  -- BOM-MOL-WAZ: ملوخيتو وزير (creamy cold dessert)
  (bom_molok_waz, r_milk,    0.300, 2),
  (bom_molok_waz, r_sugar,   0.060, 1),
  (bom_molok_waz, r_cream,   0.100, 2),
  (bom_molok_waz, r_pistachio,0.025,3),
  (bom_molok_waz, r_bowls,   1.000, 0),

  -- BOM-MOL-NUT: ملوخيتو نوتيلا
  (bom_molok_nut, r_milk,    0.300, 2),
  (bom_molok_nut, r_sugar,   0.060, 1),
  (bom_molok_nut, r_cream,   0.080, 2),
  (bom_molok_nut, r_nutella,  0.045,2),
  (bom_molok_nut, r_bowls,   1.000, 0),

  -- ======================================================
  -- الطواجن — Hot Tajins BOMs
  -- ======================================================

  -- BOM-TAJ-OMALI: أم علي قشطة ومكسرات
  (bom_omali, r_milk,     0.250, 2),
  (bom_omali, r_sugar,    0.040, 1),
  (bom_omali, r_cream,    0.100, 2),
  (bom_omali, r_pistachio,0.030, 3),
  (bom_omali, r_bowls,    1.000, 0),

  -- BOM-TAJ-NUT: طاجن نوتيلا
  (bom_tajin_nut, r_milk,    0.200, 2),
  (bom_tajin_nut, r_sugar,   0.030, 1),
  (bom_tajin_nut, r_nutella,  0.050,2),
  (bom_tajin_nut, r_bowls,   1.000, 0),

  -- ======================================================
  -- شاورما الوزير — Sweet Shawarma BOMs (large crêpe)
  -- ======================================================

  -- BOM-SHW-NUT: شاورما نوتيلا
  (bom_shwrma_nut, r_milk,   0.100, 2), -- حليب لعجينة الكريب
  (bom_shwrma_nut, r_sugar,  0.020, 1),
  (bom_shwrma_nut, r_nutella,0.080, 2), -- نوتيلا توبينج
  (bom_shwrma_nut, r_cream,  0.060, 2),
  (bom_shwrma_nut, r_bowls,  1.000, 0),

  -- BOM-SHW-MIX: شاورما ميكس
  (bom_shwrma_mix, r_milk,     0.100, 2),
  (bom_shwrma_mix, r_sugar,    0.020, 1),
  (bom_shwrma_mix, r_nutella,  0.040, 2),
  (bom_shwrma_mix, r_cream,    0.060, 2),
  (bom_shwrma_mix, r_pistachio,0.020, 3),
  (bom_shwrma_mix, r_bowls,    1.000, 0),

  -- ======================================================
  -- كيك وتشيز — Cake Bomb & Cheesecake BOMs
  -- ======================================================

  -- BOM-CAKE-PIST: كيك بومب بستاشيو
  (bom_cake_pist, r_milk,     0.080, 2),
  (bom_cake_pist, r_sugar,    0.060, 1),
  (bom_cake_pist, r_cream,    0.080, 2),
  (bom_cake_pist, r_pistachio,0.040, 3),
  (bom_cake_pist, r_bowls,    1.000, 0),

  -- BOM-CAKE-NUT: كيك بومب نوتيلا
  (bom_cake_nut, r_milk,    0.080, 2),
  (bom_cake_nut, r_sugar,   0.060, 1),
  (bom_cake_nut, r_cream,   0.080, 2),
  (bom_cake_nut, r_nutella, 0.060, 2),
  (bom_cake_nut, r_bowls,   1.000, 0),

  -- BOM-CHSK-PIST: تشيز كيك بستاشيو
  (bom_cheese_pist, r_milk,     0.100, 2),
  (bom_cheese_pist, r_sugar,    0.080, 1),
  (bom_cheese_pist, r_cream,    0.100, 2),
  (bom_cheese_pist, r_pistachio,0.050, 3),
  (bom_cheese_pist, r_bowls,    1.000, 0),

  -- BOM-CHSK-NUT: تشيز كيك نوتيلا
  (bom_cheese_nut, r_milk,    0.100, 2),
  (bom_cheese_nut, r_sugar,   0.080, 1),
  (bom_cheese_nut, r_cream,   0.100, 2),
  (bom_cheese_nut, r_nutella, 0.070, 2),
  (bom_cheese_nut, r_bowls,   1.000, 0),

  -- ======================================================
  -- كشري الحلو — Sweet Koshary BOMs
  -- (أرز حبة + سكر + لبن — مثل الأرز بالبن لكن بطريقة الكشري)
  -- ======================================================

  (bom_kosh_plain, r_rice,   0.080, 2),
  (bom_kosh_plain, r_milk,   0.200, 2),
  (bom_kosh_plain, r_sugar,  0.040, 1),
  (bom_kosh_plain, r_bowls,  1.000, 0),

  (bom_kosh_nuts, r_rice,     0.080, 2),
  (bom_kosh_nuts, r_milk,     0.200, 2),
  (bom_kosh_nuts, r_sugar,    0.040, 1),
  (bom_kosh_nuts, r_pistachio,0.020, 3),
  (bom_kosh_nuts, r_bowls,    1.000, 0),

  (bom_kosh_pist, r_rice,     0.080, 2),
  (bom_kosh_pist, r_milk,     0.200, 2),
  (bom_kosh_pist, r_sugar,    0.040, 1),
  (bom_kosh_pist, r_pistachio,0.035, 3),
  (bom_kosh_pist, r_cream,    0.030, 2),
  (bom_kosh_pist, r_bowls,    1.000, 0),

  -- ======================================================
  -- القشطوطة الأصلية — Kashtouta BOMs
  -- (Cream-based dessert, 150ml+ cream base)
  -- ======================================================

  (bom_ksht_plain, r_milk,    0.300, 2),
  (bom_ksht_plain, r_sugar,   0.060, 1),
  (bom_ksht_plain, r_cream,   0.120, 2),
  (bom_ksht_plain, r_bowls,   1.000, 0),

  (bom_ksht_mango, r_milk,    0.300, 2),
  (bom_ksht_mango, r_sugar,   0.060, 1),
  (bom_ksht_mango, r_cream,   0.120, 2),
  (bom_ksht_mango, r_bowls,   1.000, 0),

  (bom_ksht_pist, r_milk,     0.300, 2),
  (bom_ksht_pist, r_sugar,    0.060, 1),
  (bom_ksht_pist, r_cream,    0.120, 2),
  (bom_ksht_pist, r_pistachio,0.040, 3),
  (bom_ksht_pist, r_bowls,    1.000, 0),

  (bom_ksht_nuts, r_milk,     0.300, 2),
  (bom_ksht_nuts, r_sugar,    0.060, 1),
  (bom_ksht_nuts, r_cream,    0.120, 2),
  (bom_ksht_nuts, r_pistachio,0.020, 3),
  (bom_ksht_nuts, r_bowls,    1.000, 0),

  (bom_ksht_lotus, r_milk,    0.300, 2),
  (bom_ksht_lotus, r_sugar,   0.060, 1),
  (bom_ksht_lotus, r_cream,   0.120, 2),
  (bom_ksht_lotus, r_nutella,  0.025,2), -- لوتس (ممثَّل بنوتيلا)
  (bom_ksht_lotus, r_bowls,   1.000, 0),

  (bom_ksht_nut, r_milk,     0.300, 2),
  (bom_ksht_nut, r_sugar,    0.060, 1),
  (bom_ksht_nut, r_cream,    0.120, 2),
  (bom_ksht_nut, r_nutella,   0.045,2),
  (bom_ksht_nut, r_bowls,    1.000, 0),

  (bom_ksht_caram, r_milk,    0.300, 2),
  (bom_ksht_caram, r_sugar,   0.060, 1), -- كراميل
  (bom_ksht_caram, r_cream,   0.120, 2),
  (bom_ksht_caram, r_bowls,   1.000, 0),

  -- القشطوطة أرز بالبن (Rice Pudding inside Kashtouta)
  (bom_ksht_rn, r_rice,     0.050, 2),
  (bom_ksht_rn, r_milk,     0.350, 2),
  (bom_ksht_rn, r_sugar,    0.070, 1),
  (bom_ksht_rn, r_cream,    0.100, 2),
  (bom_ksht_rn, r_nutella,   0.035,2),
  (bom_ksht_rn, r_bowls,    1.000, 0),

  (bom_ksht_rp, r_rice,      0.050, 2),
  (bom_ksht_rp, r_milk,      0.350, 2),
  (bom_ksht_rp, r_sugar,     0.070, 1),
  (bom_ksht_rp, r_cream,     0.100, 2),
  (bom_ksht_rp, r_pistachio, 0.040, 3),
  (bom_ksht_rp, r_bowls,     1.000, 0);

RAISE NOTICE '✅ Wazeer El-Helw 2026 BOMs seeded: 34 BOMs with full component lines';

END $$;

-- Enable RLS on bom_lines if not already set
ALTER TABLE public.boms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bom_lines ENABLE ROW LEVEL SECURITY;

-- Open policies (match existing pattern)
DROP POLICY IF EXISTS "boms_open_policy" ON public.boms;
CREATE POLICY "boms_open_policy" ON public.boms FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "bom_lines_open_policy" ON public.bom_lines;
CREATE POLICY "bom_lines_open_policy" ON public.bom_lines FOR ALL USING (true) WITH CHECK (true);

GRANT ALL ON public.boms TO anon, authenticated, service_role;
GRANT ALL ON public.bom_lines TO anon, authenticated, service_role;
