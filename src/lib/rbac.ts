import { defaultRoles, type Bi, type RoleItem } from "./demo-data";

const ROLES_STORAGE_KEY = "wazeer_erp_roles_v1";

export interface RbacUserLike {
  id?: string;
  email?: string;
  role: string;
  allowedPages?: string[];
  allowedActions?: string[];
}

/**
 * Returns the active role definitions from localStorage merged with defaultRoles.
 */
export function getEffectiveRoles(): RoleItem[] {
  if (typeof window === "undefined") return defaultRoles;
  try {
    const raw = localStorage.getItem(ROLES_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const merged: RoleItem[] = [...parsed];
        for (const d of defaultRoles) {
          if (!merged.some((r) => r.key === d.key)) {
            merged.push(d);
          }
        }
        return merged;
      }
    }
  } catch {}
  return defaultRoles;
}

/**
 * Resolves default allowedPages, allowedActions, and bilingual label for a role key.
 */
export function resolveRoleDefaults(roleKey: string): {
  allowedPages: string[];
  allowedActions: string[];
  roleLabel: Bi;
} {
  const normalized = (roleKey || "employee").toLowerCase();
  if (normalized === "superadmin") {
    return {
      allowedPages: ["*"],
      allowedActions: ["*"],
      roleLabel: { ar: "سوبر أدمين (صلاحيات كاملة دائمة)", en: "Super Admin" },
    };
  }

  const roles = getEffectiveRoles();
  const matched = roles.find((r) => r.key.toLowerCase() === normalized);
  if (matched) {
    return {
      allowedPages: matched.allowedPages.length > 0 ? matched.allowedPages : ["/pos"],
      allowedActions: matched.allowedActions || [],
      roleLabel: matched.name,
    };
  }

  if (normalized === "pos_cashier") {
    return {
      allowedPages: ["/pos"],
      allowedActions: ["invoice.create", "pos.shift_open", "pos.shift_close"],
      roleLabel: { ar: "كاشير نقطة البيع (POS)", en: "POS Cashier" },
    };
  }

  return {
    allowedPages: ["/pos"],
    allowedActions: [],
    roleLabel: { ar: "موظف معتمد", en: "Staff Member" },
  };
}

export function isSuperAdmin(user?: RbacUserLike | null): boolean {
  return Boolean(user && user.role === "superadmin");
}

export function getEffectiveAllowedPages(user: RbacUserLike): string[] {
  if (isSuperAdmin(user)) return ["*"];
  if (user.allowedPages && user.allowedPages.length > 0) {
    return user.allowedPages;
  }
  return resolveRoleDefaults(user.role).allowedPages;
}

export function getEffectiveAllowedActions(user: RbacUserLike): string[] {
  if (isSuperAdmin(user)) return ["*"];
  if (user.allowedActions && user.allowedActions.length > 0) {
    return user.allowedActions;
  }
  return resolveRoleDefaults(user.role).allowedActions;
}

/**
 * Single source of truth for page access across sidebar, drawer, search, and route guard.
 * Only `superadmin` has unconditional full access. `admin` obeys its assigned pages/actions.
 */
export function canAccessPage(user: RbacUserLike, path: string): boolean {
  const normalizedPath = path === "/" ? "/" : path.replace(/\/$/, "");
  if (isSuperAdmin(user)) return true;

  const pages = getEffectiveAllowedPages(user);
  if (pages.includes("*")) return true;

  // /branches-users is strictly SuperAdmin or explicitly granted in allowedPages
  if (normalizedPath === "/branches-users") {
    return pages.includes("/branches-users");
  }

  // Branch Managers must NOT access the full multi-branch Call Center workspace (/call-center).
  // They only get their branch-scoped incoming orders screen (/branch-call-center-orders).
  if (normalizedPath === "/call-center" && user.role === "branch_manager") {
    return false;
  }

  if (pages.includes(normalizedPath)) return true;

  // Aliases & parent-child route relationships
  if (normalizedPath === "/discounts" && pages.includes("/sales")) return true;
  if (
    (normalizedPath === "/sales-analysis" || normalizedPath === "/branch-sales") &&
    (pages.includes("/sales") || pages.includes("/reports") || pages.includes("/sales-analysis"))
  ) {
    return true;
  }
  if (
    (normalizedPath === "/branch-manager" || normalizedPath === "/branch-ops") &&
    (user.role === "branch_manager" || pages.includes("/branch-manager") || pages.includes("/branch-sales"))
  ) {
    return true;
  }
  if (
    normalizedPath === "/branch-call-center-orders" &&
    (user.role === "branch_manager" ||
      pages.includes("/branch-call-center-orders") ||
      pages.includes("/branch-manager"))
  ) {
    return true;
  }
  if (
    (normalizedPath === "/customers" || normalizedPath === "/suppliers") &&
    pages.includes("/partners")
  ) {
    return true;
  }

  // Sub-routes (e.g. /sales/INV-101 when /sales is allowed)
  return pages.some(
    (page) => page !== "/" && (normalizedPath === page || normalizedPath.startsWith(page + "/"))
  );
}

/**
 * Single source of truth for action-level permission checks.
 * Only `superadmin` has unconditional full access. `admin` obeys its assigned actions.
 */
export function canPerformAction(user: RbacUserLike, actionId: string): boolean {
  if (isSuperAdmin(user)) return true;
  const actions = getEffectiveAllowedActions(user);
  if (actions.includes("*")) return true;
  return actions.includes(actionId);
}
