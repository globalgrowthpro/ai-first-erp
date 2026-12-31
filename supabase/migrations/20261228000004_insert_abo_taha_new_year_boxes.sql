-- Migration: 20261228000004_insert_abo_taha_new_year_boxes.sql
-- Description: Insert 10 New Year Offer boxes (عروض راس السنة - حلواني أبو طه)
-- with SKUs starting with BOX-0, assigned to Khosoos (khosoos) and Giza Square (giza) branches.

DO $$
DECLARE
  v_khosoos uuid := '1f1f8b67-fb00-4acc-86f9-63ac3a4e26dd';
  v_giza    uuid := '27959c36-8e6f-49b0-b8da-387d8e7c6506';
  v_cat     uuid := '250fc1e0-ff15-4c25-9d1a-72d7c9e4dc8a'; -- CAT-440 (عروض وزير)
  v_unit    uuid := '10000000-0000-0000-0000-000000000001'; -- BOX (علبة)
BEGIN
  INSERT INTO public.products (
    sku, name_ar, name_en, category_id, unit_id,
    cost_price, sale_price, reorder_level,
    is_raw_material, is_active, show_on_pos,
    product_group, branch_id, branch_ids
  )
  VALUES
    ('BOX-01',  'بوكس راس السنة',       'New Year Box',       v_cat, v_unit, 0, 169, 10, false, true, true, 'عروض راس السنة - حلواني أبو طه', v_khosoos, ARRAY[v_khosoos, v_giza]::uuid[]),
    ('BOX-02',  'بوكس الروقان',        'Al-Rawqan Box',      v_cat, v_unit, 0, 199, 10, false, true, true, 'عروض راس السنة - حلواني أبو طه', v_khosoos, ARRAY[v_khosoos, v_giza]::uuid[]),
    ('BOX-03',  'بوكس التوفير',        'Savings Box',        v_cat, v_unit, 0, 199, 10, false, true, true, 'عروض راس السنة - حلواني أبو طه', v_khosoos, ARRAY[v_khosoos, v_giza]::uuid[]),
    ('BOX-04',  'بوكس أبو طه',         'Abo Taha Box',       v_cat, v_unit, 0, 199, 10, false, true, true, 'عروض راس السنة - حلواني أبو طه', v_khosoos, ARRAY[v_khosoos, v_giza]::uuid[]),
    ('BOX-05',  'بوكس الدلع',          'Al-Dalaa Box',       v_cat, v_unit, 0, 199, 10, false, true, true, 'عروض راس السنة - حلواني أبو طه', v_khosoos, ARRAY[v_khosoos, v_giza]::uuid[]),
    ('BOX-06',  'بوكس الفرحة',         'Al-Farha Box',       v_cat, v_unit, 0, 199, 10, false, true, true, 'عروض راس السنة - حلواني أبو طه', v_khosoos, ARRAY[v_khosoos, v_giza]::uuid[]),
    ('BOX-07',  'بوكس السهرة',         'Al-Sahra Box',       v_cat, v_unit, 0, 339, 10, false, true, true, 'عروض راس السنة - حلواني أبو طه', v_khosoos, ARRAY[v_khosoos, v_giza]::uuid[]),
    ('BOX-08',  'بوكس اللمة',          'Al-Lamma Box',       v_cat, v_unit, 0, 399, 10, false, true, true, 'عروض راس السنة - حلواني أبو طه', v_khosoos, ARRAY[v_khosoos, v_giza]::uuid[]),
    ('BOX-09',  'بوكس بيت العيلة',     'Family Home Box',    v_cat, v_unit, 0, 679, 10, false, true, true, 'عروض راس السنة - حلواني أبو طه', v_khosoos, ARRAY[v_khosoos, v_giza]::uuid[]),
    ('BOX-010', 'بوكس الليلة الكبيرة', 'Big Night Box',      v_cat, v_unit, 0, 999, 10, false, true, true, 'عروض راس السنة - حلواني أبو طه', v_khosoos, ARRAY[v_khosoos, v_giza]::uuid[])
  ON CONFLICT (sku) DO UPDATE SET
    name_ar       = EXCLUDED.name_ar,
    name_en       = EXCLUDED.name_en,
    category_id   = EXCLUDED.category_id,
    unit_id       = EXCLUDED.unit_id,
    sale_price    = EXCLUDED.sale_price,
    is_active     = true,
    show_on_pos   = true,
    product_group = EXCLUDED.product_group,
    branch_id     = EXCLUDED.branch_id,
    branch_ids    = EXCLUDED.branch_ids;
END $$;
