-- ==============================================================================
-- Wazeer El-Helw 2026 Master Products & Recipes Seed Migration
-- Generated from Official 2026 Factory & Branch Costing Study
-- ==============================================================================

INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30001', '62210030001', 'إضافة صوص لوتس', 'إضافة صوص لوتس', 'مشروبات وإضافات', 30, 4.56, 50, 'إضافة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30002', '62210030002', 'إضافة صوص كراميل', 'إضافة صوص كراميل', 'مشروبات وإضافات', 20, 5.2, 50, 'إضافة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30003', '62210030003', 'إضافة صوص بستاشيو', 'إضافة صوص بستاشيو', 'مشروبات وإضافات', 30, 18.59, 50, 'إضافة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30004', '62210030004', 'إضافة صوص نوتيلا بني', 'إضافة صوص نوتيلا بني', 'مشروبات وإضافات', 25, 5.3, 50, 'إضافة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30005', '62210030005', 'إضافة صوص كيندر', 'إضافة صوص كيندر', 'مشروبات وإضافات', 20, 9.22, 50, 'إضافة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30006', '62210030006', 'إضافة أوريو بودر', 'إضافة أوريو بودر', 'مشروبات وإضافات', 25, 1.75, 50, 'إضافة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30007', '62210030007', 'إضافة لوتس بودر', 'إضافة لوتس بودر', 'مشروبات وإضافات', 25, 1.75, 50, 'إضافة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30008', '62210030008', 'إضافة مكسرات مشكلة', 'إضافة مكسرات مشكلة', 'مشروبات وإضافات', 35, 13.25, 50, 'إضافة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30009', '62210030009', 'إضافة فستق حلبي', 'إضافة فستق حلبي', 'مشروبات وإضافات', 30, 27, 50, 'إضافة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30010', '62210030010', 'إضافة ميكس فروت', 'إضافة ميكس فروت', 'مشروبات وإضافات', 25, 2.84, 50, 'إضافة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30011', '62210030011', 'إضافة مانجو قطع', 'إضافة مانجو قطع', 'مشروبات وإضافات', 25, 3.43, 50, 'إضافة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30012', '62210030012', 'إضافة قشطة بلدي', 'إضافة قشطة بلدي', 'مشروبات وإضافات', 25, 5.1, 50, 'إضافة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30013', '62210030013', 'إضافة كنافة محمرة', 'إضافة كنافة محمرة', 'مشروبات وإضافات', 15, 3.52, 50, 'إضافة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30014', '62210030014', 'إضافة بسبوسة', 'إضافة بسبوسة', 'مشروبات وإضافات', 15, 3.07, 50, 'إضافة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30015', '62210030015', 'إضافة بولة آيس كريم', 'إضافة بولة آيس كريم', 'مشروبات وإضافات', 30, 13.73, 50, 'إضافة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30101', '62210030101', 'إضافة كنافة نوتيلا', 'إضافة كنافة نوتيلا', 'مشروبات وإضافات', 15, 7.65, 50, 'إضافة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30102', '62210030102', 'إضافة كنافة بستاشيو', 'إضافة كنافة بستاشيو', 'مشروبات وإضافات', 15, 9.6, 50, 'إضافة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30105', '62210030105', 'إضافة صوص نوتيلا بيضاء', 'إضافة صوص نوتيلا بيضاء', 'مشروبات وإضافات', 25, 6.68, 50, 'إضافة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30106', '62210030106', 'إضافة آيس كريم مخصوص', 'إضافة آيس كريم مخصوص', 'مشروبات وإضافات', 30, 13.73, 50, 'إضافة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30111', '62210030111', 'إضافة موز طازج', 'إضافة موز طازج', 'مشروبات وإضافات', 25, 4.5, 50, 'إضافة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30016', '62210030016', 'كشري نوتيلا', 'كشري نوتيلا', 'كشري الحلو', 40, 22.95, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30017', '62210030017', 'كشري لوتس', 'كشري لوتس', 'كشري الحلو', 40, 22.21, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30018', '62210030018', 'كشري مانجو', 'كشري مانجو', 'كشري الحلو', 40, 23.34, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30019', '62210030019', 'كشري كيندر', 'كشري كيندر', 'كشري الحلو', 40, 25.7, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30020', '62210030020', 'كشري موز كراميل', 'كشري موز كراميل', 'كشري الحلو', 90, 22.02, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30021', '62210030021', 'كشري ميكس فروت', 'كشري ميكس فروت', 'كشري الحلو', 100, 22.68, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30022', '62210030022', 'كشري سوبر هيرو', 'كشري سوبر هيرو', 'كشري الحلو', 115, 30.39, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30023', '62210030023', 'كشري السلطان', 'كشري السلطان', 'كشري الحلو', 110, 32.56, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30024', '62210030024', 'كشري اسكندراني', 'كشري اسكندراني', 'كشري الحلو', 90, 26.28, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30025', '62210030025', 'كشري سوبر لوكس', 'كشري سوبر لوكس', 'كشري الحلو', 120, 32.7, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30026', '62210030026', 'كشري ميكس الوزير', 'كشري ميكس الوزير', 'كشري الحلو', 100, 25.55, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30027', '62210030027', 'كشري بستاشيو (بصل أخضر)', 'كشري بستاشيو (بصل أخضر)', 'كشري الحلو', 115, 35.08, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30127', '62210030127', 'كشري ميني كيندر', 'كشري ميني كيندر', 'كشري الحلو', 40, 18.5, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30128', '62210030128', 'كشري ميني لوتس', 'كشري ميني لوتس', 'كشري الحلو', 40, 18, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30129', '62210030129', 'كشري ميني مانجو', 'كشري ميني مانجو', 'كشري الحلو', 40, 19, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30130', '62210030130', 'كشري ميني نوتيلا', 'كشري ميني نوتيلا', 'كشري الحلو', 40, 18.5, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30028', '62210030028', 'فتة بستاشيو', 'فتة بستاشيو', 'الفتة', 105, 45.99, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30029', '62210030029', 'فتة مانجو', 'فتة مانجو', 'الفتة', 100, 34.25, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30030', '62210030030', 'فتة لوتس', 'فتة لوتس', 'الفتة', 100, 33.12, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30031', '62210030031', 'فتة نوتيلا', 'فتة نوتيلا', 'الفتة', 100, 33.86, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30032', '62210030032', 'فتة ميكس فروت', 'فتة ميكس فروت', 'الفتة', 100, 34.12, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30033', '62210030033', 'فتة ميكس الوزير', 'فتة ميكس الوزير', 'الفتة', 100, 36.47, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30034', '62210030034', 'أرز باللبن سادة', 'أرز باللبن سادة', 'عشاق الرز', 35, 11.74, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30035', '62210030035', 'أرز بلبن مانجو', 'أرز بلبن مانجو', 'عشاق الرز', 70, 18.59, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30036', '62210030036', 'أرز بلبن لوتس', 'أرز بلبن لوتس', 'عشاق الرز', 70, 17.47, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30037', '62210030037', 'أرز بلبن نوتيلا مكسرات', 'أرز بلبن نوتيلا مكسرات', 'عشاق الرز', 70, 23.66, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30038', '62210030038', 'أرز بلبن الوزير', 'أرز بلبن الوزير', 'عشاق الرز', 90, 26.78, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30039', '62210030039', 'أرز بلبن آيس كريم', 'أرز بلبن آيس كريم', 'عشاق الرز', 60, 25.47, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30040', '62210030040', 'أرز بلبن بستاشيو', 'أرز بلبن بستاشيو', 'عشاق الرز', 100, 36.96, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30041', '62210030041', 'أرز بلبن خريطة', 'أرز بلبن خريطة', 'عشاق الرز', 80, 20.73, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30042', '62210030042', 'أرز بلبن إسكندراني', 'أرز بلبن إسكندراني', 'عشاق الرز', 70, 21.54, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30043', '62210030043', 'أرز بلبن الإختراع', 'أرز بلبن الإختراع', 'عشاق الرز', 80, 24.62, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30044', '62210030044', 'أرز بلبن سوبر هيرو', 'أرز بلبن سوبر هيرو', 'عشاق الرز', 120, 25.65, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30045', '62210030045', 'أرز بلبن سوبر لوكس', 'أرز بلبن سوبر لوكس', 'عشاق الرز', 130, 25.83, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30046', '62210030046', 'أرز بلبن نوتيلا', 'أرز بلبن نوتيلا', 'عشاق الرز', 65, 18.2, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30047', '62210030047', 'أرز بلبن صاروخ', 'أرز بلبن صاروخ', 'عشاق الرز', 70, 23.66, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30048', '62210030048', 'أرز بلبن مكسرات', 'أرز بلبن مكسرات', 'عشاق الرز', 70, 28.3, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30049', '62210030049', 'أرز بلبن ديناميت', 'أرز بلبن ديناميت', 'عشاق الرز', 85, 32.09, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30050', '62210030050', 'أرز بلبن الجامد', 'أرز بلبن الجامد', 'عشاق الرز', 80, 27.85, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30051', '62210030051', 'قشطوطة سادة', 'قشطوطة سادة', 'القشطوطة', 75, 20.81, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30052', '62210030052', 'قشطوطة لوتس', 'قشطوطة لوتس', 'القشطوطة', 105, 26.54, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30053', '62210030053', 'قشطوطة مانجو', 'قشطوطة مانجو', 'القشطوطة', 100, 27.67, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30054', '62210030054', 'قشطوطة مكسرات', 'قشطوطة مكسرات', 'القشطوطة', 105, 37.37, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30055', '62210030055', 'قشطوطة بستاشيو', 'قشطوطة بستاشيو', 'القشطوطة', 110, 46.03, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30056', '62210030056', 'قشطوطة نوتيلا', 'قشطوطة نوتيلا', 'القشطوطة', 95, 27.28, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30057', '62210030057', 'قشطوطة كراميل', 'قشطوطة كراميل', 'القشطوطة', 80, 24.97, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30058', '62210030058', 'قشطوطة خريطة', 'قشطوطة خريطة', 'القشطوطة', 100, 29.8, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30059', '62210030059', 'قشطوطة سوبر هيرو', 'قشطوطة سوبر هيرو', 'القشطوطة', 115, 34.72, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30060', '62210030060', 'قشطوطة اسكندراني', 'قشطوطة اسكندراني', 'القشطوطة', 95, 30.61, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30061', '62210030061', 'قشطوطة ميكس فروت', 'قشطوطة ميكس فروت', 'القشطوطة', 95, 27.53, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30062', '62210030062', 'قشطوطة مصر الجديدة', 'قشطوطة مصر الجديدة', 'القشطوطة', 95, 36.29, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30063', '62210030063', 'قشطوطة الوزير', 'قشطوطة الوزير', 'القشطوطة', 95, 33.2, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30064', '62210030064', 'قشطوطة الصاروخ', 'قشطوطة الصاروخ', 'القشطوطة', 90, 32.74, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30065', '62210030065', 'قشطوطة سوبر لوكس', 'قشطوطة سوبر لوكس', 'القشطوطة', 125, 37.03, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30066', '62210030066', 'قشطوطة أرز باللبن سادة', 'قشطوطة أرز باللبن سادة', 'القشطوطة', 80, 31.05, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30067', '62210030067', 'قشطوطة أرز باللبن نوتيلا', 'قشطوطة أرز باللبن نوتيلا', 'القشطوطة', 100, 37.52, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30068', '62210030068', 'قشطوطة أرز باللبن كراميل', 'قشطوطة أرز باللبن كراميل', 'القشطوطة', 90, 36.25, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30069', '62210030069', 'قشطوطة أرز باللبن خريطة', 'قشطوطة أرز باللبن خريطة', 'القشطوطة', 100, 40.04, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30070', '62210030070', 'قشطوطة أرز باللبن اسكندراني', 'قشطوطة أرز باللبن اسكندراني', 'القشطوطة', 100, 40.85, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30071', '62210030071', 'قشطوطة أرز باللبن ميكس فروت', 'قشطوطة أرز باللبن ميكس فروت', 'القشطوطة', 100, 37.77, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30072', '62210030072', 'قشطوطة أرز باللبن لوتس', 'قشطوطة أرز باللبن لوتس', 'القشطوطة', 110, 36.78, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30073', '62210030073', 'قشطوطة أرز باللبن مانجا', 'قشطوطة أرز باللبن مانجا', 'القشطوطة', 105, 37.91, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30074', '62210030074', 'قشطوطة أرز باللبن مكسرات', 'قشطوطة أرز باللبن مكسرات', 'القشطوطة', 105, 47.61, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30075', '62210030075', 'قشطوطة أرز باللبن بستاشيو', 'قشطوطة أرز باللبن بستاشيو', 'القشطوطة', 115, 56.27, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30076', '62210030076', 'طاجن أم علي سادة', 'طاجن أم علي سادة', 'الطواجن', 60, 22.07, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30077', '62210030077', 'طاجن أم علي مكسرات', 'طاجن أم علي مكسرات', 'الطواجن', 75, 28.69, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30078', '62210030078', 'طاجن أم علي قشطة', 'طاجن أم علي قشطة', 'الطواجن', 70, 27.17, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30079', '62210030079', 'طاجن أم علي قشطة مكسرات', 'طاجن أم علي قشطة مكسرات', 'الطواجن', 90, 33.79, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30080', '62210030080', 'طاجن نوتيلا شوكولاتة', 'طاجن نوتيلا شوكولاتة', 'الطواجن', 65, 18.12, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30081', '62210030081', 'ديسباسيتو كبير فاخر', 'ديسباسيتو كبير فاخر', 'دنيا الدلع', 90, 23.02, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30082', '62210030082', 'مولتن كيك لافا', 'مولتن كيك لافا', 'دنيا الدلع', 85, 26.93, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30083', '62210030083', 'مدلعة كراميل صاج الوزير', 'مدلعة كراميل صاج الوزير', 'دنيا الدلع', 85, 35.77, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30084', '62210030084', 'مدلعة مانجو مخصوص', 'مدلعة مانجو مخصوص', 'دنيا الدلع', 100, 42.63, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30085', '62210030085', 'تشيز طاخ بستاشيو', 'تشيز طاخ بستاشيو', 'دنيا الدلع', 110, 40.24, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30086', '62210030086', 'تشيز طاخ نوتيلا', 'تشيز طاخ نوتيلا', 'دنيا الدلع', 90, 29.36, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30087', '62210030087', 'كيكة لندن وسط نوتيلا', 'كيكة لندن وسط نوتيلا', 'دنيا الدلع', 115, 27.89, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30088', '62210030088', 'كيكة لندن وسط كيندر', 'كيكة لندن وسط كيندر', 'دنيا الدلع', 115, 31.02, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30089', '62210030089', 'كيكة لندن كبير نوتيلا', 'كيكة لندن كبير نوتيلا', 'دنيا الدلع', 115, 59.15, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30090', '62210030090', 'كيكة لندن كبير كيندر', 'كيكة لندن كبير كيندر', 'دنيا الدلع', 150, 64.64, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30091', '62210030091', 'كيك بوم بستاشيو', 'كيك بوم بستاشيو', 'دنيا الدلع', 110, 45.15, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30092', '62210030092', 'كيك بوم نوتيلا', 'كيك بوم نوتيلا', 'دنيا الدلع', 95, 37.83, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30093', '62210030093', 'كيك بوم لوتس', 'كيك بوم لوتس', 'دنيا الدلع', 95, 34.51, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30094', '62210030094', 'كيك بوم كيندر', 'كيك بوم كيندر', 'دنيا الدلع', 95, 38.28, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30095', '62210030095', 'الخضة نوتيلا', 'الخضة نوتيلا', 'دنيا الدلع', 125, 57.49, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30096', '62210030096', 'الخضة كيندر', 'الخضة كيندر', 'دنيا الدلع', 125, 57.56, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30097', '62210030097', 'الخضة بستاشيو', 'الخضة بستاشيو', 'دنيا الدلع', 155, 73.06, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30099', '62210030099', 'القنبلة فواكه وقشطة', 'القنبلة فواكه وقشطة', 'دنيا الدلع', 120, 62.72, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30100', '62210030100', 'الديناميت كاجو ولوز', 'الديناميت كاجو ولوز', 'دنيا الدلع', 100, 32.38, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30107', '62210030107', 'بستك ناو جيرسي', 'بستك ناو جيرسي', 'دنيا الدلع', 120, 35.95, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30108', '62210030108', 'سنيكرو فول سوداني', 'سنيكرو فول سوداني', 'دنيا الدلع', 120, 31.82, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30109', '62210030109', 'كيت كاته', 'كيت كاته', 'دنيا الدلع', 120, 35.24, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30110', '62210030110', 'كيندر سينجل كيكة بندق', 'كيندر سينجل كيكة بندق', 'دنيا الدلع', 105, 30.73, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30114', '62210030114', 'جار تشيز كيك راسبيري', 'جار تشيز كيك راسبيري', 'دنيا الدلع', 75, 41.74, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30115', '62210030115', 'جار تشيز كيك لوتس', 'جار تشيز كيك لوتس', 'دنيا الدلع', 75, 34.93, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30116', '62210030116', 'جار تشيز كيك شوكليت', 'جار تشيز كيك شوكليت', 'دنيا الدلع', 75, 41.09, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30117', '62210030117', 'جار دريم كيك', 'جار دريم كيك', 'دنيا الدلع', 75, 34.05, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30126', '62210030126', 'متسلطنة مانجو مستطيلة', 'متسلطنة مانجو مستطيلة', 'دنيا الدلع', 75, 31.7, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30131', '62210030131', 'الحلة شوكولاتة وبودينج', 'الحلة شوكولاتة وبودينج', 'دنيا الدلع', 199, 65.26, 50, 'حلة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30132', '62210030132', 'كراملم فادج', 'كراملم فادج', 'دنيا الدلع', 65, 32.08, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30133', '62210030133', 'كراملم بستاشيو', 'كراملم بستاشيو', 'دنيا الدلع', 65, 33.61, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30118', '62210030118', 'رويال بندق فاخر', 'رويال بندق فاخر', 'كيك وتشييز', 75, 30.75, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30119', '62210030119', 'رويال دبي (جديد)', 'رويال دبي (جديد)', 'كيك وتشييز', 80, 34.94, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30120', '62210030120', 'رويال ريد فيلفيت', 'رويال ريد فيلفيت', 'كيك وتشييز', 75, 31.26, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30121', '62210030121', 'رويال كافيه نسكافيه', 'رويال كافيه نسكافيه', 'كيك وتشييز', 75, 20.37, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30122', '62210030122', 'رويال كرانشي بستاشيو', 'رويال كرانشي بستاشيو', 'كيك وتشييز', 75, 41.07, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30123', '62210030123', 'رويال كرانشي لوتس', 'رويال كرانشي لوتس', 'كيك وتشييز', 75, 34.78, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30124', '62210030124', 'رويال كرانشي نوتيلا', 'رويال كرانشي نوتيلا', 'كيك وتشييز', 75, 33.81, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30125', '62210030125', 'رويال كيت كات', 'رويال كيت كات', 'كيك وتشييز', 75, 26.46, 50, 'عبوة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30098', '62210030098', 'آيس كريم مشكل بالكيلو', 'آيس كريم مشكل بالكيلو', 'كيك وتشييز', 333, 152.53, 50, 'كجم', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30103', '62210030103', 'كوب آيس كريم (2 بولة)', 'كوب آيس كريم (2 بولة)', 'كيك وتشييز', 55, 14.73, 50, 'كوب', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30104', '62210030104', 'كونو آيس كريم بالبسكوت', 'كونو آيس كريم بالبسكوت', 'كيك وتشييز', 55, 14.73, 50, 'كونو', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30112', '62210030112', 'دوناتس أنواع (قطعة)', 'دوناتس أنواع (قطعة)', 'كيك وتشييز', 35, 14.97, 50, 'قطعة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-30113', '62210030113', 'دوناتس بوكس عرض (4 قطع)', 'دوناتس بوكس عرض (4 قطع)', 'كيك وتشييز', 125, 61.4, 50, 'عرض', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20066', '62210020066', 'تورتة شوكلت 16 سم', 'تورتة شوكلت 16 سم', 'علب الهدايا', 160, 49.4, 50, 'تورتة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20067', '62210020067', 'تورتة روشيه 16 سم', 'تورتة روشيه 16 سم', 'علب الهدايا', 180, 58.77, 50, 'تورتة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20068', '62210020068', 'تورتة بلاك 16 سم', 'تورتة بلاك 16 سم', 'علب الهدايا', 150, 42.23, 50, 'تورتة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20069', '62210020069', 'تورتة لوتس 16 سم', 'تورتة لوتس 16 سم', 'علب الهدايا', 150, 37.03, 50, 'تورتة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20070', '62210020070', 'تورتة بلاك فوريست 20 سم', 'تورتة بلاك فوريست 20 سم', 'علب الهدايا', 240, 77.68, 50, 'تورتة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20071', '62210020071', 'تورتة بابلز 20 سم', 'تورتة بابلز 20 سم', 'علب الهدايا', 260, 89.21, 50, 'تورتة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20072', '62210020072', 'تورتة نوتيلا خرشوف 20 سم', 'تورتة نوتيلا خرشوف 20 سم', 'علب الهدايا', 230, 74.78, 50, 'تورتة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20073', '62210020073', 'تورتة نص فاكهة ونص جلاس 20 سم', 'تورتة نص فاكهة ونص جلاس 20 سم', 'علب الهدايا', 280, 110.21, 50, 'تورتة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20074', '62210020074', 'بيرفترول نص بستاشيو ونص نوتيلا 20 سم', 'بيرفترول نص بستاشيو ونص نوتيلا 20 سم', 'علب الهدايا', 320, 131.03, 50, 'تورتة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20075', '62210020075', 'تورتة لوتس 20 سم', 'تورتة لوتس 20 سم', 'علب الهدايا', 210, 58.44, 50, 'تورتة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20076', '62210020076', 'تورتة بلاك فوريست 24 سم', 'تورتة بلاك فوريست 24 سم', 'علب الهدايا', 340, 120.49, 50, 'تورتة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20077', '62210020077', 'تورتة نص نوتيلا ونص فاكهة 24 سم', 'تورتة نص نوتيلا ونص فاكهة 24 سم', 'علب الهدايا', 420, 181.63, 50, 'تورتة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20078', '62210020078', 'تورتة جلاكسي إيت سيزون 24 سم', 'تورتة جلاكسي إيت سيزون 24 سم', 'علب الهدايا', 380, 138.66, 50, 'تورتة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20079', '62210020079', 'تورتة نص نوتيلا ونص لوتس 24 سم', 'تورتة نص نوتيلا ونص لوتس 24 سم', 'علب الهدايا', 390, 143.05, 50, 'تورتة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20080', '62210020080', 'تورتة جلاكسي أستيك 24 سم', 'تورتة جلاكسي أستيك 24 سم', 'علب الهدايا', 400, 149.94, 50, 'تورتة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20081', '62210020081', 'تورتة نص جلاس ونص فاكهة 24 سم', 'تورتة نص جلاس ونص فاكهة 24 سم', 'علب الهدايا', 430, 171.62, 50, 'تورتة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20082', '62210020082', 'تورتة مالتيزر 24 سم', 'تورتة مالتيزر 24 سم', 'علب الهدايا', 350, 118.77, 50, 'تورتة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20083', '62210020083', 'تورتة فورسيزون 24 سم', 'تورتة فورسيزون 24 سم', 'علب الهدايا', 420, 162.99, 50, 'تورتة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20084', '62210020084', 'تورتة إيت سيزون 24 سم', 'تورتة إيت سيزون 24 سم', 'علب الهدايا', 410, 157.61, 50, 'تورتة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20085', '62210020085', 'تورتة فور شوكلت كيت كات 24 سم', 'تورتة فور شوكلت كيت كات 24 سم', 'علب الهدايا', 550, 256.99, 50, 'تورتة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20086', '62210020086', 'تورتة نص ماتيلدا ونص فاكهة 24 سم', 'تورتة نص ماتيلدا ونص فاكهة 24 سم', 'علب الهدايا', 490, 203.6, 50, 'تورتة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20087', '62210020087', 'تورتة ماتيلدا 24 سم', 'تورتة ماتيلدا 24 سم', 'علب الهدايا', 480, 195.13, 50, 'تورتة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20088', '62210020088', 'تورتة نص مانجا ونص جلاكسي 24 سم', 'تورتة نص مانجا ونص جلاكسي 24 سم', 'علب الهدايا', 430, 169.72, 50, 'تورتة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20089', '62210020089', 'تورتة مانجو 24 سم', 'تورتة مانجو 24 سم', 'علب الهدايا', 380, 132.22, 50, 'تورتة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20090', '62210020090', 'تورتة ثري سيزون 24 سم', 'تورتة ثري سيزون 24 سم', 'علب الهدايا', 420, 166.06, 50, 'تورتة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20091', '62210020091', 'تورتة نص فاكهة ونص روشيه 24 سم', 'تورتة نص فاكهة ونص روشيه 24 سم', 'علب الهدايا', 440, 180.88, 50, 'تورتة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20092', '62210020092', 'تورتة قلب نص لوتس ونص روشيه', 'تورتة قلب نص لوتس ونص روشيه', 'علب الهدايا', 360, 137.82, 50, 'تورتة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20093', '62210020093', 'تورتة قلب نص فاكهة ونص شيكولاتة', 'تورتة قلب نص فاكهة ونص شيكولاتة', 'علب الهدايا', 430, 181.3, 50, 'تورتة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20094', '62210020094', 'تورتة قلب شيكولاتة', 'تورتة قلب شيكولاتة', 'علب الهدايا', 380, 147.49, 50, 'تورتة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20095', '62210020095', 'تورتة قلب نص مانجو ونص جلاس', 'تورتة قلب نص مانجو ونص جلاس', 'علب الهدايا', 450, 188.24, 50, 'تورتة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20096', '62210020096', 'تورت باندا نوتيلا', 'تورت باندا نوتيلا', 'علب الهدايا', 230, 84.75, 50, 'تورتة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20097', '62210020097', 'تورت باندا شوكلت', 'تورت باندا شوكلت', 'علب الهدايا', 220, 80.4, 50, 'تورتة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20098', '62210020098', 'تورتة شوكلت ونوتيلا 20*20', 'تورتة شوكلت ونوتيلا 20*20', 'علب الهدايا', 420, 161.18, 50, 'تورتة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20099', '62210020099', 'تورتة نص ونص 20*20', 'تورتة نص ونص 20*20', 'علب الهدايا', 440, 183.48, 50, 'تورتة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20100', '62210020100', 'تورتة نص نوتيلا ونص فاكهة 25*25', 'تورتة نص نوتيلا ونص فاكهة 25*25', 'علب الهدايا', 520, 213.86, 50, 'تورتة', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20112', '62210020112', 'كنافة سادة بالسمن البلدي (1ك)', 'كنافة سادة بالسمن البلدي (1ك)', 'علب الهدايا', 160, 52.25, 50, 'كجم', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20113', '62210020113', 'كنافة كريمة فاخرة (1ك)', 'كنافة كريمة فاخرة (1ك)', 'علب الهدايا', 170, 51.43, 50, 'كجم', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20114', '62210020114', 'كنافة أساور نوتيلا (1ك)', 'كنافة أساور نوتيلا (1ك)', 'علب الهدايا', 210, 72.08, 50, 'كجم', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20115', '62210020115', 'كنافة نوتيلا شرقي مخصوص (1ك)', 'كنافة نوتيلا شرقي مخصوص (1ك)', 'علب الهدايا', 220, 74.94, 50, 'كجم', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20116', '62210020116', 'بسبوسة سادة مرملة (1ك)', 'بسبوسة سادة مرملة (1ك)', 'علب الهدايا', 130, 30.73, 50, 'كجم', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20117', '62210020117', 'بسبوسة بندق (1ك)', 'بسبوسة بندق (1ك)', 'علب الهدايا', 180, 46.56, 50, 'كجم', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20118', '62210020118', 'بسبوسة قشطة بلدي (1ك)', 'بسبوسة قشطة بلدي (1ك)', 'علب الهدايا', 170, 38.39, 50, 'كجم', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20119', '62210020119', 'بسبوسة شيكولاتة نوتيلا (1ك)', 'بسبوسة شيكولاتة نوتيلا (1ك)', 'علب الهدايا', 160, 40.01, 50, 'كجم', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20120', '62210020120', 'بسبوسة فستق حلبي (1ك)', 'بسبوسة فستق حلبي (1ك)', 'علب الهدايا', 220, 52.36, 50, 'كجم', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20121', '62210020121', 'بسبوسة تركي بالقشطة (1ك)', 'بسبوسة تركي بالقشطة (1ك)', 'علب الهدايا', 240, 85.45, 50, 'كجم', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20122', '62210020122', 'بسبوسة بستاشيو فاخر (1ك)', 'بسبوسة بستاشيو فاخر (1ك)', 'علب الهدايا', 220, 60.88, 50, 'كجم', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20123', '62210020123', 'جلاش حجاب مكسرات (1ك)', 'جلاش حجاب مكسرات (1ك)', 'علب الهدايا', 150, 41.32, 50, 'كجم', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20124', '62210020124', 'جلاش كريمة بالسمن البلدي (1ك)', 'جلاش كريمة بالسمن البلدي (1ك)', 'علب الهدايا', 140, 40.13, 50, 'كجم', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20125', '62210020125', 'جلاش مكسرات قرفة (1ك)', 'جلاش مكسرات قرفة (1ك)', 'علب الهدايا', 180, 60.2, 50, 'كجم', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20126', '62210020126', 'جلاش زنود سادة (1ك)', 'جلاش زنود سادة (1ك)', 'علب الهدايا', 160, 47.11, 50, 'كجم', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20127', '62210020127', 'رموش الست بالسمن البلدي (1ك)', 'رموش الست بالسمن البلدي (1ك)', 'علب الهدايا', 190, 65.66, 50, 'كجم', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20128', '62210020128', 'لينزا كريمة جوز هند (1ك)', 'لينزا كريمة جوز هند (1ك)', 'علب الهدايا', 170, 52.09, 50, 'كجم', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20129', '62210020129', 'عزيزية دمياطي أصلية (1ك)', 'عزيزية دمياطي أصلية (1ك)', 'علب الهدايا', 120, 34.04, 50, 'كجم', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20130', '62210020130', 'رواني جوز هند (1ك)', 'رواني جوز هند (1ك)', 'علب الهدايا', 140, 47.28, 50, 'كجم', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20131', '62210020131', 'رواني مانجو بالكريمة (1ك)', 'رواني مانجو بالكريمة (1ك)', 'علب الهدايا', 190, 65.16, 50, 'كجم', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20132', '62210020132', 'مدلعة صاج الوزير كجم', 'مدلعة صاج الوزير كجم', 'علب الهدايا', 190, 58.3, 50, 'كجم', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20133', '62210020133', 'هريسة إسكندراني بالمكسرات (1ك)', 'هريسة إسكندراني بالمكسرات (1ك)', 'علب الهدايا', 160, 43.45, 50, 'كجم', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20134', '62210020134', 'بلح الشام مقرمش (1ك)', 'بلح الشام مقرمش (1ك)', 'علب الهدايا', 140, 38.64, 50, 'كيلو', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20135', '62210020135', 'صوابع زينب بالسمن البلدي (1ك)', 'صوابع زينب بالسمن البلدي (1ك)', 'علب الهدايا', 130, 38.52, 50, 'كيلو', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20136', '62210020136', 'مشبك دمياطي أصلي (1ك)', 'مشبك دمياطي أصلي (1ك)', 'علب الهدايا', 120, 30.82, 50, 'كيلو', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20137', '62210020137', 'زلابيا مقرمشة بالعسل (1ك)', 'زلابيا مقرمشة بالعسل (1ك)', 'علب الهدايا', 120, 33.98, 50, 'كيلو', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20138', '62210020138', 'حبيبة جوز هند بالمكسرات (1ك)', 'حبيبة جوز هند بالمكسرات (1ك)', 'علب الهدايا', 210, 76.31, 50, 'كجم', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20139', '62210020139', 'شكلمة جوز هند طرية (1ك)', 'شكلمة جوز هند طرية (1ك)', 'علب الهدايا', 220, 82.01, 50, 'كجم', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20140', '62210020140', 'بلح الشام نوتيلا محشي (1ك)', 'بلح الشام نوتيلا محشي (1ك)', 'علب الهدايا', 170, 47.95, 50, 'كيلو', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20141', '62210020141', 'بلح الشام كريمة وقشطة (1ك)', 'بلح الشام كريمة وقشطة (1ك)', 'علب الهدايا', 160, 44.58, 50, 'كيلو', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20142', '62210020142', 'كنافة بورمة مكسرات (1ك)', 'كنافة بورمة مكسرات (1ك)', 'علب الهدايا', 260, 94.56, 50, 'كجم', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20143', '62210020143', 'كنافة صوابع سادة ومكسرات (1ك)', 'كنافة صوابع سادة ومكسرات (1ك)', 'علب الهدايا', 150, 39.89, 50, 'كجم', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20144', '62210020144', 'بلورية بندق فاخرة (1ك)', 'بلورية بندق فاخرة (1ك)', 'علب الهدايا', 270, 92.67, 50, 'كجم', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20145', '62210020145', 'بقلاوة عش خلطة أبيض (1ك)', 'بقلاوة عش خلطة أبيض (1ك)', 'علب الهدايا', 230, 71.59, 50, 'كجم', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20146', '62210020146', 'بقلاوة مشط مكسرات لوز (1ك)', 'بقلاوة مشط مكسرات لوز (1ك)', 'علب الهدايا', 260, 90.06, 50, 'كجم', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20147', '62210020147', 'بقلاوة نوتيلا بالفستق (1ك)', 'بقلاوة نوتيلا بالفستق (1ك)', 'علب الهدايا', 380, 174.16, 50, 'كجم', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
INSERT INTO products (sku, barcode, name_ar, name_en, category, price, cost_price, stock_quantity, unit, is_active, updated_at)
VALUES ('SKU-20148', '62210020148', 'بقلاوة عين جمل فاخرة (1ك)', 'بقلاوة عين جمل فاخرة (1ك)', 'علب الهدايا', 410, 185.06, 50, 'كجم', true, NOW())
ON CONFLICT (sku) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price = EXCLUDED.price,
  cost_price = EXCLUDED.cost_price,
  category = EXCLUDED.category,
  updated_at = NOW();
