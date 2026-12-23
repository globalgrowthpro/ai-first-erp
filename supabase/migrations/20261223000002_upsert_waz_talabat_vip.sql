-- ==============================================================================
-- Migration: Update VIP pricing (طلبات / Talabat) for WAZ-0001..WAZ-0123 (123 items)
-- - Existing products (matched by SKU or exact Arabic name):
--     * Keeps existing regular sale_price UNCHANGED.
--     * Sets vip_price and merges "طلبات::<vip_price>" (plus Talabat customer UUID
--       if present in public.partners) into vip_client_ids, preserving other VIP clients.
-- - Missing products:
--     * Inserts them with sale_price (falls back to vip_price when col O is blank
--       for WAZ-0114..WAZ-0123), vip_price, and Talabat VIP entry.
-- Safe & idempotent: can be re-run without creating duplicates.
-- ==============================================================================

BEGIN;

-- 1. Ensure VIP pricing columns exist
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS vip_price numeric(14,2) DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS vip_client_ids jsonb DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS vip_valid_until date DEFAULT NULL;

-- 2. Ensure required unit exists (وحدة)
INSERT INTO public.units (code, name_ar, name_en)
VALUES ('UNIT', 'وحدة', 'Unit')
ON CONFLICT (code) DO NOTHING;

-- 3. Ensure required categories exist
INSERT INTO public.categories (code, name_ar, name_en)
SELECT v.code, v.name_ar, v.name_en
FROM (VALUES
  ('CAT-WAZ-OFFERS', 'عروض', 'Offers'),
  ('CAT-WAZ-MAIN', 'منتجات الوزير', 'Wazeer Products')
) AS v(code, name_ar, name_en)
WHERE NOT EXISTS (
  SELECT 1 FROM public.categories c
  WHERE trim(c.name_ar) = trim(v.name_ar) OR c.code = v.code
);

-- 4. Stage Excel data
CREATE TEMP TABLE tmp_waz_talabat (
  sku text NOT NULL,
  name_ar text NOT NULL,
  name_en text NOT NULL,
  category_ar text NOT NULL,
  product_group text NOT NULL,
  sale_price numeric(14,2),
  vip_price numeric(14,2) NOT NULL
) ON COMMIT DROP;

INSERT INTO tmp_waz_talabat (sku, name_ar, name_en, category_ar, product_group, sale_price, vip_price)
VALUES
  ('WAZ-0001', 'عرض هامور 1', 'Hamour Offer 1', 'عروض', 'عروض وزير', 260.00, 299.00),
  ('WAZ-0002', 'عرض هامور ٢', 'Hamour Offer 2', 'عروض', 'عروض وزير', 260.00, 299.00),
  ('WAZ-0003', 'الحله', 'Al Halla', 'عروض', 'منيو العيد', 175.00, 210.00),
  ('WAZ-0004', 'الخضة بستاشيو', 'Al Khadda Pistachio', 'منتجات الوزير', 'أختراع وزير', 185.00, 215.00),
  ('WAZ-0005', 'الخضة شيكولاتة', 'Al Khadda Chocolate', 'منتجات الوزير', 'أختراع وزير', 150.00, 175.00),
  ('WAZ-0006', 'الخضة كيندر', 'Al Khadda Kinder', 'منتجات الوزير', 'أختراع وزير', 150.00, 175.00),
  ('WAZ-0007', 'المحترمة قنبلة', 'Al Mohtaramah Bomb', 'منتجات الوزير', 'أختراع وزير', 140.00, 140.00),
  ('WAZ-0008', 'بستك ناو', 'Bastak Now', 'منتجات الوزير', 'أختراع وزير', 140.00, 165.00),
  ('WAZ-0009', 'تشيز طاخ بستاشيو', 'Cheese Takh Pistachio', 'منتجات الوزير', 'أختراع وزير', 130.00, 155.00),
  ('WAZ-0010', 'تشيز طاخ نوتيلا', 'Cheese Takh Nutella', 'منتجات الوزير', 'أختراع وزير', 105.00, 125.00),
  ('WAZ-0011', 'ديناميت', 'Dynamite', 'منتجات الوزير', 'أختراع وزير', 125.00, 140.00),
  ('WAZ-0012', 'سنيكرو', 'Snikro', 'منتجات الوزير', 'أختراع وزير', 140.00, 165.00),
  ('WAZ-0013', 'قنبلة', 'Bomb', 'منتجات الوزير', 'أختراع وزير', 140.00, 165.00),
  ('WAZ-0014', 'كيت كاته', 'Kit Kata', 'منتجات الوزير', 'أختراع وزير', 140.00, 165.00),
  ('WAZ-0015', 'كيك بوم بستاشيو', 'Cake Boom Pistachio', 'منتجات الوزير', 'أختراع وزير', 130.00, 155.00),
  ('WAZ-0016', 'كيك بوم كيندر', 'Cake Boom Kinder', 'منتجات الوزير', 'أختراع وزير', 115.00, 130.00),
  ('WAZ-0017', 'كيك بوم لوتس', 'Cake Boom Lotus', 'منتجات الوزير', 'أختراع وزير', 115.00, 130.00),
  ('WAZ-0018', 'كيك بوم نوتيلا', 'Cake Boom Nutella', 'منتجات الوزير', 'أختراع وزير', 115.00, 130.00),
  ('WAZ-0019', 'كيندر سينجل', 'Kinder Single', 'منتجات الوزير', 'أختراع وزير', 125.00, 125.00),
  ('WAZ-0020', 'أرز بلبن اسكندرانى', 'Alexandrian Rice Pudding', 'منتجات الوزير', 'ارز بلبن وزير الحلو', 85.00, 100.00),
  ('WAZ-0021', 'أرز بلبن ايس كريم', 'Ice Cream Rice Pudding', 'منتجات الوزير', 'ارز بلبن وزير الحلو', 70.00, 85.00),
  ('WAZ-0022', 'أرز بلبن بستاشيو', 'Pistachio Rice Pudding', 'منتجات الوزير', 'ارز بلبن وزير الحلو', 115.00, 140.00),
  ('WAZ-0023', 'أرز بلبن خريطة', 'Kharita Rice Pudding', 'منتجات الوزير', 'ارز بلبن وزير الحلو', 95.00, 95.00),
  ('WAZ-0024', 'أرز بلبن ساده', 'Plain Rice Pudding', 'منتجات الوزير', 'ارز بلبن وزير الحلو', 45.00, 50.00),
  ('WAZ-0025', 'أرز بلبن سوبر هيرو', 'Super Hero Rice Pudding', 'منتجات الوزير', 'ارز بلبن وزير الحلو', 140.00, 165.00),
  ('WAZ-0026', 'أرز بلبن سوبر لوكس', 'Super Luxe Rice Pudding', 'منتجات الوزير', 'ارز بلبن وزير الحلو', 150.00, 150.00),
  ('WAZ-0027', 'أرز بلبن صاروخ', 'Rocket Rice Pudding', 'منتجات الوزير', 'ارز بلبن وزير الحلو', 90.00, 90.00),
  ('WAZ-0028', 'أرز بلبن لوتس', 'Lotus Rice Pudding', 'منتجات الوزير', 'ارز بلبن وزير الحلو', 85.00, 100.00),
  ('WAZ-0029', 'أرز بلبن مانجواي', 'Mangoway Rice Pudding', 'منتجات الوزير', 'ارز بلبن وزير الحلو', 85.00, 100.00),
  ('WAZ-0030', 'أرز بلبن مكسرات', 'Mixed Nuts Rice Pudding', 'منتجات الوزير', 'ارز بلبن وزير الحلو', 85.00, 100.00),
  ('WAZ-0031', 'أرز بلبن نوتيلا', 'Nutella Rice Pudding', 'منتجات الوزير', 'ارز بلبن وزير الحلو', 80.00, 90.00),
  ('WAZ-0032', 'إضافة فسدق', 'Pistachio Add-on', 'منتجات الوزير', 'إضافات', 35.00, 45.00),
  ('WAZ-0033', 'إضافة ايس كريم', 'Ice Cream Add-on', 'منتجات الوزير', 'إضافات', 35.00, 45.00),
  ('WAZ-0034', 'إضافة بسبوسة', 'Basbousa Add-on', 'منتجات الوزير', 'إضافات', 25.00, 30.00),
  ('WAZ-0035', 'إضافة بسكويت أوريو', 'Oreo Biscuit Add-on', 'منتجات الوزير', 'إضافات', 30.00, 35.00),
  ('WAZ-0036', 'إضافة بسكويت لوتس', 'Lotus Biscuit Add-on', 'منتجات الوزير', 'إضافات', 30.00, 35.00),
  ('WAZ-0037', 'إضافة صوص بستاشيو', 'Pistachio Sauce Add-on', 'منتجات الوزير', 'إضافات', 35.00, 45.00),
  ('WAZ-0038', 'إضافة صوص كراميل', 'Caramel Sauce Add-on', 'منتجات الوزير', 'إضافات', 25.00, 30.00),
  ('WAZ-0039', 'إضافة صوص كندار', 'Kinder Sauce Add-on', 'منتجات الوزير', 'إضافات', 25.00, 30.00),
  ('WAZ-0040', 'إضافة صوص لوتس بلجيكي', 'Belgian Lotus Sauce Add-on', 'منتجات الوزير', 'إضافات', 35.00, 45.00),
  ('WAZ-0041', 'إضافة قشطه', 'Cream Add-on', 'منتجات الوزير', 'إضافات', 30.00, 35.00),
  ('WAZ-0042', 'إضافة كنافه', 'Kunafa Add-on', 'منتجات الوزير', 'إضافات', 25.00, 25.00),
  ('WAZ-0043', 'إضافة مانجا', 'Mango Add-on', 'منتجات الوزير', 'إضافات', 30.00, 35.00),
  ('WAZ-0044', 'إضافة مكسرات', 'Mixed Nuts Add-on', 'منتجات الوزير', 'إضافات', 45.00, 50.00),
  ('WAZ-0045', 'إضافة موز', 'Banana Add-on', 'منتجات الوزير', 'إضافات', 30.00, 35.00),
  ('WAZ-0046', 'إضافة نوتيلا', 'Nutella Add-on', 'منتجات الوزير', 'إضافات', 30.00, 35.00),
  ('WAZ-0047', 'دوناتس انواع', 'Assorted Donuts', 'منتجات الوزير', 'دوناتس', 45.00, 45.00),
  ('WAZ-0048', 'دوناتس عرض 4 قطع', 'Donuts Offer - 4 Pieces', 'منتجات الوزير', 'دوناتس', 145.00, 145.00),
  ('WAZ-0049', 'جار تشيز كيك راسبري', 'Raspberry Cheesecake Jar', 'منتجات الوزير', 'رويال', 90.00, 105.00),
  ('WAZ-0050', 'جار تشيز كيك لوتس', 'Lotus Cheesecake Jar', 'منتجات الوزير', 'رويال', 90.00, 90.00),
  ('WAZ-0051', 'جار تشيز كيل شوكليت', 'Chocolate Cheesecake Jar', 'منتجات الوزير', 'رويال', 90.00, 90.00),
  ('WAZ-0052', 'جار دريم كيك', 'Dream Cake Jar', 'منتجات الوزير', 'رويال', 90.00, 105.00),
  ('WAZ-0053', 'رويال بندق', 'Royal Hazelnut', 'منتجات الوزير', 'رويال', 90.00, 105.00),
  ('WAZ-0054', 'رويال دبي', 'Royal Dubai', 'منتجات الوزير', 'رويال', 95.00, 110.00),
  ('WAZ-0055', 'رويال ريد فيلفيت', 'Royal Red Velvet', 'منتجات الوزير', 'رويال', 90.00, 105.00),
  ('WAZ-0056', 'رويال كافيه', 'Royal Coffee', 'منتجات الوزير', 'رويال', 90.00, 105.00),
  ('WAZ-0057', 'رويال كرانشي بستاشيو', 'Royal Crunchy Pistachio', 'منتجات الوزير', 'رويال', 90.00, 105.00),
  ('WAZ-0058', 'رويال كرانشي لوتس', 'Royal Crunchy Lotus', 'منتجات الوزير', 'رويال', 90.00, 105.00),
  ('WAZ-0059', 'رويال كرانشي نوتيلا', 'Royal Crunchy Nutella', 'منتجات الوزير', 'رويال', 90.00, 105.00),
  ('WAZ-0060', 'رويال كيت كات', 'Royal Kit Kat', 'منتجات الوزير', 'رويال', 90.00, 105.00),
  ('WAZ-0061', 'كرانش لوتس', 'Lotus Crunch', 'منتجات الوزير', 'رويال', 90.00, 105.00),
  ('WAZ-0062', 'متسلطنة مانجو متسطيلة', 'Mango Metsaltana - Rectangular', 'منتجات الوزير', 'رويال', 90.00, 105.00),
  ('WAZ-0063', 'طاجن ام على', 'Om Ali Casserole', 'منتجات الوزير', 'طواجن', 70.00, 85.00),
  ('WAZ-0064', 'طاجن ام على قشطة', 'Om Ali Casserole with Cream', 'منتجات الوزير', 'طواجن', 85.00, 100.00),
  ('WAZ-0065', 'طاجن أم على مكسرات', 'Om Ali Casserole with Nuts', 'منتجات الوزير', 'طواجن', 90.00, 105.00),
  ('WAZ-0066', 'طاجن ام علي قشطة مكسرات', 'Om Ali Casserole with Cream and Nuts', 'منتجات الوزير', 'طواجن', 105.00, 125.00),
  ('WAZ-0067', 'طاجن نوتيلا', 'Nutella Casserole', 'منتجات الوزير', 'طواجن', 80.00, 90.00),
  ('WAZ-0068', 'قشطوطة نوتيلا', 'Nutella Qashtouta', 'منتجات الوزير', 'قشطوطة', 115.00, 130.00),
  ('WAZ-0069', 'قشطوطة أسكندرانى', 'Alexandrian Qashtouta', 'منتجات الوزير', 'قشطوطة', 115.00, 130.00),
  ('WAZ-0070', 'قشطوطة الخريطة', 'Kharita Qashtouta', 'منتجات الوزير', 'قشطوطة', 120.00, 140.00),
  ('WAZ-0071', 'قشطوطة الوزير', 'Wazeer Qashtouta', 'منتجات الوزير', 'قشطوطة', 115.00, 130.00),
  ('WAZ-0072', 'قشطوطة بستاشيو', 'Pistachio Qashtouta', 'منتجات الوزير', 'قشطوطة', 130.00, 155.00),
  ('WAZ-0073', 'قشطوطة ساده', 'Plain Qashtouta', 'منتجات الوزير', 'قشطوطة', 90.00, 105.00),
  ('WAZ-0074', 'قشطوطة سوبر لوكس', 'Super Luxe Qashtouta', 'منتجات الوزير', 'قشطوطة', 150.00, 175.00),
  ('WAZ-0075', 'قشطوطة سوبر هيرو', 'Super Hero Qashtouta', 'منتجات الوزير', 'قشطوطة', 135.00, 160.00),
  ('WAZ-0076', 'قشطوطة كراميل', 'Caramel Qashtouta', 'منتجات الوزير', 'قشطوطة', 95.00, 110.00),
  ('WAZ-0077', 'قشطوطة لوتس', 'Lotus Qashtouta', 'منتجات الوزير', 'قشطوطة', 125.00, 145.00),
  ('WAZ-0078', 'قشطوطة مانجو', 'Mango Qashtouta', 'منتجات الوزير', 'قشطوطة', 120.00, 140.00),
  ('WAZ-0079', 'قشطوطة مكس فروت', 'Mixed Fruit Qashtouta', 'منتجات الوزير', 'قشطوطة', 115.00, 130.00),
  ('WAZ-0080', 'قشطوطة مكسرات', 'Mixed Nuts Qashtouta', 'منتجات الوزير', 'قشطوطة', 125.00, 145.00),
  ('WAZ-0081', 'قشطوطة أرز اسكندرانى', 'Alexandrian Rice Qashtouta', 'منتجات الوزير', 'قشطوطة أرز بلبن', 120.00, 120.00),
  ('WAZ-0082', 'قشطوطة أرز الخريطة', 'Kharita Rice Qashtouta', 'منتجات الوزير', 'قشطوطة أرز بلبن', 120.00, 120.00),
  ('WAZ-0083', 'قشطوطة أرز بستاشيو', 'Pistachio Rice Qashtouta', 'منتجات الوزير', 'قشطوطة أرز بلبن', 135.00, 135.00),
  ('WAZ-0084', 'قشطوطة أرز بلبن', 'Rice Pudding Qashtouta', 'منتجات الوزير', 'قشطوطة أرز بلبن', 95.00, 95.00),
  ('WAZ-0085', 'قشطوطة أرز بلبن كراميل', 'Caramel Rice Qashtouta', 'منتجات الوزير', 'قشطوطة أرز بلبن', 110.00, 110.00),
  ('WAZ-0086', 'قشطوطة أرز بلبن لوتس', 'Lotus Rice Qashtouta', 'منتجات الوزير', 'قشطوطة أرز بلبن', 130.00, 130.00),
  ('WAZ-0087', 'قشطوطة أرز بلبن مانجو', 'Mango Rice Qashtouta', 'منتجات الوزير', 'قشطوطة أرز بلبن', 125.00, 125.00),
  ('WAZ-0088', 'قشطوطة أرز بلبن مسكرات', 'Mixed Nuts Rice Qashtouta', 'منتجات الوزير', 'قشطوطة أرز بلبن', 125.00, 125.00),
  ('WAZ-0089', 'قشطوطة أرز بلبن نوتيلا', 'Nutella Rice Qashtouta', 'منتجات الوزير', 'قشطوطة أرز بلبن', 120.00, 120.00),
  ('WAZ-0090', 'قشطوطة أرز ميكس فرو', 'Mixed Fruit Rice Qashtouta', 'منتجات الوزير', 'قشطوطة أرز بلبن', 120.00, 120.00),
  ('WAZ-0091', 'كشرى اسكندرانى', 'Alexandrian Dessert Koshari', 'منتجات الوزير', 'كشرى', 105.00, 140.00),
  ('WAZ-0092', 'كشرى السلطان', 'Sultan Dessert Koshari', 'منتجات الوزير', 'كشرى', 130.00, 155.00),
  ('WAZ-0093', 'كشرى بصل اخضر', 'Green Onion Dessert Koshari', 'منتجات الوزير', 'كشرى', 135.00, 160.00),
  ('WAZ-0094', 'كشرى لوتس', 'Lotus Dessert Koshari', 'منتجات الوزير', 'كشرى', 120.00, 140.00),
  ('WAZ-0095', 'كشرى مانجا', 'Mango Dessert Koshari', 'منتجات الوزير', 'كشرى', 115.00, 130.00),
  ('WAZ-0096', 'كشرى موز كراميل', 'Banana Caramel Dessert Koshari', 'منتجات الوزير', 'كشرى', 110.00, 125.00),
  ('WAZ-0097', 'كشرى ميكس الوزير', 'Wazeer Mix Dessert Koshari', 'منتجات الوزير', 'كشرى', 120.00, 140.00),
  ('WAZ-0098', 'كشرى ميكس فروت', 'Mixed Fruit Dessert Koshari', 'منتجات الوزير', 'كشرى', 120.00, 140.00),
  ('WAZ-0099', 'كشرى نوتيلا', 'Nutella Dessert Koshari', 'منتجات الوزير', 'كشرى', 115.00, 125.00),
  ('WAZ-0100', 'كشري سوبر لوكس', 'Super Luxe Dessert Koshari', 'منتجات الوزير', 'كشرى', 140.00, 165.00),
  ('WAZ-0101', 'كشري سوبر هيرو', 'Super Hero Dessert Koshari', 'منتجات الوزير', 'كشرى', 135.00, 160.00),
  ('WAZ-0102', 'كشري كيندر', 'Kinder Dessert Koshari', 'منتجات الوزير', 'كشرى', 120.00, 140.00),
  ('WAZ-0103', 'كشري ميني كيندر', 'Mini Kinder Dessert Koshari', 'منتجات الوزير', 'كشرى', 50.00, 50.00),
  ('WAZ-0104', 'كشري ميني لوتس', 'Mini Lotus Dessert Koshari', 'منتجات الوزير', 'كشرى', 50.00, 50.00),
  ('WAZ-0105', 'كشري ميني مانجو', 'Mini Mango Dessert Koshari', 'منتجات الوزير', 'كشرى', 50.00, 50.00),
  ('WAZ-0106', 'كشري ميني نوتيلا', 'Mini Nutella Dessert Koshari', 'منتجات الوزير', 'كشرى', 50.00, 50.00),
  ('WAZ-0107', 'كيكة لندن كيندر', 'Kinder London Cake', 'منتجات الوزير', 'معلبات', 175.00, 210.00),
  ('WAZ-0108', 'كيكة لندن كيندر وسط', 'Medium Kinder London Cake', 'منتجات الوزير', 'معلبات', 135.00, 160.00),
  ('WAZ-0109', 'كيكة لندن نوتيلا وسط', 'Medium Nutella London Cake', 'منتجات الوزير', 'معلبات', 135.00, 160.00),
  ('WAZ-0110', 'كيكة لندن نوتيلا', 'Nutella London Cake', 'منتجات الوزير', 'معلبات', 175.00, 210.00),
  ('WAZ-0111', 'مدلعة كراميل', 'Caramel Modalaa', 'منتجات الوزير', 'معلبات', 100.00, 120.00),
  ('WAZ-0112', 'مدلعة مانجو', 'Mango Modalaa', 'منتجات الوزير', 'معلبات', 120.00, 140.00),
  ('WAZ-0113', 'مولتن كيك نوتيلا', 'Nutella Molten Cake', 'منتجات الوزير', 'معلبات', 100.00, 120.00),
  ('WAZ-0114', 'كشري بستاشيو', 'Pistachio Dessert Koshari', 'منتجات الوزير', 'كشرى', NULL, 160.00),
  ('WAZ-0115', 'تشيز كيك بستاشيو', 'Pistachio Cheesecake', 'منتجات الوزير', 'رويال', NULL, 105.00),
  ('WAZ-0116', 'رويال كيندر', 'Royal Kinder', 'منتجات الوزير', 'رويال', NULL, 105.00),
  ('WAZ-0117', 'اللمة', 'Al Lamma Offer', 'عروض', 'عروض وزير', NULL, 345.00),
  ('WAZ-0118', 'الشلة', 'Al Shella Offer', 'عروض', 'عروض وزير', NULL, 345.00),
  ('WAZ-0119', 'العيلة', 'Family Offer', 'عروض', 'عروض وزير', NULL, 345.00),
  ('WAZ-0120', 'الحلة بستاشيو', 'Al Halla Pistachio', 'منتجات الوزير', 'أختراع وزير', NULL, 240.00),
  ('WAZ-0121', 'كرامليم', 'Karameleem', 'منتجات الوزير', 'أختراع وزير', NULL, 90.00),
  ('WAZ-0122', 'كيكة السحاب شوكليت', 'Chocolate Cloud Cake', 'منتجات الوزير', 'أختراع وزير', NULL, 130.00),
  ('WAZ-0123', 'كيكة السحاب بستاشيو', 'Pistachio Cloud Cake', 'منتجات الوزير', 'أختراع وزير', NULL, 155.00);

-- 5. Resolve Talabat customer ID if present in public.partners
CREATE TEMP TABLE tmp_talabat_ref AS
SELECT id::text AS customer_id
FROM public.partners
WHERE (trim(name_ar) ILIKE '%طلبات%'
   OR lower(trim(COALESCE(name_en, ''))) ILIKE '%talabat%')
  AND type::text IN ('customer', 'both')
ORDER BY created_at ASC
LIMIT 1;

-- 6. Update EXISTING products (match by SKU OR exact trimmed Arabic name)
--    Regular sale_price is preserved as-is! Only VIP price for طلبات is updated/merged.
WITH matched_products AS (
  SELECT DISTINCT ON (p.id)
    p.id,
    p.vip_client_ids,
    t.vip_price
  FROM public.products p
  JOIN tmp_waz_talabat t
    ON upper(trim(p.sku)) = upper(trim(t.sku))
    OR trim(p.name_ar) = trim(t.name_ar)
  ORDER BY p.id, (CASE WHEN upper(trim(p.sku)) = upper(trim(t.sku)) THEN 0 ELSE 1 END)
),
talabat_id AS (
  SELECT customer_id FROM tmp_talabat_ref LIMIT 1
)
UPDATE public.products p
SET
  vip_price = mp.vip_price,
  vip_client_ids = (
    SELECT COALESCE(jsonb_agg(elem), '[]'::jsonb)
    FROM (
      -- Keep all existing VIP entries EXCEPT old طلبات / talabat_customer_id entries
      SELECT elem
      FROM jsonb_array_elements_text(
        CASE WHEN jsonb_typeof(mp.vip_client_ids) = 'array' THEN mp.vip_client_ids ELSE '[]'::jsonb END
      ) AS elem
      WHERE lower(split_part(elem, '::', 1)) NOT IN (
        'طلبات',
        'talabat',
        COALESCE((SELECT lower(customer_id) FROM talabat_id), '__none__')
      )
      UNION ALL
      -- Add updated طلبات::<price> entry
      SELECT 'طلبات::' || trim(to_char(mp.vip_price, 'FM999999990.##'))
      UNION ALL
      -- Also add <talabat_uuid>::<price> when Talabat customer exists
      SELECT (SELECT customer_id FROM talabat_id) || '::' || trim(to_char(mp.vip_price, 'FM999999990.##'))
      WHERE EXISTS (SELECT 1 FROM talabat_id)
    ) AS merged(elem)
  ),
  updated_at = now()
FROM matched_products mp
WHERE p.id = mp.id;

-- 7. Insert MISSING products (neither SKU nor exact Arabic name exists yet)
WITH unit_ref AS (
  SELECT id FROM public.units
  WHERE trim(name_ar) = 'وحدة' OR upper(trim(code)) IN ('UNIT', 'PCS')
  LIMIT 1
),
talabat_id AS (
  SELECT customer_id FROM tmp_talabat_ref LIMIT 1
)
INSERT INTO public.products (
  sku, name_ar, name_en, category_id, unit_id,
  cost_price, sale_price, reorder_level,
  is_raw_material, is_active, show_on_pos, vat,
  product_group, vip_price, vip_client_ids
)
SELECT
  t.sku,
  t.name_ar,
  t.name_en,
  c.id,
  u.id,
  0.00,
  COALESCE(t.sale_price, t.vip_price),
  0.000,
  false,
  true,
  true,
  0.00,
  t.product_group,
  t.vip_price,
  CASE
    WHEN EXISTS (SELECT 1 FROM talabat_id) THEN jsonb_build_array(
      'طلبات::' || trim(to_char(t.vip_price, 'FM999999990.##')),
      (SELECT customer_id FROM talabat_id) || '::' || trim(to_char(t.vip_price, 'FM999999990.##'))
    )
    ELSE jsonb_build_array(
      'طلبات::' || trim(to_char(t.vip_price, 'FM999999990.##'))
    )
  END
FROM tmp_waz_talabat t
LEFT JOIN unit_ref u ON true
LEFT JOIN LATERAL (
  SELECT id FROM public.categories cat
  WHERE trim(cat.name_ar) = trim(t.category_ar)
  LIMIT 1
) c ON true
WHERE NOT EXISTS (
  SELECT 1 FROM public.products p
  WHERE upper(trim(p.sku)) = upper(trim(t.sku))
     OR trim(p.name_ar) = trim(t.name_ar)
);

COMMIT;

-- 8. Verification queries (run after COMMIT)
SELECT id, type, name_ar, name_en
FROM public.partners
WHERE trim(name_ar) ILIKE '%طلبات%'
   OR lower(trim(COALESCE(name_en, ''))) ILIKE '%talabat%';

SELECT count(*) AS total_products_with_talabat_vip
FROM public.products
WHERE vip_client_ids::text ILIKE '%طلبات%';

SELECT sku, name_ar, sale_price, vip_price, vip_client_ids
FROM public.products
WHERE upper(trim(sku)) LIKE 'WAZ-%'
ORDER BY sku
LIMIT 20;
