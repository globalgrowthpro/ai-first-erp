import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { generateAllBranchesOctOrders } from "@/lib/branches-sales-seed";

export interface PosOrderItemRecord {
  id: string;
  sku: string;
  name: { ar: string; en: string };
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  notes?: string | undefined;
}

export interface AdminPosOrder {
  id: string;
  orderNumber: string;
  receiptNumber?: number | undefined;
  branchId: string;
  branchName: { ar: string; en: string; phone?: string | undefined };
  cashierId: string;
  cashierName: string;
  customerName: string;
  customerPhone?: string | undefined;
  orderType: "takeaway" | "dine_in" | "delivery" | string;
  orderPlatform: string;
  orderPlatformName?: string | undefined;
  orderRefNumber?: string | undefined;
  tableNumber?: string | undefined;
  deliveryNotes?: string | undefined;
  subtotal: number;
  vatAmount: number;
  discountAmount: number;
  deliveryFee: number;
  total: number;
  paymentMethod: string;
  paymentMethodLabel?: string | undefined;
  paymentMethodLocked?: boolean | undefined;
  tenderAmount: number;
  changeAmount: number;
  status: "completed" | "paid" | "parked" | "cancelled" | string;
  createdAt: string;
  formattedDate: string;
  items: PosOrderItemRecord[];
}

export const BRANCH_NAMES_MAP: Record<string, { ar: string; en: string; phone?: string }> = {
  korba: { ar: "فرع الكوربة — مصر الجديدة", en: "Korba — Heliopolis", phone: "+20 100 455 2211" },
  abbas: { ar: "فرع عباس العقاد — مدينة نصر", en: "Abbas El-Akkad — Nasr City", phone: "+20 100 551 2233" },
  helmeya: { ar: "فرع الحلمية — حلمية الزيتون", en: "Helmeya", phone: "+20 100 662 3344" },
  khosoos: { ar: "فرع الخصوص — القليوبية", en: "El-Khosoos", phone: "+20 100 773 4455" },
  wost_elbalad: { ar: "فرع وسط البلد — طلعت حرب", en: "Downtown — Talaat Harb", phone: "+20 100 884 5566" },
  giza: { ar: "فرع الجيزة — ميدان الجيزة", en: "Giza Square", phone: "+20 100 995 6677" },
  faisal: { ar: "فرع فيصل — شارع فيصل الرئيسي", en: "Faisal Main St.", phone: "+20 100 116 7788" },
  dar_elsalam: { ar: "فرع دار السلام — الكورنيش", en: "Dar El-Salam", phone: "+20 100 227 8899" },
  october_gardens: { ar: "فرع حدائق أكتوبر — زويل", en: "October Gardens", phone: "+20 100 338 9900" },
  ahram_gardens: { ar: "فرع حدائق الأهرام — البوابة الثانية", en: "Ahram Gardens", phone: "+20 100 449 0011" },
  hosary: { ar: "فرع الحصري — 6 أكتوبر", en: "Al-Hosary — 6th of October", phone: "+20 100 550 1122" },
  sheikh_zayed: { ar: "فرع الشيخ زايد — أمريكانا بلازا", en: "Sheikh Zayed", phone: "+20 100 661 2233" },
  mansoura: { ar: "فرع المنصورة — المشاية", en: "Mansoura — Meshaya", phone: "+20 100 772 3344" },
  banha: { ar: "فرع بنها — الإشارة والفلل", en: "Banha — Villas", phone: "+20 100 883 4455" },
  tenth_ramadan: { ar: "فرع العاشر — صيدناوي والمصنع المركزي", en: "10th of Ramadan & Hub", phone: "+20 100 994 5566" },
  maadi: { ar: "فرع المعادي — شارع النصر", en: "Maadi — Al-Nasr St.", phone: "+20 100 882 3344" },
  tagamoa: { ar: "فرع التجمع الخامس — التسعين", en: "New Cairo — 90th St.", phone: "+20 100 994 5566" },
  coast: { ar: "فرع الساحل الشمالي — مارينا", en: "North Coast — Marina Hub", phone: "+20 100 331 7788" },
  kitchen: { ar: "المطبخ المركزي — طلبات التوصيل", en: "Central Kitchen Delivery Hub", phone: "+20 100 112 0000" },
  alex: { ar: "فرع الإسكندرية — سموحة", en: "Alexandria — Smouha", phone: "+20 100 771 9922" },
  imbaba: { ar: "فرع إمبابة", en: "Imbaba", phone: "+20 100 000 0000" },
  abu_taha: { ar: "فرع أبو طه", en: "Abu Taha", phone: "+20 100 000 0000" },
  // Map UUIDs to human-friendly branch info
  "2265d911-4037-4165-b835-31fbef5a7ffe": { ar: "فرع الكوربة — مصر الجديدة", en: "Korba — Heliopolis", phone: "+20 100 455 2211" },
  "d4bd24ca-d25a-4fac-8c64-580a55ff9826": { ar: "فرع المعادي — شارع النصر", en: "Maadi — Al-Nasr St.", phone: "+20 100 882 3344" },
  "db8bcc98-24a9-4f91-9efa-2ab7a54b63c6": { ar: "فرع التجمع الخامس — التسعين", en: "New Cairo — 90th St.", phone: "+20 100 994 5566" },
  "2c606ea4-5cf6-4cb6-b749-32b3d8c7c8ce": { ar: "فرع الساحل الشمالي — مارينا", en: "North Coast — Marina Hub", phone: "+20 100 331 7788" },
  "27e6e065-8833-4143-9e7c-e545e53c2e80": { ar: "المطبخ المركزي — طلبات التوصيل", en: "Central Kitchen Delivery Hub", phone: "+20 100 112 0000" },
  "e5b441d4-266e-4fff-a192-424298b2888f": { ar: "فرع الإسكندرية — سموحة", en: "Alexandria — Smouha", phone: "+20 100 771 9922" },
  // Seed migration warehouse & branch UUIDs
  "30000000-0000-0000-0000-000000000001": { ar: "فرع الكوربة — مصر الجديدة", en: "Korba — Heliopolis Branch", phone: "+20 100 455 2211" },
  "30000000-0000-0000-0000-000000000002": { ar: "فرع المعادي — شارع النصر", en: "Maadi — Al-Nasr St. Branch", phone: "+20 100 882 3344" },
  "30000000-0000-0000-0000-000000000003": { ar: "فرع التجمع الخامس — التسعين", en: "New Cairo — 90th St. Branch", phone: "+20 100 994 5566" },
  "30000000-0000-0000-0000-000000000004": { ar: "مصنع العاشر والمطبخ المركزي", en: "Central Factory & Kitchen Hub", phone: "+20 100 112 0000" },
};

export const PLATFORM_NAMES_MAP: Record<string, { ar: string; en: string; icon: string }> = {
  direct: { ar: "مباشر / المعرض", en: "Direct Walk-in", icon: "🏪" },
  talabat: { ar: "طلبات (Talabat)", en: "Talabat App", icon: "🛵" },
  waffarha: { ar: "وفرها (Waffarha)", en: "Waffarha App", icon: "🎟️" },
  elmenus: { ar: "المنيوز (Elmenus)", en: "Elmenus", icon: "🍔" },
  jahez: { ar: "جاهز (Jahez)", en: "Jahez", icon: "🟡" },
  hungerstation: { ar: "هنقرستيشن", en: "HungerStation", icon: "🥘" },
  noon: { ar: "نون فود (Noon)", en: "Noon Food", icon: "🛍️" },
  mrsool: { ar: "مرسول (Mrsool)", en: "Mrsool", icon: "🟢" },
  other: { ar: "تطبيق توصيل", en: "Delivery App", icon: "📱" },
};

export const PAYMENT_METHOD_NAMES_MAP: Record<string, { ar: string; en: string; icon: string }> = {
  cash: { ar: "نقداً (كاش)", en: "Cash", icon: "💵" },
  card: { ar: "فيزا / شبكة", en: "Card POS", icon: "💳" },
  visa: { ar: "فيزا", en: "Visa", icon: "💳" },
  visa_bank_misr: { ar: "فيزا بنك مصر", en: "Visa Bank Misr", icon: "🏦" },
  visa_talabat: { ar: "فيزا طلبات", en: "Visa Talabat", icon: "🛵" },
  bank_transfer: { ar: "تحويل بنكي", en: "Bank Transfer", icon: "🏦" },
  instapay: { ar: "إنستاباي", en: "InstaPay", icon: "⚡" },
  wallet: { ar: "إنستاباي / محفظة", en: "InstaPay / Wallet", icon: "📱" },
  vodafone_cash: { ar: "فودافون كاش", en: "Vodafone Cash", icon: "📱" },
  waffarha_voucher: { ar: "قسيمة وفرها", en: "Waffarha Voucher", icon: "🎟️" },
  waffarha: { ar: "وفرها", en: "Waffarha", icon: "🎟️" },
  talabat: { ar: "تطبيق طلبات", en: "Talabat App", icon: "🛵" },
  split: { ar: "دفع مجزأ", en: "Split Payment", icon: "🔄" },
  fawry: { ar: "فوري / أمان", en: "Fawry Pay", icon: "⚡" },
  credit: { ar: "آجل / حساب عميل", en: "Customer Credit", icon: "🏢" },
  valu: { ar: "تقسيط فاليو", en: "ValU BNPL", icon: "🛍️" },
  custom_1798313018345: { ar: "فيزا", en: "Visa", icon: "💳" },
  custom_1798315874844: { ar: "إنستاباي", en: "InstaPay", icon: "⚡" },
};

// Cached Intl formatter (avoids thousands of expensive Intl.DateTimeFormat allocations per fetch)
const CAIRO_ORDER_DATETIME_FORMATTER = new Intl.DateTimeFormat("en-US", {
  timeZone: "Africa/Cairo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
});

export function formatOrderDateTimeEnglish(rawDate?: string | Date | number): string {
  if (!rawDate) return "";
  try {
    let d: Date;
    if (typeof rawDate === "string") {
      const normalized = rawDate
        .replace(/[٠-٩]/g, (digit) => "٠١٢٣٤٥٦٧٨٩".indexOf(digit).toString())
        .replace(/م/g, "PM")
        .replace(/ص/g, "AM");
      d = new Date(normalized);
      if (isNaN(d.getTime())) {
        d = new Date(rawDate);
      }
    } else {
      d = new Date(rawDate);
    }

    if (isNaN(d.getTime())) {
      return String(rawDate)
        .replace(/[٠-٩]/g, (digit) => "٠١٢٣٤٥٦٧٨٩".indexOf(digit).toString())
        .replace(/م/g, "PM")
        .replace(/ص/g, "AM");
    }

    // Strictly format according to Africa/Cairo timezone (Egypt Local Time)
    const parts = CAIRO_ORDER_DATETIME_FORMATTER.formatToParts(d);
    let year = "", month = "", day = "", hour = "", minute = "", dayPeriod = "";
    for (const part of parts) {
      if (part.type === "year") year = part.value;
      if (part.type === "month") month = part.value;
      if (part.type === "day") day = part.value;
      if (part.type === "hour") hour = part.value;
      if (part.type === "minute") minute = part.value;
      if (part.type === "dayPeriod") dayPeriod = part.value.toUpperCase();
    }

    return `${year}/${month}/${day}, ${hour}:${minute} ${dayPeriod}`;
  } catch {
    return String(rawDate || "");
  }
}

export function parseItemName(rawName: any, fallbackSku: string = "صنف حلوى"): { ar: string; en: string } {
  if (!rawName) return { ar: fallbackSku, en: fallbackSku };
  if (typeof rawName === "string") return { ar: rawName, en: rawName };
  if (typeof rawName === "object") {
    const ar = rawName.ar || rawName.en || fallbackSku;
    const en = rawName.en || rawName.ar || fallbackSku;
    return {
      ar: typeof ar === "string" ? ar : fallbackSku,
      en: typeof en === "string" ? en : fallbackSku,
    };
  }
  return { ar: String(rawName), en: String(rawName) };
}

export function parseBranchInfo(rawBranch: any): { ar: string; en: string; phone?: string } {
  if (!rawBranch || rawBranch === "unassigned") {
    return { ar: "فرع الكوربة — مصر الجديدة", en: "Korba — Heliopolis", phone: "+20 100 455 2211" };
  }
  if (typeof rawBranch === "string") {
    const match = BRANCH_NAMES_MAP[rawBranch];
    return match || { ar: rawBranch, en: rawBranch };
  }
  if (typeof rawBranch === "object") {
    if (rawBranch.id && BRANCH_NAMES_MAP[rawBranch.id]) {
      const match = BRANCH_NAMES_MAP[rawBranch.id];
      if (match) return match;
    }
    const ar = rawBranch.ar || (typeof rawBranch.name === "object" ? rawBranch.name?.ar : rawBranch.name) || "الفرع الرئيسي";
    const en = rawBranch.en || (typeof rawBranch.name === "object" ? rawBranch.name?.en : rawBranch.name) || "Main Branch";
    return {
      ar: typeof ar === "string" ? ar : "الفرع الرئيسي",
      en: typeof en === "string" ? en : "Main Branch",
      phone: rawBranch.phone || "+20 100 112 0000",
    };
  }
  return { ar: "الفرع الرئيسي", en: "Main Branch" };
}

export function generateRealisticPosSeedOrders(): AdminPosOrder[] {
  const seed: AdminPosOrder[] = [];
  const now = new Date();

  const branches = [
    { id: "korba", name: { ar: "فرع الكوربة — مصر الجديدة", en: "Korba — Heliopolis" }, cashier: "أحمد فريد" },
    { id: "maadi", name: { ar: "فرع المعادي — شارع النصر", en: "Maadi — Al-Nasr St." }, cashier: "سارة محمود" },
    { id: "tagamoa", name: { ar: "فرع التجمع الخامس — التسعين", en: "New Cairo — 90th St." }, cashier: "كريم شريف" },
    { id: "sheikh_zayed", name: { ar: "فرع الشيخ زايد — أمريكانا بلازا", en: "Sheikh Zayed" }, cashier: "مصطفى كامل" },
    { id: "abbas", name: { ar: "فرع عباس العقاد — مدينة نصر", en: "Abbas El-Akkad — Nasr City" }, cashier: "إسلام يحيى" },
    { id: "wost_elbalad", name: { ar: "فرع وسط البلد — طلعت حرب", en: "Downtown — Talaat Harb" }, cashier: "حسام حسن" },
    { id: "faisal", name: { ar: "فرع فيصل — شارع فيصل الرئيسي", en: "Faisal Main St." }, cashier: "ياسر إبراهيم" },
    { id: "alex", name: { ar: "فرع الإسكندرية — سموحة", en: "Alexandria — Smouha" }, cashier: "مروان طارق" },
    { id: "khosoos", name: { ar: "فرع الخصوص — القليوبية", en: "El-Khosoos" }, cashier: "محمد فتحي" }
  ];

  const menuPresets = [
    {
      items: [
        { id: "i-1", sku: "SKU-OM-ALI", name: { ar: "طاجن أم علي بالمكسرات والقشطة", en: "Claypot Om Ali Nuts & Cream" }, quantity: 2, unitPrice: 110, totalPrice: 220 },
        { id: "i-2", sku: "SKU-QASH", name: { ar: "قشطوطة مانجو ولوتس", en: "Qashtouta Mango & Lotus" }, quantity: 1, unitPrice: 125, totalPrice: 125 }
      ],
      total: 345,
      platform: "direct",
      method: "cash"
    },
    {
      items: [
        { id: "i-3", sku: "SKU-MIX-SHARQI", name: { ar: "طبق مشكل حلويات شرقية فاخرة 1 كجم", en: "Luxury Oriental Mix Platter 1kg" }, quantity: 1, unitPrice: 260, totalPrice: 260 },
        { id: "i-4", sku: "SKU-KON-NAB", name: { ar: "صينية كنافة نابلسية بالجبنة الساخنة", en: "Hot Cheese Nabulsi Konafa" }, quantity: 1, unitPrice: 310, totalPrice: 310 }
      ],
      total: 570,
      platform: "talabat",
      method: "card"
    },
    {
      items: [
        { id: "i-5", sku: "SKU-FATTA-KIN", name: { ar: "كاسات فتة كندر ونوتيلا مميزة", en: "Signature Kinder & Nutella Fatta" }, quantity: 3, unitPrice: 85, totalPrice: 255 },
        { id: "i-6", sku: "SKU-ROZ-FORN", name: { ar: "أرز باللبن فرن بالقشطة البلدي", en: "Oven Baked Rice Pudding with Cream" }, quantity: 2, unitPrice: 65, totalPrice: 130 }
      ],
      total: 385,
      platform: "direct",
      method: "wallet"
    },
    {
      items: [
        { id: "i-7", sku: "SKU-BASBOUSA", name: { ar: "صينية بسبوسة بالسمن البلدي والبندق", en: "Ghee & Hazelnut Basbousa Tray" }, quantity: 1, unitPrice: 195, totalPrice: 195 },
        { id: "i-8", sku: "SKU-OM-ALI", name: { ar: "طاجن أم علي بالمكسرات والقشطة", en: "Claypot Om Ali Nuts & Cream" }, quantity: 1, unitPrice: 110, totalPrice: 110 }
      ],
      total: 305,
      platform: "elmenus",
      method: "cash"
    },
    {
      items: [
        { id: "i-9", sku: "SKU-LOTUS-CAKE", name: { ar: "تورتة لوتس وكريمة بلدي حجم عائلي", en: "Family Lotus & Cream Cake" }, quantity: 1, unitPrice: 420, totalPrice: 420 }
      ],
      total: 420,
      platform: "direct",
      method: "card"
    }
  ];

  let orderSeq = 101;

  // Extract current Cairo local hour and minute to ensure today's seed orders never exist in the future
  const cairoParts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Africa/Cairo",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(now);
  const cairoH = Number(cairoParts.find((p) => p.type === "hour")?.value || 0);
  const cairoM = Number(cairoParts.find((p) => p.type === "minute")?.value || 0);
  const currentCairoMinutes = cairoH * 60 + cairoM;
  const storeOpenMinutes = 8 * 60 + 30; // 08:30 AM store opening

  for (let daysAgo = 6; daysAgo >= 0; daysAgo--) {
    let ordersForThisDay = daysAgo === 0 ? 18 : (12 + (daysAgo % 5));
    let elapsedTodayMinutes = 0;

    if (daysAgo === 0) {
      if (currentCairoMinutes <= storeOpenMinutes) {
        ordersForThisDay = 0; // Store has not opened yet today
      } else {
        elapsedTodayMinutes = currentCairoMinutes - storeOpenMinutes;
        // Generate realistic pacing up to the current minute (e.g. 1 order every 12-15 minutes)
        ordersForThisDay = Math.min(18, Math.max(1, Math.floor(elapsedTodayMinutes / 12)));
      }
    }

    for (let j = 0; j < ordersForThisDay; j++) {
      const br = branches[(daysAgo + j) % branches.length];
      const preset = menuPresets[(daysAgo * 3 + j) % menuPresets.length];
      
      const orderDate = new Date(now);
      orderDate.setDate(orderDate.getDate() - daysAgo);

      if (daysAgo === 0) {
        // Today: distribute strictly in the past between 08:30 AM and current Cairo time (up to 2 minutes ago)
        const offset = Math.floor((j / Math.max(1, ordersForThisDay - 1)) * Math.max(1, elapsedTodayMinutes - 2));
        const ordMin = storeOpenMinutes + offset;
        const h = Math.floor(ordMin / 60);
        const m = ordMin % 60;
        orderDate.setHours(h, m, Math.floor(Math.random() * 59), 0);
      } else {
        // Past days: realistic operating hours 09:00 AM to 11:30 PM
        const hour = 9 + Math.floor((j / ordersForThisDay) * 14);
        const minute = (j * 17) % 60;
        orderDate.setHours(hour, minute, Math.floor(Math.random() * 59), 0);
      }

      const dStr = orderDate.toISOString();
      const orderNum = `ORD-${orderDate.getFullYear()}${String(orderDate.getMonth() + 1).padStart(2, "0")}${String(orderDate.getDate()).padStart(2, "0")}-${orderSeq++}`;
      const platInfo = PLATFORM_NAMES_MAP[preset.platform];

      seed.push({
        id: `seed-pos-${orderNum}`,
        orderNumber: orderNum,
        branchId: br.id,
        branchName: br.name,
        cashierId: `usr-${br.id}`,
        cashierName: br.cashier,
        customerName: preset.platform === "direct" ? "عميل صالة / تيك أواي" : `عميل تطبيق ${platInfo?.ar || "توصيل"}`,
        orderType: preset.platform === "direct" ? "takeaway" : "delivery",
        orderPlatform: preset.platform,
        orderPlatformName: platInfo ? platInfo.ar : preset.platform,
        subtotal: Math.round(preset.total / 1.14),
        vatAmount: Math.round(preset.total - preset.total / 1.14),
        discountAmount: 0,
        deliveryFee: preset.platform === "direct" ? 0 : 25,
        total: preset.total + (preset.platform === "direct" ? 0 : 25),
        paymentMethod: preset.method,
        paymentMethodLabel: PAYMENT_METHOD_NAMES_MAP[preset.method]?.ar || "نقداً",
        tenderAmount: preset.total + (preset.platform === "direct" ? 0 : 25),
        changeAmount: 0,
        status: "completed",
        createdAt: dStr,
        formattedDate: formatOrderDateTimeEnglish(dStr),
        items: preset.items.map((it) => ({
          ...it,
          id: `item-${orderNum}-${it.sku}`
        }))
      });
    }
  }

  // Include full audited October 2026 dataset for all Wazeer El-Helw network branches (10 branches)
  const networkOctOrders = generateAllBranchesOctOrders();
  seed.push(...networkOctOrders);

  seed.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  return seed;
}

export let cachedLatestPosOrders: AdminPosOrder[] = [];
let inFlightPosOrdersPromise: Promise<AdminPosOrder[]> | null = null;
let lastFetchedAtMs = 0;
const POS_ORDERS_CACHE_TTL_MS = 20_000;
const posOrdersListeners = new Set<(orders: AdminPosOrder[], syncedAt: Date) => void>();

function notifyPosOrdersListeners(orders: AdminPosOrder[], syncedAt: Date) {
  for (const listener of posOrdersListeners) {
    try {
      listener(orders, syncedAt);
    } catch {}
  }
}

async function fetchAllPaginated(
  table: "pos_orders" | "pos_order_items",
  columns: string,
  orderCol: string,
  maxRows = 50000
): Promise<any[]> {
  const PAGE_SIZE = 1000;
  const firstRes = await (supabase as any)
    .from(table)
    .select(columns, { count: "exact" })
    .order(orderCol, { ascending: false })
    .range(0, PAGE_SIZE - 1);

  if (firstRes.error) {
    console.error(`Supabase ${table} query error:`, firstRes.error);
    return [];
  }

  const firstBatch: any[] = Array.isArray(firstRes.data) ? firstRes.data : [];
  if (firstBatch.length < PAGE_SIZE) return firstBatch;

  const totalCount = Math.min(Number(firstRes.count) || maxRows, maxRows);
  const offsets: number[] = [];
  for (let from = PAGE_SIZE; from < totalCount; from += PAGE_SIZE) {
    offsets.push(from);
  }

  if (offsets.length === 0) return firstBatch;

  const restPages = await Promise.all(
    offsets.map(async (from) => {
      const res = await (supabase as any)
        .from(table)
        .select(columns)
        .order(orderCol, { ascending: false })
        .range(from, from + PAGE_SIZE - 1);
      return Array.isArray(res.data) ? res.data : [];
    })
  );

  return [firstBatch, ...restPages].flat();
}

const POS_ORDERS_COLUMNS =
  "id,order_number,receipt_number,branch_id,cashier_id,cashier_name,customer_name,customer_phone,order_type,order_platform,order_ref_number,table_number,delivery_notes,subtotal,tax_amount,discount_amount,delivery_fee,total,payment_method,tender_amount,change_amount,status,created_at,updated_at";

export async function fetchLivePosOrders(force = false): Promise<AdminPosOrder[]> {
  if (!force && cachedLatestPosOrders.length > 0 && Date.now() - lastFetchedAtMs < POS_ORDERS_CACHE_TTL_MS) {
    return cachedLatestPosOrders;
  }
  if (inFlightPosOrdersPromise) return inFlightPosOrdersPromise;

  inFlightPosOrdersPromise = (async () => {
    try {
      // Fetch pos_orders and pos_order_items separately in parallel (avoids slow PostgREST lateral join with RLS)
      const [dbOrders, dbItems] = await Promise.all([
        fetchAllPaginated("pos_orders", POS_ORDERS_COLUMNS, "created_at", 50000),
        fetchAllPaginated(
          "pos_order_items",
          "id,order_id,sku,name_ar,name_en,quantity,unit_price,total_price,notes",
          "id",
          100000
        ),
      ]);

      if (dbOrders.length === 0 && cachedLatestPosOrders.length > 0) {
        return cachedLatestPosOrders;
      }

      const itemsByOrderId = new Map<string, PosOrderItemRecord[]>();
      for (const it of dbItems) {
        const oid = String(it.order_id || "");
        if (!oid) continue;
        const list = itemsByOrderId.get(oid) ?? [];
        list.push({
          id: it.id || `item-${Math.random()}`,
          sku: it.sku || "SKU-001",
          name: parseItemName(it.name_ar ? { ar: it.name_ar, en: it.name_en || it.name_ar } : it.sku),
          quantity: Math.max(1, Number(it.quantity) || 1),
          unitPrice: Number(it.unit_price) || 0,
          totalPrice: Number(it.total_price || (it.quantity * it.unit_price) || 0),
          notes: it.notes || undefined,
        });
        itemsByOrderId.set(oid, list);
      }

      const mappedDbOrders: AdminPosOrder[] = [];

      for (const row of dbOrders) {
        const brInfo = parseBranchInfo(row.branch_id);
        const items: PosOrderItemRecord[] = itemsByOrderId.get(String(row.id)) ?? [];

        const plat = row.order_platform || "direct";
        const platInfo = PLATFORM_NAMES_MAP[plat];

        mappedDbOrders.push({
          id: row.id || `ord-${Math.random()}`,
          orderNumber: row.order_number || row.id || "INV-POS",
          receiptNumber: row.receipt_number != null ? Number(row.receipt_number) : undefined,
          branchId: String(row.branch_id || "korba"),
          branchName: brInfo,
          cashierId: String(row.cashier_id || "usr_101"),
          cashierName: String(row.cashier_name || "كاشير مناوب"),
          customerName: String(row.customer_name || "عميل نقدي / صالة"),
          customerPhone: row.customer_phone || undefined,
          orderType: row.order_type || "takeaway",
          orderPlatform: plat,
          orderPlatformName: platInfo ? platInfo.ar : plat,
          orderRefNumber: row.order_ref_number || undefined,
          tableNumber: row.table_number || undefined,
          deliveryNotes: row.delivery_notes || undefined,
          subtotal: Number(row.subtotal) || 0,
          vatAmount: Number(row.tax_amount) || 0,
          discountAmount: Number(row.discount_amount) || 0,
          deliveryFee: Number(row.delivery_fee) || 0,
          total: Number(row.total) || 0,
          paymentMethod: row.payment_method || "cash",
          paymentMethodLabel: PAYMENT_METHOD_NAMES_MAP[row.payment_method]?.ar || row.payment_method || "نقداً",
          paymentMethodLocked: Boolean(
            row.updated_at &&
            row.created_at &&
            new Date(row.updated_at).getTime() - new Date(row.created_at).getTime() >= 2000
          ),
          tenderAmount: Number(row.tender_amount || row.total || 0),
          changeAmount: Number(row.change_amount || 0),
          status: row.status || "completed",
          createdAt: row.created_at || new Date().toISOString(),
          formattedDate: formatOrderDateTimeEnglish(row.created_at || Date.now()),
          items,
        });
      }

      // Strictly reflect real live database orders (no fake/seed fallback when DB is empty)
      mappedDbOrders.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

      cachedLatestPosOrders = mappedDbOrders;
      lastFetchedAtMs = Date.now();
      notifyPosOrdersListeners(mappedDbOrders, new Date(lastFetchedAtMs));
      return mappedDbOrders;
    } catch (e: any) {
      console.error("Error fetching live POS orders:", e);
      return cachedLatestPosOrders;
    } finally {
      inFlightPosOrdersPromise = null;
    }
  })();

  return inFlightPosOrdersPromise;
}

export function getLatestPosOrders(): AdminPosOrder[] {
  return cachedLatestPosOrders;
}

export function usePosOrdersStore(options?: { autoRefresh?: boolean }) {
  const autoRefresh = options?.autoRefresh ?? true;
  const [orders, setOrders] = useState<AdminPosOrder[]>(cachedLatestPosOrders);
  const [loading, setLoading] = useState(cachedLatestPosOrders.length === 0);
  const [refreshing, setRefreshing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(
    lastFetchedAtMs > 0 ? new Date(lastFetchedAtMs) : null
  );
  const [error, setError] = useState<string | null>(null);
  const isFetchingRef = useRef(false);

  const fetchPosOrders = useCallback(async (silent = false, force = false) => {
    if (isFetchingRef.current) return;
    if (!force && cachedLatestPosOrders.length > 0 && Date.now() - lastFetchedAtMs < POS_ORDERS_CACHE_TTL_MS) {
      setOrders(cachedLatestPosOrders);
      setLoading(false);
      if (lastFetchedAtMs > 0) setLastSyncedAt(new Date(lastFetchedAtMs));
      return;
    }
    isFetchingRef.current = true;
    try {
      if (!silent && cachedLatestPosOrders.length === 0) setLoading(true);
      setRefreshing(true);
      setError(null);
      const data = await fetchLivePosOrders(force);
      setOrders(data);
      setLastSyncedAt(new Date());
    } catch (e: any) {
      console.error("Error fetching POS orders for admin panel:", e);
      setError(e.message || "Failed to load POS orders");
    } finally {
      isFetchingRef.current = false;
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const listener = (nextOrders: AdminPosOrder[], syncedAt: Date) => {
      setOrders(nextOrders);
      setLastSyncedAt(syncedAt);
      setLoading(false);
    };
    posOrdersListeners.add(listener);

    fetchPosOrders(cachedLatestPosOrders.length > 0, false);

    if (!autoRefresh) {
      return () => {
        posOrdersListeners.delete(listener);
      };
    }

    let realtimeTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleRefresh = () => {
      if (realtimeTimer) clearTimeout(realtimeTimer);
      realtimeTimer = setTimeout(() => {
        fetchPosOrders(true, true);
      }, 1500);
    };

    // Unique subscription channel to prevent Supabase duplicate channel errors
    const channelId = `pos_orders_${Math.random().toString(36).slice(2, 8)}`;
    const channel = supabase
      .channel(channelId)
      .on("postgres_changes", { event: "*", schema: "public", table: "pos_orders" }, scheduleRefresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "pos_order_items" }, scheduleRefresh)
      .subscribe();

    // Gentle fallback poll every 60 seconds when tab is visible (Realtime already handles live inserts)
    const pollInterval = setInterval(() => {
      if (typeof document === "undefined" || document.visibilityState !== "hidden") {
        fetchPosOrders(true, true);
      }
    }, 60000);

    const handleVisibilityOrFocus = () => {
      if (
        (typeof document === "undefined" || document.visibilityState !== "hidden") &&
        Date.now() - lastFetchedAtMs > 30000
      ) {
        fetchPosOrders(true, true);
      }
    };
    if (typeof window !== "undefined") {
      window.addEventListener("focus", handleVisibilityOrFocus);
      document.addEventListener("visibilitychange", handleVisibilityOrFocus);
    }

    return () => {
      posOrdersListeners.delete(listener);
      if (realtimeTimer) clearTimeout(realtimeTimer);
      clearInterval(pollInterval);
      if (typeof window !== "undefined") {
        window.removeEventListener("focus", handleVisibilityOrFocus);
        document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
      }
      try {
        supabase.removeChannel(channel);
      } catch {}
    };
  }, [fetchPosOrders, autoRefresh]);

  // Computed summary metrics
  const metrics = useMemo(() => {
    const totalSales = orders.reduce((sum, o) => sum + (Number(o.total) || 0), 0);
    const totalCount = orders.length;
    const avgTicket = totalCount > 0 ? totalSales / totalCount : 0;
    const aggregatorOrders = orders.filter((o) => o.orderPlatform !== "direct").length;
    const cashSales = orders.filter((o) => o.paymentMethod === "cash").reduce((s, o) => s + (Number(o.total) || 0), 0);
    const cardSales = orders.filter((o) => o.paymentMethod === "card" || o.paymentMethod === "wallet").reduce((s, o) => s + (Number(o.total) || 0), 0);

    return {
      totalSales,
      totalCount,
      avgTicket,
      aggregatorOrders,
      cashSales,
      cardSales,
    };
  }, [orders]);

  // Update payment method for an order (one-time only) and adjust open shift breakdown if applicable
  const updateOrderPaymentMethod = useCallback(
    async (orderId: string, newMethod: string): Promise<{ ok: boolean; error?: string }> => {
      const target = orders.find((o) => o.id === orderId);
      if (target?.paymentMethodLocked) {
        return { ok: false, error: "تم تغيير طريقة الدفع مسبقاً (مسموح مرة واحدة فقط)" };
      }
      const oldMethod = target?.paymentMethod || "";
      if (!newMethod || oldMethod === newMethod) {
        return { ok: true };
      }

      const createdMs = target?.createdAt ? new Date(target.createdAt).getTime() : 0;
      const lockedUpdatedAt = new Date(Math.max(Date.now(), createdMs + 5000)).toISOString();

      const { error: updateErr } = await supabase
        .from("pos_orders")
        .update({
          payment_method: newMethod,
          updated_at: lockedUpdatedAt,
        })
        .eq("id", orderId);

      if (updateErr) {
        console.error("Failed to update payment_method:", updateErr);
        return { ok: false, error: updateErr.message };
      }

      // Optimistically update local state immediately and lock further edits
      const newLabel = PAYMENT_METHOD_NAMES_MAP[newMethod]?.ar || newMethod;
      setOrders((prev) =>
        prev.map((o) =>
          o.id === orderId
            ? { ...o, paymentMethod: newMethod, paymentMethodLabel: newLabel, paymentMethodLocked: true }
            : o
        )
      );

      // Best-effort adjust open shift cash/card/wallet breakdown when bucket changes
      if (target && target.branchId && target.cashierId) {
        try {
          const toBucket = (m: string): "cash" | "card" | "wallet" | "other" => {
            const x = m.toLowerCase();
            if (x === "cash") return "cash";
            if (x === "card" || x === "visa" || x === "valu") return "card";
            if (x === "wallet" || x === "fawry") return "wallet";
            return "other";
          };
          const oldB = toBucket(oldMethod);
          const newB = toBucket(newMethod);
          const amt = Number(target.total) || 0;
          if (oldB !== newB && amt > 0) {
            const { data: openShift } = await supabase
              .from("pos_shifts")
              .select("id, cash_sales, card_sales, wallet_sales")
              .eq("branch_id", target.branchId)
              .eq("cashier_id", target.cashierId)
              .eq("status", "open")
              .limit(1)
              .maybeSingle();

            if (openShift?.id) {
              let cashSales = Number(openShift.cash_sales) || 0;
              let cardSales = Number(openShift.card_sales) || 0;
              let walletSales = Number(openShift.wallet_sales) || 0;
              if (oldB === "cash") cashSales = Math.max(0, cashSales - amt);
              else if (oldB === "card") cardSales = Math.max(0, cardSales - amt);
              else if (oldB === "wallet") walletSales = Math.max(0, walletSales - amt);

              if (newB === "cash") cashSales += amt;
              else if (newB === "card") cardSales += amt;
              else if (newB === "wallet") walletSales += amt;

              await supabase
                .from("pos_shifts")
                .update({
                  cash_sales: cashSales,
                  card_sales: cardSales,
                  wallet_sales: walletSales,
                  updated_at: new Date().toISOString(),
                })
                .eq("id", openShift.id);
            }
          }
        } catch (err) {
          console.warn("Shift payment breakdown adjustment skipped:", err);
        }
      }

      return { ok: true };
    },
    [orders]
  );

  const refresh = useCallback(() => fetchPosOrders(false, true), [fetchPosOrders]);

  return {
    orders,
    loading,
    refreshing,
    lastSyncedAt,
    error,
    metrics,
    refresh,
    updateOrderPaymentMethod,
  };
}
