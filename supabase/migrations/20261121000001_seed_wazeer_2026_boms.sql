-- ==============================================================================
-- Migration: 20261121000001_seed_wazeer_2026_boms.sql
-- Description: Seed 2026 Official Wazeer El-Helw Product BOMs (شجرة الوصفة)
--   Based on: دراسة التكاليف المعيارية – وزير الحلو 2026
-- ==============================================================================

-- 1. Correct raw material unit costs, names, and descriptions in products table
--    Converts bulk/carton purchases into standard consumable units (per kg / L / single dish)
UPDATE public.products SET name_ar = 'نوتيلا فيريرو إيطالي (كجم)', name_en = 'Ferrero Nutella (kg)', cost_price = 202.20, sale_price = 202.20 WHERE sku = 'FAC-1001';
UPDATE public.products SET name_ar = 'أرز مصري فاخر (كجم)', name_en = 'Egyptian Premium Rice (kg)', cost_price = 30.00,  sale_price = 30.00  WHERE sku = 'FAC-1002';
UPDATE public.products SET name_ar = 'سكر أبيض نقي (كجم)', name_en = 'White Sugar (kg)', cost_price = 33.00,  sale_price = 33.00  WHERE sku = 'FAC-1003';
UPDATE public.products SET name_ar = 'حليب بقري كامل الدسم (لتر)', name_en = 'Fresh Whole Milk (L)', cost_price = 38.00,  sale_price = 38.00  WHERE sku = 'FAC-1004';
UPDATE public.products SET name_ar = 'قشطة بلدي طبيعية (كجم)', name_en = 'Natural Clotted Cream (kg)', cost_price = 240.00, sale_price = 240.00 WHERE sku = 'FAC-1005';
UPDATE public.products SET name_ar = 'فستق حلبي محمص (كجم)', name_en = 'Roasted Pistachio (kg)', cost_price = 840.00, sale_price = 840.00 WHERE sku = 'FAC-1006';
UPDATE public.products SET name_ar = 'أطباق أرز باللبن مع غطاء (قطعة)', name_en = 'Rice Pudding Bowls & Lids (pc)', cost_price = 0.90,   sale_price = 0.90   WHERE sku = 'FAC-1007';

-- 2. Safely clean up any existing BOMs to prevent duplicate key errors on code
DELETE FROM public.bom_lines WHERE bom_id IN (
  SELECT id FROM public.boms WHERE code LIKE 'BOM-%' OR id >= 'b0000000-0000-0000-0000-000000000000'
);
DELETE FROM public.boms WHERE code LIKE 'BOM-%' OR id >= 'b0000000-0000-0000-0000-000000000000';

-- 2b. Seed stock levels for factory raw materials so kitchen assembly has available quantities
INSERT INTO public.stock_levels (product_id, warehouse_id, quantity)
SELECT p.id, w.id, 500
FROM public.products p
CROSS JOIN public.warehouses w
WHERE p.sku IN ('FAC-1001', 'FAC-1002', 'FAC-1003', 'FAC-1004', 'FAC-1005', 'FAC-1006', 'FAC-1007')
ON CONFLICT (product_id, warehouse_id) DO UPDATE SET quantity = 500;

-- 3. Seed 2026 BOMs and BOM lines
DO $$
DECLARE
  -- Finished products (BRN-xxxx)
  p_rice_nutella   uuid;
  p_rice_nuts      uuid;
  p_rice_lotus     uuid;
  p_rice_pist      uuid;
  p_rice_wazeer    uuid;
  p_rice_plain     uuid;
  p_fatta_mix      uuid;
  p_fatta_nutella  uuid;
  p_fatta_mango    uuid;
  p_fatta_pist     uuid;
  p_dalaa_mango    uuid;
  p_dalaa_caramel  uuid;
  p_molokhito_waz  uuid;
  p_molokhito_nut  uuid;
  p_omali_cream    uuid;
  p_tajin_nutella  uuid;
  p_shwrma_nutella uuid;
  p_shwrma_mix     uuid;
  p_kosh_luxe      uuid;
  p_kosh_pist      uuid;
  p_kosh_nut       uuid;
  p_ksht_pist      uuid;
  p_ksht_nut       uuid;
  p_ksht_mango     uuid;
  p_ksht_rn        uuid;
  p_ksht_rp        uuid;

  -- Raw materials (FAC-xxxx)
  r_nutella   uuid;
  r_rice      uuid;
  r_sugar     uuid;
  r_milk      uuid;
  r_cream     uuid;
  r_pistachio uuid;
  r_bowls     uuid;

  -- Generated BOM IDs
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
  bom_kosh_luxe_id uuid := 'b0000000-0000-0000-0000-000000000019';
  bom_kosh_pist_id uuid := 'b0000000-0000-0000-0000-000000000020';
  bom_kosh_nut_id  uuid := 'b0000000-0000-0000-0000-000000000021';
  bom_ksht_pist_id uuid := 'b0000000-0000-0000-0000-000000000022';
  bom_ksht_nut_id  uuid := 'b0000000-0000-0000-0000-000000000023';
  bom_ksht_mng_id  uuid := 'b0000000-0000-0000-0000-000000000024';
  bom_ksht_rn_id   uuid := 'b0000000-0000-0000-0000-000000000025';
  bom_ksht_rp_id   uuid := 'b0000000-0000-0000-0000-000000000026';

BEGIN

  -- Lookup raw material product IDs
  SELECT id INTO r_nutella   FROM public.products WHERE sku = 'FAC-1001' LIMIT 1;
  SELECT id INTO r_rice      FROM public.products WHERE sku = 'FAC-1002' LIMIT 1;
  SELECT id INTO r_sugar     FROM public.products WHERE sku = 'FAC-1003' LIMIT 1;
  SELECT id INTO r_milk      FROM public.products WHERE sku = 'FAC-1004' LIMIT 1;
  SELECT id INTO r_cream     FROM public.products WHERE sku = 'FAC-1005' LIMIT 1;
  SELECT id INTO r_pistachio FROM public.products WHERE sku = 'FAC-1006' LIMIT 1;
  SELECT id INTO r_bowls     FROM public.products WHERE sku = 'FAC-1007' LIMIT 1;

  -- Fallbacks if not found by SKU
  IF r_rice IS NULL THEN r_rice := '40000000-0000-0000-0000-000000000043'; END IF;
  IF r_sugar IS NULL THEN r_sugar := '40000000-0000-0000-0000-000000000044'; END IF;
  IF r_milk IS NULL THEN r_milk := '40000000-0000-0000-0000-000000000045'; END IF;
  IF r_nutella IS NULL THEN r_nutella := '40000000-0000-0000-0000-000000000042'; END IF;
  IF r_cream IS NULL THEN r_cream := '40000000-0000-0000-0000-000000000046'; END IF;
  IF r_pistachio IS NULL THEN r_pistachio := '40000000-0000-0000-0000-000000000047'; END IF;
  IF r_bowls IS NULL THEN r_bowls := '40000000-0000-0000-0000-000000000048'; END IF;

  -- Lookup finished product IDs
  SELECT id INTO p_rice_nutella   FROM public.products WHERE sku = 'BRN-1001' LIMIT 1;
  SELECT id INTO p_rice_nuts      FROM public.products WHERE sku = 'BRN-1002' LIMIT 1;
  SELECT id INTO p_rice_lotus     FROM public.products WHERE sku = 'BRN-1003' LIMIT 1;
  SELECT id INTO p_rice_pist      FROM public.products WHERE sku = 'BRN-1004' LIMIT 1;
  SELECT id INTO p_rice_wazeer    FROM public.products WHERE sku = 'BRN-1005' LIMIT 1;
  SELECT id INTO p_rice_plain     FROM public.products WHERE sku = 'BRN-1006' LIMIT 1;
  SELECT id INTO p_fatta_mix      FROM public.products WHERE sku = 'BRN-1007' LIMIT 1;
  SELECT id INTO p_fatta_nutella  FROM public.products WHERE sku = 'BRN-1008' LIMIT 1;
  SELECT id INTO p_fatta_mango    FROM public.products WHERE sku = 'BRN-1009' LIMIT 1;
  SELECT id INTO p_fatta_pist     FROM public.products WHERE sku = 'BRN-1010' LIMIT 1;
  SELECT id INTO p_dalaa_mango    FROM public.products WHERE sku = 'BRN-1011' LIMIT 1;
  SELECT id INTO p_dalaa_caramel  FROM public.products WHERE sku = 'BRN-1012' LIMIT 1;
  SELECT id INTO p_molokhito_waz  FROM public.products WHERE sku = 'BRN-1013' LIMIT 1;
  SELECT id INTO p_molokhito_nut  FROM public.products WHERE sku = 'BRN-1014' LIMIT 1;
  SELECT id INTO p_omali_cream    FROM public.products WHERE sku = 'BRN-1015' LIMIT 1;
  SELECT id INTO p_tajin_nutella  FROM public.products WHERE sku = 'BRN-1016' LIMIT 1;
  SELECT id INTO p_shwrma_nutella FROM public.products WHERE sku = 'BRN-1017' LIMIT 1;
  SELECT id INTO p_shwrma_mix     FROM public.products WHERE sku = 'BRN-1018' LIMIT 1;
  SELECT id INTO p_kosh_luxe      FROM public.products WHERE sku = 'BRN-1024' LIMIT 1;
  SELECT id INTO p_kosh_pist      FROM public.products WHERE sku = 'BRN-1026' LIMIT 1;
  SELECT id INTO p_kosh_nut       FROM public.products WHERE sku = 'BRN-1027' LIMIT 1;
  SELECT id INTO p_ksht_pist      FROM public.products WHERE sku = 'BRN-1029' LIMIT 1;
  SELECT id INTO p_ksht_nut       FROM public.products WHERE sku = 'BRN-1031' LIMIT 1;
  SELECT id INTO p_ksht_mango     FROM public.products WHERE sku = 'BRN-1032' LIMIT 1;
  SELECT id INTO p_ksht_rn        FROM public.products WHERE sku = 'BRN-1033' LIMIT 1;
  SELECT id INTO p_ksht_rp        FROM public.products WHERE sku = 'BRN-1034' LIMIT 1;

  -- 1. Insert BOMs
  INSERT INTO public.boms (id, code, product_id, name_ar, name_en, output_quantity, is_active)
  VALUES
    (bom_rice_nut,     'BOM-RICE-NUT',   p_rice_nutella,   'وصفة أرز بلبن نوتيلا',          'Rice Pudding Nutella BOM',          1, true),
    (bom_rice_nuts,    'BOM-RICE-NUTS',  p_rice_nuts,      'وصفة أرز بلبن مكسرات',           'Rice Pudding Mixed Nuts BOM',        1, true),
    (bom_rice_lotus,   'BOM-RICE-LOTUS', p_rice_lotus,     'وصفة أرز بلبن لوتس',            'Rice Pudding Lotus BOM',             1, true),
    (bom_rice_pist,    'BOM-RICE-PIST',  p_rice_pist,      'وصفة أرز بلبن بستاشيو',         'Rice Pudding Pistachio BOM',         1, true),
    (bom_rice_wazeer,  'BOM-RICE-WAZ',   p_rice_wazeer,    'وصفة أرز بلبن الوزير',          'Rice Pudding Al-Wazeer BOM',         1, true),
    (bom_rice_plain,   'BOM-RICE-PLN',   p_rice_plain,     'وصفة أرز بلبن سادة',            'Plain Rice Pudding BOM',             1, true),
    (bom_fatta_mix,    'BOM-FAT-MIX',    p_fatta_mix,      'وصفة فتة ميكس الوزير',          'Fatta Mix Al-Wazeer BOM',            1, true),
    (bom_fatta_nut,    'BOM-FAT-NUT',    p_fatta_nutella,  'وصفة فتة نوتيلا',               'Fatta Nutella BOM',                  1, true),
    (bom_fatta_mango,  'BOM-FAT-MANGO',  p_fatta_mango,    'وصفة فتة مانجا',                'Fatta Mango BOM',                    1, true),
    (bom_fatta_pist,   'BOM-FAT-PIST',   p_fatta_pist,     'وصفة فتة بستاشيو',              'Fatta Pistachio BOM',                1, true),
    (bom_dalaa_mango,  'BOM-DAL-MANGO',  p_dalaa_mango,    'وصفة مدلعة مانجو',              'Medalaaa Mango BOM',                 1, true),
    (bom_dalaa_caram,  'BOM-DAL-CARAM',  p_dalaa_caramel,  'وصفة مدلعة كراميل',             'Medalaaa Caramel BOM',               1, true),
    (bom_molok_waz,    'BOM-MOL-WAZ',    p_molokhito_waz,  'وصفة ملوخيتو وزير',             'Molokhito Wazeer BOM',               1, true),
    (bom_molok_nut,    'BOM-MOL-NUT',    p_molokhito_nut,  'وصفة ملوخيتو نوتيلا',           'Molokhito Nutella BOM',              1, true),
    (bom_omali,        'BOM-TAJ-OMALI',  p_omali_cream,    'وصفة طاجن أم علي قشطة ومكسرات', 'Om Ali Cream & Nuts BOM',            1, true),
    (bom_tajin_nut,    'BOM-TAJ-NUT',    p_tajin_nutella,  'وصفة طاجن نوتيلا',              'Tajin Nutella BOM',                  1, true),
    (bom_shwrma_nut,   'BOM-SHW-NUT',    p_shwrma_nutella, 'وصفة شاورما نوتيلا',            'Sweet Shawarma Nutella BOM',         1, true),
    (bom_shwrma_mix,   'BOM-SHW-MIX',    p_shwrma_mix,     'وصفة شاورما ميكس',              'Sweet Shawarma Mix BOM',             1, true),
    (bom_kosh_luxe_id, 'BOM-KOSH-LUXE',  p_kosh_luxe,      'وصفة كشري حلو سوبر لوكس',       'Sweet Koshary Super Luxe BOM',       1, true),
    (bom_kosh_pist_id, 'BOM-KOSH-PIST',  p_kosh_pist,      'وصفة كشري حلو بستاشيو',        'Sweet Koshary Pistachio BOM',        1, true),
    (bom_kosh_nut_id,  'BOM-KOSH-NUT',   p_kosh_nut,       'وصفة كشري حلو نوتيلا',          'Sweet Koshary Nutella BOM',          1, true),
    (bom_ksht_pist_id, 'BOM-KSHT-PIST',  p_ksht_pist,      'وصفة قشطوطة بستاشيو',           'Kashtouta Pistachio BOM',            1, true),
    (bom_ksht_nut_id,  'BOM-KSHT-NUT',   p_ksht_nut,       'وصفة قشطوطة نوتيلا',            'Kashtouta Nutella BOM',              1, true),
    (bom_ksht_mng_id,  'BOM-KSHT-MANGO', p_ksht_mango,     'وصفة قشطوطة مانجو',             'Kashtouta Mango BOM',                1, true),
    (bom_ksht_rn_id,   'BOM-KSHT-RN',    p_ksht_rn,        'وصفة قشطوطة أرز باللبن نوتيلا',  'Kashtouta Rice Pudding Nutella BOM', 1, true),
    (bom_ksht_rp_id,   'BOM-KSHT-RP',    p_ksht_rp,        'وصفة قشطوطة أرز باللبن بستاشيو', 'Kashtouta Rice Pudding Pistachio BOM',1,true);

  -- 2. Insert BOM lines
  INSERT INTO public.bom_lines (bom_id, component_id, quantity, waste_percent)
  VALUES
    -- BOM-RICE-NUT
    (bom_rice_nut, r_rice, 0.050, 2),
    (bom_rice_nut, r_milk, 0.150, 2),
    (bom_rice_nut, r_sugar, 0.030, 1),
    (bom_rice_nut, r_nutella, 0.045, 2),
    (bom_rice_nut, r_bowls, 1.000, 0),

    -- BOM-RICE-NUTS
    (bom_rice_nuts, r_rice, 0.050, 2),
    (bom_rice_nuts, r_milk, 0.150, 2),
    (bom_rice_nuts, r_sugar, 0.030, 1),
    (bom_rice_nuts, r_cream, 0.020, 2),
    (bom_rice_nuts, r_pistachio, 0.015, 3),
    (bom_rice_nuts, r_bowls, 1.000, 0),

    -- BOM-RICE-LOTUS
    (bom_rice_lotus, r_rice, 0.050, 2),
    (bom_rice_lotus, r_milk, 0.150, 2),
    (bom_rice_lotus, r_sugar, 0.030, 1),
    (bom_rice_lotus, r_nutella, 0.040, 2),
    (bom_rice_lotus, r_bowls, 1.000, 0),

    -- BOM-RICE-PIST
    (bom_rice_pist, r_rice, 0.050, 2),
    (bom_rice_pist, r_milk, 0.150, 2),
    (bom_rice_pist, r_sugar, 0.030, 1),
    (bom_rice_pist, r_cream, 0.020, 2),
    (bom_rice_pist, r_pistachio, 0.030, 3),
    (bom_rice_pist, r_bowls, 1.000, 0),

    -- BOM-RICE-WAZ
    (bom_rice_wazeer, r_rice, 0.050, 2),
    (bom_rice_wazeer, r_milk, 0.150, 2),
    (bom_rice_wazeer, r_sugar, 0.030, 1),
    (bom_rice_wazeer, r_cream, 0.040, 2),
    (bom_rice_wazeer, r_pistachio, 0.020, 3),
    (bom_rice_wazeer, r_nutella, 0.020, 2),
    (bom_rice_wazeer, r_bowls, 1.000, 0),

    -- BOM-RICE-PLN
    (bom_rice_plain, r_rice, 0.050, 2),
    (bom_rice_plain, r_milk, 0.150, 2),
    (bom_rice_plain, r_sugar, 0.030, 1),
    (bom_rice_plain, r_bowls, 1.000, 0),

    -- BOM-FAT-MIX
    (bom_fatta_mix, r_rice, 0.100, 2),
    (bom_fatta_mix, r_milk, 0.250, 2),
    (bom_fatta_mix, r_sugar, 0.040, 1),
    (bom_fatta_mix, r_cream, 0.050, 2),
    (bom_fatta_mix, r_pistachio, 0.025, 3),
    (bom_fatta_mix, r_nutella, 0.025, 2),
    (bom_fatta_mix, r_bowls, 1.000, 0),

    -- BOM-FAT-NUT
    (bom_fatta_nut, r_rice, 0.100, 2),
    (bom_fatta_nut, r_milk, 0.250, 2),
    (bom_fatta_nut, r_sugar, 0.040, 1),
    (bom_fatta_nut, r_cream, 0.040, 2),
    (bom_fatta_nut, r_nutella, 0.050, 2),
    (bom_fatta_nut, r_bowls, 1.000, 0),

    -- BOM-FAT-MANGO
    (bom_fatta_mango, r_rice, 0.100, 2),
    (bom_fatta_mango, r_milk, 0.250, 2),
    (bom_fatta_mango, r_sugar, 0.040, 1),
    (bom_fatta_mango, r_cream, 0.060, 2),
    (bom_fatta_mango, r_bowls, 1.000, 0),

    -- BOM-FAT-PIST
    (bom_fatta_pist, r_rice, 0.100, 2),
    (bom_fatta_pist, r_milk, 0.250, 2),
    (bom_fatta_pist, r_sugar, 0.040, 1),
    (bom_fatta_pist, r_cream, 0.050, 2),
    (bom_fatta_pist, r_pistachio, 0.035, 3),
    (bom_fatta_pist, r_bowls, 1.000, 0),

    -- BOM-DAL-MANGO
    (bom_dalaa_mango, r_rice, 0.060, 2),
    (bom_dalaa_mango, r_milk, 0.200, 2),
    (bom_dalaa_mango, r_sugar, 0.040, 1),
    (bom_dalaa_mango, r_cream, 0.080, 2),
    (bom_dalaa_mango, r_bowls, 1.000, 0),

    -- BOM-DAL-CARAM
    (bom_dalaa_caram, r_rice, 0.060, 2),
    (bom_dalaa_caram, r_milk, 0.200, 2),
    (bom_dalaa_caram, r_sugar, 0.050, 1),
    (bom_dalaa_caram, r_cream, 0.080, 2),
    (bom_dalaa_caram, r_bowls, 1.000, 0),

    -- BOM-MOL-WAZ
    (bom_molok_waz, r_milk, 0.250, 2),
    (bom_molok_waz, r_sugar, 0.050, 1),
    (bom_molok_waz, r_cream, 0.080, 2),
    (bom_molok_waz, r_pistachio, 0.020, 3),
    (bom_molok_waz, r_bowls, 1.000, 0),

    -- BOM-MOL-NUT
    (bom_molok_nut, r_milk, 0.250, 2),
    (bom_molok_nut, r_sugar, 0.050, 1),
    (bom_molok_nut, r_cream, 0.060, 2),
    (bom_molok_nut, r_nutella, 0.040, 2),
    (bom_molok_nut, r_bowls, 1.000, 0),

    -- BOM-TAJ-OMALI
    (bom_omali, r_milk, 0.250, 2),
    (bom_omali, r_sugar, 0.040, 1),
    (bom_omali, r_cream, 0.080, 2),
    (bom_omali, r_pistachio, 0.020, 3),
    (bom_omali, r_bowls, 1.000, 0),

    -- BOM-TAJ-NUT
    (bom_tajin_nut, r_milk, 0.200, 2),
    (bom_tajin_nut, r_sugar, 0.030, 1),
    (bom_tajin_nut, r_nutella, 0.050, 2),
    (bom_tajin_nut, r_bowls, 1.000, 0),

    -- BOM-SHW-NUT
    (bom_shwrma_nut, r_milk, 0.150, 2),
    (bom_shwrma_nut, r_sugar, 0.030, 1),
    (bom_shwrma_nut, r_nutella, 0.080, 2),
    (bom_shwrma_nut, r_cream, 0.050, 2),
    (bom_shwrma_nut, r_bowls, 1.000, 0),

    -- BOM-SHW-MIX
    (bom_shwrma_mix, r_milk, 0.150, 2),
    (bom_shwrma_mix, r_sugar, 0.030, 1),
    (bom_shwrma_mix, r_nutella, 0.050, 2),
    (bom_shwrma_mix, r_cream, 0.050, 2),
    (bom_shwrma_mix, r_pistachio, 0.020, 3),
    (bom_shwrma_mix, r_bowls, 1.000, 0),

    -- BOM-KOSH-LUXE
    (bom_kosh_luxe_id, r_rice, 0.080, 2),
    (bom_kosh_luxe_id, r_milk, 0.200, 2),
    (bom_kosh_luxe_id, r_sugar, 0.040, 1),
    (bom_kosh_luxe_id, r_cream, 0.040, 2),
    (bom_kosh_luxe_id, r_pistachio, 0.020, 3),
    (bom_kosh_luxe_id, r_nutella, 0.030, 2),
    (bom_kosh_luxe_id, r_bowls, 1.000, 0),

    -- BOM-KOSH-PIST
    (bom_kosh_pist_id, r_rice, 0.080, 2),
    (bom_kosh_pist_id, r_milk, 0.200, 2),
    (bom_kosh_pist_id, r_sugar, 0.040, 1),
    (bom_kosh_pist_id, r_cream, 0.030, 2),
    (bom_kosh_pist_id, r_pistachio, 0.035, 3),
    (bom_kosh_pist_id, r_bowls, 1.000, 0),

    -- BOM-KOSH-NUT
    (bom_kosh_nut_id, r_rice, 0.080, 2),
    (bom_kosh_nut_id, r_milk, 0.200, 2),
    (bom_kosh_nut_id, r_sugar, 0.040, 1),
    (bom_kosh_nut_id, r_nutella, 0.050, 2),
    (bom_kosh_nut_id, r_bowls, 1.000, 0),

    -- BOM-KSHT-PIST
    (bom_ksht_pist_id, r_milk, 0.250, 2),
    (bom_ksht_pist_id, r_sugar, 0.050, 1),
    (bom_ksht_pist_id, r_cream, 0.100, 2),
    (bom_ksht_pist_id, r_pistachio, 0.035, 3),
    (bom_ksht_pist_id, r_bowls, 1.000, 0),

    -- BOM-KSHT-NUT
    (bom_ksht_nut_id, r_milk, 0.250, 2),
    (bom_ksht_nut_id, r_sugar, 0.050, 1),
    (bom_ksht_nut_id, r_cream, 0.100, 2),
    (bom_ksht_nut_id, r_nutella, 0.045, 2),
    (bom_ksht_nut_id, r_bowls, 1.000, 0),

    -- BOM-KSHT-MANGO
    (bom_ksht_mng_id, r_milk, 0.250, 2),
    (bom_ksht_mng_id, r_sugar, 0.050, 1),
    (bom_ksht_mng_id, r_cream, 0.120, 2),
    (bom_ksht_mng_id, r_bowls, 1.000, 0),

    -- BOM-KSHT-RN
    (bom_ksht_rn_id, r_rice, 0.050, 2),
    (bom_ksht_rn_id, r_milk, 0.250, 2),
    (bom_ksht_rn_id, r_sugar, 0.050, 1),
    (bom_ksht_rn_id, r_cream, 0.080, 2),
    (bom_ksht_rn_id, r_nutella, 0.040, 2),
    (bom_ksht_rn_id, r_bowls, 1.000, 0),

    -- BOM-KSHT-RP
    (bom_ksht_rp_id, r_rice, 0.050, 2),
    (bom_ksht_rp_id, r_milk, 0.250, 2),
    (bom_ksht_rp_id, r_sugar, 0.050, 1),
    (bom_ksht_rp_id, r_cream, 0.080, 2),
    (bom_ksht_rp_id, r_pistachio, 0.035, 3),
    (bom_ksht_rp_id, r_bowls, 1.000, 0);

  RAISE NOTICE '✅ Wazeer El-Helw 2026 BOMs successfully seeded (26 Recipes).';

END $$;

-- 4. Enable RLS and setup open policies
ALTER TABLE public.boms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bom_lines ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "boms_open_policy" ON public.boms;
CREATE POLICY "boms_open_policy" ON public.boms FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "bom_lines_open_policy" ON public.bom_lines;
CREATE POLICY "bom_lines_open_policy" ON public.bom_lines FOR ALL USING (true) WITH CHECK (true);

-- Ensure products & stock_levels are openly readable
DROP POLICY IF EXISTS "products_read_policy" ON public.products;
CREATE POLICY "products_read_policy" ON public.products FOR SELECT USING (true);

DROP POLICY IF EXISTS "stock_levels_read_policy" ON public.stock_levels;
CREATE POLICY "stock_levels_read_policy" ON public.stock_levels FOR SELECT USING (true);

GRANT ALL ON public.boms TO anon, authenticated, service_role;
GRANT ALL ON public.bom_lines TO anon, authenticated, service_role;
GRANT SELECT ON public.products TO anon, authenticated, service_role;
GRANT SELECT ON public.stock_levels TO anon, authenticated, service_role;
