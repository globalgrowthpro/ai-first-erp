import { supabase } from "@/integrations/supabase/client";

const STORAGE_KEY = "wazeer_erp_branch_logos_v1";
const BRANDING_STORAGE_KEY = "wazeer_erp_branch_receipt_branding_v1";
export const BRANCH_LOGOS_UPDATED_EVENT = "wazeer-branch-logos-updated";

export type BranchLogoMap = Record<string, string>;

export interface BranchReceiptBranding {
  logoUrl?: string;
  nameAr?: string;
  nameEn?: string;
  branchSubtitle?: string;
  phone?: string;
  footerText?: string;
}

export type BranchReceiptBrandingMap = Record<string, BranchReceiptBranding>;

export function normalizeBranchLogoKey(key?: string | null): string {
  return String(key || "").trim().toLowerCase();
}

export function readCachedBranchLogos(): BranchLogoMap {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function readCachedBranchReceiptBranding(): BranchReceiptBrandingMap {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(BRANDING_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function writeCachedBranchLogos(map: BranchLogoMap, brandingMap?: BranchReceiptBrandingMap): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
    if (brandingMap) {
      window.localStorage.setItem(BRANDING_STORAGE_KEY, JSON.stringify(brandingMap));
    }
    window.dispatchEvent(
      new CustomEvent(BRANCH_LOGOS_UPDATED_EVENT, {
        detail: { logos: map, branding: brandingMap || readCachedBranchReceiptBranding() },
      })
    );
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Resolves the effective receipt logo for a branch given any combination of
 * identifiers (UUID, branch code, Arabic name, English name).
 * Falls back to the Admin Dashboard company logo when no custom branch logo exists.
 */
export function resolveBranchReceiptLogo(
  identifiers: Array<string | null | undefined>,
  branchLogos: BranchLogoMap | null | undefined,
  fallbackCompanyLogo?: string | null
): { logoUrl: string; isCustomBranchLogo: boolean } {
  const map = branchLogos || {};
  for (const id of identifiers) {
    const k = normalizeBranchLogoKey(id);
    if (!k) continue;
    const direct = map[k] || map[String(id || "").trim()];
    if (direct && String(direct).trim().length > 0) {
      return { logoUrl: String(direct).trim(), isCustomBranchLogo: true };
    }
  }
  return {
    logoUrl: String(fallbackCompanyLogo || "").trim(),
    isCustomBranchLogo: false,
  };
}

/**
 * Resolves full receipt branding (logo, Arabic name, English name, branch subtitle, phone, footerText)
 * for a branch, falling back field-by-field to the Admin Dashboard company defaults.
 */
export function resolveBranchReceiptBranding(
  identifiers: Array<string | null | undefined>,
  branchLogos: BranchLogoMap | null | undefined,
  branchBrandingMap: BranchReceiptBrandingMap | null | undefined,
  defaults: {
    logoUrl?: string | null;
    nameAr?: string | null;
    nameEn?: string | null;
    branchSubtitle?: string | null;
    phone?: string | null;
    footerText?: string | null;
  }
): {
  logoUrl: string;
  isCustomBranchLogo: boolean;
  nameAr: string;
  nameEn: string;
  branchSubtitle: string;
  phone: string;
  footerText: string;
  hasCustomText: boolean;
} {
  const { logoUrl, isCustomBranchLogo } = resolveBranchReceiptLogo(
    identifiers,
    branchLogos,
    defaults.logoUrl
  );

  let found: BranchReceiptBranding | undefined;
  const bMap = branchBrandingMap || {};
  for (const id of identifiers) {
    const k = normalizeBranchLogoKey(id);
    if (!k) continue;
    const entry = bMap[k] || bMap[String(id || "").trim()];
    if (entry && typeof entry === "object") {
      found = entry;
      break;
    }
  }

  const nameAr = found?.nameAr?.trim() || String(defaults.nameAr || "").trim();
  const nameEn = found?.nameEn?.trim() || String(defaults.nameEn || "").trim();
  const branchSubtitle = found?.branchSubtitle?.trim() || String(defaults.branchSubtitle || "").trim();
  const phone = found?.phone?.trim() || String(defaults.phone || "").trim();
  const footerText = found?.footerText?.trim() || String(defaults.footerText || "").trim();
  const hasCustomText = Boolean(
    found?.nameAr?.trim() ||
      found?.nameEn?.trim() ||
      found?.branchSubtitle?.trim() ||
      found?.phone?.trim() ||
      found?.footerText?.trim()
  );

  return {
    logoUrl: found?.logoUrl?.trim() || logoUrl,
    isCustomBranchLogo: Boolean(found?.logoUrl?.trim()) || isCustomBranchLogo,
    nameAr,
    nameEn,
    branchSubtitle,
    phone,
    footerText,
    hasCustomText,
  };
}

/**
 * Loads per-branch logos and receipt text branding from both:
 *  1) `company_settings.branding.branchLogos` & `branchReceiptBranding`
 *  2) `public.branches.logo_url` (when column exists in DB)
 */
export async function fetchBranchReceiptData(): Promise<{
  logos: BranchLogoMap;
  branding: BranchReceiptBrandingMap;
}> {
  const logos: BranchLogoMap = { ...readCachedBranchLogos() };
  const branding: BranchReceiptBrandingMap = { ...readCachedBranchReceiptBranding() };

  try {
    const { data: cs } = await supabase
      .from("company_settings")
      .select("branding")
      .limit(1)
      .maybeSingle();

    const cloudLogos = (cs as any)?.branding?.branchLogos;
    if (cloudLogos && typeof cloudLogos === "object") {
      Object.entries(cloudLogos).forEach(([k, v]) => {
        const nk = normalizeBranchLogoKey(k);
        if (!nk) return;
        const val = typeof v === "string" ? v.trim() : "";
        if (val) logos[nk] = val;
        else delete logos[nk];
      });
    }

    const cloudBranding = (cs as any)?.branding?.branchReceiptBranding;
    if (cloudBranding && typeof cloudBranding === "object") {
      Object.entries(cloudBranding).forEach(([k, v]) => {
        const nk = normalizeBranchLogoKey(k);
        if (!nk) return;
        if (v && typeof v === "object") branding[nk] = v as BranchReceiptBranding;
        else delete branding[nk];
      });
    }
  } catch {
    // ignore
  }

  try {
    const { data: branches, error } = await supabase
      .from("branches")
      .select("id, code, name_ar, logo_url, receipt_name_ar, receipt_name_en, receipt_subtitle, receipt_phone, receipt_footer_text");

    if (!error && Array.isArray(branches)) {
      for (const b of branches as any[]) {
        const logo = typeof b.logo_url === "string" ? b.logo_url.trim() : "";
        const entry: BranchReceiptBranding = {};
        if (logo) entry.logoUrl = logo;
        if (typeof b.receipt_name_ar === "string" && b.receipt_name_ar.trim()) entry.nameAr = b.receipt_name_ar.trim();
        if (typeof b.receipt_name_en === "string" && b.receipt_name_en.trim()) entry.nameEn = b.receipt_name_en.trim();
        if (typeof b.receipt_subtitle === "string" && b.receipt_subtitle.trim()) entry.branchSubtitle = b.receipt_subtitle.trim();
        if (typeof b.receipt_phone === "string" && b.receipt_phone.trim()) entry.phone = b.receipt_phone.trim();
        if (typeof b.receipt_footer_text === "string" && b.receipt_footer_text.trim()) entry.footerText = b.receipt_footer_text.trim();

        const targetKeys = [b.id, b.code].map(normalizeBranchLogoKey).filter(Boolean);
        for (const k of targetKeys) {
          if (logo) logos[k] = logo;
          if (Object.keys(entry).length > 0) {
            branding[k] = { ...(branding[k] || {}), ...entry };
          }
        }
      }
    }
  } catch {
    // columns may not exist yet before migration runs — branding.* covers it
  }

  writeCachedBranchLogos(logos, branding);
  return { logos, branding };
}

export async function fetchBranchLogos(): Promise<BranchLogoMap> {
  const { logos } = await fetchBranchReceiptData();
  return logos;
}

/**
 * Saves or clears a custom receipt logo for a specific branch.
 * Uses SECURITY DEFINER RPC `upsert_branch_receipt_branding` first so both
 * Admins AND Branch Managers persist directly to PostgreSQL.
 */
export async function saveBranchLogo(params: {
  branchId?: string | null;
  branchCode?: string | null;
  logoUrl: string | null;
}): Promise<{ ok: boolean; savedToBranchesTable: boolean; error?: string; map: BranchLogoMap; branding: BranchReceiptBrandingMap }> {
  const keys = [
    normalizeBranchLogoKey(params.branchId),
    normalizeBranchLogoKey(params.branchCode),
  ].filter(Boolean);

  const curBranding = readCachedBranchReceiptBranding();
  if (keys.length === 0) {
    return { ok: false, savedToBranchesTable: false, error: "Missing branch id/code", map: readCachedBranchLogos(), branding: curBranding };
  }

  const cleanLogo = params.logoUrl ? params.logoUrl.trim() : "";
  const nextMap: BranchLogoMap = { ...readCachedBranchLogos() };
  const nextBranding: BranchReceiptBrandingMap = { ...curBranding };

  for (const k of keys) {
    if (cleanLogo) {
      nextMap[k] = cleanLogo;
      nextBranding[k] = { ...(nextBranding[k] || {}), logoUrl: cleanLogo };
    } else {
      delete nextMap[k];
      if (nextBranding[k]) {
        const copy = { ...nextBranding[k] };
        delete copy.logoUrl;
        if (Object.keys(copy).length === 0) delete nextBranding[k];
        else nextBranding[k] = copy;
      }
    }
  }

  // 1. Primary path: SECURITY DEFINER RPC (works for both Admin & Branch Manager)
  try {
    const { data, error } = await (supabase as any).rpc("upsert_branch_receipt_branding", {
      p_branch_id: params.branchId || null,
      p_branch_code: params.branchCode || null,
      p_logo_url: cleanLogo || null,
      p_update_logo: true,
      p_update_text: false,
    });
    if (!error && data?.ok) {
      writeCachedBranchLogos(nextMap, nextBranding);
      return { ok: true, savedToBranchesTable: Boolean(data.branch_id), map: nextMap, branding: nextBranding };
    }
  } catch {
    // RPC may not be deployed yet — fall back to direct updates below (works for Admins)
  }

  let ok = false;
  let lastError: string | undefined;
  try {
    const { data: csRow, error: csFetchErr } = await supabase
      .from("company_settings")
      .select("id, branding")
      .limit(1)
      .maybeSingle();

    if (csFetchErr) lastError = csFetchErr.message;
    if (csRow?.id) {
      const b = (csRow as any).branding || {};
      const mergedCloudLogos: BranchLogoMap = { ...(b.branchLogos || {}) };
      const mergedCloudBranding: BranchReceiptBrandingMap = { ...(b.branchReceiptBranding || {}) };
      for (const k of keys) {
        if (cleanLogo) {
          mergedCloudLogos[k] = cleanLogo;
          mergedCloudBranding[k] = { ...(mergedCloudBranding[k] || {}), logoUrl: cleanLogo };
        } else {
          delete mergedCloudLogos[k];
          if (mergedCloudBranding[k]) {
            const copy = { ...mergedCloudBranding[k] };
            delete copy.logoUrl;
            if (Object.keys(copy).length === 0) delete mergedCloudBranding[k];
            else mergedCloudBranding[k] = copy;
          }
        }
      }
      const { error } = await supabase
        .from("company_settings")
        .update({
          branding: {
            ...b,
            branchLogos: mergedCloudLogos,
            branchReceiptBranding: mergedCloudBranding,
          },
        } as any)
        .eq("id", csRow.id);
      if (!error) ok = true;
      else lastError = error.message;
    }
  } catch (e: any) {
    lastError = e?.message || String(e);
  }

  let savedToBranchesTable = false;
  try {
    const isUuid =
      Boolean(params.branchId) &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        String(params.branchId)
      );
    let query = supabase.from("branches").update({ logo_url: cleanLogo || null } as any);
    if (isUuid) query = query.eq("id", String(params.branchId));
    else if (params.branchCode) query = query.eq("code", String(params.branchCode));
    else query = query.eq("code", String(params.branchId));
    const { error } = await query;
    if (!error) {
      savedToBranchesTable = true;
      ok = true;
    }
  } catch {
    // ignore if column not migrated yet
  }

  writeCachedBranchLogos(nextMap, nextBranding);
  return { ok, savedToBranchesTable, error: ok ? undefined : lastError, map: nextMap, branding: nextBranding };
}

/**
 * Saves or clears custom receipt text fields (Arabic name, English name, branch subtitle, phone, footer text)
 * for a specific branch. Uses SECURITY DEFINER RPC first so Branch Managers persist directly to PostgreSQL.
 */
export async function saveBranchReceiptText(params: {
  branchId?: string | null;
  branchCode?: string | null;
  nameAr?: string;
  nameEn?: string;
  branchSubtitle?: string;
  phone?: string;
  footerText?: string;
}): Promise<{ ok: boolean; error?: string; branding: BranchReceiptBrandingMap; logos: BranchLogoMap }> {
  const keys = [
    normalizeBranchLogoKey(params.branchId),
    normalizeBranchLogoKey(params.branchCode),
  ].filter(Boolean);

  const curLogos = readCachedBranchLogos();
  const nextBranding: BranchReceiptBrandingMap = { ...readCachedBranchReceiptBranding() };
  if (keys.length === 0) {
    return { ok: false, error: "Missing branch id/code", branding: nextBranding, logos: curLogos };
  }

  const cleanTextFields: BranchReceiptBranding = {};
  if (params.nameAr?.trim()) cleanTextFields.nameAr = params.nameAr.trim();
  if (params.nameEn?.trim()) cleanTextFields.nameEn = params.nameEn.trim();
  if (params.branchSubtitle?.trim()) cleanTextFields.branchSubtitle = params.branchSubtitle.trim();
  if (params.phone?.trim()) cleanTextFields.phone = params.phone.trim();
  if (params.footerText?.trim()) cleanTextFields.footerText = params.footerText.trim();

  for (const k of keys) {
    const existingLogo = nextBranding[k]?.logoUrl || curLogos[k];
    const merged: BranchReceiptBranding = {
      ...(existingLogo ? { logoUrl: existingLogo } : {}),
      ...cleanTextFields,
    };
    if (Object.keys(merged).length === 0) delete nextBranding[k];
    else nextBranding[k] = merged;
  }

  // 1. Primary path: SECURITY DEFINER RPC (works for both Admin & Branch Manager)
  try {
    const { data, error } = await (supabase as any).rpc("upsert_branch_receipt_branding", {
      p_branch_id: params.branchId || null,
      p_branch_code: params.branchCode || null,
      p_update_logo: false,
      p_name_ar: params.nameAr?.trim() || null,
      p_name_en: params.nameEn?.trim() || null,
      p_branch_subtitle: params.branchSubtitle?.trim() || null,
      p_phone: params.phone?.trim() || null,
      p_footer_text: params.footerText?.trim() || null,
      p_update_text: true,
    });
    if (!error && data?.ok) {
      writeCachedBranchLogos(curLogos, nextBranding);
      return { ok: true, branding: nextBranding, logos: curLogos };
    }
  } catch {
    // RPC may not be deployed yet — fall back to direct update below
  }

  let ok = false;
  let lastError: string | undefined;
  try {
    const { data: csRow, error: csFetchErr } = await supabase
      .from("company_settings")
      .select("id, branding")
      .limit(1)
      .maybeSingle();

    if (csFetchErr) lastError = csFetchErr.message;
    if (csRow?.id) {
      const b = (csRow as any).branding || {};
      const mergedCloudBranding: BranchReceiptBrandingMap = { ...(b.branchReceiptBranding || {}) };
      for (const k of keys) {
        const existingLogo = mergedCloudBranding[k]?.logoUrl || b.branchLogos?.[k] || curLogos[k];
        const merged: BranchReceiptBranding = {
          ...(existingLogo ? { logoUrl: existingLogo } : {}),
          ...cleanTextFields,
        };
        if (Object.keys(merged).length === 0) delete mergedCloudBranding[k];
        else mergedCloudBranding[k] = merged;
      }
      const { error } = await supabase
        .from("company_settings")
        .update({
          branding: {
            ...b,
            branchReceiptBranding: mergedCloudBranding,
          },
        } as any)
        .eq("id", csRow.id);
      if (!error) ok = true;
      else lastError = error.message;
    }
  } catch (e: any) {
    lastError = e?.message || String(e);
  }

  writeCachedBranchLogos(curLogos, nextBranding);
  return { ok, error: ok ? undefined : lastError, branding: nextBranding, logos: curLogos };
}

/**
 * Resizes and compresses an uploaded logo image file into a crisp, lightweight
 * data URL suitable for thermal receipt headers and fast cloud sync.
 */
export function compressBranchLogoFile(file: File, maxWidth = 420, maxHeight = 200): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith("image/")) {
      reject(new Error("Please select a valid image file (PNG, JPG, WebP, SVG)."));
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      reject(new Error("Image size must be less than 5 MB."));
      return;
    }

    if (file.type === "image/svg+xml" && file.size <= 120 * 1024) {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error("Failed to read SVG file."));
      reader.readAsDataURL(file);
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Failed to read image file."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Failed to load image."));
      img.onload = () => {
        const ratio = Math.min(maxWidth / img.width, maxHeight / img.height, 1);
        const w = Math.max(1, Math.round(img.width * ratio));
        const h = Math.max(1, Math.round(img.height * ratio));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(String(reader.result || ""));
          return;
        }
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL("image/png", 0.9);
        resolve(dataUrl);
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  });
}
