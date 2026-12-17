import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";

export interface CompanySettings {
  nameAr: string;
  nameEn: string;
  taxNumber: string;
  commercialRegister: string;
  phone: string;
  email: string;
  website: string;
  addressAr: string;
  addressEn: string;
  currency: string;
  logoUrl: string;
  primaryColor: string;
  accentColor: string;
  headerTitleAr: string;
  headerTitleEn: string;
  invoiceSubtitleAr: string;
  invoiceSubtitleEn: string;
  billSubtitleAr: string;
  billSubtitleEn: string;
  headerLayout: "logo-start" | "logo-end" | "centered";
  showTaxQr: boolean;
  showSignature: boolean;
  footerNotesAr: string;
  footerNotesEn: string;
  bankDetailsAr: string;
  bankDetailsEn: string;
}

export interface ThemePreset {
  id: string;
  name: { ar: string; en: string };
  primary: string;
  accent: string;
}

export const WAZEER_PALETTE = [
  { name: { ar: "كحلي بنفسجي (اللون الرئيسي)", en: "Navy Purple (Main)" }, hex: "#2E1A6B", role: "primary" },
  { name: { ar: "أحمر كرزي (لون التمييز)", en: "Red (Accent)" }, hex: "#E11D2E", role: "accent" },
  { name: { ar: "أخضر ورقي (فرعي)", en: "Green (Leaf Accent)" }, hex: "#16A34A", role: "secondary" },
  { name: { ar: "أصفر برّاق (فرعي)", en: "Yellow (Sparkle Accent)" }, hex: "#FBBF24", role: "accent" },
  { name: { ar: "أسود داكن (تفاصيل)", en: "Dark Black (Detail)" }, hex: "#0F172A", role: "detail" },
  { name: { ar: "رمادي فاتح (خلفية ودعم)", en: "Light Gray (Background)" }, hex: "#F3F4F6", role: "background" },
];

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: "wazeer-brand",
    name: { ar: "وزير الحلو (الهوية الرسمية)", en: "Wazeer El-Helw (Official)" },
    primary: "#2E1A6B",
    accent: "#E11D2E",
  },
  {
    id: "wazeer-sparkle",
    name: { ar: "وزير الحلو (بنفسجي وأصفر)", en: "Wazeer (Purple & Sparkle Gold)" },
    primary: "#2E1A6B",
    accent: "#FBBF24",
  },
  {
    id: "wazeer-leaf",
    name: { ar: "وزير الحلو (بنفسجي وأخضر)", en: "Wazeer (Purple & Leaf Green)" },
    primary: "#2E1A6B",
    accent: "#16A34A",
  },
  {
    id: "nile-crimson",
    name: { ar: "النيل كلاسيك (قرمزي وذهبي)", en: "Nile Classic (Crimson & Gold)" },
    primary: "#D10056",
    accent: "#FFB900",
  },
  {
    id: "emerald-corp",
    name: { ar: "زمردي مؤسسي (أخضر وزمرد)", en: "Emerald Corporate (Deep Green)" },
    primary: "#047857",
    accent: "#10B981",
  },
  {
    id: "royal-blue",
    name: { ar: "أزرق ملكي (كحلي وسماوي)", en: "Royal Indigo (Navy & Electric Blue)" },
    primary: "#1E40AF",
    accent: "#3B82F6",
  },
];

export const DEFAULT_SETTINGS: CompanySettings = {
  nameAr: "شركة وزير الحلو للحلويات والمواد الغذائية",
  nameEn: "Wazeer El-Helw Sweets & Food Industries",
  taxNumber: "492-810-339",
  commercialRegister: "198420",
  phone: "+20 100 741 9344",
  email: "info@odooteams.com",
  website: "www.odooteams.com",
  addressAr: "المبنى الإداري 4، المنطقة الاستثمارية، القاهرة، مصر",
  addressEn: "Admin Bldg 4, Investment Zone, Cairo, Egypt",
  currency: "EGP",
  logoUrl: "/wazeer-emblem.png",
  primaryColor: "#2E1A6B",
  accentColor: "#E11D2E",
  headerTitleAr: "فاتورة ضريبية رسمية",
  headerTitleEn: "Official Tax Invoice",
  invoiceSubtitleAr: "فاتورة مبيعات معتمدة — شركة وزير الحلو",
  invoiceSubtitleEn: "Certified Sales Invoice — Wazeer El-Helw",
  billSubtitleAr: "فاتورة مشتريات وأمر استلام مخزني",
  billSubtitleEn: "Vendor Bill & Stock Inward Receipt",
  headerLayout: "logo-start",
  showTaxQr: true,
  showSignature: true,
  footerNotesAr: "منتجات وزير الحلو تخضع لأعلى معايير الجودة وسلامة الغذاء. الاستبدال والاسترجاع وفق الشروط المعتمدة.",
  footerNotesEn: "Wazeer El-Helw products comply with premier quality and food safety standards.",
  bankDetailsAr: "البنك التجاري الدولي (CIB) — حساب: 1000-8492-3312 — IBAN: EG3800000100084923312000",
  bankDetailsEn: "CIB Commercial Bank — Acc: 1000-8492-3312 — IBAN: EG3800000100084923312000",
};

const SETTINGS_CACHE_KEY = "erp_company_settings_cache_v1";

function loadCachedSettings(): CompanySettings {
  if (typeof window === "undefined") return DEFAULT_SETTINGS;
  try {
    const raw = window.localStorage.getItem(SETTINGS_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        return { ...DEFAULT_SETTINGS, ...parsed };
      }
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_SETTINGS;
}

function saveCachedSettings(next: CompanySettings) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SETTINGS_CACHE_KEY, JSON.stringify(next));
  } catch {
    // ignore quota errors
  }
}

function syncFavicon(logoUrl: string) {
  if (typeof document === "undefined") return;
  try {
    const href = logoUrl || "/favicon.png";
    let link = document.querySelector<HTMLLinkElement>("link[rel='icon']");
    if (!link) {
      link = document.createElement("link");
      link.rel = "icon";
      document.head.appendChild(link);
    }
    if (link.href !== href) {
      link.href = href;
    }
  } catch {
    // ignore DOM errors
  }
}

let globalSettings: CompanySettings = loadCachedSettings();
let initialFetchPromise: Promise<void> | null = null;
let storageListenerAttached = false;
const listeners = new Set<() => void>();

function emit() {
  saveCachedSettings(globalSettings);
  syncFavicon(globalSettings.logoUrl);
  for (const l of listeners) {
    l();
  }
}

async function fetchSettingsFromDb(force = false): Promise<void> {
  if (initialFetchPromise && !force) return initialFetchPromise;
  const run = (async () => {
    try {
      const { data, error } = (await supabase
        .from("company_settings")
        .select("*")
        .limit(1)
        .maybeSingle()) as { data: any; error: any };
      if (error || !data) return;
      const branding = (data as any).branding || {};
      const resolvedLogo =
        data.logo_url !== null && data.logo_url !== undefined
          ? String(data.logo_url)
          : DEFAULT_SETTINGS.logoUrl;
      globalSettings = {
        ...DEFAULT_SETTINGS,
        ...branding,
        nameAr: data.name_ar ?? DEFAULT_SETTINGS.nameAr,
        nameEn: data.name_en ?? DEFAULT_SETTINGS.nameEn,
        taxNumber: data.tax_number || "",
        commercialRegister: data.commercial_register || "",
        phone: data.phone || "",
        email: data.email || "",
        website: (data as any).website || "",
        addressAr: data.address_ar || "",
        addressEn: data.address_en || "",
        currency: data.currency || "EGP",
        logoUrl: resolvedLogo,
      };
      emit();
    } catch {
      // keep cached settings when offline
    }
  })();
  initialFetchPromise = run;
  return run;
}

export function useCompanySettings() {
  const [settings, setSettingsState] = useState<CompanySettings>(globalSettings);

  useEffect(() => {
    const handleUpdate = () => {
      setSettingsState(globalSettings);
    };
    listeners.add(handleUpdate);
    syncFavicon(globalSettings.logoUrl);

    if (!storageListenerAttached && typeof window !== "undefined") {
      storageListenerAttached = true;
      window.addEventListener("storage", (e) => {
        if (e.key === SETTINGS_CACHE_KEY && e.newValue) {
          try {
            globalSettings = { ...DEFAULT_SETTINGS, ...JSON.parse(e.newValue) };
            for (const l of listeners) l();
            syncFavicon(globalSettings.logoUrl);
          } catch {
            // ignore
          }
        }
      });
    }

    return () => {
      listeners.delete(handleUpdate);
    };
  }, []);

  const fetchSettings = useCallback(async () => {
    await fetchSettingsFromDb(false);
  }, []);

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  const updateSettings = async (newSettings: Partial<CompanySettings>) => {
    const merged = { ...globalSettings, ...newSettings };
    globalSettings = merged;
    emit();

    const { data: existing } = (await supabase
      .from("company_settings")
      .select("id, branding")
      .limit(1)
      .maybeSingle()) as { data: any };

    const dbPayload = {
      name_ar: merged.nameAr,
      name_en: merged.nameEn,
      tax_number: merged.taxNumber,
      commercial_register: merged.commercialRegister,
      phone: merged.phone,
      email: merged.email,
      address_ar: merged.addressAr,
      address_en: merged.addressEn,
      currency: merged.currency,
      logo_url: merged.logoUrl,
      website: merged.website,
      branding: {
        ...(existing?.branding || {}),
        primaryColor: merged.primaryColor,
        accentColor: merged.accentColor,
        headerTitleAr: merged.headerTitleAr,
        headerTitleEn: merged.headerTitleEn,
        invoiceSubtitleAr: merged.invoiceSubtitleAr,
        invoiceSubtitleEn: merged.invoiceSubtitleEn,
        billSubtitleAr: merged.billSubtitleAr,
        billSubtitleEn: merged.billSubtitleEn,
        headerLayout: merged.headerLayout,
        showTaxQr: merged.showTaxQr,
        showSignature: merged.showSignature,
        footerNotesAr: merged.footerNotesAr,
        footerNotesEn: merged.footerNotesEn,
        bankDetailsAr: merged.bankDetailsAr,
        bankDetailsEn: merged.bankDetailsEn,
      } as any,
    };

    if (existing?.id) {
      const { error } = await supabase
        .from("company_settings")
        .update(dbPayload as any)
        .eq("id", existing.id);
      if (error) {
        console.error("Failed to update company_settings:", error);
      }
    } else {
      const { error } = await supabase.from("company_settings").insert({
        ...dbPayload,
        fiscal_year_start: new Date().toISOString(),
      } as any);
      if (error) {
        console.error("Failed to insert company_settings:", error);
      }
    }
  };

  const resetSettings = () => {
    updateSettings(DEFAULT_SETTINGS);
  };

  return {
    settings,
    updateSettings,
    resetSettings,
  };
}
