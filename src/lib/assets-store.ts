import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";

// ==========================================
// 1. Types & Enums
// ==========================================

export type AssetCategory =
  | "pc_desktop"
  | "laptop"
  | "mobile_phone"
  | "sim_card"
  | "printer_scanner"
  | "monitor"
  | "tablet"
  | "network_router"
  | "server"
  | "accessories"
  | "office_equipment"
  | "other";

export type AssetStatus =
  | "available"
  | "assigned"
  | "under_maintenance"
  | "damaged"
  | "lost"
  | "retired";

export type AssetCondition =
  | "new"
  | "excellent"
  | "good"
  | "fair"
  | "poor"
  | "damaged";

export type MaintenanceType =
  | "preventive"
  | "corrective"
  | "upgrade"
  | "inspection"
  | "repair";

export type MaintenanceStatus =
  | "scheduled"
  | "in_progress"
  | "completed"
  | "cancelled";

export interface CustomSpecs {
  cpu?: string;
  ram?: string;
  storage?: string;
  os?: string;
  graphics?: string;
  ipAddress?: string;
  macAddress?: string;
  carrier?: string;
  phoneNumber?: string;
  iccid?: string;
  packagePlan?: string;
  cartridgeType?: string;
  printType?: string;
  paperSize?: string;
  screenSize?: string;
  resolution?: string;
  ports?: string;
  wifiStandard?: string;
  serverRole?: string;
  raidConfig?: string;
  imei2?: string;
  color?: string;
  [key: string]: any;
}

export interface AssetRecord {
  id: string;
  assetTag: string; // AST-0001
  name: { ar: string; en: string };
  categoryId: AssetCategory;
  brand: string;
  model: string;
  serialNumber?: string;
  imei?: string;
  assignedEmployeeId?: string;
  assignedEmployeeName?: string;
  departmentId?: string;
  departmentName?: string;
  locationId?: string;
  locationName?: string;
  purchaseDate?: string; // YYYY-MM-DD
  warrantyExpiry?: string; // YYYY-MM-DD
  purchasePrice: number;
  condition: AssetCondition;
  status: AssetStatus;
  supplier?: string;
  invoiceRef?: string;
  imageUrl?: string;
  customSpecs: CustomSpecs;
  notes?: string;
  assignedAt?: string;
  expectedReturnDate?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AssetAssignment {
  id: string;
  assetId: string;
  employeeId?: string;
  employeeName: string;
  department?: string;
  assignedBy?: string;
  assignedAt: string;
  expectedReturnDate?: string;
  returnedAt?: string;
  returnedBy?: string;
  conditionAtAssignment: AssetCondition;
  conditionAtReturn?: AssetCondition;
  handoverNotes?: string;
  returnNotes?: string;
  status: "active" | "returned" | "transferred";
  createdAt: string;
}

export interface AssetMaintenance {
  id: string;
  assetId: string;
  maintenanceType: MaintenanceType;
  title: string;
  description?: string;
  vendorServiceCenter?: string;
  cost: number;
  startDate: string;
  completionDate?: string;
  status: MaintenanceStatus;
  nextScheduledDate?: string;
  performedBy?: string;
  notes?: string;
  createdAt: string;
}

export interface AssetHistory {
  id: string;
  assetId: string;
  action:
    | "created"
    | "updated"
    | "assigned"
    | "transferred"
    | "returned"
    | "maintenance"
    | "retired"
    | "status_change";
  details: string;
  performedBy: string;
  createdAt: string;
}

// ==========================================
// 2. Category Metadata & Dictionaries
// ==========================================

export const ASSET_CATEGORIES: {
  id: AssetCategory;
  name: { ar: string; en: string };
  icon: string;
  color: string;
  prefix: string;
}[] = [
  { id: "pc_desktop", name: { ar: "كمبيوتر مكتبي (PC)", en: "Desktop PC" }, icon: "🖥️", color: "text-blue-600 bg-blue-500/10 border-blue-500/20", prefix: "PC-" },
  { id: "laptop", name: { ar: "لابتوب محمول (Laptop)", en: "Laptop" }, icon: "💻", color: "text-indigo-600 bg-indigo-500/10 border-indigo-500/20", prefix: "LAP-" },
  { id: "mobile_phone", name: { ar: "هاتف ذكي (Mobile)", en: "Mobile Phone" }, icon: "📱", color: "text-emerald-600 bg-emerald-500/10 border-emerald-500/20", prefix: "PHN-" },
  { id: "sim_card", name: { ar: "شريحة اتصال / داتا (SIM)", en: "SIM Card" }, icon: "📶", color: "text-amber-600 bg-amber-500/10 border-amber-500/20", prefix: "SIM-" },
  { id: "printer_scanner", name: { ar: "طابعة وماسح (Printer)", en: "Printer & Scanner" }, icon: "🖨️", color: "text-teal-600 bg-teal-500/10 border-teal-500/20", prefix: "PRN-" },
  { id: "monitor", name: { ar: "شاشة عرض (Monitor)", en: "Monitor" }, icon: "🖥️", color: "text-cyan-600 bg-cyan-500/10 border-cyan-500/20", prefix: "MON-" },
  { id: "tablet", name: { ar: "تابلت لوحي (Tablet)", en: "Tablet" }, icon: "📲", color: "text-purple-600 bg-purple-500/10 border-purple-500/20", prefix: "TAB-" },
  { id: "network_router", name: { ar: "راوتر وشبكات (Router)", en: "Network Router" }, icon: "🌐", color: "text-sky-600 bg-sky-500/10 border-sky-500/20", prefix: "NET-" },
  { id: "server", name: { ar: "خادم وسيرفر (Server)", en: "Server" }, icon: "🗄️", color: "text-violet-600 bg-violet-500/10 border-violet-500/20", prefix: "SRV-" },
  { id: "accessories", name: { ar: "ملحقات وكيبورد (Accessories)", en: "Accessories" }, icon: "⌨️", color: "text-slate-600 bg-slate-500/10 border-slate-500/20", prefix: "ACC-" },
  { id: "office_equipment", name: { ar: "معدات مكتبية (Office Equip)", en: "Office Equipment" }, icon: "📠", color: "text-fuchsia-600 bg-fuchsia-500/10 border-fuchsia-500/20", prefix: "OFF-" },
  { id: "other", name: { ar: "أصول أخرى (Other)", en: "Other Assets" }, icon: "📦", color: "text-neutral-600 bg-neutral-500/10 border-neutral-500/20", prefix: "AST-" },
];

export const ASSET_STATUSES: {
  id: AssetStatus;
  name: { ar: string; en: string };
  badgeClass: string;
  dotColor: string;
}[] = [
  { id: "available", name: { ar: "متاح بالمخزن", en: "Available" }, badgeClass: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30", dotColor: "bg-emerald-500" },
  { id: "assigned", name: { ar: "معهود لموظف", en: "Assigned" }, badgeClass: "bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30", dotColor: "bg-blue-500" },
  { id: "under_maintenance", name: { ar: "تحت الصيانة", en: "Under Maintenance" }, badgeClass: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30", dotColor: "bg-amber-500" },
  { id: "damaged", name: { ar: "معطل / تالف", en: "Damaged" }, badgeClass: "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30", dotColor: "bg-rose-500" },
  { id: "lost", name: { ar: "مفقود", en: "Lost" }, badgeClass: "bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30", dotColor: "bg-purple-500" },
  { id: "retired", name: { ar: "مكهن / خارج الخدمة", en: "Retired" }, badgeClass: "bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30", dotColor: "bg-slate-400" },
];

export const ASSET_CONDITIONS: {
  id: AssetCondition;
  name: { ar: string; en: string };
  color: string;
}[] = [
  { id: "new", name: { ar: "جديد بالكرتونة", en: "Brand New" }, color: "text-emerald-600 bg-emerald-500/10 border-emerald-500/30" },
  { id: "excellent", name: { ar: "حالة ممتازة", en: "Excellent" }, color: "text-teal-600 bg-teal-500/10 border-teal-500/30" },
  { id: "good", name: { ar: "جيد جداً", en: "Good" }, color: "text-blue-600 bg-blue-500/10 border-blue-500/30" },
  { id: "fair", name: { ar: "مقبول / مستعمل", en: "Fair" }, color: "text-amber-600 bg-amber-500/10 border-amber-500/30" },
  { id: "poor", name: { ar: "متهالك", en: "Poor" }, color: "text-orange-600 bg-orange-500/10 border-orange-500/30" },
  { id: "damaged", name: { ar: "تالف وغير صالح", en: "Damaged" }, color: "text-rose-600 bg-rose-500/10 border-rose-500/30" },
];

// ==========================================
// 3. Realistic Seed Data for Wazeer El-Helw
// ==========================================

const SEED_ASSETS: AssetRecord[] = [
  {
    id: "ast-001",
    assetTag: "AST-0001",
    name: { ar: "لابتوب ديل لاتيتيود 5540", en: "Laptop" },
    categoryId: "laptop",
    brand: "Dell",
    model: "Dell Latitude 5540",
    serialNumber: "DL5540-9K3B7",
    assignedEmployeeId: "emp-001",
    assignedEmployeeName: "Ahmed Hassan",
    departmentId: "dept-it",
    departmentName: "IT",
    locationId: "loc-cairo",
    locationName: "Cairo Office",
    purchaseDate: "2024-05-15",
    warrantyExpiry: "2027-05-15",
    purchasePrice: 42500,
    condition: "excellent",
    status: "assigned",
    supplier: "شركة راية للتوزيع (Raya Trade)",
    invoiceRef: "INV-RAYA-9921",
    imageUrl: "https://images.unsplash.com/photo-1588872657578-7efd1f1555ed?w=600&auto=format&fit=crop&q=80",
    customSpecs: {
      cpu: "Intel Core i7-1365U",
      ram: "32 GB DDR5",
      storage: "1 TB NVMe SSD",
      os: "Windows 11 Pro",
    },
    notes: "جهاز رئيسي لمهندس تكنولوجيا المعلومات",
    assignedAt: "2024-05-20T09:00:00Z",
    createdAt: "2024-05-15T10:00:00Z",
    updatedAt: "2024-05-20T09:00:00Z",
  },
  {
    id: "ast-002",
    assetTag: "AST-0002",
    name: { ar: "كمبيوتر مكتبي HP ProDesk", en: "Desktop PC" },
    categoryId: "pc_desktop",
    brand: "HP",
    model: "HP ProDesk 400 G9",
    serialNumber: "HPD400-1A8F2",
    assignedEmployeeId: "emp-002",
    assignedEmployeeName: "Sara Mohamed",
    departmentId: "dept-ops",
    departmentName: "Operations",
    locationId: "loc-cairo",
    locationName: "Cairo Office",
    purchaseDate: "2025-01-10",
    warrantyExpiry: "2028-01-10",
    purchasePrice: 28400,
    condition: "good",
    status: "assigned",
    supplier: "مترو للتكنولوجيا ومهمات المكاتب",
    invoiceRef: "INV-MTR-4431",
    imageUrl: "https://images.unsplash.com/photo-1593640408182-31c70c8268f5?w=600&auto=format&fit=crop&q=80",
    customSpecs: {
      cpu: "Intel Core i5-12500",
      ram: "16 GB DDR4",
      storage: "512 GB SSD",
      os: "Windows 11 Pro",
    },
    notes: "محطة عمل فريق العمليات والتشغيل المركزي",
    assignedAt: "2025-01-15T08:00:00Z",
    createdAt: "2025-01-10T11:00:00Z",
    updatedAt: "2025-01-15T08:00:00Z",
  },
  {
    id: "ast-003",
    assetTag: "AST-0003",
    name: { ar: "آيفون 15 مبيعات", en: "iPhone 15" },
    categoryId: "mobile_phone",
    brand: "Apple",
    model: "Apple iPhone 15",
    serialNumber: "SN-AP-IPH15-99",
    imei: "356781234567890",
    assignedEmployeeId: "emp-003",
    assignedEmployeeName: "Omar Khaled",
    departmentId: "dept-sales",
    departmentName: "Sales",
    locationId: "loc-giza",
    locationName: "Giza Office",
    purchaseDate: "2024-10-20",
    warrantyExpiry: "2027-10-20",
    purchasePrice: 48000,
    condition: "excellent",
    status: "assigned",
    supplier: "تريد لاين (Tradeline)",
    invoiceRef: "INV-TL-88912",
    imageUrl: "https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?w=600&auto=format&fit=crop&q=80",
    customSpecs: {
      storage: "256 GB",
      color: "Black",
      phoneNumber: "01099238841",
    },
    notes: "عهدة مبيعات واتصال مع العملاء وكبار الشركاء",
    assignedAt: "2024-10-25T10:00:00Z",
    createdAt: "2024-10-20T09:00:00Z",
    updatedAt: "2024-10-25T10:00:00Z",
  },
  {
    id: "ast-004",
    assetTag: "AST-0004",
    name: { ar: "شريحة بيانات فودافون", en: "SIM Card" },
    categoryId: "sim_card",
    brand: "Vodafone",
    model: "Vodafone",
    serialNumber: "ICCID: 8920023412345678901",
    assignedEmployeeId: "emp-004",
    assignedEmployeeName: "Nancy Adel",
    departmentId: "dept-sales",
    departmentName: "Sales",
    locationId: "loc-cairo",
    locationName: "Cairo Office",
    purchaseDate: "2025-01-01",
    warrantyExpiry: "",
    purchasePrice: 300,
    condition: "good",
    status: "assigned",
    supplier: "فودافون مصر — قطاع الشركات",
    invoiceRef: "VF-CORP-2025-01",
    imageUrl: "https://images.unsplash.com/photo-1563770660941-20978e870e26?w=600&auto=format&fit=crop&q=80",
    customSpecs: {
      carrier: "Vodafone",
      phoneNumber: "01004552211",
      iccid: "8920023412345678901",
      packagePlan: "Vodafone Business 50GB",
    },
    notes: "شريحة اتصال وبيانات لفريق المبيعات",
    assignedAt: "2025-01-05T08:30:00Z",
    createdAt: "2025-01-01T12:00:00Z",
    updatedAt: "2025-01-05T08:30:00Z",
  },
  {
    id: "ast-005",
    assetTag: "AST-0005",
    name: { ar: "طابعة إتش بي ليزر", en: "Printer" },
    categoryId: "printer_scanner",
    brand: "HP",
    model: "HP LaserJet Pro M404",
    serialNumber: "CNB2M4X9Q",
    departmentId: "dept-it",
    departmentName: "IT",
    locationId: "loc-cairo",
    locationName: "Cairo Office",
    purchaseDate: "2024-06-30",
    warrantyExpiry: "2027-06-30",
    purchasePrice: 16500,
    condition: "good",
    status: "available",
    supplier: "إيجي تك سيستمز للمدفوعات",
    invoiceRef: "INV-EGY-3312",
    imageUrl: "https://images.unsplash.com/photo-1612815154858-60aa4c59eaa6?w=600&auto=format&fit=crop&q=80",
    customSpecs: {
      ipAddress: "192.168.1.150",
      printType: "Laser Monochromatic",
      cartridgeType: "HP 58A / 58X",
    },
    notes: "طابعة مكتبية جاهزة بالمخزن الفني للتسليم",
    createdAt: "2024-06-30T09:00:00Z",
    updatedAt: "2024-06-30T09:00:00Z",
  },
  {
    id: "ast-006",
    assetTag: "AST-0006",
    name: { ar: "شاشة ديل 27 بوصة", en: "Monitor 27\"" },
    categoryId: "monitor",
    brand: "Dell",
    model: "Dell P2723D",
    serialNumber: "DL-M27-7789",
    departmentId: "dept-it",
    departmentName: "IT",
    locationId: "loc-cairo",
    locationName: "Cairo Office",
    purchaseDate: "2024-04-12",
    warrantyExpiry: "2027-04-12",
    purchasePrice: 12800,
    condition: "fair",
    status: "under_maintenance",
    supplier: "شركة راية للتوزيع",
    invoiceRef: "INV-RAYA-4410",
    imageUrl: "https://images.unsplash.com/photo-1527443224154-c4a3942d3acf?w=600&auto=format&fit=crop&q=80",
    customSpecs: {
      resolution: "2560 x 1440 QHD 2K",
      refreshRate: "60Hz IPS",
      ports: "HDMI, DP, USB-C Hub",
    },
    notes: "تم إرسالها لمركز خدمة ديل لاستبدال منفذ العرض (تحت الصيانة)",
    createdAt: "2024-04-12T10:00:00Z",
    updatedAt: "2024-04-12T10:00:00Z",
  },
  {
    id: "ast-007",
    assetTag: "AST-0007",
    name: { ar: "لابتوب لينوفو ثينك باد", en: "Laptop" },
    categoryId: "laptop",
    brand: "Lenovo",
    model: "Lenovo ThinkPad E16",
    serialNumber: "LNV-E16-4456",
    locationId: "loc-storage",
    locationName: "Storage",
    purchaseDate: "2021-02-10",
    warrantyExpiry: "",
    purchasePrice: 22000,
    condition: "poor",
    status: "retired",
    supplier: "النيل لتكنولوجيا الحواسب",
    invoiceRef: "INV-NL-1029",
    imageUrl: "https://images.unsplash.com/photo-1541807084-5c52b6b3adef?w=600&auto=format&fit=crop&q=80",
    customSpecs: {
      cpu: "Intel Core i5-1135G7",
      ram: "8 GB",
      storage: "256 GB SSD",
      os: "Windows 10 Pro",
    },
    notes: "جهاز مكّهن (Retired) ومودع بمستودع الخردة بعد انتهاء عمره الافتراضي",
    createdAt: "2021-02-10T10:00:00Z",
    updatedAt: "2024-01-10T10:00:00Z",
  },
  {
    id: "ast-031",
    assetTag: "AST-0031",
    name: { ar: "لابتوب ديل لاتيتيود 5430", en: "Dell Latitude 5430" },
    categoryId: "laptop",
    brand: "Dell",
    model: "Dell Latitude 5430",
    serialNumber: "DL5430-8812B",
    assignedEmployeeName: "حسام الدين فهمي",
    departmentName: "IT",
    locationName: "Cairo Office",
    purchaseDate: "2024-12-08",
    warrantyExpiry: new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10), // In 15 days
    purchasePrice: 38000,
    condition: "good",
    status: "assigned",
    notes: "ينتهي الضمان خلال 15 يوماً - يحتاج تجديد عقد الدعم الفني",
    createdAt: "2024-12-08T10:00:00Z",
    updatedAt: "2024-12-08T10:00:00Z",
  },
  {
    id: "ast-074",
    assetTag: "AST-0074",
    name: { ar: "طابعة إتش بي ليزر M404", en: "HP LaserJet M404" },
    categoryId: "printer_scanner",
    brand: "HP",
    model: "HP LaserJet M404",
    serialNumber: "CNB2-7721A",
    departmentName: "Operations",
    locationName: "Cairo Office",
    purchaseDate: "2024-12-15",
    warrantyExpiry: new Date(Date.now() + 22 * 86400000).toISOString().slice(0, 10), // In 22 days
    purchasePrice: 15200,
    condition: "good",
    status: "available",
    notes: "ينتهي الضمان خلال 22 يوماً",
    createdAt: "2024-12-15T10:00:00Z",
    updatedAt: "2024-12-15T10:00:00Z",
  },
  {
    id: "ast-102",
    assetTag: "AST-0102",
    name: { ar: "آيفون 14", en: "iPhone 14" },
    categoryId: "mobile_phone",
    brand: "Apple",
    model: "iPhone 14",
    serialNumber: "SN-AP-IPH14-55",
    imei: "359920198827110",
    assignedEmployeeName: "محمود الشامي",
    departmentName: "Sales",
    locationName: "Giza Office",
    purchaseDate: "2024-12-21",
    warrantyExpiry: new Date(Date.now() + 28 * 86400000).toISOString().slice(0, 10), // In 28 days
    purchasePrice: 41000,
    condition: "good",
    status: "assigned",
    notes: "ينتهي الضمان خلال 28 يوماً",
    createdAt: "2024-12-21T10:00:00Z",
    updatedAt: "2024-12-21T10:00:00Z",
  },
  {
    id: "ast-004",
    assetTag: "AST-0004",
    name: { ar: "شريحة بيانات وإنترنت لأسطول التوزيع", en: "Vodafone Corporate Data SIM" },
    categoryId: "sim_card",
    brand: "Vodafone Egypt",
    model: "Business 4G LTE SIM",
    serialNumber: "SIM-VF-00441",
    assignedEmployeeId: "emp-004",
    assignedEmployeeName: "سامح التابعي (سائق توزيع)",
    departmentId: "dept-fleet",
    departmentName: "الحركة والتوزيع والأسطول",
    locationId: "loc-wh-central",
    locationName: "المخزن والمصنع المركزي",
    purchaseDate: "2025-01-01",
    warrantyExpiry: "2027-01-01",
    purchasePrice: 250,
    condition: "good",
    status: "assigned",
    supplier: "فودافون مصر — قطاع الشركات",
    invoiceRef: "VF-CORP-2025-01",
    imageUrl: "https://images.unsplash.com/photo-1563770660941-20978e870e26?w=600&auto=format&fit=crop&q=80",
    customSpecs: {
      carrier: "فودافون (Vodafone)",
      phoneNumber: "01004552211",
      iccid: "8920021008746352918F",
      packagePlan: "باقة أعمال 50 جيجا + 3000 دقيقة فودافون",
    },
    notes: "مركبة على جهاز الملاحة وتتبع حرارة تبريد الحلويات بالشاحنة",
    assignedAt: "2025-01-05T08:30:00Z",
    createdAt: "2025-01-01T12:00:00Z",
    updatedAt: "2025-01-05T08:30:00Z",
  },
  {
    id: "ast-005",
    assetTag: "AST-0005",
    name: { ar: "طابعة فواتير إبسون حرارية فرع الكوربة", en: "Epson TM-T88VI Receipt Printer" },
    categoryId: "printer_scanner",
    brand: "Epson",
    model: "TM-T88VI (Thermal 80mm)",
    serialNumber: "SN-EPSON-882194",
    departmentId: "dept-retail",
    departmentName: "المبيعات ونقاط البيع",
    locationId: "loc-korba",
    locationName: "فرع الكوربة — مصر الجديدة",
    purchaseDate: "2024-08-14",
    warrantyExpiry: "2026-08-14",
    purchasePrice: 11500,
    condition: "excellent",
    status: "assigned",
    assignedEmployeeName: "نقطة بيع فرع الكوربة (POS 1)",
    supplier: "إيجي تك سيستمز للمدفوعات",
    invoiceRef: "INV-EGY-3312",
    imageUrl: "https://images.unsplash.com/photo-1612815154858-60aa4c59eaa6?w=600&auto=format&fit=crop&q=80",
    customSpecs: {
      ipAddress: "192.168.10.120",
      printType: "Thermal Direct (350mm/sec)",
      paperSize: "80mm Thermal Roll",
      cartridgeType: "لا يوجد (ورق حراري مباشر)",
    },
    notes: "طباعة صامتة عالية السرعة متصلة بـ LAN وشبكة الكاشير",
    assignedAt: "2024-08-20T10:00:00Z",
    createdAt: "2024-08-14T09:00:00Z",
    updatedAt: "2024-08-20T10:00:00Z",
  },
  {
    id: "ast-006",
    assetTag: "AST-0006",
    name: { ar: "طابعة باركود وتكويد الخامات زيبرا", en: "Zebra ZD421 Barcode Printer" },
    categoryId: "printer_scanner",
    brand: "Zebra",
    model: "ZD421t (Thermal Transfer)",
    serialNumber: "SN-ZBR-ZD421-509",
    departmentId: "dept-inventory",
    departmentName: "إدارة المخازن والمشتريات",
    locationId: "loc-wh-central",
    locationName: "المستودع الرئيسي والمصنع",
    purchaseDate: "2024-09-22",
    warrantyExpiry: "2026-09-22",
    purchasePrice: 16800,
    condition: "new",
    status: "available",
    supplier: "باركود مصر للحلول الصناعية",
    invoiceRef: "INV-BC-1109",
    imageUrl: "https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=600&auto=format&fit=crop&q=80",
    customSpecs: {
      ipAddress: "192.168.1.180",
      printType: "Thermal Transfer / Direct",
      paperSize: "ستيكر باركود 50x30 مم و 38x25 مم",
      cartridgeType: "ريزون ريبون (Wax/Resin Ribbon)",
    },
    notes: "متاحة في مستودع الخامات لطباعة باركودات الأصناف وأرقام التشغيل",
    createdAt: "2024-09-22T10:00:00Z",
    updatedAt: "2024-09-22T10:00:00Z",
  },
  {
    id: "ast-007",
    assetTag: "AST-0007",
    name: { ar: "خادم السيرفر الرئيسي وقاعدة بيانات ERP", en: "Dell PowerEdge R450 Rack Server" },
    categoryId: "server",
    brand: "Dell",
    model: "PowerEdge R450 1U Rack",
    serialNumber: "SN-DELL-R450-SRV01",
    departmentId: "dept-it",
    departmentName: "تكنولوجيا المعلومات والتحول الرقمي",
    locationId: "loc-server-room",
    locationName: "غرفة الخوادم الرئيسية (Data Center)",
    purchaseDate: "2024-05-10",
    warrantyExpiry: "2029-05-10",
    purchasePrice: 185000,
    condition: "excellent",
    status: "assigned",
    assignedEmployeeName: "إدارة الـ IT والخوادم",
    supplier: "الشركة الهندسية للأنظمة المتكاملة",
    invoiceRef: "INV-ENG-00821",
    imageUrl: "https://images.unsplash.com/photo-1558494949-ef010cbdcc31?w=600&auto=format&fit=crop&q=80",
    customSpecs: {
      cpu: "Dual Intel Xeon Silver 4314 (32 vCPUs)",
      ram: "128 GB ECC Registered DDR4",
      storage: "4x 1.92TB Enterprise NVMe SSD (RAID 10)",
      raidConfig: "PERC H755 Front SAS/SATA/NVMe RAID",
      ipAddress: "192.168.1.10",
      serverRole: "Production ERP & Central PostgreSQL Cluster",
    },
    notes: "الخادم الأساسي لمنظومة وزير الحلو المتكاملة مع مزود طاقة ثنائي UPS",
    assignedAt: "2024-05-15T08:00:00Z",
    createdAt: "2024-05-10T11:00:00Z",
    updatedAt: "2024-05-15T08:00:00Z",
  },
  {
    id: "ast-008",
    assetTag: "AST-0008",
    name: { ar: "راوتر سيسكو المركزي للربط بين الفروع VPN", en: "Cisco RV345 Dual WAN Router" },
    categoryId: "network_router",
    brand: "Cisco",
    model: "RV345 Dual WAN Gigabit VPN",
    serialNumber: "SN-CSCO-RV345-091",
    departmentId: "dept-it",
    departmentName: "تكنولوجيا المعلومات",
    locationId: "loc-server-room",
    locationName: "غرفة الخوادم الرئيسية",
    purchaseDate: "2024-06-01",
    warrantyExpiry: "2027-06-01",
    purchasePrice: 28500,
    condition: "good",
    status: "assigned",
    assignedEmployeeName: "فريق الشبكات والدعم الفني",
    supplier: "ألفا للشبكات وتأمين البيانات",
    invoiceRef: "INV-ALPHA-6612",
    imageUrl: "https://images.unsplash.com/photo-1544197150-b99a580bb7a8?w=600&auto=format&fit=crop&q=80",
    customSpecs: {
      ipAddress: "192.168.1.1",
      macAddress: "70:69:79:3A:42:01",
      ports: "16x Gigabit LAN + 2x Gigabit WAN (Failover)",
      wifiStandard: "Gigabit Ethernet Hardware Firewall",
    },
    notes: "يوفر أنفاق IPsec VPN مشفرة مع الـ 15 فرعاً ومربوط بخطي ألياف ضوئية",
    assignedAt: "2024-06-05T09:00:00Z",
    createdAt: "2024-06-01T10:00:00Z",
    updatedAt: "2024-06-05T09:00:00Z",
  },
  {
    id: "ast-009",
    assetTag: "AST-0009",
    name: { ar: "شاشة ألترا شارب ديل 27 بوصة للمدير المالي", en: "Dell UltraSharp 27 4K Monitor" },
    categoryId: "monitor",
    brand: "Dell",
    model: "UltraSharp U2723QE 4K IPS",
    serialNumber: "SN-DELL-MON-4412",
    assignedEmployeeId: "emp-005",
    assignedEmployeeName: "نادية عبد الرحمن (المدير المالي CFO)",
    departmentId: "dept-finance",
    departmentName: "الإدارة المالية والمحاسبة",
    locationId: "loc-hq",
    locationName: "المقر الرئيسي — المكتب المالي",
    purchaseDate: "2024-10-15",
    warrantyExpiry: "2027-10-15",
    purchasePrice: 22000,
    condition: "excellent",
    status: "assigned",
    supplier: "شركة راية للتوزيع",
    invoiceRef: "INV-RAYA-1049",
    imageUrl: "https://images.unsplash.com/photo-1527443224154-c4a3942d3acf?w=600&auto=format&fit=crop&q=80",
    customSpecs: {
      screenSize: "27 Inch 4K UHD (3840x2160)",
      resolution: "4K IPS Black Technology",
      ports: "USB-C 90W Hub, HDMI 2.0, DisplayPort 1.4, RJ45",
    },
    notes: "شاشة احترافية عالية الدقة لمراجعة القوائم والميزانيات العمومية",
    assignedAt: "2024-10-20T10:00:00Z",
    createdAt: "2024-10-15T12:00:00Z",
    updatedAt: "2024-10-20T10:00:00Z",
  },
  {
    id: "ast-010",
    assetTag: "AST-0010",
    name: { ar: "لابتوب لينوفو ثينك باد قسم المشتريات", en: "Lenovo ThinkPad E14 Gen 4" },
    categoryId: "laptop",
    brand: "Lenovo",
    model: "ThinkPad E14 Gen 4",
    serialNumber: "SN-LNV-THNK-5521",
    departmentId: "dept-procurement",
    departmentName: "إدارة المشتريات والتعاقدات",
    locationId: "loc-hq",
    locationName: "المقر الرئيسي",
    purchaseDate: "2024-03-10",
    warrantyExpiry: "2026-03-10", // EXPIRING SOON!
    purchasePrice: 26500,
    condition: "fair",
    status: "under_maintenance",
    supplier: "كومبيومارت مصر (CompuMart)",
    invoiceRef: "INV-CM-9081",
    imageUrl: "https://images.unsplash.com/photo-1541807084-5c52b6b3adef?w=600&auto=format&fit=crop&q=80",
    customSpecs: {
      cpu: "AMD Ryzen 5 5625U (6 Cores)",
      ram: "16 GB DDR4",
      storage: "512 GB SSD",
      os: "Windows 11 Pro",
    },
    notes: "قيد الصيانة في توكيل لينوفو المعتمد لاستبدال مروحة التبريد وتنظيف المعالج",
    createdAt: "2024-03-10T10:00:00Z",
    updatedAt: "2025-02-10T14:30:00Z",
  },
  {
    id: "ast-011",
    assetTag: "AST-0011",
    name: { ar: "آيباد أبل لمراقبة الجودة والتفتيش", en: "Apple iPad 10th Gen 64GB" },
    categoryId: "tablet",
    brand: "Apple",
    model: "iPad 10th Gen (Wi-Fi + Cellular)",
    serialNumber: "SN-APPL-IPAD-0091",
    imei: "359982001928374",
    assignedEmployeeId: "emp-006",
    assignedEmployeeName: "د. هبة الشامي (مسؤول توكيد الجودة)",
    departmentId: "dept-quality",
    departmentName: "الجودة وسلامة الغذاء",
    locationId: "loc-factory",
    locationName: "مصنع وزير الحلو المركزي — العبور",
    purchaseDate: "2024-07-05",
    warrantyExpiry: "2025-07-05",
    purchasePrice: 27900,
    condition: "excellent",
    status: "assigned",
    supplier: "تريد لاين مصر (TradeLine)",
    invoiceRef: "INV-TL-7721",
    imageUrl: "https://images.unsplash.com/photo-1544244015-0df4b3ffc6b0?w=600&auto=format&fit=crop&q=80",
    customSpecs: {
      storage: "64 GB",
      screenSize: "10.9 Inch Liquid Retina Display",
      os: "iPadOS 18",
    },
    notes: "مخصص لإجراء جولات التفتيش على نظافة صالات التصنيع ومعايير ISO",
    assignedAt: "2024-07-10T11:00:00Z",
    createdAt: "2024-07-05T09:00:00Z",
    updatedAt: "2024-07-10T11:00:00Z",
  },
  {
    id: "ast-012",
    assetTag: "AST-0012",
    name: { ar: "طابعة ليزر متعددة الوظائف للإدارة المالية", en: "HP LaserJet Pro MFP 4103fdw" },
    categoryId: "printer_scanner",
    brand: "HP",
    model: "LaserJet Pro MFP 4103fdw",
    serialNumber: "SN-HP-MFP4103-99",
    departmentId: "dept-finance",
    departmentName: "الحسابات والإدارة المالية",
    locationId: "loc-hq",
    locationName: "المقر الرئيسي — الدور الأول",
    purchaseDate: "2024-02-18",
    warrantyExpiry: "2027-02-18",
    purchasePrice: 29500,
    condition: "good",
    status: "assigned",
    assignedEmployeeName: "طاقم المحاسبين والتدقيق",
    supplier: "مترو للتكنولوجيا والحلول المكتبية",
    invoiceRef: "INV-MTR-1288",
    imageUrl: "https://images.unsplash.com/photo-1589492477829-5e65395b66cc?w=600&auto=format&fit=crop&q=80",
    customSpecs: {
      ipAddress: "192.168.1.150",
      printType: "Laser Monocrome (40 ppm)",
      cartridgeType: "HP 151A / 151X Black Toner",
      paperSize: "A4, Letter, Envelopes",
    },
    notes: "طابعة مركزية لطباعة قيود اليومية، دفاتر الأستاذ، وإقرارات الضرائب",
    assignedAt: "2024-02-25T10:00:00Z",
    createdAt: "2024-02-18T10:00:00Z",
    updatedAt: "2024-02-25T10:00:00Z",
  },
  {
    id: "ast-013",
    assetTag: "AST-0013",
    name: { ar: "شريحة أورانج باقة إنترنت فرع الحلمية", en: "Orange Corporate 4G Backup SIM" },
    categoryId: "sim_card",
    brand: "Orange Egypt",
    model: "Business Data SIM",
    serialNumber: "SIM-OR-99120",
    departmentId: "dept-retail",
    departmentName: "المبيعات ونقاط البيع",
    locationId: "loc-helmeya",
    locationName: "فرع الحلمية — مصر الجديدة",
    purchaseDate: "2025-01-10",
    warrantyExpiry: "2027-01-10",
    purchasePrice: 200,
    condition: "new",
    status: "available",
    supplier: "أورانج مصر للشركات",
    invoiceRef: "OR-2025-991",
    imageUrl: "https://images.unsplash.com/photo-1563770660941-20978e870e26?w=600&auto=format&fit=crop&q=80",
    customSpecs: {
      carrier: "أورانج (Orange)",
      phoneNumber: "01224890011",
      iccid: "8920019948271635441E",
      packagePlan: "باقة احتياطية 30 جيجا لخط الطوارئ بالفرع",
    },
    notes: "شريحة احتياطية في عهدة مدير الفرع لخط الفواتير عند انقطاع الإنترنت الأرضي",
    createdAt: "2025-01-10T11:00:00Z",
    updatedAt: "2025-01-10T11:00:00Z",
  },
  {
    id: "ast-014",
    assetTag: "AST-0014",
    name: { ar: "طقم كيبورد وماوس لاسلكي لوجيتك", en: "Logitech MK295 Wireless Combo" },
    categoryId: "accessories",
    brand: "Logitech",
    model: "MK295 Silent Wireless Combo",
    serialNumber: "SN-LOGI-MK295-88",
    departmentId: "dept-retail",
    departmentName: "المبيعات والكاشير",
    locationId: "loc-korba",
    locationName: "فرع الكوربة",
    purchaseDate: "2024-11-15",
    warrantyExpiry: "2026-11-15",
    purchasePrice: 1850,
    condition: "good",
    status: "assigned",
    assignedEmployeeName: "كاشير فرع الكوربة",
    supplier: "راية للتجارة والتوزيع",
    invoiceRef: "INV-RAYA-4491",
    imageUrl: "https://images.unsplash.com/photo-1587829741301-dc798b83add3?w=600&auto=format&fit=crop&q=80",
    customSpecs: {
      ports: "USB Nano Receiver 2.4GHz",
    },
    notes: "كيبورد وماوس صامت لكاشير صالة الكوربة لتسريع إدخال الفواتير",
    assignedAt: "2024-11-20T09:00:00Z",
    createdAt: "2024-11-15T09:00:00Z",
    updatedAt: "2024-11-20T09:00:00Z",
  },
];

const SEED_ASSIGNMENTS: AssetAssignment[] = [
  {
    id: "asg-001",
    assetId: "ast-001",
    employeeId: "emp-001",
    employeeName: "حافظ رحيم (وزير الحلو)",
    department: "الإدارة العامة",
    assignedBy: "أدمين النظام — IT",
    assignedAt: "2025-01-20T09:00:00Z",
    expectedReturnDate: "2027-01-20",
    conditionAtAssignment: "excellent",
    handoverNotes: "تسليم لابتوب ديل بمواصفات عالية مع الشاحن الأصلي وحقيبة ديل الأصلية",
    status: "active",
    createdAt: "2025-01-20T09:00:00Z",
  },
  {
    id: "asg-002",
    assetId: "ast-002",
    employeeId: "emp-002",
    employeeName: "أحمد سالم (كاشير رئيسي)",
    department: "المبيعات والفروع",
    assignedBy: "مدير تقنية المعلومات",
    assignedAt: "2024-11-15T08:00:00Z",
    expectedReturnDate: "2026-11-15",
    conditionAtAssignment: "good",
    handoverNotes: "تسليم جهاز الكاشير المكتبي بفرع الكوربة مع الكابلات والشاشة",
    status: "active",
    createdAt: "2024-11-15T08:00:00Z",
  },
  {
    id: "asg-003",
    assetId: "ast-003",
    employeeId: "emp-003",
    employeeName: "محمد فتحي (مشرف فروع)",
    department: "إدارة التشغيل والمطاعم",
    assignedBy: "مسؤول العهد والمخازن",
    assignedAt: "2024-12-05T10:00:00Z",
    conditionAtAssignment: "excellent",
    handoverNotes: "تسليم الهاتف المحمول بكامل المشتملات مع جراب حماية ضد الصدمات",
    status: "active",
    createdAt: "2024-12-05T10:00:00Z",
  },
  {
    id: "asg-004",
    assetId: "ast-004",
    employeeId: "emp-004",
    employeeName: "سامح التابعي (سائق توزيع)",
    department: "الحركة والتوزيع والأسطول",
    assignedBy: "مشرف النقل واللوجستيات",
    assignedAt: "2025-01-05T08:30:00Z",
    conditionAtAssignment: "good",
    handoverNotes: "تسليم شريحة فودافون للسيارة رقم (ط س ر 829)",
    status: "active",
    createdAt: "2025-01-05T08:30:00Z",
  },
];

const SEED_MAINTENANCE: AssetMaintenance[] = [
  {
    id: "mnt-001",
    assetId: "ast-010",
    maintenanceType: "repair",
    title: "صيانة مروحة التبريد واستبدال معجون المعالج",
    description: "ارتفاع صوت المروحة وارتفاع حرارة المعالج أثناء تشغيل تقارير المشتريات",
    vendorServiceCenter: "مركز خدمة وتوكيل لينوفو المعتمد (المهندسين)",
    cost: 1450,
    startDate: "2025-02-10",
    status: "in_progress",
    nextScheduledDate: "2025-08-10",
    performedBy: "م. إبراهيم شحاتة (مهندس الصيانة)",
    notes: "في انتظار وصول قطعة الغيار الأصلية من التوكيل",
    createdAt: "2025-02-10T14:30:00Z",
  },
  {
    id: "mnt-002",
    assetId: "ast-007",
    maintenanceType: "preventive",
    title: "تنظيف دوري وغيار فلاتر الهواء لخادم السيرفر",
    description: "تنظيف السيرفر من الأتربة وفحص سلامة مراوح الباور سبلاي المزدوجة",
    vendorServiceCenter: "فريق الدعم الفني الداخلي — وزير الحلو",
    cost: 350,
    startDate: "2024-11-20",
    completionDate: "2024-11-20",
    status: "completed",
    nextScheduledDate: "2025-05-20",
    performedBy: "م. حسام حسن (مهندس شبكات)",
    notes: "تمت الصيانة الوقائية بنجاح وجميع مؤشرات الحرارة والـ RAID تعمل بكفاءة 100%",
    createdAt: "2024-11-20T11:00:00Z",
  },
  {
    id: "mnt-003",
    assetId: "ast-005",
    maintenanceType: "inspection",
    title: "معايرة رأس الطباعة الحرارية وتحديث الفيرموير",
    description: "تحديث برنامج التشغيل الداخلي للطابعة لضبط سرعة قص الفاتورة الورقية",
    vendorServiceCenter: "إيجي تك سيستمز",
    cost: 0,
    startDate: "2024-10-05",
    completionDate: "2024-10-05",
    status: "completed",
    performedBy: "فني دعم إبسون",
    notes: "تم ضبط الهوامش وتقليل استهلاك الرول الحراري بنسبة 15%",
    createdAt: "2024-10-05T15:00:00Z",
  },
];

const SEED_HISTORY: AssetHistory[] = [
  {
    id: "hst-001",
    assetId: "ast-001",
    action: "created",
    details: "تم تسجيل الأصل الجديد بالنظام: لابتوب ديل لاتيتيود 5540",
    performedBy: "أدمين النظام",
    createdAt: "2025-01-15T10:00:00Z",
  },
  {
    id: "hst-002",
    assetId: "ast-001",
    action: "assigned",
    details: "تم تسليم الأصل كعهدة رسمية للموظف: حافظ رحيم (وزير الحلو)",
    performedBy: "إدارة تقنية المعلومات",
    createdAt: "2025-01-20T09:00:00Z",
  },
  {
    id: "hst-003",
    assetId: "ast-010",
    action: "maintenance",
    details: "تم إرسال الأصل لمركز الصيانة: مركز خدمة لينوفو المعتمد (تكلفة: 1,450 ج.م)",
    performedBy: "قسم الدعم الفني",
    createdAt: "2025-02-10T14:30:00Z",
  },
];

// ==========================================
// 4. Persistence & Global Store
// ==========================================

const STORAGE_KEY_ASSETS = "wazeer_erp_assets_v1";
const STORAGE_KEY_ASSIGNMENTS = "wazeer_erp_asset_assignments_v1";
const STORAGE_KEY_MAINTENANCE = "wazeer_erp_asset_maintenance_v1";
const STORAGE_KEY_HISTORY = "wazeer_erp_asset_history_v1";

function loadFromStorage<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : fallback;
  } catch (e) {
    console.warn(`Failed loading from storage ${key}:`, e);
    return fallback;
  }
}

function saveToStorage<T>(key: string, data: T) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch (e) {
    console.warn(`Failed saving to storage ${key}:`, e);
  }
}

let sharedAssets: AssetRecord[] = loadFromStorage(STORAGE_KEY_ASSETS, SEED_ASSETS);
let sharedAssignments: AssetAssignment[] = loadFromStorage(STORAGE_KEY_ASSIGNMENTS, SEED_ASSIGNMENTS);
let sharedMaintenance: AssetMaintenance[] = loadFromStorage(STORAGE_KEY_MAINTENANCE, SEED_MAINTENANCE);
let sharedHistory: AssetHistory[] = loadFromStorage(STORAGE_KEY_HISTORY, SEED_HISTORY);

const listeners = new Set<() => void>();

function notify() {
  saveToStorage(STORAGE_KEY_ASSETS, sharedAssets);
  saveToStorage(STORAGE_KEY_ASSIGNMENTS, sharedAssignments);
  saveToStorage(STORAGE_KEY_MAINTENANCE, sharedMaintenance);
  saveToStorage(STORAGE_KEY_HISTORY, sharedHistory);
  listeners.forEach((l) => l());
}

// Map database row to AssetRecord
function mapDbAsset(r: any): AssetRecord {
  return {
    id: r.id,
    assetTag: r.asset_tag || `AST-${r.id.slice(0, 4).toUpperCase()}`,
    name: {
      ar: r.name || "أصل غير مسمى",
      en: r.name_en || r.name || "Unnamed Asset",
    },
    categoryId: (r.category_id as AssetCategory) || "other",
    brand: r.brand || "",
    model: r.model || "",
    serialNumber: r.serial_number || undefined,
    imei: r.imei || undefined,
    assignedEmployeeId: r.assigned_employee_id || undefined,
    assignedEmployeeName: r.assigned_employee_name || undefined,
    departmentId: r.department_id || undefined,
    departmentName: r.department_name || undefined,
    locationId: r.location_id || undefined,
    locationName: r.location_name || undefined,
    purchaseDate: r.purchase_date || undefined,
    warrantyExpiry: r.warranty_expiry || undefined,
    purchasePrice: Number(r.purchase_price || 0),
    condition: (r.condition as AssetCondition) || "good",
    status: (r.status as AssetStatus) || "available",
    supplier: r.supplier || undefined,
    invoiceRef: r.invoice_ref || undefined,
    imageUrl: r.image_url || undefined,
    customSpecs: r.custom_specs && typeof r.custom_specs === "object" ? r.custom_specs : {},
    notes: r.notes || undefined,
    assignedAt: r.assigned_at || undefined,
    expectedReturnDate: r.expected_return_date || undefined,
    createdAt: r.created_at || new Date().toISOString(),
    updatedAt: r.updated_at || new Date().toISOString(),
  };
}

// Map database row to AssetAssignment
function mapDbAssignment(r: any): AssetAssignment {
  return {
    id: r.id,
    assetId: r.asset_id,
    employeeId: r.employee_id || undefined,
    employeeName: r.employee_name || "",
    department: r.department || undefined,
    assignedBy: r.assigned_by || undefined,
    assignedAt: r.assigned_at || new Date().toISOString(),
    expectedReturnDate: r.expected_return_date || undefined,
    returnedAt: r.returned_at || undefined,
    returnedBy: r.returned_by || undefined,
    conditionAtAssignment: (r.condition_at_assignment as AssetCondition) || "good",
    conditionAtReturn: r.condition_at_return ? (r.condition_at_return as AssetCondition) : undefined,
    handoverNotes: r.handover_notes || undefined,
    returnNotes: r.return_notes || undefined,
    status: (r.status as any) || "active",
    createdAt: r.created_at || new Date().toISOString(),
  };
}

// Map database row to AssetMaintenance
function mapDbMaintenance(r: any): AssetMaintenance {
  return {
    id: r.id,
    assetId: r.asset_id,
    maintenanceType: (r.maintenance_type as MaintenanceType) || "repair",
    title: r.title || "",
    description: r.description || undefined,
    vendorServiceCenter: r.vendor_service_center || undefined,
    cost: Number(r.cost || 0),
    startDate: r.start_date || new Date().toISOString().slice(0, 10),
    completionDate: r.completion_date || undefined,
    status: (r.status as MaintenanceStatus) || "in_progress",
    nextScheduledDate: r.next_scheduled_date || undefined,
    performedBy: r.performed_by || undefined,
    notes: r.notes || undefined,
    createdAt: r.created_at || new Date().toISOString(),
  };
}

// Map database row to AssetHistory
function mapDbHistory(r: any): AssetHistory {
  return {
    id: r.id,
    assetId: r.asset_id,
    action: r.action || "status_change",
    details: r.details || "",
    performedBy: r.performed_by || "System",
    createdAt: r.created_at || new Date().toISOString(),
  };
}

// Fetch database state
async function fetchAssetsFromDatabase() {
  try {
    const [assetsRes, asgRes, mntRes, histRes] = await Promise.allSettled([
      (supabase as any).from("assets").select("*").order("created_at", { ascending: false }),
      (supabase as any).from("asset_assignments").select("*").order("assigned_at", { ascending: false }),
      (supabase as any).from("asset_maintenance").select("*").order("start_date", { ascending: false }),
      (supabase as any).from("asset_history").select("*").order("created_at", { ascending: false }),
    ]);

    let changed = false;

    if (assetsRes.status === "fulfilled" && !assetsRes.value.error && Array.isArray(assetsRes.value.data)) {
      sharedAssets = assetsRes.value.data.map(mapDbAsset);
      changed = true;
    }

    if (asgRes.status === "fulfilled" && !asgRes.value.error && Array.isArray(asgRes.value.data)) {
      sharedAssignments = asgRes.value.data.map(mapDbAssignment);
      changed = true;
    }

    if (mntRes.status === "fulfilled" && !mntRes.value.error && Array.isArray(mntRes.value.data)) {
      sharedMaintenance = mntRes.value.data.map(mapDbMaintenance);
      changed = true;
    }

    if (histRes.status === "fulfilled" && !histRes.value.error && Array.isArray(histRes.value.data)) {
      sharedHistory = histRes.value.data.map(mapDbHistory);
      changed = true;
    }

    if (changed) {
      notify();
    }
  } catch (err) {
    console.debug("Supabase assets fetch fallback to cached/seed:", err);
  }
}

// Realtime subscriptions
function initAssetsRealtime() {
  if (typeof window === "undefined") return;
  const win = window as any;
  if (win.__assets_realtime_subscribed__) return;

  try {
    const channel = supabase
      .channel("assets_module_realtime")
      .on("postgres_changes", { event: "*", schema: "public", table: "assets" }, () => fetchAssetsFromDatabase())
      .on("postgres_changes", { event: "*", schema: "public", table: "asset_assignments" }, () => fetchAssetsFromDatabase())
      .on("postgres_changes", { event: "*", schema: "public", table: "asset_maintenance" }, () => fetchAssetsFromDatabase())
      .on("postgres_changes", { event: "*", schema: "public", table: "asset_history" }, () => fetchAssetsFromDatabase());

    channel.subscribe();
    win.__assets_realtime_subscribed__ = true;
  } catch (e) {
    console.warn("Assets realtime skipped:", e);
  }
}

if (typeof window !== "undefined") {
  fetchAssetsFromDatabase();
  initAssetsRealtime();
}

// ==========================================
// 5. useAssetsStore Hook & Actions
// ==========================================

export function useAssetsStore() {
  const [, setTick] = useState(0);

  useEffect(() => {
    const handler = () => setTick((t) => t + 1);
    listeners.add(handler);
    return () => {
      listeners.delete(handler);
    };
  }, []);

  // Helper to generate unique Tag
  const generateAssetTag = useCallback((categoryId: AssetCategory) => {
    const cat = ASSET_CATEGORIES.find((c) => c.id === categoryId);
    const prefix = cat ? cat.prefix : "AST-";
    let max = 1000;
    sharedAssets.forEach((a) => {
      if (a.assetTag.startsWith(prefix)) {
        const num = parseInt(a.assetTag.replace(prefix, ""), 10);
        if (!isNaN(num) && num > max) max = num;
      }
    });
    return `${prefix}${max + 1}`;
  }, []);

  // Create new asset
  const addAsset = useCallback(
    async (
      assetInput: Omit<AssetRecord, "id" | "assetTag" | "createdAt" | "updatedAt"> & {
        customAssetTag?: string;
      }
    ) => {
      const now = new Date().toISOString();
      const generatedTag = assetInput.customAssetTag?.trim() || generateAssetTag(assetInput.categoryId);
      const newId = `ast-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

      const newAsset: AssetRecord = {
        ...assetInput,
        id: newId,
        assetTag: generatedTag,
        purchasePrice: Number(assetInput.purchasePrice || 0),
        customSpecs: assetInput.customSpecs || {},
        createdAt: now,
        updatedAt: now,
      };

      // Optimistic update
      sharedAssets = [newAsset, ...sharedAssets];

      // Add history entry
      const historyEntry: AssetHistory = {
        id: `hst-${Date.now()}`,
        assetId: newId,
        action: "created",
        details: `تم إضافة وتسجيل الأصل: ${newAsset.name.ar} (${newAsset.assetTag})`,
        performedBy: "أدمين النظام",
        createdAt: now,
      };
      sharedHistory = [historyEntry, ...sharedHistory];
      notify();

      // Supabase insert
      try {
        const { data, error } = await supabase
          .from("assets")
          .insert({
            asset_tag: newAsset.assetTag,
            name: newAsset.name.ar,
            name_en: newAsset.name.en,
            category_id: newAsset.categoryId,
            brand: newAsset.brand,
            model: newAsset.model,
            serial_number: newAsset.serialNumber || null,
            imei: newAsset.imei || null,
            assigned_employee_id: newAsset.assignedEmployeeId || null,
            assigned_employee_name: newAsset.assignedEmployeeName || null,
            department_id: newAsset.departmentId || null,
            department_name: newAsset.departmentName || null,
            location_id: newAsset.locationId || null,
            location_name: newAsset.locationName || null,
            purchase_date: newAsset.purchaseDate || null,
            warranty_expiry: newAsset.warrantyExpiry || null,
            purchase_price: newAsset.purchasePrice,
            condition: newAsset.condition,
            status: newAsset.status,
            supplier: newAsset.supplier || null,
            invoice_ref: newAsset.invoiceRef || null,
            image_url: newAsset.imageUrl || null,
            custom_specs: newAsset.customSpecs,
            notes: newAsset.notes || null,
            assigned_at: newAsset.assignedAt || null,
            expected_return_date: newAsset.expectedReturnDate || null,
          })
          .select()
          .single();

        if (data && !error) {
          newAsset.id = data.id;
          historyEntry.assetId = data.id;
          await (supabase as any).from("asset_history").insert({
            asset_id: data.id,
            action: historyEntry.action,
            details: historyEntry.details,
            performed_by: historyEntry.performedBy,
          });
        }
      } catch (err) {
        console.warn("Supabase addAsset insert fallback:", err);
      }

      return newAsset;
    },
    [generateAssetTag]
  );

  // Update existing asset
  const updateAsset = useCallback(async (id: string, updates: Partial<AssetRecord>) => {
    const now = new Date().toISOString();
    const existing = sharedAssets.find((a) => a.id === id);
    if (!existing) return;

    const updatedAsset: AssetRecord = {
      ...existing,
      ...updates,
      updatedAt: now,
    };

    // Optimistic update
    sharedAssets = sharedAssets.map((a) => (a.id === id ? updatedAsset : a));

    // Audit log
    const historyEntry: AssetHistory = {
      id: `hst-${Date.now()}`,
      assetId: id,
      action: "updated",
      details: `تم تحديث بيانات ومواصفات الأصل: ${updatedAsset.name.ar}`,
      performedBy: "أدمين النظام",
      createdAt: now,
    };
    sharedHistory = [historyEntry, ...sharedHistory];
    notify();

    // Supabase update
    try {
      const dbPayload: any = {};
      if (updates.name) {
        dbPayload.name = updates.name.ar;
        dbPayload.name_en = updates.name.en;
      }
      if (updates.categoryId) dbPayload.category_id = updates.categoryId;
      if (updates.brand !== undefined) dbPayload.brand = updates.brand;
      if (updates.model !== undefined) dbPayload.model = updates.model;
      if (updates.serialNumber !== undefined) dbPayload.serial_number = updates.serialNumber || null;
      if (updates.imei !== undefined) dbPayload.imei = updates.imei || null;
      if (updates.condition) dbPayload.condition = updates.condition;
      if (updates.status) dbPayload.status = updates.status;
      if (updates.purchaseDate !== undefined) dbPayload.purchase_date = updates.purchaseDate || null;
      if (updates.warrantyExpiry !== undefined) dbPayload.warranty_expiry = updates.warrantyExpiry || null;
      if (updates.purchasePrice !== undefined) dbPayload.purchase_price = updates.purchasePrice;
      if (updates.departmentId !== undefined) dbPayload.department_id = updates.departmentId || null;
      if (updates.departmentName !== undefined) dbPayload.department_name = updates.departmentName || null;
      if (updates.locationId !== undefined) dbPayload.location_id = updates.locationId || null;
      if (updates.locationName !== undefined) dbPayload.location_name = updates.locationName || null;
      if (updates.supplier !== undefined) dbPayload.supplier = updates.supplier || null;
      if (updates.invoiceRef !== undefined) dbPayload.invoice_ref = updates.invoiceRef || null;
      if (updates.imageUrl !== undefined) dbPayload.image_url = updates.imageUrl || null;
      if (updates.customSpecs !== undefined) dbPayload.custom_specs = updates.customSpecs;
      if (updates.notes !== undefined) dbPayload.notes = updates.notes || null;
      dbPayload.updated_at = now;

      await (supabase as any).from("assets").update(dbPayload).eq("id", id);
      await (supabase as any).from("asset_history").insert({
        asset_id: id,
        action: "updated",
        details: historyEntry.details,
        performed_by: historyEntry.performedBy,
      });
    } catch (err) {
      console.warn("Supabase updateAsset fallback:", err);
    }
  }, []);

  // Delete asset
  const deleteAsset = useCallback(async (id: string) => {
    sharedAssets = sharedAssets.filter((a) => a.id !== id);
    sharedAssignments = sharedAssignments.filter((asg) => asg.assetId !== id);
    sharedMaintenance = sharedMaintenance.filter((m) => m.assetId !== id);
    sharedHistory = sharedHistory.filter((h) => h.assetId !== id);
    notify();

    try {
      await (supabase as any).from("assets").delete().eq("id", id);
    } catch (err) {
      console.warn("Supabase deleteAsset fallback:", err);
    }
  }, []);

  // Handover / Assign asset to employee
  const assignAsset = useCallback(
    async (params: {
      assetId: string;
      employeeId?: string;
      employeeName: string;
      department?: string;
      expectedReturnDate?: string;
      condition?: AssetCondition;
      handoverNotes?: string;
      assignedBy?: string;
    }) => {
      const asset = sharedAssets.find((a) => a.id === params.assetId);
      if (!asset) return;

      const now = new Date().toISOString();
      const asgId = `asg-${Date.now()}`;

      // Close any previous active assignment for this asset
      sharedAssignments = sharedAssignments.map((asg) =>
        asg.assetId === params.assetId && asg.status === "active"
          ? { ...asg, status: "transferred", returnedAt: now, returnNotes: "نقل عهدة لموظف آخر" }
          : asg
      );

      const newAssignment: AssetAssignment = {
        id: asgId,
        assetId: params.assetId,
        employeeId: params.employeeId,
        employeeName: params.employeeName,
        department: params.department || asset.departmentName,
        assignedBy: params.assignedBy || "أدمين النظام",
        assignedAt: now,
        expectedReturnDate: params.expectedReturnDate,
        conditionAtAssignment: params.condition || asset.condition,
        handoverNotes: params.handoverNotes,
        status: "active",
        createdAt: now,
      };

      sharedAssignments = [newAssignment, ...sharedAssignments];

      // Update asset status to assigned
      const updatedAsset: AssetRecord = {
        ...asset,
        status: "assigned",
        assignedEmployeeId: params.employeeId,
        assignedEmployeeName: params.employeeName,
        departmentName: params.department || asset.departmentName,
        condition: params.condition || asset.condition,
        assignedAt: now,
        expectedReturnDate: params.expectedReturnDate,
        updatedAt: now,
      };

      sharedAssets = sharedAssets.map((a) => (a.id === params.assetId ? updatedAsset : a));

      // Audit log
      const hist: AssetHistory = {
        id: `hst-${Date.now()}`,
        assetId: params.assetId,
        action: "assigned",
        details: `تسليم العهدة رسمياً إلى: ${params.employeeName} (${params.department || "القسم"})`,
        performedBy: params.assignedBy || "أدمين النظام",
        createdAt: now,
      };
      sharedHistory = [hist, ...sharedHistory];
      notify();

      // Supabase sync
      try {
        await supabase
          .from("assets")
          .update({
            status: "assigned",
            assigned_employee_id: params.employeeId || null,
            assigned_employee_name: params.employeeName,
            department_name: params.department || asset.departmentName || null,
            condition: updatedAsset.condition,
            assigned_at: now,
            expected_return_date: params.expectedReturnDate || null,
            updated_at: now,
          })
          .eq("id", params.assetId);

        await (supabase as any).from("asset_assignments").insert({
          asset_id: params.assetId,
          employee_id: params.employeeId || null,
          employee_name: params.employeeName,
          department: params.department || null,
          assigned_by: params.assignedBy || "أدمين النظام",
          assigned_at: now,
          expected_return_date: params.expectedReturnDate || null,
          condition_at_assignment: newAssignment.conditionAtAssignment,
          handover_notes: params.handoverNotes || null,
          status: "active",
        });

        await (supabase as any).from("asset_history").insert({
          asset_id: params.assetId,
          action: "assigned",
          details: hist.details,
          performed_by: hist.performedBy,
        });
      } catch (err) {
        console.warn("Supabase assignAsset fallback:", err);
      }
    },
    []
  );

  // Return asset to inventory
  const returnAsset = useCallback(
    async (params: {
      assetId: string;
      conditionAtReturn: AssetCondition;
      returnNotes?: string;
      returnedBy?: string;
    }) => {
      const asset = sharedAssets.find((a) => a.id === params.assetId);
      if (!asset) return;

      const now = new Date().toISOString();

      // Update active assignment
      sharedAssignments = sharedAssignments.map((asg) =>
        asg.assetId === params.assetId && asg.status === "active"
          ? {
              ...asg,
              status: "returned",
              returnedAt: now,
              returnedBy: params.returnedBy || "أدمين النظام",
              conditionAtReturn: params.conditionAtReturn,
              returnNotes: params.returnNotes,
            }
          : asg
      );

      // Determine new status based on return condition
      const nextStatus: AssetStatus =
        params.conditionAtReturn === "damaged" ? "damaged" : "available";

      const updatedAsset: AssetRecord = {
        ...asset,
        status: nextStatus,
        assignedEmployeeId: undefined,
        assignedEmployeeName: undefined,
        condition: params.conditionAtReturn,
        assignedAt: undefined,
        expectedReturnDate: undefined,
        updatedAt: now,
      };

      sharedAssets = sharedAssets.map((a) => (a.id === params.assetId ? updatedAsset : a));

      // Audit log
      const hist: AssetHistory = {
        id: `hst-${Date.now()}`,
        assetId: params.assetId,
        action: "returned",
        details: `استرجاع الأصل للمستودع من الموظف السابق بحالة: (${params.conditionAtReturn})`,
        performedBy: params.returnedBy || "أدمين النظام",
        createdAt: now,
      };
      sharedHistory = [hist, ...sharedHistory];
      notify();

      // Supabase sync
      try {
        await supabase
          .from("assets")
          .update({
            status: nextStatus,
            assigned_employee_id: null,
            assigned_employee_name: null,
            condition: params.conditionAtReturn,
            assigned_at: null,
            expected_return_date: null,
            updated_at: now,
          })
          .eq("id", params.assetId);

        await supabase
          .from("asset_assignments")
          .update({
            status: "returned",
            returned_at: now,
            returned_by: params.returnedBy || "أدمين النظام",
            condition_at_return: params.conditionAtReturn,
            return_notes: params.returnNotes || null,
          })
          .eq("asset_id", params.assetId)
          .eq("status", "active");

        await (supabase as any).from("asset_history").insert({
          asset_id: params.assetId,
          action: "returned",
          details: hist.details,
          performed_by: hist.performedBy,
        });
      } catch (err) {
        console.warn("Supabase returnAsset fallback:", err);
      }
    },
    []
  );

  // Add maintenance record
  const addMaintenanceRecord = useCallback(
    async (
      record: Omit<AssetMaintenance, "id" | "createdAt"> & {
        updateAssetStatusToMaintenance?: boolean;
      }
    ) => {
      const now = new Date().toISOString();
      const mntId = `mnt-${Date.now()}`;

      const newMnt: AssetMaintenance = {
        ...record,
        id: mntId,
        cost: Number(record.cost || 0),
        createdAt: now,
      };

      sharedMaintenance = [newMnt, ...sharedMaintenance];

      // Optionally update asset status to 'under_maintenance'
      if (record.updateAssetStatusToMaintenance) {
        sharedAssets = sharedAssets.map((a) =>
          a.id === record.assetId ? { ...a, status: "under_maintenance", updatedAt: now } : a
        );
      }

      // Audit log
      const hist: AssetHistory = {
        id: `hst-${Date.now()}`,
        assetId: record.assetId,
        action: "maintenance",
        details: `تسجيل صيانة: ${record.title} (${record.maintenanceType}) — التكلفة: ${record.cost} ج.م`,
        performedBy: record.performedBy || "أدمين النظام",
        createdAt: now,
      };
      sharedHistory = [hist, ...sharedHistory];
      notify();

      // Supabase sync
      try {
        await (supabase as any).from("asset_maintenance").insert({
          asset_id: record.assetId,
          maintenance_type: record.maintenanceType,
          title: record.title,
          description: record.description || null,
          vendor_service_center: record.vendorServiceCenter || null,
          cost: record.cost,
          start_date: record.startDate,
          completion_date: record.completionDate || null,
          status: record.status,
          next_scheduled_date: record.nextScheduledDate || null,
          performed_by: record.performedBy || null,
          notes: record.notes || null,
        });

        if (record.updateAssetStatusToMaintenance) {
          await (supabase as any).from("assets").update({ status: "under_maintenance", updated_at: now }).eq("id", record.assetId);
        }

        await (supabase as any).from("asset_history").insert({
          asset_id: record.assetId,
          action: "maintenance",
          details: hist.details,
          performed_by: hist.performedBy,
        });
      } catch (err) {
        console.warn("Supabase addMaintenance fallback:", err);
      }
    },
    []
  );

  // Complete maintenance
  const completeMaintenanceRecord = useCallback(
    async (maintenanceId: string, assetId: string, completionDate: string, cost?: number) => {
      const now = new Date().toISOString();

      sharedMaintenance = sharedMaintenance.map((m) =>
        m.id === maintenanceId
          ? {
              ...m,
              status: "completed",
              completionDate: completionDate || now.slice(0, 10),
              cost: cost !== undefined ? Number(cost) : m.cost,
            }
          : m
      );

      // Return asset to 'available' if it was under maintenance
      sharedAssets = sharedAssets.map((a) =>
        a.id === assetId && a.status === "under_maintenance"
          ? { ...a, status: "available", condition: "good", updatedAt: now }
          : a
      );

      // Audit log
      const hist: AssetHistory = {
        id: `hst-${Date.now()}`,
        assetId,
        action: "maintenance",
        details: `اكتمال الصيانة بنجاح وإعادة الأصل للمستودع في تاريخ ${completionDate}`,
        performedBy: "أدمين النظام",
        createdAt: now,
      };
      sharedHistory = [hist, ...sharedHistory];
      notify();

      // Supabase sync
      try {
        await supabase
          .from("asset_maintenance")
          .update({
            status: "completed",
            completion_date: completionDate,
            ...(cost !== undefined ? { cost } : {}),
          })
          .eq("id", maintenanceId);

        await supabase
          .from("assets")
          .update({ status: "available", condition: "good", updated_at: now })
          .eq("id", assetId)
          .eq("status", "under_maintenance");

        await (supabase as any).from("asset_history").insert({
          asset_id: assetId,
          action: "maintenance",
          details: hist.details,
          performed_by: hist.performedBy,
        });
      } catch (err) {
        console.warn("Supabase completeMaintenance fallback:", err);
      }
    },
    []
  );

  return {
    assets: sharedAssets,
    assignments: sharedAssignments,
    maintenance: sharedMaintenance,
    history: sharedHistory,
    addAsset,
    updateAsset,
    deleteAsset,
    assignAsset,
    returnAsset,
    addMaintenanceRecord,
    completeMaintenanceRecord,
    generateAssetTag,
    refreshAssets: fetchAssetsFromDatabase,
  };
}
