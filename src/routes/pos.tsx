import { useState, useMemo, useEffect, useRef, useCallback } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useLoyaltyStore, type GiftVoucher } from "@/lib/loyalty-store";
import {
  Store,
  Search,
  ShoppingCart,
  Plus,
  Minus,
  Trash2,
  Pencil,
  Check,
  X,
  CreditCard,
  Banknote,
  Smartphone,
  Receipt,
  Printer,
  RotateCcw,
  Sparkles,
  Layers,
  Pause,
  Play,
  Maximize2,
  Minimize2,
  ChevronDown,
  User,
  Building2,
  MapPin,
  Phone,
  Tag,
  Percent,
  Clock,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  QrCode,
  DollarSign,
  Coffee,
  ChefHat,
  Filter,
  Eye,
  EyeOff,
  Utensils,
  ShoppingBag,
  Bike,
  Coins,
  History,
  Lock,
  Split,
  PlusCircle,
  Wallet,
  Landmark,
  Zap,
  ShieldCheck,
  Users,
  UserCheck,
  KeyRound,
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  Send,
  Bell,
  BarChart3,
  SlidersHorizontal,
  LogOut,
  Languages,
  LayoutDashboard,
  BadgePercent,
  Sun,
  Moon,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";
import {
  useInventoryStore,
  calculateBuildableQuantity,
  getEffectiveProductPrice,
  getEffectiveProductBranchIds,
  PRODUCT_IMAGE_MAP,
  resolveProductImage,
} from "@/lib/inventory-store";
import { usePartnersStore } from "@/lib/partners-store";
import { useSalesStore, type BizDocument, type InvoiceItem } from "@/lib/documents-store";
import { useCompanySettings } from "@/lib/settings-store";
import { useAuthStore, BRANCH_CASHIERS_REGISTRY } from "@/lib/auth-store";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { RealQrCode } from "@/components/ui/qr-code";
import { formatOrderDateTimeEnglish } from "@/lib/pos-orders-store";
import { useDiscountsStore } from "@/lib/discounts-store";
import {
  BRANCH_LOGOS_UPDATED_EVENT,
  fetchBranchReceiptData,
  readCachedBranchLogos,
  readCachedBranchReceiptBranding,
  resolveBranchReceiptBranding,
  type BranchLogoMap,
  type BranchReceiptBrandingMap,
} from "@/lib/branch-logos";
import {
  usePosBusinessDayStore,
  checkOperatingHoursStatus,
} from "@/lib/pos-business-day-store";
import { useBranchInventoryStore } from "@/lib/branch-inventory-store";
import {
  useCallCenterStore,
  orderMatchesBranch,
  playCallCenterChime,
} from "@/lib/call-center-store";
import {
  IncomingOrderPopupModal,
  type IncomingCcOrderAlert,
} from "@/components/call-center/IncomingOrderPopupModal";

export const Route = createFileRoute("/pos")({
  head: () => ({
    meta: [
      { title: "Point of Sale (POS) — Wazeer El-Helw ERP" },
      {
        name: "description",
        content:
          "Fast cashier terminal, touch-friendly confectionery menu, barcode scanner, shift cash management & 80mm thermal receipts.",
      },
    ],
  }),
  component: PosPage,
});

// POS Product Interface
interface PosProduct {
  id?: string | undefined;
  sku: string;
  name: { ar: string; en: string };
  category: string;
  price: number;
  vipPrice?: number | undefined;
  vipClientIds?: string[] | undefined;
  vipValidUntil?: string | undefined;
  stock: number;
  unit: { ar: string; en: string };
  badge?: string | undefined;
  image?: string | undefined;
  colorTheme?: string | undefined;
}

// POS Cart Line Item
interface CartItem {
  id: string;
  product: PosProduct;
  quantity: number;
  unitPrice: number;
  discount: number; // percentage or fixed
  promoRuleId?: string | undefined;
  note?: string;
  weightGrams?: number;
}

// Parked / Held Sale Ticket
interface HeldOrder {
  id: string;
  orderNumber: string;
  timestamp: string;
  customerName: string;
  cashierId?: string | undefined;
  cashierName?: string | undefined;
  items: CartItem[];
  orderType: "dine_in" | "takeaway" | "delivery";
  subtotal: number;
  orderPlatform?: string | undefined;
  orderRefNumber?: string | undefined;
}

// Available POS Branches (15 Wazeer El-Helw Branches)
export const POS_BRANCHES = [
  { id: "korba", ar: "فرع الكوربة — مصر الجديدة", en: "Korba — Heliopolis Branch", phone: "+20 100 455 2211" },
  { id: "abbas", ar: "فرع عباس العقاد — مدينة نصر", en: "Abbas El-Akkad — Nasr City Branch", phone: "+20 100 551 2233" },
  { id: "helmeya", ar: "فرع الحلمية — حلمية الزيتون", en: "Helmeya Branch", phone: "+20 100 662 3344" },
  { id: "khosoos", ar: "فرع الخصوص — القليوبية", en: "El-Khosoos Branch", phone: "+20 100 773 4455" },
  { id: "wost_elbalad", ar: "فرع وسط البلد — طلعت حرب", en: "Downtown — Talaat Harb Branch", phone: "+20 100 884 5566" },
  { id: "giza", ar: "فرع الجيزة — ميدان الجيزة", en: "Giza Square Branch", phone: "+20 100 995 6677" },
  { id: "faisal", ar: "فرع فيصل — شارع فيصل الرئيسي", en: "Faisal Main St. Branch", phone: "+20 100 116 7788" },
  { id: "dar_elsalam", ar: "فرع دار السلام — الكورنيش", en: "Dar El-Salam Branch", phone: "+20 100 227 8899" },
  { id: "october_gardens", ar: "فرع حدائق أكتوبر — زويل", en: "October Gardens Branch", phone: "+20 100 338 9900" },
  { id: "ahram_gardens", ar: "فرع حدائق الأهرام — البوابة الثانية", en: "Ahram Gardens Branch", phone: "+20 100 449 0011" },
  { id: "hosary", ar: "فرع الحصري — 6 أكتوبر", en: "Al-Hosary — 6th of October Branch", phone: "+20 100 550 1122" },
  { id: "sheikh_zayed", ar: "فرع الشيخ زايد — أمريكانا بلازا", en: "Sheikh Zayed Branch", phone: "+20 100 661 2233" },
  { id: "mansoura", ar: "فرع المنصورة — المشاية", en: "Mansoura — Meshaya Branch", phone: "+20 100 772 3344" },
  { id: "banha", ar: "فرع بنها — الإشارة والفلل", en: "Banha — Villas Branch", phone: "+20 100 883 4455" },
  { id: "tenth_ramadan", ar: "فرع العاشر — صيدناوي والمصنع المركزي", en: "10th of Ramadan Branch & Hub", phone: "+20 100 994 5566" },
];

// POS Cashier User Profile (Multi-Users per Branch)
export interface PosCashierUser {
  id: string;
  branchId: string;
  name: { ar: string; en: string };
  code: string; // PIN or employee code
  role: "cashier" | "lead_cashier" | "supervisor" | "branch_manager";
  roleLabel: { ar: string; en: string };
  avatar: string;
  avatarBg?: string | undefined;
}

export const POS_BRANCH_CASHIERS: PosCashierUser[] = [
  // 1. الكوربة
  {
    id: "usr_korba_1",
    branchId: "korba",
    name: { ar: "أحمد سالم", en: "Ahmed Salem" },
    code: "101",
    role: "lead_cashier",
    roleLabel: { ar: "كاشير رئيسي", en: "Lead Cashier" },
    avatar: "👨‍🍳",
    avatarBg: "from-amber-600 to-orange-600",
  },
  // 2. عباس العقاد
  {
    id: "usr_abbas_1",
    branchId: "abbas",
    name: { ar: "محمد فتحي", en: "Mohamed Fathy" },
    code: "102",
    role: "lead_cashier",
    roleLabel: { ar: "كاشير رئيسي", en: "Lead Cashier" },
    avatar: "👨‍🍳",
    avatarBg: "from-teal-600 to-emerald-600",
  },
  // 3. الحلمية
  {
    id: "usr_helmeya_1",
    branchId: "helmeya",
    name: { ar: "خالد سعيد", en: "Khaled Saeed" },
    code: "103",
    role: "lead_cashier",
    roleLabel: { ar: "كاشير رئيسي", en: "Lead Cashier" },
    avatar: "👨‍🍳",
    avatarBg: "from-blue-600 to-indigo-600",
  },
  // 4. الخصوص
  {
    id: "usr_khosoos_1",
    branchId: "khosoos",
    name: { ar: "محمود بدوي", en: "Mahmoud Badawy" },
    code: "104",
    role: "lead_cashier",
    roleLabel: { ar: "كاشير رئيسي", en: "Lead Cashier" },
    avatar: "👨‍🍳",
    avatarBg: "from-rose-600 to-pink-600",
  },
  // 5. وسط البلد
  {
    id: "usr_wost_elbalad_1",
    branchId: "wost_elbalad",
    name: { ar: "أشرف عثمان", en: "Ashraf Othman" },
    code: "105",
    role: "lead_cashier",
    roleLabel: { ar: "كاشير رئيسي", en: "Lead Cashier" },
    avatar: "👨‍🍳",
    avatarBg: "from-purple-600 to-indigo-600",
  },
  // 6. الجيزة
  {
    id: "usr_giza_1",
    branchId: "giza",
    name: { ar: "حسام حسن", en: "Hossam Hassan" },
    code: "106",
    role: "lead_cashier",
    roleLabel: { ar: "كاشير رئيسي", en: "Lead Cashier" },
    avatar: "👨‍🍳",
    avatarBg: "from-amber-600 to-yellow-600",
  },
  // 7. فيصل
  {
    id: "usr_faisal_1",
    branchId: "faisal",
    name: { ar: "عادل رمزي", en: "Adel Ramzy" },
    code: "107",
    role: "lead_cashier",
    roleLabel: { ar: "كاشير رئيسي", en: "Lead Cashier" },
    avatar: "👨‍🍳",
    avatarBg: "from-emerald-600 to-teal-600",
  },
  // 8. دار السلام
  {
    id: "usr_dar_elsalam_1",
    branchId: "dar_elsalam",
    name: { ar: "كرم عبد العظيم", en: "Karam Abdelazim" },
    code: "108",
    role: "lead_cashier",
    roleLabel: { ar: "كاشير رئيسي", en: "Lead Cashier" },
    avatar: "👨‍🍳",
    avatarBg: "from-cyan-600 to-blue-600",
  },
  // 9. حدائق أكتوبر
  {
    id: "usr_october_gardens_1",
    branchId: "october_gardens",
    name: { ar: "أيمن الشاذلي", en: "Ayman El-Shazly" },
    code: "109",
    role: "lead_cashier",
    roleLabel: { ar: "كاشير رئيسي", en: "Lead Cashier" },
    avatar: "👨‍🍳",
    avatarBg: "from-violet-600 to-purple-600",
  },
  // 10. حدائق الأهرام
  {
    id: "usr_ahram_gardens_1",
    branchId: "ahram_gardens",
    name: { ar: "ياسر مصطفى", en: "Yasser Mostafa" },
    code: "110",
    role: "lead_cashier",
    roleLabel: { ar: "كاشير رئيسي", en: "Lead Cashier" },
    avatar: "👨‍🍳",
    avatarBg: "from-fuchsia-600 to-pink-600",
  },
  // 11. الحصري
  {
    id: "usr_hosary_1",
    branchId: "hosary",
    name: { ar: "عمرو شريف", en: "Amr Sherif" },
    code: "111",
    role: "lead_cashier",
    roleLabel: { ar: "كاشير رئيسي", en: "Lead Cashier" },
    avatar: "👨‍🍳",
    avatarBg: "from-orange-600 to-amber-600",
  },
  // 12. الشيخ زايد
  {
    id: "usr_sheikh_zayed_1",
    branchId: "sheikh_zayed",
    name: { ar: "عمر الدسوقي", en: "Omar El-Desouky" },
    code: "112",
    role: "lead_cashier",
    roleLabel: { ar: "كاشير رئيسي", en: "Lead Cashier" },
    avatar: "👨‍🍳",
    avatarBg: "from-lime-600 to-emerald-600",
  },
  // 13. المنصورة
  {
    id: "usr_mansoura_1",
    branchId: "mansoura",
    name: { ar: "سامح التابعي", en: "Sameh El-Tabei" },
    code: "113",
    role: "lead_cashier",
    roleLabel: { ar: "كاشير رئيسي", en: "Lead Cashier" },
    avatar: "👨‍🍳",
    avatarBg: "from-sky-600 to-blue-600",
  },
  // 14. بنها
  {
    id: "usr_banha_1",
    branchId: "banha",
    name: { ar: "نبيل شكري", en: "Nabil Shokry" },
    code: "114",
    role: "lead_cashier",
    roleLabel: { ar: "كاشير رئيسي", en: "Lead Cashier" },
    avatar: "👨‍🍳",
    avatarBg: "from-indigo-600 to-violet-600",
  },
  // 15. العاشر من رمضان
  {
    id: "usr_tenth_ramadan_1",
    branchId: "tenth_ramadan",
    name: { ar: "طارق سليم", en: "Tarek Selim" },
    code: "115",
    role: "lead_cashier",
    roleLabel: { ar: "كاشير رئيسي", en: "Lead Cashier" },
    avatar: "👨‍🍳",
    avatarBg: "from-emerald-600 to-teal-700",
  },
];

// Cashier Shift Statistics (Own Shift per User)
export interface CashierShiftData {
  shiftNumber: string;
  openedAt: string;
  openingCash: number;
  openingApprovalStatus?: "none" | "pending" | "approved" | undefined;
  totalSales: number;
  cashSales: number;
  cardSales: number;
  walletSales: number;
  ordersCount: number;
}

export const INITIAL_CASHIER_SHIFTS: Record<string, CashierShiftData> = {};

export function formatShortShiftId(id: string): string {
  if (!id) return "";
  const parts = id.split("-");
  // If it's a long UUID chain like SHIFT-27E6E065-8833-4143-9E7C-E545E53C2E80-101
  if (parts.length > 3) {
    const prefix = parts[0] || "SHIFT";
    const middle = parts[1]?.slice(0, 4)?.toUpperCase() || "";
    const suffix = parts[parts.length - 1] || "";
    return `${prefix}-${middle}-${suffix}`;
  }
  if (id.length > 18) {
    return `${id.slice(0, 8)}…${id.slice(-4)}`;
  }
  return id;
}


// Delivery & Aggregator Platforms (طلبات، تطبيقات أخرى، مباشر)
export interface OrderPlatform {
  id: string;
  name: { ar: string; en: string };
  icon: string;
  prefix: string;
  badgeClass: string;
}

export const ORDER_PLATFORMS: OrderPlatform[] = [
  { id: "direct", name: { ar: "مباشر / المعرض", en: "Direct Walk-in" }, icon: "🏪", prefix: "", badgeClass: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30" },
  { id: "talabat", name: { ar: "تطبيق طلبات (Talabat)", en: "Talabat App" }, icon: "🛵", prefix: "TLB-", badgeClass: "bg-orange-500/15 text-orange-700 dark:text-orange-400 border-orange-500/30" },
  { id: "waffarha", name: { ar: "تطبيق وفرها (Waffarha)", en: "Waffarha App" }, icon: "🎟️", prefix: "WFR-", badgeClass: "bg-red-500/15 text-red-700 dark:text-red-400 border-red-500/30" },
  { id: "jahez", name: { ar: "تطبيق جاهز (Jahez)", en: "Jahez App" }, icon: "🟡", prefix: "JHZ-", badgeClass: "bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30" },
  { id: "elmenus", name: { ar: "المنيوز (Elmenus)", en: "Elmenus" }, icon: "🍔", prefix: "ELM-", badgeClass: "bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30" },
  { id: "hungerstation", name: { ar: "هنقرستيشن (HungerStation)", en: "HungerStation" }, icon: "🥘", prefix: "HNG-", badgeClass: "bg-yellow-500/15 text-yellow-700 dark:text-yellow-400 border-yellow-500/30" },
  { id: "noon", name: { ar: "نون فود (Noon Food)", en: "Noon Food" }, icon: "🛍️", prefix: "NON-", badgeClass: "bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30" },
  { id: "mrsool", name: { ar: "مرسول (Mrsool)", en: "Mrsool" }, icon: "🟢", prefix: "MRS-", badgeClass: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30" },
  { id: "other", name: { ar: "تطبيق آخر (Other App)", en: "Other App" }, icon: "📱", prefix: "APP-", badgeClass: "bg-purple-500/15 text-purple-700 dark:text-purple-400 border-purple-500/30" },
];

// POS Categories
const POS_CATEGORIES = [
  { id: "all", ar: "الكل", en: "All Items", icon: "✨" },
  { id: "عشاق الرز", ar: "عشاق الرز", en: "Rice Pudding", icon: "🥣" },
  { id: "الفتة", ar: "الفتة الملكية", en: "Royal Fatta", icon: "🍨" },
  { id: "دنيا الدلع", ar: "دنيا الدلع والمدلعة", en: "Specialties", icon: "🍯" },
  { id: "الطواجن", ar: "طواجن ساخنة", en: "Hot Tajins", icon: "🍲" },
  { id: "شاورما الوزير", ar: "شاورما الحلو", en: "Sweet Shawarma", icon: "🌯" },
  { id: "كيك وتشييز", ar: "كيك وتشيز كيك", en: "Cakes & Sweets", icon: "🍰" },
  { id: "كشري الحلو", ar: "كشري الحلو", en: "Sweet Koshary", icon: "🍧" },
  { id: "القشطوطة", ar: "القشطوطة الأصلية", en: "Kashtouta", icon: "🍮" },
  { id: "علب الهدايا", ar: "علب هدايا وبوكسات", en: "Gift Boxes", icon: "🎁" },
  { id: "مشروبات وإضافات", ar: "مشروبات وإضافات", en: "Drinks & Extras", icon: "🥤" },
];

// Comprehensive POS Product Image Mapping (Re-exported from centralized inventory store)
export { PRODUCT_IMAGE_MAP, resolveProductImage };

// POS Payment Method Definition
export interface PosPaymentMethodConfig {
  id: string;
  name: { ar: string; en: string };
  icon: string;
  badgeClass: string;
  shortcut?: string;
  category: "cash" | "card" | "wallet" | "voucher" | "split" | "credit" | "custom";
  description?: { ar: string; en: string };
  isCustom?: boolean;
}

export const DEFAULT_PAYMENT_METHODS: PosPaymentMethodConfig[] = [
  {
    id: "cash",
    name: { ar: "نقداً (كاش)", en: "Cash" },
    icon: "💵",
    badgeClass: "bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300",
    shortcut: "F4",
    category: "cash",
    description: { ar: "سداد نقدي مباشر بدرج الكاشير", en: "Direct cash drawer payment" },
  },
  {
    id: "card",
    name: { ar: "فيزا / شبكة", en: "Card POS" },
    icon: "💳",
    badgeClass: "bg-blue-500/15 border-blue-500/40 text-blue-700 dark:text-blue-300",
    shortcut: "F5",
    category: "card",
    description: { ar: "ماكينة نقاط البيع POS / مدى", en: "Debit & Credit Card POS Terminal" },
  },
  {
    id: "visa_bank_misr",
    name: { ar: "فيزا بنك مصر", en: "Visa Bank Misr" },
    icon: "🏦",
    badgeClass: "bg-sky-500/15 border-sky-500/40 text-sky-700 dark:text-sky-300",
    category: "card",
    description: { ar: "ماكينة فيزا بنك مصر", en: "Banque Misr Card Terminal" },
  },
  {
    id: "visa_talabat",
    name: { ar: "فيزا طلبات", en: "Visa Talabat" },
    icon: "🛵",
    badgeClass: "bg-orange-500/15 border-orange-500/40 text-orange-700 dark:text-orange-300",
    category: "card",
    description: { ar: "دفع فيزا عبر طلبات", en: "Talabat Visa / Card Payment" },
  },
  {
    id: "wallet",
    name: { ar: "إنستاباي / محفظة", en: "InstaPay / Wallet" },
    icon: "📱",
    badgeClass: "bg-purple-500/15 border-purple-500/40 text-purple-700 dark:text-purple-300",
    shortcut: "F6",
    category: "wallet",
    description: { ar: "تحويل إنستاباي أو المحافظ الذكية", en: "InstaPay or Mobile e-Wallet" },
  },
  {
    id: "waffarha_voucher",
    name: { ar: "قسيمة وفرها", en: "Waffarha Voucher" },
    icon: "🎟️",
    badgeClass: "bg-red-500/15 border-red-500/40 text-red-700 dark:text-red-300",
    shortcut: "F7",
    category: "voucher",
    description: { ar: "كوبون أو قسيمة خصم وفرها", en: "Waffarha promotional coupon" },
  },
  {
    id: "talabat",
    name: { ar: "تطبيق طلبات", en: "Talabat App" },
    icon: "🛵",
    badgeClass: "bg-orange-500/15 border-orange-500/40 text-orange-700 dark:text-orange-300",
    category: "wallet",
    description: { ar: "تحصيل وسداد عبر تطبيق طلبات", en: "Talabat delivery app payment" },
  },
  {
    id: "split",
    name: { ar: "دفع مجزأ", en: "Split Pay" },
    icon: "🔄",
    badgeClass: "bg-teal-500/15 border-teal-500/40 text-teal-700 dark:text-teal-300",
    shortcut: "F8",
    category: "split",
    description: { ar: "تقسيم الحساب بين الكاش والفيزا", en: "Split between Cash & Card" },
  },
  {
    id: "fawry",
    name: { ar: "فوري / أمان", en: "Fawry / Aman" },
    icon: "⚡",
    badgeClass: "bg-yellow-500/15 border-yellow-500/40 text-yellow-700 dark:text-yellow-400",
    category: "wallet",
    description: { ar: "سداد عبر كود فوري أو أمان", en: "Fawry Pay or Aman POS" },
  },
  {
    id: "credit",
    name: { ar: "آجل / حساب عميل", en: "On Account" },
    icon: "🏢",
    badgeClass: "bg-amber-500/15 border-amber-500/40 text-amber-700 dark:text-amber-300",
    category: "credit",
    description: { ar: "تسجيل المديونية على حساب العميل", en: "Charge to customer credit ledger" },
  },
  {
    id: "valu",
    name: { ar: "تقسيط (ValU)", en: "ValU BNPL" },
    icon: "🛍️",
    badgeClass: "bg-indigo-500/15 border-indigo-500/40 text-indigo-700 dark:text-indigo-300",
    category: "card",
    description: { ar: "تقسيط عبر فاليو أو سهولة", en: "Buy Now Pay Later Installment" },
  },
];

export interface PosCompletedOrder {
  id: string;
  receiptNumber?: number | undefined;
  date: string;
  branch: (typeof POS_BRANCHES)[number];
  cashierId: string;
  cashierName: string;
  customer: { name: string; phone: string };
  items: CartItem[];
  subtotal: number;
  vat: number;
  discount: number;
  deliveryFee: number;
  total: number;
  paymentMethod: string;
  paymentMethodLabel?: string | undefined;
  splitBreakdown?: { cash: number; card: number } | undefined;
  tendered: number;
  change: number;
  orderType: string;
  orderPlatform?: string | undefined;
  orderPlatformName?: string | undefined;
  orderRefNumber?: string | undefined;
}

export const INITIAL_ORDERS_HISTORY: PosCompletedOrder[] = [];

// Direct Quantity Editor Component for POS Cart Items
interface CartItemQtyControlProps {
  itemId: string;
  quantity: number;
  maxStock: number;
  onUpdateQty: (delta: number) => void;
  onSetQty: (newQty: number) => void;
  lang: string;
}

function CartItemQtyControl({
  quantity,
  maxStock,
  onUpdateQty,
  onSetQty,
  lang,
}: CartItemQtyControlProps) {
  // Guarantee max stock is at least 1 for items in cart
  const safeMax = Math.max(1, maxStock);
  const [val, setVal] = useState<string>(String(Math.min(quantity, safeMax)));
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setVal(String(Math.min(quantity, safeMax)));
  }, [quantity, safeMax]);

  const commitValue = (inputStr: string) => {
    let parsed = parseInt(inputStr, 10);
    if (isNaN(parsed) || parsed < 1) {
      setVal(String(quantity));
    } else if (parsed > safeMax) {
      onSetQty(safeMax);
      setVal(String(safeMax));
    } else {
      onSetQty(parsed);
      setVal(String(parsed));
    }
  };

  const isAtMax = quantity >= safeMax;

  return (
    <div className="flex items-center gap-0.5 bg-muted/60 p-0.5 rounded-xl border border-border/60 shadow-2xs">
      <button
        type="button"
        onClick={() => onUpdateQty(-1)}
        className="w-5 h-5 rounded-lg bg-card text-foreground hover:bg-muted flex items-center justify-center font-black transition-colors cursor-pointer shadow-2xs shrink-0 select-none"
        title={lang === "ar" ? "تقليل الكمية" : "Decrease quantity"}
      >
        <Minus className="w-2.5 h-2.5" />
      </button>

      <input
        ref={inputRef}
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        value={val}
        onChange={(e) => {
          const cleaned = e.target.value.replace(/[^0-9]/g, "");
          if (cleaned === "") {
            setVal("");
            return;
          }
          let parsed = parseInt(cleaned, 10);
          if (isNaN(parsed) || parsed < 1) parsed = 1;

          // Strictly enforce: never exceed max stock
          if (parsed > safeMax) {
            parsed = safeMax;
            setVal(String(safeMax));
            onSetQty(safeMax);
          } else {
            setVal(cleaned);
            onSetQty(parsed);
          }
        }}
        onBlur={() => commitValue(val)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            inputRef.current?.blur();
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            if (!isAtMax) onUpdateQty(1);
          } else if (e.key === "ArrowDown") {
            e.preventDefault();
            onUpdateQty(-1);
          }
        }}
        onFocus={(e) => e.target.select()}
        className={`w-8 sm:w-10 text-center text-xs font-mono font-black rounded-md py-0.5 transition-all cursor-text selection:bg-primary/25 ${isAtMax
          ? "text-amber-700 dark:text-amber-300 bg-amber-500/15 font-black border border-amber-500/30"
          : "text-foreground bg-transparent hover:bg-background/80 focus:bg-background focus:ring-1.5 focus:ring-primary focus:outline-none"
          }`}
        title={
          lang === "ar"
            ? `الكمية (الرصيد المتاح: ${safeMax})`
            : `Quantity (Available stock: ${safeMax})`
        }
        aria-label={lang === "ar" ? "الكمية" : "Quantity"}
      />

      <button
        type="button"
        disabled={isAtMax}
        onClick={() => {
          if (!isAtMax) onUpdateQty(1);
        }}
        className={`w-5 h-5 rounded-lg flex items-center justify-center font-black transition-colors shadow-2xs shrink-0 select-none ${isAtMax
          ? "bg-muted text-muted-foreground/30 cursor-not-allowed opacity-40"
          : "bg-card text-foreground hover:bg-muted cursor-pointer"
          }`}
        title={
          isAtMax
            ? (lang === "ar" ? `تم الوصول للحد الأقصى المتاح بالمخزن (${safeMax})` : `Max stock reached (${safeMax})`)
            : (lang === "ar" ? "زيادة الكمية" : "Increase quantity")
        }
      >
        <Plus className="w-2.5 h-2.5" />
      </button>
    </div>
  );
}

export function PosPage() {
  const { t, pick, money, lang, dir, toggle } = useI18n();
  const { calculateProductDiscount, incrementDiscountUsage } = useDiscountsStore();
  const { settings } = useCompanySettings();
  const {
    stockRecords: branchStockRecords,
    getBranchStock,
    deductBranchStock,
  } = useBranchInventoryStore();
  const currencySymbol = lang === "ar" ? "ج.م" : "EGP";
  const { currentUser, logout } = useAuthStore();
  const navigate = useNavigate();
  const { addDocument, documents, nextCode } = useSalesStore();
  const { partners } = usePartnersStore();
  const liveCustomers = useMemo(
    () => partners.filter((p) => p.type === "customer"),
    [partners]
  );

  const hasOnlyPosPermission =
    currentUser?.role === "pos_cashier" ||
    (!currentUser?.role?.includes("admin") &&
      currentUser?.allowedPages?.length > 0 &&
      currentUser?.allowedPages?.every((p) => p === "/pos"));

  // Fullscreen Kiosk Mode
  const [isKioskMode, setIsKioskMode] = useState(false);

  // Dark Mode Theme Management
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    if (typeof window !== "undefined") {
      return (
        document.documentElement.classList.contains("dark") ||
        localStorage.getItem("wazeer_theme") === "dark"
      );
    }
    return false;
  });

  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add("dark");
      localStorage.setItem("wazeer_theme", "dark");
    } else {
      document.documentElement.classList.remove("dark");
      localStorage.setItem("wazeer_theme", "light");
    }
  }, [isDarkMode]);

  // Live Inventory Store (branches, products, categories, boms all from DB)
  const {
    products: inventoryProducts,
    categories: inventoryCategories,
    branches: dbBranches,
    boms: inventoryBoms,
    adjustStock,
    consumeAssemblyStock,
    refreshStockMoves: refreshInventory,
  } = useInventoryStore();

  // Resolve assigned branch for currentUser (strictly checks branch assignment)
  // If user is assigned to a branch, returns that branch. If not assigned, returns null (empty).
  const assignedBranch = useMemo(() => {
    if (!currentUser) return null;

    // 1. Direct branchCode on currentUser
    const userBranchCode = (currentUser as any).branchCode?.toLowerCase()?.trim();
    if (userBranchCode) {
      const foundInPos = POS_BRANCHES.find((b) => b.id.toLowerCase() === userBranchCode);
      if (foundInPos) {
        return {
          id: foundInPos.id,
          name: { ar: foundInPos.ar, en: foundInPos.en },
          phone: foundInPos.phone,
        };
      }
      const foundInDb = dbBranches.find(
        (b) => b.code?.toLowerCase() === userBranchCode || b.id?.toLowerCase() === userBranchCode
      );
      if (foundInDb) return foundInDb;
    }

    // 2. Direct branchName on currentUser
    if ((currentUser as any).branchName?.ar) {
      const bn = (currentUser as any).branchName;
      return {
        id: userBranchCode || "branch-assigned",
        name: { ar: bn.ar, en: bn.en || bn.ar },
        phone: "",
      };
    }

    // 3. Match from BRANCH_CASHIERS_REGISTRY using email, username, id, or department/roleLabel/name
    const userEmail = currentUser.email?.toLowerCase()?.trim() || "";
    const userId = currentUser.id?.toLowerCase() || "";
    const reg = BRANCH_CASHIERS_REGISTRY.find(
      (bc) =>
        bc.email.toLowerCase() === userEmail ||
        bc.username.toLowerCase() === userEmail ||
        userId.includes(bc.branchCode) ||
        userEmail.includes(bc.branchCode) ||
        currentUser.name?.ar?.includes(bc.branchNameAr) ||
        currentUser.department?.ar?.includes(bc.branchNameAr) ||
        currentUser.roleLabel?.ar?.includes(bc.branchNameAr)
    );

    if (reg) {
      const foundInPos = POS_BRANCHES.find((b) => b.id.toLowerCase() === reg.branchCode.toLowerCase());
      if (foundInPos) {
        return {
          id: foundInPos.id,
          name: { ar: foundInPos.ar, en: foundInPos.en },
          phone: foundInPos.phone,
        };
      }
      const foundInDb = dbBranches.find(
        (b) => b.code?.toLowerCase() === reg.branchCode.toLowerCase() || b.id?.toLowerCase() === reg.branchCode.toLowerCase()
      );
      if (foundInDb) return foundInDb;

      return {
        id: reg.branchCode,
        name: { ar: `فرع ${reg.branchNameAr}`, en: `${reg.branchNameEn} Branch` },
        phone: "",
      };
    }

    // 4. User is NOT assigned to any branch -> return null (show empty)
    return null;
  }, [currentUser, dbBranches]);

  const activeBranch = assignedBranch;

  // Selected Branch — derived from assigned branch.
  // If not assigned to any branch, defaults to Main Branch (Korba).
  const selectedBranch = useMemo(() => {
    if (activeBranch) {
      return {
        id: activeBranch.id,
        ar: activeBranch.name.ar,
        en: activeBranch.name.en,
        phone: (activeBranch as any).phone || "",
      };
    }
    const defaultBr = POS_BRANCHES[0]!;
    return {
      id: defaultBr.id,
      ar: defaultBr.ar,
      en: defaultBr.en,
      phone: defaultBr.phone || "",
    };
  }, [activeBranch]);

  const { activeBusinessDay, activeSchedule, refresh: refreshBusinessDay } = usePosBusinessDayStore(selectedBranch.id);

  // Live operating hours enforcement clock (ticks every 1s for live countdown + syncs schedule every 60s)
  const [liveHoursNow, setLiveHoursNow] = useState(() => new Date());
  useEffect(() => {
    const tick = setInterval(() => setLiveHoursNow(new Date()), 1000);
    const sync = setInterval(() => {
      refreshBusinessDay?.();
    }, 60000);
    return () => {
      clearInterval(tick);
      clearInterval(sync);
    };
  }, [refreshBusinessDay]);

  const liveOperatingHoursStatus = useMemo(
    () => checkOperatingHoursStatus(activeSchedule, liveHoursNow),
    [activeSchedule, liveHoursNow]
  );

  // Multi-Users / Cashiers for this branch
  const [allCashiers, setAllCashiers] = useState<PosCashierUser[]>(POS_BRANCH_CASHIERS);

  // Cashiers assigned to the currently selected branch
  const branchCashiers = useMemo(() => {
    return allCashiers.filter((c) => c.branchId === selectedBranch.id);
  }, [allCashiers, selectedBranch.id]);



  // Resolve Active Cashier User on this POS Terminal strictly from currentUser
  // This guarantees that each logged-in cashier user has their own unique ID, orders, balance, and reports
  const resolveCashierFromAuth = useCallback(
    (user: typeof currentUser, branchId: string): PosCashierUser => {
      if (user?.id) {
        const cleanCode = user.id.replace(/\D/g, "").slice(-3) || "101";
        const isAdmin = user.role === "admin";
        return {
          id: user.id,
          branchId,
          name: user.name || { ar: "كاشير مناوب", en: "Duty Cashier" },
          code: cleanCode,
          role: (isAdmin ? "branch_manager" : "cashier") as any,
          roleLabel: user.roleLabel || { ar: "كاشير الفرع", en: "Branch Cashier" },
          avatar: isAdmin ? "👑" : "👨‍🍳",
          avatarBg: user.avatarBg,
        };
      }
      return POS_BRANCH_CASHIERS[0]!;
    },
    []
  );

  // Active Cashier User on this POS Terminal
  const [activeCashier, setActiveCashier] = useState<PosCashierUser>(() => {
    return resolveCashierFromAuth(currentUser, selectedBranch.id);
  });

  // Automatically keep activeCashier synced with authenticated user & branch
  useEffect(() => {
    if (currentUser?.id) {
      setActiveCashier(resolveCashierFromAuth(currentUser, selectedBranch.id));
    }
  }, [currentUser, selectedBranch.id, resolveCashierFromAuth]);

  // Role-based access: cashiers only see their own shift, orders, and held tickets
  const isCashierRole = currentUser?.role === "pos_cashier" || activeCashier.role === "cashier";



  // User Shifts Map (Keyed by Cashier ID: loaded live from Supabase)
  const [userShifts, setUserShifts] = useState<Record<string, CashierShiftData>>(INITIAL_CASHIER_SHIFTS);

  // Current Active Cashier's Personal Shift Stats
  const activeShift = useMemo<CashierShiftData>(() => {
    if (userShifts[activeCashier.id]) {
      return userShifts[activeCashier.id]!;
    }
    const branchCode = selectedBranch.id.includes("-")
      ? selectedBranch.id.split("-")[0]?.slice(0, 4).toUpperCase()
      : selectedBranch.id.slice(0, 4).toUpperCase();
    return {
      shiftNumber: `SHIFT-${branchCode}-${activeCashier.code}`,
      openedAt: "09:00 ص",
      openingCash: 0,
      totalSales: 0,
      cashSales: 0,
      cardSales: 0,
      walletSales: 0,
      ordersCount: 0,
    };
  }, [userShifts, activeCashier.id, selectedBranch.id, activeCashier.code]);

  // Alias for backward compatibility
  const shiftStats = activeShift;

  // Orders History (all completed orders on this POS - loaded live from Supabase)
  const [ordersHistory, setOrdersHistory] = useState<PosCompletedOrder[]>([]);

  // Active User's Own Orders
  const myOrders = useMemo(() => {
    return ordersHistory.filter(
      (o) => o.cashierId === activeCashier.id && o.branch.id === selectedBranch.id
    );
  }, [ordersHistory, activeCashier.id, selectedBranch.id]);

  // All Branch Orders
  const branchOrders = useMemo(() => {
    return ordersHistory.filter((o) => o.branch.id === selectedBranch.id);
  }, [ordersHistory, selectedBranch.id]);

  // Fetch Live Orders History & Cashier Shifts from Supabase Database
  const fetchDbPosData = useCallback(async () => {
    try {
      // 1. Fetch Orders with Items
      const { data: ordersData, error: ordersErr } = await supabase
        .from("pos_orders")
        .select("*, pos_order_items(*)")
        .order("created_at", { ascending: false })
        .limit(1000);

      if (!ordersErr && ordersData && ordersData.length > 0) {
        const mappedOrders: PosCompletedOrder[] = ordersData.map((o: any) => {
          const br = POS_BRANCHES.find((b) => b.id === o.branch_id) || {
            id: o.branch_id,
            ar: o.branch_id,
            en: o.branch_id,
            phone: "",
          };
          const items: CartItem[] = (o.pos_order_items || []).map((it: any) => ({
            id: it.id,
            product: {
              id: it.product_id || undefined,
              sku: it.sku,
              name: { ar: it.name_ar, en: it.name_en },
              category: "",
              price: Number(it.unit_price),
              stock: 0,
              unit: { ar: "علبة", en: "box" },
              image: resolveProductImage({ sku: it.sku, name: { ar: it.name_ar, en: it.name_en } }),
            },
            quantity: Number(it.quantity),
            unitPrice: Number(it.unit_price),
            discount: 0,
            note: it.notes || undefined,
          }));

          return {
            id: o.order_number || o.id,
            date: formatOrderDateTimeEnglish(o.created_at),
            branch: br,
            cashierId: o.cashier_id,
            cashierName: o.cashier_name,
            customer: {
              name: o.customer_name || (lang === "ar" ? "عميل نقدي" : "Walk-in Guest"),
              phone: o.customer_phone || "",
            },
            items,
            subtotal: Number(o.subtotal || 0),
            vat: Number(o.tax_amount || 0),
            discount: Number(o.discount_amount || 0),
            deliveryFee: Number(o.delivery_fee || 0),
            total: Number(o.total || 0),
            paymentMethod: o.payment_method,
            tendered: Number(o.tender_amount || o.total || 0),
            change: Number(o.change_amount || 0),
            orderType: o.order_type,
            orderPlatform: o.order_platform || "direct",
            orderRefNumber: o.order_ref_number || undefined,
          };
        });
        setOrdersHistory(mappedOrders);
      }

      // 2. Fetch Shifts from Supabase pos_shifts
      const { data: shiftsData, error: shiftsErr } = await supabase
        .from("pos_shifts")
        .select("*")
        .eq("status", "open");

      if (!shiftsErr && shiftsData && shiftsData.length > 0) {
        setUserShifts((prev) => {
          const next = { ...prev };
          for (const s of shiftsData) {
            const notesStr = String((s as any).notes || "");
            const openingApprovalStatus: "none" | "pending" | "approved" = notesStr.includes("[OPENING_APPROVED")
              ? "approved"
              : notesStr.includes("[OPENING_PENDING_MANAGER_APPROVAL]")
                ? "pending"
                : "none";
            next[s.cashier_id] = {
              shiftNumber: s.shift_number,
              openedAt: new Date(s.opened_at).toLocaleTimeString("en-US", {
                timeZone: "Africa/Cairo",
                hour: "2-digit",
                minute: "2-digit",
              }),
              openingCash: Number(s.opening_cash),
              openingApprovalStatus,
              totalSales: Number(s.total_sales),
              cashSales: Number(s.cash_sales),
              cardSales: Number(s.card_sales),
              walletSales: Number(s.wallet_sales),
              ordersCount: Number(s.orders_count),
            };
          }
          return next;
        });
      }
    } catch (e) {
      console.error("Error fetching POS data from Supabase:", e);
    }
  }, [lang]);

  useEffect(() => {
    fetchDbPosData();

    // Subscribe to realtime updates for live sync across devices
    const channel = supabase
      .channel("pos_db_realtime")
      .on("postgres_changes", { event: "*", schema: "public", table: "pos_orders" }, () => fetchDbPosData())
      .on("postgres_changes", { event: "*", schema: "public", table: "pos_shifts" }, () => fetchDbPosData())
      .subscribe();

    const syncCatalogNow = () => {
      if (typeof navigator === "undefined" || navigator.onLine) {
        refreshInventory().catch(() => { });
      }
    };
    const intervalId = setInterval(syncCatalogNow, 15000);
    const onVisibility = () => {
      if (document.visibilityState === "visible") syncCatalogNow();
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      supabase.removeChannel(channel);
      clearInterval(intervalId);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [fetchDbPosData, refreshInventory]);

  // Cashier Switcher Modal State
  const [showCashierSwitchModal, setShowCashierSwitchModal] = useState(false);
  const [cashierPinInput, setCashierPinInput] = useState("");
  const [showCashierPin, setShowCashierPin] = useState(false);
  const [showNewCashierForm, setShowNewCashierForm] = useState(false);
  const [newCashierForm, setNewCashierForm] = useState({
    nameAr: "",
    nameEn: "",
    code: "",
    role: "cashier" as "cashier" | "lead_cashier" | "supervisor" | "branch_manager",
  });

  // Cashier Orders History Modal State ("طلباتي")
  const [showMyOrdersModal, setShowMyOrdersModal] = useState(false);
  const [ordersViewMode, setOrdersViewMode] = useState<"my_orders" | "all_branch">("my_orders");
  const [ordersSearchQuery, setOrdersSearchQuery] = useState("");
  const [shiftModalTab, setShiftModalTab] = useState<"my_shift" | "all_cashiers">("my_shift");

  // Force cashier role to stay on own shift and own orders only
  useEffect(() => {
    if (isCashierRole) {
      if (shiftModalTab !== "my_shift") setShiftModalTab("my_shift");
      if (ordersViewMode !== "my_orders") setOrdersViewMode("my_orders");
    }
  }, [isCashierRole, shiftModalTab, ordersViewMode]);

  // Blind Cash Drawer Count & Shift Reconciliation State
  const [countedCashInput, setCountedCashInput] = useState<string>("");
  const [countedCashNotes, setCountedCashNotes] = useState<string>("");
  const [shiftCloseStep, setShiftCloseStep] = useState<"input" | "review" | "confirm">("input");
  const [myOrdersPage, setMyOrdersPage] = useState(1);
  const MY_ORDERS_PER_PAGE = 30;
  const [isSubmittingShiftClose, setIsSubmittingShiftClose] = useState<boolean>(false);
  const [reconciledShifts, setReconciledShifts] = useState<
    Record<
      string,
      {
        isClosed: boolean;
        closedAt: string;
        expectedCash: number;
        actualCash: number;
        variance: number;
        status: "balanced" | "surplus" | "shortage";
        notes?: string;
        snapshot: CashierShiftData;
      }
    >
  >({});

  const currentReconciliation = reconciledShifts[activeCashier.id] || null;

  // Handle Confirm Shift Close: Blind reconciliation, variance calculation, and direct admin notification
  const handleConfirmShiftClose = async () => {
    const rawVal = countedCashInput.trim();
    if (!rawVal || isNaN(Number(rawVal)) || Number(rawVal) < 0) {
      toast.error(
        lang === "ar"
          ? "يرجى كتابة النقدية الفعلية الموجودة بالدرج (0 أو أكثر) لتأكيد الجرد"
          : "Please enter your counted cash on hand (0 or more) to reconcile"
      );
      return;
    }

    const actualCash = Number(rawVal);
    const expectedCash = activeShift.openingCash + activeShift.cashSales;
    const variance = actualCash - expectedCash;
    const status: "balanced" | "surplus" | "shortage" =
      variance === 0 ? "balanced" : variance > 0 ? "surplus" : "shortage";

    setIsSubmittingShiftClose(true);

    try {
      const activeCashierDisplayName = pick(activeCashier.name.ar, activeCashier.name.en);
      const branchDisplayName = pick(selectedBranch.ar, selectedBranch.en);
      const nowTimeStr = new Date().toLocaleTimeString("ar-EG", {
        timeZone: "Africa/Cairo",
        hour: "2-digit",
        minute: "2-digit",
      });

      // 1. Prepare Direct System Admin Notification (Hafez Rahim)
      const adminNotifId = `shift-close-${activeShift.shiftNumber}-${Date.now()}`;
      const adminNotifTitle = {
        ar:
          status === "shortage"
            ? `🚨 عجز بصندوق كاشير (${money(Math.abs(variance))})`
            : status === "surplus"
              ? `⚠️ زيادة بصندوق كاشير (+${money(variance)})`
              : `✅ إغلاق وردية كاشير متطابقة بالكامل (0 ج.م)`,
        en:
          status === "shortage"
            ? `🚨 Cash Deficit on Drawer Close (-${money(Math.abs(variance))})`
            : status === "surplus"
              ? `⚠️ Cash Surplus on Drawer Close (+${money(variance)})`
              : `✅ Shift Closed - Drawer Balanced (0 EGP)`,
      };

      const adminNotifDesc = {
        ar: `أغلق الكاشير ${activeCashierDisplayName} (كود ${activeCashier.code}) ورديته بفرع ${branchDisplayName}. النقدية المتوقعة: ${money(expectedCash)} | المحصية فعلياً: ${money(actualCash)} | الفارق: ${status === "shortage"
          ? `عجز قدره ${money(Math.abs(variance))}`
          : status === "surplus"
            ? `زيادة قدرها ${money(variance)}`
            : "مطابق تماماً بدون أي فارق"
          }.${countedCashNotes ? ` ملاحظات الكاشير: ${countedCashNotes}` : ""}`,
        en: `Cashier ${activeCashierDisplayName} (Code ${activeCashier.code}) closed shift at ${branchDisplayName}. Expected: ${money(expectedCash)} | Actual Counted: ${money(actualCash)} | Variance: ${status === "shortage"
          ? `Deficit ${money(Math.abs(variance))}`
          : status === "surplus"
            ? `Surplus ${money(variance)}`
            : "Balanced (0 EGP)"
          }.${countedCashNotes ? ` Notes: ${countedCashNotes}` : ""}`,
      };

      const adminNotificationItem = {
        id: adminNotifId,
        title: adminNotifTitle,
        desc: adminNotifDesc,
        time: { ar: "الآن", en: "Just now" },
        type: (status === "shortage" ? "warning" : status === "surplus" ? "info" : "success") as
          | "warning"
          | "info"
          | "success",
        read: false,
        reconciliationPayload: {
          shiftNumber: activeShift.shiftNumber,
          shortShiftNumber: formatShortShiftId(activeShift.shiftNumber),
          cashierId: activeCashier.id,
          cashierCode: activeCashier.code,
          branchId: selectedBranch.id,
          expectedCash,
          actualCash,
          variance,
          status,
          notes: countedCashNotes,
        },
      };

      // 2. Dispatch event to AppShell

      window.dispatchEvent(
        new CustomEvent("hafez-system-notification", { detail: adminNotificationItem })
      );

      // 3. Insert into Supabase audit_log for permanent administrative trace
      try {
        await supabase.from("audit_log").insert({
          action:
            status === "shortage"
              ? "SHIFT_CLOSE_SHORTAGE"
              : status === "surplus"
                ? "SHIFT_CLOSE_SURPLUS"
                : "SHIFT_CLOSE_BALANCED",
          actor_name: activeCashierDisplayName,
          entity: "pos_shifts",
          entity_id: activeShift.shiftNumber,
          source: "human",
          payload: {
            cashier_id: activeCashier.id,
            cashier_code: activeCashier.code,
            cashier_name: activeCashierDisplayName,
            branch_id: selectedBranch.id,
            branch_name: branchDisplayName,
            opening_cash: activeShift.openingCash,
            cash_sales: activeShift.cashSales,
            card_sales: activeShift.cardSales,
            wallet_sales: activeShift.walletSales,
            total_sales: activeShift.totalSales,
            orders_count: activeShift.ordersCount,
            expected_cash: expectedCash,
            actual_cash: actualCash,
            variance: variance,
            status: status,
            notes: countedCashNotes,
            admin_notified: "Hafez Rahim (System Admin)",
            closed_at: new Date().toISOString(),
          },
        });
      } catch (err) {
        console.error("Audit log error:", err);
      }

      // 4. Update Supabase pos_shifts table if exists
      try {
        const shortShift = formatShortShiftId(activeShift.shiftNumber);
        const shiftCore = shortShift ? shortShift.replace(/^SHIFT-/, "") : "";
        await supabase
          .from("pos_shifts")
          .update({
            status: "closed",
            closed_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          })
          .eq("shift_number", activeShift.shiftNumber);

        if (shiftCore) {
          await supabase
            .from("pos_shifts")
            .update({
              status: "closed",
              closed_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            })
            .ilike("shift_number", `%${shiftCore}%`);
        }
      } catch (err) {
        console.error("Shift update error:", err);
      }

      // 5. Update local reconciled shifts state with rich identifiers
      const shortShiftNum = formatShortShiftId(activeShift.shiftNumber);
      const reconciliationData = {
        isClosed: true,
        closedAt: nowTimeStr,
        expectedCash,
        actualCash,
        variance,
        status,
        notes: countedCashNotes,
        shiftNumber: activeShift.shiftNumber,
        shortShiftNumber: shortShiftNum,
        cashierId: activeCashier.id,
        cashierCode: activeCashier.code,
        cashierName: activeCashierDisplayName,
        branchId: selectedBranch.id,
        snapshot: { ...activeShift },
      };

      setReconciledShifts((prev) => ({
        ...prev,
        [activeCashier.id]: reconciliationData,
        [activeShift.shiftNumber]: reconciliationData,
        ...(shortShiftNum ? { [shortShiftNum]: reconciliationData } : {}),
      }));

      try {
        window.dispatchEvent(
          new CustomEvent("pos-shift-reconciled", { detail: reconciliationData })
        );
      } catch { }

      // 6. Direct notification feedback to screen
      if (status === "shortage") {
        toast.error(
          lang === "ar"
            ? `⚠️ تم رصد عجز بالصندوق بقيمة ${money(Math.abs(variance))}، وتم إرسال إشعار فوري لمدير النظام (م. حافظ رحيم)!`
            : `⚠️ Cash deficit of ${money(Math.abs(variance))} detected! Direct alert dispatched to System Admin.`
        );
      } else if (status === "surplus") {
        toast.warning(
          lang === "ar"
            ? `ℹ️ تم رصد زيادة بالصندوق بقيمة ${money(variance)}، وتم إرسال إشعار فوري لمدير النظام (م. حافظ رحيم)!`
            : `ℹ️ Cash surplus of ${money(variance)} recorded! Direct alert dispatched to System Admin.`
        );
      } else {
        toast.success(
          lang === "ar"
            ? `✅ الصندوق مطابق تماماً بدون أي عجز أو زيادة! تم إغلاق الوردية وإخطار مدير النظام بنجاح.`
            : `✅ Shift perfectly balanced! Drawer closed and System Admin notified.`
        );
      }
    } finally {
      setIsSubmittingShiftClose(false);
    }
  };

  const handleUpdateOpeningCash = async () => {
    const val = Number(openingCashInput);
    if (isNaN(val) || val < 0) {
      toast.error(lang === "ar" ? "يرجى إدخال مبلغ افتتاحي صحيح (0 أو أكثر)" : "Please enter a valid opening cash amount (0 or more)");
      return;
    }
    const needsManagerAccept = val > 0;
    const approvalNote = needsManagerAccept ? "[OPENING_PENDING_MANAGER_APPROVAL]" : "";
    const updatedShift: CashierShiftData = {
      ...activeShift,
      openingCash: val,
      openingApprovalStatus: needsManagerAccept ? "pending" : "none",
    };
    setUserShifts((prev) => ({ ...prev, [activeCashier.id]: updatedShift }));
    try {
      const { data: existing } = await supabase
        .from("pos_shifts")
        .select("id")
        .eq("branch_id", selectedBranch.id)
        .eq("cashier_id", activeCashier.id)
        .eq("status", "open")
        .maybeSingle();
      if (existing) {
        await (supabase as any)
          .from("pos_shifts")
          .update({
            opening_cash: val,
            notes: approvalNote || null,
            updated_at: new Date().toISOString(),
          })
          .eq("id", existing.id);
      } else {
        await (supabase as any).from("pos_shifts").insert({
          shift_number: updatedShift.shiftNumber,
          branch_id: selectedBranch.id,
          cashier_id: activeCashier.id,
          cashier_name: pick(activeCashier.name.ar, activeCashier.name.en),
          status: "open",
          opening_cash: val,
          notes: approvalNote || null,
          total_sales: updatedShift.totalSales,
          cash_sales: updatedShift.cashSales,
          card_sales: updatedShift.cardSales,
          wallet_sales: updatedShift.walletSales,
          orders_count: updatedShift.ordersCount,
        });
      }
      if (needsManagerAccept) {
        await (supabase as any).from("audit_log").insert({
          action: "OPENING_CASH_PENDING_APPROVAL",
          actor_name: pick(activeCashier.name.ar, activeCashier.name.en),
          entity: "pos_shifts",
          entity_id: updatedShift.shiftNumber,
          source: "human",
          payload: { branch_id: selectedBranch.id, cashier_id: activeCashier.id, opening_cash: val },
        });
      }
      toast.success(
        needsManagerAccept
          ? (lang === "ar"
            ? `تم تسجيل الرصيد الافتتاحي (${money(val)}) — بانتظار قبول مدير الفرع`
            : `Opening cash (${money(val)}) saved — awaiting branch manager acceptance`)
          : (lang === "ar"
            ? `تم حفظ الرصيد الافتتاحي للدرج (${money(val)}) بنجاح`
            : `Opening cash float (${money(val)}) saved`)
      );
    } catch (err) {
      console.error("Failed to save opening cash:", err);
    }
  };

  const handleStartNewShift = async () => {
    const openingVal = Math.max(0, Number(openingCashInput) || 0);
    const branchPrefix = selectedBranch.id.includes("-")
      ? selectedBranch.id.split("-")[0]?.slice(0, 4).toUpperCase()
      : selectedBranch.id.slice(0, 4).toUpperCase();
    const newShiftNumber = `SHIFT-${branchPrefix}-${activeCashier.code}-${Date.now().toString(36).slice(-4).toUpperCase()}`;
    const newOpenedAt = new Date().toLocaleTimeString("ar-EG", {
      timeZone: "Africa/Cairo",
      hour: "2-digit",
      minute: "2-digit",
    });

    const needsManagerAccept = openingVal > 0;
    const resetShift: CashierShiftData = {
      shiftNumber: newShiftNumber,
      openedAt: newOpenedAt,
      openingCash: openingVal,
      openingApprovalStatus: needsManagerAccept ? "pending" : "none",
      totalSales: 0,
      cashSales: 0,
      cardSales: 0,
      walletSales: 0,
      ordersCount: 0,
    };

    setUserShifts((prev) => ({ ...prev, [activeCashier.id]: resetShift }));

    try {
      await (supabase as any).from("pos_shifts").insert({
        shift_number: newShiftNumber,
        branch_id: selectedBranch.id,
        cashier_id: activeCashier.id,
        cashier_name: pick(activeCashier.name.ar, activeCashier.name.en),
        status: "open",
        opening_cash: openingVal,
        notes: needsManagerAccept ? "[OPENING_PENDING_MANAGER_APPROVAL]" : null,
        total_sales: 0,
        cash_sales: 0,
        card_sales: 0,
        wallet_sales: 0,
        orders_count: 0,
      });
    } catch (err) {
      console.error("Failed to insert new open shift:", err);
    }

    setReconciledShifts((prev) => {
      const next = { ...prev };
      delete next[activeCashier.id];
      return next;
    });

    setCountedCashInput("");
    setCountedCashNotes("");
    toast.success(
      lang === "ar"
        ? `تم فتح وردية جديدة بنجاح (رقم: ${newShiftNumber}) بعهدة افتتاحية ${money(openingVal)}`
        : `New shift opened successfully with ${money(openingVal)} float`
    );
  };

  const [orderType, setOrderType] = useState<"dine_in" | "takeaway" | "delivery">("takeaway");
  const [tableNumber, setTableNumber] = useState("");
  const [deliveryNotes, setDeliveryNotes] = useState("");

  // Order Platform & Order Reference Number (e.g. Talabat, Other App)
  const [orderPlatform, setOrderPlatform] = useState<string>("direct");
  const [orderRefNumber, setOrderRefNumber] = useState<string>("");

  // Customer Management
  const [selectedCustomer, setSelectedCustomer] = useState<{ id?: string | undefined; name: string; phone: string }>({
    name: lang === "ar" ? "عميل نقدي / صالة" : "Walk-in Guest",
    phone: "",
  });
  const [showCustomerModal, setShowCustomerModal] = useState(false);

  // Helper to determine category color theme
  const getCategoryColorTheme = (catName: string) => {
    if (catName.includes("الرز") || catName.includes("Rice")) return "from-amber-500/20 to-orange-500/10 border-amber-500/30 text-amber-700 dark:text-amber-300";
    if (catName.includes("الفتة") || catName.includes("Fatta")) return "from-rose-500/20 to-pink-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300";
    if (catName.includes("الدلع") || catName.includes("Specialt")) return "from-purple-500/20 to-violet-500/10 border-purple-500/30 text-purple-700 dark:text-purple-300";
    if (catName.includes("طواجن") || catName.includes("Tajin")) return "from-orange-500/20 to-amber-500/10 border-orange-500/30 text-orange-800 dark:text-orange-200";
    if (catName.includes("شاورما") || catName.includes("Shawarma")) return "from-amber-600/20 to-yellow-500/10 border-amber-600/30 text-amber-700 dark:text-amber-300";
    if (catName.includes("كيك") || catName.includes("Cake")) return "from-pink-500/20 to-rose-500/10 border-pink-500/30 text-pink-700 dark:text-pink-300";
    if (catName.includes("كشري") || catName.includes("Koshary")) return "from-red-500/20 to-orange-500/10 border-red-500/30 text-red-700 dark:text-red-300";
    if (catName.includes("قشطوطة") || catName.includes("Kashtouta")) return "from-yellow-500/20 to-amber-500/10 border-yellow-500/30 text-yellow-700 dark:text-yellow-300";
    if (catName.includes("هدايا") || catName.includes("Gift")) return "from-amber-600/20 to-yellow-500/10 border-amber-500/40 text-amber-800 dark:text-amber-200";
    if (catName.includes("مشروبات") || catName.includes("إضافات") || catName.includes("Drink")) return "from-blue-500/20 to-sky-500/10 border-blue-500/30 text-blue-700 dark:text-blue-300";
    return "from-primary/20 to-primary/5 border-primary/30 text-primary";
  };

  // Base Products Catalog dynamically derived directly from live Inventory Store
  const catalogProducts: PosProduct[] = useMemo(() => {
    // Build full set of identifiers (short code, DB UUID, DB code) for the active POS branch
    const activeBranchKeys = new Set<string>();
    const selIdLow = String(selectedBranch?.id || "").trim().toLowerCase();
    const selArLow = String(selectedBranch?.ar || "").trim().toLowerCase();
    if (selIdLow) activeBranchKeys.add(selIdLow);
    if (activeBranch?.id) activeBranchKeys.add(String(activeBranch.id).trim().toLowerCase());

    const matchedDbBranch = dbBranches.find((b) => {
      const bId = String(b.id || "").trim().toLowerCase();
      const bCode = String(b.code || "").trim().toLowerCase();
      const bAr = String(b.name?.ar || "").trim().toLowerCase();
      return (
        (selIdLow && (bId === selIdLow || bCode === selIdLow)) ||
        (selArLow && bAr && (bAr === selArLow || bAr.includes(selArLow) || selArLow.includes(bAr)))
      );
    });
    if (matchedDbBranch) {
      if (matchedDbBranch.id) activeBranchKeys.add(String(matchedDbBranch.id).trim().toLowerCase());
      if (matchedDbBranch.code) activeBranchKeys.add(String(matchedDbBranch.code).trim().toLowerCase());
    }

    // POS items: only show_on_pos enabled, non-raw-material products
    // Strict Branch filter: if a product is linked to one or more specific branches,
    // ONLY show it in those branches' POS and NEVER in any other branch!
    const hasResolvedDbBranchUuid = Boolean(
      matchedDbBranch?.id ||
      (activeBranch?.id && /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(String(activeBranch.id)))
    );
    const sellable = inventoryProducts.filter((p) => {
      if (p.isRawMaterial) return false;
      // showOnPos defaults to true when undefined (backward compat with older seed data)
      if (p.showOnPos === false) return false;
      const prodBranches = getEffectiveProductBranchIds(p);
      if (prodBranches.length > 0) {
        // Avoid falsely hiding UUID-assigned products while dbBranches is still loading
        const onlyUuids = prodBranches.every((br) => /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(br));
        if (onlyUuids && !hasResolvedDbBranchUuid && dbBranches.length === 0) {
          return true;
        }
        if (!prodBranches.some((br) => activeBranchKeys.has(br))) return false;
      }
      return true;
    });

    return sellable.map((p) => {
      const cat = inventoryCategories.find((c) => c.id === p.categoryId);
      const catName = cat ? cat.name.ar : (p.department || "أصناف عامة");

      const buildableInfo = calculateBuildableQuantity(p, inventoryProducts, inventoryBoms || []);
      const isAssembly =
        p.technicalType === "ON_DEMAND_ASSEMBLY" ||
        Boolean(p.isAssemblyProduct) ||
        (buildableInfo.hasBom && p.technicalType !== "FINISHED");

      const branchStockInfo = activeBranch?.id
        ? getBranchStock(activeBranch.id, p)
        : { qty: p.qty, minStock: p.minStock, hasBranchRecord: false };
      const effectiveStock = isAssembly ? buildableInfo.maxBuildable : branchStockInfo.qty;
      const effectiveMinStock = branchStockInfo.minStock;

      let badge: string | undefined = undefined;
      if (isAssembly) {
        if (effectiveStock <= 0) {
          const shortageName = buildableInfo.bottleneck
            ? lang === "ar"
              ? buildableInfo.bottleneck.componentName.ar
              : buildableInfo.bottleneck.componentName.en
            : "";
          badge =
            lang === "ar"
              ? shortageName
                ? `نقص: ${shortageName}`
                : "مكونات غير كافية"
              : shortageName
                ? `Shortage: ${shortageName}`
                : "Insufficient Components";
        } else if (effectiveStock <= 10) {
          badge = lang === "ar" ? `متاح للتجهيز: ${effectiveStock}` : `Buildable: ${effectiveStock}`;
        }
      } else {
        if (effectiveStock <= 0) {
          badge = lang === "ar" ? "نفد من المخزن" : "Out of Stock";
        } else if (effectiveStock <= effectiveMinStock) {
          badge = lang === "ar" ? "كمية محدودة" : "Low Stock";
        }
      }

      return {
        id: p.id,
        sku: p.sku,
        name: p.name,
        category: catName,
        categoryId: p.categoryId || "",
        categoryCode: cat?.code || "",
        productGroup: String((p as any).group || (p as any).productGroup || (p as any).product_group || "").trim(),
        price: p.sellingPrice || p.costPrice || 0,
        ...(p.vipPrice && p.vipPrice > 0 ? { vipPrice: p.vipPrice } : {}),
        ...(p.vipClientIds && p.vipClientIds.length > 0 ? { vipClientIds: p.vipClientIds } : {}),
        ...(p.vipValidUntil ? { vipValidUntil: p.vipValidUntil } : {}),
        stock: effectiveStock,
        unit: { ar: "علبة", en: "box" },
        badge,
        image: resolveProductImage({
          sku: p.sku,
          name: p.name,
          categoryId: p.categoryId,
          ...(p.image ? { image: p.image } : {}),
        }),
        colorTheme: getCategoryColorTheme(catName),
      };
    });
  }, [inventoryProducts, inventoryCategories, inventoryBoms, activeBranch, selectedBranch, dbBranches, lang, branchStockRecords, getBranchStock]);

  // Dynamic Categories synced 100% with live inventory products & categories (sorted by product count)
  const allPosCategories = useMemo(() => {
    const counts = new Map<string, number>();
    const enMap = new Map<string, string>();

    for (const c of inventoryCategories) {
      const nameAr = c.name?.ar?.trim();
      if (nameAr) {
        if (!counts.has(nameAr)) counts.set(nameAr, 0);
        if (c.name?.en) enMap.set(nameAr, c.name.en);
      }
    }

    for (const prod of catalogProducts) {
      const cat = prod.category?.trim();
      if (cat) {
        counts.set(cat, (counts.get(cat) || 0) + 1);
      }
    }

    const dynamicCats = Array.from(counts.entries())
      .filter(([, count]) => count > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([catName]) => {
        const match = POS_CATEGORIES.find((c) => c.id === catName || c.ar === catName);
        return {
          id: catName,
          ar: catName,
          en: enMap.get(catName) || match?.en || catName,
          icon: match?.icon || "🏷️",
        };
      });

    return [{ id: "all", ar: "الكل", en: "All Items", icon: "✨" }, ...dynamicCats];
  }, [catalogProducts, inventoryCategories]);

  // Catalog State
  const [activeCategory, setActiveCategory] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [isMoreCatOpen, setIsMoreCatOpen] = useState(false);
  const moreCatRef = useRef<HTMLDivElement>(null);

  // 7 Categories in header (All + top 6 dynamic) & remaining categories in dropdown list
  const defaultCategories = useMemo(() => allPosCategories.slice(0, 7), [allPosCategories]);
  const dropdownCategories = useMemo(() => allPosCategories.slice(7), [allPosCategories]);
  const activeDropdownCat = useMemo(
    () => dropdownCategories.find((c) => c.id === activeCategory),
    [dropdownCategories, activeCategory]
  );

  // Close categories dropdown on click outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (moreCatRef.current && !moreCatRef.current.contains(event.target as Node)) {
        setIsMoreCatOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Cart State
  const [cart, setCart] = useState<CartItem[]>([]);
  const [discountPercent, setDiscountPercent] = useState(0);
  const { findActiveVoucher, redeemVoucher } = useLoyaltyStore();
  const [voucherCodeInput, setVoucherCodeInput] = useState("");
  const [appliedVoucher, setAppliedVoucher] = useState<GiftVoucher | null>(null);
  const [applyVat, setApplyVat] = useState<boolean>(true);
  const [deliveryFee, setDeliveryFee] = useState(0);

  // Auto-Clear Inactivity Cart Configuration (Default 60 seconds when no actions are performed)
  const [autoClearSeconds, setAutoClearSeconds] = useState<number>(() => {
    if (typeof window === "undefined") return 60;
    try {
      const stored = localStorage.getItem("wazeer_pos_auto_clear_idle");
      return stored !== null ? parseInt(stored, 10) : 60;
    } catch {
      return 60;
    }
  });

  const [idleSecondsRemaining, setIdleSecondsRemaining] = useState<number>(autoClearSeconds);
  const lastActionTimeRef = useRef<number>(Date.now());
  const isSubmittingOrderRef = useRef<boolean>(false);
  const [isSubmittingOrder, setIsSubmittingOrder] = useState<boolean>(false);

  const registerUserActivity = useCallback(() => {
    lastActionTimeRef.current = Date.now();
    setIdleSecondsRemaining(autoClearSeconds);
  }, [autoClearSeconds]);

  const handleSetAutoClearSeconds = useCallback(
    (sec: number) => {
      setAutoClearSeconds(sec);
      setIdleSecondsRemaining(sec);
      lastActionTimeRef.current = Date.now();
      if (typeof window !== "undefined") {
        try {
          localStorage.setItem("wazeer_pos_auto_clear_idle", String(sec));
        } catch { }
      }
      toast.success(
        lang === "ar"
          ? sec === 0
            ? "تم إيقاف ميزة التفريغ التلقائي للسلة"
            : `تم تفعيل التفريغ التلقائي للسلة عند عدم النشاط بعد ${sec} ثانية`
          : sec === 0
            ? "Cart auto-clear on idle disabled"
            : `Cart auto-clear on idle set to ${sec}s`
      );
    },
    [lang]
  );

  // Parked / Held Tickets
  const [heldOrders, setHeldOrders] = useState<HeldOrder[]>([]);
  const [showHeldModal, setShowHeldModal] = useState(false);

  // Cashier-specific filtered parked orders
  const visibleHeldOrders = useMemo(() => {
    if (isCashierRole) {
      return heldOrders.filter((h) => !h.cashierId || h.cashierId === activeCashier.id);
    }
    return heldOrders;
  }, [heldOrders, isCashierRole, activeCashier.id]);

  // Checkout & Payment Modal
  const [showPaymentModal, setShowPaymentModal] = useState(false);

  // Immediately close open payment modal if operating hours expire or haven't started
  useEffect(() => {
    if (!liveOperatingHoursStatus.allowed && showPaymentModal) {
      setShowPaymentModal(false);
    }
  }, [liveOperatingHoursStatus.allowed, showPaymentModal]);
  const [paymentMethod, setPaymentMethod] = useState<string>("cash");
  const [tenderAmount, setTenderAmount] = useState<number>(0);

  // Dynamic Payment Methods list (synced with localStorage & deduplicated by id)
  const [paymentMethods, setPaymentMethods] = useState<PosPaymentMethodConfig[]>(() => {
    try {
      const raw = localStorage.getItem("wazeer_pos_payment_methods");
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const deduped: PosPaymentMethodConfig[] = [];
          const seenIds = new Set<string>();
          for (const m of parsed) {
            if (m && m.id && !seenIds.has(m.id)) {
              seenIds.add(m.id);
              deduped.push(m);
            }
          }
          const merged = [
            ...deduped,
            ...DEFAULT_PAYMENT_METHODS.filter((d) => !seenIds.has(d.id)),
          ];
          return merged;
        }
      }
    } catch { }
    return DEFAULT_PAYMENT_METHODS;
  });

  // Add / Edit Payment Method Modal State
  const [showAddPaymentModal, setShowAddPaymentModal] = useState(false);
  const [editingPaymentId, setEditingPaymentId] = useState<string | null>(null);
  const canManagePaymentMethods =
    currentUser.role === "superadmin" ||
    currentUser.role === "admin" ||
    currentUser.role === "manager";

  // Live Call Center incoming order alerts on POS (sound + header bell + toast + popup modal)
  const { orders: ccOrders, refresh: refreshCcOrders } = useCallCenterStore();
  const [incomingCcAlert, setIncomingCcAlert] = useState<IncomingCcOrderAlert | null>(null);
  const seenCcPosRef = useRef<Map<string, string>>(new Map());
  const ccPosBaselineReadyRef = useRef(false);

  const notifyPosCcOrder = useCallback(
    (
      payload: {
        id: string;
        orderNumber: string;
        branchId: string;
        customerName: string;
        phonePrimary?: string | undefined;
        zoneNameAr?: string | undefined;
        zoneNameEn?: string | undefined;
        address?: string | undefined;
        items?: any[] | undefined;
        totalAmount: number;
        status: string;
      },
      isUpdate = false
    ) => {
      if (payload.status === "draft") return;
      const targetBr = activeBranch?.id || selectedBranch?.id || "all";
      if (!orderMatchesBranch(payload, targetBr, dbBranches)) return;

      playCallCenterChime();
      const resolvedZone = pick(payload.zoneNameAr || "", payload.zoneNameEn || "");
      setIncomingCcAlert({
        id: payload.id,
        orderNumber: payload.orderNumber,
        branchId: payload.branchId,
        customerName: payload.customerName,
        ...(payload.phonePrimary ? { phonePrimary: payload.phonePrimary } : {}),
        ...(resolvedZone ? { zoneName: resolvedZone } : {}),
        ...(payload.address ? { address: payload.address } : {}),
        totalAmount: payload.totalAmount,
        ...(Array.isArray(payload.items) ? { itemsCount: payload.items.length } : {}),
        isUpdate,
      });

      const titleAr = isUpdate
        ? `تعديل أوردر كول سنتر #${payload.orderNumber}`
        : `أوردر كول سنتر جديد #${payload.orderNumber}`;
      const titleEn = isUpdate
        ? `Call Center Order Updated #${payload.orderNumber}`
        : `New Call Center Order #${payload.orderNumber}`;
      const descAr = `${payload.customerName} — الإجمالي: ${money(payload.totalAmount)}`;
      const descEn = `${payload.customerName} — Total: ${money(payload.totalAmount)}`;

      toast.info(pick(titleAr, titleEn), {
        description: pick(descAr, descEn),
        duration: 8000,
      });

      window.dispatchEvent(
        new CustomEvent("hafez-system-notification", {
          detail: {
            id: `cc-pos-${payload.id}-${isUpdate ? Date.now() : "new"}`,
            title: { ar: titleAr, en: titleEn },
            desc: { ar: descAr, en: descEn },
            time: { ar: "الآن", en: "Just now" },
            type: isUpdate ? "info" : "success",
            read: false,
          },
        })
      );
    },
    [activeBranch?.id, selectedBranch?.id, dbBranches, pick, money]
  );

  useEffect(() => {
    const id = setInterval(() => {
      void refreshCcOrders();
    }, 10000);
    return () => clearInterval(id);
  }, [refreshCcOrders]);

  useEffect(() => {
    if (!ccPosBaselineReadyRef.current) {
      ccOrders.forEach((o) => {
        seenCcPosRef.current.set(o.id, o.updatedAt || o.createdAt);
      });
      if (ccOrders.length > 0) ccPosBaselineReadyRef.current = true;
      return;
    }
    for (const o of ccOrders) {
      const stamp = o.updatedAt || o.createdAt;
      const prevStamp = seenCcPosRef.current.get(o.id);
      if (!prevStamp) {
        seenCcPosRef.current.set(o.id, stamp);
        if (o.status === "new") notifyPosCcOrder(o, false);
      } else if (prevStamp !== stamp) {
        seenCcPosRef.current.set(o.id, stamp);
      }
    }
  }, [ccOrders, notifyPosCcOrder]);

  useEffect(() => {
    const onRealtimeOrder = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (!detail?.id) return;
      const prevStamp = seenCcPosRef.current.get(detail.id);
      const isInsert = detail.eventType === "INSERT" || !prevStamp;
      seenCcPosRef.current.set(detail.id, detail.updatedAt || new Date().toISOString());
      ccPosBaselineReadyRef.current = true;
      if (isInsert && detail.status === "new") {
        notifyPosCcOrder(detail, false);
      } else if (detail.eventType === "UPDATE" && prevStamp && prevStamp !== detail.updatedAt) {
        notifyPosCcOrder(detail, true);
      }
    };
    window.addEventListener("call-center-order-event", onRealtimeOrder);
    return () => window.removeEventListener("call-center-order-event", onRealtimeOrder);
  }, [notifyPosCcOrder]);
  const [newPaymentForm, setNewPaymentForm] = useState<{
    nameAr: string;
    nameEn: string;
    icon: string;
    descriptionAr: string;
    category: PosPaymentMethodConfig["category"];
  }>({
    nameAr: "",
    nameEn: "",
    icon: "💳",
    descriptionAr: "",
    category: "custom",
  });

  // Split Payment Breakdown (Cash + Card)
  const [splitCashAmount, setSplitCashAmount] = useState<number>(0);
  const [splitCardAmount, setSplitCardAmount] = useState<number>(0);

  // Receipt Modal
  const [showReceiptModal, setShowReceiptModal] = useState(false);
  const [branchLogos, setBranchLogos] = useState<BranchLogoMap>(() => readCachedBranchLogos());
  const [branchBranding, setBranchBranding] = useState<BranchReceiptBrandingMap>(() =>
    readCachedBranchReceiptBranding()
  );

  useEffect(() => {
    let active = true;
    fetchBranchReceiptData().then(({ logos, branding }) => {
      if (!active) return;
      setBranchLogos(logos);
      setBranchBranding(branding);
    });
    const onUpdate = (e: Event) => {
      const detail = (e as CustomEvent<{ logos?: BranchLogoMap; branding?: BranchReceiptBrandingMap }>).detail;
      if (detail && detail.logos) {
        setBranchLogos(detail.logos);
        if (detail.branding) setBranchBranding(detail.branding);
      } else {
        setBranchLogos(readCachedBranchLogos());
        setBranchBranding(readCachedBranchReceiptBranding());
      }
    };
    window.addEventListener(BRANCH_LOGOS_UPDATED_EVENT, onUpdate);
    return () => {
      active = false;
      window.removeEventListener(BRANCH_LOGOS_UPDATED_EVENT, onUpdate);
    };
  }, []);

  // Re-fetch latest branch receipt branding whenever the receipt preview opens
  useEffect(() => {
    if (!showReceiptModal) return;
    let active = true;
    fetchBranchReceiptData().then(({ logos, branding }) => {
      if (!active) return;
      setBranchLogos(logos);
      setBranchBranding(branding);
    });
    return () => {
      active = false;
    };
  }, [showReceiptModal]);
  const [lastCompletedOrder, setLastCompletedOrder] = useState<PosCompletedOrder | null>(null);

  // Shift & Cash Drawer Modal
  const [showShiftModal, setShowShiftModal] = useState(false);
  const [openingCashInput, setOpeningCashInput] = useState<string>("");

  // Filtered Products
  const filteredProducts = useMemo(() => {
    return catalogProducts.filter((p) => {
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        p.name.ar.toLowerCase().includes(q) ||
        p.name.en.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q);
      const matchesCategory = activeCategory === "all" || p.category === activeCategory;
      return matchesSearch && matchesCategory;
    });
  }, [catalogProducts, searchQuery, activeCategory]);

  // Cart Calculations
  const subtotal = useMemo(() => {
    return cart.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
  }, [cart]);

  const discountAmount = useMemo(() => {
    return (subtotal * discountPercent) / 100;
  }, [subtotal, discountPercent]);

  const vatAmount = useMemo(() => {
    if (!applyVat) return 0;
    return (subtotal - discountAmount) * 0.14; // 14% Egyptian VAT
  }, [subtotal, discountAmount, applyVat]);

  const voucherDiscount = useMemo(() => {
    if (!appliedVoucher) return 0;
    const preVoucher = Math.max(0, subtotal - discountAmount + vatAmount + (orderType === "delivery" ? deliveryFee : 0));
    return Math.min(appliedVoucher.remainingAmount, Math.round(preVoucher * 100) / 100);
  }, [appliedVoucher, subtotal, discountAmount, vatAmount, orderType, deliveryFee]);

  const finalTotal = useMemo(() => {
    const raw = subtotal - discountAmount + vatAmount + (orderType === "delivery" ? deliveryFee : 0) - voucherDiscount;
    return Math.max(0, Math.round(raw * 100) / 100);
  }, [subtotal, discountAmount, vatAmount, orderType, deliveryFee, voucherDiscount]);

  // Auto-sync payment tender and split amounts when total or paymentMethod changes
  useEffect(() => {
    if (finalTotal > 0) {
      if (paymentMethod === "cash" && (!tenderAmount || tenderAmount < finalTotal)) {
        setTenderAmount(finalTotal);
      } else if (paymentMethod === "split") {
        const cashHalf = Math.round(finalTotal / 2);
        setSplitCashAmount(cashHalf);
        setSplitCardAmount(finalTotal - cashHalf);
      }
    }
  }, [finalTotal, paymentMethod]);

  const mergeAndDedupePaymentMethods = useCallback((rawList: any[]): PosPaymentMethodConfig[] => {
    const deduped: PosPaymentMethodConfig[] = [];
    const seenIds = new Set<string>();
    for (const m of rawList) {
      if (m && m.id && !seenIds.has(m.id)) {
        seenIds.add(m.id);
        deduped.push(m);
      }
    }
    return [
      ...deduped,
      ...DEFAULT_PAYMENT_METHODS.filter((d) => !seenIds.has(d.id)),
    ];
  }, []);

  // Load POS payment methods from dedicated `pos_payment_methods` table (with branding JSONB fallback)
  useEffect(() => {
    let active = true;
    const loadFromDb = async () => {
      try {
        const { data: tableRows, error: tableErr } = await (supabase as any)
          .from("pos_payment_methods")
          .select("*")
          .eq("is_active", true)
          .order("sort_order", { ascending: true })
          .order("created_at", { ascending: true });

        if (!tableErr && Array.isArray(tableRows) && tableRows.length > 0) {
          const mapped: PosPaymentMethodConfig[] = tableRows.map((r: any) => ({
            id: String(r.id),
            name: { ar: String(r.name_ar || r.id), en: String(r.name_en || r.name_ar || r.id) },
            icon: String(r.icon || "💳"),
            badgeClass: String(
              r.badge_class || "bg-teal-500/15 border-teal-500/40 text-teal-700 dark:text-teal-300"
            ),
            ...(r.shortcut ? { shortcut: String(r.shortcut) } : {}),
            category: (r.category || "custom") as PosPaymentMethodConfig["category"],
            description: {
              ar: String(r.description_ar || ""),
              en: String(r.description_en || ""),
            },
            isCustom: Boolean(r.is_custom),
          }));
          if (active) {
            setPaymentMethods(mapped);
            try {
              localStorage.setItem("wazeer_pos_payment_methods", JSON.stringify(mapped));
            } catch { }
          }
          return;
        }

        // Fallback to company_settings.branding if pos_payment_methods table is not yet created
        const { data } = (await supabase
          .from("company_settings")
          .select("id, branding")
          .limit(1)
          .maybeSingle()) as { data: any };
        const cloudMethods = data?.branding?.posPaymentMethods;
        if (active && Array.isArray(cloudMethods) && cloudMethods.length > 0) {
          const merged = mergeAndDedupePaymentMethods(cloudMethods);
          setPaymentMethods(merged);
          try {
            localStorage.setItem("wazeer_pos_payment_methods", JSON.stringify(merged));
          } catch { }
        }
      } catch { }
    };
    loadFromDb();
    const { data: authSub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" || event === "INITIAL_SESSION" || event === "TOKEN_REFRESHED") {
        loadFromDb();
      }
    });
    return () => {
      active = false;
      authSub?.subscription?.unsubscribe();
    };
  }, [mergeAndDedupePaymentMethods]);

  const persistPaymentMethods = async (
    list: PosPaymentMethodConfig[],
    deletedId?: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const prevList = paymentMethods;
    setPaymentMethods(list);
    try {
      localStorage.setItem("wazeer_pos_payment_methods", JSON.stringify(list));
    } catch { }

    let savedPrimary = false;
    let savedBranding = false;
    let lastError: string | undefined;

    try {
      const sb = supabase as any;
      if (deletedId) {
        const { error: delErr } = await sb.from("pos_payment_methods").delete().eq("id", deletedId);
        if (delErr && delErr.code !== "PGRST205" && !String(delErr.message || "").includes("pos_payment_methods")) {
          console.warn("Could not delete payment method from pos_payment_methods:", delErr.message);
          lastError = delErr.message;
        }
      }

      const rowsPayload = list.map((m, idx) => ({
        id: m.id,
        name_ar: m.name.ar,
        name_en: m.name.en,
        icon: m.icon || "💳",
        badge_class: m.badgeClass || "bg-teal-500/15 border-teal-500/40 text-teal-700 dark:text-teal-300",
        shortcut: m.shortcut || null,
        category: m.category || "custom",
        description_ar: m.description?.ar || "",
        description_en: m.description?.en || "",
        is_custom: Boolean(m.isCustom),
        is_active: true,
        sort_order: idx + 1,
        updated_at: new Date().toISOString(),
      }));

      const { error: upsertErr } = await sb
        .from("pos_payment_methods")
        .upsert(rowsPayload, { onConflict: "id" });

      if (!upsertErr && !lastError) {
        savedPrimary = true;
      } else if (upsertErr && upsertErr.code !== "PGRST205" && !String(upsertErr.message || "").includes("pos_payment_methods")) {
        console.warn("Could not save payment methods to pos_payment_methods:", upsertErr.message);
        lastError = upsertErr.message;
      }

      // Always mirror to company_settings.branding.posPaymentMethods so Offline POS & Call Center stay in sync
      const { data: existing } = (await supabase
        .from("company_settings")
        .select("id, branding")
        .limit(1)
        .maybeSingle()) as { data: any };
      if (existing?.id) {
        const nextBranding = {
          ...(existing.branding || {}),
          posPaymentMethods: list,
        };
        const { error: brandErr } = await supabase
          .from("company_settings")
          .update({ branding: nextBranding, updated_at: new Date().toISOString() } as any)
          .eq("id", existing.id);
        if (!brandErr) savedBranding = true;
        else if (!lastError) lastError = brandErr.message;
      }
    } catch (err: any) {
      console.warn("Payment methods DB sync error:", err);
      lastError = err?.message || String(err);
    }

    if (savedPrimary || savedBranding) {
      return { ok: true };
    }

    // Revert local state when DB write/delete was rejected
    setPaymentMethods(prevList);
    try {
      localStorage.setItem("wazeer_pos_payment_methods", JSON.stringify(prevList));
    } catch { }
    toast.error(
      lang === "ar"
        ? `تعذر حفظ التعديل في قاعدة البيانات${lastError ? `: ${lastError}` : ""}`
        : `Could not save to database${lastError ? `: ${lastError}` : ""}`
    );
    return { ok: false, ...(lastError ? { error: lastError } : {}) };
  };

  const openAddPaymentModal = () => {
    if (!canManagePaymentMethods) return;
    setEditingPaymentId(null);
    setNewPaymentForm({ nameAr: "", nameEn: "", icon: "💳", descriptionAr: "", category: "custom" });
    setShowAddPaymentModal(true);
  };

  const openEditPaymentModal = (pm: PosPaymentMethodConfig) => {
    if (!canManagePaymentMethods) return;
    setEditingPaymentId(pm.id);
    setNewPaymentForm({
      nameAr: pm.name.ar || "",
      nameEn: pm.name.en || "",
      icon: pm.icon || "💳",
      descriptionAr: pm.description?.ar || "",
      category: pm.category || "custom",
    });
    setShowAddPaymentModal(true);
  };

  // Handler for adding or updating a payment method
  const handleAddCustomPaymentMethod = () => {
    if (!canManagePaymentMethods) return;
    if (!newPaymentForm.nameAr.trim()) {
      toast.error(lang === "ar" ? "يرجى كتابة اسم طريقة الدفع" : "Please enter payment method name");
      return;
    }

    if (editingPaymentId) {
      const updated = paymentMethods.map((m) =>
        m.id === editingPaymentId
          ? {
            ...m,
            name: {
              ar: newPaymentForm.nameAr.trim(),
              en: newPaymentForm.nameEn.trim() || newPaymentForm.nameAr.trim(),
            },
            icon: newPaymentForm.icon || m.icon,
            category: newPaymentForm.category || m.category,
            description: {
              ar: newPaymentForm.descriptionAr.trim() || m.description?.ar || "",
              en: m.description?.en || newPaymentForm.nameEn.trim() || newPaymentForm.nameAr.trim(),
            },
          }
          : m
      );
      persistPaymentMethods(updated);
      setShowAddPaymentModal(false);
      setEditingPaymentId(null);
      setNewPaymentForm({ nameAr: "", nameEn: "", icon: "💳", descriptionAr: "", category: "custom" });
      toast.success(
        lang === "ar"
          ? `تم تحديث طريقة الدفع "${newPaymentForm.nameAr.trim()}" بنجاح!`
          : `Payment method "${newPaymentForm.nameEn.trim() || newPaymentForm.nameAr.trim()}" updated!`
      );
      return;
    }

    const newId = `custom_${Date.now()}`;
    const newMethod: PosPaymentMethodConfig = {
      id: newId,
      name: {
        ar: newPaymentForm.nameAr.trim(),
        en: newPaymentForm.nameEn.trim() || newPaymentForm.nameAr.trim(),
      },
      icon: newPaymentForm.icon || "💳",
      badgeClass: "bg-teal-500/15 border-teal-500/40 text-teal-700 dark:text-teal-300",
      category: newPaymentForm.category || "custom",
      description: {
        ar: newPaymentForm.descriptionAr.trim() || "طريقة دفع مخصصة",
        en: "Custom payment method",
      },
      isCustom: true,
    };

    const updated = [...paymentMethods, newMethod];
    persistPaymentMethods(updated);
    setPaymentMethod(newId);
    setShowAddPaymentModal(false);
    setEditingPaymentId(null);
    setNewPaymentForm({ nameAr: "", nameEn: "", icon: "💳", descriptionAr: "", category: "custom" });
    toast.success(
      lang === "ar"
        ? `تمت إضافة طريقة الدفع "${newMethod.name.ar}" بنجاح!`
        : `Payment method "${newMethod.name.en}" added successfully!`
    );
  };

  const handleDeletePaymentMethod = async (id: string) => {
    if (!canManagePaymentMethods) {
      toast.error(lang === "ar" ? "غير مسموح للكاشير بحذف طرق الدفع" : "Cashiers cannot delete payment methods");
      return;
    }
    if (id === "cash") {
      toast.error(lang === "ar" ? "لا يمكن حذف طريقة الدفع النقدي الأساسية" : "Cannot delete core Cash method");
      return;
    }
    const target = paymentMethods.find((m) => m.id === id);
    const label = target ? pick(target.name.ar, target.name.en) : id;
    if (
      typeof window !== "undefined" &&
      !window.confirm(
        lang === "ar"
          ? `هل تريد حذف طريقة الدفع "${label}" نهائياً من قاعدة البيانات؟`
          : `Delete payment method "${label}" from database?`
      )
    ) {
      return;
    }
    const updated = paymentMethods.filter((m) => m.id !== id);
    const res = await persistPaymentMethods(updated, id);
    if (!res.ok) return;
    if (paymentMethod === id) setPaymentMethod("cash");
    setShowAddPaymentModal(false);
    setEditingPaymentId(null);
    toast.success(
      lang === "ar"
        ? `تم حذف طريقة الدفع "${label}" من قاعدة البيانات`
        : `Payment method "${label}" deleted from database`
    );
  };

  const handleResetDefaultPaymentMethods = () => {
    if (!canManagePaymentMethods) {
      toast.error(lang === "ar" ? "غير مسموح للكاشير بإعادة ضبط طرق الدفع" : "Cashiers cannot reset payment methods");
      return;
    }
    persistPaymentMethods(DEFAULT_PAYMENT_METHODS);
    setPaymentMethod("cash");
    toast.success(lang === "ar" ? "تمت استعادة طرق الدفع الافتراضية" : "Default payment methods restored");
  };

  // Hotkey listener: F1: Pay, F2: Hold, F3: Search, F4: Cash, F5: Card, F6: Wallet, F7: Voucher, F8: Split, F9: Void
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);

      if (e.key === "F1") {
        e.preventDefault();
        if (cart.length > 0) {
          if (paymentMethod === "cash" && tenderAmount > 0 && tenderAmount < finalTotal) {
            setShowPaymentModal(true);
          } else {
            handleCompletePayment();
          }
        }
      } else if (e.key === "F2") {
        e.preventDefault();
        if (cart.length > 0) handleHoldTicket();
      } else if (e.key === "F3") {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (!isInput) {
        if (e.key === "F4") {
          e.preventDefault();
          setPaymentMethod("cash");
          setTenderAmount(finalTotal);
        } else if (e.key === "F5") {
          e.preventDefault();
          setPaymentMethod("card");
        } else if (e.key === "F6") {
          e.preventDefault();
          setPaymentMethod("wallet");
        } else if (e.key === "F7") {
          e.preventDefault();
          setPaymentMethod("waffarha_voucher");
        } else if (e.key === "F8") {
          e.preventDefault();
          setPaymentMethod("split");
        } else if (e.key === "F9") {
          e.preventDefault();
          if (cart.length > 0) handleClearCart();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [cart, finalTotal, paymentMethod, tenderAmount, splitCashAmount, splitCardAmount]);

  // Add Item to Cart (Allows orders even with zero stock)
  const handleAddToCart = (product: PosProduct, customQty = 1) => {
    const actualAdd = Math.max(1, customQty);

    const vipProductInput = {
      sellingPrice: product.price,
      price: product.price,
      sku: product.sku,
      ...(product.id ? { id: product.id } : {}),
      ...(product.vipPrice ? { vipPrice: product.vipPrice } : {}),
      ...(product.vipClientIds ? { vipClientIds: product.vipClientIds } : {}),
      ...(product.vipValidUntil ? { vipValidUntil: product.vipValidUntil } : {}),
    };
    const isWalkIn = !selectedCustomer.id;
    let vipCheck = isWalkIn
      ? { effectivePrice: product.price, isVipApplied: false, standardPrice: product.price, savings: 0 }
      : getEffectiveProductPrice(vipProductInput, selectedCustomer.id);
    if (!isWalkIn && !vipCheck.isVipApplied && selectedCustomer.name) {
      vipCheck = getEffectiveProductPrice(vipProductInput, selectedCustomer.name);
    }
    let finalUnitPrice = vipCheck.isVipApplied ? vipCheck.effectivePrice : product.price;
    let promoDiscountAmount = 0;
    let appliedPromoRule: any = null;

    if (!vipCheck.isVipApplied) {
      const matchedDbBranch = dbBranches.find(
        (b) =>
          b.id === selectedBranch.id ||
          b.code?.toLowerCase() === selectedBranch.id.toLowerCase() ||
          b.name?.ar?.trim() === selectedBranch.ar?.trim() ||
          b.name?.en?.trim().toLowerCase() === selectedBranch.en?.trim().toLowerCase()
      );
      const promoCalc = calculateProductDiscount({
        productId: product.id || product.sku,
        productSku: product.sku,
        categoryId: (product as any).categoryId || product.category,
        categoryCode: (product as any).categoryCode || product.category,
        categoryName: product.category,
        productGroup: (product as any).productGroup || "",
        unitPrice: product.price,
        branchId: matchedDbBranch?.id || selectedBranch.id,
        branchCode: matchedDbBranch?.code || selectedBranch.id,
      });
      if (promoCalc.discountAmount > 0) {
        finalUnitPrice = promoCalc.discountedPrice;
        promoDiscountAmount = promoCalc.discountAmount;
        appliedPromoRule = promoCalc.appliedRule;
      }
    }

    setCart((prev) => {
      const existing = prev.find((item) => item.product.sku === product.sku);
      if (existing) {
        return prev.map((item) =>
          item.product.sku === product.sku
            ? { ...item, quantity: item.quantity + actualAdd, unitPrice: finalUnitPrice }
            : item
        );
      }
      return [
        ...prev,
        {
          id: `item-${Date.now()}-${Math.random().toString().slice(-4)}`,
          product,
          quantity: actualAdd,
          unitPrice: finalUnitPrice,
          discount: promoDiscountAmount,
          promoRuleId: appliedPromoRule?.id,
        },
      ];
    });

    if (vipCheck.isVipApplied) {
      toast.success(
        lang === "ar"
          ? `⭐ تم تطبيق سعر VIP للعميل (${finalUnitPrice} ج.م) بدلاً من ${vipCheck.standardPrice} ج.م`
          : `⭐ Applied VIP Price (${finalUnitPrice} EGP) for this client`,
        { duration: 2500 }
      );
    } else if (appliedPromoRule) {
      toast.success(
        lang === "ar"
          ? `🏷️ عرض ترويجي: "${appliedPromoRule.name.ar}" (خصم ${promoDiscountAmount} ج.م)`
          : `🏷️ Promo: "${appliedPromoRule.name.en}" (${promoDiscountAmount} EGP off)`,
        { duration: 2500 }
      );
    } else {
      toast.success(
        lang === "ar"
          ? `تمت إضافة ${pick(product.name.ar, product.name.en)} للفاتورة`
          : `Added ${pick(product.name.ar, product.name.en)} to order`,
        { duration: 1200 }
      );
    }
  };

  // Update Item Quantity (no stock ceiling)
  const handleUpdateQty = (itemId: string, delta: number) => {
    registerUserActivity();
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.id === itemId) {
            const nextQty = item.quantity + delta;
            return nextQty > 0 ? { ...item, quantity: nextQty } : null;
          }
          return item;
        })
        .filter(Boolean) as CartItem[]
    );
  };

  // Direct manual set quantity (no stock ceiling)
  const handleSetDirectQty = (itemId: string, newQty: number) => {
    registerUserActivity();
    if (isNaN(newQty) || newQty <= 0) return;
    setCart((prev) =>
      prev.map((item) => {
        if (item.id === itemId) {
          const finalQty = Math.max(1, newQty);
          return { ...item, quantity: finalQty };
        }
        return item;
      })
    );
  };

  // Remove Item
  const handleRemoveItem = (itemId: string) => {
    setCart((prev) => prev.filter((item) => item.id !== itemId));
  };

  // Select Order Platform / Aggregator (Talabat, Other App, etc.)
  const handleSelectPlatform = (platId: string) => {
    setOrderPlatform(platId);
    const plat = ORDER_PLATFORMS.find((p) => p.id === platId);
    if (platId !== "direct") {
      if (orderType === "dine_in") {
        setOrderType("takeaway");
      }
      if (platId === "waffarha") {
        setPaymentMethod("waffarha_voucher");
      } else if (platId === "talabat") {
        setPaymentMethod("talabat");
      }
      if (plat?.prefix && !orderRefNumber) {
        setOrderRefNumber(plat.prefix);
      }
    } else {
      if (paymentMethod === "waffarha_voucher" || paymentMethod === "talabat") {
        setPaymentMethod("cash");
      }
      if (
        orderRefNumber.startsWith("TLB-") ||
        orderRefNumber.startsWith("WFR-") ||
        orderRefNumber.startsWith("APP-") ||
        orderRefNumber.startsWith("JHZ-") ||
        orderRefNumber.startsWith("ELM-") ||
        orderRefNumber.startsWith("HNG-") ||
        orderRefNumber.startsWith("NON-") ||
        orderRefNumber.startsWith("MRS-")
      ) {
        setOrderRefNumber("");
      }
    }
  };

  // Clear Cart (Manual or Auto-clear on inactivity)
  const handleClearCart = useCallback(
    (isAutoTimeout = false) => {
      if (cart.length === 0) return;
      setCart([]);
      setDiscountPercent(0);
      setDeliveryFee(0);
      setOrderPlatform("direct");
      setOrderRefNumber("");
      setTableNumber("");
      setDeliveryNotes("");
      lastActionTimeRef.current = Date.now();
      setIdleSecondsRemaining(autoClearSeconds);
      if (isAutoTimeout) {
        toast.info(
          lang === "ar"
            ? "⏰ تم تفريغ السلة تلقائياً لعدم وجود أي نشاط أو إجراءات"
            : "⏰ Cart auto-cleared due to inactivity",
          { duration: 4000 }
        );
      } else {
        toast.info(lang === "ar" ? "تم مسح كافة الأصناف من السلة" : "Cart items cleared");
      }
    },
    [cart.length, autoClearSeconds, lang]
  );

  // Auto-clear cart when no actions are performed within timeout
  useEffect(() => {
    if (autoClearSeconds <= 0 || cart.length === 0) {
      setIdleSecondsRemaining(autoClearSeconds);
      return;
    }

    lastActionTimeRef.current = Date.now();
    setIdleSecondsRemaining(autoClearSeconds);

    const onUserInteraction = () => {
      lastActionTimeRef.current = Date.now();
    };

    const events = ["mousedown", "mousemove", "keydown", "touchstart", "pointerdown", "scroll"];
    let throttleTimeout: any = null;
    const throttledHandler = () => {
      if (!throttleTimeout) {
        onUserInteraction();
        throttleTimeout = setTimeout(() => {
          throttleTimeout = null;
        }, 800);
      }
    };

    events.forEach((evt) => window.addEventListener(evt, throttledHandler, { passive: true }));

    const timer = setInterval(() => {
      const elapsed = Math.floor((Date.now() - lastActionTimeRef.current) / 1000);
      const remaining = Math.max(0, autoClearSeconds - elapsed);
      setIdleSecondsRemaining(remaining);

      if (remaining <= 0) {
        handleClearCart(true);
        lastActionTimeRef.current = Date.now();
      }
    }, 1000);

    return () => {
      clearInterval(timer);
      events.forEach((evt) => window.removeEventListener(evt, throttledHandler));
      if (throttleTimeout) clearTimeout(throttleTimeout);
    };
  }, [cart.length, autoClearSeconds, handleClearCart]);

  // Hold / Park Ticket
  const handleHoldTicket = () => {
    if (cart.length === 0) return;
    const newHeld: HeldOrder = {
      id: `HELD-${Date.now()}`,
      orderNumber: `#POS-${Date.now().toString().slice(-4)}`,
      timestamp: new Date().toLocaleTimeString("en-US", {
        timeZone: "Africa/Cairo",
        hour: "2-digit",
        minute: "2-digit",
      }),
      customerName: selectedCustomer.name,
      cashierId: activeCashier.id,
      cashierName: pick(activeCashier.name.ar, activeCashier.name.en),
      items: [...cart],
      orderType,
      subtotal,
      orderPlatform,
      orderRefNumber,
    };
    setHeldOrders((prev) => [newHeld, ...prev]);
    setCart([]);
    setDiscountPercent(0);
    setOrderPlatform("direct");
    setOrderRefNumber("");
    toast.success(
      lang === "ar"
        ? `تم تعليق الفاتورة (${newHeld.orderNumber}) بنجاح`
        : `Order ${newHeld.orderNumber} parked successfully`
    );
  };

  // Resume Held Ticket
  const handleResumeHeldTicket = (held: HeldOrder) => {
    setCart(held.items);
    setOrderType(held.orderType);
    setSelectedCustomer({ name: held.customerName, phone: "" });
    setOrderPlatform(held.orderPlatform || "direct");
    setOrderRefNumber(held.orderRefNumber || "");
    setHeldOrders((prev) => prev.filter((h) => h.id !== held.id));
    setShowHeldModal(false);
    toast.success(
      lang === "ar"
        ? `تم استئناف الفاتورة (${held.orderNumber})`
        : `Resumed order ${held.orderNumber}`
    );
  };

  // Complete Payment & Generate Invoice (with 15-second cooldown to prevent rapid duplicates)
  const lastOrderSubmittedAtRef = useRef<number>(0);
  const ORDER_COOLDOWN_MS = 15000;
  const handleCompletePayment = async () => {
    if (cart.length === 0 || isSubmittingOrderRef.current) return;

    const elapsedMs = Date.now() - lastOrderSubmittedAtRef.current;
    if (lastOrderSubmittedAtRef.current > 0 && elapsedMs < ORDER_COOLDOWN_MS) {
      const waitSec = Math.ceil((ORDER_COOLDOWN_MS - elapsedMs) / 1000);
      toast.warning(
        pick(
          `يرجى الانتظار ${waitSec} ثانية قبل تسجيل الأوردر التالي لمنع التكرار`,
          `Please wait ${waitSec}s before submitting the next order to prevent duplicates`
        )
      );
      return;
    }

    // Enforce operating hours: block orders before opening time or after closing time
    const hoursStatus = checkOperatingHoursStatus(activeSchedule);
    if (!hoursStatus.allowed) {
      toast.error(pick(hoursStatus.messageAr, hoursStatus.messageEn));
      return;
    }

    lastOrderSubmittedAtRef.current = Date.now();
    isSubmittingOrderRef.current = true;
    setIsSubmittingOrder(true);

    const cartSnapshot = [...cart];
    setShowPaymentModal(false);
    setCart([]);

    try {
      const orderId = `INV-POS-${Date.now().toString().slice(-6)}${Math.floor(10 + Math.random() * 89)}`;
      const changeAmount = Math.max(0, tenderAmount - finalTotal);
      const selectedPlatObj = ORDER_PLATFORMS.find((p) => p.id === orderPlatform);
      const platformLabel = selectedPlatObj ? pick(selectedPlatObj.name.ar, selectedPlatObj.name.en) : "";

      // Save as official BizDocument invoice in sales store
      const invoiceItems: InvoiceItem[] = cartSnapshot.map((ci, idx) => ({
        id: `pos-item-${idx}-${ci.product.sku}`,
        sku: ci.product.sku,
        name: ci.product.name,
        quantity: ci.quantity,
        unit: ci.product.unit,
        unitPrice: ci.unitPrice,
        total: ci.quantity * ci.unitPrice,
      }));

      const activeMethodConfig = paymentMethods.find((m) => m.id === paymentMethod);
      const methodLabel = activeMethodConfig
        ? pick(activeMethodConfig.name.ar, activeMethodConfig.name.en)
        : paymentMethod;

      const splitNote =
        paymentMethod === "split"
          ? ` | Split: Cash ${splitCashAmount} EGP + Card ${splitCardAmount} EGP`
          : "";

      const newInvoice: BizDocument = {
        id: orderId,
        party: {
          ar:
            orderPlatform !== "direct"
              ? `${selectedCustomer.name} (${selectedPlatObj?.name.ar || "تطبيق"} ${orderRefNumber ? `#${orderRefNumber}` : ""})`
              : selectedCustomer.name,
          en:
            orderPlatform !== "direct"
              ? `${selectedCustomer.name} (${selectedPlatObj?.name.en || "App"} ${orderRefNumber ? `#${orderRefNumber}` : ""})`
              : selectedCustomer.name,
        },
        date: new Date().toISOString().split("T")[0]!,
        amount: finalTotal,
        balance: paymentMethod === "credit" ? finalTotal : 0,
        status: paymentMethod === "credit" ? "partial" : "paid",
        subtotal,
        taxRate: applyVat ? 14 : 0,
        taxAmount: vatAmount,
        discount: discountAmount,
        paymentMethod,
        branch: { ar: selectedBranch.ar, en: selectedBranch.en },
        notes: `${orderType.toUpperCase()} | Platform: ${platformLabel} ${orderRefNumber ? `[Ref: ${orderRefNumber}]` : ""} | Pay: ${methodLabel}${splitNote} | Cashier: ${pick(activeCashier.name.ar, activeCashier.name.en)} (${activeCashier.code}) | ${tableNumber ? "Table: " + tableNumber : ""}`,
        items: invoiceItems,
      };

      addDocument(newInvoice);

      // Deduct sold items from live inventory store & active branch's own stock balance
      for (const ci of cartSnapshot) {
        await consumeAssemblyStock(ci.product.sku, ci.quantity, activeBranch?.id, orderId);
        if (activeBranch?.id) {
          const invProd = inventoryProducts.find(
            (p) => p.id === ci.product.id || p.sku === ci.product.sku
          );
          if (invProd) {
            await deductBranchStock(
              activeBranch.id,
              invProd,
              ci.quantity,
              pick(activeCashier.name.ar, activeCashier.name.en)
            );
          }
        }
      }

      // Update Shift sales according to payment settlement
      const cashIncrement =
        paymentMethod === "cash"
          ? finalTotal
          : paymentMethod === "split"
            ? splitCashAmount
            : 0;

      const cardIncrement =
        paymentMethod === "card" || paymentMethod === "valu"
          ? finalTotal
          : paymentMethod === "split"
            ? splitCardAmount
            : 0;

      const walletIncrement =
        paymentMethod === "wallet" || paymentMethod === "fawry"
          ? finalTotal
          : 0;

      // Update active cashier's personal shift
      setUserShifts((prev) => {
        const current = prev[activeCashier.id] || activeShift;
        const updated: CashierShiftData = {
          ...current,
          totalSales: current.totalSales + finalTotal,
          cashSales: current.cashSales + cashIncrement,
          cardSales: current.cardSales + cardIncrement,
          walletSales: current.walletSales + walletIncrement,
          ordersCount: current.ordersCount + 1,
        };
        return { ...prev, [activeCashier.id]: updated };
      });

      const activeCashierDisplayName = pick(activeCashier.name.ar, activeCashier.name.en);

      // Compute per-branch independent receipt / queue number (atomic RPC online, localStorage fallback offline)
      const isUuidBranch = (v?: string | null) =>
        Boolean(v && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v));
      const matchedSeqBranch = dbBranches.find(
        (b: any) =>
          b.id === selectedBranch.id ||
          b.code?.toLowerCase() === selectedBranch.id?.toLowerCase() ||
          b.name?.ar?.trim() === selectedBranch.ar?.trim()
      );
      const branchUuidForSeq = isUuidBranch(matchedSeqBranch?.id)
        ? matchedSeqBranch!.id
        : isUuidBranch(selectedBranch.id)
          ? selectedBranch.id
          : null;
      const branchSeqKey = String(branchUuidForSeq || selectedBranch.id || "default").toLowerCase();
      const cairoToday = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" }).format(new Date());
      let receiptNumber: number | undefined = undefined;
      if (branchUuidForSeq) {
        try {
          const { data: rpcNum, error: rpcErr } = await (supabase as any).rpc("next_branch_receipt_number", {
            p_branch_id: branchUuidForSeq,
          });
          if (!rpcErr && typeof rpcNum === "number" && rpcNum > 0) {
            receiptNumber = rpcNum;
            try {
              localStorage.setItem(
                `wazeer_pos_receipt_seq_${branchSeqKey}`,
                JSON.stringify({ seq: rpcNum, date: cairoToday, max: 999 })
              );
            } catch {}
          }
        } catch {}
      }
      if (receiptNumber == null) {
        try {
          const raw = localStorage.getItem(`wazeer_pos_receipt_seq_${branchSeqKey}`);
          const parsed = raw ? JSON.parse(raw) : null;
          const maxSeq = Number(parsed?.max) > 0 ? Number(parsed.max) : 999;
          const nextLocal =
            !parsed || parsed.date !== cairoToday
              ? 1
              : (Number(parsed.seq) || 0) >= maxSeq
                ? 1
                : (Number(parsed.seq) || 0) + 1;
          receiptNumber = nextLocal;
          localStorage.setItem(
            `wazeer_pos_receipt_seq_${branchSeqKey}`,
            JSON.stringify({ seq: nextLocal, date: cairoToday, max: maxSeq })
          );
        } catch {
          receiptNumber = 1;
        }
      }

      // Record completed order for receipt and history
      const completedOrderRecord: PosCompletedOrder = {
        id: orderId,
        receiptNumber,
        date: formatOrderDateTimeEnglish(new Date()),
        branch: selectedBranch,
        cashierId: activeCashier.id,
        cashierName: activeCashierDisplayName,
        customer: selectedCustomer,
        items: [...cart],
        subtotal,
        vat: vatAmount,
        discount: discountAmount,
        deliveryFee,
        total: finalTotal,
        paymentMethod,
        paymentMethodLabel:
          paymentMethod === "split"
            ? lang === "ar"
              ? `دفع مجزأ (نقداً: ${money(splitCashAmount)} + فيزا: ${money(splitCardAmount)})`
              : `Split (Cash: ${money(splitCashAmount)} + Card: ${money(splitCardAmount)})`
            : methodLabel,
        splitBreakdown:
          paymentMethod === "split"
            ? { cash: splitCashAmount, card: splitCardAmount }
            : undefined,
        tendered:
          paymentMethod === "cash"
            ? tenderAmount || finalTotal
            : finalTotal,
        change:
          paymentMethod === "cash"
            ? Math.max(0, (tenderAmount || finalTotal) - finalTotal)
            : 0,
        orderType:
          orderType === "dine_in"
            ? lang === "ar" ? "صالة / طاولة" : "Dine-in"
            : orderType === "takeaway"
              ? lang === "ar" ? "سفري / تيك أواي" : "Takeaway"
              : lang === "ar" ? "توصيل / دليفري" : "Delivery",
        orderPlatform,
        orderPlatformName: platformLabel,
        orderRefNumber: orderRefNumber || undefined,
      };

      setLastCompletedOrder(completedOrderRecord);
      setOrdersHistory((prev) => [completedOrderRecord, ...prev]);

      // Asynchronously persist to Supabase Database (pos_orders, pos_order_items, and pos_shifts)
      (async () => {
        try {
          // Front-side + server-side duplicate check: never insert if order_number already exists
          const { data: existingOrder } = await supabase
            .from("pos_orders")
            .select("id")
            .eq("order_number", orderId)
            .maybeSingle();

          if (existingOrder?.id) {
            console.warn("Duplicate pos_order prevented (already exists on server):", orderId);
            return;
          }

          const exactOrderIso = new Date().toISOString();
          let fallbackSessionId = "";
          try {
            const key = "wazeer_pos_session_id";
            fallbackSessionId = sessionStorage.getItem(key) || "";
            if (!fallbackSessionId) {
              fallbackSessionId = `SES-ON-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
              sessionStorage.setItem(key, fallbackSessionId);
            }
          } catch {
            fallbackSessionId = `SES-ON-${Date.now().toString(36).toUpperCase()}`;
          }
          const resolvedSessionId =
            activeShift?.shiftNumber || fallbackSessionId;

          const baseOrderPayload = {
            order_number: orderId,
            ...(receiptNumber != null ? { receipt_number: receiptNumber } : {}),
            branch_id: selectedBranch.id,
            cashier_id: activeCashier.id,
            cashier_name: activeCashierDisplayName,
            customer_name: selectedCustomer.name || null,
            customer_phone: selectedCustomer.phone || null,
            order_type: orderType,
            order_platform: orderPlatform,
            order_ref_number: orderRefNumber || null,
            table_number: tableNumber || null,
            delivery_notes: deliveryNotes || null,
            subtotal,
            tax_amount: vatAmount,
            discount_amount: discountAmount,
            delivery_fee: deliveryFee,
            total: finalTotal,
            payment_method: paymentMethod,
            tender_amount: paymentMethod === "cash" ? (tenderAmount || finalTotal) : finalTotal,
            change_amount: paymentMethod === "cash" ? Math.max(0, (tenderAmount || finalTotal) - finalTotal) : 0,
            status: "completed",
            created_at: exactOrderIso,
            ...(activeBusinessDay?.id ? { business_day_id: activeBusinessDay.id } : {}),
          };

          let { data: insertedOrder, error: orderErr } = await (supabase
            .from("pos_orders") as any)
            .insert({
              ...baseOrderPayload,
              pos_session_id: resolvedSessionId,
              client_recorded_at: exactOrderIso,
            })
            .select("id")
            .single();

          // Safe fallback if the DB migration for pos_session_id/client_recorded_at hasn't been run yet
          if (
            orderErr &&
            (orderErr.code === "PGRST204" ||
              orderErr.code === "42703" ||
              /pos_session_id|client_recorded_at/i.test(String(orderErr.message || "")))
          ) {
            const retryRes = await (supabase
              .from("pos_orders") as any)
              .insert(baseOrderPayload)
              .select("id")
              .single();
            insertedOrder = retryRes.data;
            orderErr = retryRes.error;
          }

          if (orderErr) {
            if (orderErr.code === "23505") {
              console.warn("Duplicate pos_order blocked by server constraint:", orderId);
            } else {
              console.error("Failed to insert pos_order to Supabase:", orderErr);
            }
          } else if (insertedOrder) {
            const isValidUuid = (val?: string | null) =>
              Boolean(val && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val));

            const itemsPayload = cartSnapshot.map((ci) => ({
              order_id: insertedOrder.id,
              product_id: (isValidUuid(ci.product?.id) && ci.product?.id ? ci.product.id : null) as string | null,
              sku: ci.product?.sku || "SKU-001",
              name_ar: (typeof ci.product?.name === "object" ? ci.product?.name?.ar : ci.product?.name) || "صنف حلوى",
              name_en: (typeof ci.product?.name === "object" ? ci.product?.name?.en : ci.product?.name) || "Sweet Item",
              quantity: Math.max(1, Number(ci.quantity) || 1),
              unit_price: Number(ci.unitPrice) || 0,
              total_price: (Math.max(1, Number(ci.quantity) || 1)) * (Number(ci.unitPrice) || 0),
              notes: ci.note || null,
            }));

            const { error: itemsErr } = await supabase
              .from("pos_order_items")
              .insert(itemsPayload);

            if (itemsErr) {
              console.error("Failed to insert pos_order_items to Supabase:", itemsErr);
            }

            const usedDiscountIds = Array.from(
              new Set(cartSnapshot.map((ci) => ci.promoRuleId).filter((id): id is string => Boolean(id)))
            );
            if (usedDiscountIds.length > 0) {
              void incrementDiscountUsage(usedDiscountIds);
            }

            // Update cashier shift in Supabase pos_shifts (scoped by BOTH branch_id and cashier_id)
            const { data: existingShift } = await supabase
              .from("pos_shifts")
              .select("id, total_sales, cash_sales, card_sales, wallet_sales, orders_count")
              .eq("branch_id", selectedBranch.id)
              .eq("cashier_id", activeCashier.id)
              .eq("status", "open")
              .maybeSingle();

            if (existingShift) {
              await supabase
                .from("pos_shifts")
                .update({
                  total_sales: Number(existingShift.total_sales) + finalTotal,
                  cash_sales: Number(existingShift.cash_sales) + cashIncrement,
                  card_sales: Number(existingShift.card_sales) + cardIncrement,
                  wallet_sales: Number(existingShift.wallet_sales) + walletIncrement,
                  orders_count: Number(existingShift.orders_count) + 1,
                  updated_at: new Date().toISOString(),
                })
                .eq("id", existingShift.id);
            } else {
              const branchShiftNumber = `SHF-${selectedBranch.id.slice(0, 4).toUpperCase()}-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${Math.floor(100 + Math.random() * 899)}`;
              await supabase
                .from("pos_shifts")
                .insert({
                  shift_number: branchShiftNumber,
                  branch_id: selectedBranch.id,
                  cashier_id: activeCashier.id,
                  cashier_name: activeCashierDisplayName,
                  status: "open",
                  opening_cash: activeShift.openingCash,
                  total_sales: finalTotal,
                  cash_sales: cashIncrement,
                  card_sales: cardIncrement,
                  wallet_sales: walletIncrement,
                  orders_count: 1,
                });
            }
          }
        } catch (err) {
          console.error("Error persisting POS order transaction to database:", err);
        }
      })();

      if (appliedVoucher && voucherDiscount > 0) {
        void redeemVoucher(appliedVoucher.code, voucherDiscount);
      }

      // Reset current ticket & close payment modal
      setDiscountPercent(0);
      setAppliedVoucher(null);
      setVoucherCodeInput("");
      setDeliveryFee(0);
      setOrderPlatform("direct");
      setOrderRefNumber("");
      setShowReceiptModal(true);
    } finally {
      isSubmittingOrderRef.current = false;
      setIsSubmittingOrder(false);
    }

    toast.success(
      lang === "ar" ? "تم سداد الفاتورة وإصدار الإيصال بنجاح!" : "Payment completed & receipt issued!"
    );
  };

  return (
    <div
      dir={dir}
      className={`h-screen flex flex-col bg-background select-none font-sans overflow-hidden ${isKioskMode ? "fixed inset-0 z-50 p-2 bg-background" : ""
        }`}
    >
      {/* ========================================================================= */}
      {/* 1. PROFESSIONAL UNIFIED TERMINAL TOOLBAR */}
      {/* ========================================================================= */}
      <header className="h-16 bg-card/90 backdrop-blur-xl border-b border-border/80 px-3 sm:px-4 flex items-center justify-between gap-2 sm:gap-4 shadow-xs select-none">
        {/* Left / Start: Brand Identity & Branch Context */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0 min-w-0">
          <div className="flex items-center gap-2.5">
            {/* Dynamic Company Logo Container */}
            {settings.logoUrl && (
              <div className="h-10 px-2.5 py-1 rounded-xl bg-white dark:bg-card border border-border/70 shadow-2xs flex items-center justify-center shrink-0">
                <img
                  src={settings.logoUrl}
                  alt={lang === "ar" ? settings.nameAr : settings.nameEn}
                  className="h-7 w-auto max-w-[120px] object-contain"
                />
              </div>
            )}
            <div className="leading-tight hidden sm:block">
              <div className="flex items-center gap-1.5">
                <span className="font-black text-xs text-foreground tracking-tight">
                  {lang === "ar" ? "وزير الحلو" : "Wazeer El-Helw"}
                </span>
                <span className="text-[9px] px-1.5 py-0.5 rounded-md bg-primary text-primary-foreground font-black tracking-wider shadow-2xs">
                  POS
                </span>
              </div>
              <span className="text-[10px] text-muted-foreground font-mono">
                REG-01 • v2.6
              </span>
            </div>
          </div>

          <div className="h-6 w-px bg-border/60 hidden md:block shrink-0" />

          {/* Branch Indicator (Spacious & Clean) */}
          <div
            className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border/60 bg-muted/40 hover:bg-muted/60 text-foreground text-xs font-semibold shrink-0 transition-colors"
            title={lang === "ar" ? "الفرع المخصص لنقطة البيع (مقفل على المحطة)" : "Terminal Branch (Locked)"}
          >
            <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0" />
            <span className="truncate max-w-[200px] text-xs font-medium min-h-[16px]">
              {activeBranch
                ? (lang === "ar" ? activeBranch.name.ar : activeBranch.name.en)
                : (lang === "ar" ? selectedBranch.ar : selectedBranch.en)}
            </span>
            <Lock className="w-3 h-3 text-muted-foreground opacity-50 ms-0.5 shrink-0" />
          </div>
        </div>

        {/* Center: Operational Actions Dock (Cashier, Shift, Orders & Parked) */}
        <div className="flex items-center gap-1 sm:gap-1.5 bg-muted/50 p-1 rounded-2xl border border-border/70 shadow-2xs shrink-0">
          {/* Active Cashier Pill (Locked - Changing not allowed) */}
          <div
            className="flex items-center gap-2 px-2.5 sm:px-3 py-1.5 rounded-xl bg-card border border-border/60 text-foreground text-xs font-bold shadow-2xs h-10 select-none"
            title={lang === "ar" ? "الكاشير المسؤول عن المحطة (مقفل - غير مسموح بالتبديل)" : "Duty Cashier (Locked - Switch Disabled)"}
          >
            <span className="text-base p-0.5 bg-muted/40 rounded-lg shrink-0">{activeCashier.avatar}</span>
            <div className="text-start leading-tight hidden sm:block">
              <span className="font-bold text-xs text-foreground block truncate max-w-[110px]">
                {pick(activeCashier.name.ar, activeCashier.name.en)}
              </span>
              <span className="text-[9px] text-muted-foreground font-medium block truncate max-w-[110px]">
                {pick(activeCashier.roleLabel.ar, activeCashier.roleLabel.en)}
              </span>
            </div>
            <Lock className="w-3 h-3 text-muted-foreground opacity-50 ms-0.5 shrink-0" />
          </div>

          {/* Shift Status Pill */}
          <button
            type="button"
            onClick={() => {
              if (isCashierRole) setShiftModalTab("my_shift");
              setShiftCloseStep("input");
              setShowShiftModal(true);
            }}
            className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-card hover:bg-muted/80 border border-border/60 text-foreground text-xs font-bold transition-all shadow-2xs cursor-pointer h-10 group"
            title={lang === "ar" ? "تقرير الوردية وحركة الصندوق" : "Shift & Cash Drawer Summary"}
          >
            <Clock className="w-3.5 h-3.5 text-amber-500 shrink-0 group-hover:rotate-12 transition-transform" />
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-bold text-foreground">
                {lang === "ar" ? "الوردية" : "Shift"}
              </span>
              {currentReconciliation?.isClosed ? (
                <span className="px-2 py-0.5 rounded-full bg-blue-500/15 text-blue-700 dark:text-blue-300 text-[10px] font-black border border-blue-500/30 flex items-center gap-1">
                  <CheckCircle2 className="w-2.5 h-2.5" />
                  {lang === "ar" ? "مغلقة" : "Closed"}
                </span>
              ) : isCashierRole ? (
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-black border border-emerald-500/30 flex items-center gap-1.5">
                  <span className="relative flex h-1.5 w-1.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-500"></span>
                  </span>
                  {lang === "ar" ? "نشطة" : "Active"}
                </span>
              ) : (
                <span className="font-mono text-xs font-black text-emerald-600 dark:text-emerald-400">
                  {money(activeShift.totalSales)}
                </span>
              )}
            </div>
          </button>

          {/* My Orders Button */}
          <button
            type="button"
            onClick={() => {
              setOrdersViewMode("my_orders");
              setShowMyOrdersModal(true);
            }}
            className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-card hover:bg-muted/80 border border-border/60 text-foreground text-xs font-bold transition-all shadow-2xs cursor-pointer h-10 group"
            title={lang === "ar" ? "سجل طلباتي" : "My Orders"}
          >
            <Receipt className="w-3.5 h-3.5 text-primary shrink-0 group-hover:scale-110 transition-transform" />
            <span className="text-xs hidden sm:inline">{lang === "ar" ? "طلباتي" : "Orders"}</span>
            <span className="min-w-5 h-5 px-1.5 rounded-full bg-primary/10 text-primary font-mono text-[10px] font-black border border-primary/20 flex items-center justify-center">
              {myOrders.length}
            </span>
          </button>

          {/* Parked Tickets Button */}
          <button
            type="button"
            onClick={() => setShowHeldModal(true)}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer border h-10 ${visibleHeldOrders.length > 0
              ? "bg-amber-500/15 border-amber-500/50 text-amber-900 dark:text-amber-200 animate-pulse shadow-xs"
              : "bg-card hover:bg-muted/80 border-border/60 text-muted-foreground hover:text-foreground shadow-2xs"
              }`}
            title={lang === "ar" ? "الفواتير المعلقة" : "Parked Tickets"}
          >
            <Pause className="w-3.5 h-3.5 shrink-0" />
            <span className="text-xs hidden sm:inline">{lang === "ar" ? "المعلقات" : "Parked"}</span>
            <span
              className={`min-w-5 h-5 px-1.5 rounded-full font-mono text-[10px] font-black flex items-center justify-center ${visibleHeldOrders.length > 0
                ? "bg-amber-500 text-slate-950 shadow-xs"
                : "bg-muted text-muted-foreground"
                }`}
            >
              {visibleHeldOrders.length}
            </span>
          </button>
        </div>

        {/* Right / End: Utilities, Fullscreen, Language & Logout */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Live Inventory Connected Status */}
          <div
            className="hidden xl:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-card border border-border/60 text-xs text-foreground font-semibold h-10 shadow-2xs select-none"
            title={lang === "ar" ? "المخزون متصل ومحدث بالأسعار والأرصدة" : "Live inventory synced with DB"}
          >
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
            </span>
            <span className="text-xs font-mono font-bold text-foreground">
              {lang === "ar" ? `${catalogProducts.length} صنف` : `${catalogProducts.length} items`}
            </span>
          </div>

          {/* Language Switcher */}
          <button
            type="button"
            onClick={toggle}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border/70 bg-card hover:bg-muted text-xs font-bold text-foreground transition-all shadow-2xs cursor-pointer h-10"
            title={t("lang")}
          >
            <Languages className="w-3.5 h-3.5 text-muted-foreground" />
            <span className="text-[11px] font-black uppercase font-mono">{lang === "ar" ? "EN" : "عربي"}</span>
          </button>

          {/* Dark Mode Toggle */}
          <button
            type="button"
            onClick={() => setIsDarkMode((prev) => !prev)}
            className="size-10 rounded-xl border border-border/70 bg-card hover:bg-muted text-muted-foreground hover:text-foreground transition-all shadow-2xs flex items-center justify-center cursor-pointer"
            title={
              isDarkMode
                ? lang === "ar"
                  ? "التبديل إلى الوضع الفاتح"
                  : "Switch to Light Mode"
                : lang === "ar"
                  ? "التبديل إلى الوضع الليلي (الداكن)"
                  : "Switch to Dark Mode"
            }
          >
            {isDarkMode ? (
              <Sun className="w-4 h-4 text-amber-400" />
            ) : (
              <Moon className="w-4 h-4 text-slate-600 dark:text-slate-300" />
            )}
          </button>

          {/* Fullscreen Kiosk Toggle */}
          <button
            type="button"
            onClick={() => setIsKioskMode((prev) => !prev)}
            className="size-10 rounded-xl border border-border/70 bg-card hover:bg-muted text-muted-foreground hover:text-foreground transition-all shadow-2xs flex items-center justify-center cursor-pointer"
            title={
              isKioskMode
                ? lang === "ar" ? "الخروج من ملء الشاشة" : "Exit Fullscreen"
                : lang === "ar" ? "وضع ملء الشاشة" : "Fullscreen"
            }
          >
            {isKioskMode ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>

          {/* Promotions & Discounts Hub (Managers / Cashiers) */}
          {!hasOnlyPosPermission && (
            <Link
              to="/discounts"
              className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl border border-pink-500/30 bg-pink-500/10 hover:bg-pink-500/20 text-pink-700 dark:text-pink-300 text-xs font-bold transition-all shadow-2xs h-10 cursor-pointer"
              title={lang === "ar" ? "العروض والخصومات الترويجية" : "Promotions & Discounts"}
            >
              <BadgePercent className="w-4 h-4 text-pink-600 dark:text-pink-400 shrink-0" />
              <span className="hidden xl:inline text-xs">{lang === "ar" ? "العروض" : "Offers"}</span>
            </Link>
          )}

          {/* Exit to ERP Dashboard (Managers / Admins only) */}
          {!hasOnlyPosPermission && (
            <Link
              to="/"
              onClick={(e) => {
                e.preventDefault();
                navigate({ to: "/" });
              }}
              className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl border border-border/70 bg-card hover:bg-muted text-xs font-bold text-muted-foreground hover:text-foreground transition-all shadow-2xs h-10 cursor-pointer"
              title={lang === "ar" ? "العودة للوحة تحكم النظام" : "Exit to ERP Dashboard"}
            >
              <LayoutDashboard className="w-3.5 h-3.5 text-primary shrink-0" />
              <span className="hidden sm:inline text-xs">{lang === "ar" ? "لوحة التحكم" : "ERP"}</span>
            </Link>
          )}

          {/* Safe Terminal Logout */}
          <button
            type="button"
            onClick={() => {
              if (window.confirm(lang === "ar" ? "هل ترغب في تسجيل الخروج من نقطة البيع؟" : "Are you sure you want to exit and log out?")) {
                logout();
                navigate({ to: "/" });
              }
            }}
            className="size-10 rounded-xl border border-rose-500/25 bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-500/20 transition-all shadow-2xs flex items-center justify-center cursor-pointer"
            title={lang === "ar" ? "تسجيل الخروج وإغلاق المحطة" : "Log out / Exit Terminal"}
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* ========================================================================= */}
      {/* 2. MAIN SPLIT TERMINAL LAYOUT */}
      {/* ========================================================================= */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-3 p-3 overflow-hidden">
        {/* ===================================================================== */}
        {/* LEFT COLUMN: CATALOG & PRODUCT MENU (7 or 8 Cols) */}
        {/* ===================================================================== */}
        <div className="lg:col-span-7 xl:col-span-8 flex flex-col gap-3 min-h-0">
          {/* Search Bar + Barcode Scanner input */}
          <div className="bg-card rounded-2xl border border-border/70 p-2.5 flex items-center gap-2 shadow-xs">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  lang === "ar"
                    ? "ابحث باسم الصنف، النكهة، أو امسح الباركود مباشرة (F3)..."
                    : "Search sweet, flavor, or scan barcode (F3)..."
                }
                className="w-full ps-9 pe-9 py-2 text-xs font-semibold rounded-xl border border-border/70 bg-background focus:border-primary focus:outline-none transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute end-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="hidden sm:flex items-center gap-1.5 px-3 py-2 rounded-xl bg-muted/60 border border-border/60 text-[11px] font-mono font-bold text-muted-foreground shrink-0">
              <QrCode className="w-3.5 h-3.5 text-primary" />
              <span>BARCODE SCAN READY</span>
            </div>
          </div>

          {/* Categories: 5 default tabs + Dropdown for the rest */}
          <div className="flex items-center gap-1.5 pb-1 relative z-30">
            {/* 5 Default Categories */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none flex-1 min-w-0">
              {defaultCategories.map((cat) => {
                const isActive = activeCategory === cat.id;
                return (
                  <button
                    type="button"
                    key={cat.id}
                    onClick={() => setActiveCategory(cat.id)}
                    className={`px-3 py-2 rounded-xl text-xs font-black uppercase whitespace-nowrap transition-all flex items-center gap-1.5 shrink-0 ${isActive
                      ? "bg-primary text-primary-foreground shadow-md scale-102"
                      : "bg-card border border-border/70 text-foreground hover:bg-muted"
                      }`}
                  >
                    <span className="text-sm">{cat.icon}</span>
                    <span>{pick(cat.ar, cat.en)}</span>
                  </button>
                );
              })}
            </div>

            {/* Dropdown Menu for Other Categories */}
            {dropdownCategories.length > 0 && (
              <div className="relative shrink-0" ref={moreCatRef}>
                <button
                  type="button"
                  onClick={() => setIsMoreCatOpen(!isMoreCatOpen)}
                  className={`px-3 py-2 rounded-xl text-xs font-black uppercase whitespace-nowrap transition-all flex items-center gap-1.5 shrink-0 ${activeDropdownCat
                    ? "bg-primary text-primary-foreground shadow-md scale-102 ring-2 ring-primary/30"
                    : "bg-card border border-border/70 text-foreground hover:bg-muted"
                    }`}
                >
                  <span className="text-sm">
                    {activeDropdownCat ? activeDropdownCat.icon : "📂"}
                  </span>
                  <span>
                    {activeDropdownCat
                      ? pick(activeDropdownCat.ar, activeDropdownCat.en)
                      : pick(`أقسام أخرى (${dropdownCategories.length})`, `More (${dropdownCategories.length})`)}
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform duration-200 ${isMoreCatOpen ? "rotate-180" : ""
                      }`}
                  />
                </button>

                {/* Dropdown Popup */}
                {isMoreCatOpen && (
                  <div className="absolute z-50 top-full mt-2 end-0 min-w-56 p-1.5 bg-card/95 backdrop-blur-md rounded-2xl border border-border/80 shadow-2xl space-y-1 animate-in fade-in zoom-in-95 duration-150">
                    <div className="px-2.5 py-1.5 text-[10px] font-bold text-muted-foreground uppercase border-b border-border/50 flex items-center justify-between">
                      <span>{lang === "ar" ? "بقية الأقسام" : "Other Categories"}</span>
                      <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-muted font-mono font-bold">
                        {dropdownCategories.length}
                      </span>
                    </div>

                    <div className="max-h-64 overflow-y-auto space-y-0.5 p-0.5">
                      {dropdownCategories.map((cat) => {
                        const isSelected = activeCategory === cat.id;
                        return (
                          <button
                            type="button"
                            key={cat.id}
                            onClick={() => {
                              setActiveCategory(cat.id);
                              setIsMoreCatOpen(false);
                            }}
                            className={`w-full px-3 py-2 rounded-xl text-xs font-bold text-start flex items-center justify-between gap-2 transition-all ${isSelected
                              ? "bg-primary text-primary-foreground font-black shadow-xs"
                              : "hover:bg-muted text-foreground"
                              }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="text-base shrink-0">{cat.icon}</span>
                              <span className="truncate">{pick(cat.ar, cat.en)}</span>
                            </div>
                            {isSelected && <Check className="w-3.5 h-3.5 shrink-0 stroke-[2.5]" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Products Grid */}
          <div className="flex-1 overflow-y-auto pr-1">
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-3 xl:grid-cols-4 gap-2.5">
              {filteredProducts.map((prod) => {
                const cartQty = cart.find((c) => c.product.sku === prod.sku)?.quantity || 0;
                const matchedDbBranch = dbBranches.find(
                  (b) =>
                    b.id === selectedBranch.id ||
                    b.code?.toLowerCase() === selectedBranch.id.toLowerCase() ||
                    b.name?.ar?.trim() === selectedBranch.ar?.trim() ||
                    b.name?.en?.trim().toLowerCase() === selectedBranch.en?.trim().toLowerCase()
                );
                const cardVipInput = {
                  sellingPrice: prod.price,
                  price: prod.price,
                  sku: prod.sku,
                  ...(prod.id ? { id: prod.id } : {}),
                  ...(prod.vipPrice ? { vipPrice: prod.vipPrice } : {}),
                  ...(prod.vipClientIds ? { vipClientIds: prod.vipClientIds } : {}),
                  ...(prod.vipValidUntil ? { vipValidUntil: prod.vipValidUntil } : {}),
                };
                const isCardWalkIn = !selectedCustomer.id;
                let cardVipCheck = isCardWalkIn
                  ? { effectivePrice: prod.price, isVipApplied: false, standardPrice: prod.price, savings: 0 }
                  : getEffectiveProductPrice(cardVipInput, selectedCustomer.id);
                if (!isCardWalkIn && !cardVipCheck.isVipApplied && selectedCustomer.name) {
                  cardVipCheck = getEffectiveProductPrice(cardVipInput, selectedCustomer.name);
                }
                const promoInfo = cardVipCheck.isVipApplied
                  ? { discountedPrice: cardVipCheck.effectivePrice, discountAmount: 0, appliedRule: null }
                  : calculateProductDiscount({
                    productId: prod.id || prod.sku,
                    productSku: prod.sku,
                    categoryId: (prod as any).categoryId || prod.category,
                    categoryCode: (prod as any).categoryCode || prod.category,
                    categoryName: prod.category,
                    productGroup: (prod as any).productGroup || "",
                    unitPrice: prod.price,
                    branchId: matchedDbBranch?.id || selectedBranch.id,
                    branchCode: matchedDbBranch?.code || selectedBranch.id,
                  });

                return (
                  <div
                    key={prod.sku}
                    onClick={() => handleAddToCart(prod, 1)}
                    className="group relative bg-card rounded-2xl border p-2.5 flex flex-col justify-between transition-all duration-200 select-none overflow-hidden border-border/80 hover:border-primary/60 hover:bg-accent/5 hover:shadow-xl active:scale-98 cursor-pointer"
                  >
                    {/* Product Photo with Badge Overlays */}
                    <div className="relative w-full aspect-4/3 rounded-xl overflow-hidden bg-muted/50 mb-2 border border-border/40">
                      <img
                        src={prod.image || "/products/rice-pistachio.jpg"}
                        alt=""
                        loading="lazy"
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-108"
                        onError={(e) => {
                          const target = e.currentTarget;
                          if (!target.dataset["fallback"]) {
                            target.dataset["fallback"] = "true";
                            target.src = "/products/rice-pistachio.jpg";
                          }
                        }}
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/20 pointer-events-none" />

                      {/* Top Badges: SKU & Promo */}
                      <div className="absolute top-1.5 inset-x-1.5 flex items-center justify-between gap-1 pointer-events-none">
                        <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded-md bg-black/60 backdrop-blur-xs text-white/90 truncate shadow-xs">
                          {prod.sku}
                        </span>
                        {cardVipCheck.isVipApplied ? (
                          <span className="text-[9px] font-mono font-black px-1.5 py-0.5 rounded-md shadow-xs text-white bg-amber-500">
                            ⭐ VIP
                          </span>
                        ) : promoInfo.discountAmount > 0 ? (
                          <span className="text-[9px] font-mono font-black px-1.5 py-0.5 rounded-md shadow-xs text-white bg-pink-600 animate-pulse">
                            {promoInfo.appliedRule?.type === "percentage" ? `-%${promoInfo.appliedRule.value}` : `-${promoInfo.appliedRule?.value}ج`}
                          </span>
                        ) : prod.badge ? (
                          <span
                            className={`text-[9px] font-bold px-1.5 py-0.5 rounded-md shadow-xs text-white ${prod.stock <= 0 ? "bg-rose-600" : "bg-amber-500"
                              }`}
                          >
                            {prod.badge}
                          </span>
                        ) : null}
                      </div>

                      {/* Bottom Overlay: Stock Count & Cart Quantity */}
                      <div className="absolute bottom-1.5 inset-x-1.5 flex items-center justify-between gap-1 pointer-events-none">
                        {prod.stock <= 0 ? (
                          <span className="text-[9px] px-1.5 py-0.5 rounded-md bg-rose-600/95 backdrop-blur-xs text-white font-bold shadow-xs">
                            {lang === "ar" ? "نفد من المخزن" : "Out of Stock"}
                          </span>
                        ) : prod.stock <= 10 ? (
                          <span className="text-[9px] px-1.5 py-0.5 rounded-md bg-amber-600/90 backdrop-blur-xs text-white font-bold shadow-xs">
                            {lang === "ar" ? `متبقي: ${prod.stock}` : `Stock: ${prod.stock}`}
                          </span>
                        ) : (
                          <span className="text-[9px] px-1.5 py-0.5 rounded-md bg-emerald-600/90 backdrop-blur-xs text-white font-bold shadow-xs">
                            {lang === "ar" ? `رصيد: ${prod.stock}` : `In Stock: ${prod.stock}`}
                          </span>
                        )}

                        {cartQty > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-primary text-primary-foreground font-mono text-xs font-black shadow-md ring-2 ring-background">
                            {cartQty}×
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Product Name & Category */}
                    <div className="mb-2">
                      <h4 className="text-xs sm:text-sm font-black text-foreground group-hover:text-primary transition-colors leading-snug line-clamp-1">
                        {pick(prod.name.ar, prod.name.en)}
                      </h4>
                      <span className="text-[10px] text-muted-foreground mt-0.5 block truncate">
                        {prod.category}
                      </span>
                    </div>

                    {/* Bottom Price & Add Action */}
                    <div className="flex items-center justify-between pt-1.5 border-t border-border/50">
                      <div>
                        {cardVipCheck.isVipApplied ? (
                          <div className="flex items-baseline gap-1">
                            <span className="text-sm sm:text-base font-black text-amber-600 dark:text-amber-400 font-mono">
                              {cardVipCheck.effectivePrice.toFixed(2)} {currencySymbol}
                            </span>
                            {cardVipCheck.effectivePrice !== prod.price && (
                              <span className="text-[10px] line-through text-muted-foreground font-mono">
                                {prod.price.toFixed(2)}
                              </span>
                            )}
                          </div>
                        ) : promoInfo.discountAmount > 0 ? (
                          <div className="flex items-baseline gap-1">
                            <span className="text-sm sm:text-base font-black text-emerald-600 dark:text-emerald-400 font-mono">
                              {money(promoInfo.discountedPrice)}
                            </span>
                            <span className="text-[10px] line-through text-muted-foreground font-mono">
                              {money(prod.price)}
                            </span>
                          </div>
                        ) : (
                          <span className="text-sm sm:text-base font-black text-foreground font-mono">
                            {money(prod.price)}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1">
                        <span className="p-1.5 rounded-xl bg-muted group-hover:bg-primary group-hover:text-primary-foreground text-foreground transition-colors shadow-xs">
                          <Plus className="w-3.5 h-3.5" />
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {filteredProducts.length === 0 && (
              <div className="h-64 flex flex-col items-center justify-center text-center p-6 bg-card rounded-2xl border border-dashed border-border/80">
                <ChefHat className="w-12 h-12 text-muted-foreground/40 mb-2" />
                <h4 className="text-sm font-bold text-foreground">
                  {lang === "ar" ? "لم يتم العثور على أصناف مطابقة" : "No sweets matching search"}
                </h4>
                <p className="text-xs text-muted-foreground mt-1">
                  {lang === "ar" ? "جرب البحث باسم آخر أو اختر قسماً مختلفاً" : "Try another search term or category"}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* ===================================================================== */}
        {/* RIGHT COLUMN: ACTIVE ORDER TICKET & TOTALS (4 or 5 Cols) */}
        {/* ===================================================================== */}
        <div className="lg:col-span-5 xl:col-span-4 bg-card rounded-3xl border border-border/80 shadow-xl flex flex-col min-h-0 h-full overflow-hidden">
          {/* 1. Ticket Header: Compact Order Channel, Customer & Type Bar */}
          <div className="p-2 sm:p-2.5 border-b border-border/70 space-y-1.5 bg-muted/20 shrink-0">
            <div className="flex items-center justify-between gap-1.5">
              {/* Customer Chip & Picker */}
              <button
                type="button"
                onClick={() => setShowCustomerModal(true)}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-card border border-border/70 hover:bg-muted text-xs font-bold text-foreground transition-all truncate flex-1 min-w-0 text-start group cursor-pointer shadow-2xs"
                title={lang === "ar" ? "تغيير العميل" : "Change Customer"}
              >
                <User className="w-3.5 h-3.5 text-primary shrink-0 group-hover:scale-110 transition-transform" />
                <div className="truncate leading-tight flex-1 min-w-0">
                  <span className="truncate block font-bold text-[11px] text-foreground">
                    {selectedCustomer.name}
                  </span>
                  {selectedCustomer.phone && (
                    <span className="text-[9px] text-muted-foreground font-mono block">
                      {selectedCustomer.phone}
                    </span>
                  )}
                </div>
                <span className="text-[10px] text-primary shrink-0 font-medium">
                  {lang === "ar" ? "تغيير" : "Edit"}
                </span>
              </button>

              {/* Order Types 3-way toggle */}
              <div className="flex items-center bg-muted/70 p-0.5 rounded-xl border border-border/60 shrink-0">
                <button
                  type="button"
                  onClick={() => setOrderType("takeaway")}
                  className={`px-2 py-1 text-[11px] font-bold rounded-lg flex items-center gap-1 transition-all ${orderType === "takeaway"
                    ? "bg-[#0f2744] text-white shadow-xs font-black dark:bg-blue-800 dark:text-white"
                    : "text-muted-foreground hover:text-foreground"
                    }`}
                  title={lang === "ar" ? "طلب سفري" : "Takeaway"}
                >
                  <ShoppingBag className="w-3 h-3 text-amber-500" />
                  <span className="hidden sm:inline">{lang === "ar" ? "سفري" : "Takeaway"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setOrderType("dine_in")}
                  className={`px-2 py-1 text-[11px] font-bold rounded-lg flex items-center gap-1 transition-all ${orderType === "dine_in"
                    ? "bg-[#0f2744] text-white shadow-xs font-black dark:bg-blue-800 dark:text-white"
                    : "text-muted-foreground hover:text-foreground"
                    }`}
                  title={lang === "ar" ? "طلب صالة" : "Dine-in"}
                >
                  <Utensils className="w-3 h-3 text-primary" />
                  <span className="hidden sm:inline">{lang === "ar" ? "صالة" : "Dine-in"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setOrderType("delivery")}
                  className={`px-2 py-1 text-[11px] font-bold rounded-lg flex items-center gap-1 transition-all ${orderType === "delivery"
                    ? "bg-[#0f2744] text-white shadow-xs font-black dark:bg-blue-800 dark:text-white"
                    : "text-muted-foreground hover:text-foreground"
                    }`}
                  title={lang === "ar" ? "طلب توصيل" : "Delivery"}
                >
                  <Bike className="w-3 h-3 text-emerald-600" />
                  <span className="hidden sm:inline">{lang === "ar" ? "توصيل" : "Delivery"}</span>
                </button>
              </div>
            </div>

            {/* Dynamic Row for Table / Address / Coupon or Platform Ref */}
            {(orderType === "dine_in" || orderType === "delivery" || orderPlatform !== "direct") && (
              <div className="flex items-center gap-1.5 pt-0.5 animate-in fade-in duration-150">
                {orderType === "dine_in" && (
                  <div className="flex items-center gap-1.5 flex-1 bg-card px-2.5 py-1 rounded-xl border border-border/60 shadow-2xs">
                    <span className="text-[10px] font-bold text-muted-foreground shrink-0">
                      {lang === "ar" ? "طاولة:" : "Table:"}
                    </span>
                    <input
                      type="text"
                      value={tableNumber}
                      onChange={(e) => setTableNumber(e.target.value)}
                      placeholder="مثال: T-04"
                      className="w-full text-xs font-bold bg-transparent border-none focus:outline-none text-foreground"
                    />
                  </div>
                )}

                {orderType === "delivery" && (
                  <div className="flex items-center gap-1.5 flex-1 bg-card px-2.5 py-1 rounded-xl border border-border/60 shadow-2xs">
                    <span className="text-[10px] font-bold text-muted-foreground shrink-0">
                      {lang === "ar" ? "العنوان:" : "Address:"}
                    </span>
                    <input
                      type="text"
                      value={deliveryNotes}
                      onChange={(e) => setDeliveryNotes(e.target.value)}
                      placeholder={lang === "ar" ? "عنوان التوصيل أو رقم الشقة..." : "Delivery address..."}
                      className="w-full text-xs font-medium bg-transparent border-none focus:outline-none text-foreground"
                    />
                  </div>
                )}

                {orderPlatform !== "direct" && (
                  <div className="flex items-center gap-1.5 flex-1 bg-card px-2.5 py-1 rounded-xl border border-border/60 shadow-2xs">
                    <Tag className="w-3 h-3 text-primary shrink-0" />
                    <span className="text-[10px] font-bold text-muted-foreground shrink-0">
                      {orderPlatform === "waffarha"
                        ? lang === "ar" ? "كوبون:" : "Coupon:"
                        : lang === "ar" ? "مرجع:" : "Ref #:"}
                    </span>
                    <input
                      type="text"
                      value={orderRefNumber}
                      onChange={(e) => setOrderRefNumber(e.target.value)}
                      placeholder={
                        orderPlatform === "waffarha"
                          ? "WFR-78412"
                          : orderPlatform === "talabat"
                            ? "TLB-89421"
                            : "REF-001"
                      }
                      className="w-full text-xs font-mono font-bold bg-transparent border-none focus:outline-none text-foreground"
                    />
                    {orderRefNumber && (
                      <button
                        type="button"
                        onClick={() => setOrderRefNumber("")}
                        className="text-[10px] text-muted-foreground hover:text-foreground px-1"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Cart Actions Sub-Header: Item Summary, Manual Clear All & Auto-Clear Idle Option */}
          {cart.length > 0 && (
            <div className="px-2.5 py-1.5 bg-muted/40 border-b border-border/60 flex items-center justify-between gap-2 shrink-0 text-xs">
              {/* Left: Items counter & manual clear button */}
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold text-foreground">
                  {cart.length} {lang === "ar" ? "أصناف" : "items"}
                  <span className="text-[10px] text-muted-foreground ms-1">
                    ({cart.reduce((sum, item) => sum + item.quantity, 0)} {lang === "ar" ? "قطعة" : "pcs"})
                  </span>
                </span>

                <button
                  type="button"
                  onClick={() => handleClearCart(false)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 active:scale-95 transition-all border border-rose-500/30 cursor-pointer shadow-2xs"
                  title={lang === "ar" ? "مسح كافة الأصناف من السلة (F9)" : "Clear all items from cart (F9)"}
                >
                  <Trash2 className="w-3 h-3" />
                  <span>{lang === "ar" ? "مسح السلة" : "Clear All"}</span>
                </button>
              </div>

              {/* Right: Inactivity Auto-Clear Selector & Timer */}
              <div className="flex items-center gap-1.5 text-[10px]">
                <Clock className="w-3 h-3 text-muted-foreground shrink-0" />
                <span className="text-muted-foreground hidden sm:inline">
                  {lang === "ar" ? "تفريغ عند الخمول:" : "Auto-clear:"}
                </span>
                <select
                  value={autoClearSeconds}
                  onChange={(e) => handleSetAutoClearSeconds(Number(e.target.value))}
                  aria-label={lang === "ar" ? "مدة تفريغ السلة التلقائي عند الخمول" : "Auto-clear idle cart timeout"}
                  className="bg-card border border-border/70 rounded-md px-1.5 py-0.5 text-[10px] font-bold text-foreground focus:outline-none cursor-pointer"
                  title={
                    lang === "ar"
                      ? "تفريغ محتويات السلة تلقائياً عند عدم إجراء أي نشاط أو حركات"
                      : "Auto-clear cart items when no actions are performed"
                  }
                >
                  <option value={30}>30 ثانية</option>
                  <option value={60}>60 ثانية (1 د)</option>
                  <option value={90}>90 ثانية</option>
                  <option value={120}>دقيقتين (120 ث)</option>
                  <option value={300}>5 دقائق</option>
                  <option value={0}>{lang === "ar" ? "معطّل" : "Disabled"}</option>
                </select>
              </div>
            </div>
          )}

          {/* Idle Timeout Countdown Warning (Visible when remaining time <= 15s) */}
          {cart.length > 0 && autoClearSeconds > 0 && idleSecondsRemaining <= 15 && idleSecondsRemaining > 0 && (
            <div className="mx-2 mt-1.5 p-2 rounded-xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200 animate-pulse shrink-0">
              <div className="flex items-center gap-1.5 font-bold text-[11px] min-w-0">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span className="truncate">
                  {lang === "ar"
                    ? `تنبيه: سيتم مسح السلة خلال ${idleSecondsRemaining} ثانية لعدم وجود إجراءات!`
                    : `Cart will clear in ${idleSecondsRemaining}s due to inactivity!`}
                </span>
              </div>
              <button
                type="button"
                onClick={registerUserActivity}
                className="px-2 py-0.5 rounded-md bg-amber-600 text-white font-bold text-[10px] hover:bg-amber-700 transition-colors shrink-0 shadow-2xs cursor-pointer"
              >
                {lang === "ar" ? "إبقاء السلة" : "Keep Cart"}
              </button>
            </div>
          )}

          {/* 2. Ticket Items Area - Primary Scrollable View (ALWAYS VISIBLE & PROMINENT) */}
          <div className="flex-1 min-h-0 overflow-y-auto p-2 sm:p-2.5 space-y-1.5">
            {cart.map((item) => {
              const lineTotal = item.quantity * item.unitPrice;
              return (
                <div
                  key={item.id}
                  className="p-2 rounded-2xl border border-border/70 bg-card hover:bg-muted/30 transition-all flex items-center justify-between gap-2 shadow-2xs group"
                >
                  <div className="flex items-center gap-2 flex-1 min-w-0">
                    {item.product.image ? (
                      <img
                        src={item.product.image}
                        alt={pick(item.product.name.ar, item.product.name.en)}
                        className="w-9 h-9 rounded-xl object-cover shrink-0 border border-border/70 shadow-xs"
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).src = "/wazeer-emblem.png";
                        }}
                      />
                    ) : (
                      <div className="w-9 h-9 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-sm shrink-0">
                        🍬
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <span className="text-xs font-black text-foreground block leading-tight truncate">
                        {pick(item.product.name.ar, item.product.name.en)}
                      </span>
                      <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground truncate font-mono">
                        <span>{money(item.unitPrice)} / {pick(item.product.unit.ar, item.product.unit.en)}</span>
                        <span>•</span>
                        <span className={`font-semibold ${item.quantity >= item.product.stock ? "text-amber-600 dark:text-amber-400 font-black" : "text-muted-foreground"}`}>
                          {lang === "ar" ? `المتاح: ${item.product.stock}` : `Stock: ${item.product.stock}`}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Quantity Stepper & Price & Delete */}
                  <div className="flex items-center gap-2 shrink-0">
                    <CartItemQtyControl
                      itemId={item.id}
                      quantity={item.quantity}
                      maxStock={item.product.stock}
                      onUpdateQty={(delta) => handleUpdateQty(item.id, delta)}
                      onSetQty={(newQty) => handleSetDirectQty(item.id, newQty)}
                      lang={lang}
                    />

                    <div className="w-16 text-end">
                      <span className="text-xs font-black text-[#16A34A] dark:text-emerald-400 block font-mono">
                        {money(lineTotal)}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleRemoveItem(item.id)}
                      className="p-1 text-muted-foreground hover:text-destructive transition-colors cursor-pointer"
                      title={lang === "ar" ? "حذف الصنف" : "Remove item"}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}

            {cart.length === 0 && (
              <div className="h-full min-h-[140px] flex flex-col items-center justify-center text-center p-4 text-muted-foreground">
                <ShoppingCart className="w-10 h-10 stroke-[1.2] opacity-30 mb-2" />
                <p className="text-xs font-bold text-foreground">
                  {lang === "ar" ? "الفاتورة فارغة حالياً" : "Cart is currently empty"}
                </p>
                <span className="text-[10px] text-muted-foreground mt-0.5">
                  {lang === "ar" ? "اختر من قائمة الأصناف لإضافتها مباشرة" : "Click any confectionery to add to ticket"}
                </span>
              </div>
            )}
          </div>

          {/* 3. Docked Checkout Panel (NO SCROLLBAR, NEVER PUSHED OFF-SCREEN) */}
          <div className="p-2.5 sm:p-3 border-t border-border/70 bg-card/90 space-y-2 shrink-0 shadow-lg">
            {/* Row 1: Summary Mini Breakdown & Quick Controls */}
            <div className="flex items-center justify-between text-xs text-muted-foreground gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <span>
                  {lang === "ar" ? "الفرعي:" : "Sub:"}{" "}
                  <strong className="font-mono text-foreground">{money(subtotal)}</strong>
                </span>

                {discountAmount > 0 && (
                  <span className="text-rose-600 font-bold">
                    {lang === "ar" ? `خصم (${discountPercent}%):` : `Disc (${discountPercent}%):`}{" "}
                    <strong className="font-mono">-{money(discountAmount)}</strong>
                  </span>
                )}

                {applyVat && (
                  <span>
                    {lang === "ar" ? "ضريبة 14%:" : "VAT:"}{" "}
                    <strong className="font-mono text-foreground">+{vatAmount.toFixed(2)} {currencySymbol}</strong>
                  </span>
                )}

                {orderType === "delivery" && deliveryFee > 0 && (
                  <span>
                    {lang === "ar" ? "توصيل:" : "Delivery:"}{" "}
                    <strong className="font-mono text-foreground">+{money(deliveryFee)}</strong>
                  </span>
                )}
              </div>

              {/* Toggles: Discount % & Gift Voucher & VAT & Clear */}
              <div className="flex items-center gap-1 shrink-0">
                <input
                  type="text"
                  value={voucherCodeInput}
                  onChange={(e) => setVoucherCodeInput(e.target.value)}
                  placeholder={lang === "ar" ? "قسيمة GIFT-..." : "Gift code..."}
                  className="w-24 h-6 rounded-md border border-border/70 bg-background px-1.5 text-[10px] font-mono"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (appliedVoucher) {
                      setAppliedVoucher(null);
                      setVoucherCodeInput("");
                      return;
                    }
                    const found = findActiveVoucher(voucherCodeInput);
                    if (!found) {
                      toast.error(lang === "ar" ? "قسيمة غير صالحة أو منتهية" : "Invalid or expired voucher");
                      return;
                    }
                    setAppliedVoucher(found);
                    toast.success(lang === "ar" ? `تم تطبيق قسيمة بقيمة ${found.remainingAmount} ج.م` : `Applied voucher (${found.remainingAmount} EGP)`);
                  }}
                  className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold border transition-colors ${appliedVoucher
                    ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-600"
                    : "bg-muted/50 border-border/70 text-muted-foreground hover:text-foreground"
                    }`}
                >
                  {appliedVoucher ? (lang === "ar" ? "إلغاء القسيمة" : "Clear Gift") : (lang === "ar" ? "تطبيق" : "Gift")}
                </button>
                <button
                  type="button"
                  onClick={() => setDiscountPercent((prev) => (prev === 0 ? 10 : prev === 10 ? 20 : 0))}
                  className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold border transition-colors ${discountPercent > 0
                    ? "bg-rose-500/15 border-rose-500/40 text-rose-600"
                    : "bg-muted/50 border-border/70 text-muted-foreground hover:text-foreground"
                    }`}
                  title={lang === "ar" ? "تطبيق نسبة خصم سريعة" : "Quick discount"}
                >
                  %{discountPercent > 0 ? discountPercent : lang === "ar" ? "خصم" : "Disc"}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setApplyVat((prev: boolean) => !prev);
                  }}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition-all cursor-pointer ${applyVat
                    ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300 shadow-2xs"
                    : "bg-muted/40 border-border/70 text-muted-foreground opacity-75 hover:opacity-100"
                    }`}
                  title={
                    lang === "ar"
                      ? applyVat
                        ? "الضريبة مفعّلة (14%) — اضغط للإلغاء"
                        : "الضريبة معطلة — اضغط لتفعيل ضريبة 14%"
                      : applyVat
                        ? "Tax enabled (14%) — click to disable"
                        : "Tax disabled — click to enable 14%"
                  }
                >
                  {applyVat ? (lang === "ar" ? "ضريبة 14%" : "VAT 14%") : (lang === "ar" ? "بدون ضريبة" : "No Tax")}
                </button>

                {cart.length > 0 && (
                  <button
                    type="button"
                    onClick={() => handleClearCart(false)}
                    className="p-1 text-muted-foreground hover:text-destructive text-[10px] font-bold transition-colors cursor-pointer"
                    title={lang === "ar" ? "مسح السلة (F9)" : "Clear (F9)"}
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>

            {/* Row 2: Dynamic Quick Payment Methods Row (Top 5 + More Modal Trigger) */}
            <div className="grid grid-cols-6 gap-1">
              {paymentMethods.slice(0, 5).map((pm) => {
                const isSelected = paymentMethod === pm.id;
                const shortLabel =
                  pm.id === "cash"
                    ? lang === "ar" ? "كاش (F4)" : "Cash"
                    : pm.id === "card"
                      ? lang === "ar" ? "فيزا (F5)" : "Card"
                      : pm.id === "wallet"
                        ? lang === "ar" ? "محفظة (F6)" : "Wallet"
                        : pm.id === "waffarha_voucher"
                          ? lang === "ar" ? "وفرها (F7)" : "Voucher"
                          : pm.id === "talabat"
                            ? lang === "ar" ? "طلبات" : "Talabat"
                            : lang === "ar"
                              ? `${pm.name.ar}${pm.shortcut ? ` (${pm.shortcut})` : ""}`
                              : pm.name.en;
                return (
                  <button
                    key={pm.id}
                    type="button"
                    onClick={() => {
                      setPaymentMethod(pm.id);
                      if (pm.id === "cash" && (!tenderAmount || tenderAmount < finalTotal)) {
                        setTenderAmount(finalTotal);
                      } else if (pm.id === "talabat" && orderPlatform !== "talabat") {
                        handleSelectPlatform("talabat");
                      } else if (pm.id === "waffarha_voucher" && orderPlatform !== "waffarha") {
                        handleSelectPlatform("waffarha");
                      }
                    }}
                    className={`py-1 px-1 rounded-xl text-xs font-bold flex items-center justify-center gap-1 border transition-all cursor-pointer ${isSelected
                      ? `${pm.badgeClass} font-black shadow-xs ring-1 ring-current/25`
                      : "border-border/70 bg-card hover:bg-muted text-muted-foreground"
                      }`}
                    title={lang === "ar" ? pm.name.ar : pm.name.en}
                  >
                    <span>{pm.icon}</span>
                    <span className="text-[10px] truncate">{shortLabel}</span>
                  </button>
                );
              })}

              {/* 6. More Payment Methods & Split / Calculator Trigger */}
              <button
                type="button"
                onClick={() => setShowPaymentModal(true)}
                className={`py-1 px-1 rounded-xl text-xs font-bold flex items-center justify-center gap-1 border transition-all cursor-pointer ${!paymentMethods.slice(0, 5).some((m) => m.id === paymentMethod)
                  ? "border-primary bg-primary/10 text-primary font-black ring-1 ring-primary/30"
                  : "border-dashed border-border/80 bg-muted/40 hover:bg-muted text-muted-foreground hover:text-foreground"
                  }`}
                title={lang === "ar" ? "عرض جميع طرق الدفع والحاسبة" : "More methods / Calculator"}
              >
                <span>⋯</span>
                <span className="text-[10px]">{lang === "ar" ? "المزيد" : "More"}</span>
              </button>
            </div>

            {/* Row 2b: Inline Cash Tender / Change Mini Bar (Only when cash selected) */}
            {paymentMethod === "cash" && finalTotal > 0 && (
              <div className="flex items-center justify-between gap-1.5 p-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs animate-in fade-in duration-150">
                <div className="flex items-center gap-1 shrink-0">
                  <span className="text-[10px] font-bold text-muted-foreground">
                    {lang === "ar" ? "المستلم:" : "Tender:"}
                  </span>
                  <input
                    type="number"
                    value={tenderAmount || ""}
                    onChange={(e) => setTenderAmount(Number(e.target.value))}
                    placeholder={String(finalTotal)}
                    className="w-18 px-1.5 py-0.5 text-xs text-center font-mono font-bold rounded-lg border border-emerald-500/40 bg-background text-foreground"
                  />
                  <span className="text-[9px] text-muted-foreground">ج.م</span>
                </div>

                {/* Quick Add buttons */}
                <div className="flex items-center gap-1 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setTenderAmount(finalTotal)}
                    className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-background border hover:bg-muted"
                  >
                    {lang === "ar" ? "بالضبط" : "Exact"}
                  </button>
                  {[50, 100, 200, 500].map((b) => (
                    <button
                      type="button"
                      key={b}
                      onClick={() => setTenderAmount(b >= finalTotal ? b : finalTotal + b)}
                      className="px-1 py-0.5 rounded text-[9px] font-mono font-bold bg-background border hover:bg-muted"
                    >
                      +{b}
                    </button>
                  ))}
                </div>

                <div className="text-end shrink-0">
                  <span className="text-[9px] text-muted-foreground block leading-none">
                    {lang === "ar" ? "الباقي:" : "Change:"}
                  </span>
                  <span className="font-mono text-xs font-black text-emerald-700 dark:text-emerald-400">
                    {money(Math.max(0, (tenderAmount || finalTotal) - finalTotal))}
                  </span>
                </div>
              </div>
            )}

            {/* Row 2c: Inline Split Payment Bar (Only when split selected) */}
            {paymentMethod === "split" && finalTotal > 0 && (
              <div className="flex items-center justify-between gap-1.5 p-1.5 rounded-xl bg-teal-500/10 border border-teal-500/25 text-xs animate-in fade-in duration-150">
                <span className="text-[10px] font-bold text-teal-800 dark:text-teal-300">
                  {lang === "ar" ? "مجزأ:" : "Split:"}
                </span>
                <div className="flex items-center gap-1 flex-1">
                  <span className="text-[10px]">💵</span>
                  <input
                    type="number"
                    value={splitCashAmount || ""}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setSplitCashAmount(val);
                      setSplitCardAmount(Math.max(0, finalTotal - val));
                    }}
                    placeholder="كاش"
                    className="w-16 px-1 py-0.5 text-xs text-center font-mono font-bold rounded-lg border border-teal-500/40 bg-background"
                  />
                  <span className="text-[10px]">💳</span>
                  <input
                    type="number"
                    value={splitCardAmount || ""}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setSplitCardAmount(val);
                      setSplitCashAmount(Math.max(0, finalTotal - val));
                    }}
                    placeholder="فيزا"
                    className="w-16 px-1 py-0.5 text-xs text-center font-mono font-bold rounded-lg border border-teal-500/40 bg-background"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const half = Math.round(finalTotal / 2);
                    setSplitCashAmount(half);
                    setSplitCardAmount(finalTotal - half);
                  }}
                  className="text-[9px] font-bold underline text-teal-700 dark:text-teal-300 shrink-0"
                >
                  50/50
                </button>
              </div>
            )}

            {/* Row 3: Grand Net Total & Pay Action Bar (Unified & High Impact) */}
            <div className="flex items-stretch gap-2 pt-0.5">
              {/* Grand Total Box */}
              <div className="px-3 py-2 rounded-2xl bg-gradient-to-r from-emerald-500/15 via-emerald-600/10 to-teal-500/15 border border-emerald-500/30 flex flex-col justify-center min-w-[130px] shrink-0">
                <span className="text-[9px] font-black uppercase text-emerald-800 dark:text-emerald-300 block leading-tight">
                  {lang === "ar" ? "الإجمالي الصافي" : "Total Net"}
                </span>
                <div className="flex items-baseline gap-1">
                  <span className="text-xl sm:text-2xl font-black text-emerald-700 dark:text-emerald-400 font-mono tracking-tight leading-none">
                    {finalTotal.toFixed(2)} {currencySymbol}
                  </span>
                </div>
                <span className="text-[9px] text-muted-foreground leading-tight">
                  {cart.reduce((s, i) => s + i.quantity, 0)} {lang === "ar" ? "قطع / عبوات" : "items"}
                </span>
              </div>

              {/* Park Button */}
              <button
                type="button"
                disabled={cart.length === 0}
                onClick={handleHoldTicket}
                className="px-2.5 py-2 rounded-2xl border border-border/80 bg-card hover:bg-muted text-foreground text-xs font-black flex flex-col items-center justify-center gap-0.5 transition-all disabled:opacity-40 cursor-pointer shrink-0 shadow-2xs"
                title={lang === "ar" ? "تعليق الطلب الحالي (F2)" : "Park current ticket (F2)"}
              >
                <Pause className="w-3.5 h-3.5 text-amber-500" />
                <span className="text-[9px]">{lang === "ar" ? "تعليق (F2)" : "Hold"}</span>
              </button>

              {/* Open Calc / Modal */}
              <button
                type="button"
                disabled={cart.length === 0}
                onClick={() => setShowPaymentModal(true)}
                className="px-2 py-2 rounded-2xl border border-border/80 bg-card hover:bg-muted text-muted-foreground hover:text-foreground text-xs font-black flex flex-col items-center justify-center gap-0.5 transition-all disabled:opacity-40 cursor-pointer shrink-0 shadow-2xs"
                title={lang === "ar" ? "فتح حاسبة وتفاصيل الدفع" : "Open payment calculator"}
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span className="text-[9px]">{lang === "ar" ? "حاسبة" : "Calc"}</span>
              </button>

              {/* Primary Pay & Print Button */}
              <button
                type="button"
                disabled={cart.length === 0}
                onClick={() => {
                  if (paymentMethod === "cash" && tenderAmount > 0 && tenderAmount < finalTotal) {
                    setShowPaymentModal(true);
                  } else {
                    handleCompletePayment();
                  }
                }}
                className="flex-1 py-2 px-3 rounded-2xl bg-gradient-to-r from-emerald-600 via-emerald-700 to-teal-700 hover:from-emerald-500 hover:to-teal-600 text-white text-xs sm:text-sm font-black shadow-lg shadow-emerald-600/25 hover:shadow-emerald-600/40 active:scale-98 transition-all flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer"
              >
                <span className="text-base shrink-0">
                  {paymentMethods.find((m) => m.id === paymentMethod)?.icon || "💵"}
                </span>
                <span className="truncate">
                  {lang === "ar"
                    ? `سداد وطباعة (F1)`
                    : `Pay & Print (F1)`}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 3. CHECKOUT & TENDER MODAL */}
      {/* ========================================================================= */}
      {showPaymentModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-card rounded-3xl border border-border/80 shadow-2xl w-full max-w-xl overflow-hidden animate-in fade-in zoom-in-95">
            {/* Modal Header */}
            <div className="bg-primary text-primary-foreground p-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Receipt className="w-5 h-5" />
                <div>
                  <h3 className="font-black text-sm">
                    {lang === "ar" ? "تحصيل ودفع الفاتورة" : "Settle Order Payment"}
                  </h3>
                  <span className="text-[10px] opacity-80 font-mono">
                    {selectedBranch.ar} • {selectedCustomer.name}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowPaymentModal(false)}
                className="hover:opacity-80 p-1 text-primary-foreground"
              >
                ✕
              </button>
            </div>

            <div className="p-5 space-y-4">
              {/* Amount Due Banner */}
              <div className="p-4 rounded-2xl bg-muted/40 border border-border/80 flex items-center justify-between">
                <span className="text-xs font-bold text-muted-foreground uppercase">
                  {lang === "ar" ? "المبلغ الإجمالي المستحق:" : "Total Amount Due:"}
                </span>
                <span className="text-2xl font-black text-primary font-mono">
                  {money(finalTotal)}
                </span>
              </div>

              {/* If Order from Platform (Talabat or other app), display summary */}
              {orderPlatform !== "direct" && (
                <div className="p-3 rounded-2xl bg-orange-500/10 border border-orange-500/30 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-lg">
                      {ORDER_PLATFORMS.find((p) => p.id === orderPlatform)?.icon || "🛵"}
                    </span>
                    <div>
                      <span className="font-bold text-xs text-orange-950 dark:text-orange-200 block">
                        {ORDER_PLATFORMS.find((p) => p.id === orderPlatform)?.name[lang === "ar" ? "ar" : "en"]}
                      </span>
                      <span className="text-[10px] text-muted-foreground">
                        {lang === "ar" ? "طلب تطبيق خارجي" : "Third-Party Aggregator Order"}
                      </span>
                    </div>
                  </div>
                  {orderRefNumber ? (
                    <span className="px-2.5 py-1 rounded-xl bg-background font-mono font-black text-xs text-orange-600 border border-orange-500/30 shadow-xs">
                      #{orderRefNumber}
                    </span>
                  ) : (
                    <span className="text-[10px] text-muted-foreground italic">
                      {lang === "ar" ? "بدون رقم مرجع" : "No ref #"}
                    </span>
                  )}
                </div>
              )}

              {/* Payment Methods Tabs */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-bold uppercase text-muted-foreground">
                    {lang === "ar" ? "طريقة الدفع:" : "Payment Method:"}
                  </label>
                  {canManagePaymentMethods && (
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={handleResetDefaultPaymentMethods}
                        className="flex items-center gap-1 text-[11px] font-bold text-muted-foreground hover:text-foreground cursor-pointer"
                        title={lang === "ar" ? "استعادة طرق الدفع الافتراضية" : "Restore default methods"}
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>{lang === "ar" ? "استعادة الافتراضي" : "Reset"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={openAddPaymentModal}
                        className="flex items-center gap-1 text-[11px] font-bold text-primary hover:underline cursor-pointer"
                      >
                        <PlusCircle className="w-3.5 h-3.5" />
                        <span>{lang === "ar" ? "إضافة طريقة دفع جديدة" : "Add Payment Method"}</span>
                      </button>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-4 sm:grid-cols-4 gap-2">
                  {paymentMethods.map((pm) => {
                    const isSelected = paymentMethod === pm.id;
                    return (
                      <div key={pm.id} className="relative group">
                        <button
                          type="button"
                          onClick={() => {
                            setPaymentMethod(pm.id);
                            if (pm.id === "cash" && (!tenderAmount || tenderAmount < finalTotal)) {
                              setTenderAmount(finalTotal);
                            } else if (pm.id === "split") {
                              const half = Math.round(finalTotal / 2);
                              setSplitCashAmount(half);
                              setSplitCardAmount(finalTotal - half);
                            }
                          }}
                          className={`w-full h-full p-3 rounded-2xl border text-center transition-all flex flex-col items-center justify-center gap-1.5 cursor-pointer ${isSelected
                            ? `${pm.badgeClass} ring-2 ring-primary/40 font-black shadow-sm scale-102`
                            : "bg-card border-border/70 text-muted-foreground hover:bg-muted"
                            }`}
                        >
                          <span className="text-xl">{pm.icon}</span>
                          <span className="text-xs leading-tight truncate max-w-full font-bold">
                            {pick(pm.name.ar, pm.name.en)}
                          </span>
                          {pm.shortcut && (
                            <span className="text-[9px] opacity-60 font-mono font-bold">
                              {pm.shortcut}
                            </span>
                          )}
                        </button>
                        {canManagePaymentMethods && (
                          <div className="absolute top-1.5 end-1.5 flex items-center gap-1 opacity-80 group-hover:opacity-100 transition-opacity">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openEditPaymentModal(pm);
                              }}
                              title={lang === "ar" ? "تعديل طريقة الدفع" : "Edit Payment Method"}
                              className="w-6 h-6 rounded-lg bg-background/90 border border-border/70 text-muted-foreground hover:text-primary hover:border-primary flex items-center justify-center shadow-2xs cursor-pointer"
                            >
                              <Pencil className="w-3 h-3" />
                            </button>
                            {pm.id !== "cash" && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeletePaymentMethod(pm.id);
                                }}
                                title={lang === "ar" ? "حذف طريقة الدفع" : "Delete Payment Method"}
                                className="w-6 h-6 rounded-lg bg-background/90 border border-border/70 text-muted-foreground hover:text-destructive hover:border-destructive hover:bg-destructive/10 flex items-center justify-center shadow-2xs cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 1. Cash Calculator & Quick Bills */}
              {paymentMethod === "cash" && (
                <div className="space-y-3 p-3 rounded-2xl bg-muted/20 border border-border/70 animate-in fade-in duration-200">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex-1">
                      <label className="block text-[11px] font-bold text-muted-foreground mb-1">
                        {lang === "ar" ? "المبلغ المستلم من العميل:" : "Tendered Cash Amount:"}
                      </label>
                      <input
                        type="number"
                        value={tenderAmount || ""}
                        onChange={(e) => setTenderAmount(Number(e.target.value))}
                        className="w-full px-3 py-2 text-lg font-mono font-black rounded-xl border border-border/80 bg-background focus:border-primary focus:outline-none"
                      />
                    </div>

                    <div className="flex-1 text-end">
                      <label className="block text-[11px] font-bold text-muted-foreground mb-1">
                        {lang === "ar" ? "الباقي للعميل (Change):" : "Change to Return:"}
                      </label>
                      <span className="text-2xl font-mono font-black text-emerald-600 block leading-tight">
                        {money(Math.max(0, tenderAmount - finalTotal))}
                      </span>
                    </div>
                  </div>

                  {/* Quick Bill presets */}
                  <div className="flex items-center gap-1.5 flex-wrap pt-1">
                    <button
                      type="button"
                      onClick={() => setTenderAmount(finalTotal)}
                      className="px-2.5 py-1 text-xs font-bold rounded-lg bg-card border border-border/80 hover:bg-primary hover:text-primary-foreground transition-all cursor-pointer"
                    >
                      {lang === "ar" ? "المبلغ بالضبط" : "Exact"}
                    </button>
                    {[50, 100, 200, 500, 1000].map((bill) => (
                      <button
                        type="button"
                        key={bill}
                        onClick={() => setTenderAmount(bill)}
                        className="px-2.5 py-1 text-xs font-mono font-bold rounded-lg bg-card border border-border/80 hover:bg-muted transition-all cursor-pointer"
                      >
                        +{bill}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* 2. Split Payment Calculator (Cash + Card) */}
              {paymentMethod === "split" && (
                <div className="space-y-3 p-3 rounded-2xl bg-teal-500/10 border border-teal-500/30 animate-in fade-in duration-200">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-teal-900 dark:text-teal-200 flex items-center gap-1.5">
                      <Split className="w-4 h-4 text-teal-600" />
                      <span>{lang === "ar" ? "توزيع المبلغ مجزأ:" : "Split Payment Distribution:"}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const half = Math.round(finalTotal / 2);
                        setSplitCashAmount(half);
                        setSplitCardAmount(finalTotal - half);
                      }}
                      className="text-xs font-bold text-teal-700 underline cursor-pointer"
                    >
                      {lang === "ar" ? "تقسيم 50% كاش و 50% فيزا" : "50/50 Split"}
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="p-2.5 rounded-xl bg-background border border-border">
                      <label className="block text-[11px] font-bold text-muted-foreground mb-1">
                        💵 {lang === "ar" ? "المبلغ نقداً (كاش):" : "Cash Portion:"}
                      </label>
                      <input
                        type="number"
                        value={splitCashAmount || ""}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setSplitCashAmount(val);
                          setSplitCardAmount(Math.max(0, finalTotal - val));
                        }}
                        className="w-full px-2 py-1 text-base font-mono font-bold rounded-lg border border-border focus:border-teal-500 focus:outline-none"
                      />
                    </div>

                    <div className="p-2.5 rounded-xl bg-background border border-border">
                      <label className="block text-[11px] font-bold text-muted-foreground mb-1">
                        💳 {lang === "ar" ? "المبلغ بالبطاقة (فيزا):" : "Card Portion:"}
                      </label>
                      <input
                        type="number"
                        value={splitCardAmount || ""}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setSplitCardAmount(val);
                          setSplitCashAmount(Math.max(0, finalTotal - val));
                        }}
                        className="w-full px-2 py-1 text-base font-mono font-bold rounded-lg border border-border focus:border-teal-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs pt-1 border-t border-teal-500/20 font-bold">
                    <span>{lang === "ar" ? "المجموع الموزع:" : "Distributed Total:"}</span>
                    <span
                      className={`font-mono text-sm ${splitCashAmount + splitCardAmount === finalTotal
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-amber-600"
                        }`}
                    >
                      {money(splitCashAmount + splitCardAmount)} / {money(finalTotal)}
                    </span>
                  </div>
                </div>
              )}

              {/* 3. Waffarha Voucher Code */}
              {paymentMethod === "waffarha_voucher" && (
                <div className="p-3 rounded-2xl bg-red-500/10 border border-red-500/30 space-y-2 animate-in fade-in duration-200">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-red-900 dark:text-red-200 flex items-center gap-1.5">
                      <Tag className="w-4 h-4 text-red-600" />
                      <span>{lang === "ar" ? "رقم كود قسيمة وفرها (Waffarha Voucher):" : "Waffarha Voucher Code:"}</span>
                    </span>
                    <span className="text-[10px] text-muted-foreground">Waffarha.com</span>
                  </div>
                  <input
                    type="text"
                    value={orderRefNumber}
                    onChange={(e) => setOrderRefNumber(e.target.value)}
                    placeholder="WFR-78900"
                    className="w-full px-3 py-2 text-sm font-mono font-bold rounded-xl border border-red-500/40 bg-background text-start focus:outline-none"
                  />
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex justify-end gap-3 pt-3 border-t border-border/70">
                <button
                  type="button"
                  onClick={() => setShowPaymentModal(false)}
                  className="px-5 py-2.5 rounded-xl border border-border bg-card text-xs font-bold hover:bg-secondary cursor-pointer"
                >
                  {lang === "ar" ? "إلغاء" : "Cancel"}
                </button>
                <button
                  type="button"
                  disabled={isSubmittingOrder || (paymentMethod === "cash" && tenderAmount < finalTotal)}
                  onClick={handleCompletePayment}
                  className="px-8 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs uppercase shadow-lg disabled:opacity-40 transition-all flex items-center gap-2 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{lang === "ar" ? "تأكيد الدفع وطباعة الفاتورة" : "Confirm & Print Receipt"}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 3.5 ADD CUSTOM PAYMENT METHOD MODAL */}
      {/* ========================================================================= */}
      {showAddPaymentModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-card rounded-3xl border border-border/80 shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95">
            <div className="bg-primary text-primary-foreground p-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <PlusCircle className="w-5 h-5" />
                <h3 className="font-black text-sm">
                  {editingPaymentId
                    ? (lang === "ar" ? "تعديل طريقة الدفع" : "Edit POS Payment Method")
                    : (lang === "ar" ? "إضافة طريقة دفع جديدة لنقاط البيع" : "Add POS Payment Method")}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAddPaymentModal(false)}
                className="hover:opacity-80 p-1 text-primary-foreground cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="space-y-1">
                <label className="font-bold text-foreground block">
                  {lang === "ar" ? "اسم طريقة الدفع (عربي) *" : "Method Name (Arabic) *"}
                </label>
                <input
                  type="text"
                  value={newPaymentForm.nameAr}
                  onChange={(e) => setNewPaymentForm({ ...newPaymentForm, nameAr: e.target.value })}
                  placeholder={lang === "ar" ? "مثال: فودافون كاش، شيك بنكي، نقاط قطاف..." : "e.g. Vodafone Cash"}
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background font-bold focus:border-primary focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="font-bold text-foreground block">
                  {lang === "ar" ? "اسم طريقة الدفع (إنجليزي)" : "Method Name (English)"}
                </label>
                <input
                  type="text"
                  value={newPaymentForm.nameEn}
                  onChange={(e) => setNewPaymentForm({ ...newPaymentForm, nameEn: e.target.value })}
                  placeholder="e.g. Bank Cheque / Loyalty Points"
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background font-bold focus:border-primary focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-bold text-foreground block">
                  {lang === "ar" ? "اختيار الأيقونة المميزة:" : "Select Icon:"}
                </label>
                <div className="flex items-center gap-2 flex-wrap">
                  {["💵", "💳", "📱", "🎟️", "⚡", "🏢", "🛍️", "🔄", "🏦", "🎁", "⭐", "🏷️"].map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => setNewPaymentForm({ ...newPaymentForm, icon: emoji })}
                      className={`w-9 h-9 text-lg rounded-xl border flex items-center justify-center transition-all cursor-pointer ${newPaymentForm.icon === emoji
                        ? "bg-primary/20 border-primary ring-2 ring-primary/40 scale-110"
                        : "bg-muted/40 border-border hover:bg-muted"
                        }`}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <label className="font-bold text-foreground block">
                  {lang === "ar" ? "وصف أو ملاحظات التسوية:" : "Settlement Note:"}
                </label>
                <input
                  type="text"
                  value={newPaymentForm.descriptionAr}
                  onChange={(e) => setNewPaymentForm({ ...newPaymentForm, descriptionAr: e.target.value })}
                  placeholder={lang === "ar" ? "مثال: تسوية دورية كل أسبوع، حساب بنكي رقم..." : "e.g. Weekly settlement"}
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background text-muted-foreground focus:border-primary focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-between gap-2 pt-3 border-t border-border">
                <div>
                  {editingPaymentId && editingPaymentId !== "cash" && (
                    <button
                      type="button"
                      onClick={() => handleDeletePaymentMethod(editingPaymentId)}
                      className="px-3 py-2 rounded-xl border border-destructive/40 bg-destructive/10 text-destructive hover:bg-destructive/20 font-bold cursor-pointer flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{lang === "ar" ? "حذف" : "Delete"}</span>
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddPaymentModal(false);
                      setEditingPaymentId(null);
                    }}
                    className="px-4 py-2 rounded-xl border border-border text-muted-foreground hover:bg-muted font-bold cursor-pointer"
                  >
                    {lang === "ar" ? "إلغاء" : "Cancel"}
                  </button>
                  <button
                    type="button"
                    onClick={handleAddCustomPaymentMethod}
                    className="px-6 py-2 rounded-xl bg-primary text-primary-foreground font-black shadow-md hover:opacity-90 cursor-pointer flex items-center gap-1.5"
                  >
                    <PlusCircle className="w-4 h-4" />
                    <span>
                      {editingPaymentId
                        ? (lang === "ar" ? "حفظ التعديلات" : "Save Changes")
                        : (lang === "ar" ? "إضافة وحفظ الطريقة" : "Save Method")}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 4. 80MM THERMAL RECEIPT MODAL */}
      {/* ========================================================================= */}
      {showReceiptModal && lastCompletedOrder && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-card rounded-3xl border border-border/80 shadow-2xl w-full max-w-sm overflow-hidden flex flex-col max-h-[90vh]">
            <div className="bg-primary text-primary-foreground p-3.5 flex items-center justify-between print:hidden">
              <div className="flex items-center gap-2">
                <Printer className="w-4 h-4" />
                <h3 className="font-bold text-xs">
                  {lang === "ar" ? "معاينة الفاتورة الحرارية (80mm)" : "Thermal Receipt Preview"}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowReceiptModal(false)}
                className="hover:opacity-80 p-1"
              >
                ✕
              </button>
            </div>

            {/* Authentic 80mm Xprinter Receipt Content */}
            <div id="printable-receipt" className="flex-1 overflow-y-auto px-2 py-2.5 font-sans font-bold text-black bg-white select-text space-y-2 text-[11px] leading-snug">
              {/* Receipt Header */}
              {(() => {
                const matchedRcptDbBranch = dbBranches.find(
                  (b: any) =>
                    b.id === lastCompletedOrder.branch.id ||
                    b.code?.toLowerCase() === lastCompletedOrder.branch.id?.toLowerCase() ||
                    b.name?.ar?.trim() === lastCompletedOrder.branch.ar?.trim() ||
                    b.name?.en?.trim().toLowerCase() === lastCompletedOrder.branch.en?.trim().toLowerCase() ||
                    b.name_ar?.trim() === lastCompletedOrder.branch.ar?.trim()
                );
                const rcptBrand = resolveBranchReceiptBranding(
                  [
                    lastCompletedOrder.branch.id,
                    matchedRcptDbBranch?.id,
                    matchedRcptDbBranch?.code,
                    lastCompletedOrder.branch.ar,
                    matchedRcptDbBranch?.name?.ar,
                  ],
                  branchLogos,
                  branchBranding,
                  {
                    logoUrl: settings.logoUrl,
                    nameAr: settings.nameAr || "شركة وزير الحلو للحلويات والمواد الغذائية",
                    nameEn: settings.nameEn || "Wazeer El-Helw Pastry & Desserts",
                    branchSubtitle: pick(lastCompletedOrder.branch.ar, lastCompletedOrder.branch.en),
                    phone: lastCompletedOrder.branch.phone || settings.phone || "19062",
                    footerText: "",
                  }
                );
                return (
                  <div className="text-center space-y-1.5 border-b border-dashed border-zinc-400 pb-3">
                    {rcptBrand.logoUrl && (
                      <div className="flex justify-center mb-1">
                        <img
                          src={rcptBrand.logoUrl}
                          alt={rcptBrand.nameAr}
                          className="h-12 w-auto max-w-[160px] object-contain"
                        />
                      </div>
                    )}
                    <h2 className="text-base font-black tracking-tight font-sans">
                      {rcptBrand.nameAr}
                    </h2>
                    <p className="text-[11px] font-sans font-bold">
                      {rcptBrand.nameEn}
                    </p>
                    <p className="text-[10px]">
                      {rcptBrand.branchSubtitle}
                    </p>
                    <p className="text-[10px] font-mono">
                      Tel: {rcptBrand.phone}
                    </p>
                    <p className="text-[9px] text-zinc-700">
                      ب.ض: {settings.taxNumber || "492-810-332"} • س.ت: {settings.commercialRegister || "89412"}
                    </p>
                  </div>
                );
              })()}

              {/* Per-Branch Receipt / Queue Number Hero Box */}
              {lastCompletedOrder.receiptNumber != null && (
                <div className="text-center border-b border-dashed border-zinc-400 py-2">
                  <p className="text-[10px] font-bold text-zinc-700 mb-0.5">
                    {lang === "ar" ? "رقم الطلب" : "Order No."}
                  </p>
                  <div className="inline-block border-2 border-black rounded-lg px-5 py-1">
                    <span className="text-3xl font-black font-mono tracking-wider leading-none">
                      #{String(lastCompletedOrder.receiptNumber).padStart(2, "0")}
                    </span>
                  </div>
                </div>
              )}

              {/* Order Meta */}
              <div className="text-[10px] space-y-0.5 border-b border-dashed border-zinc-400 pb-2">
                <div className="flex justify-between">
                  <span>رقم الفاتورة:</span>
                  <span className="font-bold">{lastCompletedOrder.id}</span>
                </div>
                <div className="flex justify-between items-start">
                  <span>التاريخ والوقت:</span>
                  {(() => {
                    const dtStr = formatOrderDateTimeEnglish(lastCompletedOrder.date);
                    const [dPart, tPart] = dtStr.includes(",")
                      ? dtStr.split(",").map((s) => s.trim())
                      : [dtStr, ""];
                    return (
                      <div className="font-mono text-end" dir="ltr">
                        <span className="font-semibold block">{dPart}</span>
                        {tPart && <span className="text-zinc-600 text-[9px] block">{tPart}</span>}
                      </div>
                    );
                  })()}
                </div>
                <div className="flex justify-between">
                  <span>الكاشير:</span>
                  <span>{lastCompletedOrder.cashierName}</span>
                </div>
                <div className="flex justify-between">
                  <span>العميل:</span>
                  <span>{lastCompletedOrder.customer.name}</span>
                </div>
                <div className="flex justify-between">
                  <span>نوع الطلب:</span>
                  <span className="font-bold uppercase">{lastCompletedOrder.orderType}</span>
                </div>
                {lastCompletedOrder.orderPlatform && lastCompletedOrder.orderPlatform !== "direct" && (
                  <div className="border-t border-dashed border-zinc-400 pt-1 mt-1 space-y-0.5">
                    <div className="flex justify-between font-bold">
                      <span>منصة الطلب:</span>
                      <span className="text-black">{lastCompletedOrder.orderPlatformName || lastCompletedOrder.orderPlatform}</span>
                    </div>
                    {lastCompletedOrder.orderRefNumber && (
                      <div className="flex justify-between font-black bg-zinc-200 px-1.5 py-0.5 rounded text-black text-xs">
                        <span>مرجع الطلب (Ref #):</span>
                        <span className="font-mono">{lastCompletedOrder.orderRefNumber}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Items Table */}
              <div className="space-y-1.5 border-b border-dashed border-zinc-400 pb-3">
                <div className="flex items-center justify-between text-[9.5px] font-bold border-b border-zinc-300 pb-1 gap-1">
                  <span className="flex-1 min-w-0 text-start">الصنف</span>
                  <span className="w-8 text-center shrink-0">الكمية</span>
                  <span className="w-11 text-center shrink-0">الضريبة</span>
                  <span className="w-14 text-end shrink-0">الإجمالي</span>
                </div>

                {lastCompletedOrder.items.map((item) => {
                  const lineTotal = item.quantity * item.unitPrice;
                  const rowTax =
                    lastCompletedOrder.vat > 0 && lastCompletedOrder.subtotal > 0
                      ? (lineTotal / lastCompletedOrder.subtotal) * lastCompletedOrder.vat
                      : 0;
                  const words = String(pick(item.product.name.ar, item.product.name.en) || "")
                    .trim()
                    .split(/\s+/)
                    .filter(Boolean);
                  const nameLines: string[] = [];
                  for (let i = 0; i < words.length; i += 2) {
                    nameLines.push(words.slice(i, i + 2).join(" "));
                  }
                  return (
                    <div key={item.id} className="flex items-start justify-between text-[9.5px] gap-1">
                      <span className="flex-1 min-w-0 text-start pe-1 font-sans font-bold leading-tight whitespace-normal break-words">
                        {nameLines.map((line, idx) => (
                          <span key={idx} className="block">
                            {line}
                          </span>
                        ))}
                      </span>
                      <span className="w-8 text-center font-mono shrink-0 tabular-nums">
                        {item.quantity}
                      </span>
                      <span className="w-11 text-center font-mono shrink-0 tabular-nums">
                        {rowTax.toFixed(2)}
                      </span>
                      <span className="w-14 text-end font-bold font-mono shrink-0 tabular-nums">
                        {lineTotal.toFixed(2)}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Totals Breakdown */}
              <div className="space-y-1 text-[11px] border-b border-dashed border-zinc-400 pb-3">
                <div className="flex justify-between">
                  <span>المجموع الفرعي:</span>
                  <span>{lastCompletedOrder.subtotal.toFixed(2)} ج.م</span>
                </div>
                {lastCompletedOrder.discount > 0 && (
                  <div className="flex justify-between font-bold">
                    <span>الخصم:</span>
                    <span>-{lastCompletedOrder.discount.toFixed(2)} ج.م</span>
                  </div>
                )}
                {lastCompletedOrder.vat > 0 && (
                  <div className="flex justify-between">
                    <span>ضريبة القيمة المضافة (14%):</span>
                    <span>+{lastCompletedOrder.vat.toFixed(2)} ج.م</span>
                  </div>
                )}
                {lastCompletedOrder.deliveryFee > 0 && (
                  <div className="flex justify-between">
                    <span>خدمة التوصيل:</span>
                    <span>+{lastCompletedOrder.deliveryFee.toFixed(2)} ج.م</span>
                  </div>
                )}
                <div className="flex justify-between text-sm font-black pt-1 border-t border-zinc-400">
                  <span>الصافي الإجمالي:</span>
                  <span>{lastCompletedOrder.total.toFixed(2)} ج.م</span>
                </div>
              </div>

              {/* Payment Details */}
              <div className="text-[10px] space-y-0.5 border-b border-dashed border-zinc-400 pb-2">
                <div className="flex justify-between">
                  <span>طريقة الدفع:</span>
                  <span className="font-bold uppercase">
                    {lastCompletedOrder.paymentMethodLabel || lastCompletedOrder.paymentMethod}
                  </span>
                </div>
                {lastCompletedOrder.splitBreakdown && (
                  <div className="bg-zinc-100 p-1.5 rounded space-y-0.5 my-1 text-[9px] font-sans font-bold">
                    <div className="flex justify-between">
                      <span>💵 نقداً (كاش):</span>
                      <span className="font-mono">{lastCompletedOrder.splitBreakdown.cash.toFixed(2)} ج.م</span>
                    </div>
                    <div className="flex justify-between">
                      <span>💳 بطاقة / فيزا:</span>
                      <span className="font-mono">{lastCompletedOrder.splitBreakdown.card.toFixed(2)} ج.م</span>
                    </div>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>المدفوع:</span>
                  <span>{lastCompletedOrder.tendered.toFixed(2)} ج.م</span>
                </div>
                <div className="flex justify-between font-bold">
                  <span>المتبقي:</span>
                  <span>{lastCompletedOrder.change.toFixed(2)} ج.م</span>
                </div>
              </div>

              {/* ZATCA / ETA Real Scannable QR Code & Footer */}
              <div className="text-center pt-2 space-y-2">
                <div className="flex justify-center">
                  <div className="p-2 border border-zinc-400 rounded-xl inline-block bg-white shadow-2xs">
                    <RealQrCode
                      value={(() => {
                        const matchedQrBranch = dbBranches.find(
                          (b: any) =>
                            b.id === lastCompletedOrder.branch.id ||
                            b.code?.toLowerCase() === lastCompletedOrder.branch.id?.toLowerCase() ||
                            b.name?.ar?.trim() === lastCompletedOrder.branch.ar?.trim() ||
                            b.name?.en?.trim().toLowerCase() === lastCompletedOrder.branch.en?.trim().toLowerCase() ||
                            b.name_ar?.trim() === lastCompletedOrder.branch.ar?.trim()
                        );
                        const qrBrand = resolveBranchReceiptBranding(
                          [
                            lastCompletedOrder.branch.id,
                            matchedQrBranch?.id,
                            matchedQrBranch?.code,
                            lastCompletedOrder.branch.ar,
                            matchedQrBranch?.name?.ar,
                          ],
                          branchLogos,
                          branchBranding,
                          {
                            nameAr: settings.nameAr || "شركة وزير الحلو للحلويات والمواد الغذائية",
                            branchSubtitle: lastCompletedOrder.branch.ar,
                          }
                        );
                        return `مصلحة الضرائب المصرية | الفاتورة الإلكترونية\nالمورد: ${qrBrand.nameAr}\nرقم التسجيل: 492-810-332\nفاتورة: ${lastCompletedOrder.id}\nالتاريخ: ${lastCompletedOrder.date}\nالإجمالي: ${lastCompletedOrder.total.toFixed(2)} ج.م\nالضريبة: ${lastCompletedOrder.vat.toFixed(2)} ج.م\nالفرع: ${qrBrand.branchSubtitle}`;
                      })()}
                      size={110}
                      level="M"
                      bordered={false}
                      title={`فاتورة ضريبية إلكترونية معتمدة ${lastCompletedOrder.id}`}
                    />
                  </div>
                </div>
                <div className="space-y-0.5">
                  {(() => {
                    const matchedRcptDbBranch = dbBranches.find(
                      (b: any) =>
                        b.id === lastCompletedOrder.branch.id ||
                        b.code?.toLowerCase() === lastCompletedOrder.branch.id?.toLowerCase() ||
                        b.name?.ar?.trim() === lastCompletedOrder.branch.ar?.trim() ||
                        b.name?.en?.trim().toLowerCase() === lastCompletedOrder.branch.en?.trim().toLowerCase() ||
                        b.name_ar?.trim() === lastCompletedOrder.branch.ar?.trim()
                    );
                    const ftBrand = resolveBranchReceiptBranding(
                      [
                        lastCompletedOrder.branch.id,
                        matchedRcptDbBranch?.id,
                        matchedRcptDbBranch?.code,
                        lastCompletedOrder.branch.ar,
                        matchedRcptDbBranch?.name?.ar,
                      ],
                      branchLogos,
                      branchBranding,
                      {
                        nameAr: settings.nameAr || "وزير الحلو",
                        phone: lastCompletedOrder.branch.phone || settings.phone || "19062",
                        footerText: "",
                      }
                    );
                    const effectiveFooter =
                      ftBrand.footerText ||
                      `شكراً لزيارتكم ${ftBrand.nameAr || "وزير الحلو"}!`;
                    const footerAlreadyHasHotline =
                      effectiveFooter.includes("خدمة العملاء") ||
                      (ftBrand.phone && effectiveFooter.includes(ftBrand.phone));
                    return (
                      <>
                        <p className="text-[10px] font-sans font-black whitespace-pre-line leading-snug">
                          {effectiveFooter}
                        </p>
                        {!footerAlreadyHasHotline && (
                          <p className="text-[10px] font-sans font-bold">
                            خدمة العملاء: {ftBrand.phone} • الخط الساخن
                          </p>
                        )}
                      </>
                    );
                  })()}
                  <p className="text-[9px] text-zinc-600 font-mono">
                    *** فاتورة ضريبية إلكترونية معتمدة (ETA E-Receipt) ***
                  </p>
                  <p className="text-[8px] text-zinc-400 font-mono">
                    امسح الرمز للتحقق من صحة الفاتورة الضريبية
                  </p>
                </div>
              </div>
            </div>

            {/* Receipt Modal Footer Actions */}
            <div className="p-3 bg-muted/30 border-t border-border/70 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  window.print();
                }}
                className="flex-1 py-2 rounded-xl bg-primary text-primary-foreground font-black text-xs flex items-center justify-center gap-1.5 shadow-sm hover:opacity-95"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>{lang === "ar" ? "طباعة الإيصال" : "Print Receipt"}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowReceiptModal(false);
                  searchInputRef.current?.focus();
                }}
                className="flex-1 py-2 rounded-xl bg-emerald-600 text-white font-black text-xs flex items-center justify-center gap-1.5 shadow-sm hover:opacity-95"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{lang === "ar" ? "طلب جديد" : "New Order"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 5. PARKED / HELD ORDERS MODAL */}
      {/* ========================================================================= */}
      {showHeldModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-card rounded-3xl border border-border/80 shadow-2xl w-full max-w-md overflow-hidden">
            <div className="bg-primary text-primary-foreground p-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Pause className="w-4 h-4" />
                <h3 className="font-bold text-sm">
                  {lang === "ar" ? "الفواتير المعلقة" : "Parked Orders"} ({visibleHeldOrders.length})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowHeldModal(false)}
                className="hover:opacity-80 p-1"
              >
                ✕
              </button>
            </div>

            <div className="p-4 max-h-96 overflow-y-auto space-y-2">
              {visibleHeldOrders.map((held) => (
                <div
                  key={held.id}
                  className="p-3 rounded-2xl border border-border/80 bg-muted/20 hover:bg-muted/40 transition-colors flex items-center justify-between gap-3"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-black text-xs text-foreground">
                        {held.orderNumber} • {held.customerName}
                      </span>
                      {held.orderPlatform && held.orderPlatform !== "direct" && (
                        <span className="px-1.5 py-0.2 rounded text-[10px] font-black bg-orange-500/15 text-orange-700 dark:text-orange-300 border border-orange-500/30">
                          {ORDER_PLATFORMS.find((p) => p.id === held.orderPlatform)?.icon}{" "}
                          {ORDER_PLATFORMS.find((p) => p.id === held.orderPlatform)?.name[lang === "ar" ? "ar" : "en"]}
                          {held.orderRefNumber && ` #${held.orderRefNumber}`}
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] text-muted-foreground block font-mono">
                      {held.timestamp} • {held.items.length} {lang === "ar" ? "أصناف" : "items"}
                    </span>
                    <span className="text-xs font-black text-primary font-mono block">
                      {money(held.subtotal)}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleResumeHeldTicket(held)}
                      className="px-3 py-1.5 rounded-xl bg-primary text-primary-foreground font-black text-xs hover:opacity-95"
                    >
                      {lang === "ar" ? "استئناف" : "Resume"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setHeldOrders((prev) => prev.filter((h) => h.id !== held.id))}
                      className="p-1.5 text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}

              {visibleHeldOrders.length === 0 && (
                <div className="text-center py-8 text-muted-foreground text-xs font-bold">
                  {lang === "ar"
                    ? isCashierRole
                      ? "لا توجد فواتير معلقة خاصة بك حالياً"
                      : "لا توجد فواتير معلقة حالياً"
                    : isCashierRole
                      ? "No parked tickets for your shift"
                      : "No parked tickets found"}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 6. SHIFT & CASH DRAWER SUMMARY MODAL (WITH MULTI-USER COMPARISON) */}
      {/* ========================================================================= */}
      {showShiftModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-card rounded-3xl border border-border/80 shadow-2xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]">
            <div className="bg-primary text-primary-foreground p-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Clock className="w-5 h-5" />
                <div>
                  <h3 className="font-bold text-sm leading-tight">
                    {lang === "ar" ? "تقرير الوردية وحركة الصندوق النقدي" : "Shift & Cash Drawer Summary"}
                  </h3>
                  <p className="text-[11px] opacity-80">
                    📍 {pick(selectedBranch.ar, selectedBranch.en)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowShiftModal(false)}
                className="hover:opacity-80 p-1 text-primary-foreground"
              >
                ✕
              </button>
            </div>

            {/* Modal Tabs: My Shift vs All Branch Cashiers
                Hidden for plain cashiers — they only see their own shift */}
            {!isCashierRole && (
              <div className="p-3 bg-muted/20 border-b border-border/70 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShiftModalTab("my_shift")}
                  className={`flex-1 py-1.5 text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1.5 ${shiftModalTab === "my_shift"
                    ? "bg-primary text-primary-foreground font-black shadow-xs"
                    : "bg-card border border-border/70 text-muted-foreground hover:bg-muted"
                    }`}
                >
                  <span>{activeCashier.avatar}</span>
                  <span>{lang === "ar" ? `ورديتي (${pick(activeCashier.name.ar, activeCashier.name.en)})` : `My Shift (${pick(activeCashier.name.ar, activeCashier.name.en)})`}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShiftModalTab("all_cashiers")}
                  className={`flex-1 py-1.5 text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1.5 ${shiftModalTab === "all_cashiers"
                    ? "bg-primary text-primary-foreground font-black shadow-xs"
                    : "bg-card border border-border/70 text-muted-foreground hover:bg-muted"
                    }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>{lang === "ar" ? "كاشيرات الفرع" : "All Branch Cashiers"}</span>
                </button>
              </div>
            )}

            {/* Tab 1: Current Active User Shift */}
            {shiftModalTab === "my_shift" && (
              <div className="p-5 space-y-4 overflow-y-auto">
                {/* Cashier Profile Header */}
                <div className="p-3 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span className="text-2xl p-1 bg-card rounded-xl border border-border/60">{activeCashier.avatar}</span>
                    <div>
                      <h4 className="text-xs font-black text-foreground">
                        {pick(activeCashier.name.ar, activeCashier.name.en)}
                      </h4>
                      <span className="text-[10px] text-muted-foreground">
                        {pick(activeCashier.roleLabel.ar, activeCashier.roleLabel.en)} • كود {activeCashier.code}
                      </span>
                    </div>
                  </div>
                  {currentReconciliation?.isClosed ? (
                    <span className="px-2.5 py-1 rounded-full bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-500/30 text-[10px] font-black flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3 text-blue-600" />
                      {lang === "ar" ? "وردية مغلقة ومطابقة" : "Shift Closed & Audited"}
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-[10px] font-bold">
                      {lang === "ar" ? "وردية نشطة" : "Active Shift"}
                    </span>
                  )}
                </div>

                {/* Shift ID & Time */}
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-2xl bg-muted/30 border border-border/70">
                    <span className="text-muted-foreground block text-[10px]">
                      {lang === "ar" ? "رقم الوردية:" : "Shift ID:"}
                    </span>
                    <span
                      className="font-black font-mono text-xs tracking-tight"
                      title={activeShift.shiftNumber}
                    >
                      {formatShortShiftId(activeShift.shiftNumber)}
                    </span>
                  </div>
                  <div className="p-3 rounded-2xl bg-muted/30 border border-border/70">
                    <span className="text-muted-foreground block text-[10px]">
                      {currentReconciliation?.isClosed
                        ? (lang === "ar" ? "وقت الإغلاق:" : "Closed At:")
                        : (lang === "ar" ? "وقت البداية:" : "Started At:")}
                    </span>
                    <span className="font-black font-mono">
                      {currentReconciliation?.isClosed ? currentReconciliation.closedAt : activeShift.openedAt}
                    </span>
                  </div>
                </div>

                {/* ========================================================================= */}
                {/* A. BEFORE CLOSING SHIFT: 2-STEP BLIND CLOSE (1: ENTER -> 2: VARIANCE -> CONFIRM) */}
                {/* ========================================================================= */}
                {!currentReconciliation?.isClosed ? (
                  shiftCloseStep === "input" ? (
                    <div className="space-y-4">
                      {/* Opening Cash Float Editor */}
                      <div className="p-3 rounded-2xl bg-muted/30 border border-border/70 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex-1 min-w-0">
                            <span className="text-[10px] font-bold text-muted-foreground block">
                              {lang === "ar" ? "عهدة بداية الوردية (الافتتاحي):" : "Opening Cash Float:"}
                            </span>
                            <span className="text-xs font-mono font-black text-foreground">
                              {money(activeShift.openingCash)}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={openingCashInput}
                              onChange={(e) => setOpeningCashInput(e.target.value)}
                              placeholder="0.00"
                              className="w-24 px-2 py-1 text-xs font-mono font-bold rounded-lg border border-border bg-card text-foreground text-center"
                            />
                            <button
                              type="button"
                              onClick={handleUpdateOpeningCash}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                            >
                              {lang === "ar" ? "حفظ" : "Save"}
                            </button>
                          </div>
                        </div>
                        {activeShift.openingCash > 0 && (
                          <div
                            className={`text-[10px] font-bold px-2.5 py-1 rounded-lg flex items-center gap-1.5 ${activeShift.openingApprovalStatus === "approved"
                              ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30"
                              : "bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30"
                              }`}
                          >
                            {activeShift.openingApprovalStatus === "approved"
                              ? (lang === "ar" ? "✅ تم قبول واعتماد الرصيد الافتتاحي من مدير الفرع" : "✅ Opening cash accepted by Branch Manager")
                              : (lang === "ar" ? "⏳ بانتظار قبول واعتماد مدير الفرع للرصيد الافتتاحي" : "⏳ Pending Branch Manager acceptance of opening cash")}
                          </div>
                        )}
                      </div>

                      {/* Input: Write down Cash on Hand */}
                      <div className="p-4 rounded-2xl bg-card border-2 border-primary/20 shadow-xs space-y-3">
                        <div>
                          <label className="block text-xs font-black text-foreground mb-1.5 flex items-center justify-between">
                            <span className="flex items-center gap-1.5">
                              <Banknote className="w-4 h-4 text-emerald-600" />
                              {lang === "ar" ? "إدخال الرصيد الفعلي في الدرج *" : "Actual Cash in Drawer *"}
                            </span>
                            <span className="text-[10px] text-muted-foreground font-normal">
                              {lang === "ar" ? "النقدية الفعلية" : "Actual Count"}
                            </span>
                          </label>

                          <div className="relative">
                            <input
                              type="number"
                              step="any"
                              min="0"
                              value={countedCashInput}
                              onChange={(e) => setCountedCashInput(e.target.value)}
                              placeholder="0.00"
                              className="w-full text-2xl font-mono font-black py-3 ps-4 pe-20 rounded-xl bg-muted/20 border-2 border-primary/40 focus:border-primary focus:ring-4 focus:ring-primary/10 transition-all text-foreground text-start"
                              autoFocus
                            />
                            <span className="absolute end-4 top-1/2 -translate-y-1/2 text-xs font-black text-muted-foreground font-mono">
                              {currencySymbol}
                            </span>
                          </div>
                        </div>

                        {/* Quick Denominations Helper */}
                        <div>
                          <span className="text-[10px] text-muted-foreground block mb-1 font-bold">
                            {lang === "ar" ? "إضافة سريعة للفئات النقدية بالدرج:" : "Quick Denominations:"}
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {[50, 100, 200, 500, 1000].map((val) => (
                              <button
                                key={val}
                                type="button"
                                onClick={() => {
                                  const current = Number(countedCashInput) || 0;
                                  setCountedCashInput(String(current + val));
                                }}
                                className="px-2.5 py-1 rounded-xl bg-muted/40 hover:bg-primary/10 hover:border-primary/40 border border-border/80 text-[11px] font-mono font-bold transition-all cursor-pointer"
                              >
                                +{val}
                              </button>
                            ))}
                            <button
                              type="button"
                              onClick={() => setCountedCashInput("")}
                              className="px-2.5 py-1 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-500/20 text-[10px] font-bold transition-all cursor-pointer ms-auto"
                            >
                              {lang === "ar" ? "مسح" : "Clear"}
                            </button>
                          </div>
                        </div>

                        {/* Cashier Notes Input */}
                        <div>
                          <label className="block text-[11px] font-bold text-muted-foreground mb-1">
                            {lang === "ar" ? "ملاحظات (اختياري):" : "Notes (Optional):"}
                          </label>
                          <input
                            type="text"
                            value={countedCashNotes}
                            onChange={(e) => setCountedCashNotes(e.target.value)}
                            placeholder={
                              lang === "ar"
                                ? "مثال: تم إيداع فكة من الخزينة، وجود عملات تالفة..."
                                : "e.g. Added change float from safe, damaged notes..."
                            }
                            className="w-full text-xs py-2 px-3 rounded-xl bg-muted/20 border border-border/80 focus:border-primary focus:ring-2 focus:ring-primary/10 text-foreground"
                          />
                        </div>
                      </div>

                      {/* Step 1 Action: Proceed to Variance Check */}
                      <div className="flex gap-2 pt-2">
                        <button
                          type="button"
                          onClick={() => {
                            const rawVal = countedCashInput.trim();
                            if (!rawVal || isNaN(Number(rawVal)) || Number(rawVal) < 0) {
                              toast.error(
                                lang === "ar"
                                  ? "يرجى إدخال الرصيد الفعلي في الدرج (0 أو أكثر)"
                                  : "Please enter actual cash in drawer (0 or more)"
                              );
                              return;
                            }
                            setShiftCloseStep("review");
                          }}
                          className="flex-1 py-3 px-4 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground font-black text-xs shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>{lang === "ar" ? "عرض الفرق وتأكيد الإغلاق" : "View Variance & Continue"}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setShowShiftModal(false)}
                          className="px-4 py-3 rounded-xl border border-border/70 bg-card text-muted-foreground hover:text-foreground hover:bg-muted font-bold text-xs transition-all cursor-pointer"
                        >
                          {lang === "ar" ? "إلغاء" : "Cancel"}
                        </button>
                      </div>
                    </div>
                  ) : (
                    /* Step 2: Show ONLY Entered Amount & Variance (الفرق فقط) before Confirm Close */
                    (() => {
                      const actualCash = Number(countedCashInput) || 0;
                      const expectedCash = activeShift.openingCash + activeShift.cashSales;
                      const variance = Math.round((actualCash - expectedCash) * 100) / 100;
                      const isZero = variance === 0;
                      const isSurplus = variance > 0;
                      return (
                        <div className="space-y-4">
                          <div className="p-3 rounded-2xl bg-sky-500/10 border border-sky-500/30 text-sky-800 dark:text-sky-200 text-xs font-bold flex items-center gap-2">
                            <span>ℹ️</span>
                            <span>
                              {lang === "ar"
                                ? "بعد إدخال الرصيد الفعلي، يظهر النظام الفرق فقط قبل تأكيد الإغلاق"
                                : "After entering actual cash, only the variance is shown before confirming close"}
                            </span>
                          </div>

                          <div className="p-4 rounded-2xl bg-card border-2 border-border/80 space-y-3">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-bold text-muted-foreground">
                                {lang === "ar" ? "المبلغ المدخل:" : "Entered Amount:"}
                              </span>
                              <span className="font-mono text-base font-black text-foreground">
                                {money(actualCash)}
                              </span>
                            </div>

                            <div
                              className={`p-3 rounded-xl flex items-center justify-between border ${isZero
                                ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-700 dark:text-emerald-300"
                                : isSurplus
                                  ? "bg-amber-500/15 border-amber-500/30 text-amber-700 dark:text-amber-300"
                                  : "bg-rose-500/15 border-rose-500/30 text-rose-700 dark:text-rose-300"
                                }`}
                            >
                              <span className="font-black text-xs">
                                {lang === "ar" ? "الفرق:" : "Variance:"}
                              </span>
                              <span className="font-mono text-lg font-black">
                                {isZero ? "0.00" : isSurplus ? `+${money(variance)}` : `-${money(Math.abs(variance))}`}
                              </span>
                            </div>
                          </div>

                          {shiftCloseStep === "confirm" ? (
                            <div className="p-4 rounded-2xl bg-rose-500/10 border-2 border-rose-500/40 space-y-3">
                              <div className="flex items-start gap-2.5">
                                <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                                <div>
                                  <div className="text-xs font-black text-rose-700 dark:text-rose-300">
                                    {lang === "ar"
                                      ? "هل أنت متأكد من إغلاق الوردية نهائياً؟"
                                      : "Are you sure you want to permanently close this shift?"}
                                  </div>
                                  <div className="text-[11px] text-muted-foreground mt-0.5">
                                    {lang === "ar"
                                      ? "لا يمكن التراجع بعد تأكيد الإغلاق وإرسال الجرد لمدير الفرع."
                                      : "This action cannot be undone once submitted to the branch manager."}
                                  </div>
                                </div>
                              </div>
                              <div className="flex gap-2">
                                <button
                                  type="button"
                                  disabled={isSubmittingShiftClose}
                                  onClick={async () => {
                                    await handleConfirmShiftClose();
                                    setShiftCloseStep("input");
                                  }}
                                  className="flex-1 py-3 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black text-xs shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                                >
                                  <CheckCircle2 className="w-4 h-4" />
                                  <span>
                                    {isSubmittingShiftClose
                                      ? (lang === "ar" ? "جاري إغلاق الوردية..." : "Closing Shift...")
                                      : (lang === "ar" ? "نعم، تأكيد إغلاق الوردية" : "Yes, Close Shift")}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  disabled={isSubmittingShiftClose}
                                  onClick={() => setShiftCloseStep("review")}
                                  className="px-4 py-3 rounded-xl border border-border/70 bg-card text-muted-foreground hover:text-foreground hover:bg-muted font-bold text-xs transition-all cursor-pointer"
                                >
                                  {lang === "ar" ? "تراجع" : "Cancel"}
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex gap-2 pt-1">
                              <button
                                type="button"
                                disabled={isSubmittingShiftClose}
                                onClick={() => setShiftCloseStep("confirm")}
                                className="flex-1 py-3 px-4 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground font-black text-xs shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                              >
                                <CheckCircle2 className="w-4 h-4" />
                                <span>{lang === "ar" ? "تأكيد الإغلاق" : "Confirm Close"}</span>
                              </button>

                              <button
                                type="button"
                                disabled={isSubmittingShiftClose}
                                onClick={() => setShiftCloseStep("input")}
                                className="px-4 py-3 rounded-xl border border-border/70 bg-card text-muted-foreground hover:text-foreground hover:bg-muted font-bold text-xs transition-all cursor-pointer"
                              >
                                {lang === "ar" ? "تعديل المبلغ" : "Edit"}
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })()
                  )
                ) : (
                  /* ========================================================================= */
                  /* B. AFTER CLOSING SHIFT: REVEAL DETAILS, AUDIT VARIANCE & ADMIN NOTIFIED */
                  /* ========================================================================= */
                  <div className="space-y-4">
                    {/* Discrepancy Status Card (Ups & Downs check) */}
                    {currentReconciliation.status === "shortage" && (
                      <div className="p-4 rounded-2xl bg-rose-500/15 border-2 border-rose-500/40 text-rose-800 dark:text-rose-200 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="flex items-center gap-1.5 font-black text-xs text-rose-700 dark:text-rose-300">
                            <TrendingDown className="w-4 h-4 text-rose-600" />
                            {lang === "ar" ? "يوجد عجز نقدي بالصندوق (Down):" : "Cash Drawer Deficit (Shortage):"}
                          </span>
                          <span className="font-mono text-base font-black text-rose-600 dark:text-rose-400">
                            -{money(Math.abs(currentReconciliation.variance))}
                          </span>
                        </div>
                        <p className="text-[11px] text-rose-700/90 dark:text-rose-300/90 leading-relaxed">
                          {lang === "ar"
                            ? "🚨 تم رصد عجز نقدي! تم إرسال إشعار فوري لمدير النظام (م. حافظ رحيم) وتوثيق الواقعة في سجل العمليات الحساسة (Audit Log)."
                            : "🚨 Cash deficit detected! Immediate notification dispatched to System Admin (Hafez Rahim) & logged in Audit Trail."}
                        </p>
                      </div>
                    )}

                    {currentReconciliation.status === "surplus" && (
                      <div className="p-4 rounded-2xl bg-amber-500/15 border-2 border-amber-500/40 text-amber-800 dark:text-amber-200 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="flex items-center gap-1.5 font-black text-xs text-amber-700 dark:text-amber-300">
                            <TrendingUp className="w-4 h-4 text-amber-600" />
                            {lang === "ar" ? "توجد زيادة نقدية بالصندوق (Up):" : "Cash Drawer Surplus (Over):"}
                          </span>
                          <span className="font-mono text-base font-black text-amber-600 dark:text-amber-400">
                            +{money(currentReconciliation.variance)}
                          </span>
                        </div>
                        <p className="text-[11px] text-amber-700/90 dark:text-amber-300/90 leading-relaxed">
                          {lang === "ar"
                            ? "⚠️ تم رصد زيادة بالصندوق وتوريدها، وتم إرسال إشعار فوري لمدير النظام (م. حافظ رحيم) للتدقيق المالي."
                            : "⚠️ Cash surplus recorded and remitted. Direct notification dispatched to System Admin for financial audit."}
                        </p>
                      </div>
                    )}

                    {currentReconciliation.status === "balanced" && (
                      <div className="p-4 rounded-2xl bg-emerald-500/15 border-2 border-emerald-500/40 text-emerald-800 dark:text-emerald-200 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="flex items-center gap-1.5 font-black text-xs text-emerald-700 dark:text-emerald-300">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                            {lang === "ar" ? "الصندوق مطابق تماماً (Zero Variance):" : "Drawer Perfectly Balanced:"}
                          </span>
                          <span className="font-mono text-base font-black text-emerald-600 dark:text-emerald-400">
                            0.00 {currencySymbol}
                          </span>
                        </div>
                        <p className="text-[11px] text-emerald-700/90 dark:text-emerald-300/90 leading-relaxed">
                          {lang === "ar"
                            ? "✅ لا يوجد أي عجز أو زيادة. تم إغلاق الوردية بنجاح واعتماد المطابقة وإخطار مدير النظام."
                            : "✅ No shortage or surplus detected. Shift closed and audited report dispatched to System Admin."}
                        </p>
                      </div>
                    )}

                    {/* Reconciliation Comparison Table */}
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="p-3 rounded-2xl bg-muted/30 border border-border/70">
                        <span className="text-[10px] text-muted-foreground block">
                          {lang === "ar" ? "النقدية المتوقعة سيستمياً:" : "Expected Cash in Drawer:"}
                        </span>
                        <span className="font-mono font-black text-sm text-foreground">
                          {money(currentReconciliation.expectedCash)}
                        </span>
                      </div>
                      <div className="p-3 rounded-2xl bg-muted/30 border border-border/70">
                        <span className="text-[10px] text-muted-foreground block">
                          {lang === "ar" ? "النقدية الفعلية المحصية:" : "Counted Cash on Hand:"}
                        </span>
                        <span className="font-mono font-black text-sm text-foreground">
                          {money(currentReconciliation.actualCash)}
                        </span>
                      </div>
                    </div>

                    {currentReconciliation.notes && (
                      <div className="p-2.5 rounded-xl bg-card border border-border/70 text-[11px] text-muted-foreground">
                        <span className="font-bold text-foreground me-1">
                          {lang === "ar" ? "ملاحظات الكاشير:" : "Cashier Notes:"}
                        </span>
                        {currentReconciliation.notes}
                      </div>
                    )}

                    {/* Detailed Breakdown (Revealed after shift closing) */}
                    <div className="space-y-2 text-xs pt-1">
                      <div className="text-[11px] font-black text-muted-foreground">
                        {lang === "ar" ? "تفاصيل مبيعات وحركة الصندوق بعد الإغلاق:" : "Post-Closing Sales & Drawer Breakdown:"}
                      </div>
                      <div className="flex justify-between p-2 rounded-xl bg-card border border-border/70">
                        <span>{lang === "ar" ? "عهدة بداية الوردية (الافتتاحي):" : "Opening Cash Balance:"}</span>
                        <span className="font-black font-mono">{money(currentReconciliation.snapshot.openingCash)}</span>
                      </div>
                      <div className="flex justify-between p-2 rounded-xl bg-card border border-border/70">
                        <span>{lang === "ar" ? "مبيعات نقدية (Cash):" : "Cash Sales:"}</span>
                        <span className="font-black font-mono text-emerald-600">{money(currentReconciliation.snapshot.cashSales)}</span>
                      </div>
                      <div className="flex justify-between p-2 rounded-xl bg-card border border-border/70">
                        <span>{lang === "ar" ? "مبيعات شبكة وفيزا (Card):" : "Card POS Sales:"}</span>
                        <span className="font-black font-mono text-blue-600">{money(currentReconciliation.snapshot.cardSales)}</span>
                      </div>
                      <div className="flex justify-between p-2 rounded-xl bg-card border border-border/70">
                        <span>{lang === "ar" ? "محافظ إلكترونية (Wallets):" : "Digital Wallets:"}</span>
                        <span className="font-black font-mono text-purple-600">{money(currentReconciliation.snapshot.walletSales)}</span>
                      </div>
                      <div className="flex justify-between p-3 rounded-2xl bg-primary/10 border border-primary/30 font-black text-primary">
                        <span>{lang === "ar" ? "إجمالي مبيعات ورديتي:" : "My Total Shift Sales:"}</span>
                        <span className="font-mono text-sm">
                          {money(currentReconciliation.snapshot.totalSales)} ({currentReconciliation.snapshot.ordersCount} {lang === "ar" ? "طلب" : "orders"})
                        </span>
                      </div>
                    </div>

                    {/* Direct Admin Notification Confirmation Badge */}
                    <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold flex items-center gap-2">
                      <Bell className="w-4 h-4 shrink-0 text-emerald-600" />
                      <span>
                        {lang === "ar"
                          ? "تم إخطار مدير النظام (م. حافظ رحيم) مباشرةً بالتقرير ونتائج المطابقة"
                          : "System Admin (Hafez Rahim) has been directly notified with this reconciliation"}
                      </span>
                    </div>

                    {/* Opening Float Input for New Shift */}
                    <div className="p-3 rounded-2xl bg-muted/30 border border-border/70 flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-foreground">
                        {lang === "ar" ? "العهدة الافتتاحية للوردية الجديدة:" : "New Shift Opening Cash:"}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={openingCashInput}
                          onChange={(e) => setOpeningCashInput(e.target.value)}
                          placeholder="0.00"
                          className="w-28 px-2.5 py-1.5 text-xs font-mono font-bold rounded-xl border border-border bg-card text-foreground text-center"
                        />
                        <span className="text-[11px] font-mono text-muted-foreground">{currencySymbol}</span>
                      </div>
                    </div>

                    {/* Post-closing actions */}
                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          toast.success(
                            lang === "ar"
                              ? `تمت طباعة تقرير المطابقة والإغلاق النهائي (Z-Report) للكاشير ${pick(activeCashier.name.ar, activeCashier.name.en)} بنجاح`
                              : `Z-Report printed for cashier ${pick(activeCashier.name.ar, activeCashier.name.en)}`
                          );
                        }}
                        className="flex-1 py-2.5 rounded-xl bg-primary text-primary-foreground font-black text-xs shadow-md cursor-pointer flex items-center justify-center gap-1.5"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>{lang === "ar" ? "طباعة تقرير الإغلاق (Z-Report)" : "Print Z-Report"}</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleStartNewShift}
                        className="px-4 py-2.5 rounded-xl border border-primary/40 bg-primary/10 text-primary font-bold text-xs hover:bg-primary/20 cursor-pointer flex items-center gap-1.5"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>{lang === "ar" ? "بدء وردية جديدة" : "New Shift"}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Tab 2: All Branch Cashiers Comparison — managers/supervisors only */}
            {shiftModalTab === "all_cashiers" && !isCashierRole && (
              <div className="p-4 space-y-3 overflow-y-auto">
                <div className="text-xs text-muted-foreground">
                  {lang === "ar"
                    ? `إحصائيات مبيعات جميع الكاشيرات والمشغلين في ${pick(selectedBranch.ar, selectedBranch.en)}:`
                    : `Sales breakdown of all cashiers and operators at ${pick(selectedBranch.ar, selectedBranch.en)}:`}
                </div>

                <div className="space-y-2">
                  {branchCashiers.map((cashier) => {
                    const shift = userShifts[cashier.id];
                    const salesTotal = shift?.totalSales || 0;
                    const ordersCount = shift?.ordersCount || 0;
                    const cash = shift?.cashSales || 0;
                    const card = shift?.cardSales || 0;
                    const isCurrent = activeCashier.id === cashier.id;

                    return (
                      <div
                        key={cashier.id}
                        className={`p-3 rounded-2xl border transition-all ${isCurrent
                          ? "bg-primary/10 border-primary/50 shadow-xs"
                          : "bg-card border-border/70"
                          }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-xl p-1 rounded-lg bg-muted/60">{cashier.avatar}</span>
                            <div>
                              <span className="font-black text-xs text-foreground block truncate">
                                {pick(cashier.name.ar, cashier.name.en)}
                              </span>
                              <span className="text-[10px] text-muted-foreground">
                                {pick(cashier.roleLabel.ar, cashier.roleLabel.en)} • كود {cashier.code}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            {isCurrent ? (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-500 text-white font-bold text-[9px]">
                                {lang === "ar" ? "الكاشير النشط" : "Active"}
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full bg-muted text-muted-foreground font-bold text-[9px] border border-border/70">
                                {ordersCount > 0
                                  ? lang === "ar" ? "وردية مفتوحة" : "Open Shift"
                                  : lang === "ar" ? "جاهز / غير نشط" : "Standby"}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Breakdown Metrics */}
                        <div className="grid grid-cols-3 gap-2 text-center text-[10px] pt-2 border-t border-border/50 font-mono">
                          <div className="p-1 rounded-lg bg-muted/40">
                            <span className="text-muted-foreground block">{lang === "ar" ? "إجمالي المبيعات" : "Sales"}</span>
                            <span className="font-bold text-emerald-600">{money(salesTotal)}</span>
                          </div>
                          <div className="p-1 rounded-lg bg-muted/40">
                            <span className="text-muted-foreground block">{lang === "ar" ? "نقدية (كاش)" : "Cash"}</span>
                            <span className="font-bold text-foreground">{money(cash)}</span>
                          </div>
                          <div className="p-1 rounded-lg bg-muted/40">
                            <span className="text-muted-foreground block">{lang === "ar" ? "فيزا وشبكة" : "Card"}</span>
                            <span className="font-bold text-blue-600">{money(card)}</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 8. CASHIER / USER SWITCHER MODAL (MULTI-USER SUPPORT) */}
      {/* ========================================================================= */}
      {showCashierSwitchModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-card rounded-3xl border border-border/80 shadow-2xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]">
            <div className="bg-primary text-primary-foreground p-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Users className="w-5 h-5" />
                <div>
                  <h3 className="font-bold text-sm leading-tight">
                    {lang === "ar" ? "تبديل الكاشير والمشغل" : "Switch Cashier / User"}
                  </h3>
                  <p className="text-[11px] opacity-80">
                    📍 {pick(selectedBranch.ar, selectedBranch.en)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowCashierSwitchModal(false);
                  setShowNewCashierForm(false);
                }}
                className="hover:opacity-80 p-1 text-primary-foreground"
              >
                ✕
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-4">
              {/* Quick PIN Code Switch */}
              <div className="p-3 rounded-2xl bg-muted/30 border border-border/70 flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-muted-foreground shrink-0" />
                <input
                  type={showCashierPin ? "text" : "password"}
                  maxLength={6}
                  value={cashierPinInput}
                  onChange={(e) => {
                    const pin = e.target.value;
                    setCashierPinInput(pin);
                    const matched = branchCashiers.find((c) => c.code === pin);
                    if (matched) {
                      setActiveCashier(matched);
                      setCashierPinInput("");
                      setShowCashierSwitchModal(false);
                      toast.success(
                        lang === "ar"
                          ? `تم تسجيل الدخول بالكاشير: ${pick(matched.name.ar, matched.name.en)}`
                          : `Switched to cashier: ${pick(matched.name.ar, matched.name.en)}`
                      );
                    }
                  }}
                  placeholder={
                    lang === "ar"
                      ? "أدخل كود / PIN الكاشير للتبديل الفوري (مثال: 101, 102)..."
                      : "Enter Cashier PIN code for quick switch (e.g. 101, 102)..."
                  }
                  className="flex-1 bg-background border border-border/80 rounded-xl px-3 py-1.5 text-xs font-mono font-bold focus:border-primary focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowCashierPin((prev) => !prev)}
                  className="p-1 text-muted-foreground hover:text-foreground focus:outline-none transition-colors rounded-lg hover:bg-muted/60 cursor-pointer"
                  title={showCashierPin ? (lang === "ar" ? "إخفاء الرمز" : "Hide PIN") : (lang === "ar" ? "إظهار الرمز" : "Show PIN")}
                  tabIndex={-1}
                >
                  {showCashierPin ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>

              {/* Cashiers List for this Branch */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-muted-foreground px-1">
                  <span>{lang === "ar" ? "كاشيرات هذا الفرع:" : "Cashiers at this Branch:"}</span>
                  <span>{branchCashiers.length} {lang === "ar" ? "مستخدمين" : "users"}</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {branchCashiers.map((cashier) => {
                    const isCurrent = activeCashier.id === cashier.id;
                    const shift = userShifts[cashier.id];
                    const salesTotal = shift?.totalSales || 0;
                    const ordersCount = shift?.ordersCount || 0;

                    return (
                      <div
                        key={cashier.id}
                        onClick={() => {
                          if (isCashierRole && !isCurrent) {
                            toast.info(
                              lang === "ar"
                                ? `يرجى إدخال كود PIN للكاشير (${pick(cashier.name.ar, cashier.name.en)}) في الحقل بالأعلى للتبديل`
                                : `Please enter PIN code above to switch to ${pick(cashier.name.en, cashier.name.ar)}`
                            );
                            return;
                          }
                          setActiveCashier(cashier);
                          setShowCashierSwitchModal(false);
                          toast.success(
                            lang === "ar"
                              ? `تم التبديل إلى: ${pick(cashier.name.ar, cashier.name.en)}`
                              : `Switched to: ${pick(cashier.name.ar, cashier.name.en)}`
                          );
                        }}
                        className={`p-3 rounded-2xl border text-start transition-all cursor-pointer flex flex-col justify-between gap-2.5 ${isCurrent
                          ? "bg-primary/10 border-primary/60 shadow-md ring-2 ring-primary/30"
                          : "bg-card border-border/70 hover:bg-muted/40 hover:border-primary/40"
                          }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="text-2xl p-1.5 rounded-xl bg-muted/60 border border-border/60 shrink-0">
                              {cashier.avatar}
                            </span>
                            <div className="min-w-0">
                              <h4 className="text-xs font-black text-foreground truncate">
                                {pick(cashier.name.ar, cashier.name.en)}
                              </h4>
                              <span className="text-[10px] text-muted-foreground block truncate">
                                {pick(cashier.roleLabel.ar, cashier.roleLabel.en)} • كود {cashier.code}
                              </span>
                            </div>
                          </div>

                          {isCurrent ? (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-500 text-white font-bold text-[9px] shrink-0 shadow-xs">
                              {lang === "ar" ? "النشط حالياً" : "Active"}
                            </span>
                          ) : (
                            <span className="text-[10px] text-primary font-bold shrink-0 hover:underline">
                              {isCashierRole
                                ? (lang === "ar" ? "🔒 بالرمز" : "🔒 PIN")
                                : (lang === "ar" ? "اختيار ↵" : "Switch ↵")}
                            </span>
                          )}
                        </div>

                        {/* Shift amounts & orders metrics - only visible for own card or for supervisor/managers */}
                        {(!isCashierRole || isCurrent) ? (
                          <div className="pt-2 border-t border-border/50 flex items-center justify-between text-[11px] font-mono">
                            <span className="text-muted-foreground">
                              {ordersCount} {lang === "ar" ? "طلب" : "orders"}
                            </span>
                            <span className="font-black text-emerald-600">
                              {money(salesTotal)}
                            </span>
                          </div>
                        ) : (
                          <div className="pt-2 border-t border-border/50 flex items-center justify-between text-[10px] text-muted-foreground">
                            <span>{lang === "ar" ? "كاشير مناوب" : "On Duty Cashier"}</span>
                            <span className="font-mono text-[9px] bg-muted px-1.5 py-0.5 rounded font-bold">
                              🔒 {lang === "ar" ? "محمي بالرمز" : "PIN Protected"}
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Add New Cashier Form Toggle (Managers & Supervisors Only) */}
              {!isCashierRole && (!showNewCashierForm ? (
                <button
                  type="button"
                  onClick={() => setShowNewCashierForm(true)}
                  className="w-full py-2.5 rounded-xl border border-dashed border-border/80 hover:border-primary text-xs font-bold text-muted-foreground hover:text-foreground flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <PlusCircle className="w-4 h-4 text-primary" />
                  <span>{lang === "ar" ? "+ إضافة كاشير جديد لهذا الفرع" : "+ Add Cashier to this Branch"}</span>
                </button>
              ) : (
                <div className="p-3.5 rounded-2xl bg-muted/30 border border-border/80 space-y-3 animate-in fade-in duration-150">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-foreground">
                      {lang === "ar" ? "بيانات الكاشير الجديد:" : "New Cashier Details:"}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowNewCashierForm(false)}
                      className="text-xs text-muted-foreground hover:text-foreground"
                    >
                      ✕
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <label className="text-[10px] text-muted-foreground block mb-0.5">
                        {lang === "ar" ? "الاسم بالعربي:" : "Name (Arabic):"}
                      </label>
                      <input
                        type="text"
                        value={newCashierForm.nameAr}
                        onChange={(e) => setNewCashierForm({ ...newCashierForm, nameAr: e.target.value })}
                        placeholder="مثال: يوسف حسن"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-border/80 bg-background font-bold text-xs"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-muted-foreground block mb-0.5">
                        {lang === "ar" ? "الاسم بالإنجليزي:" : "Name (English):"}
                      </label>
                      <input
                        type="text"
                        value={newCashierForm.nameEn}
                        onChange={(e) => setNewCashierForm({ ...newCashierForm, nameEn: e.target.value })}
                        placeholder="e.g. Youssef Hassan"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-border/80 bg-background font-bold text-xs"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <label className="text-[10px] text-muted-foreground block mb-0.5">
                        {lang === "ar" ? "كود / PIN الكاشير:" : "PIN / Code:"}
                      </label>
                      <input
                        type="text"
                        value={newCashierForm.code}
                        onChange={(e) => setNewCashierForm({ ...newCashierForm, code: e.target.value })}
                        placeholder="مثال: 105"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-border/80 bg-background font-mono font-bold text-xs"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-muted-foreground block mb-0.5">
                        {lang === "ar" ? "الدور الوظيفي:" : "Role:"}
                      </label>
                      <select
                        value={newCashierForm.role}
                        onChange={(e) => setNewCashierForm({ ...newCashierForm, role: e.target.value as any })}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-border/80 bg-background font-bold text-xs"
                      >
                        <option value="cashier">{lang === "ar" ? "كاشير صالة" : "Hall Cashier"}</option>
                        <option value="lead_cashier">{lang === "ar" ? "كاشير رئيسي" : "Lead Cashier"}</option>
                        <option value="supervisor">{lang === "ar" ? "مشرف وردية" : "Supervisor"}</option>
                        <option value="branch_manager">{lang === "ar" ? "مدير الفرع" : "Branch Manager"}</option>
                      </select>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      if (!newCashierForm.nameAr.trim()) {
                        toast.error(lang === "ar" ? "يرجى كتابة اسم الكاشير" : "Please enter cashier name");
                        return;
                      }
                      const newId = `usr_${selectedBranch.id}_${Date.now()}`;
                      const code = newCashierForm.code || String(Math.floor(100 + Math.random() * 900));
                      const roleLabel =
                        newCashierForm.role === "lead_cashier"
                          ? { ar: "كاشير رئيسي", en: "Lead Cashier" }
                          : newCashierForm.role === "supervisor"
                            ? { ar: "مشرف وردية", en: "Shift Supervisor" }
                            : newCashierForm.role === "branch_manager"
                              ? { ar: "مدير الفرع", en: "Branch Manager" }
                              : { ar: "كاشير صالة", en: "Hall Cashier" };

                      const created: PosCashierUser = {
                        id: newId,
                        branchId: selectedBranch.id,
                        name: {
                          ar: newCashierForm.nameAr.trim(),
                          en: newCashierForm.nameEn.trim() || newCashierForm.nameAr.trim(),
                        },
                        code,
                        role: newCashierForm.role,
                        roleLabel,
                        avatar: "👨‍🍳",
                      };

                      const updatedAll = [...allCashiers, created];
                      setAllCashiers(updatedAll);

                      setActiveCashier(created);
                      setShowNewCashierForm(false);
                      setShowCashierSwitchModal(false);
                      setNewCashierForm({ nameAr: "", nameEn: "", code: "", role: "cashier" });
                      toast.success(
                        lang === "ar"
                          ? `تمت إضافة الكاشير "${created.name.ar}" وبدء الوردية بنجاح!`
                          : `Cashier "${created.name.en}" added and activated successfully!`
                      );
                    }}
                    className="w-full py-2 rounded-xl bg-primary text-primary-foreground font-black text-xs shadow-sm hover:opacity-95 cursor-pointer"
                  >
                    {lang === "ar" ? "حفظ وتفعيل الكاشير فوراً" : "Save & Activate Cashier"}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 9. CASHIER ORDERS LOG MODAL ("طلباتي") */}
      {/* ========================================================================= */}
      {showMyOrdersModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-card rounded-3xl border border-border/80 shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]">
            {/* Modal Header */}
            <div className="bg-primary text-primary-foreground p-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Receipt className="w-5 h-5" />
                <div>
                  <h3 className="font-bold text-sm leading-tight">
                    {isCashierRole
                      ? (lang === "ar" ? "سجل طلباتي في الوردية" : "My Shift Orders Log")
                      : (lang === "ar" ? "سجل طلبات وفواتير الكاشير" : "Cashier Orders & Invoices Log")}
                  </h3>
                  <p className="text-[11px] opacity-85">
                    {pick(activeCashier.name.ar, activeCashier.name.en)} • 📍 {pick(selectedBranch.ar, selectedBranch.en)}
                    {isCashierRole && ` • ${lang === "ar" ? "طلباتك الخاصة فقط" : "Your own orders only"}`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowMyOrdersModal(false)}
                className="hover:opacity-80 p-1 text-primary-foreground"
              >
                ✕
              </button>
            </div>

            {/* Filter Mode & Search */}
            <div className="p-4 border-b border-border/70 space-y-3 bg-muted/20">
              <div className="flex flex-wrap items-center justify-between gap-2">
                {/* 2-Way View Filter / Cashier Badge */}
                {isCashierRole ? (
                  <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-primary/10 border border-primary/20 text-xs font-bold text-primary">
                    <Receipt className="w-3.5 h-3.5" />
                    <span>{lang === "ar" ? "طلباتي فقط" : "My Orders Only"}</span>
                    <span className="px-1.5 py-0.2 rounded-full bg-primary text-primary-foreground font-mono text-[10px] font-black">
                      {myOrders.length}
                    </span>
                  </div>
                ) : (
                  <div className="flex items-center gap-1 bg-muted/60 p-1 rounded-xl border border-border/60">
                    <button
                      type="button"
                      onClick={() => setOrdersViewMode("my_orders")}
                      className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${ordersViewMode === "my_orders"
                        ? "bg-primary text-primary-foreground font-black shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                        }`}
                    >
                      <span>{lang === "ar" ? "طلباتي فقط" : "My Orders"}</span> ({myOrders.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setOrdersViewMode("all_branch")}
                      className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${ordersViewMode === "all_branch"
                        ? "bg-primary text-primary-foreground font-black shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                        }`}
                    >
                      <span>{lang === "ar" ? "كل طلبات الفرع" : "All Branch Orders"}</span> ({branchOrders.length})
                    </button>
                  </div>
                )}

                {/* Orders Search Input */}
                <div className="relative min-w-52">
                  <Search className="w-3.5 h-3.5 absolute start-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <input
                    type="text"
                    value={ordersSearchQuery}
                    onChange={(e) => {
                      setOrdersSearchQuery(e.target.value);
                      setMyOrdersPage(1);
                    }}
                    placeholder={lang === "ar" ? "بحث برقم الفاتورة أو العميل..." : "Search invoice # or customer..."}
                    className="w-full ps-8 pe-3 py-1.5 text-xs rounded-xl border border-border/80 bg-background focus:border-primary focus:outline-none font-semibold"
                  />
                </div>
              </div>
            </div>

            {/* Orders List */}
            <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
              {(() => {
                const baseList = isCashierRole ? myOrders : (ordersViewMode === "my_orders" ? myOrders : branchOrders);
                const q = ordersSearchQuery.toLowerCase().trim();
                const filtered = baseList.filter((o) => {
                  if (!q) return true;
                  return (
                    o.id.toLowerCase().includes(q) ||
                    o.customer.name.toLowerCase().includes(q) ||
                    (o.cashierName && o.cashierName.toLowerCase().includes(q)) ||
                    (o.orderRefNumber && o.orderRefNumber.toLowerCase().includes(q))
                  );
                });

                if (filtered.length === 0) {
                  return (
                    <div className="text-center py-12 text-muted-foreground text-xs font-bold space-y-1">
                      <Receipt className="w-10 h-10 opacity-30 mx-auto mb-1 stroke-[1.2]" />
                      <p>{lang === "ar" ? "لا توجد فواتير مطابقة" : "No matching orders found"}</p>
                    </div>
                  );
                }

                const totalPages = Math.max(1, Math.ceil(filtered.length / MY_ORDERS_PER_PAGE));
                const safePage = Math.min(myOrdersPage, totalPages);
                const startIdx = (safePage - 1) * MY_ORDERS_PER_PAGE;
                const paginatedOrders = filtered.slice(startIdx, startIdx + MY_ORDERS_PER_PAGE);

                return (
                  <>
                    {paginatedOrders.map((ord) => {
                      const platObj = ORDER_PLATFORMS.find((p) => p.id === ord.orderPlatform);
                      return (
                        <div
                          key={ord.id}
                          className="p-3 rounded-2xl border border-border/70 bg-card hover:bg-muted/30 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs"
                        >
                          <div className="space-y-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-black text-xs text-foreground font-mono">
                                {ord.id}
                              </span>
                              <span className="text-[10px] px-2 py-0.5 rounded-md bg-muted font-bold text-muted-foreground">
                                {ord.orderType}
                              </span>
                              {ord.orderPlatform && ord.orderPlatform !== "direct" && (
                                <span className="text-[10px] px-2 py-0.5 rounded-md bg-orange-500/15 text-orange-700 dark:text-orange-300 font-bold border border-orange-500/30">
                                  {platObj?.icon} {platObj?.name[lang === "ar" ? "ar" : "en"]}
                                  {ord.orderRefNumber && ` #${ord.orderRefNumber}`}
                                </span>
                              )}
                              <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-primary/10 text-primary font-bold">
                                👤 {ord.cashierName}
                              </span>
                            </div>

                            <div className="text-[11px] text-muted-foreground flex items-center gap-3">
                              <span>{ord.date}</span>
                              <span>•</span>
                              <span>{ord.customer.name}</span>
                              <span>•</span>
                              <span>{ord.items.length} {lang === "ar" ? "أصناف" : "items"}</span>
                            </div>
                          </div>

                          <div className="flex items-center justify-between sm:justify-end gap-3 pt-2 sm:pt-0 border-t sm:border-t-0 border-border/50">
                            <div className="text-end">
                              <span className="text-sm font-black text-foreground font-mono block">
                                {money(ord.total)}
                              </span>
                              <span className="text-[10px] text-muted-foreground font-bold">
                                {ord.paymentMethodLabel || ord.paymentMethod}
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                    {filtered.length > MY_ORDERS_PER_PAGE && (
                      <div className="pt-3 mt-2 border-t border-border/60 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="text-[11px] font-bold text-muted-foreground font-mono">
                          {lang === "ar"
                            ? `عرض ${startIdx + 1} – ${Math.min(startIdx + MY_ORDERS_PER_PAGE, filtered.length)} من ${filtered.length} (صفحة ${safePage} من ${totalPages})`
                            : `Showing ${startIdx + 1}–${Math.min(startIdx + MY_ORDERS_PER_PAGE, filtered.length)} of ${filtered.length} (Page ${safePage} of ${totalPages})`}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={safePage <= 1}
                            onClick={() => setMyOrdersPage((p) => Math.max(1, p - 1))}
                            className="px-3 py-1.5 rounded-lg border border-border bg-card text-foreground font-bold text-[11px] hover:bg-muted disabled:opacity-40 cursor-pointer"
                          >
                            {lang === "ar" ? "السابق" : "Prev"}
                          </button>
                          <span className="px-2.5 py-1 rounded-lg bg-primary/10 text-primary font-mono font-bold text-[11px]">
                            {safePage} / {totalPages}
                          </span>
                          <button
                            type="button"
                            disabled={safePage >= totalPages}
                            onClick={() => setMyOrdersPage((p) => Math.min(totalPages, p + 1))}
                            className="px-3 py-1.5 rounded-lg border border-border bg-card text-foreground font-bold text-[11px] hover:bg-muted disabled:opacity-40 cursor-pointer"
                          >
                            {lang === "ar" ? "التالي" : "Next"}
                          </button>
                        </div>
                      </div>
                    )}
                  </>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 7. CUSTOMER SELECTOR MODAL */}
      {/* ========================================================================= */}
      {showCustomerModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-card rounded-3xl border border-border/80 shadow-2xl w-full max-w-md overflow-hidden">
            <div className="bg-primary text-primary-foreground p-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <User className="w-4 h-4" />
                <h3 className="font-bold text-sm">
                  {lang === "ar" ? "اختيار العميل أو الحساب" : "Select Customer Profile"}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowCustomerModal(false)}
                className="hover:opacity-80 p-1"
              >
                ✕
              </button>
            </div>

            <div className="p-4 space-y-3">
              {/* Default Cash Customer */}
              <button
                type="button"
                onClick={() => {
                  setSelectedCustomer({
                    id: undefined,
                    name: lang === "ar" ? "عميل نقدي / صالة" : "Walk-in Guest",
                    phone: "",
                  });
                  setCart((prevCart) =>
                    prevCart.map((item) => ({ ...item, unitPrice: item.product.price }))
                  );
                  setShowCustomerModal(false);
                }}
                className="w-full p-3 rounded-2xl border border-border/80 hover:border-primary text-start flex items-center justify-between transition-colors bg-muted/20"
              >
                <div>
                  <span className="font-black text-xs block text-foreground">
                    {lang === "ar" ? "عميل نقدي / صالة (افتراضي)" : "Walk-in Guest (Default)"}
                  </span>
                  <span className="text-[10px] text-muted-foreground">
                    {lang === "ar" ? "بدون تسجيل بيانات" : "Standard walk-in customer"}
                  </span>
                </div>
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              </button>

              {/* Registered Customers */}
              <div className="space-y-1.5 max-h-60 overflow-y-auto">
                {liveCustomers.map((cust) => (
                  <button
                    type="button"
                    key={cust.id || cust.code}
                    onClick={() => {
                      const custName = pick(cust.name.ar, cust.name.en);
                      setSelectedCustomer({
                        id: cust.id,
                        name: custName,
                        phone: cust.phone || "",
                      });
                      setCart((prevCart) => {
                        let vipCount = 0;
                        const updated = prevCart.map((item) => {
                          const pInput = {
                            sellingPrice: item.product.price,
                            price: item.product.price,
                            sku: item.product.sku,
                            ...(item.product.id ? { id: item.product.id } : {}),
                            ...(item.product.vipPrice ? { vipPrice: item.product.vipPrice } : {}),
                            ...(item.product.vipClientIds ? { vipClientIds: item.product.vipClientIds } : {}),
                            ...(item.product.vipValidUntil ? { vipValidUntil: item.product.vipValidUntil } : {}),
                          };
                          let vipCheck = cust.id
                            ? getEffectiveProductPrice(pInput, cust.id)
                            : { effectivePrice: item.product.price, isVipApplied: false, standardPrice: item.product.price, savings: 0 };
                          if (!vipCheck.isVipApplied) {
                            vipCheck = getEffectiveProductPrice(pInput, custName);
                          }
                          const targetPrice = vipCheck.isVipApplied ? vipCheck.effectivePrice : item.product.price;
                          if (targetPrice !== item.unitPrice) {
                            if (vipCheck.isVipApplied) vipCount++;
                            return { ...item, unitPrice: targetPrice };
                          }
                          return item;
                        });
                        if (vipCount > 0) {
                          toast.success(
                            lang === "ar"
                              ? `⭐ تم تطبيق أسعار VIP الخاصة بالعميل على ${vipCount} صنف في السلة`
                              : `⭐ Applied VIP prices to ${vipCount} items for this client`
                          );
                        }
                        return updated;
                      });
                      setShowCustomerModal(false);
                    }}
                    className="w-full p-3 rounded-2xl border border-border/60 hover:border-primary text-start flex items-center justify-between transition-colors bg-card hover:bg-muted/30"
                  >
                    <div>
                      <span className="font-bold text-xs block text-foreground">
                        {pick(cust.name.ar, cust.name.en)}
                      </span>
                      <span className="text-[10px] text-muted-foreground font-mono">
                        {cust.code} • {cust.phone}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      <IncomingOrderPopupModal
        order={incomingCcAlert}
        onDismiss={() => setIncomingCcAlert(null)}
        onViewOrder={() => {
          setIncomingCcAlert(null);
          window.open("/branch-manager", "_blank");
        }}
      />

      {/* Full-Screen POS Lock Overlay when outside operating hours */}
      {!liveOperatingHoursStatus.allowed && (
        <div
          className={`fixed inset-0 z-[9999] flex items-center justify-center backdrop-blur-md p-4 ${
            liveOperatingHoursStatus.reason === "not_started"
              ? "bg-slate-950/90"
              : "bg-slate-950/95"
          }`}
          role="dialog"
          aria-modal="true"
        >
          {liveOperatingHoursStatus.reason === "not_started" ? (
            /* SCREEN 1: Morning Shift Has Not Started Yet + Live Countdown (HH:MM:SS) */
            <div className="w-full max-w-lg rounded-3xl border border-amber-500/35 bg-card p-8 text-center shadow-2xl space-y-6">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-500 border border-amber-500/30">
                <Clock className="h-8 w-8" />
              </div>

              <div className="space-y-1.5">
                <h2 className="text-2xl font-black text-foreground">
                  {pick("الفترة الصباحية لم تبدأ بعد", "Morning Shift Has Not Started Yet")}
                </h2>
                <p className="text-sm text-muted-foreground">
                  {pick(
                    "لا يمكن فتح الكاشير أو تسجيل أوردرات قبل بدء موعد العمل الرسمي",
                    "POS cannot be opened or accept orders before scheduled opening time"
                  )}
                </p>
              </div>

              {/* Live Seconds Countdown */}
              <div className="space-y-2">
                <div className="text-xs font-bold text-amber-600 dark:text-amber-400">
                  {pick("الوقت المتبقي لفتح نقطة البيع", "Time Remaining Until Opening")}
                </div>
                <div className="flex items-center justify-center gap-2.5 font-mono" dir="ltr">
                  <div className="w-20 rounded-2xl border border-amber-500/30 bg-amber-500/10 py-3">
                    <div className="text-3xl font-black text-foreground">
                      {liveOperatingHoursStatus.hoursRemaining}
                    </div>
                    <div className="text-[10px] font-sans font-semibold text-muted-foreground">
                      {pick("ساعة", "HRS")}
                    </div>
                  </div>
                  <span className="text-2xl font-black text-amber-500">:</span>
                  <div className="w-20 rounded-2xl border border-amber-500/30 bg-amber-500/10 py-3">
                    <div className="text-3xl font-black text-foreground">
                      {liveOperatingHoursStatus.minutesRemaining}
                    </div>
                    <div className="text-[10px] font-sans font-semibold text-muted-foreground">
                      {pick("دقيقة", "MIN")}
                    </div>
                  </div>
                  <span className="text-2xl font-black text-amber-500">:</span>
                  <div className="w-20 rounded-2xl border border-amber-500/30 bg-amber-500/10 py-3">
                    <div className="text-3xl font-black text-amber-600 dark:text-amber-400">
                      {liveOperatingHoursStatus.secondsRemaining}
                    </div>
                    <div className="text-[10px] font-sans font-semibold text-muted-foreground">
                      {pick("ثانية", "SEC")}
                    </div>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-border/70 bg-muted/40 p-4 text-xs space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">{pick("الفرع", "Branch")}</span>
                  <span className="font-bold text-foreground">{pick(selectedBranch.ar, selectedBranch.en)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">{pick("موعد العمل الرسمي", "Scheduled Hours")}</span>
                  <span className="font-mono font-bold text-foreground">
                    {liveOperatingHoursStatus.opensAt} — {liveOperatingHoursStatus.closesAt}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">{pick("الوقت الآن (القاهرة)", "Current Time (Cairo)")}</span>
                  <span className="font-mono font-bold text-amber-600 dark:text-amber-400">
                    {liveOperatingHoursStatus.currentTimeWithSeconds}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">{pick("حالة الاتصال", "Connection")}</span>
                  <span className="inline-flex items-center gap-1.5 font-bold text-emerald-600">
                    <span className="h-2 w-2 rounded-full bg-emerald-500" />
                    {typeof navigator !== "undefined" && navigator.onLine ? "Online" : "Offline"}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    refreshBusinessDay?.();
                    setLiveHoursNow(new Date());
                  }}
                  className="rounded-2xl border border-border bg-muted/60 px-4 py-3 text-sm font-bold text-foreground hover:bg-muted transition"
                >
                  {pick("تحديث الموعد", "Refresh")}
                </button>
                <button
                  type="button"
                  onClick={() => logout()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-slate-900 px-4 py-3 text-sm font-bold text-white hover:bg-slate-800 transition"
                >
                  <LogOut className="h-4 w-4" />
                  {pick("تسجيل خروج", "Logout")}
                </button>
              </div>
              <p className="text-[11px] text-muted-foreground">
                {pick(
                  "سيتم فتح الكاشير تلقائياً فور وصول العداد إلى 00:00:00",
                  "POS will unlock automatically when the countdown reaches 00:00:00"
                )}
              </p>
            </div>
          ) : (
            /* SCREEN 2: Operating Hours Have Ended — Hard Close */
            <div className="w-full max-w-lg rounded-3xl border border-rose-500/40 bg-card p-8 text-center shadow-2xl space-y-6">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-600 border border-rose-500/30">
                <Lock className="h-8 w-8" />
              </div>

              <div className="space-y-1.5">
                <h2 className="text-2xl font-black text-foreground">
                  {pick("تم انتهاء موعد العمل", "Operating Hours Have Ended")}
                </h2>
                <p className="text-sm text-muted-foreground">
                  {pick(
                    "تم إغلاق نقطة البيع تلقائياً ولا يمكن عمل أي أوردر جديد الآن",
                    "POS has been closed automatically and no new orders can be created"
                  )}
                </p>
              </div>

              <div className="rounded-2xl border border-border/70 bg-muted/40 p-4 text-xs space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">{pick("الفرع", "Branch")}</span>
                  <span className="font-bold text-foreground">{pick(selectedBranch.ar, selectedBranch.en)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">{pick("موعد العمل الرسمي", "Scheduled Hours")}</span>
                  <span className="font-mono font-bold text-foreground">
                    {liveOperatingHoursStatus.opensAt} — {liveOperatingHoursStatus.closesAt}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">{pick("وقت الإغلاق", "Closing Time")}</span>
                  <span className="font-mono font-bold text-rose-600">
                    {liveOperatingHoursStatus.closesAt}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">{pick("الوقت الآن (القاهرة)", "Current Time (Cairo)")}</span>
                  <span className="font-mono font-bold text-rose-600">
                    {liveOperatingHoursStatus.currentTimeWithSeconds}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  logout();
                  try {
                    window.close();
                  } catch {}
                }}
                className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-rose-600 px-5 py-3.5 text-sm font-black text-white shadow-lg hover:bg-rose-700 transition"
              >
                <LogOut className="h-4 w-4" />
                {pick("إغلاق الكاشير وتسجيل الخروج", "Close POS & Sign Out")}
              </button>

              <p className="text-[11px] text-muted-foreground">
                {pick(
                  "تعديل مواعيد فتح وإغلاق الفروع متاح فقط لمدير تقنية المعلومات (IT Manager).",
                  "Editing branch opening and closing hours is restricted to the IT Manager."
                )}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
