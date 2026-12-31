export type Bi = { ar: string; en: string };

export const kpis = {
  sales: 258400,
  salesDelta: 12,
  purchases: 96200,
  purchasesDelta: -4,
  netProfit: 162200,
  netProfitDelta: 18,
  cash: 1148000,
  cashDelta: 3,
  receivables: 612500,
  receivablesDelta: 8,
  payables: 331000,
  payablesDelta: -6,
  stockValue: 2045000,
  stockDelta: 1,
  operatingExpenses: 48500,
  operatingExpensesDelta: -2,
  invoices: 87,
  invoicesDelta: 9,
  customersServed: 63,
  customersServedDelta: 14,
  avgInvoice: 2970,
  avgInvoiceDelta: 5,
  factoryOutput: 1850,
  factoryOutputDelta: 7,
  activeBranches: 12,
  activeBranchesDelta: 0,
  staffPresent: 142,
  staffPresentTotal: 150,
  staffPresentDelta: 4,
  pendingApprovalsCount: 8,
  pendingApprovalsDelta: -3,
  satisfactionScore: 98,
  satisfactionDelta: 2,
};

export const salesTrend = [
  { day: { ar: "السبت", en: "Sat" }, sales: 182000, purchases: 74000 },
  { day: { ar: "الأحد", en: "Sun" }, sales: 205000, purchases: 61000 },
  { day: { ar: "الاثنين", en: "Mon" }, sales: 174000, purchases: 88000 },
  { day: { ar: "الثلاثاء", en: "Tue" }, sales: 231000, purchases: 70500 },
  { day: { ar: "الأربعاء", en: "Wed" }, sales: 219000, purchases: 92000 },
  { day: { ar: "الخميس", en: "Thu" }, sales: 230500, purchases: 81000 },
  { day: { ar: "الجمعة", en: "Fri" }, sales: 258400, purchases: 96200 },
];

export type InvoiceRow = {
  id: string;
  partnerId?: string;
  party: Bi;
  date: string;
  amount: number;
  balance: number;
  status: "paid" | "partial" | "overdue" | "draft";
};

export const invoices: InvoiceRow[] = [
  { id: "INV-10452", partnerId: "p-1", party: { ar: "فندق الماسة — توريد حلويات حفلات", en: "Al-Masa Hotel — Catering Order" }, date: "2026-09-07", amount: 36000, balance: 0, status: "paid" },
  { id: "INV-10451", partnerId: "p-2", party: { ar: "سلسلة مطاعم وكافيهات سيزار", en: "Cesar Restaurant & Cafe Chain" }, date: "2026-09-07", amount: 84500, balance: 24500, status: "partial" },
  { id: "INV-10450", partnerId: "p-4", party: { ar: "مؤسسة لوسيل لتنظيم المناسبات", en: "Lusail Events & Catering" }, date: "2026-09-06", amount: 19750, balance: 19750, status: "overdue" },
  { id: "INV-10449", partnerId: "p-9", party: { ar: "شركة الشرق للمؤتمرات والمعارض", en: "Sharq Conferences & Exhibitions" }, date: "2026-09-06", amount: 12400, balance: 0, status: "paid" },
  { id: "INV-10448", partnerId: "p-10", party: { ar: "المهندس محمود عبد الله — حفل خاص", en: "Mahmoud Abdullah — Private Event" }, date: "2026-09-05", amount: 5600, balance: 5600, status: "draft" },
  { id: "INV-10447", partnerId: "p-3", party: { ar: "نادي الجزيرة الرياضي — بوفيه حلويات", en: "Gezira Sporting Club — Desserts Buffet" }, date: "2026-09-05", amount: 141000, balance: 61000, status: "partial" },
];

export const purchaseOrders: InvoiceRow[] = [
  { id: "PO-2291", partnerId: "p-5", party: { ar: "شركة فيريرو مصر — توريد نوتيلا 15 كجم", en: "Ferrero Egypt — Nutella Tubs 15kg" }, date: "2026-09-07", amount: 45500, balance: 45500, status: "partial" },
  { id: "PO-2290", partnerId: "p-7", party: { ar: "مطاحن ومضارب الدلتا — أرز وسكر نقي", en: "Delta Mills — Premium Rice & Sugar" }, date: "2026-09-06", amount: 25500, balance: 0, status: "paid" },
  { id: "PO-2289", partnerId: "p-6", party: { ar: "مزارع دينا — حليب طازج وقشطة بلدي", en: "Dina Farms — Fresh Milk & Clotted Cream" }, date: "2026-09-05", amount: 18900, balance: 18900, status: "overdue" },
  { id: "PO-2288", partnerId: "p-8", party: { ar: "شركة الأهرام للكرتون وعبوات التغليف", en: "Al-Ahram Packaging & Containers" }, date: "2026-09-04", amount: 6300, balance: 0, status: "paid" },
];

export interface ProductItem {
  sku: string;
  name: { ar: string; en: string };
  category: { ar: string; en: string };
  qty: number;
  min: number;
  warehouse: { ar: string; en: string };
  price: number;
}

export const products: ProductItem[] = [
  // عشاق الرز
  { sku: "BRN-1001", name: { ar: "رز بلبن نوتيلا", en: "Rice Pudding Nutella" }, category: { ar: "عشاق الرز", en: "Rice Pudding" }, qty: 120, min: 30, warehouse: { ar: "فرع مصر الجديدة", en: "Heliopolis Branch" }, price: 50 },
  { sku: "BRN-1002", name: { ar: "رز بلبن مكسرات", en: "Rice Pudding Mixed Nuts" }, category: { ar: "عشاق الرز", en: "Rice Pudding" }, qty: 85, min: 25, warehouse: { ar: "المطبخ المركزي", en: "Central Kitchen" }, price: 55 },
  { sku: "BRN-1003", name: { ar: "رز بلبن لوتس", en: "Rice Pudding Lotus" }, category: { ar: "عشاق الرز", en: "Rice Pudding" }, qty: 95, min: 25, warehouse: { ar: "فرع المعادي", en: "Maadi Branch" }, price: 55 },
  { sku: "BRN-1004", name: { ar: "رز بلبن بستاشيو", en: "Rice Pudding Pistachio" }, category: { ar: "عشاق الرز", en: "Rice Pudding" }, qty: 60, min: 20, warehouse: { ar: "فرع التجمع", en: "Tagamoa Branch" }, price: 80 },
  { sku: "BRN-1005", name: { ar: "رز بلبن الوزير", en: "Rice Pudding Al-Wazeer" }, category: { ar: "عشاق الرز", en: "Rice Pudding" }, qty: 75, min: 25, warehouse: { ar: "فرع مصر الجديدة", en: "Heliopolis Branch" }, price: 80 },
  { sku: "BRN-1006", name: { ar: "رز بلبن ساده", en: "Plain Rice Pudding" }, category: { ar: "عشاق الرز", en: "Rice Pudding" }, qty: 180, min: 40, warehouse: { ar: "المطبخ المركزي", en: "Central Kitchen" }, price: 25 },

  // الفتة
  { sku: "BRN-1007", name: { ar: "فتة ميكس الوزير", en: "Fatta Mix Al-Wazeer" }, category: { ar: "الفتة", en: "Fatta" }, qty: 45, min: 15, warehouse: { ar: "فرع مصر الجديدة", en: "Heliopolis Branch" }, price: 90 },
  { sku: "BRN-1008", name: { ar: "فتة نوتيلا", en: "Fatta Nutella" }, category: { ar: "الفتة", en: "Fatta" }, qty: 50, min: 15, warehouse: { ar: "فرع المعادي", en: "Maadi Branch" }, price: 90 },
  { sku: "BRN-1009", name: { ar: "فتة مانجا", en: "Fatta Mango" }, category: { ar: "الفتة", en: "Fatta" }, qty: 38, min: 15, warehouse: { ar: "فرع التجمع", en: "Tagamoa Branch" }, price: 90 },
  { sku: "BRN-1010", name: { ar: "فتة بستاشيو", en: "Fatta Pistachio" }, category: { ar: "الفتة", en: "Fatta" }, qty: 8, min: 15, warehouse: { ar: "المطبخ المركزي", en: "Central Kitchen" }, price: 95 },

  // دنيا الدلع والملوخيتو
  { sku: "BRN-1011", name: { ar: "مدلعة مانجو", en: "Medala'a Mango" }, category: { ar: "دنيا الدلع", en: "Specialties" }, qty: 65, min: 20, warehouse: { ar: "فرع مصر الجديدة", en: "Heliopolis Branch" }, price: 75 },
  { sku: "BRN-1012", name: { ar: "مدلعة كراميل", en: "Medala'a Caramel" }, category: { ar: "دنيا الدلع", en: "Specialties" }, qty: 70, min: 20, warehouse: { ar: "المطبخ المركزي", en: "Central Kitchen" }, price: 65 },
  { sku: "BRN-1013", name: { ar: "ملوخيتو سلانكاتية وزير", en: "Molokhito Wazeer" }, category: { ar: "دنيا الدلع", en: "Specialties" }, qty: 6, min: 15, warehouse: { ar: "المطبخ المركزي", en: "Central Kitchen" }, price: 95 },
  { sku: "BRN-1014", name: { ar: "ملوخيتو نوتيلا", en: "Molokhito Nutella" }, category: { ar: "دنيا الدلع", en: "Specialties" }, qty: 42, min: 15, warehouse: { ar: "فرع المعادي", en: "Maadi Branch" }, price: 95 },

  // الطواجن
  { sku: "BRN-1015", name: { ar: "طاجن ام علي قشطة مكسرات", en: "Om Ali Cream & Nuts" }, category: { ar: "الطواجن", en: "Hot Tajins" }, qty: 90, min: 25, warehouse: { ar: "فرع مصر الجديدة", en: "Heliopolis Branch" }, price: 70 },
  { sku: "BRN-1016", name: { ar: "طاجن نوتيلا", en: "Tajin Nutella" }, category: { ar: "الطواجن", en: "Hot Tajins" }, qty: 70, min: 20, warehouse: { ar: "المطبخ المركزي", en: "Central Kitchen" }, price: 55 },

  // شاورما الوزير
  { sku: "BRN-1017", name: { ar: "شاورما نوتيلا", en: "Sweet Shawarma Nutella" }, category: { ar: "شاورما الوزير", en: "Sweet Shawarma" }, qty: 4, min: 12, warehouse: { ar: "فرع مصر الجديدة", en: "Heliopolis Branch" }, price: 115 },
  { sku: "BRN-1018", name: { ar: "شاورما ميكس", en: "Sweet Shawarma Mix" }, category: { ar: "شاورما الوزير", en: "Sweet Shawarma" }, qty: 20, min: 10, warehouse: { ar: "فرع المعادي", en: "Maadi Branch" }, price: 125 },
  { sku: "BRN-1019", name: { ar: "شاورما بستاشيو", en: "Sweet Shawarma Pistachio" }, category: { ar: "شاورما الوزير", en: "Sweet Shawarma" }, qty: 18, min: 10, warehouse: { ar: "فرع التجمع", en: "Tagamoa Branch" }, price: 130 },

  // كيك وتشييز
  { sku: "BRN-1020", name: { ar: "كيكة لندن كيندر", en: "London Cake Kinder" }, category: { ar: "كيك وتشييز", en: "Cakes & Sweets" }, qty: 30, min: 10, warehouse: { ar: "المطبخ المركزي", en: "Central Kitchen" }, price: 125 },
  { sku: "BRN-1021", name: { ar: "كيكة لندن نوتيلا", en: "London Cake Nutella" }, category: { ar: "كيك وتشييز", en: "Cakes & Sweets" }, qty: 28, min: 10, warehouse: { ar: "فرع المعادي", en: "Maadi Branch" }, price: 125 },
  { sku: "BRN-1022", name: { ar: "تشيز طاخ بستاشيو", en: "Cheesecake Takh Pistachio" }, category: { ar: "كيك وتشييز", en: "Cakes & Sweets" }, qty: 32, min: 10, warehouse: { ar: "فرع مصر الجديدة", en: "Heliopolis Branch" }, price: 95 },

  // كشري الحلو
  { sku: "BRN-1024", name: { ar: "كشري حلو سوبر لوكس", en: "Sweet Koshary Super Luxe" }, category: { ar: "كشري الحلو", en: "Sweet Koshary" }, qty: 64, min: 20, warehouse: { ar: "فرع مصر الجديدة", en: "Heliopolis Branch" }, price: 100 },
  { sku: "BRN-1025", name: { ar: "كشري حلو كيندر", en: "Sweet Koshary Kinder" }, category: { ar: "كشري الحلو", en: "Sweet Koshary" }, qty: 115, min: 30, warehouse: { ar: "المطبخ المركزي", en: "Central Kitchen" }, price: 80 },
  { sku: "BRN-1026", name: { ar: "كشري حلو بستاشيو", en: "Sweet Koshary Pistachio" }, category: { ar: "كشري الحلو", en: "Sweet Koshary" }, qty: 58, min: 20, warehouse: { ar: "فرع التجمع", en: "Tagamoa Branch" }, price: 95 },
  { sku: "BRN-1027", name: { ar: "كشري حلو نوتيلا", en: "Sweet Koshary Nutella" }, category: { ar: "كشري الحلو", en: "Sweet Koshary" }, qty: 88, min: 25, warehouse: { ar: "فرع المعادي", en: "Maadi Branch" }, price: 75 },
  { sku: "BRN-1028", name: { ar: "كشري حلو ميكس الوزير", en: "Sweet Koshary Mix Al-Wazeer" }, category: { ar: "كشري الحلو", en: "Sweet Koshary" }, qty: 70, min: 20, warehouse: { ar: "المطبخ المركزي", en: "Central Kitchen" }, price: 80 },

  // القشطوطة
  { sku: "BRN-1029", name: { ar: "قشطوطة بستاشيو", en: "Kashtouta Pistachio" }, category: { ar: "القشطوطة", en: "Kashtouta" }, qty: 85, min: 20, warehouse: { ar: "فرع مصر الجديدة", en: "Heliopolis Branch" }, price: 90 },
  { sku: "BRN-1030", name: { ar: "قشطوطة مصر الجديدة", en: "Kashtouta Masr El-Gedida" }, category: { ar: "القشطوطة", en: "Kashtouta" }, qty: 110, min: 25, warehouse: { ar: "المطبخ المركزي", en: "Central Kitchen" }, price: 85 },
  { sku: "BRN-1031", name: { ar: "قشطوطة نوتيلا", en: "Kashtouta Nutella" }, category: { ar: "القشطوطة", en: "Kashtouta" }, qty: 95, min: 20, warehouse: { ar: "فرع المعادي", en: "Maadi Branch" }, price: 80 },
  { sku: "BRN-1032", name: { ar: "قشطوطة مانجو", en: "Kashtouta Mango" }, category: { ar: "القشطوطة", en: "Kashtouta" }, qty: 92, min: 20, warehouse: { ar: "فرع التجمع", en: "Tagamoa Branch" }, price: 80 },
  { sku: "BRN-1033", name: { ar: "قشطوطة أرز باللبن نوتيلا", en: "Kashtouta Rice Pudding Nutella" }, category: { ar: "القشطوطة", en: "Kashtouta" }, qty: 74, min: 20, warehouse: { ar: "فرع مصر الجديدة", en: "Heliopolis Branch" }, price: 80 },
  { sku: "BRN-1034", name: { ar: "قشطوطة أرز باللبن بستاشيو", en: "Kashtouta Rice Pudding Pistachio" }, category: { ar: "القشطوطة", en: "Kashtouta" }, qty: 55, min: 15, warehouse: { ar: "المطبخ المركزي", en: "Central Kitchen" }, price: 95 },
];

export const partners = [
  { code: "C-1042", name: { ar: "فندق الماسة", en: "Al-Masa Hotel" }, type: "customer" as const, phone: "+20 100 741 9344", balance: 24500 },
  { code: "C-1043", name: { ar: "مطاعم وكافيهات سيزار", en: "Cesar Restaurants" }, type: "customer" as const, phone: "+20 122 555 8100", balance: 0 },
  { code: "C-1044", name: { ar: "نادي الجزيرة الرياضي", en: "Gezira Sporting Club" }, type: "customer" as const, phone: "+20 111 903 4477", balance: 61000 },
  { code: "S-2011", name: { ar: "شركة فيريرو مصر (نوتيلا)", en: "Ferrero Egypt (Nutella)" }, type: "supplier" as const, balance: 45500, phone: "+20 155 220 7788" },
  { code: "S-2012", name: { ar: "مزارع دينا للألبان", en: "Dina Farms Dairy" }, type: "supplier" as const, balance: 18900, phone: "+20 100 664 2211" },
];

export interface JournalEntry {
  id: string;
  date: string;
  account: { ar: string; en: string };
  accountCode?: string;
  debit: number;
  credit: number;
  reference?: string;
  memo?: { ar: string; en: string };
  branchId?: string;
  branchName?: { ar: string; en: string };
  status?: "posted" | "approved" | "draft";
}

export const journal: JournalEntry[] = [
  // 1. POS Daily Shift Closing — Korba Branch
  {
    id: "JV-2026-0901",
    date: "2026-10-01",
    reference: "POS-KORBA-101",
    memo: { ar: "إقفال مبيعات وردية الكاشير الصباحية — فرع الكوربة (نقدية + فيزا + إنستاباي)", en: "Daily POS Shift Closing — Korba Branch (Cash, Card, InstaPay)" },
    branchId: "korba",
    branchName: { ar: "فرع الكوربة — مصر الجديدة", en: "Korba — Heliopolis" },
    accountCode: "111901",
    account: { ar: "درج كاشير POS 1 — فرع الكوربة", en: "Drawer POS 1 — Korba" },
    debit: 12450,
    credit: 0,
    status: "posted",
  },
  {
    id: "JV-2026-0901",
    date: "2026-10-01",
    reference: "POS-KORBA-101",
    memo: { ar: "إقفال مبيعات وردية الكاشير الصباحية — فرع الكوربة (نقدية + فيزا + إنستاباي)", en: "Daily POS Shift Closing — Korba Branch (Cash, Card, InstaPay)" },
    branchId: "korba",
    branchName: { ar: "فرع الكوربة — مصر الجديدة", en: "Korba — Heliopolis" },
    accountCode: "1125",
    account: { ar: "وسيط شبكات وبطاقات الدفع POS Card Clearing", en: "POS Card Terminals Clearing" },
    debit: 8200,
    credit: 0,
    status: "posted",
  },
  {
    id: "JV-2026-0901",
    date: "2026-10-01",
    reference: "POS-KORBA-101",
    memo: { ar: "إقفال مبيعات وردية الكاشير الصباحية — فرع الكوربة (نقدية + فيزا + إنستاباي)", en: "Daily POS Shift Closing — Korba Branch (Cash, Card, InstaPay)" },
    branchId: "korba",
    branchName: { ar: "فرع الكوربة — مصر الجديدة", en: "Korba — Heliopolis" },
    accountCode: "1128",
    account: { ar: "وسيط محفظة إنستاباي والمحافظ الرقمية", en: "InstaPay & Digital Wallets" },
    debit: 3150,
    credit: 0,
    status: "posted",
  },
  {
    id: "JV-2026-0901",
    date: "2026-10-01",
    reference: "POS-KORBA-101",
    memo: { ar: "إقفال مبيعات وردية الكاشير الصباحية — فرع الكوربة (نقدية + فيزا + إنستاباي)", en: "Daily POS Shift Closing — Korba Branch (Cash, Card, InstaPay)" },
    branchId: "korba",
    branchName: { ar: "فرع الكوربة — مصر الجديدة", en: "Korba — Heliopolis" },
    accountCode: "4111",
    account: { ar: "إيرادات مبيعات فرع الكوربة — مصر الجديدة", en: "Sales — Korba Branch" },
    debit: 0,
    credit: 20877.19,
    status: "posted",
  },
  {
    id: "JV-2026-0901",
    date: "2026-10-01",
    reference: "POS-KORBA-101",
    memo: { ar: "إقفال مبيعات وردية الكاشير الصباحية — فرع الكوربة (نقدية + فيزا + إنستاباي)", en: "Daily POS Shift Closing — Korba Branch (Cash, Card, InstaPay)" },
    branchId: "korba",
    branchName: { ar: "فرع الكوربة — مصر الجديدة", en: "Korba — Heliopolis" },
    accountCode: "2120",
    account: { ar: "ضريبة القيمة المضافة المستحقة (14%)", en: "VAT Payable (14%)" },
    debit: 0,
    credit: 2922.81,
    status: "posted",
  },

  // 2. POS Daily Shift Closing — Maadi Branch
  {
    id: "JV-2026-0902",
    date: "2026-10-01",
    reference: "POS-MAADI-089",
    memo: { ar: "إقفال مبيعات وردية الكاشير المسائية — فرع المعادي — شارع النصر", en: "Daily POS Shift Closing — Maadi Branch" },
    branchId: "maadi",
    branchName: { ar: "فرع المعادي — شارع النصر", en: "Maadi — Al-Nasr St." },
    accountCode: "111903",
    account: { ar: "درج كاشير POS 1 — فرع المعادي", en: "Drawer POS 1 — Maadi" },
    debit: 9800,
    credit: 0,
    status: "posted",
  },
  {
    id: "JV-2026-0902",
    date: "2026-10-01",
    reference: "POS-MAADI-089",
    memo: { ar: "إقفال مبيعات وردية الكاشير المسائية — فرع المعادي — شارع النصر", en: "Daily POS Shift Closing — Maadi Branch" },
    branchId: "maadi",
    branchName: { ar: "فرع المعادي — شارع النصر", en: "Maadi — Al-Nasr St." },
    accountCode: "1125",
    account: { ar: "وسيط شبكات وبطاقات الدفع POS Card Clearing", en: "POS Card Terminals Clearing" },
    debit: 6400,
    credit: 0,
    status: "posted",
  },
  {
    id: "JV-2026-0902",
    date: "2026-10-01",
    reference: "POS-MAADI-089",
    memo: { ar: "إقفال مبيعات وردية الكاشير المسائية — فرع المعادي — شارع النصر", en: "Daily POS Shift Closing — Maadi Branch" },
    branchId: "maadi",
    branchName: { ar: "فرع المعادي — شارع النصر", en: "Maadi — Al-Nasr St." },
    accountCode: "4112",
    account: { ar: "إيرادات مبيعات فرع المعادي — شارع النصر", en: "Sales — Maadi Branch" },
    debit: 0,
    credit: 14210.53,
    status: "posted",
  },
  {
    id: "JV-2026-0902",
    date: "2026-10-01",
    reference: "POS-MAADI-089",
    memo: { ar: "إقفال مبيعات وردية الكاشير المسائية — فرع المعادي — شارع النصر", en: "Daily POS Shift Closing — Maadi Branch" },
    branchId: "maadi",
    branchName: { ar: "فرع المعادي — شارع النصر", en: "Maadi — Al-Nasr St." },
    accountCode: "2120",
    account: { ar: "ضريبة القيمة المضافة المستحقة (14%)", en: "VAT Payable (14%)" },
    debit: 0,
    credit: 1989.47,
    status: "posted",
  },

  // 3. Cash Drop from Drawer to Branch Safe — Korba
  {
    id: "JV-2026-0903",
    date: "2026-09-30",
    reference: "DROP-KORBA-41",
    memo: { ar: "توريد نقدية مبيعات فرع الكوربة من درج الكاشير إلى خزينة الفرع", en: "Cash Drop from Korba POS Drawer to Branch Safe" },
    branchId: "korba",
    branchName: { ar: "فرع الكوربة — مصر الجديدة", en: "Korba — Heliopolis" },
    accountCode: "1114",
    account: { ar: "خزينة فرع الكوربة — مصر الجديدة", en: "Branch Safe — Korba" },
    debit: 25000,
    credit: 0,
    status: "posted",
  },
  {
    id: "JV-2026-0903",
    date: "2026-09-30",
    reference: "DROP-KORBA-41",
    memo: { ar: "توريد نقدية مبيعات فرع الكوربة من درج الكاشير إلى خزينة الفرع", en: "Cash Drop from Korba POS Drawer to Branch Safe" },
    branchId: "korba",
    branchName: { ar: "فرع الكوربة — مصر الجديدة", en: "Korba — Heliopolis" },
    accountCode: "111901",
    account: { ar: "درج كاشير POS 1 — فرع الكوربة", en: "Drawer POS 1 — Korba" },
    debit: 0,
    credit: 25000,
    status: "posted",
  },

  // 4. Branch Safes Deposit to CIB Bank Account
  {
    id: "JV-2026-0904",
    date: "2026-09-30",
    reference: "CIB-DEP-099",
    memo: { ar: "إيداع حصيلة الخزائن النقدية لفروع الكوربة والمعادي في البنك التجاري الدولي CIB", en: "Cash Deposit from Korba and Maadi Safes to CIB Bank" },
    branchId: "hq",
    branchName: { ar: "الإدارة العامة — الخزينة المركزية", en: "Executive HQ Safe" },
    accountCode: "1112",
    account: { ar: "حساب البنك التجاري الدولي (CIB)", en: "CIB Bank Account" },
    debit: 50000,
    credit: 0,
    status: "posted",
  },
  {
    id: "JV-2026-0904",
    date: "2026-09-30",
    reference: "CIB-DEP-099",
    memo: { ar: "إيداع حصيلة الخزائن النقدية لفروع الكوربة والمعادي في البنك التجاري الدولي CIB", en: "Cash Deposit from Korba and Maadi Safes to CIB Bank" },
    branchId: "korba",
    branchName: { ar: "فرع الكوربة — مصر الجديدة", en: "Korba — Heliopolis" },
    accountCode: "1114",
    account: { ar: "خزينة فرع الكوربة — مصر الجديدة", en: "Branch Safe — Korba" },
    debit: 0,
    credit: 30000,
    status: "posted",
  },
  {
    id: "JV-2026-0904",
    date: "2026-09-30",
    reference: "CIB-DEP-099",
    memo: { ar: "إيداع حصيلة الخزائن النقدية لفروع الكوربة والمعادي في البنك التجاري الدولي CIB", en: "Cash Deposit from Korba and Maadi Safes to CIB Bank" },
    branchId: "maadi",
    branchName: { ar: "فرع المعادي — شارع النصر", en: "Maadi — Al-Nasr St." },
    accountCode: "1115",
    account: { ar: "خزينة فرع المعادي — شارع النصر", en: "Branch Safe — Maadi" },
    debit: 0,
    credit: 20000,
    status: "posted",
  },

  // 5. Talabat Delivery Platform Settlement
  {
    id: "JV-2026-0905",
    date: "2026-09-29",
    reference: "TALABAT-ST-99",
    memo: { ar: "تسوية مستحقات وعمولات مبيعات تطبيق طلبات عبر المطبخ المركزي", en: "Talabat Delivery Sales & Commission Settlement" },
    branchId: "kitchen",
    branchName: { ar: "المطبخ المركزي — طلبات التوصيل", en: "Central Kitchen Delivery Hub" },
    accountCode: "1112",
    account: { ar: "حساب البنك التجاري الدولي (CIB)", en: "CIB Bank Account" },
    debit: 28800,
    credit: 0,
    status: "posted",
  },
  {
    id: "JV-2026-0905",
    date: "2026-09-29",
    reference: "TALABAT-ST-99",
    memo: { ar: "تسوية مستحقات وعمولات مبيعات تطبيق طلبات عبر المطبخ المركزي", en: "Talabat Delivery Sales & Commission Settlement" },
    branchId: "kitchen",
    branchName: { ar: "المطبخ المركزي — طلبات التوصيل", en: "Central Kitchen Delivery Hub" },
    accountCode: "5241",
    account: { ar: "عمولات منصات وتطبيقات التوصيل (18% - 22%)", en: "Delivery Apps Commissions" },
    debit: 7200,
    credit: 0,
    status: "posted",
  },
  {
    id: "JV-2026-0905",
    date: "2026-09-29",
    reference: "TALABAT-ST-99",
    memo: { ar: "تسوية مستحقات وعمولات مبيعات تطبيق طلبات عبر المطبخ المركزي", en: "Talabat Delivery Sales & Commission Settlement" },
    branchId: "kitchen",
    branchName: { ar: "المطبخ المركزي — طلبات التوصيل", en: "Central Kitchen Delivery Hub" },
    accountCode: "1126",
    account: { ar: "مستحقات تطبيق طلبات (Talabat App)", en: "Talabat App Receivables" },
    debit: 0,
    credit: 36000,
    status: "posted",
  },

  // 6. Supplier Purchase on Credit — Ferrero Nutella
  {
    id: "JV-2026-0906",
    date: "2026-09-28",
    reference: "PO-FERRERO-33",
    memo: { ar: "شراء شيكولاتة نوتيلا ومستلزمات تصنيع حلويات بالآجل — شركة فيريرو مصر", en: "Nutella & Raw Materials Purchase on Credit — Ferrero Egypt" },
    branchId: "kitchen",
    branchName: { ar: "المطبخ المركزي — طلبات التوصيل", en: "Central Kitchen Delivery Hub" },
    accountCode: "1131",
    account: { ar: "مخزون بضاعة بغرض البيع", en: "Finished Goods Inventory" },
    debit: 40000,
    credit: 0,
    status: "posted",
  },
  {
    id: "JV-2026-0906",
    date: "2026-09-28",
    reference: "PO-FERRERO-33",
    memo: { ar: "شراء شيكولاتة نوتيلا ومستلزمات تصنيع حلويات بالآجل — شركة فيريرو مصر", en: "Nutella & Raw Materials Purchase on Credit — Ferrero Egypt" },
    branchId: "kitchen",
    branchName: { ar: "المطبخ المركزي — طلبات التوصيل", en: "Central Kitchen Delivery Hub" },
    accountCode: "1140",
    account: { ar: "أرصدة مدينة ومصروفات مدفوعة مقدماً (ضريبة مدخلات)", en: "Prepaid Expenses & Other Receivables" },
    debit: 5600,
    credit: 0,
    status: "posted",
  },
  {
    id: "JV-2026-0906",
    date: "2026-09-28",
    reference: "PO-FERRERO-33",
    memo: { ar: "شراء شيكولاتة نوتيلا ومستلزمات تصنيع حلويات بالآجل — شركة فيريرو مصر", en: "Nutella & Raw Materials Purchase on Credit — Ferrero Egypt" },
    branchId: "kitchen",
    branchName: { ar: "المطبخ المركزي — طلبات التوصيل", en: "Central Kitchen Delivery Hub" },
    accountCode: "2111",
    account: { ar: "الموردون التجاريون — شركة فيريرو مصر", en: "Trade Payables — Ferrero Egypt" },
    debit: 0,
    credit: 45600,
    status: "posted",
  },

  // 7. Opening Float for Cashier Drawers
  {
    id: "JV-2026-0907",
    date: "2026-09-27",
    reference: "FLOAT-ALL-01",
    memo: { ar: "صرف عهدة افتتاحية نقدية لأدراج الكاشير بفروع المعادي والتجمع والإسكندرية", en: "Opening Cash Float for Branch POS Drawers" },
    branchId: "hq",
    branchName: { ar: "الإدارة العامة — الخزينة المركزية", en: "Executive HQ Safe" },
    accountCode: "111903",
    account: { ar: "درج كاشير POS 1 — فرع المعادي", en: "Drawer POS 1 — Maadi" },
    debit: 3000,
    credit: 0,
    status: "posted",
  },
  {
    id: "JV-2026-0907",
    date: "2026-09-27",
    reference: "FLOAT-ALL-01",
    memo: { ar: "صرف عهدة افتتاحية نقدية لأدراج الكاشير بفروع المعادي والتجمع والإسكندرية", en: "Opening Cash Float for Branch POS Drawers" },
    branchId: "hq",
    branchName: { ar: "الإدارة العامة — الخزينة المركزية", en: "Executive HQ Safe" },
    accountCode: "111904",
    account: { ar: "درج كاشير POS 1 — فرع التجمع الخامس", en: "Drawer POS 1 — New Cairo" },
    debit: 3000,
    credit: 0,
    status: "posted",
  },
  {
    id: "JV-2026-0907",
    date: "2026-09-27",
    reference: "FLOAT-ALL-01",
    memo: { ar: "صرف عهدة افتتاحية نقدية لأدراج الكاشير بفروع المعادي والتجمع والإسكندرية", en: "Opening Cash Float for Branch POS Drawers" },
    branchId: "hq",
    branchName: { ar: "الإدارة العامة — الخزينة المركزية", en: "Executive HQ Safe" },
    accountCode: "111906",
    account: { ar: "درج كاشير POS 1 — فرع الإسكندرية", en: "Drawer POS 1 — Alexandria" },
    debit: 3000,
    credit: 0,
    status: "posted",
  },
  {
    id: "JV-2026-0907",
    date: "2026-09-27",
    reference: "FLOAT-ALL-01",
    memo: { ar: "صرف عهدة افتتاحية نقدية لأدراج الكاشير بفروع المعادي والتجمع والإسكندرية", en: "Opening Cash Float for Branch POS Drawers" },
    branchId: "hq",
    branchName: { ar: "الإدارة العامة — الخزينة المركزية", en: "Executive HQ Safe" },
    accountCode: "1111",
    account: { ar: "الخزينة النقدية الرئيسية", en: "Main Cash Safe" },
    debit: 0,
    credit: 9000,
    status: "posted",
  },

  // 8. POS Shift Closing — New Cairo 90th St.
  {
    id: "JV-2026-0908",
    date: "2026-09-26",
    reference: "POS-TAG-201",
    memo: { ar: "إقفال مبيعات وردية المساء — فرع التجمع الخامس (شارع التسعين)", en: "Evening POS Shift Closing — New Cairo 90th St." },
    branchId: "tagamoa",
    branchName: { ar: "فرع التجمع الخامس — التسعين", en: "New Cairo — 90th St." },
    accountCode: "111904",
    account: { ar: "درج كاشير POS 1 — فرع التجمع الخامس", en: "Drawer POS 1 — New Cairo" },
    debit: 11200,
    credit: 0,
    status: "posted",
  },
  {
    id: "JV-2026-0908",
    date: "2026-09-26",
    reference: "POS-TAG-201",
    memo: { ar: "إقفال مبيعات وردية المساء — فرع التجمع الخامس (شارع التسعين)", en: "Evening POS Shift Closing — New Cairo 90th St." },
    branchId: "tagamoa",
    branchName: { ar: "فرع التجمع الخامس — التسعين", en: "New Cairo — 90th St." },
    accountCode: "1125",
    account: { ar: "وسيط شبكات وبطاقات الدفع POS Card Clearing", en: "POS Card Terminals Clearing" },
    debit: 7800,
    credit: 0,
    status: "posted",
  },
  {
    id: "JV-2026-0908",
    date: "2026-09-26",
    reference: "POS-TAG-201",
    memo: { ar: "إقفال مبيعات وردية المساء — فرع التجمع الخامس (شارع التسعين)", en: "Evening POS Shift Closing — New Cairo 90th St." },
    branchId: "tagamoa",
    branchName: { ar: "فرع التجمع الخامس — التسعين", en: "New Cairo — 90th St." },
    accountCode: "4113",
    account: { ar: "إيرادات مبيعات فرع التجمع الخامس — التسعين", en: "Sales — New Cairo Branch" },
    debit: 0,
    credit: 16666.67,
    status: "posted",
  },
  {
    id: "JV-2026-0908",
    date: "2026-09-26",
    reference: "POS-TAG-201",
    memo: { ar: "إقفال مبيعات وردية المساء — فرع التجمع الخامس (شارع التسعين)", en: "Evening POS Shift Closing — New Cairo 90th St." },
    branchId: "tagamoa",
    branchName: { ar: "فرع التجمع الخامس — التسعين", en: "New Cairo — 90th St." },
    accountCode: "2120",
    account: { ar: "ضريبة القيمة المضافة المستحقة (14%)", en: "VAT Payable (14%)" },
    debit: 0,
    credit: 2333.33,
    status: "posted",
  },

  // 9. Raw Materials Issued to Production — Central Pastry Kitchen
  {
    id: "JV-2026-0909",
    date: "2026-09-25",
    reference: "MAT-ISSUE-14",
    memo: { ar: "صرف خامات حلويات شرقية وغربية لتشغيل خطوط الإنتاج بالمطبخ المركزي", en: "Raw Materials Issued to Production — Central Pastry Kitchen" },
    branchId: "kitchen",
    branchName: { ar: "المطبخ المركزي — طلبات التوصيل", en: "Central Kitchen Delivery Hub" },
    accountCode: "5100",
    account: { ar: "تكلفة البضاعة المباعة (COGS)", en: "Cost of Goods Sold" },
    debit: 35000,
    credit: 0,
    status: "posted",
  },
  {
    id: "JV-2026-0909",
    date: "2026-09-25",
    reference: "MAT-ISSUE-14",
    memo: { ar: "صرف خامات حلويات شرقية وغربية لتشغيل خطوط الإنتاج بالمطبخ المركزي", en: "Raw Materials Issued to Production — Central Pastry Kitchen" },
    branchId: "kitchen",
    branchName: { ar: "المطبخ المركزي — طلبات التوصيل", en: "Central Kitchen Delivery Hub" },
    accountCode: "1131",
    account: { ar: "مخزون بضاعة بغرض البيع", en: "Finished Goods Inventory" },
    debit: 0,
    credit: 35000,
    status: "posted",
  },

  // 10. Staff & POS Cashiers Payroll
  {
    id: "JV-2026-0910",
    date: "2026-09-24",
    reference: "PAY-SEP-26",
    memo: { ar: "صرف رواتب وبدلات طاقم الكاشيرات وتشغيل الفروع لشهر سبتمبر", en: "Staff & POS Cashiers Payroll for September" },
    branchId: "hq",
    branchName: { ar: "الإدارة العامة — الخزينة المركزية", en: "Executive HQ Safe" },
    accountCode: "5210",
    account: { ar: "رواتب ومستحقات العاملين", en: "Salaries & Employee Benefits" },
    debit: 65000,
    credit: 0,
    status: "posted",
  },
  {
    id: "JV-2026-0910",
    date: "2026-09-24",
    reference: "PAY-SEP-26",
    memo: { ar: "صرف رواتب وبدلات طاقم الكاشيرات وتشغيل الفروع لشهر سبتمبر", en: "Staff & POS Cashiers Payroll for September" },
    branchId: "hq",
    branchName: { ar: "الإدارة العامة — الخزينة المركزية", en: "Executive HQ Safe" },
    accountCode: "1112",
    account: { ar: "حساب البنك التجاري الدولي (CIB)", en: "CIB Bank Account" },
    debit: 0,
    credit: 58500,
    status: "posted",
  },
  {
    id: "JV-2026-0910",
    date: "2026-09-24",
    reference: "PAY-SEP-26",
    memo: { ar: "صرف رواتب وبدلات طاقم الكاشيرات وتشغيل الفروع لشهر سبتمبر", en: "Staff & POS Cashiers Payroll for September" },
    branchId: "hq",
    branchName: { ar: "الإدارة العامة — الخزينة المركزية", en: "Executive HQ Safe" },
    accountCode: "2130",
    account: { ar: "مستحقات ومصروفات تشغيل مستحقة (تأمينات وضريبة كسب عمل)", en: "Accrued Expenses & Payroll" },
    debit: 0,
    credit: 6500,
    status: "posted",
  },
];

export const trialBalance = [
  { account: { ar: "1110 النقدية بالبنوك والخزينة المركزية", en: "1110 Cash & Central Banks" }, debit: 1148000, credit: 0 },
  { account: { ar: "1114-1118 خزائن الفروع النقدية (الكوربة، المعادي، التجمع...)", en: "1114-1118 Branch Cash Safes" }, debit: 242500, credit: 0 },
  { account: { ar: "1119 عهد وأدراج نقاط البيع (POS Cashiers Floats)", en: "1119 POS Cashiers Drawers" }, debit: 21500, credit: 0 },
  { account: { ar: "1121-1122 العملاء وأوراق القبض التجاريين", en: "1121-1122 Trade Receivables & Notes" }, debit: 612500, credit: 0 },
  { account: { ar: "1125-1128 وسطاء دفع الشبكات ومنصات التوصيل (طلبات / وفرها / فيزا)", en: "1125-1128 Payment Gateways & Aggregators" }, debit: 177100, credit: 0 },
  { account: { ar: "1130 المخزون السلعي (خامات ومنتجات تامة)", en: "1130 Merchandise & Raw Inventory" }, debit: 2045000, credit: 0 },
  { account: { ar: "1140 الأرصدة المدينة وضريبة المدخلات", en: "1140 Prepaid Expenses & Input VAT" }, debit: 45600, credit: 0 },
  { account: { ar: "1200 الأصول الثابتة وتجهيزات الفروع (صافي)", en: "1200 Fixed Assets & Branch Fitouts (Net)" }, debit: 315000, credit: 0 },
  { account: { ar: "2110 الموردون التجاريون وأوراق الدفع", en: "2110 Trade Payables & Notes" }, debit: 0, credit: 376600 },
  { account: { ar: "2120 ضريبة القيمة المضافة المستحقة (14%)", en: "2120 VAT Payable (14%)" }, debit: 0, credit: 121245.61 },
  { account: { ar: "2130 مستحقات التأمينات والرواتب التشغيلية", en: "2130 Accrued Expenses & Payroll" }, debit: 0, credit: 105000 },
  { account: { ar: "3100 رأس المال المدفوع", en: "3100 Paid-in Capital" }, debit: 0, credit: 2100000 },
  { account: { ar: "3200 الأرباح المحتجزة والمرحلة", en: "3200 Retained Earnings" }, debit: 0, credit: 756500 },
  { account: { ar: "4110 إيرادات مبيعات فروع التجزئة ونقاط البيع", en: "4110 Retail POS Branches Sales" }, debit: 0, credit: 2955000 },
  { account: { ar: "4120 إيرادات مبيعات منصات وتطبيقات التوصيل", en: "4120 Delivery Platforms Sales" }, debit: 0, credit: 224500 },
  { account: { ar: "4200 إيرادات وعوائد تشغيلية أخرى", en: "4200 Other Operating Revenue" }, debit: 0, credit: 48000 },
  { account: { ar: "5100 تكلفة البضاعة المباعة (COGS)", en: "5100 Cost of Goods Sold" }, debit: 1806000, credit: 0 },
  { account: { ar: "5210 رواتب وبدلات العاملين والكاشيرات", en: "5210 Salaries & Staff Benefits" }, debit: 340000, credit: 0 },
  { account: { ar: "5240 مصروفات وعمولات تشغيل الفروع وتطبيقات التوصيل", en: "5240 Branch Ops & Delivery Commissions" }, debit: 275600, credit: 0 },
  { account: { ar: "5220-5230 إيجار مقرات ومرافق وتسويق", en: "5220-5230 Rent, Utilities & Marketing" }, debit: 188000, credit: 0 },
];

export type AccountType = "asset" | "liability" | "equity" | "revenue" | "expense";
export type NormalBalance = "debit" | "credit";

export interface AccountItem {
  code: string;
  name: { ar: string; en: string };
  type: AccountType;
  normalBalance: NormalBalance;
  balance: number;
  parentId?: string | undefined;
  level: number;
  isParent?: boolean | undefined;
  status: "active" | "inactive";
  description?: { ar: string; en: string } | undefined;
}

export const chartOfAccounts: AccountItem[] = [
  // 1000 Assets
  {
    code: "1000",
    name: { ar: "الأصول", en: "Assets" },
    type: "asset",
    normalBalance: "debit",
    balance: 4160500,
    level: 1,
    isParent: true,
    status: "active",
  },
  {
    code: "1100",
    name: { ar: "الأصول المتداولة", en: "Current Assets" },
    type: "asset",
    normalBalance: "debit",
    balance: 3845500,
    parentId: "1000",
    level: 2,
    isParent: true,
    status: "active",
  },
  {
    code: "1110",
    name: { ar: "النقدية وما في حكمها", en: "Cash & Cash Equivalents" },
    type: "asset",
    normalBalance: "debit",
    balance: 1148000,
    parentId: "1100",
    level: 3,
    isParent: true,
    status: "active",
  },
  {
    code: "1111",
    name: { ar: "الخزينة النقدية الرئيسية", en: "Main Cash Safe" },
    type: "asset",
    normalBalance: "debit",
    balance: 148000,
    parentId: "1110",
    level: 4,
    status: "active",
  },
  {
    code: "1112",
    name: { ar: "حساب البنك التجاري الدولي (CIB)", en: "CIB Bank Account" },
    type: "asset",
    normalBalance: "debit",
    balance: 750000,
    parentId: "1110",
    level: 4,
    status: "active",
  },
  {
    code: "1113",
    name: { ar: "حساب البنك الأهلي المصري (NBE)", en: "NBE Bank Account" },
    type: "asset",
    normalBalance: "debit",
    balance: 250000,
    parentId: "1110",
    level: 4,
    status: "active",
  },
  {
    code: "1114",
    name: { ar: "خزينة فرع الكوربة — مصر الجديدة", en: "Branch Safe — Korba" },
    type: "asset",
    normalBalance: "debit",
    balance: 65400,
    parentId: "1110",
    level: 4,
    status: "active",
  },
  {
    code: "1115",
    name: { ar: "خزينة فرع المعادي — شارع النصر", en: "Branch Safe — Maadi" },
    type: "asset",
    normalBalance: "debit",
    balance: 52800,
    parentId: "1110",
    level: 4,
    status: "active",
  },
  {
    code: "1116",
    name: { ar: "خزينة فرع التجمع الخامس — التسعين", en: "Branch Safe — New Cairo" },
    type: "asset",
    normalBalance: "debit",
    balance: 48200,
    parentId: "1110",
    level: 4,
    status: "active",
  },
  {
    code: "1117",
    name: { ar: "خزينة فرع الساحل الشمالي — مارينا", en: "Branch Safe — North Coast" },
    type: "asset",
    normalBalance: "debit",
    balance: 34500,
    parentId: "1110",
    level: 4,
    status: "active",
  },
  {
    code: "1118",
    name: { ar: "خزينة فرع الإسكندرية — سموحة", en: "Branch Safe — Alexandria" },
    type: "asset",
    normalBalance: "debit",
    balance: 41600,
    parentId: "1110",
    level: 4,
    status: "active",
  },
  {
    code: "1119",
    name: { ar: "عهد أدراج الكاشير ونقاط البيع (POS)", en: "POS Cashier Drawers & Floats" },
    type: "asset",
    normalBalance: "debit",
    balance: 21500,
    parentId: "1110",
    level: 4,
    isParent: true,
    status: "active",
  },
  {
    code: "111901",
    name: { ar: "درج كاشير POS 1 — فرع الكوربة", en: "Drawer POS 1 — Korba" },
    type: "asset",
    normalBalance: "debit",
    balance: 4500,
    parentId: "1119",
    level: 5,
    status: "active",
  },
  {
    code: "111902",
    name: { ar: "درج كاشير POS 2 — فرع الكوربة", en: "Drawer POS 2 — Korba" },
    type: "asset",
    normalBalance: "debit",
    balance: 3200,
    parentId: "1119",
    level: 5,
    status: "active",
  },
  {
    code: "111903",
    name: { ar: "درج كاشير POS 1 — فرع المعادي", en: "Drawer POS 1 — Maadi" },
    type: "asset",
    normalBalance: "debit",
    balance: 3800,
    parentId: "1119",
    level: 5,
    status: "active",
  },
  {
    code: "111904",
    name: { ar: "درج كاشير POS 1 — فرع التجمع الخامس", en: "Drawer POS 1 — New Cairo" },
    type: "asset",
    normalBalance: "debit",
    balance: 4100,
    parentId: "1119",
    level: 5,
    status: "active",
  },
  {
    code: "111905",
    name: { ar: "درج كاشير POS 1 — فرع الساحل الشمالي", en: "Drawer POS 1 — North Coast" },
    type: "asset",
    normalBalance: "debit",
    balance: 2500,
    parentId: "1119",
    level: 5,
    status: "active",
  },
  {
    code: "111906",
    name: { ar: "درج كاشير POS 1 — فرع الإسكندرية", en: "Drawer POS 1 — Alexandria" },
    type: "asset",
    normalBalance: "debit",
    balance: 3400,
    parentId: "1119",
    level: 5,
    status: "active",
  },
  {
    code: "1120",
    name: { ar: "العملاء وأوراق القبض", en: "Receivables & Notes" },
    type: "asset",
    normalBalance: "debit",
    balance: 612500,
    parentId: "1100",
    level: 3,
    isParent: true,
    status: "active",
  },
  {
    code: "1121",
    name: { ar: "العملاء التجاريون", en: "Trade Receivables" },
    type: "asset",
    normalBalance: "debit",
    balance: 588000,
    parentId: "1120",
    level: 4,
    status: "active",
  },
  {
    code: "1122",
    name: { ar: "أوراق القبض", en: "Notes Receivable" },
    type: "asset",
    normalBalance: "debit",
    balance: 24500,
    parentId: "1120",
    level: 4,
    status: "active",
  },
  {
    code: "1125",
    name: { ar: "وسيط شبكات وبطاقات الدفع POS Card Clearing", en: "POS Card Terminals Clearing" },
    type: "asset",
    normalBalance: "debit",
    balance: 86500,
    parentId: "1120",
    level: 4,
    status: "active",
  },
  {
    code: "1126",
    name: { ar: "مستحقات تطبيق طلبات (Talabat App)", en: "Talabat App Receivables" },
    type: "asset",
    normalBalance: "debit",
    balance: 42300,
    parentId: "1120",
    level: 4,
    status: "active",
  },
  {
    code: "1127",
    name: { ar: "مستحقات قسائم وفرها (Waffarha Deals)", en: "Waffarha Deals Receivables" },
    type: "asset",
    normalBalance: "debit",
    balance: 18900,
    parentId: "1120",
    level: 4,
    status: "active",
  },
  {
    code: "1128",
    name: { ar: "وسيط محفظة إنستاباي والمحافظ الرقمية", en: "InstaPay & Digital Wallets" },
    type: "asset",
    normalBalance: "debit",
    balance: 29400,
    parentId: "1120",
    level: 4,
    status: "active",
  },
  {
    code: "1130",
    name: { ar: "المخزون السلعي", en: "Merchandise Inventory" },
    type: "asset",
    normalBalance: "debit",
    balance: 2045000,
    parentId: "1100",
    level: 3,
    isParent: true,
    status: "active",
  },
  {
    code: "1131",
    name: { ar: "مخزون بضاعة بغرض البيع", en: "Finished Goods Inventory" },
    type: "asset",
    normalBalance: "debit",
    balance: 2045000,
    parentId: "1130",
    level: 4,
    status: "active",
  },
  {
    code: "1140",
    name: { ar: "أرصدة مدينة ومصروفات مدفوعة مقدماً", en: "Prepaid Expenses & Other Receivables" },
    type: "asset",
    normalBalance: "debit",
    balance: 40000,
    parentId: "1100",
    level: 3,
    status: "active",
  },
  {
    code: "1200",
    name: { ar: "الأصول الثابتة وغير المتداولة", en: "Fixed & Non-Current Assets" },
    type: "asset",
    normalBalance: "debit",
    balance: 315000,
    parentId: "1000",
    level: 2,
    isParent: true,
    status: "active",
  },
  {
    code: "1210",
    name: { ar: "أجهزة تكنولوجيا ومعدات مكتبية", en: "IT & Office Equipment" },
    type: "asset",
    normalBalance: "debit",
    balance: 380000,
    parentId: "1200",
    level: 3,
    status: "active",
  },
  {
    code: "1220",
    name: { ar: "مجمع إهلاك الأصول الثابتة", en: "Accumulated Depreciation" },
    type: "asset",
    normalBalance: "credit",
    balance: -65000,
    parentId: "1200",
    level: 3,
    status: "active",
  },

  // 2000 Liabilities
  {
    code: "2000",
    name: { ar: "الخصوم والالتزامات", en: "Liabilities" },
    type: "liability",
    normalBalance: "credit",
    balance: 543500,
    level: 1,
    isParent: true,
    status: "active",
  },
  {
    code: "2100",
    name: { ar: "الالتزامات المتداولة", en: "Current Liabilities" },
    type: "liability",
    normalBalance: "credit",
    balance: 543500,
    parentId: "2000",
    level: 2,
    isParent: true,
    status: "active",
  },
  {
    code: "2110",
    name: { ar: "الموردون وأوراق الدفع", en: "Accounts Payable & Notes" },
    type: "liability",
    normalBalance: "credit",
    balance: 331000,
    parentId: "2100",
    level: 3,
    isParent: true,
    status: "active",
  },
  {
    code: "2111",
    name: { ar: "الموردون التجاريون", en: "Trade Payables" },
    type: "liability",
    normalBalance: "credit",
    balance: 285500,
    parentId: "2110",
    level: 4,
    status: "active",
  },
  {
    code: "2112",
    name: { ar: "أوراق الدفع", en: "Notes Payable" },
    type: "liability",
    normalBalance: "credit",
    balance: 45500,
    parentId: "2110",
    level: 4,
    status: "active",
  },
  {
    code: "2120",
    name: { ar: "ضريبة القيمة المضافة المستحقة", en: "VAT Payable" },
    type: "liability",
    normalBalance: "credit",
    balance: 114000,
    parentId: "2100",
    level: 3,
    status: "active",
  },
  {
    code: "2130",
    name: { ar: "مستحقات ومصروفات تشغيل مستحقة", en: "Accrued Expenses & Payroll" },
    type: "liability",
    normalBalance: "credit",
    balance: 98500,
    parentId: "2100",
    level: 3,
    status: "active",
  },

  // 3000 Equity
  {
    code: "3000",
    name: { ar: "حقوق الملكية", en: "Equity" },
    type: "equity",
    normalBalance: "credit",
    balance: 3679000,
    level: 1,
    isParent: true,
    status: "active",
  },
  {
    code: "3100",
    name: { ar: "رأس المال المدفوع", en: "Paid-in Capital" },
    type: "equity",
    normalBalance: "credit",
    balance: 2100000,
    parentId: "3000",
    level: 2,
    status: "active",
  },
  {
    code: "3200",
    name: { ar: "الأرباح المرحلة والمحتجزة", en: "Retained Earnings" },
    type: "equity",
    normalBalance: "credit",
    balance: 756500,
    parentId: "3000",
    level: 2,
    status: "active",
  },
  {
    code: "3300",
    name: { ar: "صافي أرباح الفترة الحالية", en: "Current Period Net Profit" },
    type: "equity",
    normalBalance: "credit",
    balance: 822500,
    parentId: "3000",
    level: 2,
    status: "active",
  },

  // 4000 Revenue
  {
    code: "4000",
    name: { ar: "الإيرادات", en: "Revenue" },
    type: "revenue",
    normalBalance: "credit",
    balance: 3228500,
    level: 1,
    isParent: true,
    status: "active",
  },
  {
    code: "4100",
    name: { ar: "إيرادات المبيعات والخدمات", en: "Sales & Service Revenue" },
    type: "revenue",
    normalBalance: "credit",
    balance: 3180500,
    parentId: "4000",
    level: 2,
    isParent: true,
    status: "active",
  },
  {
    code: "4110",
    name: { ar: "مبيعات فروع التجزئة ونقاط البيع (POS)", en: "Retail POS Branches Sales" },
    type: "revenue",
    normalBalance: "credit",
    balance: 2955000,
    parentId: "4100",
    level: 3,
    isParent: true,
    status: "active",
  },
  {
    code: "4111",
    name: { ar: "إيرادات مبيعات فرع الكوربة — مصر الجديدة", en: "Sales — Korba Branch" },
    type: "revenue",
    normalBalance: "credit",
    balance: 845000,
    parentId: "4110",
    level: 4,
    status: "active",
  },
  {
    code: "4112",
    name: { ar: "إيرادات مبيعات فرع المعادي — شارع النصر", en: "Sales — Maadi Branch" },
    type: "revenue",
    normalBalance: "credit",
    balance: 692000,
    parentId: "4110",
    level: 4,
    status: "active",
  },
  {
    code: "4113",
    name: { ar: "إيرادات مبيعات فرع التجمع الخامس — التسعين", en: "Sales — New Cairo Branch" },
    type: "revenue",
    normalBalance: "credit",
    balance: 584000,
    parentId: "4110",
    level: 4,
    status: "active",
  },
  {
    code: "4114",
    name: { ar: "إيرادات مبيعات فرع الساحل الشمالي — مارينا", en: "Sales — North Coast Branch" },
    type: "revenue",
    normalBalance: "credit",
    balance: 376000,
    parentId: "4110",
    level: 4,
    status: "active",
  },
  {
    code: "4115",
    name: { ar: "إيرادات مبيعات فرع الإسكندرية — سموحة", en: "Sales — Alexandria Branch" },
    type: "revenue",
    normalBalance: "credit",
    balance: 458000,
    parentId: "4110",
    level: 4,
    status: "active",
  },
  {
    code: "4120",
    name: { ar: "مبيعات منصات وتطبيقات التوصيل (Aggregators)", en: "Delivery Platforms Sales" },
    type: "revenue",
    normalBalance: "credit",
    balance: 224500,
    parentId: "4100",
    level: 3,
    isParent: true,
    status: "active",
  },
  {
    code: "4121",
    name: { ar: "إيرادات مبيعات منصة طلبات (Talabat)", en: "Sales — Talabat Platform" },
    type: "revenue",
    normalBalance: "credit",
    balance: 142000,
    parentId: "4120",
    level: 4,
    status: "active",
  },
  {
    code: "4122",
    name: { ar: "إيرادات مبيعات عروض وفرها (Waffarha)", en: "Sales — Waffarha Deals" },
    type: "revenue",
    normalBalance: "credit",
    balance: 54000,
    parentId: "4120",
    level: 4,
    status: "active",
  },
  {
    code: "4123",
    name: { ar: "إيرادات مبيعات المنصات الأخرى (جاهز / المنيوز / مرسول)", en: "Sales — Other Delivery Apps" },
    type: "revenue",
    normalBalance: "credit",
    balance: 28500,
    parentId: "4120",
    level: 4,
    status: "active",
  },
  {
    code: "4200",
    name: { ar: "إيرادات وعوائد تشغيلية أخرى", en: "Other Operating Revenue" },
    type: "revenue",
    normalBalance: "credit",
    balance: 48000,
    parentId: "4000",
    level: 2,
    status: "active",
  },

  // 5000 Expenses
  {
    code: "5000",
    name: { ar: "المصروفات والتكاليف", en: "Expenses" },
    type: "expense",
    normalBalance: "debit",
    balance: 2348000,
    level: 1,
    isParent: true,
    status: "active",
  },
  {
    code: "5100",
    name: { ar: "تكلفة البضاعة المباعة (COGS)", en: "Cost of Goods Sold" },
    type: "expense",
    normalBalance: "debit",
    balance: 1806000,
    parentId: "5000",
    level: 2,
    status: "active",
  },
  {
    code: "5200",
    name: { ar: "المصروفات العمومية والتشغيلية", en: "General & Operating Expenses" },
    type: "expense",
    normalBalance: "debit",
    balance: 542000,
    parentId: "5000",
    level: 2,
    isParent: true,
    status: "active",
  },
  {
    code: "5210",
    name: { ar: "رواتب ومستحقات العاملين", en: "Salaries & Employee Benefits" },
    type: "expense",
    normalBalance: "debit",
    balance: 340000,
    parentId: "5200",
    level: 3,
    status: "active",
  },
  {
    code: "5220",
    name: { ar: "إيجار مقرات ومرافق وخدمات", en: "Rent & Utilities" },
    type: "expense",
    normalBalance: "debit",
    balance: 120000,
    parentId: "5200",
    level: 3,
    status: "active",
  },
  {
    code: "5230",
    name: { ar: "مصروفات تسويق وتوزيع وشحن", en: "Marketing & Logistics" },
    type: "expense",
    normalBalance: "debit",
    balance: 68000,
    parentId: "5200",
    level: 3,
    status: "active",
  },
  {
    code: "5240",
    name: { ar: "مصروفات وعمولات تشغيل الفروع ونقاط البيع", en: "Branch & POS Operating Expenses" },
    type: "expense",
    normalBalance: "debit",
    balance: 275600,
    parentId: "5200",
    level: 3,
    isParent: true,
    status: "active",
  },
  {
    code: "5241",
    name: { ar: "عمولات منصات وتطبيقات التوصيل (18% - 22%)", en: "Delivery Apps Commissions" },
    type: "expense",
    normalBalance: "debit",
    balance: 38200,
    parentId: "5240",
    level: 4,
    status: "active",
  },
  {
    code: "5242",
    name: { ar: "عمولات شبكات الدفع الإلكتروني ونقاط البيع (1.5%)", en: "POS Merchant Bank Fees" },
    type: "expense",
    normalBalance: "debit",
    balance: 12400,
    parentId: "5240",
    level: 4,
    status: "active",
  },
  {
    code: "5243",
    name: { ar: "إيجار ومصاريف تشغيل فرع الكوربة", en: "Rent & Ops — Korba Branch" },
    type: "expense",
    normalBalance: "debit",
    balance: 85000,
    parentId: "5240",
    level: 4,
    status: "active",
  },
  {
    code: "5244",
    name: { ar: "إيجار ومصاريف تشغيل فرع المعادي", en: "Rent & Ops — Maadi Branch" },
    type: "expense",
    normalBalance: "debit",
    balance: 72000,
    parentId: "5240",
    level: 4,
    status: "active",
  },
  {
    code: "5245",
    name: { ar: "إيجار ومصاريف تشغيل فرع التجمع الخامس", en: "Rent & Ops — New Cairo Branch" },
    type: "expense",
    normalBalance: "debit",
    balance: 68000,
    parentId: "5240",
    level: 4,
    status: "active",
  },
  {
    code: "5250",
    name: { ar: "مصاريف بنكية وعمولات تحصيل", en: "Bank Fees & Processing Charges" },
    type: "expense",
    normalBalance: "debit",
    balance: 14000,
    parentId: "5200",
    level: 3,
    status: "active",
  },
];

export const auditLog = [
  { user: { ar: "أحمد سالم", en: "Ahmed Salem" }, agent: { ar: "وكيل المبيعات", en: "Sales Agent" }, action: { ar: "إنشاء فاتورة INV-10452", en: "Created invoice INV-10452" }, time: "18:32", ok: true },
  { user: { ar: "منى خليل", en: "Mona Khalil" }, agent: { ar: "وكيل الحسابات", en: "Finance Agent" }, action: { ar: "تسجيل دفعة 20,000 من ABC", en: "Recorded payment 20,000 from ABC" }, time: "18:05", ok: true },
  { user: { ar: "أحمد سالم", en: "Ahmed Salem" }, agent: { ar: "حافظ", en: "Hafez" }, action: { ar: "طلب تقرير الأرباح — الصلاحية مرفوضة", en: "Requested profit report — permission denied" }, time: "17:44", ok: false },
  { user: { ar: "طارق فؤاد", en: "Tarek Fouad" }, agent: { ar: "وكيل المخزون", en: "Inventory Agent" }, action: { ar: "تسوية مخزون UPS-1500", en: "Stock adjustment UPS-1500" }, time: "16:20", ok: true },
  { user: { ar: "وكيل المراجعة", en: "Audit Agent" }, agent: { ar: "وكيل المراجعة", en: "Audit Agent" }, action: { ar: "اكتشاف فاتورة مكررة PO-2289", en: "Detected duplicate invoice PO-2289" }, time: "15:58", ok: false },
];

export const issues = [
  { ar: "7 فواتير متأخرة عن موعد التحصيل", en: "7 invoices are past due" },
  { ar: "3 أصناف تحت الحد الأدنى للمخزون", en: "3 products below minimum stock" },
  { ar: "دفعة غير معتادة بقيمة 61,000 تحتاج مراجعة", en: "Unusual payment of 61,000 needs review" },
  { ar: "فاتورة مورد مكررة — PO-2289", en: "Duplicate supplier invoice — PO-2289" },
];

export const approvals = [
  { title: { ar: "أمر شراء 45,500 — مورد النيل", en: "Purchase order 45,500 — Nile Supplies" }, by: { ar: "طارق فؤاد", en: "Tarek Fouad" } },
  { title: { ar: "خصم 12% على فاتورة النور", en: "12% discount on Al Nour invoice" }, by: { ar: "أحمد سالم", en: "Ahmed Salem" } },
  { title: { ar: "تسوية مخزون سالب — UPS-1500", en: "Negative stock adjustment — UPS-1500" }, by: { ar: "منى خليل", en: "Mona Khalil" } },
];

export const insights = [
  { ar: "المبيعات أعلى 12% من أمس، مدفوعة بصنف الشاشات 4K.", en: "Sales are up 12% on yesterday, driven by 4K monitors." },
  { ar: "متوسط التحصيل ارتفع إلى 21 يوم — يحتاج متابعة.", en: "Average collection period rose to 21 days — needs follow-up." },
  { ar: "الهامش على اللابتوبات انخفض 3 نقاط بعد آخر أمر شراء.", en: "Laptop margin dropped 3 points after the last purchase order." },
];

export const agents = [
  { key: "hafez", name: { ar: "حافظ — المنسق", en: "Hafez — Orchestrator" }, jobs: 412, state: "active" as const },
  { key: "sales", name: { ar: "وكيل المبيعات", en: "Sales Agent" }, jobs: 168, state: "active" as const },
  { key: "finance", name: { ar: "وكيل الحسابات", en: "Finance Agent" }, jobs: 121, state: "active" as const },
  { key: "inventory", name: { ar: "وكيل المخزون", en: "Inventory Agent" }, jobs: 64, state: "active" as const },
  { key: "document", name: { ar: "وكيل المستندات", en: "Document Agent" }, jobs: 39, state: "active" as const },
  { key: "audit", name: { ar: "وكيل المراجعة", en: "Audit Agent" }, jobs: 27, state: "active" as const },
  { key: "reporting", name: { ar: "وكيل التقارير", en: "Reporting Agent" }, jobs: 18, state: "idle" as const },
];

export const quickReplies = [
  { ar: "فاتورة", en: "Invoice" },
  { ar: "دفعة", en: "Payment" },
  { ar: "عميل جديد", en: "New Customer" },
  { ar: "مورد", en: "Supplier" },
  { ar: "أمر شراء", en: "Purchase Order" },
  { ar: "قيد يومية", en: "Journal Entry" },
  { ar: "تحويل مخزون", en: "Stock Transfer" },
  { ar: "تقرير اليوم", en: "Daily Report" },
  { ar: "مصروف", en: "Expense" },
];

export const roles = [
  { key: { ar: "مدير عام ونظام", en: "Admin" }, users: 2 },
  { key: { ar: "الموارد البشرية", en: "HR" }, users: 2 },
  { key: { ar: "محاسب مالي", en: "Accountant" }, users: 6 },
  { key: { ar: "المشتريات والتوريد", en: "Purchase" }, users: 3 },
  { key: { ar: "الدعم الفني والخدمة", en: "Helpdesk" }, users: 2 },
  { key: { ar: "المدير التقني والتطوير", en: "CTO" }, users: 1 },
  { key: { ar: "مدير فرع ونقاط بيع", en: "Branch Manager" }, users: 4 },
  { key: { ar: "مدير إدارة / تشغيل", en: "Manager" }, users: 3 },
  { key: { ar: "مبيعات وكاشير", en: "Sales" }, users: 11 },
  { key: { ar: "مخازن وسلاسل إمداد", en: "Warehouse" }, users: 5 },
  { key: { ar: "مراجع داخلي ورقابة", en: "Auditor" }, users: 1 },
  { key: { ar: "شيف تصنيع وحلويات", en: "Chef" }, users: 6 },
  { key: { ar: "سائق وتوزيع أسطول", en: "Driver" }, users: 4 },
  { key: { ar: "مساعد إداري وفني", en: "Assistant" }, users: 3 },
  { key: { ar: "موظف عام", en: "Employee" }, users: 8 },
];

export const permissionMatrix = {
  columns: [
    { ar: "مدير", en: "Manager" },
    { ar: "محاسب", en: "Accountant" },
    { ar: "مبيعات", en: "Sales" },
    { ar: "مخزن", en: "Warehouse" },
  ],
  rows: [
    { perm: "invoice.create", allow: [true, true, true, false] },
    { perm: "invoice.delete", allow: [true, false, false, false] },
    { perm: "payment.create", allow: [true, true, false, false] },
    { perm: "profit.read", allow: [true, false, false, false] },
    { perm: "salary.read", allow: [true, false, false, false] },
    { perm: "stock.adjust", allow: [true, false, false, true] },
    { perm: "sales.read_own", allow: [true, true, true, false] },
  ],
};

export const highRiskActions = [
  { ar: "حذف فاتورة أو دفعة", en: "Delete invoice or payment" },
  { ar: "تعديل قيد محاسبي", en: "Change an accounting entry" },
  { ar: "دفعة كبيرة أو مرتجع", en: "Large payment or refund" },
  { ar: "تعديل راتب", en: "Change salary" },
  { ar: "إغلاق فترة محاسبية", en: "Close accounting period" },
  { ar: "تعديل الصلاحيات", en: "Change permissions" },
  { ar: "تصدير بيانات حساسة", en: "Export sensitive data" },
];

export interface DepartmentItem {
  id: string;
  name: Bi;
  code: string;
  manager?: Bi | undefined;
  headcount: number;
}

export const departments: DepartmentItem[] = [
  { id: "dept-exec", name: { ar: "الإدارة التنفيذية والعامة", en: "Executive Management" }, code: "EXEC", manager: { ar: "وزير الحلو", en: "Hafez Rahim" }, headcount: 3 },
  { id: "dept-it", name: { ar: "تقنية المعلومات والدعم الفني", en: "IT & Technical Support" }, code: "IT", manager: { ar: "مهندس نظم المعلومات", en: "IT Systems Director" }, headcount: 7 },
  { id: "dept-maint", name: { ar: "التشغيل والصيانة الفنية", en: "Operations & Technical Maintenance" }, code: "MAINT", manager: { ar: "مدير الصيانة المركزية", en: "Maintenance Director" }, headcount: 8 },
  { id: "dept-support", name: { ar: "خدمة العملاء ومكتب المساعدة", en: "Help Desk & Customer Care" }, code: "SUPPORT", manager: { ar: "مشرف مكتب المساعدة", en: "Help Desk Supervisor" }, headcount: 6 },
  { id: "dept-retail", name: { ar: "المبيعات ونقاط البيع والفروع", en: "Sales, POS & Branches" }, code: "RETAIL", manager: { ar: "أحمد سالم", en: "Ahmed Salem" }, headcount: 14 },
  { id: "dept-kitchen", name: { ar: "المطبخ المركزي والتصنيع", en: "Central Kitchen & Production" }, code: "KITCHEN", manager: { ar: "الشيف علاء السعيد", en: "Chef Alaa El-Saeed" }, headcount: 22 },
  { id: "dept-supply", name: { ar: "سلاسل الإمداد والمخازن", en: "Supply Chain & Warehousing" }, code: "SUPPLY", manager: { ar: "طارق فؤاد", en: "Tarek Fouad" }, headcount: 8 },
  { id: "dept-finance", name: { ar: "الإدارة المالية والحسابات", en: "Finance & Accounting" }, code: "FINANCE", manager: { ar: "منى خليل", en: "Mona Khalil" }, headcount: 5 },
  { id: "dept-hr", name: { ar: "الموارد البشرية والشؤون الإدارية", en: "Human Resources & Administration" }, code: "HR", manager: { ar: "مدير الموارد البشرية", en: "HR Director" }, headcount: 4 },
  { id: "dept-qc", name: { ar: "الجودة والرقابة الداخلية", en: "Quality Control & Audit" }, code: "AUDIT", manager: { ar: "سارة نبيل", en: "Sarah Nabil" }, headcount: 3 },
];

export interface PositionItem {
  id: string;
  code?: string | undefined;
  title: Bi;
  departmentId: string;
  level: "c-level" | "manager" | "specialist" | "staff";
}

export const positions: PositionItem[] = [
  // C-Level & Executives
  { id: "pos-gm", code: "EXEC-01", title: { ar: "المدير العام والمالك", en: "General Manager & Owner" }, departmentId: "dept-exec", level: "c-level" },
  { id: "pos-cfo", code: "FIN-01", title: { ar: "المدير المالي ورئيس الحسابات", en: "Chief Financial Officer" }, departmentId: "dept-finance", level: "c-level" },

  // IT & Technical Support
  { id: "pos-it-mgr", code: "IT-01", title: { ar: "مدير تقنية المعلومات ونظم ERP", en: "IT & ERP Director" }, departmentId: "dept-it", level: "manager" },
  { id: "pos-it-tech", code: "IT-02", title: { ar: "فني دعم فني وشبكات (IT Support Tech)", en: "IT Support & Networks Technician" }, departmentId: "dept-it", level: "specialist" },
  { id: "pos-pos-tech", code: "IT-03", title: { ar: "فني أجهزة نقاط البيع وكاشير (POS Hardware Tech)", en: "POS Hardware Technician" }, departmentId: "dept-it", level: "specialist" },
  { id: "pos-erp-spec", code: "IT-04", title: { ar: "أخصائي نظم وقواعد بيانات (System Admin)", en: "ERP & Database Administrator" }, departmentId: "dept-it", level: "specialist" },

  // Maintenance & Field Operations
  { id: "pos-maint-mgr", code: "MNT-01", title: { ar: "مدير التشغيل والصيانة الفنية", en: "Technical Maintenance Manager" }, departmentId: "dept-maint", level: "manager" },
  { id: "pos-kitchen-tech", code: "MNT-02", title: { ar: "فني تبريد وأفران مطبخ مركزي (Kitchen Technician)", en: "Kitchen & Refrigeration Technician" }, departmentId: "dept-maint", level: "specialist" },
  { id: "pos-elec-tech", code: "MNT-03", title: { ar: "فني كهرباء ومعدات فروع (Electrical Technician)", en: "Electrical & Facilities Technician" }, departmentId: "dept-maint", level: "specialist" },

  // Help Desk & Customer Support
  { id: "pos-helpdesk-spec", code: "SUP-01", title: { ar: "أخصائي مكتب مساعدة ودعم فني (Help Desk Specialist)", en: "Help Desk Support Specialist" }, departmentId: "dept-support", level: "specialist" },
  { id: "pos-callcenter-rep", code: "SUP-02", title: { ar: "ممثل خدمة عملاء وبلاغات طارئة", en: "Customer Care Representative" }, departmentId: "dept-support", level: "staff" },

  // Retail, Kitchen, Finance & Supply
  { id: "pos-chef", code: "KIT-01", title: { ar: "الشيف التنفيذي لحلويات الوزير", en: "Executive Pastry Chef" }, departmentId: "dept-kitchen", level: "manager" },
  { id: "pos-branch-mgr", code: "RET-01", title: { ar: "مدير فرع ونقاط بيع", en: "Branch Sales Manager" }, departmentId: "dept-retail", level: "manager" },
  { id: "pos-storekeeper", code: "SUP-01", title: { ar: "أمين مخزن خامات ومستلزمات", en: "Raw Materials Storekeeper" }, departmentId: "dept-supply", level: "specialist" },
  { id: "pos-accountant", code: "FIN-02", title: { ar: "محاسب تكاليف وفروع", en: "Branch & Cost Accountant" }, departmentId: "dept-finance", level: "specialist" },
  { id: "pos-cashier", code: "RET-02", title: { ar: "كاشير ومسؤول بيع فوري", en: "Retail Cashier & Sales Rep" }, departmentId: "dept-retail", level: "staff" },

  // HR & Compliance
  { id: "pos-hr-mgr", code: "HR-01", title: { ar: "مدير الموارد البشرية والشؤون الإدارية", en: "Human Resources Manager" }, departmentId: "dept-hr", level: "manager" },
  { id: "pos-hr-spec", code: "HR-02", title: { ar: "أخصائي شؤون موظفين ورواتب", en: "HR & Payroll Specialist" }, departmentId: "dept-hr", level: "specialist" },
  { id: "pos-auditor", code: "QC-01", title: { ar: "مراجع داخلي ورقابة جودة", en: "Internal Compliance Auditor" }, departmentId: "dept-qc", level: "specialist" },
];

import { SIDEBAR_NAV_CONFIG } from "./navigation";

export interface SystemPage {
  id: string;
  path: string;
  name: Bi;
  badge: Bi;
}

const EXTRA_SYSTEM_PAGES: SystemPage[] = [
  { id: "page-partners", path: "/partners", name: { ar: "العملاء والموردون والفنادق", en: "Customers & Vendors" }, badge: { ar: "علاقات", en: "CRM" } },
  { id: "page-customers", path: "/customers", name: { ar: "العملاء التجاريون والولاء", en: "Commercial Customers & Loyalty" }, badge: { ar: "عملاء", en: "CRM" } },
  { id: "page-suppliers", path: "/suppliers", name: { ar: "الموردون والمستحقات", en: "Suppliers & Payables" }, badge: { ar: "مشتريات", en: "SRM" } },
  { id: "page-discounts", path: "/discounts", name: { ar: "الخصومات والعروض الترويجية", en: "Discounts & Promotions" }, badge: { ar: "مبيعات", en: "Promo" } },
  { id: "page-sales-analysis", path: "/sales-analysis", name: { ar: "تحليل المبيعات التفصيلي", en: "Sales Analysis" }, badge: { ar: "تحليل", en: "BI" } },
  { id: "page-branch-sales", path: "/branch-sales", name: { ar: "مبيعات الفروع الحية", en: "Branch Live Sales" }, badge: { ar: "فروع", en: "POS" } },
  { id: "page-branch-manager", path: "/branch-manager", name: { ar: "لوحة مدير الفرع", en: "Branch Manager Panel" }, badge: { ar: "فروع", en: "Branch" } },
  { id: "page-branch-cc-orders", path: "/branch-call-center-orders", name: { ar: "أوردرات الكول سنتر للفرع", en: "Branch Call Center Orders" }, badge: { ar: "فروع", en: "Orders" } },
  { id: "page-pos-shifts", path: "/pos-shifts", name: { ar: "ورديات الكاشير والصندوق", en: "POS Shifts & Cashiers" }, badge: { ar: "نقاط بيع", en: "POS" } },
  { id: "page-branches-users", path: "/branches-users", name: { ar: "تعيين مديري وطاقم الفروع", en: "Branch Staff Assignment" }, badge: { ar: "إدارة", en: "Admin" } },
];

export const systemPages: SystemPage[] = (() => {
  const seen = new Set<string>();
  const list: SystemPage[] = [];
  for (const nav of SIDEBAR_NAV_CONFIG) {
    if (seen.has(nav.to)) continue;
    seen.add(nav.to);
    list.push({
      id: `page-${nav.to === "/" ? "dashboard" : nav.to.replace(/^\//, "").replace(/\//g, "-")}`,
      path: nav.to,
      name: nav.name,
      badge: nav.badge,
    });
  }
  for (const extra of EXTRA_SYSTEM_PAGES) {
    if (!seen.has(extra.path)) {
      seen.add(extra.path);
      list.push(extra);
    }
  }
  return list;
})();

export interface SystemAction {
  id: string;
  name: Bi;
  category: "sales" | "purchases" | "accounting" | "inventory" | "admin" | "ai" | "hr" | "support" | "fleet";
}

export const ACTION_CATEGORY_LABELS: Record<SystemAction["category"], Bi> = {
  sales: { ar: "المبيعات ونقاط البيع والفروع", en: "Sales, POS & Branches" },
  purchases: { ar: "المشتريات والموردون", en: "Purchases & Suppliers" },
  accounting: { ar: "المحاسبة والمالية والتقارير", en: "Accounting, Finance & Reports" },
  inventory: { ar: "المخزون والمطبخ المركزي", en: "Inventory & Central Kitchen" },
  fleet: { ar: "التوصيل والأسطول", en: "Dispatch & Fleet" },
  hr: { ar: "الموارد البشرية والرواتب", en: "HR & Payroll" },
  support: { ar: "الدعم الفني والتذاكر", en: "Helpdesk & Support" },
  ai: { ar: "الذكاء الاصطناعي والأتمتة", en: "AI & Automation" },
  admin: { ar: "الإدارة والصلاحيات والأمان", en: "Admin, Roles & Security" },
};

const BASE_SYSTEM_ACTIONS: SystemAction[] = [
  { id: "invoice.create", name: { ar: "إنشاء واعتماد فواتير بيع", en: "Create Sales Invoices" }, category: "sales" },
  { id: "invoice.delete", name: { ar: "حذف أو إلغاء الفواتير المصدرة", en: "Delete/Void Invoices" }, category: "sales" },
  { id: "pos.shift_open", name: { ar: "فتح ورديات الكاشير", en: "Open POS Shifts" }, category: "sales" },
  { id: "pos.shift_close", name: { ar: "إغلاق ومطابقة ورديات الكاشير", en: "Close & Audit POS Shifts" }, category: "sales" },
  { id: "branch_manager.view", name: { ar: "عرض لوحة مدير الفرع والموظفين", en: "View Branch Manager Panel" }, category: "sales" },
  { id: "branches_users.manage", name: { ar: "تعيين مديري وطاقم الفروع (Admin)", en: "Assign Branch Managers & Staff (Admin)" }, category: "admin" },
  { id: "purchase.create", name: { ar: "إصدار أوامر توريد وشراء خامات", en: "Issue Purchase Orders" }, category: "purchases" },
  { id: "purchase.pay", name: { ar: "سداد فواتير ومستحقات الموردين", en: "Settle Supplier Bills" }, category: "purchases" },
  { id: "payment.approve", name: { ar: "اعتماد سندات صرف ودفعات نقدية", en: "Approve Cash Payments" }, category: "accounting" },
  { id: "accounting.edit", name: { ar: "تعديل القيود وشجرة الحسابات", en: "Modify Journal Entries & COA" }, category: "accounting" },
  { id: "stock.adjust", name: { ar: "تسويات المخزون والجرد الدوري", en: "Stock Audits & Adjustments" }, category: "inventory" },
  { id: "stocktake.post", name: { ar: "اعتماد وترحيل جرد الفروع", en: "Post Branch Stocktake" }, category: "inventory" },
  { id: "stock.transfer", name: { ar: "تحويل خامات بين الفروع والمطبخ", en: "Inter-branch Transfers" }, category: "inventory" },
  { id: "wastage.record", name: { ar: "تسجيل الهالك والتالف وفروق المطبخ", en: "Record Wastage & Kitchen Variance" }, category: "inventory" },
  { id: "manufacturing.manage", name: { ar: "إدارة أوامر التشغيل والمطبخ المركزي", en: "Manage Central Kitchen Manufacturing" }, category: "inventory" },
  { id: "dispatch.manage", name: { ar: "إدارة التوصيل وشحنات الفروع", en: "Manage Dispatch & Fleet Deliveries" }, category: "fleet" },
  { id: "branch.manage", name: { ar: "إدارة عمليات وموظفي الفرع", en: "Manage Branch Operations & Staff" }, category: "sales" },
  { id: "returns.create", name: { ar: "إصدار إشعارات الدائن والمدين (المرتجعات)", en: "Issue Credit & Debit Notes (Returns)" }, category: "sales" },
  { id: "treasury.reconcile", name: { ar: "تسوية البنك والشيكات الآجلة ونقاط البيع", en: "Bank Reconciliation, PDC & POS Clearing" }, category: "accounting" },
  { id: "reports.export", name: { ar: "تصدير القوائم المالية والأرباح", en: "Export Financial Statements" }, category: "admin" },
  { id: "users.manage", name: { ar: "إدارة المستخدمين والأقسام والصلاحيات", en: "Manage Users & Permissions" }, category: "admin" },
  { id: "ai.configure", name: { ar: "إعداد وكلاء الذكاء ومفاتيح API", en: "Configure AI Modules & Keys" }, category: "ai" },
  { id: "helpdesk.create", name: { ar: "إنشاء التذاكر (Create)", en: "Create Tickets" }, category: "support" },
  { id: "helpdesk.view", name: { ar: "استعراض وقراءة التذاكر (View)", en: "View Tickets" }, category: "support" },
  { id: "helpdesk.edit", name: { ar: "تعديل بيانات التذكرة (Edit)", en: "Edit Tickets" }, category: "support" },
  { id: "helpdesk.delete", name: { ar: "حذف التذاكر (Delete)", en: "Delete Tickets" }, category: "support" },
  { id: "helpdesk.reply", name: { ar: "الرد وإضافة ملاحظات (Reply)", en: "Reply to Tickets" }, category: "support" },
  { id: "helpdesk.attachments", name: { ar: "رفع وإدارة المرفقات (Attachments)", en: "Manage Attachments" }, category: "support" },
  { id: "helpdesk.assign", name: { ar: "إسناد وتوجيه التذاكر (Assign)", en: "Assign Tickets" }, category: "support" },
  { id: "helpdesk.resolve", name: { ar: "حل وتسجيل معالجة التذكرة (Resolve)", en: "Resolve Tickets" }, category: "support" },
  { id: "helpdesk.close", name: { ar: "إغلاق التذكرة نهائياً (Close)", en: "Close Tickets" }, category: "support" },
  { id: "helpdesk.report", name: { ar: "تقارير وإحصائيات الدعم (Report)", en: "Helpdesk Reports" }, category: "support" },
];

export const systemActions: SystemAction[] = (() => {
  const seen = new Set(BASE_SYSTEM_ACTIONS.map((a) => a.id));
  const list = [...BASE_SYSTEM_ACTIONS];

  const resolveCategory = (nav: (typeof SIDEBAR_NAV_CONFIG)[number]): SystemAction["category"] => {
    const slug = nav.to.replace(/^\//, "").toLowerCase();
    if (nav.adminOnly || slug.includes("settings") || slug.includes("users") || slug.includes("audit") || slug.includes("activity") || slug.includes("approvals")) {
      return "admin";
    }
    if (slug.includes("ai")) return "ai";
    if (slug.includes("helpdesk") || slug.includes("ticket") || slug.includes("support")) return "support";
    if (slug.includes("hr") || slug.includes("payroll") || slug.includes("attendance") || slug.includes("leave") || slug.includes("employee")) return "hr";
    if (slug.includes("dispatch") || slug.includes("fleet") || slug.includes("driver")) return "fleet";
    if (slug.includes("purchase") || slug.includes("supplier") || slug.includes("vendor")) return "purchases";
    if (slug.includes("inventory") || slug.includes("stock") || slug.includes("warehouse") || slug.includes("manufactur") || slug.includes("kitchen") || slug.includes("wastage")) return "inventory";
    if (slug.includes("account") || slug.includes("treasury") || slug.includes("expense") || slug.includes("finance") || slug.includes("report") || slug.includes("bank")) return "accounting";
    return "sales";
  };

  const CRUD_OPS: Array<{ key: "create" | "edit" | "delete" | "import" | "export"; ar: string; en: string }> = [
    { key: "create", ar: "إضافة", en: "Add" },
    { key: "edit", ar: "تعديل", en: "Edit" },
    { key: "delete", ar: "حذف", en: "Delete" },
    { key: "import", ar: "استيراد", en: "Import" },
    { key: "export", ar: "تصدير", en: "Export" },
  ];

  for (const nav of SIDEBAR_NAV_CONFIG) {
    if (nav.to === "/") continue;
    const slug = nav.to.replace(/^\//, "").replace(/[^a-z0-9]+/gi, "_");
    const category = resolveCategory(nav);

    const accessId = `${slug}.access`;
    if (!seen.has(accessId)) {
      seen.add(accessId);
      list.push({
        id: accessId,
        name: { ar: `الوصول إلى: ${nav.name.ar}`, en: `Access: ${nav.name.en}` },
        category,
      });
    }

    for (const op of CRUD_OPS) {
      const actionId = `${slug}.${op.key}`;
      if (!seen.has(actionId)) {
        seen.add(actionId);
        list.push({
          id: actionId,
          name: { ar: `${op.ar}: ${nav.name.ar}`, en: `${op.en}: ${nav.name.en}` },
          category,
        });
      }
    }
  }
  return list;
})();

export type AppUserRole =
  | "superadmin"
  | "admin"
  | "hr"
  | "accountant"
  | "purchase"
  | "helpdesk"
  | "cto"
  | "branch_manager"
  | "manager"
  | "sales"
  | "warehouse"
  | "auditor"
  | "employee"
  | "driver"
  | "chef"
  | "assistant"
  | "pos_cashier"
  | "production_manager"
  | "kitchen_supervisor"
  | "call_center";

export interface RoleItem {
  id: string;
  key: string;
  name: Bi;
  description: Bi;
  allowedPages: string[];
  allowedActions: string[];
  badgeClass?: string;
  isSystem?: boolean;
}

export const defaultRoles: RoleItem[] = [
  {
    id: "role-superadmin",
    key: "superadmin",
    name: { ar: "سوبر أدمين (صلاحيات كاملة دائمة)", en: "Super Admin (Full Immutable Access)" },
    description: { ar: "أعلى صلاحية في النظام — تحكم كامل بجميع الصفحات والعمليات وتعديل صلاحيات Admin", en: "Highest privilege level — unconditional full access and control over Admin permissions" },
    allowedPages: ["*"],
    allowedActions: ["*"],
    isSystem: true,
  },
  {
    id: "role-admin",
    key: "admin",
    name: { ar: "مدير نظام / إدارة عليا", en: "Admin (System Administrator)" },
    description: { ar: "صلاحيات إدارية قابلة للتخصيص بالكامل من خلال السوبر أدمين", en: "Administrative privileges customizable by Super Admin" },
    allowedPages: systemPages.map((p) => p.path),
    allowedActions: systemActions.map((a) => a.id),
    isSystem: true,
  },
  {
    id: "role-hr",
    key: "hr",
    name: { ar: "الموارد البشرية", en: "HR (Human Resources)" },
    description: { ar: "إدارة شؤون الموظفين، الحضور والانصراف، الهيكل الإداري والرواتب", en: "Manage staff directory, payroll, attendance, and organizational chart" },
    allowedPages: ["/", "/hr", "/reports", "/audit", "/settings"],
    allowedActions: ["reports.export", "users.manage"],
    isSystem: true,
  },
  {
    id: "role-accountant",
    key: "accountant",
    name: { ar: "محاسب مالي", en: "Accountant (Finance)" },
    description: { ar: "إدارة قيود اليومية، شجرة الحسابات، الضرائب، والتقارير المالية", en: "Journal entries, chart of accounts, financial statements, and ledger auditing" },
    allowedPages: ["/", "/accounting", "/sales", "/purchases", "/reports", "/audit"],
    allowedActions: ["payment.approve", "accounting.edit", "reports.export", "invoice.create"],
    isSystem: true,
  },
  {
    id: "role-treasury-accountant",
    key: "treasury_accountant",
    name: { ar: "محاسب خزنة", en: "Treasury Accountant" },
    description: { ar: "إدارة الخزينة والبنوك، التحصيلات، تسوية ورديات الكاشير، ومراجعة النقدية", en: "Cash safes, banks, collections, POS shift settlement, and cash reconciliation" },
    allowedPages: ["/", "/treasury", "/accounting", "/pos-shifts", "/branch-sales", "/reports"],
    allowedActions: ["payment.approve", "reports.export"],
    isSystem: true,
  },
  {
    id: "role-revenue-accountant",
    key: "revenue_accountant",
    name: { ar: "محاسب ايرادات", en: "Revenue Accountant" },
    description: { ar: "متابعة ومطابقة إيرادات الفروع والمبيعات، الكاش والفيزا والتطبيقات، وتقارير التحصيل", en: "Track and reconcile branch sales revenue, cash/card/aggregator settlements, and collections" },
    allowedPages: ["/", "/accounting", "/treasury", "/pos-shifts", "/branch-sales", "/sales", "/sales-analysis", "/reports"],
    allowedActions: ["reports.export"],
    isSystem: true,
  },
  {
    id: "role-audit-accountant",
    key: "audit_accountant",
    name: { ar: "محاسب مراجع", en: "Audit Accountant" },
    description: { ar: "مراجعة القيود المحاسبية، تقفيلات اليومية وجرد الفئات، وسجل التدقيق والتقارير", en: "Review journal entries, daily closings, cash counts, audit logs, and reports" },
    allowedPages: ["/", "/accounting", "/treasury", "/pos-shifts", "/branch-sales", "/sales", "/purchases", "/reports", "/audit", "/approvals"],
    allowedActions: ["reports.export"],
    isSystem: true,
  },
  {
    id: "role-accounting-manager",
    key: "accounting_manager",
    name: { ar: "مدير حسابات", en: "Accounting Manager" },
    description: { ar: "الإشراف الكامل على الحسابات والخزينة والأصول واعتماد المصاريف والتقفيلات المالية", en: "Full oversight of accounting, treasury, assets, expense approvals, and financial closings" },
    allowedPages: ["/", "/approvals", "/accounting", "/treasury", "/assets", "/pos-shifts", "/branch-sales", "/branch-expenses", "/sales", "/purchases", "/partners", "/reports", "/audit"],
    allowedActions: ["payment.approve", "accounting.edit", "reports.export", "invoice.create", "purchase.create"],
    isSystem: true,
  },
  {
    id: "role-cfo",
    key: "cfo",
    name: { ar: "المدير المالي (CFO)", en: "CFO (Chief Financial Officer)" },
    description: { ar: "الإشراف التنفيذي على الإدارة المالية، الاعتمادات، التقارير الربحية، والميزانية", en: "Executive oversight of finance, approvals, profitability, and budgeting" },
    allowedPages: ["/", "/approvals", "/accounting", "/treasury", "/assets", "/pos-shifts", "/branch-sales", "/branch-expenses", "/sales", "/sales-analysis", "/purchases", "/partners", "/reports", "/audit", "/todo"],
    allowedActions: ["payment.approve", "accounting.edit", "reports.export", "invoice.create", "purchase.create"],
    isSystem: true,
  },
  {
    id: "role-it-manager",
    key: "it_manager",
    name: { ar: "مدير تقنية المعلومات (IT Manager)", en: "IT Manager" },
    description: { ar: "إدارة مواعيد فتح وإغلاق الفروع، المستخدمين، الصلاحيات، الأمان، والدعم الفني", en: "Manage branch operating hours, users, RBAC, security center, and IT support" },
    allowedPages: ["/", "/settings", "/helpdesk", "/audit", "/pos-shifts", "/branches-users", "/ai", "/ai-modules", "/reports"],
    allowedActions: ["pos.operating_hours.manage", "users.manage", "ai.configure", "reports.export"],
    isSystem: true,
  },
  {
    id: "role-operations-manager",
    key: "operations_manager",
    name: { ar: "مدير عمليات الفروع", en: "Operations Manager" },
    description: { ar: "متابعة جميع الفروع، المبيعات، الكول سنتر، التوزيع، والمصنع المركزي", en: "Oversee all branches, retail sales, call center, dispatch, and central kitchen" },
    allowedPages: ["/", "/approvals", "/branch-sales", "/branch-manager", "/pos-shifts", "/call-center", "/branch-call-center-orders", "/sales", "/sales-analysis", "/inventory", "/manufacturing", "/dispatch", "/reports", "/todo"],
    allowedActions: ["reports.export", "stock.transfer", "payment.approve"],
    isSystem: true,
  },
  {
    id: "role-maintenance-manager",
    key: "maintenance_manager",
    name: { ar: "مدير التشغيل والصيانة", en: "Maintenance Manager" },
    description: { ar: "إدارة الأصول والمعدات، بلاغات الأعطال والصيانة الفنية للفروع والمطبخ المركزي", en: "Manage company assets, equipment maintenance, and technical tickets" },
    allowedPages: ["/", "/assets", "/helpdesk", "/inventory", "/todo", "/reports"],
    allowedActions: ["reports.export"],
    isSystem: true,
  },
  {
    id: "role-inventory-controller",
    key: "inventory_controller",
    name: { ar: "مراقب مخزون وجرد", en: "Inventory Controller" },
    description: { ar: "مراجعة الجرد الدوري، اعتمادات التحويلات والهالك، وضبط أرصدة الفروع والمخازن", en: "Audit stocktaking, approve transfers and wastage, and control stock levels" },
    allowedPages: ["/", "/inventory", "/manufacturing", "/purchases", "/dispatch", "/reports", "/audit"],
    allowedActions: ["stock.adjust", "stock.transfer", "stocktake.post", "reports.export"],
    isSystem: true,
  },
  {
    id: "role-payroll-officer",
    key: "payroll_officer",
    name: { ar: "أخصائي رواتب وشؤون موظفين", en: "Payroll & HR Specialist" },
    description: { ar: "إدارة الحضور والانصراف، الإجازات، مسيرات الرواتب، وملفات الموظفين", en: "Manage attendance, leave requests, payroll runs, and employee records" },
    allowedPages: ["/", "/hr", "/reports", "/todo"],
    allowedActions: ["reports.export"],
    isSystem: true,
  },
  {
    id: "role-purchase",
    key: "purchase",
    name: { ar: "المشتريات والتوريد", en: "Purchase (Procurement)" },
    description: { ar: "إصدار أوامر التوريد ومتابعة عروض أسعار الموردين وخامات الإنتاج", en: "Purchase orders, vendor relationship, quote evaluation, and procurement" },
    allowedPages: ["/", "/purchases", "/inventory", "/partners", "/reports"],
    allowedActions: ["purchase.create", "reports.export"],
    isSystem: true,
  },
  {
    id: "role-helpdesk",
    key: "helpdesk",
    name: { ar: "الدعم الفني وخدمة العملاء", en: "Helpdesk (Support)" },
    description: { ar: "استقبال وتوجيه تذاكر الدعم الفني ومتابعة طلبات العملاء والفروع", en: "Support ticketing, issue resolution, customer assistance, and branch help" },
    allowedPages: ["/", "/helpdesk", "/partners"],
    allowedActions: [],
    isSystem: true,
  },
  {
    id: "role-cto",
    key: "cto",
    name: { ar: "المدير التقني والتطوير", en: "CTO (Technology Lead)" },
    description: { ar: "الإشراف على البنية التقنية، تكاملات الـ API، أمن البيانات ونماذج الذكاء", en: "Technical infrastructure, API keys, AI module routing, and cyber compliance" },
    allowedPages: ["/", "/settings", "/ai", "/ai-modules", "/audit", "/reports"],
    allowedActions: ["ai.configure", "users.manage", "reports.export"],
    isSystem: true,
  },
  {
    id: "role-branch-manager",
    key: "branch_manager",
    name: { ar: "مدير فرع ونقاط بيع", en: "Branch Manager (Retail)" },
    description: { ar: "متابعة كاشير الفرع، المبيعات اليومية، وتحويلات المخازن الداخلية", en: "Store sales, register shifts, cash settlement, and branch replenishment" },
    allowedPages: ["/", "/pos", "/pos-shifts", "/sales", "/branch-sales", "/branch-manager", "/discounts", "/inventory", "/partners", "/reports"],
    allowedActions: ["invoice.create", "pos.shift_open", "pos.shift_close", "branch_manager.view", "stock.transfer", "stocktake.post", "reports.export"],
    isSystem: true,
  },
  {
    id: "role-manager",
    key: "manager",
    name: { ar: "مدير إدارة / تشغيل", en: "Manager (Operations)" },
    description: { ar: "إدارة العمليات التشغيلية واعتماد الخطط ومراقبة مؤشرات الأداء", en: "Department management, operations oversight, and approval workflows" },
    allowedPages: ["/", "/sales", "/discounts", "/purchases", "/inventory", "/reports", "/audit"],
    allowedActions: ["reports.export", "payment.approve"],
    isSystem: true,
  },
  {
    id: "role-chef",
    key: "chef",
    name: { ar: "شيف تصنيع وحلويات", en: "Chef (Kitchen & Pastry)" },
    description: { ar: "إدارة خطوط إنتاج الحلويات، وصفات التشغيل، واستهلاك خامات المطبخ", en: "Confectionery production runs, recipe adherence, and ingredient tracking" },
    allowedPages: ["/", "/manufacturing", "/inventory", "/purchases"],
    allowedActions: ["stock.adjust", "stock.transfer"],
    isSystem: true,
  },
  {
    id: "role-production-manager",
    key: "production_manager",
    name: { ar: "مدير الإنتاج والتصنيع", en: "Production Manager" },
    description: { ar: "إدارة خطوط مصنع الحلويات، دورة أوامر التشغيل، سحب الخامات، وتقارير الهدر والتكاليف", en: "Factory operations, work order lifecycle, raw material consumption, and yield analysis" },
    allowedPages: ["/", "/manufacturing", "/inventory", "/dispatch", "/reports", "/todo"],
    allowedActions: ["stock.adjust", "stock.transfer", "reports.export"],
    isSystem: true,
  },
  {
    id: "role-kitchen-supervisor",
    key: "kitchen_supervisor",
    name: { ar: "مشرف صالة تشغيل / شيف قسم", en: "Kitchen & Production Supervisor" },
    description: { ar: "استلام وإذن صرف خامات التشغيل، تنفيذ أوامر التشغيل اليومية، وتسجيل المنتج التام", en: "Floor operations, recipe execution, early raw material draw, and work order completion" },
    allowedPages: ["/", "/manufacturing", "/inventory", "/todo"],
    allowedActions: ["stock.adjust"],
    isSystem: true,
  },
  {
    id: "role-sales",
    key: "sales",
    name: { ar: "مبيعات وكاشير", en: "Sales (Cashier & Rep)" },
    description: { ar: "إصدار فواتير البيع للعملاء وإدارة الكاشير وتحصيل المدفوعات", en: "Point of sale invoicing, cash collection, and customer relationship" },
    allowedPages: ["/", "/pos", "/sales", "/partners"],
    allowedActions: ["invoice.create"],
    isSystem: true,
  },
  {
    id: "role-warehouse",
    key: "warehouse",
    name: { ar: "مخازن وسلاسل إمداد", en: "Warehouse (Stock & Supply)" },
    description: { ar: "استلام الشحنات، الجرد الدوري، تحويل الأصناف وتتبع الأرصدة", en: "Goods receipt, warehouse transfers, cycle count, and storage management" },
    allowedPages: ["/", "/inventory", "/purchases"],
    allowedActions: ["stock.adjust", "stock.transfer", "purchase.create"],
    isSystem: true,
  },
  {
    id: "role-driver",
    key: "driver",
    name: { ar: "سائق وتوزيع أسطول", en: "Driver (Delivery & Fleet)" },
    description: { ar: "استلام أوامر التوزيع، توصيل الشحنات، وتأكيد الاستلام من الفروع", en: "Order delivery dispatch, route navigation, and delivery proof verification" },
    allowedPages: ["/", "/dispatch"],
    allowedActions: [],
    isSystem: true,
  },
  {
    id: "role-auditor",
    key: "auditor",
    name: { ar: "مراجع داخلي وجودة", en: "Auditor (Internal Compliance)" },
    description: { ar: "فحص سجلات التدقيق، التحقق من الحركات الشاذة، والامتثال الرقابي", en: "Review audit trails, suspicious transactions, and corporate compliance" },
    allowedPages: ["/", "/audit", "/reports", "/accounting", "/sales", "/purchases"],
    allowedActions: ["reports.export"],
    isSystem: true,
  },
  {
    id: "role-assistant",
    key: "assistant",
    name: { ar: "مساعد إداري وفني", en: "Assistant (Admin/Technical)" },
    description: { ar: "الدعم المكتبي، تنظيم السجلات، وإدخال البيانات الأساسية", en: "Administrative assistance, record organization, and data entry" },
    allowedPages: ["/", "/partners", "/sales"],
    allowedActions: [],
    isSystem: true,
  },
  {
    id: "role-employee",
    key: "employee",
    name: { ar: "موظف عام", en: "Employee (Staff)" },
    description: { ar: "حساب موظف قياسي للوصول إلى لوحة التحكم والبيانات العامة", en: "Standard employee portal access" },
    allowedPages: ["/"],
    allowedActions: [],
    isSystem: true,
  },
  {
    id: "role-call-center",
    key: "call_center",
    name: { ar: "مدير وموظف كول سنتر", en: "Call Center Manager & Agent" },
    description: {
      ar: "استقبال طلبات العملاء، إدارة مناطق التوصيل، متابعة وتعديل أوردرات الفروع، والتقفيل اليومي للكول سنتر",
      en: "Take customer orders, manage delivery zones, track & edit branch orders, and run daily closing reports",
    },
    allowedPages: ["/call-center", "/customers"],
    allowedActions: ["invoice.create", "reports.export"],
    badgeClass: "bg-indigo-600/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30",
    isSystem: true,
  },
  {
    id: "role-pos-cashier",
    key: "pos_cashier",
    name: { ar: "كاشير نقطة بيع فقط", en: "POS Cashier (POS Terminal Only)" },
    description: {
      ar: "صلاحية وصول حصرية ومقيدة لشاشة نقطة البيع (POS) فقط مع حظر كافة أقسام وموديلات النظام الأخرى",
      en: "Exclusive access strictly limited to the POS screen only, blocking all other ERP modules",
    },
    allowedPages: ["/pos"],
    allowedActions: ["invoice.create"],
    badgeClass: "bg-emerald-600/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
    isSystem: true,
  },
];

export interface UserItem {
  id: string;
  name: Bi;
  email: string;
  avatar?: string | undefined;
  departmentId: string;
  positionId: string;
  branch?: string | undefined;
  role: AppUserRole;
  allowedPages: string[];
  allowedActions: string[];
  status: "active" | "inactive";
  lastActive: string;
  sidebarVisible: boolean;
  employeeId?: string | undefined;
  employeeCode?: string | undefined;
  erpPassword?: string | undefined;
  helpdeskScope?: "branch_only" | "own_created_only" | "assigned_to_me_only" | "all_tickets" | undefined;
  helpdeskBranch?: string | undefined;
}

export const users: UserItem[] = [
  {
    id: "usr-pos-cashier",
    name: { ar: "كاشير نقطة البيع", en: "POS Cashier" },
    email: "cashier@wazeer-elhelw.com",
    departmentId: "dept-retail",
    positionId: "pos-cashier-rep",
    role: "pos_cashier",
    allowedPages: ["/pos"],
    allowedActions: ["invoice.create"],
    status: "active",
    lastActive: "الآن / Active",
    sidebarVisible: false,
  },
  {
    id: "usr-1",
    name: { ar: "وزير الحلو", en: "Hafez Rahim" },
    email: "hafez@wazeer-elhelw.com",
    departmentId: "dept-exec",
    positionId: "pos-gm",
    role: "admin",
    allowedPages: ["/", "/pos", "/sales", "/discounts", "/purchases", "/accounting", "/inventory", "/manufacturing", "/dispatch", "/partners", "/hr", "/reports", "/audit", "/ai", "/ai-modules", "/settings"],
    allowedActions: ["invoice.create", "invoice.delete", "purchase.create", "payment.approve", "accounting.edit", "stock.adjust", "stock.transfer", "reports.export", "users.manage", "ai.configure"],
    status: "active",
    lastActive: "الآن / Just now",
    sidebarVisible: true,
  },
  {
    id: "usr-2",
    name: { ar: "أحمد سالم", en: "Ahmed Salem" },
    email: "a.salem@wazeer-elhelw.com",
    departmentId: "dept-retail",
    positionId: "pos-branch-mgr",
    role: "sales",
    allowedPages: ["/", "/pos", "/sales", "/discounts", "/inventory", "/partners", "/ai"],
    allowedActions: ["invoice.create", "stock.transfer"],
    status: "active",
    lastActive: "منذ 15 دقيقة / 15m ago",
    sidebarVisible: true,
  },
  {
    id: "usr-3",
    name: { ar: "منى خليل", en: "Mona Khalil" },
    email: "m.khalil@wazeer-elhelw.com",
    departmentId: "dept-finance",
    positionId: "pos-cfo",
    role: "accountant",
    allowedPages: ["/", "/sales", "/purchases", "/accounting", "/reports", "/audit", "/ai"],
    allowedActions: ["invoice.create", "payment.approve", "accounting.edit", "reports.export"],
    status: "active",
    lastActive: "منذ 32 دقيقة / 32m ago",
    sidebarVisible: true,
  },
  {
    id: "usr-4",
    name: { ar: "طارق فؤاد", en: "Tarek Fouad" },
    email: "t.fouad@wazeer-elhelw.com",
    departmentId: "dept-supply",
    positionId: "pos-storekeeper",
    role: "warehouse",
    allowedPages: ["/", "/purchases", "/inventory", "/ai"],
    allowedActions: ["purchase.create", "stock.adjust", "stock.transfer"],
    status: "active",
    lastActive: "منذ ساعتين / 2h ago",
    sidebarVisible: true,
  },
  {
    id: "usr-5",
    name: { ar: "سارة نبيل", en: "Sarah Nabil" },
    email: "s.nabil@wazeer-elhelw.com",
    departmentId: "dept-qc",
    positionId: "pos-auditor",
    role: "auditor",
    allowedPages: ["/", "/reports", "/audit", "/sales", "/purchases", "/accounting", "/ai"],
    allowedActions: ["reports.export"],
    status: "active",
    lastActive: "أمس / Yesterday",
    sidebarVisible: false,
  },
];

export interface AiModuleItem {
  id: string;
  name: Bi;
  provider: "openai" | "anthropic" | "gemini" | "ollama" | "deepseek";
  model: string;
  apiKey: string;
  agentRole: "orchestrator" | "sales" | "inventory" | "finance" | "audit" | "kitchen";
  roleLabel: Bi;
  systemPrompt: string;
  allowedTools: string[];
  temperature: number;
  status: "active" | "idle" | "testing";
  totalRuns: number;
}

export const aiModules: AiModuleItem[] = [
  {
    id: "mod-hafez",
    name: { ar: "حافظ — منسق العمليات العام", en: "Hafez — Executive Orchestrator" },
    provider: "openai",
    model: "gpt-4o",
    apiKey: "sk-proj-wzr-884920482910xxxx",
    agentRole: "orchestrator",
    roleLabel: { ar: "المنسق التنفيذي المساعد", en: "Executive Orchestrator" },
    systemPrompt: "أنت المنسق التنفيذي الذكي لسلسلة حلويات وزير الحلو، تتولى تحليل استفسارات الإدارة وتوزيع المهام على وكلاء المبيعات، الحسابات، والمخزون.",
    allowedTools: ["query_financials", "delegate_task", "generate_ceo_brief", "check_system_health"],
    temperature: 0.2,
    status: "active",
    totalRuns: 1420,
  },
  {
    id: "mod-sales",
    name: { ar: "وكيل مبيعات وزير الحلو", en: "Wazeer Sales & Catering Agent" },
    provider: "gemini",
    model: "gemini-3.8-flash",
    apiKey: typeof atob !== "undefined" ? atob("QVEuQWI4Uk42SjFzZkVBYUI0QjlnckgxaWVOQ2xyUGczc1Z3elVvQXVIMkRIMmNEWG9sb2c=") : "",
    agentRole: "sales",
    roleLabel: { ar: "أخصائي فواتير وحفلات وتوريد", en: "Sales & Catering Specialist" },
    systemPrompt: "متخصص في تسعير طلبيات الحفلات لوزير الحلو، واحتساب الخصومات التجارية للفنادق، وإصدار الفواتير الإلكترونية المعتمدة.",
    allowedTools: ["create_invoice", "check_party_credit", "apply_discount", "print_receipt"],
    temperature: 0.3,
    status: "active",
    totalRuns: 934,
  },
  {
    id: "mod-kitchen",
    name: { ar: "وكيل المطبخ والمخزون الذكي", en: "Kitchen & Inventory Predictor" },
    provider: "anthropic",
    model: "claude-3-5-sonnet-20241022",
    apiKey: "sk-ant-api03-wzr-482019xxxx",
    agentRole: "kitchen",
    roleLabel: { ar: "مراقب خامات وإنتاج الحلويات", en: "Confectionery Batch & Stock Monitor" },
    systemPrompt: "يراقب معدلات استهلاك خامات النوتيلا، البستاشيو، الكريمة اللباني، وحليب المزارع للتنبؤ باحتياجات المطبخ المركزي قبل نفادها.",
    allowedTools: ["check_stock", "predict_shortages", "draft_purchase_order", "transfer_stock"],
    temperature: 0.1,
    status: "active",
    totalRuns: 612,
  },
  {
    id: "mod-finance",
    name: { ar: "وكيل الحسابات والضرائب", en: "Finance, COA & Tax Agent" },
    provider: "openai",
    model: "gpt-4o-mini",
    apiKey: "sk-proj-wzr-fin-910283xxxx",
    agentRole: "finance",
    roleLabel: { ar: "مراقب القيود ومطابقة الحسابات", en: "Ledger Auditor & Tax Compliance" },
    systemPrompt: "يتأكد من توازن القيود المحاسبية، وتطبيق ضريبة القيمة المضافة 14% على أصناف الحلويات، ومطابقة كشوف حسابات البنوك.",
    allowedTools: ["validate_journal", "calculate_vat", "audit_cash_flow", "reconcile_bank"],
    temperature: 0.1,
    status: "active",
    totalRuns: 785,
  },
  {
    id: "mod-audit",
    name: { ar: "وكيل الرقابة وكشف الاحتيال", en: "Audit & Risk Sentinel" },
    provider: "deepseek",
    model: "deepseek-chat",
    apiKey: "sk-ds-wzr-82910482xxxx",
    agentRole: "audit",
    roleLabel: { ar: "حارس الأمان والعمليات الشاذة", en: "Security & Fraud Sentinel" },
    systemPrompt: "يراقب فورياً أي فواتير ملغاة، تعديلات يدوية على أسعار حلويات وزير الحلو، أو مدفوعات لموردين تتجاوز حدود الاعتماد.",
    allowedTools: ["scan_audit_log", "flag_suspicious_entry", "freeze_transaction", "notify_compliance"],
    temperature: 0.0,
    status: "active",
    totalRuns: 430,
  },
];
