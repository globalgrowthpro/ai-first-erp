import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";

export type CallCenterOrderStatus =
  | "draft"
  | "new"
  | "accepted"
  | "preparing"
  | "out_for_delivery"
  | "delivered"
  | "cancelled"
  | "returned";

export interface DeliveryZone {
  id: string;
  nameAr: string;
  nameEn: string;
  branchId: string;
  branchNameAr: string;
  branchNameEn: string;
  deliveryFee: number;
  isActive: boolean;
  updatedBy?: string | undefined;
  updatedAt: string;
}

export interface CallCenterOrderItem {
  productId: string;
  sku: string;
  nameAr: string;
  nameEn: string;
  qty: number;
  unitPrice: number;
  discount: number;
  total: number;
}

export interface CallCenterEditLog {
  type: "create" | "edit" | "status" | "cancel" | "return" | "cash";
  actor: string;
  actorRole?: string | undefined;
  at: string;
  details: string;
}

export interface CallCenterOrder {
  id: string;
  orderNumber: string;
  customerId?: string | undefined;
  customerName: string;
  phonePrimary: string;
  phoneSecondary?: string | undefined;
  address: string;
  building?: string | undefined;
  floor?: string | undefined;
  apartment?: string | undefined;
  landmark?: string | undefined;
  zoneId?: string | undefined;
  zoneNameAr?: string | undefined;
  zoneNameEn?: string | undefined;
  branchId: string;
  branchNameAr: string;
  branchNameEn: string;
  status: CallCenterOrderStatus;
  items: CallCenterOrderItem[];
  subtotal: number;
  discountType: "fixed" | "percent";
  discountValue: number;
  discountAmount: number;
  deliveryFee: number;
  deliveryDiscount: number;
  totalAmount: number;
  paymentMethod: string;
  isCashed: boolean;
  cashedAt?: string | undefined;
  cashedBy?: string | undefined;
  notes?: string | undefined;
  cancelReason?: string | undefined;
  returnReason?: string | undefined;
  agentId?: string | undefined;
  agentName: string;
  driverName?: string | undefined;
  editHistory: CallCenterEditLog[];
  createdAt: string;
  updatedAt: string;
}

const DEFAULT_ZONES: DeliveryZone[] = [
  // Heliopolis & Nasr City
  {
    id: "zone-korba",
    nameAr: "مصر الجديدة — الكوربة",
    nameEn: "Heliopolis — Korba",
    branchId: "korba",
    branchNameAr: "فرع الكوربة — مصر الجديدة",
    branchNameEn: "Korba — Heliopolis Branch",
    deliveryFee: 25,
    isActive: true,
    updatedAt: new Date().toISOString(),
  },
  {
    id: "zone-merghany",
    nameAr: "مصر الجديدة — الميرغني",
    nameEn: "Heliopolis — El-Merghany",
    branchId: "korba",
    branchNameAr: "فرع الكوربة — مصر الجديدة",
    branchNameEn: "Korba — Heliopolis Branch",
    deliveryFee: 25,
    isActive: true,
    updatedAt: new Date().toISOString(),
  },
  {
    id: "zone-roxy",
    nameAr: "روكسي",
    nameEn: "Roxy",
    branchId: "korba",
    branchNameAr: "فرع الكوربة — مصر الجديدة",
    branchNameEn: "Korba — Heliopolis Branch",
    deliveryFee: 25,
    isActive: true,
    updatedAt: new Date().toISOString(),
  },
  {
    id: "zone-masaken-sheraton",
    nameAr: "مساكن شيراتون",
    nameEn: "Sheraton Heliopolis",
    branchId: "korba",
    branchNameAr: "فرع الكوربة — مصر الجديدة",
    branchNameEn: "Korba — Heliopolis Branch",
    deliveryFee: 30,
    isActive: true,
    updatedAt: new Date().toISOString(),
  },
  {
    id: "zone-nasr-city",
    nameAr: "مدينة نصر",
    nameEn: "Nasr City",
    branchId: "abbas",
    branchNameAr: "فرع عباس العقاد — مدينة نصر",
    branchNameEn: "Abbas El-Akkad — Nasr City Branch",
    deliveryFee: 25,
    isActive: true,
    updatedAt: new Date().toISOString(),
  },
  {
    id: "zone-abbas-akkad",
    nameAr: "عباس العقاد",
    nameEn: "Abbas El-Akkad",
    branchId: "abbas",
    branchNameAr: "فرع عباس العقاد — مدينة نصر",
    branchNameEn: "Abbas El-Akkad — Nasr City Branch",
    deliveryFee: 20,
    isActive: true,
    updatedAt: new Date().toISOString(),
  },
  {
    id: "zone-makram-ebeid",
    nameAr: "مكرم عبيد",
    nameEn: "Makram Ebeid",
    branchId: "abbas",
    branchNameAr: "فرع عباس العقاد — مدينة نصر",
    branchNameEn: "Abbas El-Akkad — Nasr City Branch",
    deliveryFee: 25,
    isActive: true,
    updatedAt: new Date().toISOString(),
  },
  {
    id: "zone-mostafa-nahas",
    nameAr: "مصطفى النحاس",
    nameEn: "Mostafa El-Nahas",
    branchId: "abbas",
    branchNameAr: "فرع عباس العقاد — مدينة نصر",
    branchNameEn: "Abbas El-Akkad — Nasr City Branch",
    deliveryFee: 25,
    isActive: true,
    updatedAt: new Date().toISOString(),
  },
  {
    id: "zone-zahraa-nasr-city",
    nameAr: "زهراء مدينة نصر",
    nameEn: "Zahraa Nasr City",
    branchId: "abbas",
    branchNameAr: "فرع عباس العقاد — مدينة نصر",
    branchNameEn: "Abbas El-Akkad — Nasr City Branch",
    deliveryFee: 30,
    isActive: true,
    updatedAt: new Date().toISOString(),
  },
  // Helmeya & Khosoos & East Cairo
  {
    id: "zone-helmeya",
    nameAr: "حلمية الزيتون",
    nameEn: "Helmeyat El-Zaitoun",
    branchId: "helmeya",
    branchNameAr: "فرع الحلمية — حلمية الزيتون",
    branchNameEn: "Helmeya Branch",
    deliveryFee: 20,
    isActive: true,
    updatedAt: new Date().toISOString(),
  },
  {
    id: "zone-matareya",
    nameAr: "المطرية",
    nameEn: "El-Matareya",
    branchId: "helmeya",
    branchNameAr: "فرع الحلمية — حلمية الزيتون",
    branchNameEn: "Helmeya Branch",
    deliveryFee: 25,
    isActive: true,
    updatedAt: new Date().toISOString(),
  },
  {
    id: "zone-ain-shams",
    nameAr: "عين شمس",
    nameEn: "Ain Shams",
    branchId: "helmeya",
    branchNameAr: "فرع الحلمية — حلمية الزيتون",
    branchNameEn: "Helmeya Branch",
    deliveryFee: 25,
    isActive: true,
    updatedAt: new Date().toISOString(),
  },
  {
    id: "zone-alf-maskan",
    nameAr: "ألف مسكن",
    nameEn: "Alf Maskan",
    branchId: "helmeya",
    branchNameAr: "فرع الحلمية — حلمية الزيتون",
    branchNameEn: "Helmeya Branch",
    deliveryFee: 25,
    isActive: true,
    updatedAt: new Date().toISOString(),
  },
  {
    id: "zone-khosoos",
    nameAr: "الخصوص",
    nameEn: "El-Khosoos",
    branchId: "khosoos",
    branchNameAr: "فرع الخصوص — القليوبية",
    branchNameEn: "Khosoos Branch",
    deliveryFee: 20,
    isActive: true,
    updatedAt: new Date().toISOString(),
  },
  {
    id: "zone-marg",
    nameAr: "المرج",
    nameEn: "El-Marg",
    branchId: "khosoos",
    branchNameAr: "فرع الخصوص — القليوبية",
    branchNameEn: "Khosoos Branch",
    deliveryFee: 25,
    isActive: true,
    updatedAt: new Date().toISOString(),
  },
  // Maadi & Dar El Salam
  {
    id: "zone-maadi",
    nameAr: "المعادي — شارع النصر",
    nameEn: "Maadi — El-Nasr St",
    branchId: "maadi",
    branchNameAr: "فرع المعادي — شارع النصر",
    branchNameEn: "Maadi Branch",
    deliveryFee: 25,
    isActive: true,
    updatedAt: new Date().toISOString(),
  },
  {
    id: "zone-maadi-degla",
    nameAr: "دجلة المعادي",
    nameEn: "Degla Maadi",
    branchId: "maadi",
    branchNameAr: "فرع المعادي — شارع النصر",
    branchNameEn: "Maadi Branch",
    deliveryFee: 25,
    isActive: true,
    updatedAt: new Date().toISOString(),
  },
  {
    id: "zone-zahraa-maadi",
    nameAr: "زهراء المعادي",
    nameEn: "Zahraa El-Maadi",
    branchId: "maadi",
    branchNameAr: "فرع المعادي — شارع النصر",
    branchNameEn: "Maadi Branch",
    deliveryFee: 30,
    isActive: true,
    updatedAt: new Date().toISOString(),
  },
  {
    id: "zone-hadayek-maadi",
    nameAr: "حدائق المعادي",
    nameEn: "Hadayek El-Maadi",
    branchId: "dar_elsalam",
    branchNameAr: "فرع دار السلام — الكورنيش",
    branchNameEn: "Dar El Salam Branch",
    deliveryFee: 25,
    isActive: true,
    updatedAt: new Date().toISOString(),
  },
  {
    id: "zone-dar-el-salam",
    nameAr: "دار السلام — الكورنيش",
    nameEn: "Dar El Salam — Corniche",
    branchId: "dar_elsalam",
    branchNameAr: "فرع دار السلام — الكورنيش",
    branchNameEn: "Dar El Salam Branch",
    deliveryFee: 20,
    isActive: true,
    updatedAt: new Date().toISOString(),
  },
  // New Cairo / Tagamoa / Rehab / Madinaty / Shorouk / Obour
  {
    id: "zone-tagamoa",
    nameAr: "التجمع الخامس",
    nameEn: "New Cairo — 5th Settlement",
    branchId: "tagamoa",
    branchNameAr: "فرع التجمع الخامس — التسعين",
    branchNameEn: "5th Settlement Branch",
    deliveryFee: 35,
    isActive: true,
    updatedAt: new Date().toISOString(),
  },
  {
    id: "zone-tagamoa-1",
    nameAr: "التجمع الأول",
    nameEn: "1st Settlement",
    branchId: "tagamoa",
    branchNameAr: "فرع التجمع الخامس — التسعين",
    branchNameEn: "5th Settlement Branch",
    deliveryFee: 35,
    isActive: true,
    updatedAt: new Date().toISOString(),
  },
  {
    id: "zone-rehab",
    nameAr: "الرحاب",
    nameEn: "Al Rehab City",
    branchId: "tagamoa",
    branchNameAr: "فرع التجمع الخامس — التسعين",
    branchNameEn: "5th Settlement Branch",
    deliveryFee: 40,
    isActive: true,
    updatedAt: new Date().toISOString(),
  },
  {
    id: "zone-shorouk",
    nameAr: "مدينة الشروق",
    nameEn: "El Shorouk City",
    branchId: "tagamoa",
    branchNameAr: "فرع التجمع الخامس — التسعين",
    branchNameEn: "5th Settlement Branch",
    deliveryFee: 45,
    isActive: true,
    updatedAt: new Date().toISOString(),
  },
  {
    id: "zone-madinaty",
    nameAr: "مدينتي",
    nameEn: "Madinaty",
    branchId: "tagamoa",
    branchNameAr: "فرع التجمع الخامس — التسعين",
    branchNameEn: "5th Settlement Branch",
    deliveryFee: 45,
    isActive: true,
    updatedAt: new Date().toISOString(),
  },
  {
    id: "zone-obour",
    nameAr: "مدينة العبور",
    nameEn: "Obour City",
    branchId: "khosoos",
    branchNameAr: "فرع الخصوص — القليوبية",
    branchNameEn: "Khosoos Branch",
    deliveryFee: 35,
    isActive: true,
    updatedAt: new Date().toISOString(),
  },
  // Downtown / Zamalek
  {
    id: "zone-downtown",
    nameAr: "وسط البلد — التحرير",
    nameEn: "Downtown — Tahrir",
    branchId: "wost_elbalad",
    branchNameAr: "فرع وسط البلد",
    branchNameEn: "Downtown Branch",
    deliveryFee: 25,
    isActive: true,
    updatedAt: new Date().toISOString(),
  },
  {
    id: "zone-zamalek",
    nameAr: "الزمالك",
    nameEn: "Zamalek",
    branchId: "wost_elbalad",
    branchNameAr: "فرع وسط البلد",
    branchNameEn: "Downtown Branch",
    deliveryFee: 30,
    isActive: true,
    updatedAt: new Date().toISOString(),
  },
  {
    id: "zone-shoubra",
    nameAr: "شبرا مصر",
    nameEn: "Shoubra",
    branchId: "wost_elbalad",
    branchNameAr: "فرع وسط البلد",
    branchNameEn: "Downtown Branch",
    deliveryFee: 25,
    isActive: true,
    updatedAt: new Date().toISOString(),
  },
  // Giza / Mohandessin / Dokki / Haram / Khatm El Mursaleen
  {
    id: "zone-giza-square",
    nameAr: "ميدان الجيزة",
    nameEn: "Giza Square",
    branchId: "giza",
    branchNameAr: "فرع الجيزة — ميدان الجيزة",
    branchNameEn: "Giza Square Branch",
    deliveryFee: 20,
    isActive: true,
    updatedAt: new Date().toISOString(),
  },
  {
    id: "zone-dokki",
    nameAr: "الدقي",
    nameEn: "Dokki",
    branchId: "giza",
    branchNameAr: "فرع الجيزة — ميدان الجيزة",
    branchNameEn: "Giza Square Branch",
    deliveryFee: 25,
    isActive: true,
    updatedAt: new Date().toISOString(),
  },
  {
    id: "zone-giza-lebanon",
    nameAr: "ميدان لبنان — المهندسين",
    nameEn: "Lebanon Square — Mohandessin",
    branchId: "giza",
    branchNameAr: "فرع الجيزة — ميدان الجيزة",
    branchNameEn: "Giza Square Branch",
    deliveryFee: 30,
    isActive: true,
    updatedAt: new Date().toISOString(),
  },
  {
    id: "zone-faisal",
    nameAr: "شارع فيصل",
    nameEn: "Faisal Street",
    branchId: "br-368",
    branchNameAr: "فرع خاتم المرسلين",
    branchNameEn: "Khatm El Mursaleen Branch",
    deliveryFee: 25,
    isActive: true,
    updatedAt: new Date().toISOString(),
  },
  {
    id: "zone-haram",
    nameAr: "الهرم — خاتم المرسلين",
    nameEn: "El Haram — Khatm El Mursaleen",
    branchId: "br-368",
    branchNameAr: "فرع خاتم المرسلين",
    branchNameEn: "Khatm El Mursaleen Branch",
    deliveryFee: 25,
    isActive: true,
    updatedAt: new Date().toISOString(),
  },
  {
    id: "zone-hadayek-ahram",
    nameAr: "حدائق الأهرام — البوابة الثانية",
    nameEn: "Hadayek El Ahram — Gate 2",
    branchId: "ahram_gardens",
    branchNameAr: "فرع حدائق الأهرام — البوابة الثانية",
    branchNameEn: "Hadayek El Ahram Branch",
    deliveryFee: 25,
    isActive: true,
    updatedAt: new Date().toISOString(),
  },
  // 6th of October & Sheikh Zayed
  {
    id: "zone-hosary",
    nameAr: "6 أكتوبر — الحصري",
    nameEn: "6th of October — Hosary",
    branchId: "hosary",
    branchNameAr: "فرع الحصري — 6 أكتوبر",
    branchNameEn: "Hosary — 6th October Branch",
    deliveryFee: 30,
    isActive: true,
    updatedAt: new Date().toISOString(),
  },
  {
    id: "zone-hadayek-october",
    nameAr: "حدائق أكتوبر — زويل",
    nameEn: "Hadayek October — Zewail",
    branchId: "october_gardens",
    branchNameAr: "فرع حدائق أكتوبر — زويل",
    branchNameEn: "Hadayek October Branch",
    deliveryFee: 30,
    isActive: true,
    updatedAt: new Date().toISOString(),
  },
  {
    id: "zone-sheikh-zayed",
    nameAr: "الشيخ زايد — أمريكانا بلازا",
    nameEn: "Sheikh Zayed — Americana Plaza",
    branchId: "sheikh_zayed",
    branchNameAr: "فرع الشيخ زايد — أمريكانا بلازا",
    branchNameEn: "Sheikh Zayed Branch",
    deliveryFee: 35,
    isActive: true,
    updatedAt: new Date().toISOString(),
  },
  // Outside Greater Cairo
  {
    id: "zone-tenth-ramadan",
    nameAr: "العاشر من رمضان — صيدناوي",
    nameEn: "10th of Ramadan — Sednawi",
    branchId: "tenth_ramadan",
    branchNameAr: "فرع العاشر — صيدناوي والمصنع المركزي",
    branchNameEn: "10th of Ramadan Branch",
    deliveryFee: 25,
    isActive: true,
    updatedAt: new Date().toISOString(),
  },
  {
    id: "zone-benha",
    nameAr: "بنها — الإشارة والفلل",
    nameEn: "Benha — El-Eshara & El-Felal",
    branchId: "banha",
    branchNameAr: "فرع بنها — الإشارة والفلل",
    branchNameEn: "Benha Branch",
    deliveryFee: 25,
    isActive: true,
    updatedAt: new Date().toISOString(),
  },
  {
    id: "zone-mansoura",
    nameAr: "المنصورة — المشاية",
    nameEn: "Mansoura — El-Mashaya",
    branchId: "mansoura",
    branchNameAr: "فرع المنصورة — المشاية",
    branchNameEn: "Mansoura Branch",
    deliveryFee: 25,
    isActive: true,
    updatedAt: new Date().toISOString(),
  },
  {
    id: "zone-alex-smouha",
    nameAr: "الإسكندرية — سموحة",
    nameEn: "Alexandria — Smouha",
    branchId: "alex",
    branchNameAr: "فرع الإسكندرية — سموحة (فرنشايز)",
    branchNameEn: "Alexandria — Smouha Branch",
    deliveryFee: 30,
    isActive: true,
    updatedAt: new Date().toISOString(),
  },
];

const ZONES_STORAGE_KEY = "wazeer_cc_delivery_zones_v1";
const ORDERS_STORAGE_KEY = "wazeer_cc_orders_v1";

let zonesCache: DeliveryZone[] = DEFAULT_ZONES;
let ordersCache: CallCenterOrder[] = [];
let initialized = false;
let storageBound = false;
const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

function loadLocal() {
  if (typeof window === "undefined") return;
  try {
    const rawZ = localStorage.getItem(ZONES_STORAGE_KEY);
    if (rawZ) {
      const parsed = JSON.parse(rawZ);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const merged: DeliveryZone[] = [...parsed];
        const existingKeys = new Set(
          merged.flatMap((z) => [
            String(z.id || "").toLowerCase(),
            String(z.nameAr || "").trim().toLowerCase(),
          ])
        );
        for (const dz of DEFAULT_ZONES) {
          if (
            !existingKeys.has(dz.id.toLowerCase()) &&
            !existingKeys.has(dz.nameAr.trim().toLowerCase())
          ) {
            merged.push(dz);
          }
        }
        zonesCache = merged;
      }
    }
  } catch {
    // ignore
  }
  try {
    const rawO = localStorage.getItem(ORDERS_STORAGE_KEY);
    if (rawO) {
      const parsed = JSON.parse(rawO);
      if (Array.isArray(parsed)) ordersCache = parsed;
    }
  } catch {
    // ignore
  }
}

function saveLocal() {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(ZONES_STORAGE_KEY, JSON.stringify(zonesCache));
    localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(ordersCache));
  } catch {
    // ignore quota errors
  }
}

async function fetchAllFromSupabase() {
  try {
    const [zRes, oRes] = await Promise.all([
      (supabase as any).from("delivery_zones").select("*").order("created_at", { ascending: true }),
      (supabase as any)
        .from("call_center_orders")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(500),
    ]);

    if (!zRes.error && Array.isArray(zRes.data) && zRes.data.length > 0) {
      zonesCache = zRes.data.map((r: any) => ({
        id: r.id,
        nameAr: r.name_ar,
        nameEn: r.name_en,
        branchId: r.branch_id,
        branchNameAr: r.branch_name_ar,
        branchNameEn: r.branch_name_en,
        deliveryFee: Number(r.delivery_fee || 0),
        isActive: r.is_active !== false,
        updatedBy: r.updated_by || undefined,
        updatedAt: r.updated_at || r.created_at || new Date().toISOString(),
      }));
    }

    if (!oRes.error && Array.isArray(oRes.data)) {
      const mapped: CallCenterOrder[] = oRes.data.map((r: any) => ({
        id: r.id,
        orderNumber: r.order_number,
        customerId: r.customer_id || undefined,
        customerName: r.customer_name,
        phonePrimary: r.phone_primary,
        phoneSecondary: r.phone_secondary || undefined,
        address: r.address,
        building: r.building || undefined,
        floor: r.floor || undefined,
        apartment: r.apartment || undefined,
        landmark: r.landmark || undefined,
        zoneId: r.zone_id || undefined,
        zoneNameAr: r.zone_name_ar || undefined,
        zoneNameEn: r.zone_name_en || undefined,
        branchId: r.branch_id,
        branchNameAr: r.branch_name_ar,
        branchNameEn: r.branch_name_en,
        status: r.status,
        items: Array.isArray(r.items) ? r.items : [],
        subtotal: Number(r.subtotal || 0),
        discountType: r.discount_type === "percent" ? "percent" : "fixed",
        discountValue: Number(r.discount_value || 0),
        discountAmount: Number(r.discount_amount || 0),
        deliveryFee: Number(r.delivery_fee || 0),
        deliveryDiscount: Number(r.delivery_discount || 0),
        totalAmount: Number(r.total_amount || 0),
        paymentMethod: r.payment_method || "cash",
        isCashed: Boolean(r.is_cashed),
        cashedAt: r.cashed_at || undefined,
        cashedBy: r.cashed_by || undefined,
        notes: r.notes || undefined,
        cancelReason: r.cancel_reason || undefined,
        returnReason: r.return_reason || undefined,
        agentId: r.agent_id || undefined,
        agentName: r.agent_name || "Call Center",
        driverName: r.driver_name || undefined,
        editHistory: Array.isArray(r.edit_history) ? r.edit_history : [],
        createdAt: r.created_at,
        updatedAt: r.updated_at || r.created_at,
      }));
      if (mapped.length > 0 || ordersCache.length === 0) {
        ordersCache = mapped;
      }
    }

    saveLocal();
    emit();
  } catch {
    // keep local cache when offline or migration not yet run
  }
}

export function resolveZoneBranch<
  T extends { id: string; code?: string | null; name: { ar: string; en: string } }
>(
  zone: Pick<DeliveryZone, "branchId" | "branchNameAr" | "branchNameEn">,
  branches: T[]
): T | undefined {
  if (!branches || branches.length === 0) return undefined;
  const bid = String(zone.branchId || "").trim().toLowerCase();
  const zAr = String(zone.branchNameAr || "").trim().toLowerCase();
  const zEn = String(zone.branchNameEn || "").trim().toLowerCase();
  const zArShort = zAr.split(/[—–-]/)[0]!.trim();

  return (
    // 1. Exact ID or code match
    branches.find(
      (b) =>
        b.id.toLowerCase() === bid ||
        (b.code && String(b.code).trim().toLowerCase() === bid)
    ) ||
    // 2. Exact Arabic or English name match
    branches.find(
      (b) =>
        b.name.ar.trim().toLowerCase() === zAr ||
        b.name.en.trim().toLowerCase() === zEn
    ) ||
    // 3. Fuzzy branch name / slug match (e.g. "korba" -> "فرع الكوربة — مصر الجديدة")
    branches.find((b) => {
      const bAr = b.name.ar.trim().toLowerCase();
      const bEn = b.name.en.trim().toLowerCase();
      const bArShort = bAr.split(/[—–-]/)[0]!.trim();
      const bCode = String(b.code || "").trim().toLowerCase();
      return (
        (bid && (bEn.includes(bid.replace(/_/g, " ")) || bCode.includes(bid))) ||
        (zArShort && (bAr.includes(zArShort) || zArShort.includes(bArShort)))
      );
    })
  );
}

export function computeOrderTotals(params: {
  items: CallCenterOrderItem[];
  discountType: "fixed" | "percent";
  discountValue: number;
  deliveryFee: number;
  deliveryDiscount: number;
}) {
  const subtotal = Math.round(
    params.items.reduce((sum, it) => sum + Math.max(0, it.qty * it.unitPrice - (it.discount || 0)), 0) * 100
  ) / 100;
  const rawDiscount =
    params.discountType === "percent"
      ? (subtotal * Math.min(100, Math.max(0, params.discountValue))) / 100
      : Math.max(0, params.discountValue);
  const discountAmount = Math.min(subtotal, Math.round(rawDiscount * 100) / 100);
  const netDelivery = Math.max(
    0,
    Math.round((Math.max(0, params.deliveryFee) - Math.max(0, params.deliveryDiscount)) * 100) / 100
  );
  const totalAmount = Math.max(0, Math.round((subtotal - discountAmount + netDelivery) * 100) / 100);
  return { subtotal, discountAmount, netDelivery, totalAmount };
}

let realtimeBound = false;

export function playCallCenterChime() {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = "sine";
    osc1.frequency.setValueAtTime(660, now);
    gain1.gain.setValueAtTime(0.001, now);
    gain1.gain.exponentialRampToValueAtTime(0.18, now + 0.03);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.start(now);
    osc1.stop(now + 0.26);

    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = "sine";
    osc2.frequency.setValueAtTime(880, now + 0.16);
    gain2.gain.setValueAtTime(0.001, now + 0.16);
    gain2.gain.exponentialRampToValueAtTime(0.2, now + 0.19);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    osc2.start(now + 0.16);
    osc2.stop(now + 0.52);

    setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 700);
  } catch {
    // Ignore audio context autoplay restrictions
  }
}

export function useCallCenterStore() {
  const [, setTick] = useState(0);

  useEffect(() => {
    const listener = () => setTick((t) => t + 1);
    listeners.add(listener);

    if (!initialized) {
      initialized = true;
      loadLocal();
      emit();
      void fetchAllFromSupabase();
    }

    if (!storageBound && typeof window !== "undefined") {
      storageBound = true;
      window.addEventListener("storage", (e) => {
        if (e.key === ZONES_STORAGE_KEY || e.key === ORDERS_STORAGE_KEY) {
          loadLocal();
          emit();
        }
      });
    }

    if (!realtimeBound && typeof window !== "undefined") {
      realtimeBound = true;
      try {
        supabase
          .channel("cc-orders-live")
          .on(
            "postgres_changes",
            { event: "*", schema: "public", table: "call_center_orders" },
            (payload: any) => {
              const row = payload?.new;
              const eventType = String(payload?.eventType || "").toUpperCase();
              void fetchAllFromSupabase();
              if (row && (eventType === "INSERT" || eventType === "UPDATE")) {
                window.dispatchEvent(
                  new CustomEvent("call-center-order-event", {
                    detail: {
                      eventType,
                      id: row.id,
                      orderNumber: row.order_number,
                      branchId: row.branch_id,
                      customerName: row.customer_name,
                      totalAmount: Number(row.total_amount || 0),
                      status: row.status,
                      updatedAt: row.updated_at || row.created_at,
                    },
                  })
                );
              }
            }
          )
          .on(
            "postgres_changes",
            { event: "*", schema: "public", table: "delivery_zones" },
            () => {
              void fetchAllFromSupabase();
            }
          )
          .subscribe();
      } catch {
        // Realtime channel optional when offline
      }
    }

    return () => {
      listeners.delete(listener);
    };
  }, []);

  const refresh = useCallback(async () => {
    await fetchAllFromSupabase();
  }, []);

  // =========================================================================
  // ZONES CRUD
  // =========================================================================
  const addZone = useCallback(
    async (
      zone: Omit<DeliveryZone, "id" | "updatedAt">
    ): Promise<DeliveryZone> => {
      const now = new Date().toISOString();
      const created: DeliveryZone = {
        ...zone,
        id: `zone-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
        updatedAt: now,
      };
      zonesCache = [...zonesCache, created];
      saveLocal();
      emit();

      try {
        await (supabase as any).from("delivery_zones").insert({
          id: created.id,
          name_ar: created.nameAr,
          name_en: created.nameEn,
          branch_id: created.branchId,
          branch_name_ar: created.branchNameAr,
          branch_name_en: created.branchNameEn,
          delivery_fee: created.deliveryFee,
          is_active: created.isActive,
          updated_by: created.updatedBy || null,
          updated_at: now,
        });
      } catch {
        // local cache already updated
      }
      return created;
    },
    []
  );

  const updateZone = useCallback(
    async (id: string, patch: Partial<DeliveryZone>): Promise<DeliveryZone | undefined> => {
      const existing = zonesCache.find((z) => z.id === id);
      if (!existing) return undefined;
      const now = new Date().toISOString();
      const updated: DeliveryZone = { ...existing, ...patch, updatedAt: now };
      zonesCache = zonesCache.map((z) => (z.id === id ? updated : z));
      saveLocal();
      emit();

      try {
        await (supabase as any)
          .from("delivery_zones")
          .upsert({
            id: updated.id,
            name_ar: updated.nameAr,
            name_en: updated.nameEn,
            branch_id: updated.branchId,
            branch_name_ar: updated.branchNameAr,
            branch_name_en: updated.branchNameEn,
            delivery_fee: updated.deliveryFee,
            is_active: updated.isActive,
            updated_by: updated.updatedBy || null,
            updated_at: now,
          });
      } catch {
        // ignore
      }
      return updated;
    },
    []
  );

  const deleteZone = useCallback(async (id: string) => {
    zonesCache = zonesCache.filter((z) => z.id !== id);
    saveLocal();
    emit();
    try {
      await (supabase as any).from("delivery_zones").delete().eq("id", id);
    } catch {
      // ignore
    }
  }, []);

  // =========================================================================
  // ORDERS CRUD & LIFECYCLE
  // =========================================================================
  const createOrder = useCallback(
    async (
      payload: Omit<
        CallCenterOrder,
        "id" | "orderNumber" | "subtotal" | "discountAmount" | "totalAmount" | "isCashed" | "editHistory" | "createdAt" | "updatedAt"
      >
    ): Promise<CallCenterOrder> => {
      const now = new Date().toISOString();
      const seq = 5800 + ordersCache.length + Math.floor(Math.random() * 90);
      const orderNumber = `CS-${seq}`;
      const id = `cc-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;
      const totals = computeOrderTotals({
        items: payload.items,
        discountType: payload.discountType,
        discountValue: payload.discountValue,
        deliveryFee: payload.deliveryFee,
        deliveryDiscount: payload.deliveryDiscount,
      });

      const created: CallCenterOrder = {
        ...payload,
        id,
        orderNumber,
        subtotal: totals.subtotal,
        discountAmount: totals.discountAmount,
        totalAmount: totals.totalAmount,
        isCashed: false,
        editHistory: [
          {
            type: "create",
            actor: payload.agentName,
            at: now,
            details: `تم إنشاء الأوردر رقم ${orderNumber} وإرساله إلى ${payload.branchNameAr}`,
          },
        ],
        createdAt: now,
        updatedAt: now,
      };

      ordersCache = [created, ...ordersCache];
      saveLocal();
      emit();

      try {
        await (supabase as any).from("call_center_orders").insert({
          id: created.id,
          order_number: created.orderNumber,
          customer_id: created.customerId || null,
          customer_name: created.customerName,
          phone_primary: created.phonePrimary,
          phone_secondary: created.phoneSecondary || null,
          address: created.address,
          building: created.building || null,
          floor: created.floor || null,
          apartment: created.apartment || null,
          landmark: created.landmark || null,
          zone_id: created.zoneId || null,
          zone_name_ar: created.zoneNameAr || null,
          zone_name_en: created.zoneNameEn || null,
          branch_id: created.branchId,
          branch_name_ar: created.branchNameAr,
          branch_name_en: created.branchNameEn,
          status: created.status,
          items: created.items,
          subtotal: created.subtotal,
          discount_type: created.discountType,
          discount_value: created.discountValue,
          discount_amount: created.discountAmount,
          delivery_fee: created.deliveryFee,
          delivery_discount: created.deliveryDiscount,
          total_amount: created.totalAmount,
          payment_method: created.paymentMethod,
          is_cashed: created.isCashed,
          notes: created.notes || null,
          agent_id: created.agentId || null,
          agent_name: created.agentName,
          edit_history: created.editHistory,
          created_at: now,
          updated_at: now,
        });
      } catch {
        // local cache already updated
      }

      return created;
    },
    []
  );

  const persistOrderUpdate = async (updated: CallCenterOrder) => {
    ordersCache = ordersCache.map((o) => (o.id === updated.id ? updated : o));
    saveLocal();
    emit();

    try {
      await (supabase as any)
        .from("call_center_orders")
        .update({
          customer_name: updated.customerName,
          phone_primary: updated.phonePrimary,
          phone_secondary: updated.phoneSecondary || null,
          address: updated.address,
          building: updated.building || null,
          floor: updated.floor || null,
          apartment: updated.apartment || null,
          landmark: updated.landmark || null,
          zone_id: updated.zoneId || null,
          zone_name_ar: updated.zoneNameAr || null,
          zone_name_en: updated.zoneNameEn || null,
          branch_id: updated.branchId,
          branch_name_ar: updated.branchNameAr,
          branch_name_en: updated.branchNameEn,
          status: updated.status,
          items: updated.items,
          subtotal: updated.subtotal,
          discount_type: updated.discountType,
          discount_value: updated.discountValue,
          discount_amount: updated.discountAmount,
          delivery_fee: updated.deliveryFee,
          delivery_discount: updated.deliveryDiscount,
          total_amount: updated.totalAmount,
          payment_method: updated.paymentMethod,
          is_cashed: updated.isCashed,
          cashed_at: updated.cashedAt || null,
          cashed_by: updated.cashedBy || null,
          notes: updated.notes || null,
          cancel_reason: updated.cancelReason || null,
          return_reason: updated.returnReason || null,
          driver_name: updated.driverName || null,
          edit_history: updated.editHistory,
          updated_at: updated.updatedAt,
        })
        .eq("id", updated.id);
    } catch {
      // local cache already updated
    }
  };

  const updateOrder = useCallback(
    async (
      id: string,
      patch: Partial<CallCenterOrder>,
      actor: string,
      summaryNote?: string
    ): Promise<CallCenterOrder | undefined> => {
      const existing = ordersCache.find((o) => o.id === id);
      if (!existing) return undefined;
      if (existing.status === "delivered" && patch.status && patch.status !== "delivered") {
        console.warn(`Blocked status change on completed order ${existing.orderNumber}`);
        patch = { ...patch, status: "delivered" };
      }
      if (
        (existing.status === "out_for_delivery" || existing.status === "delivered") &&
        patch.items !== undefined
      ) {
        console.warn(`Blocked item changes on order ${existing.orderNumber} in status ${existing.status}`);
        patch = { ...patch, items: existing.items };
      }
      const now = new Date().toISOString();

      const merged = { ...existing, ...patch };
      const totals = computeOrderTotals({
        items: merged.items,
        discountType: merged.discountType,
        discountValue: merged.discountValue,
        deliveryFee: merged.deliveryFee,
        deliveryDiscount: merged.deliveryDiscount,
      });

      const changes: string[] = [];
      if (patch.phoneSecondary !== undefined && patch.phoneSecondary !== existing.phoneSecondary) {
        changes.push(`تحديث رقم الهاتف الإضافي: ${patch.phoneSecondary || "—"}`);
      }
      if (
        (patch.address !== undefined && patch.address !== existing.address) ||
        (patch.building !== undefined && patch.building !== existing.building)
      ) {
        changes.push(`تعديل عنوان التوصيل: ${merged.address} ${merged.building ? `(عمارة ${merged.building})` : ""}`);
      }
      if (
        patch.items &&
        existing.status !== "out_for_delivery" &&
        existing.status !== "delivered"
      ) {
        changes.push(`تعديل الأصناف (${merged.items.length} صنف — الإجمالي ${totals.totalAmount} ج.م)`);
      }
      if (patch.branchId && patch.branchId !== existing.branchId) {
        changes.push(`تحويل الأوردر إلى ${merged.branchNameAr}`);
      }
      if (summaryNote) changes.push(summaryNote);

      const updated: CallCenterOrder = {
        ...merged,
        subtotal: totals.subtotal,
        discountAmount: totals.discountAmount,
        totalAmount: totals.totalAmount,
        updatedAt: now,
        editHistory: [
          {
            type: "edit",
            actor,
            at: now,
            details: changes.length > 0 ? changes.join(" • ") : "تعديل بيانات الأوردر",
          },
          ...existing.editHistory,
        ],
      };

      await persistOrderUpdate(updated);
      return updated;
    },
    []
  );

  const updateOrderStatus = useCallback(
    async (
      id: string,
      status: CallCenterOrderStatus,
      actor: string,
      extra?: { reason?: string; driverName?: string }
    ): Promise<CallCenterOrder | undefined> => {
      const existing = ordersCache.find((o) => o.id === id);
      if (!existing) return undefined;
      if (existing.status === "delivered") {
        console.warn(`Blocked status change on completed order ${existing.orderNumber}`);
        return existing;
      }
      const now = new Date().toISOString();

      const statusLabels: Record<CallCenterOrderStatus, string> = {
        draft: "مسودة",
        new: "جديد (تم الإرسال للفرع)",
        accepted: "مقبول من الفرع",
        preparing: "قيد التجهيز",
        out_for_delivery: "خرج مع الطيار",
        delivered: "تم التسليم",
        cancelled: "ملغي",
        returned: "مرتجع",
      };

      const logType: CallCenterEditLog["type"] =
        status === "cancelled" ? "cancel" : status === "returned" ? "return" : "status";

      const detail =
        extra?.reason
          ? `تغيير الحالة إلى: ${statusLabels[status]} — السبب: ${extra.reason}`
          : extra?.driverName
            ? `تغيير الحالة إلى: ${statusLabels[status]} — الطيار: ${extra.driverName}`
            : `تم تغيير الحالة إلى: ${statusLabels[status]}`;

      const updated: CallCenterOrder = {
        ...existing,
        status,
        cancelReason: status === "cancelled" ? extra?.reason || existing.cancelReason : existing.cancelReason,
        returnReason: status === "returned" ? extra?.reason || existing.returnReason : existing.returnReason,
        driverName: extra?.driverName || existing.driverName,
        updatedAt: now,
        editHistory: [
          { type: logType, actor, at: now, details: detail },
          ...existing.editHistory,
        ],
      };

      await persistOrderUpdate(updated);
      return updated;
    },
    []
  );

  const markOrderCashed = useCallback(
    async (id: string, actor: string, paymentMethod?: string): Promise<CallCenterOrder | undefined> => {
      const existing = ordersCache.find((o) => o.id === id);
      if (!existing) return undefined;
      const now = new Date().toISOString();
      const method = paymentMethod || existing.paymentMethod;
      const updated: CallCenterOrder = {
        ...existing,
        paymentMethod: method,
        isCashed: true,
        cashedAt: now,
        cashedBy: actor,
        updatedAt: now,
        editHistory: [
          {
            type: "cash",
            actor,
            at: now,
            details: `تم تكييش وتحصيل الأوردر (${existing.totalAmount} ج.م — ${method})`,
          },
          ...existing.editHistory,
        ],
      };
      await persistOrderUpdate(updated);
      return updated;
    },
    []
  );

  return {
    zones: zonesCache,
    orders: ordersCache,
    refresh,
    addZone,
    updateZone,
    deleteZone,
    createOrder,
    updateOrder,
    updateOrderStatus,
    markOrderCashed,
  };
}

export interface CallCenterPaymentMethod {
  id: string;
  ar: string;
  en: string;
  icon: string;
  descriptionAr?: string;
  descriptionEn?: string;
  category?: string;
}

const DEFAULT_CC_PAYMENT_METHODS: CallCenterPaymentMethod[] = [
  { id: "cash", ar: "نقداً (كاش)", en: "Cash", icon: "💵", category: "cash" },
  { id: "card", ar: "فيزا / شبكة", en: "Card POS", icon: "💳", category: "card" },
  { id: "visa_bank_misr", ar: "فيزا بنك مصر", en: "Visa Bank Misr", icon: "🏦", category: "card" },
  { id: "visa_talabat", ar: "فيزا طلبات", en: "Visa Talabat", icon: "🛵", category: "card" },
  { id: "wallet", ar: "إنستاباي / محفظة", en: "InstaPay / Wallet", icon: "📱", category: "wallet" },
  { id: "credit", ar: "آجل / حساب عميل", en: "On Account", icon: "🏢", category: "credit" },
];

let ccPaymentMethodsCache: CallCenterPaymentMethod[] = DEFAULT_CC_PAYMENT_METHODS;
let ccPaymentMethodsFetched = false;
const ccPaymentListeners = new Set<() => void>();

function notifyPaymentMethods() {
  ccPaymentListeners.forEach((fn) => fn());
}

function readCachedPaymentMethods(): CallCenterPaymentMethod[] | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem("wazeer_pos_payment_methods");
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return null;
    return parsed.map((r: any) => ({
      id: String(r.id),
      ar: String(r.name?.ar || r.name_ar || r.ar || r.id),
      en: String(r.name?.en || r.name_en || r.en || r.name?.ar || r.name_ar || r.id),
      icon: String(r.icon || "💳"),
      descriptionAr: String(r.description?.ar || r.description_ar || ""),
      descriptionEn: String(r.description?.en || r.description_en || ""),
      category: String(r.category || "custom"),
    }));
  } catch {
    return null;
  }
}

let ccPaymentAuthBound = false;

async function fetchPaymentMethodsFromDb(): Promise<void> {
  try {
    const { data, error } = await (supabase as any)
      .from("pos_payment_methods")
      .select("id, name_ar, name_en, icon, badge_class, is_custom, description_ar, description_en, category, sort_order, created_at")
      .eq("is_active", true)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true });

    if (!error && Array.isArray(data) && data.length > 0) {
      const mapped = data.map((r: any) => ({
        id: String(r.id),
        ar: String(r.name_ar || r.id),
        en: String(r.name_en || r.name_ar || r.id),
        icon: String(r.icon || "💳"),
        descriptionAr: String(r.description_ar || ""),
        descriptionEn: String(r.description_en || ""),
        category: String(r.category || "custom"),
      }));
      ccPaymentMethodsCache = mapped;
      ccPaymentMethodsFetched = true;
      try {
        localStorage.setItem(
          "wazeer_pos_payment_methods",
          JSON.stringify(
            data.map((r: any) => ({
              id: String(r.id),
              name: { ar: String(r.name_ar || r.id), en: String(r.name_en || r.name_ar || r.id) },
              icon: String(r.icon || "💳"),
              badgeClass: String(r.badge_class || "bg-teal-500/15 border-teal-500/40 text-teal-700 dark:text-teal-300"),
              category: String(r.category || "custom"),
              description: { ar: String(r.description_ar || ""), en: String(r.description_en || "") },
              isCustom: Boolean(r.is_custom),
            }))
          )
        );
      } catch {}
      notifyPaymentMethods();
      return;
    }

    // Fallback to company_settings.branding.posPaymentMethods (same as POS screen)
    const { data: csRow } = (await supabase
      .from("company_settings")
      .select("branding")
      .limit(1)
      .maybeSingle()) as { data: any };
    const cloudMethods = csRow?.branding?.posPaymentMethods;
    if (Array.isArray(cloudMethods) && cloudMethods.length > 0) {
      const mapped = cloudMethods.map((r: any) => ({
        id: String(r.id),
        ar: String(r.name?.ar || r.name_ar || r.ar || r.id),
        en: String(r.name?.en || r.name_en || r.en || r.name?.ar || r.name_ar || r.id),
        icon: String(r.icon || "💳"),
        descriptionAr: String(r.description?.ar || r.description_ar || ""),
        descriptionEn: String(r.description?.en || r.description_en || ""),
        category: String(r.category || "custom"),
      }));
      ccPaymentMethodsCache = mapped;
      ccPaymentMethodsFetched = true;
      try {
        localStorage.setItem("wazeer_pos_payment_methods", JSON.stringify(cloudMethods));
      } catch {}
      notifyPaymentMethods();
      return;
    }
  } catch {
    // Fallback below
  }
  const cached = readCachedPaymentMethods();
  if (cached && cached.length > 0) {
    ccPaymentMethodsCache = cached;
    notifyPaymentMethods();
  }
}

export function useCallCenterPaymentMethods() {
  const [, setTick] = useState(0);

  useEffect(() => {
    const listener = () => setTick((t) => t + 1);
    ccPaymentListeners.add(listener);

    const cached = readCachedPaymentMethods();
    if (cached && cached.length > 0) {
      ccPaymentMethodsCache = cached;
      setTick((t) => t + 1);
    }
    void fetchPaymentMethodsFromDb();

    if (!ccPaymentAuthBound && typeof window !== "undefined") {
      ccPaymentAuthBound = true;
      supabase.auth.onAuthStateChange((event) => {
        if (event === "SIGNED_IN" || event === "INITIAL_SESSION" || event === "TOKEN_REFRESHED") {
          void fetchPaymentMethodsFromDb();
        }
      });
      try {
        supabase
          .channel("cc-payment-methods-live")
          .on(
            "postgres_changes",
            { event: "*", schema: "public", table: "pos_payment_methods" },
            () => {
              void fetchPaymentMethodsFromDb();
            }
          )
          .subscribe();
      } catch {}
      window.addEventListener("storage", (e) => {
        if (e.key === "wazeer_pos_payment_methods") {
          const updated = readCachedPaymentMethods();
          if (updated && updated.length > 0) {
            ccPaymentMethodsCache = updated;
            notifyPaymentMethods();
          }
        }
      });
    }

    return () => {
      ccPaymentListeners.delete(listener);
    };
  }, []);

  const getPaymentLabel = useCallback(
    (methodId?: string): { ar: string; en: string; icon: string } => {
      const raw = String(methodId || "cash").trim();
      const low = raw.toLowerCase();
      const found = ccPaymentMethodsCache.find(
        (m) => m.id.toLowerCase() === low || (low === "cod" && m.id === "cash") || (low === "visa" && m.id === "card")
      );
      if (found) return { ar: found.ar, en: found.en, icon: found.icon };
      if (low === "cod" || low === "cash") return { ar: "نقداً (كاش)", en: "Cash", icon: "💵" };
      if (low === "visa" || low === "card") return { ar: "فيزا / شبكة", en: "Card POS", icon: "💳" };
      if (low === "bank_transfer") return { ar: "تحويل بنكي", en: "Bank Transfer", icon: "🏦" };
      return { ar: raw, en: raw, icon: "💳" };
    },
    []
  );

  return {
    paymentMethods: ccPaymentMethodsCache,
    getPaymentLabel,
    refreshPaymentMethods: fetchPaymentMethodsFromDb,
  };
}

// ============================================================================
// DELIVERY DRIVERS (الطيارين / المناديب) — Dynamic Store
// Persisted in company_settings.branding.deliveryDrivers + localStorage fallback
// ============================================================================

export interface DeliveryDriver {
  id: string;
  name: string;
  phone: string;
  branchId: string;
  branchNameAr?: string;
  branchNameEn?: string;
  vehicle?: string;
  isActive: boolean;
  updatedAt: string;
}

const DRIVERS_STORAGE_KEY = "wazeer_delivery_drivers_v1";

const DEFAULT_DRIVERS: DeliveryDriver[] = [
  { id: "drv-1", name: "أحمد حسن", phone: "01012345601", branchId: "korba", branchNameAr: "فرع الكوربة — مصر الجديدة", branchNameEn: "Korba — Heliopolis Branch", vehicle: "موتوسيكل", isActive: true, updatedAt: new Date().toISOString() },
  { id: "drv-2", name: "محمد سعيد", phone: "01012345602", branchId: "korba", branchNameAr: "فرع الكوربة — مصر الجديدة", branchNameEn: "Korba — Heliopolis Branch", vehicle: "موتوسيكل", isActive: true, updatedAt: new Date().toISOString() },
  { id: "drv-3", name: "يوسف إبراهيم", phone: "01234567805", branchId: "helmeya", branchNameAr: "فرع الحلمية — حلمية الزيتون", branchNameEn: "Helmeya Branch", vehicle: "موتوسيكل", isActive: true, updatedAt: new Date().toISOString() },
  { id: "drv-4", name: "كريم علي", phone: "01123456703", branchId: "faisal", branchNameAr: "فرع فيصل — شارع فيصل الرئيسي", branchNameEn: "Faisal Branch", vehicle: "سكوتر", isActive: true, updatedAt: new Date().toISOString() },
  { id: "drv-5", name: "إسلام محمود", phone: "01123456704", branchId: "faisal", branchNameAr: "فرع فيصل — شارع فيصل الرئيسي", branchNameEn: "Faisal Branch", vehicle: "موتوسيكل", isActive: true, updatedAt: new Date().toISOString() },
  { id: "drv-6", name: "عمر خالد", phone: "01234567806", branchId: "ahram_gardens", branchNameAr: "فرع حدائق الأهرام — البوابة الثانية", branchNameEn: "Hadayek El-Ahram Branch", vehicle: "موتوسيكل", isActive: true, updatedAt: new Date().toISOString() },
  { id: "drv-7", name: "محمود طارق", phone: "01098765407", branchId: "ahram_gardens", branchNameAr: "فرع حدائق الأهرام — البوابة الثانية", branchNameEn: "Hadayek El-Ahram Branch", vehicle: "سكوتر", isActive: true, updatedAt: new Date().toISOString() },
  { id: "drv-8", name: "مصطفى عادل", phone: "01098765408", branchId: "dar_elsalam", branchNameAr: "فرع دار السلام — الكورنيش", branchNameEn: "Dar El-Salam Branch", vehicle: "موتوسيكل", isActive: true, updatedAt: new Date().toISOString() },
  { id: "drv-9", name: "رامي جمال", phone: "01554321010", branchId: "hosary", branchNameAr: "فرع الحصري — 6 أكتوبر", branchNameEn: "Hosary — 6th October Branch", vehicle: "موتوسيكل", isActive: true, updatedAt: new Date().toISOString() },
  { id: "drv-10", name: "وليد سمير", phone: "01065432111", branchId: "october_gardens", branchNameAr: "فرع حدائق أكتوبر — زويل", branchNameEn: "Hadayek October Branch", vehicle: "موتوسيكل", isActive: true, updatedAt: new Date().toISOString() },
  { id: "drv-11", name: "تامر فتحي", phone: "01154321012", branchId: "br-368", branchNameAr: "فرع خاتم المرسلين", branchNameEn: "Khatm El Mursaleen Branch", vehicle: "موتوسيكل", isActive: true, updatedAt: new Date().toISOString() },
  { id: "drv-12", name: "حسام نبيل", phone: "01554321009", branchId: "mansoura", branchNameAr: "فرع المنصورة — المشاية", branchNameEn: "Mansoura Branch", vehicle: "موتوسيكل", isActive: true, updatedAt: new Date().toISOString() },
  { id: "drv-13", name: "أحمد صلاح", phone: "01022334413", branchId: "tenth_ramadan", branchNameAr: "فرع العاشر — صيدناوي والمصنع المركزي", branchNameEn: "10th of Ramadan Branch", vehicle: "سيارة", isActive: true, updatedAt: new Date().toISOString() },
];

let driversCache: DeliveryDriver[] = DEFAULT_DRIVERS;
let driversInitialized = false;
const driverListeners = new Set<() => void>();

function emitDrivers() {
  driverListeners.forEach((fn) => fn());
}

function loadDriversLocal() {
  if (typeof window === "undefined") return;
  try {
    const raw = localStorage.getItem(DRIVERS_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      driversCache = parsed;
    }
  } catch {}
}

function saveDriversLocal() {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(DRIVERS_STORAGE_KEY, JSON.stringify(driversCache));
  } catch {}
}

async function fetchDriversFromDb(): Promise<void> {
  try {
    const { data: csRow } = (await supabase
      .from("company_settings")
      .select("branding")
      .limit(1)
      .maybeSingle()) as { data: any };
    const list = csRow?.branding?.deliveryDrivers;
    if (Array.isArray(list) && list.length > 0) {
      driversCache = list;
      saveDriversLocal();
      emitDrivers();
    }
  } catch {
    // keep local cache
  }
}

async function persistDriversToDb(nextList: DeliveryDriver[]): Promise<void> {
  driversCache = nextList;
  saveDriversLocal();
  emitDrivers();
  try {
    const { data: csRow } = (await supabase
      .from("company_settings")
      .select("id, branding")
      .limit(1)
      .maybeSingle()) as { data: any };
    if (csRow?.id) {
      const branding = csRow.branding || {};
      await supabase
        .from("company_settings")
        .update({ branding: { ...branding, deliveryDrivers: nextList } } as any)
        .eq("id", csRow.id);
    }
  } catch {
    // local cache already updated
  }
}

export function resolveDriverBranch<
  T extends { id: string; code?: string | null; name: { ar: string; en: string } }
>(driver: Pick<DeliveryDriver, "branchId" | "branchNameAr" | "branchNameEn">, branches: T[]): T | undefined {
  return resolveZoneBranch(
    {
      branchId: driver.branchId,
      branchNameAr: driver.branchNameAr || "",
      branchNameEn: driver.branchNameEn || "",
    },
    branches
  );
}

/**
 * Matches a Call Center order against a target branch selector (which may be a
 * branch code like "korba", a Supabase UUID, or "all").
 */
export function orderMatchesBranch<
  T extends { id: string; code?: string | null; name: { ar: string; en: string } }
>(
  order: { branchId?: string | null; branchNameAr?: string | null; branchNameEn?: string | null },
  targetBranchId: string,
  branches: T[] = []
): boolean {
  const target = String(targetBranchId || "").trim().toLowerCase();
  if (!target || target === "all") return true;

  const orderBr = String(order.branchId || "").trim().toLowerCase();
  if (orderBr && orderBr === target) return true;

  const targetBrObj = branches.find(
    (b) =>
      String(b.id || "").trim().toLowerCase() === target ||
      String(b.code || "").trim().toLowerCase() === target
  );
  if (targetBrObj) {
    const tId = String(targetBrObj.id || "").trim().toLowerCase();
    const tCode = String(targetBrObj.code || "").trim().toLowerCase();
    if (orderBr && (orderBr === tId || (tCode && orderBr === tCode))) return true;
  }

  const orderResolved = resolveZoneBranch(
    {
      branchId: order.branchId || "",
      branchNameAr: order.branchNameAr || "",
      branchNameEn: order.branchNameEn || "",
    },
    branches
  );
  if (orderResolved) {
    const oId = String(orderResolved.id || "").trim().toLowerCase();
    const oCode = String(orderResolved.code || "").trim().toLowerCase();
    if (oId === target || (oCode && oCode === target)) return true;
    if (targetBrObj && oId === String(targetBrObj.id || "").trim().toLowerCase()) return true;
  }

  return false;
}

export function useDeliveryDrivers() {
  const [, setTick] = useState(0);

  useEffect(() => {
    const listener = () => setTick((t) => t + 1);
    driverListeners.add(listener);

    if (!driversInitialized) {
      driversInitialized = true;
      loadDriversLocal();
      emitDrivers();
      void fetchDriversFromDb();
    }

    return () => {
      driverListeners.delete(listener);
    };
  }, []);

  const addDriver = useCallback(
    async (payload: Omit<DeliveryDriver, "id" | "updatedAt">): Promise<DeliveryDriver> => {
      const created: DeliveryDriver = {
        ...payload,
        id: `drv-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
        updatedAt: new Date().toISOString(),
      };
      await persistDriversToDb([...driversCache, created]);
      return created;
    },
    []
  );

  const updateDriver = useCallback(
    async (id: string, patch: Partial<DeliveryDriver>): Promise<DeliveryDriver | undefined> => {
      const existing = driversCache.find((d) => d.id === id);
      if (!existing) return undefined;
      const updated: DeliveryDriver = {
        ...existing,
        ...patch,
        updatedAt: new Date().toISOString(),
      };
      await persistDriversToDb(driversCache.map((d) => (d.id === id ? updated : d)));
      return updated;
    },
    []
  );

  const deleteDriver = useCallback(async (id: string) => {
    await persistDriversToDb(driversCache.filter((d) => d.id !== id));
  }, []);

  return {
    drivers: driversCache,
    refreshDrivers: fetchDriversFromDb,
    addDriver,
    updateDriver,
    deleteDriver,
  };
}
