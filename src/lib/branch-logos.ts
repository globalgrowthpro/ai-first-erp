import { supabase } from "@/integrations/supabase/client";

const STORAGE_KEY = "wazeer_erp_branch_logos_v1";
export const BRANCH_LOGOS_UPDATED_EVENT = "wazeer-branch-logos-updated";

export type BranchLogoMap = Record<string, string>;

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

export function writeCachedBranchLogos(map: BranchLogoMap): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
    window.dispatchEvent(new CustomEvent(BRANCH_LOGOS_UPDATED_EVENT, { detail: map }));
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
 * Loads per-branch logos from both:
 *  1) `company_settings.branding.branchLogos` (always available, cross-device cloud sync)
 *  2) `public.branches.logo_url` (when column exists in DB)
 * Merges them and caches locally for instant reads.
 */
export async function fetchBranchLogos(): Promise<BranchLogoMap> {
  const next: BranchLogoMap = { ...readCachedBranchLogos() };

  try {
    const { data: cs } = await supabase
      .from("company_settings")
      .select("branding")
      .limit(1)
      .maybeSingle();

    const cloudMap = (cs as any)?.branding?.branchLogos;
    if (cloudMap && typeof cloudMap === "object") {
      Object.entries(cloudMap).forEach(([k, v]) => {
        const nk = normalizeBranchLogoKey(k);
        if (!nk) return;
        const val = typeof v === "string" ? v.trim() : "";
        if (val) next[nk] = val;
        else delete next[nk];
      });
    }
  } catch {
    // ignore
  }

  try {
    const { data: branches, error } = await supabase
      .from("branches")
      .select("id, code, name_ar, logo_url");

    if (!error && Array.isArray(branches)) {
      for (const b of branches as any[]) {
        const logo = typeof b.logo_url === "string" ? b.logo_url.trim() : "";
        if (!logo) continue;
        if (b.id) next[normalizeBranchLogoKey(b.id)] = logo;
        if (b.code) next[normalizeBranchLogoKey(b.code)] = logo;
      }
    }
  } catch {
    // branches.logo_url may not exist yet before migration runs — branding.branchLogos covers it
  }

  writeCachedBranchLogos(next);
  return next;
}

/**
 * Saves or clears a custom receipt logo for a specific branch.
 * Persists to BOTH:
 *  - `company_settings.branding.branchLogos` (works immediately on all devices)
 *  - `public.branches.logo_url` (if migration column is present)
 */
export async function saveBranchLogo(params: {
  branchId?: string | null;
  branchCode?: string | null;
  logoUrl: string | null;
}): Promise<{ ok: boolean; savedToBranchesTable: boolean; map: BranchLogoMap }> {
  const keys = [
    normalizeBranchLogoKey(params.branchId),
    normalizeBranchLogoKey(params.branchCode),
  ].filter(Boolean);

  if (keys.length === 0) {
    return { ok: false, savedToBranchesTable: false, map: readCachedBranchLogos() };
  }

  const cleanLogo = params.logoUrl ? params.logoUrl.trim() : "";
  const nextMap: BranchLogoMap = { ...readCachedBranchLogos() };

  for (const k of keys) {
    if (cleanLogo) nextMap[k] = cleanLogo;
    else delete nextMap[k];
  }

  // 1. Persist in company_settings.branding.branchLogos
  let ok = false;
  try {
    const { data: csRow } = await supabase
      .from("company_settings")
      .select("id, branding")
      .limit(1)
      .maybeSingle();

    if (csRow?.id) {
      const branding = (csRow as any).branding || {};
      const mergedCloudLogos: BranchLogoMap = { ...(branding.branchLogos || {}) };
      for (const k of keys) {
        if (cleanLogo) mergedCloudLogos[k] = cleanLogo;
        else delete mergedCloudLogos[k];
      }
      const { error } = await supabase
        .from("company_settings")
        .update({ branding: { ...branding, branchLogos: mergedCloudLogos } } as any)
        .eq("id", csRow.id);
      if (!error) ok = true;
    }
  } catch {
    // ignore
  }

  // 2. Persist in public.branches.logo_url (best effort if migration has been run)
  let savedToBranchesTable = false;
  try {
    const isUuid =
      Boolean(params.branchId) &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        String(params.branchId)
      );

    let query = supabase
      .from("branches")
      .update({ logo_url: cleanLogo || null } as any);

    if (isUuid) {
      query = query.eq("id", String(params.branchId));
    } else if (params.branchCode) {
      query = query.eq("code", String(params.branchCode));
    } else {
      query = query.eq("code", String(params.branchId));
    }

    const { error } = await query;
    if (!error) {
      savedToBranchesTable = true;
      ok = true;
    }
  } catch {
    // ignore if logo_url column doesn't exist yet
  }

  writeCachedBranchLogos(nextMap);
  return { ok, savedToBranchesTable, map: nextMap };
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

    // Keep SVG directly if small enough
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
        // Preserve transparency for PNG/WebP logos
        const dataUrl = canvas.toDataURL("image/png", 0.9);
        resolve(dataUrl);
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  });
}
