-- ==============================================================================
-- Migration: Insert new products SHA-145..SHA-229 (85 items) from Excel review
-- Safe & idempotent: skips any SKU that already exists in public.products.
-- Assigned ONLY to the 4 branches specified in the Excel sheet:
--   - فرع ابو طه_الجيزة
--   - فرع الخصوص — القليوبية
--   - فرع جيزة أبوطه
--   - فرع الجيزة — ميدان الجيزة
-- ==============================================================================

BEGIN;

-- 1. Ensure multi-branch column exists on public.products
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS branch_ids uuid[] DEFAULT '{}'::uuid[];

-- 2. Ensure required unit exists (بولة)
INSERT INTO public.units (code, name_ar, name_en)
VALUES ('BOWL', 'بولة', 'Bowl')
ON CONFLICT (code) DO NOTHING;

-- 3. Ensure required categories exist
INSERT INTO public.categories (code, name_ar, name_en)
SELECT v.code, v.name_ar, v.name_en
FROM (VALUES
  ('CAT-SHA-01', 'شرقي أبو طه', 'Sharqi Abo Taha'),
  ('CAT-SHA-02', 'معلبات', 'Canned Desserts'),
  ('CAT-SHA-03', 'مخبوزات', 'Bakery'),
  ('CAT-SHA-04', 'نواشف', 'Dry Bakery'),
  ('CAT-SHA-05', 'مخبوزات مملحة', 'Savory Bakery'),
  ('CAT-SHA-06', 'كيك', 'Cakes'),
  ('CAT-SHA-07', 'فطير', 'Fetir'),
  ('CAT-SHA-08', 'منتجات العيد', 'Eid Products'),
  ('CAT-SHA-09', 'شيكولاتة', 'Chocolate'),
  ('CAT-SHA-10', 'بوكسات و عروض', 'Boxes & Offers')
) AS v(code, name_ar, name_en)
WHERE NOT EXISTS (
  SELECT 1 FROM public.categories c
  WHERE trim(c.name_ar) = trim(v.name_ar) OR c.code = v.code
);

-- 4. Insert SHA-145..SHA-229 (skip any existing SKU) assigned ONLY to the 4 target branches
WITH target_branches AS (
  SELECT id, name_ar, code
  FROM public.branches
  WHERE trim(name_ar) IN (
    'فرع ابو طه_الجيزة',
    'فرع الخصوص — القليوبية',
    'فرع جيزة أبوطه',
    'فرع الجيزة — ميدان الجيزة'
  )
),
branch_agg AS (
  SELECT COALESCE(array_agg(id ORDER BY name_ar), '{}'::uuid[]) AS branch_ids,
         (array_agg(id ORDER BY name_ar))[1] AS first_branch_id
  FROM target_branches
),
unit_ref AS (
  SELECT id FROM public.units
  WHERE trim(name_ar) = 'بولة' OR upper(trim(code)) = 'BOWL'
  LIMIT 1
),
new_items (sku, name_ar, name_en, product_group, category_ar, cost_price, sale_price, reorder_level, init_qty) AS (
  VALUES
    ('SHA-145', 'بسبوسة ابو طه بالقشطة البلدي', 'basbosa abo taha', 'شرقي أبو طه', 'شرقي أبو طه', 10.00, 320.00, 15.000, 50.000),
    ('SHA-146', 'بسبوسة ابو طه بالقشطة البلدي', 'basbosa abo taha', 'شرقي أبو طه', 'شرقي أبو طه', 10.00, 160.00, 15.000, 50.000),
    ('SHA-147', 'بسبوسة ابو طه بالقشطة البلدي', 'basbosa abo taha', 'شرقي أبو طه', 'شرقي أبو طه', 10.00, 80.00, 15.000, 50.000),
    ('SHA-148', 'كنافة لوتس', 'lotus Konafa', 'معلبات', 'معلبات', 10.00, 60.00, 15.000, 50.000),
    ('SHA-149', 'رويال دبي', 'Royal Dubai', 'معلبات', 'معلبات', 10.00, 60.00, 15.000, 50.000),
    ('SHA-150', 'رويال كيت كات', 'Royal Kitkat', 'معلبات', 'معلبات', 10.00, 60.00, 15.000, 50.000),
    ('SHA-151', 'رويال كافيه', 'Royal Café', 'معلبات', 'معلبات', 10.00, 60.00, 15.000, 50.000),
    ('SHA-152', 'رويال بندق', 'Royal Hazelnut', 'معلبات', 'معلبات', 10.00, 60.00, 15.000, 50.000),
    ('SHA-153', 'رويال ريد فيلفيت', 'Royal Red Velvet', 'معلبات', 'معلبات', 10.00, 60.00, 15.000, 50.000),
    ('SHA-154', 'كرانشي لوتس', 'Royal Crunchy Lotus', 'معلبات', 'معلبات', 10.00, 60.00, 15.000, 50.000),
    ('SHA-155', 'كرانشي نوتيلا', 'Royal Crunchy Nutella', 'معلبات', 'معلبات', 10.00, 60.00, 15.000, 50.000),
    ('SHA-156', 'كرانشي بستاشيو', 'Royal Crunchy Pistachio', 'معلبات', 'معلبات', 10.00, 60.00, 15.000, 50.000),
    ('SHA-157', 'متسلطنة مانجو مستطيلة', 'Royal Metsaltana', 'معلبات', 'معلبات', 10.00, 60.00, 15.000, 50.000),
    ('SHA-158', 'تشيز كيك راسبري', 'Royal Rasberry Cheese Cake', 'معلبات', 'معلبات', 10.00, 60.00, 15.000, 50.000),
    ('SHA-159', 'تشيز كيك لوتس', 'Royal Lotus Cheese Cake', 'معلبات', 'معلبات', 10.00, 60.00, 15.000, 50.000),
    ('SHA-160', 'جار دريم كيك', 'Royal Dream Cake', 'معلبات', 'معلبات', 10.00, 60.00, 15.000, 50.000),
    ('SHA-161', 'فادج كيك', 'Fudge', 'معلبات', 'معلبات', 10.00, 60.00, 15.000, 50.000),
    ('SHA-162', 'ارز باللبن مكسرات', 'Nuts Rice Pudding', 'معلبات', 'معلبات', 10.00, 40.00, 15.000, 50.000),
    ('SHA-163', 'كرواسان ساده', 'Plain Croissant', 'مخبوزات', 'مخبوزات', 10.00, 55.00, 15.000, 50.000),
    ('SHA-164', 'كرواسان رومي بشر', 'Rumi Croissant', 'مخبوزات', 'مخبوزات', 10.00, 15.00, 15.000, 50.000),
    ('SHA-165', 'كرواسون ساندوتش مكس جبن', 'Mix Cheese Sandwich Croissant', 'مخبوزات', 'مخبوزات', 10.00, 20.00, 15.000, 50.000),
    ('SHA-166', 'كرواسون ساندويتش رومي', 'rumi Cheese Sandwich Croissant', 'مخبوزات', 'مخبوزات', 10.00, 35.00, 15.000, 50.000),
    ('SHA-167', 'ميني ساندويتش ١٥ قطعة', 'Mix mini Sandwich', 'مخبوزات', 'مخبوزات', 10.00, 35.00, 15.000, 50.000),
    ('SHA-168', 'باتيه جبنة كيري', 'Kiri Pate', 'مخبوزات', 'مخبوزات', 10.00, 175.00, 15.000, 50.000),
    ('SHA-169', 'باتيه سادة', 'Plain Pate', 'مخبوزات', 'مخبوزات', 10.00, 25.00, 15.000, 50.000),
    ('SHA-170', 'كروسان حشو شوكولاته', 'Croissant Stuffed Chocolate', 'مخبوزات', 'مخبوزات', 10.00, 25.00, 15.000, 50.000),
    ('SHA-171', 'دانش فاكهه', 'Danish Fruits', 'مخبوزات', 'مخبوزات', 10.00, 25.00, 15.000, 50.000),
    ('SHA-172', 'باتون ساليه رومي ١/٢ كيلو', 'Paton Sale Rumi', 'نواشف', 'نواشف', 10.00, 30.00, 15.000, 50.000),
    ('SHA-173', 'باتون ساليه سمسم ١/٢ كيلو', 'Sesame Paton Sale', 'نواشف', 'نواشف', 10.00, 150.00, 15.000, 50.000),
    ('SHA-174', 'بقسماط ساده', 'Rusk', 'نواشف', 'نواشف', 10.00, 150.00, 15.000, 50.000),
    ('SHA-175', 'بقسماط سمسم', 'Sesame Rusk', 'نواشف', 'نواشف', 10.00, 150.00, 15.000, 50.000),
    ('SHA-176', 'منين ساده', 'Menin', 'نواشف', 'نواشف', 10.00, 45.00, 15.000, 50.000),
    ('SHA-177', 'منين عجوة', 'Agwa Minin', 'نواشف', 'نواشف', 10.00, 50.00, 15.000, 50.000),
    ('SHA-178', 'ميني بيتزا ١/٢ كيلو', 'Mini Pizza ( 15 Pcs )', 'مخبوزات مملحة', 'مخبوزات مملحة', 10.00, 90.00, 15.000, 50.000),
    ('SHA-179', 'قطعه بيتزا', 'Pizza Piece', 'مخبوزات مملحة', 'مخبوزات مملحة', 10.00, 20.00, 15.000, 50.000),
    ('SHA-180', 'ساليزون ٨ قطع مكس', 'Salison', 'مخبوزات مملحة', 'مخبوزات مملحة', 10.00, 60.00, 15.000, 50.000),
    ('SHA-181', 'انجليش كيك ( برتقال - شيكولاتة - ماربل)', 'English Cake', 'كيك', 'كيك', 10.00, 170.00, 15.000, 50.000),
    ('SHA-182', 'مافن ( فانيليا - شيكولاتة )', 'tMuffin', 'كيك', 'كيك', 10.00, 60.00, 15.000, 50.000),
    ('SHA-183', 'سينامون', 'Cinnamon Rolls', 'كيك', 'كيك', 10.00, 45.00, 15.000, 50.000),
    ('SHA-184', 'فطير كبير', 'Fetir', 'فطير', 'فطير', 10.00, 80.00, 15.000, 50.000),
    ('SHA-185', 'فطير وسط', 'Mini Fetir', 'فطير', 'فطير', 10.00, 45.00, 15.000, 50.000),
    ('SHA-186', 'بيتي فور ١٦ قطعة', 'Petit Four', 'منتجات العيد', 'منتجات العيد', 10.00, 55.00, 15.000, 50.000),
    ('SHA-187', 'بسكويت نشادر ٢٣ قطعة', 'Biscuits', 'منتجات العيد', 'منتجات العيد', 10.00, 50.00, 15.000, 50.000),
    ('SHA-188', 'بسكويت شيكولاتة ٢٣ قطعة', 'Chocolate Biscuits', 'منتجات العيد', 'منتجات العيد', 10.00, 60.00, 15.000, 50.000),
    ('SHA-189', 'بسكوت برتقال ٢٣ قطعة', 'Orange Biscuits', 'منتجات العيد', 'منتجات العيد', 10.00, 60.00, 15.000, 50.000),
    ('SHA-190', 'كعك سادة ١٦ قطعة', 'Plain Kahk', 'منتجات العيد', 'منتجات العيد', 10.00, 65.00, 15.000, 50.000),
    ('SHA-191', 'كعك مكسرات ١٦ قطعة', 'Nuts Kahk', 'منتجات العيد', 'منتجات العيد', 10.00, 90.00, 15.000, 50.000),
    ('SHA-192', 'كعك ملبن ١٦ قطعة', 'Malban Kahk', 'منتجات العيد', 'منتجات العيد', 10.00, 65.00, 15.000, 50.000),
    ('SHA-193', 'كعك عجوة ١٦ قطعة', 'Agwa Kahk', 'منتجات العيد', 'منتجات العيد', 10.00, 65.00, 15.000, 50.000),
    ('SHA-194', 'غريبه ٢٠ قطعة', 'Ghoraieba', 'منتجات العيد', 'منتجات العيد', 10.00, 45.00, 15.000, 50.000),
    ('SHA-195', 'كوكيز شيكولاتة ١٠ قطع', 'Chocolate Cookies', 'منتجات العيد', 'منتجات العيد', 10.00, 45.00, 15.000, 50.000),
    ('SHA-196', 'شيكولاتة ميني طبيعي', 'Natural Mini Chocolate', 'شيكولاتة', 'شيكولاتة', 10.00, 680.00, 15.000, 50.000),
    ('SHA-197', 'شيكولاتة مكسرات', 'Nuts Chocolate', 'شيكولاتة', 'شيكولاتة', 10.00, 430.00, 15.000, 50.000),
    ('SHA-198', 'شيكولاتة فراشة', 'Butterfly Chocolate', 'شيكولاتة', 'شيكولاتة', 10.00, 370.00, 15.000, 50.000),
    ('SHA-199', 'شيكولاتة بندق مخصوص', 'Hazelnut Chocolate Premium', 'شيكولاتة', 'شيكولاتة', 10.00, 410.00, 15.000, 50.000),
    ('SHA-200', 'شيكولاتة لوز', 'Almond Chocolate', 'شيكولاتة', 'شيكولاتة', 10.00, 410.00, 15.000, 50.000),
    ('SHA-201', 'شيكولاتة روشيه مكسرات', 'Roche Chocolate', 'شيكولاتة', 'شيكولاتة', 10.00, 410.00, 15.000, 50.000),
    ('SHA-202', 'شيكولاتة بندق', 'Hazelnut Chocolate', 'شيكولاتة', 'شيكولاتة', 10.00, 680.00, 15.000, 50.000),
    ('SHA-203', 'شيكولاتة نوتيلا سادة', 'Nutella Chocolate', 'شيكولاتة', 'شيكولاتة', 10.00, 290.00, 15.000, 50.000),
    ('SHA-204', 'شيكولاتة كراميل حليب', 'Caramel Chocolate', 'شيكولاتة', 'شيكولاتة', 10.00, 350.00, 15.000, 50.000),
    ('SHA-205', 'شيكولاتة مونشيري كاردن', 'Mon Cherie Carden', 'شيكولاتة', 'شيكولاتة', 10.00, 300.00, 15.000, 50.000),
    ('SHA-206', 'شيكولاتة قلب مكسرات', 'Heart Nuts Chocolate', 'شيكولاتة', 'شيكولاتة', 10.00, 430.00, 15.000, 50.000),
    ('SHA-207', 'شيكولاتة معرض شفاف', 'Transparent', 'شيكولاتة', 'شيكولاتة', 10.00, 500.00, 15.000, 50.000),
    ('SHA-208', 'شيكولاتة معرض الوان ميكس', 'Mixed Colors', 'شيكولاتة', 'شيكولاتة', 10.00, 510.00, 15.000, 50.000),
    ('SHA-209', 'شيكولاتة معرض Vip', 'VIP', 'شيكولاتة', 'شيكولاتة', 10.00, 520.00, 15.000, 50.000),
    ('SHA-210', 'شيكولاتة معرض جولنير', 'Golnier', 'شيكولاتة', 'شيكولاتة', 10.00, 510.00, 15.000, 50.000),
    ('SHA-211', 'شيكولاتة اوريو', 'Oreo Chocolate', 'شيكولاتة', 'شيكولاتة', 10.00, 485.00, 15.000, 50.000),
    ('SHA-212', 'شيكولاتة دبل تويست', 'Double Twist', 'شيكولاتة', 'شيكولاتة', 10.00, 295.00, 15.000, 50.000),
    ('SHA-213', 'شيكولاتة كريم حليب', 'Milk Chocolate', 'شيكولاتة', 'شيكولاتة', 10.00, 365.00, 15.000, 50.000),
    ('SHA-214', 'شيكولاتة كريم قهوة', 'Coffee Cream', 'شيكولاتة', 'شيكولاتة', 10.00, 365.00, 15.000, 50.000),
    ('SHA-215', 'شيكولاتة سيلفر طبيعي', 'Silver', 'شيكولاتة', 'شيكولاتة', 10.00, 590.00, 15.000, 50.000),
    ('SHA-216', 'شيكولاتة ٤ لوز', '4 Almonds', 'شيكولاتة', 'شيكولاتة', 10.00, 780.00, 15.000, 50.000),
    ('SHA-217', 'شيكولاتة نوتيلا مكسرات', 'Nuts Nutella', 'شيكولاتة', 'شيكولاتة', 10.00, 430.00, 15.000, 50.000),
    ('SHA-218', 'شيكولاتة سبيكة مكسرات', 'Cholate Nuts', 'شيكولاتة', 'شيكولاتة', 10.00, 430.00, 15.000, 50.000),
    ('SHA-219', 'شيكولاتة حشو طبيعي', 'Stuffed', 'شيكولاتة', 'شيكولاتة', 10.00, 375.00, 15.000, 50.000),
    ('SHA-220', 'شيكولاتة كريمة بندق', 'Hazelnut Cream', 'شيكولاتة', 'شيكولاتة', 10.00, 430.00, 15.000, 50.000),
    ('SHA-221', 'شيكولاتة بولا مكسرات', 'Pola', 'شيكولاتة', 'شيكولاتة', 10.00, 390.00, 15.000, 50.000),
    ('SHA-222', 'علبة شيكولاتة أبو طه', 'Abo taha Chocolate', 'شيكولاتة', 'شيكولاتة', 10.00, 420.00, 15.000, 50.000),
    ('SHA-223', 'بوكس الفرحة', 'Happiness Box', 'بوكسات و عروض', 'بوكسات و عروض', 10.00, 40.00, 15.000, 50.000),
    ('SHA-224', 'بوكس السعادة', 'Joy Box', 'بوكسات و عروض', 'بوكسات و عروض', 10.00, 50.00, 15.000, 50.000),
    ('SHA-225', 'بوكس البريميم', 'Premium Box', 'بوكسات و عروض', 'بوكسات و عروض', 10.00, 75.00, 15.000, 50.000),
    ('SHA-226', 'عرض لمة ابو طه', 'Join Offer', 'بوكسات و عروض', 'بوكسات و عروض', 10.00, 490.00, 15.000, 50.000),
    ('SHA-227', 'عرض العيلة', 'Family Offer', 'بوكسات و عروض', 'بوكسات و عروض', 10.00, 800.00, 15.000, 50.000),
    ('SHA-228', 'باتون ساليه رومي ١/٤ كيلو', 'Paton Sale Rumi', 'نواشف', 'نواشف', 10.00, 75.00, 15.000, 50.000),
    ('SHA-229', 'باتون ساليه سمسم ١/4 كيلو', 'paton sale sesame', 'نواشف', 'نواشف', 10.00, 75.00, 15.000, 50.000)
)
INSERT INTO public.products (
  sku, name_ar, name_en, category_id, unit_id, cost_price, sale_price,
  reorder_level, is_raw_material, is_active, show_on_pos, vat,
  product_group, branch_id, branch_ids
)
SELECT
  t.sku,
  t.name_ar,
  t.name_en,
  c.id,
  u.id,
  t.cost_price,
  t.sale_price,
  t.reorder_level,
  false,
  true,
  true,
  14.00,
  t.product_group,
  ba.first_branch_id,
  ba.branch_ids
FROM new_items t
CROSS JOIN branch_agg ba
LEFT JOIN unit_ref u ON true
LEFT JOIN LATERAL (
  SELECT id FROM public.categories cat
  WHERE trim(cat.name_ar) = trim(t.category_ar)
  LIMIT 1
) c ON true
WHERE NOT EXISTS (
  SELECT 1 FROM public.products p
  WHERE upper(trim(p.sku)) = upper(trim(t.sku))
);

-- 5. Seed initial stock_levels (quantity = 50) in matching warehouse(s) for those 4 branches
--    (skips if a stock_levels row already exists for that product & warehouse)
WITH target_warehouses AS (
  SELECT w.id
  FROM public.warehouses w
  WHERE trim(w.name_ar) IN (
    'فرع ابو طه_الجيزة',
    'فرع الخصوص — القليوبية',
    'فرع جيزة أبوطه',
    'فرع الجيزة — ميدان الجيزة'
  )
  OR EXISTS (
    SELECT 1 FROM public.branches b
    WHERE trim(b.name_ar) IN (
      'فرع ابو طه_الجيزة',
      'فرع الخصوص — القليوبية',
      'فرع جيزة أبوطه',
      'فرع الجيزة — ميدان الجيزة'
    )
    AND (lower(trim(w.code)) = lower(trim(b.code)) OR trim(w.name_ar) = trim(b.name_ar))
  )
),
target_products AS (
  SELECT p.id
  FROM public.products p
  WHERE upper(trim(p.sku)) ~ '^SHA-(1[4-9][0-9]|2[0-2][0-9])$'
    AND upper(trim(p.sku)) >= 'SHA-145'
    AND upper(trim(p.sku)) <= 'SHA-229'
)
INSERT INTO public.stock_levels (product_id, warehouse_id, quantity)
SELECT tp.id, tw.id, 50.000
FROM target_products tp
CROSS JOIN target_warehouses tw
ON CONFLICT (product_id, warehouse_id) DO NOTHING;

COMMIT;

-- 6. Verification queries (run after COMMIT)
-- Expected: matched_branches = 4
SELECT count(*) AS matched_branches, array_agg(name_ar ORDER BY name_ar) AS branch_names
FROM public.branches
WHERE trim(name_ar) IN (
  'فرع ابو طه_الجيزة',
  'فرع الخصوص — القليوبية',
  'فرع جيزة أبوطه',
  'فرع الجيزة — ميدان الجيزة'
);

SELECT count(*) AS sha_145_229_count,
       min(array_length(branch_ids, 1)) AS min_branches_per_item,
       max(array_length(branch_ids, 1)) AS max_branches_per_item
FROM public.products
WHERE upper(trim(sku)) >= 'SHA-145' AND upper(trim(sku)) <= 'SHA-229';
