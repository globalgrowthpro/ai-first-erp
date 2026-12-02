import { useState, useEffect, useMemo, useCallback } from "react";
import { createPortal } from "react-dom";
import {
  Building2,
  Check,
  CheckCircle2,
  Crown,
  Plus,
  RefreshCw,
  Search,
  Shield,
  UserMinus,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { saveProvisionedAccount, useAuthStore } from "@/lib/auth-store";
import { BRANCH_NAMES_MAP } from "@/lib/pos-orders-store";
import { useInventoryStore } from "@/lib/inventory-store";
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
  const { currentUser } = useAuthStore();
  const isAdmin = currentUser.role === "admin";

  const [users, setUsers] = useState<BranchUserRow[]>([]);
  const [branchMeta, setBranchMeta] = useState<{ managerName?: string | null; code?: string; nameAr?: string }>({});
  const [loading, setLoading] = useState(true);
  const [savingUserId, setSavingUserId] = useState<string | null>(null);

  // Searchable Manager Picker state
  const [managerSearch, setManagerSearch] = useState("");
  const [managerDropdownOpen, setManagerDropdownOpen] = useState(false);

  // Searchable Multi-Select Staff Picker state
  const [staffSearch, setStaffSearch] = useState("");
  const [selectedStaffIds, setSelectedStaffIds] = useState<string[]>([]);
  const [staffRoleToAssign, setStaffRoleToAssign] = useState("pos_cashier");
  const [bulkAssigning, setBulkAssigning] = useState(false);

  // Table filter
  const [searchQuery, setSearchQuery] = useState("");
  const [scopeFilter, setScopeFilter] = useState<"branch" | "unassigned" | "all">("branch");

  // Add / Provision Modal
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [newNameAr, setNewNameAr] = useState("");
  const [newNameEn, setNewNameEn] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRole, setNewRole] = useState("pos_cashier");
  const [newBranch, setNewBranch] = useState(selectedBranchId);
  const [creating, setCreating] = useState(false);

  const { branches: dbBranches = [] } = useInventoryStore();

  const branchOptions = useMemo(() => {
    if (dbBranches.length > 0) {
      return dbBranches.map((b) => ({
        id: b.code || b.id,
        ar: b.name?.ar || b.code || b.id,
        en: b.name?.en || b.name?.ar || b.code || b.id,
      }));
    }
    return Object.entries(BRANCH_NAMES_MAP).map(([id, names]) => ({ id, ar: names.ar, en: names.en }));
  }, [dbBranches]);

  const currentBranchInfo = useMemo(() => {
    const found = branchOptions.find((b) => b.id === selectedBranchId);
    if (found) return { ar: found.ar, en: found.en };
    return BRANCH_NAMES_MAP[selectedBranchId] || { ar: selectedBranchId, en: selectedBranchId };
  }, [branchOptions, selectedBranchId]);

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
        const mapped: BranchUserRow[] = (profRes.data as any[]).map((p) => {
          const mailLower = String(p.email || "").toLowerCase();
          const nameAr = String(p.full_name_ar || p.email || "");
          const fallbackRole =
            mailLower.includes("admin")
              ? "admin"
              : mailLower.includes("cashier") || nameAr.includes("كاشير")
              ? "pos_cashier"
              : "sales";
          return {
            id: String(p.id),
            email: String(p.email || ""),
            fullNameAr: nameAr,
            fullNameEn: String(p.full_name_en || p.full_name_ar || ""),
            role: roleMap.get(p.id) || fallbackRole,
            branch: String(p.branch || ""),
            helpdeskBranch: String(p.helpdesk_branch || ""),
            isActive: p.is_active !== false,
          };
        });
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
    setSelectedStaffIds([]);
  }, [selectedBranchId]);

  const matchesSelectedBranch = useCallback(
    (u: BranchUserRow) => {
      const b = u.branch.trim().toLowerCase();
      const hb = u.helpdeskBranch.trim().toLowerCase();
      if (!b && !hb) return false;
      const sel = selectedBranchId.toLowerCase();
      const selAr = currentBranchInfo.ar.replace("فرع ", "").split("—")[0]?.trim().toLowerCase() || "";
      return (
        b === sel ||
        hb === sel ||
        (selAr !== "" && (b.includes(selAr) || hb.includes(selAr)))
      );
    },
    [selectedBranchId, currentBranchInfo]
  );

  const branchUsersList = useMemo(() => users.filter(matchesSelectedBranch), [users, matchesSelectedBranch]);

  const assignedManager = useMemo(() => {
    return branchUsersList.find((u) => u.role === "branch_manager" || u.role === "manager") || null;
  }, [branchUsersList]);

  const managerCandidates = useMemo(() => {
    const q = managerSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (u.role !== "branch_manager" && u.role !== "manager" && u.role !== "admin") return false;
      if (!q) return true;
      return `${u.fullNameAr} ${u.fullNameEn} ${u.email}`.toLowerCase().includes(q);
    });
  }, [users, managerSearch]);

  const staffCandidates = useMemo(() => {
    const q = staffSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (u.role === "admin") return false;
      if (q && !`${u.fullNameAr} ${u.fullNameEn} ${u.email}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [users, staffSearch]);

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
    if (role === "admin") {
      return ["/", "/pos", "/pos-shifts", "/branch-manager", "/branches-users", "/branch-sales", "/sales", "/purchases", "/inventory", "/reports", "/settings"];
    }
    if (role === "branch_manager" || role === "manager") {
      return ["/", "/branch-manager", "/branch-sales", "/pos", "/sales", "/inventory"];
    }
    if (role === "pos_cashier") return ["/pos"];
    if (role === "warehouse") return ["/inventory", "/dispatch"];
    return ["/sales", "/pos"];
  };

  const handleAssignUserToBranch = async (user: BranchUserRow, targetBranchId: string, newRoleValue?: string) => {
    if (!isAdmin) return;
    setSavingUserId(user.id);
    const roleToSave = newRoleValue || user.role;
    const targetBrInfo = BRANCH_NAMES_MAP[targetBranchId];
    try {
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

      if (newRoleValue) {
        await supabase.from("user_roles").delete().eq("user_id", user.id);
        await supabase.from("user_roles").insert({ user_id: user.id, role: roleToSave as any });

        const pages = getAllowedPagesForRole(roleToSave);
        await supabase.from("user_pages").delete().eq("user_id", user.id);
        await supabase
          .from("user_pages")
          .insert(pages.map((pagePath) => ({ user_id: user.id, page_path: pagePath })));
      }

      if (roleToSave === "branch_manager" && targetBranchId) {
        await supabase
          .from("branches")
          .update({ manager_name: user.fullNameAr, updated_at: new Date().toISOString() })
          .eq("code", targetBranchId);
      } else if (!targetBranchId && assignedManager?.id === user.id) {
        await supabase
          .from("branches")
          .update({ manager_name: null, updated_at: new Date().toISOString() })
          .eq("code", selectedBranchId);
      }

      toast.success(
        targetBranchId
          ? pick(`تم تعيين ${user.fullNameAr} على ${targetBrInfo?.ar || targetBranchId}`, `Assigned ${user.fullNameEn} to ${targetBrInfo?.en || targetBranchId}`)
          : pick(`تمت إزالة ${user.fullNameAr} من الفرع`, `Removed ${user.fullNameEn} from branch`)
      );
      setManagerDropdownOpen(false);
      await fetchBranchUsers();
    } finally {
      setSavingUserId(null);
    }
  };

  const handleBulkAssignStaff = async () => {
    if (!isAdmin || selectedStaffIds.length === 0) return;
    setBulkAssigning(true);
    const targetBrInfo = BRANCH_NAMES_MAP[selectedBranchId];
    try {
      for (const uid of selectedStaffIds) {
        await supabase
          .from("profiles")
          .update({
            branch: selectedBranchId,
            helpdesk_branch: targetBrInfo ? targetBrInfo.ar : selectedBranchId,
            updated_at: new Date().toISOString(),
          } as any)
          .eq("id", uid);

        await supabase.from("user_roles").delete().eq("user_id", uid);
        await supabase.from("user_roles").insert({ user_id: uid, role: staffRoleToAssign as any });

        const pages = getAllowedPagesForRole(staffRoleToAssign);
        await supabase.from("user_pages").delete().eq("user_id", uid);
        await supabase
          .from("user_pages")
          .insert(pages.map((pagePath) => ({ user_id: uid, page_path: pagePath })));
      }

      toast.success(
        pick(
          `تمت إضافة ${selectedStaffIds.length} موظف إلى ${currentBranchInfo.ar}`,
          `Assigned ${selectedStaffIds.length} staff members to ${currentBranchInfo.en}`
        )
      );
      setSelectedStaffIds([]);
      await fetchBranchUsers();
    } catch (err: any) {
      toast.error(err?.message || pick("فشل تعيين الموظفين", "Failed to assign staff"));
    } finally {
      setBulkAssigning(false);
    }
  };

  const handleCreateBranchUser = async () => {
    if (!isAdmin) return;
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
      toast.error(err?.message || pick("فشل إنشاء الحساب", "Failed to create account"));
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Branch Selector & Leadership Overview */}
      <div className="grid gap-4 lg:grid-cols-3">
        {/* 1. Branch Selector + Provision */}
        <div className="surface-panel rounded-2xl border border-border/80 p-4 space-y-3 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black flex items-center gap-1.5 text-foreground">
              <Building2 className="w-4 h-4 text-primary" />
              {pick("1. اختر الفرع", "1. Select Branch")}
            </span>
            <Btn size="sm" onClick={() => setAddModalOpen(true)} className="gap-1 text-xs">
              <UserPlus className="w-3.5 h-3.5" />
              <span>{pick("حساب جديد", "New User")}</span>
            </Btn>
          </div>
          <select
            value={selectedBranchId}
            onChange={(e) => onBranchChange(e.target.value)}
            className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs font-bold cursor-pointer"
          >
            {branchOptions.map((b) => (
              <option key={b.id} value={b.id}>
                {lang === "en" ? b.en : b.ar}
              </option>
            ))}
          </select>
          <div className="text-[11px] text-muted-foreground flex items-center justify-between">
            <span>{pick("الطاقم المعين حالياً:", "Assigned staff:")}</span>
            <span className="font-mono font-black text-foreground">{branchUsersList.length}</span>
          </div>
        </div>

        {/* 2. Searchable Single-Select Manager Assignment */}
        <div className="surface-panel rounded-2xl border border-border/80 p-4 space-y-2.5 shadow-xs relative">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black flex items-center gap-1.5 text-foreground">
              <Crown className="w-4 h-4 text-amber-500" />
              {pick("2. تعيين مدير الفرع (قائمة بحث)", "2. Assign Branch Manager (Search)")}
            </span>
            {assignedManager && (
              <button
                type="button"
                onClick={() => handleAssignUserToBranch(assignedManager, "", "sales")}
                className="text-[10px] font-bold text-rose-600 hover:underline cursor-pointer flex items-center gap-0.5"
              >
                <X className="w-3 h-3" />
                {pick("إزالة المدير", "Remove")}
              </button>
            )}
          </div>

          <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-xs">
            <span className="text-[10px] text-muted-foreground block">{pick("المدير الحالي:", "Current Manager:")}</span>
            <span className="font-black text-foreground">
              {assignedManager?.fullNameAr || pick("غير معين بعد", "Not assigned")}
            </span>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-muted-foreground absolute start-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={managerSearch}
              onFocus={() => setManagerDropdownOpen(true)}
              onChange={(e) => {
                setManagerSearch(e.target.value);
                setManagerDropdownOpen(true);
              }}
              placeholder={pick("ابحث لتعيين مدير فرع...", "Search user to assign as manager...")}
              className="w-full rounded-xl border border-border bg-background ps-8 pe-3 py-1.5 text-xs"
            />
            {managerDropdownOpen && (
              <div className="absolute z-40 mt-1 w-full rounded-xl border border-border bg-popover text-popover-foreground shadow-lg max-h-48 overflow-y-auto p-1 space-y-0.5">
                <div className="flex items-center justify-between px-2 py-1 text-[10px] text-muted-foreground">
                  <span>{pick("اختر مديراً للفرع", "Select manager")}</span>
                  <button type="button" onClick={() => setManagerDropdownOpen(false)} className="font-bold cursor-pointer">✕</button>
                </div>
                {managerCandidates.length === 0 ? (
                  <div className="px-3 py-3 text-center text-[11px] text-muted-foreground">
                    {pick("لا يوجد مستخدمون بدور مدير فرع أو Admin", "No Branch Manager or Admin users found")}
                  </div>
                ) : (
                  managerCandidates.slice(0, 20).map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => handleAssignUserToBranch(u, selectedBranchId, "branch_manager")}
                      className="w-full text-start px-2.5 py-1.5 rounded-lg hover:bg-muted text-xs flex items-center justify-between cursor-pointer"
                    >
                      <span className="font-bold truncate">{lang === "en" ? u.fullNameEn : u.fullNameAr}</span>
                      <span className="text-[10px] font-mono text-muted-foreground truncate ms-2">{u.email}</span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        </div>

        {/* 3. Searchable Multi-Select Staff Assignment */}
        <div className="surface-panel rounded-2xl border border-border/80 p-4 space-y-2.5 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-black flex items-center gap-1.5 text-foreground">
              <Users className="w-4 h-4 text-primary" />
              {pick("3. إضافة موظفين (قائمة متعددة)", "3. Add Staff (Multi-Select)")}
            </span>
            <select
              value={staffRoleToAssign}
              onChange={(e) => setStaffRoleToAssign(e.target.value)}
              className="rounded-lg border border-border bg-background px-2 py-1 text-[11px] font-semibold"
            >
              <option value="pos_cashier">{pick("كاشير فرع", "POS Cashier")}</option>
              <option value="sales">{pick("مبيعات", "Sales")}</option>
              <option value="warehouse">{pick("مخازن", "Warehouse")}</option>
            </select>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-muted-foreground absolute start-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={staffSearch}
              onChange={(e) => setStaffSearch(e.target.value)}
              placeholder={pick("ابحث عن موظفين للإضافة...", "Search staff to add...")}
              className="w-full rounded-xl border border-border bg-background ps-8 pe-3 py-1.5 text-xs"
            />
          </div>

          <div className="max-h-28 overflow-y-auto rounded-xl border border-border/70 bg-background/70 p-1.5 space-y-1">
            {staffCandidates.map((u) => {
              const checked = selectedStaffIds.includes(u.id);
              const alreadyHere = matchesSelectedBranch(u);
              return (
                <label
                  key={u.id}
                  className="flex items-center justify-between gap-2 px-2 py-1 rounded-lg hover:bg-muted text-[11px] cursor-pointer"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => {
                        if (e.target.checked) setSelectedStaffIds((prev) => [...prev, u.id]);
                        else setSelectedStaffIds((prev) => prev.filter((id) => id !== u.id));
                      }}
                      className="rounded border-border text-primary"
                    />
                    <span className="font-semibold truncate">{lang === "en" ? u.fullNameEn : u.fullNameAr}</span>
                  </span>
                  {alreadyHere && (
                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 font-bold shrink-0">
                      {pick("معين", "Assigned")}
                    </span>
                  )}
                </label>
              );
            })}
          </div>

          <Btn
            size="sm"
            onClick={handleBulkAssignStaff}
            disabled={bulkAssigning || selectedStaffIds.length === 0}
            className="w-full gap-1.5 text-xs"
          >
            <Check className="w-3.5 h-3.5" />
            <span>
              {bulkAssigning
                ? pick("جاري التعيين...", "Assigning...")
                : pick(`إضافة المحددين للفرع (${selectedStaffIds.length})`, `Assign Selected (${selectedStaffIds.length})`)}
            </span>
          </Btn>
        </div>
      </div>

      {/* Assigned Users Table */}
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
                  ["branch", pick(`طاقم هذا الفرع (${branchUsersList.length})`, `This Branch (${branchUsersList.length})`)],
                  ["all", pick(`كل المستخدمين (${users.length})`, `All Users (${users.length})`)],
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

          <Btn variant="outline" size="sm" onClick={fetchBranchUsers} className="gap-1.5 text-xs">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>{pick("تحديث", "Refresh")}</span>
          </Btn>
        </div>

        <div className="overflow-x-auto">
          <DataTable
            head={[
              pick("المستخدم", "User"),
              pick("الدور الوظيفي", "Role"),
              pick("الفرع المعين", "Assigned Branch"),
              pick("تعديل / إزالة التعيين", "Edit / Unassign"),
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
                      {(() => {
                        const rObj = ROLE_OPTIONS.find((r) => r.value === u.role);
                        const label = rObj ? (lang === "en" ? rObj.en : rObj.ar) : u.role;
                        return (
                          <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-muted text-foreground text-xs font-semibold">
                            {label}
                          </span>
                        );
                      })()}
                    </Td>
                    <Td>
                      {(() => {
                        const bObj = BRANCH_NAMES_MAP[u.branch];
                        const label = bObj
                          ? (lang === "en" ? bObj.en : bObj.ar)
                          : (u.helpdeskBranch || u.branch || pick("— غير معين —", "— Unassigned —"));
                        return (
                          <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-muted/60 text-foreground text-xs font-medium">
                            {label}
                          </span>
                        );
                      })()}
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
                          <span>{pick("تعيين مدير", "Set Manager")}</span>
                        </button>

                        {!isInSelectedBranch ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleAssignUserToBranch(u, selectedBranchId, u.role === "sales" ? "pos_cashier" : u.role)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-primary/10 text-primary hover:bg-primary/20 text-[11px] font-bold cursor-pointer"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            <span>{pick("إضافة للفرع", "Assign")}</span>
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
                            <span>{pick("إزالة", "Remove")}</span>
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
