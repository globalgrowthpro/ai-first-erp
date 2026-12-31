import { useState, useEffect } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { canAccessPage, canPerformAction, resolveRoleDefaults } from "@/lib/rbac";

export interface AppUser {
  id: string;
  name: { ar: string; en: string };
  email: string;
  role:
    | "superadmin"
    | "admin"
    | "cfo"
    | "kitchen"
    | "sales"
    | "warehouse"
    | "ai"
    | "user"
    | "pos_cashier"
    | "production_manager"
    | "kitchen_supervisor"
    | string;
  roleLabel: { ar: string; en: string };
  department: { ar: string; en: string };
  position: { ar: string; en: string };
  avatarBg: string;
  description: { ar: string; en: string };
  allowedPages: string[];
  allowedActions?: string[] | undefined;
  branchCode?: string;
  branchName?: { ar: string; en: string };
  helpdeskScope?: "branch_only" | "own_created_only" | "assigned_to_me_only" | "all_tickets" | undefined;
  helpdeskBranch?: string | undefined;
  branch?: string | undefined;
}

export type DemoUser = AppUser;

export const POS_CASHIER_ACCOUNT: AppUser = {
  id: "usr-pos-cashier",
  name: { ar: "كاشير نقطة البيع", en: "POS Cashier" },
  email: "cashier@wazeer-elhelw.com",
  role: "pos_cashier",
  roleLabel: { ar: "كاشير نقطة بيع (POS فقط)", en: "POS Cashier (POS Only)" },
  department: { ar: "المبيعات ونقاط البيع", en: "Retail & POS" },
  position: { ar: "كاشير معتمد", en: "Certified Cashier" },
  avatarBg: "from-emerald-600 to-teal-700",
  description: {
    ar: "صلاحية حصرية ومقيدة لشاشة نقطة البيع (POS) فقط مع حظر كافة أقسام وموديلات النظام الأخرى",
    en: "Exclusive access strictly limited to the POS screen; all other ERP modules blocked",
  },
  allowedPages: ["/pos"],
};

export const BRANCH_CASHIERS_REGISTRY: Array<{
  branchCode: string;
  branchNameAr: string;
  branchNameEn: string;
  email: string;
  username: string;
  nameAr: string;
  code: string;
}> = [
  {
    branchCode: "korba",
    branchNameAr: "الكوربة",
    branchNameEn: "Korba",
    email: "cashier.korba@wazeer-elhelw.com",
    username: "cashier_korba",
    nameAr: "أحمد سالم",
    code: "101",
  },
  {
    branchCode: "abbas",
    branchNameAr: "عباس العقاد",
    branchNameEn: "Abbas El-Akkad",
    email: "cashier.abbas@wazeer-elhelw.com",
    username: "cashier_abbas",
    nameAr: "محمد فتحي",
    code: "102",
  },
  {
    branchCode: "helmeya",
    branchNameAr: "الحلمية",
    branchNameEn: "Helmeya",
    email: "cashier.helmeya@wazeer-elhelw.com",
    username: "cashier_helmeya",
    nameAr: "خالد سعيد",
    code: "103",
  },
  {
    branchCode: "khosoos",
    branchNameAr: "الخصوص",
    branchNameEn: "El-Khosoos",
    email: "cashier.khosoos@wazeer-elhelw.com",
    username: "cashier_khosoos",
    nameAr: "محمود بدوي",
    code: "104",
  },
  {
    branchCode: "wost_elbalad",
    branchNameAr: "وسط البلد",
    branchNameEn: "Downtown",
    email: "cashier.downtown@wazeer-elhelw.com",
    username: "cashier_downtown",
    nameAr: "أشرف عثمان",
    code: "105",
  },
  {
    branchCode: "giza",
    branchNameAr: "الجيزة",
    branchNameEn: "Giza",
    email: "cashier.giza@wazeer-elhelw.com",
    username: "cashier_giza",
    nameAr: "حسام حسن",
    code: "106",
  },
  {
    branchCode: "faisal",
    branchNameAr: "فيصل",
    branchNameEn: "Faisal",
    email: "cashier.faisal@wazeer-elhelw.com",
    username: "cashier_faisal",
    nameAr: "عادل رمزي",
    code: "107",
  },
  {
    branchCode: "dar_elsalam",
    branchNameAr: "دار السلام",
    branchNameEn: "Dar El-Salam",
    email: "cashier.darsalam@wazeer-elhelw.com",
    username: "cashier_darsalam",
    nameAr: "كرم عبد العظيم",
    code: "108",
  },
  {
    branchCode: "october_gardens",
    branchNameAr: "حدائق أكتوبر",
    branchNameEn: "October Gardens",
    email: "cashier.october@wazeer-elhelw.com",
    username: "cashier_october",
    nameAr: "أيمن الشاذلي",
    code: "109",
  },
  {
    branchCode: "ahram_gardens",
    branchNameAr: "حدائق الأهرام",
    branchNameEn: "Ahram Gardens",
    email: "cashier.ahram@wazeer-elhelw.com",
    username: "cashier_ahram",
    nameAr: "ياسر مصطفى",
    code: "110",
  },
  {
    branchCode: "hosary",
    branchNameAr: "الحصري",
    branchNameEn: "Al-Hosary",
    email: "cashier.hosary@wazeer-elhelw.com",
    username: "cashier_hosary",
    nameAr: "عمرو شريف",
    code: "111",
  },
  {
    branchCode: "sheikh_zayed",
    branchNameAr: "الشيخ زايد",
    branchNameEn: "Sheikh Zayed",
    email: "cashier.zayed@wazeer-elhelw.com",
    username: "cashier_zayed",
    nameAr: "عمر الدسوقي",
    code: "112",
  },
  {
    branchCode: "mansoura",
    branchNameAr: "المنصورة",
    branchNameEn: "Mansoura",
    email: "cashier.mansoura@wazeer-elhelw.com",
    username: "cashier_mansoura",
    nameAr: "سامح التابعي",
    code: "113",
  },
  {
    branchCode: "banha",
    branchNameAr: "بنها",
    branchNameEn: "Banha",
    email: "cashier.banha@wazeer-elhelw.com",
    username: "cashier_banha",
    nameAr: "نبيل شكري",
    code: "114",
  },
  {
    branchCode: "tenth_ramadan",
    branchNameAr: "العاشر",
    branchNameEn: "10th Ramadan",
    email: "cashier.tenth@wazeer-elhelw.com",
    username: "cashier_tenth",
    nameAr: "طارق سليم",
    code: "115",
  },
];

export const POS_CASHIER_CREDENTIALS = {
  email: "cashier@wazeer-elhelw.com",
  username: "cashier",
} as const;

export const ADMIN_ACCOUNT_CREDENTIALS = {
  email: "wazeerAdmin@erp.org",
  username: "wazeerAdmin",
} as const;

export const DEFAULT_USER: AppUser = {
  id: "usr-1",
  name: { ar: "وزير الحلو", en: "Hafez Rahim" },
  email: "hafez@wazeer-elhelw.com",
  role: "admin",
  roleLabel: { ar: "مسؤول النظام", en: "System Administrator" },
  department: { ar: "الإدارة العامة", en: "Executive Management" },
  position: { ar: "المدير العام", en: "General Manager" },
  avatarBg: "from-purple-600 to-indigo-700",
  description: { ar: "كامل صلاحيات النظام والتحكم", en: "Full administrative control" },
  allowedPages: [
    "/",
    "/pos",
    "/call-center",
    "/pos-shifts",
    "/sales",
    "/sales-analysis",
    "/discounts",
    "/purchases",
    "/accounting",
    "/inventory",
    "/manufacturing",
    "/dispatch",
    "/assets",
    "/partners",
    "/customers",
    "/suppliers",
    "/hr",
    "/reports",
    "/audit",
    "/todo",
    "/helpdesk",
    "/ai",
    "/ai-modules",
    "/settings",
  ],
};

export interface ProvisionedAccount {
  email: string;
  passwordPlain?: string | undefined;
  role: string;
  userId: string;
  name: { ar: string; en: string };
  department?: { ar: string; en: string } | undefined;
  position?: { ar: string; en: string } | undefined;
  updatedAt: string;
  allowedActions?: string[] | undefined;
  helpdeskScope?: "branch_only" | "own_created_only" | "assigned_to_me_only" | "all_tickets" | undefined;
  helpdeskBranch?: string | undefined;
  branch?: string | undefined;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function isUuid(val?: string | null): boolean {
  return typeof val === "string" && UUID_REGEX.test(val);
}

const PROV_STORAGE_KEY = "wazeer_provisioned_accounts_v1";

function readCachedProvisionedAccounts(): Map<string, ProvisionedAccount> {
  const map = new Map<string, ProvisionedAccount>();
  if (typeof window === "undefined") return map;
  try {
    // Legacy cache removed: clear any old copy that may contain passwords
    localStorage.removeItem(PROV_STORAGE_KEY);
    const raw = null as string | null;
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) {
        for (const item of arr) {
          if (item?.email) map.set(item.email.toLowerCase(), item);
        }
      }
    }
  } catch {}
  return map;
}

function writeCachedProvisionedAccounts(map: Map<string, ProvisionedAccount>) {
  if (typeof window === "undefined") return;
  try {
    void map; // in-memory only
  } catch {}
}

// In-memory registry backed by localStorage & synced with Supabase
const provisionedAccountsMap = readCachedProvisionedAccounts();

export async function saveProvisionedAccount(account: {
  email: string;
  password?: string | undefined;
  role: string;
  userId: string;
  name?: { ar: string; en: string } | undefined;
  department?: { ar: string; en: string } | undefined;
  position?: { ar: string; en: string } | undefined;
  allowedPages?: string[] | undefined;
  allowedActions?: string[] | undefined;
  helpdeskScope?: "branch_only" | "own_created_only" | "assigned_to_me_only" | "all_tickets" | undefined;
  helpdeskBranch?: string | undefined;
  branch?: string | undefined;
}) {
  const normalizedEmail = account.email.trim().toLowerCase();
  const entry: ProvisionedAccount = {
    email: normalizedEmail,
    passwordPlain: undefined,
    role: account.role,
    userId: account.userId,
    name: account.name || { ar: "مستخدم النظام", en: "System User" },
    department: account.department,
    position: account.position,
    updatedAt: new Date().toISOString(),
    allowedActions: account.allowedActions,
    helpdeskScope: account.helpdeskScope,
    helpdeskBranch: account.helpdeskBranch,
    branch: account.branch,
  };

  provisionedAccountsMap.set(normalizedEmail, entry);
  writeCachedProvisionedAccounts(provisionedAccountsMap);

  // Synchronize directly to Supabase profiles, user_roles & user_pages tables
  let targetUserId: string | null = isUuid(account.userId) ? account.userId : null;
  let authSyncError: unknown = null;

  // Create / update the real sign-in account FIRST (admin only, done on the server)
  try {
    const { upsertAuthAccount } = await import("@/lib/accounts.functions");
    const res = await upsertAuthAccount({
      data: {
        email: normalizedEmail,
        password: account.password || undefined,
        nameAr: account.name?.ar,
        nameEn: account.name?.en,
      },
    });
    if (res?.userId) targetUserId = res.userId;
  } catch (authErr) {
    authSyncError = authErr;
    if (account.password) {
      throw authErr;
    }
    console.warn("[Auth Store] Could not create sign-in account:", authErr);
  }

  try {
    if (!targetUserId) {
      const { data: matched } = await supabase
        .from("profiles")
        .select("id")
        .eq("email", normalizedEmail)
        .maybeSingle();
      if (matched?.id && isUuid(matched.id)) {
        targetUserId = matched.id;
      } else {
        targetUserId = crypto.randomUUID();
      }
    }

    // Remove any orphan profile row with the same email but a different UUID so upsert succeeds cleanly
    const { data: existingByEmail } = await supabase
      .from("profiles")
      .select("id")
      .eq("email", normalizedEmail)
      .maybeSingle();
    if (existingByEmail?.id && existingByEmail.id !== targetUserId) {
      await supabase.from("user_pages").delete().eq("user_id", existingByEmail.id);
      await supabase.from("user_roles").delete().eq("user_id", existingByEmail.id);
      await supabase.from("profiles").delete().eq("id", existingByEmail.id);
    }

    const { error: profErr } = await supabase.from("profiles").upsert({
      id: targetUserId,
      email: normalizedEmail,
      full_name_ar: account.name?.ar || "مستخدم النظام",
      full_name_en: account.name?.en || "System User",
      is_active: true,
      branch: account.branch || account.helpdeskBranch || null,
      helpdesk_scope: account.helpdeskScope || null,
      helpdesk_branch: account.branch || account.helpdeskBranch || null,
      allowed_actions: account.allowedActions || null,
      updated_at: new Date().toISOString(),
    } as any);
    if (profErr) {
      console.warn("[Auth Store] Error upserting profile:", profErr);
    }

    if (account.role) {
      await supabase.from("user_roles").delete().eq("user_id", targetUserId);
      const { error: roleErr } = await supabase.from("user_roles").insert({
        user_id: targetUserId,
        role: account.role as any,
      });
      if (roleErr) {
        console.warn("[Auth Store] Error inserting user_roles:", roleErr);
      }
    }

    if (account.allowedPages && account.allowedPages.length > 0) {
      try {
        await supabase.from("user_pages").delete().eq("user_id", targetUserId);
        const valid = account.allowedPages.filter((p) => p && p !== "*");
        if (valid.length > 0) {
          const { error: pageErr } = await supabase
            .from("user_pages")
            .insert(valid.map((pagePath) => ({ user_id: targetUserId!, page_path: pagePath })));
          if (pageErr) {
            console.warn("[Auth Store] Error inserting user_pages:", pageErr);
          }
        }
      } catch (pageErr) {
        console.warn("[Auth Store] Could not sync user_pages to Supabase:", pageErr);
      }
    }
  } catch (err) {
    console.warn("[Auth Store] Could not sync provisioned account to Supabase:", err);
    if (authSyncError) throw authSyncError;
  }

  return targetUserId || account.userId;
}

export function getProvisionedAccount(email: string): ProvisionedAccount | undefined {
  return provisionedAccountsMap.get(email.trim().toLowerCase());
}

const AUTH_USER_KEY = "wazeer_erp_auth_user";
const AUTH_STATUS_KEY = "wazeer_erp_is_auth";

function readStoredUser(): AppUser | null {
  return null;
}

function readStoredAuth(): boolean {
  return false;
}

// Remove legacy locally-stored sessions; the session now lives in Supabase Auth only
if (typeof window !== "undefined") {
  try {
    localStorage.removeItem(AUTH_USER_KEY);
    localStorage.removeItem(AUTH_STATUS_KEY);
  } catch {}
}

let globalReady = false;

let globalUser: AppUser | null = readStoredUser();
let globalIsAuth = readStoredAuth();

export function getActiveAuthUser(): AppUser {
  return globalUser || readStoredUser() || DEFAULT_USER;
}
const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) {
    l();
  }
}

function persistSession(user: AppUser | null, isAuth: boolean) {
  globalUser = user;
  globalIsAuth = isAuth;
  if (typeof window !== "undefined") {
    try {
      globalReady = true;
    } catch {}
  }
  emit();
}

let initialized = false;

// Sync accounts from Supabase profiles on startup
async function syncAccountsFromSupabase() {
  try {
    const { data: profiles } = await supabase
      .from("profiles")
      .select("id, email, full_name_ar, full_name_en, is_active, department_id, position_id");
    const { data: roles } = await supabase.from("user_roles").select("user_id, role");

    if (profiles) {
      for (const p of profiles) {
        if (!p.email) continue;
        const normalized = p.email.toLowerCase().trim();
        const isProfileAdmin =
          normalized === "wazeeradmin@erp.org" ||
          normalized.includes("admin") ||
          (p.full_name_ar && p.full_name_ar.includes("أدمين")) ||
          (p.full_name_en && p.full_name_en.toLowerCase().includes("admin"));

        const role =
          roles?.find((r) => r.user_id === p.id)?.role || (isProfileAdmin ? "admin" : "sales");
        if (!provisionedAccountsMap.has(normalized)) {
          provisionedAccountsMap.set(normalized, {
            email: normalized,
            role,
            userId: p.id,
            name: {
              ar: p.full_name_ar || (isProfileAdmin ? "مسؤول النظام" : ""),
              en: p.full_name_en || (isProfileAdmin ? "Administrator" : ""),
            },
            updatedAt: new Date().toISOString(),
          });
        }
      }
    }
  } catch (err) {
    console.warn("[Auth Store] Failed to sync accounts from Supabase:", err);
  }
}

export function useAuthStore() {
  const [currentUser, setCurrentUser] = useState<AppUser | null>(globalUser);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(globalIsAuth);
  const [authReady, setAuthReady] = useState<boolean>(globalReady);

  useEffect(() => {
    const handle = () => {
      setCurrentUser(globalUser);
      setIsAuthenticated(globalIsAuth);
      setAuthReady(globalReady);
    };
    listeners.add(handle);
    return () => {
      listeners.delete(handle);
    };
  }, []);

  const getDynamicPagesForUser = async (
    userId: string,
    email?: string,
  ): Promise<string[] | null> => {
    try {
      let targetId = userId;
      const cleanEmail = email?.trim().toLowerCase();

      // If userId is not a UUID, resolve it from profiles via email
      if (
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(targetId) &&
        cleanEmail
      ) {
        const { data: prof } = await supabase
          .from("profiles")
          .select("id")
          .eq("email", cleanEmail)
          .maybeSingle();
        if (prof?.id) targetId = prof.id;
      }

      if (
        targetId &&
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(targetId)
      ) {
        const { data: dbPages } = await supabase
          .from("user_pages")
          .select("page_path")
          .eq("user_id", targetId);
        if (dbPages && dbPages.length > 0) {
          return dbPages.map((p: any) => p.page_path);
        }
      }
    } catch (err) {
      console.warn("[Auth Store] Could not query user_pages from Supabase:", err);
    }
    return null;
  };

  const loadUserProfile = async (userId: string, email: string): Promise<boolean> => {
    const cleanEmail = email.trim().toLowerCase();
    const dynamicPages = await getDynamicPagesForUser(userId, cleanEmail);

    // 1. Check if branch cashier from registry
    const branchReg = BRANCH_CASHIERS_REGISTRY.find(
      (bc) =>
        bc.email.toLowerCase() === cleanEmail ||
        bc.username.toLowerCase() === cleanEmail ||
        cleanEmail.includes(bc.branchCode) ||
        userId.includes(bc.branchCode),
    );

    if (branchReg) {
      persistSession(
        {
          id: userId || `usr-cashier-${branchReg.branchCode}`,
          name: {
            ar: `كاشير ${branchReg.nameAr} (${branchReg.branchNameAr})`,
            en: `Cashier ${branchReg.nameAr} (${branchReg.branchNameEn})`,
          },
          email: cleanEmail,
          role: "pos_cashier",
          roleLabel: {
            ar: `كاشير فرع ${branchReg.branchNameAr}`,
            en: `${branchReg.branchNameEn} Cashier`,
          },
          department: {
            ar: `فرع ${branchReg.branchNameAr}`,
            en: `${branchReg.branchNameEn} Branch`,
          },
          position: { ar: "كاشير فرع معتمد", en: "Branch Cashier" },
          avatarBg: "from-emerald-600 to-teal-700",
          description: {
            ar: `حساب تشغيل كاشير معتمد لفرع ${branchReg.branchNameAr}`,
            en: `Authorized cashier account for ${branchReg.branchNameEn} Branch`,
          },
          allowedPages: dynamicPages && dynamicPages.length > 0 ? dynamicPages : ["/pos"],
          branchCode: branchReg.branchCode,
          branchName: {
            ar: `فرع ${branchReg.branchNameAr}`,
            en: `${branchReg.branchNameEn} Branch`,
          },
        },
        true,
      );
      return;
    }

    // 2. Check if generic POS Cashier
    if (
      cleanEmail === "cashier@wazeer-elhelw.com" ||
      cleanEmail === "pos@wazeer-elhelw.com" ||
      cleanEmail === "cashier"
    ) {
      persistSession(
        {
          ...POS_CASHIER_ACCOUNT,
          id: userId || POS_CASHIER_ACCOUNT.id,
          email: cleanEmail,
          allowedPages: dynamicPages && dynamicPages.length > 0 ? dynamicPages : ["/pos"],
        },
        true,
      );
      return;
    }

    // 2b. Check if Call Center Manager account
    if (
      cleanEmail === "callcenter@erp.org" ||
      cleanEmail === "callcenter"
    ) {
      persistSession(
        {
          ...DEFAULT_USER,
          id: userId || "usr-call-center",
          email: "callcenter@erp.org",
          name: { ar: "محمد كمال (مدير الكول سنتر)", en: "Mohamed Kamal (Call Center Manager)" },
          role: "call_center",
          roleLabel: { ar: "مدير وموظف كول سنتر", en: "Call Center Manager & Agent" },
          department: { ar: "مركز الاتصال (الكول سنتر)", en: "Call Center" },
          position: { ar: "مدير الكول سنتر", en: "Call Center Manager" },
          allowedPages:
            dynamicPages && dynamicPages.length > 0 ? dynamicPages : ["/call-center", "/customers"],
          allowedActions: ["invoice.create", "reports.export"],
        },
        true,
      );
      return;
    }

    // 3. Check if primary Master Admin account by email (wazeerAdmin@erp.org)
    if (
      cleanEmail === "wazeeradmin@erp.org" ||
      cleanEmail === "wazeeradmin"
    ) {
      persistSession(
        {
          ...DEFAULT_USER,
          id: userId || "usr-wazeer-admin",
          email: cleanEmail,
          name: { ar: "أدمين وزير الحلو", en: "Wazeer Admin" },
          role: "admin",
          roleLabel: { ar: "مسؤول النظام العام", en: "System Administrator" },
          allowedPages:
            dynamicPages && dynamicPages.length > 0 ? dynamicPages : DEFAULT_USER.allowedPages,
        },
        true,
      );
      return;
    }

    try {
      // Resolve UUID from profiles if needed
      let targetUserId = userId;
      if (
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(targetUserId) &&
        cleanEmail
      ) {
        const { data: prof } = await supabase
          .from("profiles")
          .select("id")
          .eq("email", cleanEmail)
          .maybeSingle();
        if (prof?.id) targetUserId = prof.id;
      }

      const { data: profile } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", targetUserId)
        .maybeSingle();

      // Block inactive accounts from logging in or resuming a session
      if (profile && (profile as any).is_active === false) {
        try {
          await supabase.auth.signOut();
        } catch (_) {}
        persistSession(null, false);
        toast.error("هذا الحساب غير نشط (موقوف) — لا يمكن تسجيل الدخول / Account is inactive");
        return false;
      }

      const { data: roles } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", targetUserId);

      const prov = getProvisionedAccount(cleanEmail);
      const effectiveRole =
        roles && roles.length > 0 && roles[0]?.role
          ? roles[0].role
          : prov?.role || "employee";

      const profAny = profile as any;
      const roleDefaults = resolveRoleDefaults(effectiveRole);

      const userAllowedActions =
        profAny?.allowed_actions && Array.isArray(profAny.allowed_actions) && profAny.allowed_actions.length > 0
          ? profAny.allowed_actions
          : prov?.allowedActions && prov.allowedActions.length > 0
          ? prov.allowedActions
          : roleDefaults.allowedActions;

      const userHelpdeskScope =
        profAny?.helpdesk_scope ||
        prov?.helpdeskScope ||
        (effectiveRole === "admin" ? "all_tickets" : "assigned_to_me_only");

      const userHelpdeskBranch =
        profAny?.branch || profAny?.helpdesk_branch || prov?.helpdeskBranch || undefined;

      const resolvedPages =
        dynamicPages && dynamicPages.length > 0
          ? dynamicPages
          : prov?.allowedPages && prov.allowedPages.length > 0
          ? prov.allowedPages
          : roleDefaults.allowedPages;

      const resolvedNameAr =
        profile?.full_name_ar || (cleanEmail ? cleanEmail.split("@")[0] || "User" : "User");
      const resolvedNameEn =
        profile?.full_name_en || (cleanEmail ? cleanEmail.split("@")[0] || "User" : "User");

      if (effectiveRole === "pos_cashier") {
        persistSession(
          {
            ...POS_CASHIER_ACCOUNT,
            id: targetUserId,
            email: cleanEmail,
            allowedPages: resolvedPages,
            allowedActions: userAllowedActions,
            helpdeskScope: userHelpdeskScope,
            helpdeskBranch: userHelpdeskBranch,
            branchCode: userHelpdeskBranch,
            name: { ar: resolvedNameAr, en: resolvedNameEn },
          },
          true,
        );
      } else if (effectiveRole === "admin") {
        persistSession(
          {
            ...DEFAULT_USER,
            id: targetUserId,
            email: cleanEmail,
            role: "admin",
            roleLabel: { ar: "مسؤول النظام العام", en: "System Administrator" },
            allowedPages: resolvedPages,
            allowedActions: userAllowedActions,
            helpdeskScope: userHelpdeskScope,
            helpdeskBranch: userHelpdeskBranch,
            branchCode: userHelpdeskBranch,
            name: { ar: resolvedNameAr, en: resolvedNameEn },
          },
          true,
        );
      } else {
        const isProdRole =
          effectiveRole === "production_manager" || effectiveRole === "kitchen_supervisor";
        persistSession(
          {
            ...DEFAULT_USER,
            id: targetUserId,
            email: cleanEmail,
            role: effectiveRole as any,
            roleLabel: roleDefaults.roleLabel,
            department: {
              ar: isProdRole ? "إدارة الإنتاج والمصنع المركزي" : DEFAULT_USER.department.ar,
              en: isProdRole ? "Central Factory & Production" : DEFAULT_USER.department.en,
            },
            allowedPages: resolvedPages,
            allowedActions: userAllowedActions,
            helpdeskScope: userHelpdeskScope,
            helpdeskBranch: userHelpdeskBranch,
            branchCode: userHelpdeskBranch,
            name: { ar: resolvedNameAr, en: resolvedNameEn },
          },
          true,
        );
      }
      return true;
    } catch (_) {
      persistSession(
        {
          ...DEFAULT_USER,
          id: userId,
          email: cleanEmail,
          role: "employee",
          roleLabel: { ar: "موظف معتمد", en: "Staff Member" },
          allowedPages:
            dynamicPages && dynamicPages.length > 0 ? dynamicPages : ["/pos"],
        },
        true,
      );
      return true;
    }
  };

  useEffect(() => {
    if (!initialized) {
      initialized = true;

      // Sync user profiles from Supabase
      syncAccountsFromSupabase();

      // Helper: extract JWT `iat` (in ms) from a Supabase session access token
let globalSessionIssuedAtMs = 0;

function extractSessionIssuedAtMs(session: any): number {
  try {
    const token = session?.access_token;
    if (typeof token === "string" && token.includes(".")) {
      const part = token.split(".")[1];
      if (part) {
        const b64 = part.replace(/-/g, "+").replace(/_/g, "/");
        const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
        const payload = JSON.parse(atob(padded));
        if (typeof payload?.iat === "number") {
          return payload.iat * 1000;
        }
      }
    }
    if (session?.user?.last_sign_in_at) {
      const ts = new Date(session.user.last_sign_in_at).getTime();
      if (!Number.isNaN(ts)) return ts;
    }
  } catch {}
  return Date.now();
}

async function forceGlobalLogoutForPasswordChange() {
  globalSessionIssuedAtMs = 0;
  try {
    await supabase.auth.signOut({ scope: "global" });
  } catch (_) {
    try {
      await supabase.auth.signOut();
    } catch (_) {}
  }
  persistSession(null, false);
  toast.error(
    "تم تغيير كلمة المرور — تم تسجيل الخروج من جميع الأجهزة / Password was changed — signed out from all devices"
  );
}

// Check live session with Supabase Auth or refresh custom ERP account session from DB
      supabase.auth
        .getSession()
        .then(async ({ data: { session } }) => {
          if (session?.user) {
            globalSessionIssuedAtMs = extractSessionIssuedAtMs(session);
            // Verify password was not changed after this session token was issued
            try {
              const { data: prof } = await supabase
                .from("profiles")
                .select("password_changed_at, is_active")
                .eq("id", session.user.id)
                .maybeSingle();
              if (prof && (prof as any).is_active === false) {
                await supabase.auth.signOut();
                persistSession(null, false);
                return;
              }
              const pwChangedRaw = (prof as any)?.password_changed_at;
              if (pwChangedRaw) {
                const pwChangedMs = new Date(pwChangedRaw).getTime();
                if (!Number.isNaN(pwChangedMs) && globalSessionIssuedAtMs > 0 && pwChangedMs > globalSessionIssuedAtMs + 5000) {
                  await forceGlobalLogoutForPasswordChange();
                  return;
                }
              }
            } catch (_) {}
            loadUserProfile(session.user.id, session.user.email || "");
          } else {
            globalSessionIssuedAtMs = 0;
            persistSession(null, false);
          }
        })
        .catch(() => persistSession(null, false));

      supabase.auth.onAuthStateChange((event, session) => {
        if (event === "SIGNED_OUT") {
          globalSessionIssuedAtMs = 0;
          persistSession(null, false);
        } else if (event === "SIGNED_IN" || event === "USER_UPDATED") {
          if (session?.user) {
            globalSessionIssuedAtMs = extractSessionIssuedAtMs(session);
            loadUserProfile(session.user.id, session.user.email || "");
          }
        }
      });

      // Subscribe ONCE to real-time changes on public.user_pages table
      try {
        supabase
          .channel("auth_user_pages_realtime_sync")
          .on(
            "postgres_changes",
            { event: "*", schema: "public", table: "user_pages" },
            async (payload: any) => {
              const current = globalUser;
              if (!current) return;
              const targetUserId = payload.new?.user_id || payload.old?.user_id;

              let matchesCurrent = current.id === targetUserId;
              if (!matchesCurrent && current.email) {
                const { data: prof } = await supabase
                  .from("profiles")
                  .select("id")
                  .eq("email", current.email.toLowerCase().trim())
                  .maybeSingle();
                if (prof?.id === targetUserId) {
                  matchesCurrent = true;
                }
              }

              if (matchesCurrent && targetUserId) {
                const { data: dbPages } = await supabase
                  .from("user_pages")
                  .select("page_path")
                  .eq("user_id", targetUserId);

                const freshPages =
                  dbPages && dbPages.length > 0
                    ? dbPages.map((p: any) => p.page_path)
                    : resolveRoleDefaults(current.role).allowedPages;

                persistSession(
                  {
                    ...current,
                    allowedPages: freshPages,
                  },
                  true,
                );
              }
            },
          )
          .on(
            "postgres_changes",
            { event: "UPDATE", schema: "public", table: "profiles" },
            async (payload: any) => {
              const current = globalUser;
              if (!current || !payload.new) return;
              const matchesUser =
                payload.new.id === current.id ||
                (payload.new.email &&
                  current.email &&
                  String(payload.new.email).toLowerCase().trim() === current.email.toLowerCase().trim());
              if (matchesUser && payload.new.is_active === false) {
                try {
                  await supabase.auth.signOut();
                } catch (_) {}
                persistSession(null, false);
                toast.error("تم إيقاف هذا الحساب من قبل مسؤول النظام / Your account has been deactivated");
                return;
              }
              if (matchesUser && payload.new.password_changed_at) {
                const pwChangedMs = new Date(payload.new.password_changed_at).getTime();
                if (
                  !Number.isNaN(pwChangedMs) &&
                  (globalSessionIssuedAtMs === 0 || pwChangedMs > globalSessionIssuedAtMs + 5000)
                ) {
                  await forceGlobalLogoutForPasswordChange();
                }
              }
            },
          )
          .subscribe();
      } catch (err) {
        console.warn("[Auth Store] Realtime channel setup error:", err);
      }

      if (typeof window !== "undefined") {
        window.addEventListener("wazeer_user_permissions_updated", ((e: CustomEvent) => {
          const current = globalUser;
          if (!current || !e.detail) return;
          const { id, updates } = e.detail;
          const matchesId = current.id === id;
          const matchesEmail = Boolean(
            updates?.email && current.email && current.email.toLowerCase() === updates.email.toLowerCase()
          );
          if (!matchesId && !matchesEmail) return;
          const nextRole = updates.role || current.role;
          const roleDefaults = resolveRoleDefaults(nextRole);
          persistSession(
            {
              ...current,
              ...(updates.role ? { role: updates.role, roleLabel: roleDefaults.roleLabel } : {}),
              ...(updates.allowedPages !== undefined ? { allowedPages: updates.allowedPages } : {}),
              ...(updates.allowedActions !== undefined ? { allowedActions: updates.allowedActions } : {}),
            },
            true
          );
        }) as EventListener);
      }
    }
  }, []);

  const login = async (rawEmail: string, rawPass: string): Promise<boolean> => {
    const email = rawEmail.trim().toLowerCase();
    const pass = rawPass.trim();

    // Usernames are aliases for real accounts; the password is always checked by Supabase Auth
    let authEmail = email;
    const branchCashier = BRANCH_CASHIERS_REGISTRY.find(
      (bc) => email === bc.email.toLowerCase() || email === bc.username.toLowerCase(),
    );
    if (branchCashier) authEmail = branchCashier.email.toLowerCase();
    else if (email === "wazeeradmin" || email === "admin") authEmail = "wazeeradmin@erp.org";
    else if (email === "callcenter" || email === "call_center") authEmail = "callcenter@erp.org";

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: authEmail,
        password: pass,
      });
      if (!error && data?.user) {
        const isActive = await loadUserProfile(data.user.id, data.user.email || authEmail);
        return isActive;
      }
    } catch (_) {}

    return false;
  };

  const loginSync = (_email: string, _pass: string) => false;
  const loginAs = (_userId: string) => {};

  const logout = async () => {
    try {
      await supabase.auth.signOut();
    } catch (_) {}
    persistSession(null, false);
  };

  const setAuthenticated = (val: boolean) => {
    if (!val) void logout();
  };

  const adminAccount: AppUser = {
    ...DEFAULT_USER,
    id: "usr-wazeer-admin",
    name: { ar: "أدمين وزير الحلو", en: "Wazeer Admin" },
    email: "wazeerAdmin@erp.org",
    role: "admin",
    roleLabel: { ar: "مسؤول النظام (لوحة التحكم)", en: "System Administrator" },
  };

  return {
    currentUser: currentUser || DEFAULT_USER,
    isAuthenticated,
    authReady,
    demoAccounts: [adminAccount, POS_CASHIER_ACCOUNT] as AppUser[],
    login: loginSync,
    loginAsync: login,
    loginAs,
    logout,
    setAuthenticated,
    canAccessPage: (path: string) => canAccessPage(currentUser || DEFAULT_USER, path),
    canPerformAction: (actionId: string) => canPerformAction(currentUser || DEFAULT_USER, actionId),
  };
}

export function usePermission() {
  const { currentUser } = useAuthStore();
  return {
    isSuperAdmin: currentUser.role === "superadmin",
    isAdmin: currentUser.role === "superadmin" || currentUser.role === "admin",
    canAccessPage: (path: string) => canAccessPage(currentUser, path),
    canPerformAction: (actionId: string) => canPerformAction(currentUser, actionId),
  };
}
