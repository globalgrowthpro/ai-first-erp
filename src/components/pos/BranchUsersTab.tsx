import { useState, useEffect, useMemo, useCallback } from "react";
import { createPortal } from "react-dom";
import {
  Building2,
  CheckCircle2,
  Crown,
  Plus,
  RefreshCw,
  Search,
  Shield,
  UserMinus,
  UserPlus,
  Users,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { saveProvisionedAccount } from "@/lib/auth-store";
import { BRANCH_NAMES_MAP } from "@/lib/pos-orders-store";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Btn, DataTable, Td } from "@/components/kit";

interface BranchUsersTabProps {
  selectedBranchId: string;
  onBranchChange: (branchId: string) => void;
}

interface BranchUserRow {
  id: string;
  email: string;
  fullNameAr: string;
  fullNameEn: string;
  role: string;
  branch: string;
  helpdeskBranch: string;
  isActive: boolean;
}

const ROLE_OPTIONS = [
  { value: "branch_manager", ar: "مدير فرع", en: "Branch Manager" },
  { value: "pos_cashier", ar: "كاشير فرع", en: "POS Cashier" },
  { value: "sales", ar: "مبيعات", en: "Sales" },
  { value: "warehouse", ar: "مخازن وجرد", en: "Warehouse" },
  { value: "manager", ar: "مشرف تشغيل", en: "Operations Manager" },
  { value: "admin", ar: "مسؤول نظام", en: "Admin" },
];

export function BranchUsersTab({ selectedBranchId, onBranchChange }: BranchUsersTabProps) {
  const { pick, lang } = useI18n();
  const [users, setUsers] = useState<BranchUserRow[]>([]);
  const [branchMeta, setBranchMeta] = useState<{ managerName?: string | null; code?: string; nameAr?: string }>({});
  const [loading, setLoading] = useState(true);
  const [savingUserId, setSavingUserId] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [scopeFilter, setScopeFilter] = useState<"branch" | "unassigned" | "all">("all");

  // Add / Provision Modal
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [newNameAr, setNewNameAr] = useState("");
  const [newNameEn, setNewNameEn] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRole, setNewRole] = useState("pos_cashier");
  const [newBranch, setNewBranch] = useState(selectedBranchId);
  const [creating, setCreating] = useState(false);

  const branchOptions = useMemo(
    () => Object.entries(BRANCH_NAMES_MAP).map(([id, names]) => ({ id, ar: names.ar, en: names.en })),
    []
  );

  const currentBranchInfo = useMemo(
    () => BRANCH_NAMES_MAP[selectedBranchId] || { ar: selectedBranchId, en: selectedBranchId },
    [selectedBranchId]
  );

  const fetchBranchUsers = useCallback(async () => {
    setLoading(true);
    try {
      const [profRes, rolesRes, brRes] = await Promise.all([
        supabase
          .from("profiles")
          .select("id, email, full_name_ar, full_name_en, is_active, branch, helpdesk_branch")
          .order("full_name_ar"),
        supabase.from("user_roles").select("user_id, role"),
        supabase
          .from("branches")
          .select("code, name_ar, manager_name")
          .eq("code", selectedBranchId)
          .maybeSingle(),
      ]);

      const roleMap = new Map<string, string>();
      if (Array.isArray(rolesRes.data)) {
        for (const r of rolesRes.data as any[]) {
          if (r.user_id && r.role) roleMap.set(r.user_id, String(r.role));
        }
      }

      if (brRes.data) {
        setBranchMeta({
          managerName: (brRes.data as any).manager_name || null,
          code: (brRes.data as any).code,
          nameAr: (brRes.data as any).name_ar,
        });
      } else {
        setBranchMeta({ managerName: null });
      }

      if (Array.isArray(profRes.data)) {
        const mapped: BranchUserRow[] = (profRes.data as any[]).map((p) => ({
          id: String(p.id),
          email: String(p.email || ""),
          fullNameAr: String(p.full_name_ar || p.email || ""),
          fullNameEn: String(p.full_name_en || p.full_name_ar || ""),
          role: roleMap.get(p.id) || "sales",
          branch: String(p.branch || ""),
          helpdeskBranch: String(p.helpdesk_branch || ""),
          isActive: p.is_active !== false,
        }));
        setUsers(mapped);
      }
    } catch (err) {
      console.error("Failed to load branch users:", err);
    } finally {
      setLoading(false);
    }
  }, [selectedBranchId]);

  useEffect(() => {
    fetchBranchUsers();
  }, [fetchBranchUsers]);

  useEffect(() => {
    setNewBranch(selectedBranchId);
  }, [selectedBranchId]);

  const matchesSelectedBranch = useCallback(
    (u: BranchUserRow) => {
      const b = u.branch.toLowerCase();
      const hb = u.helpdeskBranch.toLowerCase();
      const sel = selectedBranchId.toLowerCase();
      const selAr = currentBranchInfo.ar.replace("فرع ", "").split("—")[0]?.trim().toLowerCase() || "";
      const mail = u.email.toLowerCase();
      return (
        b === sel ||
        hb === sel ||
        (selAr && (b.includes(selAr) || hb.includes(selAr))) ||
        mail.includes(`.${sel}@`) ||
        (sel === "wost_elbalad" && mail.includes("downtown")) ||
        (sel === "october_gardens" && mail.includes("october")) ||
        (sel === "ahram_gardens" && mail.includes("ahram")) ||
        (sel === "dar_elsalam" && mail.includes("darsalam")) ||
        (sel === "sheikh_zayed" && mail.includes("zayed")) ||
        (sel === "tenth_ramadan" && mail.includes("tenth"))
      );
    },
    [selectedBranchId, currentBranchInfo]
  );

  const branchUsersList = useMemo(() => users.filter(matchesSelectedBranch), [users, matchesSelectedBranch]);

  const assignedManager = useMemo(() => {
    return (
      branchUsersList.find((u) => u.role === "branch_manager" || u.role === "manager") || null
    );
  }, [branchUsersList]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter((u) => {
      if (scopeFilter === "branch" && !matchesSelectedBranch(u)) return false;
      if (scopeFilter === "unassigned" && (u.branch || u.helpdeskBranch)) return false;
      if (q) {
        const hay = `${u.fullNameAr} ${u.fullNameEn} ${u.email} ${u.role} ${u.branch}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [users, scopeFilter, searchQuery, matchesSelectedBranch]);

  const getAllowedPagesForRole = (role: string): string[] => {
    if (role === "admin") return ["/", "/pos", "/pos-shifts", "/branch-manager", "/branch-sales", "/sales", "/purchases", "/inventory", "/reports", "/settings"];
    if (role === "branch_manager" || role === "manager") {
      return ["/branch-manager", "/pos", "/pos-shifts", "/branch-sales", "/inventory", "/helpdesk"];
    }
    if (role === "pos_cashier") return ["/pos"];
    if (role === "warehouse") return ["/inventory", "/dispatch"];
    return ["/sales", "/pos"];
  };

  const handleAssignUserToBranch = async (user: BranchUserRow, targetBranchId: string, newRoleValue?: string) => {
    setSavingUserId(user.id);
    const roleToSave = newRoleValue || user.role;
    const targetBrInfo = BRANCH_NAMES_MAP[targetBranchId];
    try {
      // 1. Update profiles.branch & helpdesk_branch
      const { error: profErr } = await supabase
        .from("profiles")
        .update({
          branch: targetBranchId || null,
          helpdesk_branch: targetBrInfo ? targetBrInfo.ar : targetBranchId || null,
          updated_at: new Date().toISOString(),
        } as any)
        .eq("id", user.id);

      if (profErr) {
        toast.error(profErr.message);
        return;
      }

      // 2. Update user_roles if changed or assigning manager
      if (newRoleValue) {
        try {
          await supabase.from("user_roles").delete().eq("user_id", user.id);
          await supabase.from("user_roles").insert({ user_id: user.id, role: roleToSave as any });
        } catch (roleErr) {
          console.warn("Role update warning:", roleErr);
        }

        // Update user_pages
        const pages = getAllowedPagesForRole(roleToSave);
        try {
          await supabase.from("user_pages").delete().eq("user_id", user.id);
          await supabase
            .from("user_pages")
            .insert(pages.map((pagePath) => ({ user_id: user.id, page_path: pagePath })));
        } catch {}
      }

      // 3. If assigned as branch_manager, update branches.manager_name
      if (roleToSave === "branch_manager" && targetBranchId) {
        await supabase
          .from("branches")
          .update({ manager_name: user.fullNameAr, updated_at: new Date().toISOString() })
          .eq("code", targetBranchId);
      }

      toast.success(
        targetBranchId
          ? pick(`تم تعيين ${user.fullNameAr} على ${targetBrInfo?.ar || targetBranchId}`, `Assigned ${user.fullNameEn} to ${targetBrInfo?.en || targetBranchId}`)
          : pick(`تمت إزالة ${user.fullNameAr} من الفرع`, `Removed ${user.fullNameEn} from branch`)
      );
      await fetchBranchUsers();
    } finally {
      setSavingUserId(null);
    }
  };

  const handleCreateBranchUser = async () => {
    const email = newEmail.trim().toLowerCase();
    const nameAr = newNameAr.trim();
    const nameEn = newNameEn.trim() || nameAr;
    if (!nameAr || !email || !newPassword.trim()) {
      toast.error(pick("يرجى إدخال الاسم والبريد الإلكتروني وكلمة المرور", "Please enter name, email, and password"));
      return;
    }

    setCreating(true);
    try {
      const brInfo = BRANCH_NAMES_MAP[newBranch];
      await saveProvisionedAccount({
        email,
        password: newPassword.trim(),
        role: newRole,
        userId: crypto.randomUUID(),
        name: { ar: nameAr, en: nameEn },
        branch: newBranch,
        helpdeskBranch: brInfo ? brInfo.ar : newBranch,
        allowedPages: getAllowedPagesForRole(newRole),
      });

      if (newRole === "branch_manager") {
        await supabase
          .from("branches")
          .update({ manager_name: nameAr, updated_at: new Date().toISOString() })
          .eq("code", newBranch);
      }

      toast.success(pick(`تم إنشاء وتعيين حساب ${nameAr} بنجاح`, `Created & assigned ${nameEn} successfully`));
      setAddModalOpen(false);
      setNewNameAr("");
      setNewNameEn("");
      setNewEmail("");
      setNewPassword("");
      await fetchBranchUsers();
    } catch (err: any) {
      console.error(err);
      toast.error(err?.message || pick("فشل إنشاء الحساب", "Failed to create account"));
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Selected Branch Leadership Summary */}
      <div className="grid gap-4 md:grid-cols-3">
        <div className="surface-panel rounded-2xl border border-border/80 p-4 flex items-center gap-3 shadow-xs">
          <div className="p-2.5 rounded-xl bg-amber-500/15 text-amber-600">
            <Crown className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <span className="text-[11px] text-muted-foreground block">
              {pick(`مدير ${currentBranchInfo.ar}`, `${currentBranchInfo.en} Manager`)}
            </span>
            <span className="font-black text-sm text-foreground truncate block">
              {assignedManager?.fullNameAr || branchMeta.managerName || pick("غير معين بعد", "Not assigned")}
            </span>
            {assignedManager && (
              <span className="text-[10px] font-mono text-muted-foreground">{assignedManager.email}</span>
            )}
          </div>
        </div>

        <div className="surface-panel rounded-2xl border border-border/80 p-4 flex items-center gap-3 shadow-xs">
          <div className="p-2.5 rounded-xl bg-primary/10 text-primary">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[11px] text-muted-foreground block">
              {pick("طاقم الفرع المعين", "Assigned Branch Staff")}
            </span>
            <span className="font-mono font-black text-lg text-foreground">{branchUsersList.length}</span>
          </div>
        </div>

        <div className="surface-panel rounded-2xl border border-border/80 p-4 flex items-center justify-between gap-2 shadow-xs">
          <div>
            <span className="text-[11px] text-muted-foreground block">
              {pick("إضافة مدير أو كاشير للفرع", "Provision Branch User")}
            </span>
            <span className="text-xs font-bold text-foreground">
              {pick("حساب دخول مباشر + صلاحيات", "Direct login + role permissions")}
            </span>
          </div>
          <Btn size="sm" onClick={() => setAddModalOpen(true)} className="gap-1.5 text-xs shrink-0">
            <UserPlus className="w-4 h-4" />
            <span>{pick("إضافة حساب", "Add User")}</span>
          </Btn>
        </div>
      </div>

      {/* Filters & Controls */}
      <div className="surface-panel rounded-2xl border border-border/80 p-4 space-y-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[230px]">
              <Search className="w-3.5 h-3.5 text-muted-foreground absolute start-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={pick("ابحث بالاسم، البريد، أو الدور...", "Search by name, email, or role...")}
                className="w-full rounded-xl border border-border bg-background ps-8 pe-3 py-2 text-xs"
              />
            </div>

            <div className="flex items-center gap-1 bg-muted/50 p-1 rounded-xl">
              {(
                [
                  ["all", pick(`كل المستخدمين (${users.length})`, `All Users (${users.length})`)],
                  ["branch", pick(`طاقم هذا الفرع (${branchUsersList.length})`, `This Branch (${branchUsersList.length})`)],
                  ["unassigned", pick("غير معينين", "Unassigned")],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setScopeFilter(key)}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                    scopeFilter === key ? "bg-background text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 bg-background border border-border rounded-xl px-2.5 py-1.5">
              <Building2 className="w-3.5 h-3.5 text-primary" />
              <select
                value={selectedBranchId}
                onChange={(e) => onBranchChange(e.target.value)}
                className="bg-transparent text-xs font-bold focus:outline-none cursor-pointer"
              >
                {branchOptions.map((b) => (
                  <option key={b.id} value={b.id}>
                    {lang === "en" ? b.en : b.ar}
                  </option>
                ))}
              </select>
            </div>
            <Btn variant="outline" size="sm" onClick={fetchBranchUsers} className="gap-1.5 text-xs">
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              <span>{pick("تحديث", "Refresh")}</span>
            </Btn>
          </div>
        </div>

        {/* Users Table */}
        <div className="overflow-x-auto">
          <DataTable
            head={[
              pick("المستخدم", "User"),
              pick("الدور الوظيفي", "Role"),
              pick("الفرع المعين", "Assigned Branch"),
              pick("تعيين سريع للفرع الحالي", "Quick Assign"),
            ]}
          >
            {filteredUsers.length === 0 ? (
              <tr>
                <Td colSpan={4} className="text-center py-8 text-xs text-muted-foreground">
                  {pick("لا يوجد مستخدمون مطابقون", "No matching users found")}
                </Td>
              </tr>
            ) : (
              filteredUsers.map((u) => {
                const isInSelectedBranch = matchesSelectedBranch(u);
                const busy = savingUserId === u.id;
                return (
                  <tr key={u.id} className="border-b border-border/50 hover:bg-muted/30">
                    <Td>
                      <div className="font-bold text-xs text-foreground">
                        {lang === "en" ? u.fullNameEn : u.fullNameAr}
                      </div>
                      <div className="text-[11px] font-mono text-muted-foreground">{u.email}</div>
                    </Td>
                    <Td>
                      <select
                        value={u.role}
                        disabled={busy}
                        onChange={(e) => handleAssignUserToBranch(u, u.branch || selectedBranchId, e.target.value)}
                        className="rounded-lg border border-border bg-background px-2 py-1 text-xs font-semibold cursor-pointer"
                      >
                        {ROLE_OPTIONS.map((r) => (
                          <option key={r.value} value={r.value}>
                            {lang === "en" ? r.en : r.ar}
                          </option>
                        ))}
                      </select>
                    </Td>
                    <Td>
                      <select
                        value={BRANCH_NAMES_MAP[u.branch] ? u.branch : ""}
                        disabled={busy}
                        onChange={(e) => handleAssignUserToBranch(u, e.target.value)}
                        className="rounded-lg border border-border bg-background px-2 py-1 text-xs font-semibold cursor-pointer"
                      >
                        <option value="">{pick("— غير معين —", "— Unassigned —")}</option>
                        {branchOptions.map((b) => (
                          <option key={b.id} value={b.id}>
                            {lang === "en" ? b.en : b.ar}
                          </option>
                        ))}
                      </select>
                    </Td>
                    <Td>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleAssignUserToBranch(u, selectedBranchId, "branch_manager")}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-400 hover:bg-amber-500/25 text-[11px] font-bold cursor-pointer"
                        >
                          <Crown className="w-3 h-3" />
                          <span>{pick("تعيين مدير فرع", "Set Manager")}</span>
                        </button>

                        {!isInSelectedBranch ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleAssignUserToBranch(u, selectedBranchId, u.role === "sales" ? "pos_cashier" : u.role)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-primary/10 text-primary hover:bg-primary/20 text-[11px] font-bold cursor-pointer"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            <span>{pick("إضافة للطاقم", "Add Staff")}</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleAssignUserToBranch(u, "")}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-500/10 text-rose-600 hover:bg-rose-500/20 text-[11px] font-bold cursor-pointer"
                            title={pick("إزالة من الفرع", "Unassign from branch")}
                          >
                            <UserMinus className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </Td>
                  </tr>
                );
              })
            )}
          </DataTable>
        </div>
      </div>

      {/* Add / Provision Branch User Modal */}
      {addModalOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div className="fixed inset-0 z-[100] bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-card text-card-foreground rounded-2xl border border-border max-w-md w-full p-5 space-y-4 shadow-xl">
              <div className="flex items-center justify-between">
                <h3 className="font-black text-base flex items-center gap-2">
                  <Shield className="w-5 h-5 text-primary" />
                  <span>{pick("إضافة وتعيين مستخدم فرع", "Create & Assign Branch User")}</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  className="text-muted-foreground hover:text-foreground text-sm font-bold cursor-pointer"
                >
                  ✕
                </button>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <label className="block font-bold mb-1">{pick("الاسم بالعربية *", "Arabic Name *")}</label>
                  <input
                    type="text"
                    value={newNameAr}
                    onChange={(e) => setNewNameAr(e.target.value)}
                    placeholder={pick("مثال: أحمد علي", "e.g. Ahmed Ali")}
                    className="w-full rounded-xl border border-border bg-background px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">{pick("الاسم بالإنجليزية", "English Name")}</label>
                  <input
                    type="text"
                    value={newNameEn}
                    onChange={(e) => setNewNameEn(e.target.value)}
                    placeholder="Ahmed Ali"
                    className="w-full rounded-xl border border-border bg-background px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">{pick("البريد الإلكتروني للدخول *", "Login Email *")}</label>
                  <input
                    type="email"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="manager.giza@wazeer-elhelw.com"
                    className="w-full rounded-xl border border-border bg-background px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">{pick("كلمة المرور *", "Password *")}</label>
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-xl border border-border bg-background px-3 py-2 font-mono"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-bold mb-1">{pick("الدور", "Role")}</label>
                    <select
                      value={newRole}
                      onChange={(e) => setNewRole(e.target.value)}
                      className="w-full rounded-xl border border-border bg-background px-2.5 py-2 font-semibold"
                    >
                      {ROLE_OPTIONS.map((r) => (
                        <option key={r.value} value={r.value}>
                          {lang === "en" ? r.en : r.ar}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold mb-1">{pick("الفرع", "Branch")}</label>
                    <select
                      value={newBranch}
                      onChange={(e) => setNewBranch(e.target.value)}
                      className="w-full rounded-xl border border-border bg-background px-2.5 py-2 font-semibold"
                    >
                      {branchOptions.map((b) => (
                        <option key={b.id} value={b.id}>
                          {lang === "en" ? b.en : b.ar}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <Btn variant="outline" size="sm" onClick={() => setAddModalOpen(false)}>
                  {pick("إلغاء", "Cancel")}
                </Btn>
                <Btn size="sm" onClick={handleCreateBranchUser} disabled={creating} className="gap-1">
                  <Plus className="w-3.5 h-3.5" />
                  <span>{creating ? pick("جاري الإنشاء...", "Creating...") : pick("حفظ وتعيين", "Save & Assign")}</span>
                </Btn>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
