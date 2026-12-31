import { useState, useMemo, useEffect } from "react";
import { Link } from "@tanstack/react-router";
import { useI18n } from "@/lib/i18n";
import { CURRENT_USER_ID, setSidebarVisible } from "@/lib/ui-prefs";
import { useOrgStore } from "@/lib/org-store";
import { useHrStore } from "@/lib/hr-store";
import { supabase } from "@/integrations/supabase/client";
import { ConfirmDeleteDialog } from "@/components/documents/DocumentFormModal";
import { toast } from "sonner";
import {
  systemPages,
  systemActions,
  ACTION_CATEGORY_LABELS,
  type UserItem,
  type DepartmentItem,
  type PositionItem,
  type RoleItem,
} from "@/lib/demo-data";
import {
  User,
  Users,
  UserPlus,
  Building2,
  Briefcase,
  Shield,
  ShieldCheck,
  Search,
  Plus,
  Check,
  X,
  Layers,
  KeyRound,
  RefreshCw,
  ChevronRight,
  ChevronLeft,
  PanelLeft,
  PanelLeftClose,
  Power,
  Trash2,
  Edit2,
  Eye,
  EyeOff,
  Sparkles,
  Copy,
  SlidersHorizontal,
  Mail,
  Lock,
  CheckCircle2,
  RotateCcw,
  Save,
  LifeBuoy,
  MapPin,
  Headphones,
} from "lucide-react";
import { saveProvisionedAccount, getProvisionedAccount } from "@/lib/auth-store";
import { SearchableSelect } from "@/components/ui/SearchableSelect";

export const AVAILABLE_ROLES = [
  { value: "admin", ar: "مدير نظام / إدارة عليا", en: "Admin (Administrator)" },
  { value: "hr", ar: "الموارد البشرية", en: "HR (Human Resources)" },
  { value: "accountant", ar: "محاسب مالي", en: "Accountant (Finance)" },
  { value: "purchase", ar: "المشتريات والتوريد", en: "Purchase (Procurement)" },
  { value: "helpdesk", ar: "الدعم الفني وخدمة العملاء", en: "Helpdesk (Support)" },
  { value: "cto", ar: "المدير التقني والتطوير", en: "CTO (Technology Lead)" },
  { value: "branch_manager", ar: "مدير فرع ونقاط بيع", en: "Branch Manager (Retail)" },
  { value: "manager", ar: "مدير إدارة / تشغيل", en: "Manager (Operations)" },
  { value: "chef", ar: "شيف تصنيع وحلويات", en: "Chef (Kitchen & Pastry)" },
  { value: "production_manager", ar: "مدير الإنتاج والتصنيع", en: "Production Manager (Factory Ops)" },
  { value: "kitchen_supervisor", ar: "مشرف صالة تشغيل / شيف قسم", en: "Kitchen Supervisor" },
  { value: "sales", ar: "مبيعات وكاشير", en: "Sales (Cashier & Rep)" },
  { value: "warehouse", ar: "مخازن وسلاسل إمداد", en: "Warehouse (Stock & Supply)" },
  { value: "driver", ar: "سائق وتوزيع أسطول", en: "Driver (Delivery & Fleet)" },
  { value: "auditor", ar: "مراجع داخلي وجودة", en: "Auditor (Internal Compliance)" },
  { value: "assistant", ar: "مساعد إداري وفني", en: "Assistant (Admin/Technical)" },
  { value: "employee", ar: "موظف عام", en: "Employee (Staff)" },
  { value: "call_center", ar: "مدير وموظف كول سنتر", en: "Call Center Manager & Agent" },
  { value: "pos_cashier", ar: "كاشير نقطة بيع فقط", en: "POS Cashier (POS Terminal Only)" },
] as const;

function formatRoleLabelByLang(name: { ar?: string; en?: string }, lang: "ar" | "en"): string {
  const arRaw = (name.ar || "").trim();
  const enRaw = (name.en || "").trim();
  if (lang === "ar") {
    const match = arRaw.match(/^[A-Za-z0-9\s/&_-]+\(([^()]+)\)$/);
    if (match && match[1] && /[\u0600-\u06FF]/.test(match[1])) {
      return match[1].trim();
    }
    return arRaw || enRaw;
  }
  return enRaw || arRaw;
}

export function getRoleBadgeClass(role: string): string {
  switch (role) {
    case "admin":
      return "bg-primary text-primary-foreground border-primary";
    case "pos_cashier":
      return "bg-emerald-600/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30";
    case "cto":
      return "bg-indigo-600/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30";
    case "hr":
      return "bg-pink-500/15 text-pink-700 dark:text-pink-300 border-pink-500/30";
    case "accountant":
    case "cfo":
      return "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30";
    case "purchase":
      return "bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-500/30";
    case "helpdesk":
      return "bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-500/30";
    case "branch_manager":
      return "bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30";
    case "manager":
    case "kitchen":
      return "bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30";
    case "production_manager":
      return "bg-amber-600/15 text-amber-700 dark:text-amber-300 border-amber-500/30";
    case "kitchen_supervisor":
      return "bg-orange-600/15 text-orange-700 dark:text-orange-300 border-orange-500/30";
    case "chef":
      return "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30";
    case "sales":
      return "bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30";
    case "warehouse":
      return "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30";
    case "driver":
      return "bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30";
    case "auditor":
      return "bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-500/30";
    case "assistant":
      return "bg-lime-500/15 text-lime-700 dark:text-lime-300 border-lime-500/30";
    case "employee":
    default:
      return "bg-muted text-muted-foreground border-border/70";
  }
}

export function UsersManagement() {
  const { lang, t, pick } = useI18n();

  // Persistent org state
  const {
    users: usersList,
    departments: deptList,
    positions: posList,
    roles: rolesList,
    addUser,
    updateUser,
    deleteUser,
    addDepartment,
    updateDepartment,
    deleteDepartment,
    addPosition,
    updatePosition,
    deletePosition,
    addRole,
    updateRole,
    deleteRole,
    refreshAll,
  } = useOrgStore();

  const [deleteTarget, setDeleteTarget] = useState<
    { kind: "user" | "dept" | "pos" | "role"; id: string; label: string } | null
  >(null);

  const [activeTab, setActiveTab] = useState<"users" | "departments" | "positions" | "roles">("users");
  const [searchQuery, setSearchQuery] = useState("");
  const [deptFilter, setDeptFilter] = useState("all");
  const [roleFilter, setRoleFilter] = useState("all");

  // Role search & type filter
  const [roleSearchQuery, setRoleSearchQuery] = useState("");
  const [roleTypeFilter, setRoleTypeFilter] = useState<"all" | "system" | "custom">("all");

  // Modals
  const [showAddUserModal, setShowAddUserModal] = useState(false);
  const [showAddDeptModal, setShowAddDeptModal] = useState(false);
  const [showAddPosModal, setShowAddPosModal] = useState(false);
  const [showAddRoleModal, setShowAddRoleModal] = useState(false);
  const [selectedUserForDetail, setSelectedUserForDetail] = useState<UserItem | null>(null);

  // Edit Modals
  const [editingUser, setEditingUser] = useState<UserItem | null>(null);
  const [editingDept, setEditingDept] = useState<DepartmentItem | null>(null);
  const [editingPos, setEditingPos] = useState<PositionItem | null>(null);
  const [editingRole, setEditingRole] = useState<RoleItem | null>(null);

  // New Role Form State
  const [newRole, setNewRole] = useState({
    key: "",
    nameAr: "",
    nameEn: "",
    descriptionAr: "",
    descriptionEn: "",
    allowedPages: ["/", "/sales", "/inventory"] as string[],
    allowedActions: ["invoice.create"] as string[],
  });

  // New User Form State
  const [newUser, setNewUser] = useState({
    nameAr: "",
    nameEn: "",
    email: "",
    departmentId: "",
    positionId: "",
    role: "sales" as UserItem["role"],
    password: "",
    allowedPages: ["/", "/sales", "/inventory"],
    allowedActions: ["invoice.create"],
    status: "active" as "active" | "inactive",
    sidebarVisible: true,
  });
  const [showNewUserPassword, setShowNewUserPassword] = useState(false);

  // New Department Form State
  const [newDept, setNewDept] = useState({
    nameAr: "",
    nameEn: "",
    code: "",
    managerAr: "",
    managerEn: "",
    managerId: "",
  });

  // New Position Form State
  const [newPos, setNewPos] = useState({
    code: "",
    titleAr: "",
    titleEn: "",
    departmentId: "",
    level: "specialist" as PositionItem["level"],
  });

  // Auto-set default dept/pos when live data loads
  useEffect(() => {
    const firstDept = deptList[0];
    const firstPos = posList[0];
    if (firstDept && !newUser.departmentId) {
      setNewUser((prev) => ({ ...prev, departmentId: firstDept.id }));
    }
    if (firstPos && !newUser.positionId) {
      setNewUser((prev) => ({ ...prev, positionId: firstPos.id }));
    }
    if (firstDept && !newPos.departmentId) {
      setNewPos((prev) => ({ ...prev, departmentId: firstDept.id }));
    }
  }, [deptList, posList]);

  // Filtered Users
  const filteredUsers = useMemo(() => {
    return usersList.filter((u) => {
      const matchesSearch =
        u.name.ar.toLowerCase().includes(searchQuery.toLowerCase()) ||
        u.name.en.toLowerCase().includes(searchQuery.toLowerCase()) ||
        u.email.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesDept = deptFilter === "all" || u.departmentId === deptFilter;
      const matchesRole =
        roleFilter === "all" ||
        u.role === roleFilter ||
        (u.roles || []).includes(roleFilter);
      return matchesSearch && matchesDept && matchesRole;
    });
  }, [usersList, searchQuery, deptFilter, roleFilter]);

  const { employees, updateEmployee } = useHrStore();
  const [selectedLinkedEmployeeId, setSelectedLinkedEmployeeId] = useState<string>("");

  const handleSelectEmployeeForUser = (empId: string) => {
    setSelectedLinkedEmployeeId(empId);
    if (!empId) return;
    const emp = employees.find((e) => e.id === empId);
    if (!emp) return;

    const matchedDept = deptList.find(
      (d) => d.id === emp.departmentId || d.name.ar === emp.departmentName.ar || d.name.en === emp.departmentName.en
    );
    const matchedPos = posList.find(
      (p) => p.id === emp.positionId || p.title.ar === emp.positionName.ar || p.title.en === emp.positionName.en
    );

    let suggestedRole: UserItem["role"] = "sales";
    const posTitle = (emp.positionName.ar + " " + emp.positionName.en).toLowerCase();
    if (posTitle.includes("مدير عام") || posTitle.includes("owner") || posTitle.includes("gm")) suggestedRole = "admin";
    else if (posTitle.includes("مالي") || posTitle.includes("cfo") || posTitle.includes("حسابات")) suggestedRole = "accountant";
    else if (posTitle.includes("فرع") || posTitle.includes("branch")) suggestedRole = "branch_manager";
    else if (posTitle.includes("شيف") || posTitle.includes("chef") || posTitle.includes("مطبخ")) suggestedRole = "chef";
    else if (posTitle.includes("كاشير") || posTitle.includes("cashier")) suggestedRole = "pos_cashier";
    else if (posTitle.includes("مخزن") || posTitle.includes("storekeeper") || posTitle.includes("supply")) suggestedRole = "warehouse";
    else if (posTitle.includes("مراج") || posTitle.includes("audit") || posTitle.includes("جودة")) suggestedRole = "auditor";

    setNewUser((prev) => ({
      ...prev,
      nameAr: emp.name.ar,
      nameEn: emp.name.en,
      email: emp.email,
      departmentId: matchedDept?.id || prev.departmentId,
      positionId: matchedPos?.id || prev.positionId,
      role: suggestedRole,
    }));
  };

  // Handle Add User submit
  const handleAddUserSubmit = async (formData: {
    name: { ar: string; en: string };
    email: string;
    departmentId: string;
    positionId: string;
    branch?: string | undefined;
    role: UserItem["role"];
    password?: string | undefined;
    erpPassword?: string | undefined;
    status: "active" | "inactive";
    sidebarVisible: boolean;
    allowedPages: string[];
    allowedActions: string[];
    employeeId?: string | undefined;
    employeeCode?: string | undefined;
    helpdeskScope?: "branch_only" | "own_created_only" | "assigned_to_me_only" | "all_tickets" | undefined;
    helpdeskBranch?: string | undefined;
  }) => {
    const userPassword = formData.password?.trim() || formData.erpPassword || "Wazeer@2026#";
    const tempId = crypto.randomUUID();
    let resolvedUserId = tempId;

    try {
      resolvedUserId = await saveProvisionedAccount({
        email: formData.email,
        password: userPassword,
        role: formData.role,
        userId: tempId,
        name: formData.name,
        branch: formData.branch || undefined,
        allowedPages: formData.allowedPages,
        allowedActions: formData.allowedActions,
        helpdeskScope: formData.helpdeskScope || undefined,
        helpdeskBranch: formData.helpdeskBranch || undefined,
      });
    } catch (err: any) {
      toast.error(
        lang === "ar"
          ? `فشل إنشاء حساب تسجيل الدخول: ${err?.message || "تأكد من تسجيل الدخول كمسؤول نظام"}`
          : `Failed to create sign-in account: ${err?.message || "Ensure you are signed in as Admin"}`
      );
      return;
    }

    const user: UserItem = {
      id: resolvedUserId || tempId,
      name: formData.name,
      email: formData.email,
      departmentId: formData.departmentId,
      positionId: formData.positionId,
      branch: formData.branch || undefined,
      role: formData.role,
      allowedPages: formData.allowedPages,
      allowedActions: formData.allowedActions,
      status: formData.status,
      lastActive: lang === "ar" ? "تمت إضافته الآن" : "Just created",
      sidebarVisible: formData.sidebarVisible,
      employeeId: formData.employeeId || undefined,
      employeeCode: formData.employeeCode || undefined,
      erpPassword: userPassword,
      helpdeskScope: formData.helpdeskScope || undefined,
      helpdeskBranch: formData.helpdeskBranch || undefined,
    };

    await addUser(user);

    if (formData.employeeId) {
      updateEmployee(formData.employeeId, { userId: user.id });
      supabase
        .from("employees")
        .update({ user_id: user.id } as any)
        .eq("id", formData.employeeId)
        .then();
    }
    toast.success(
      lang === "ar"
        ? `تمت إضافة المستخدم بنجاح! كلمة المرور: ${userPassword}`
        : `User added successfully! Password: ${userPassword}`
    );
    setShowAddUserModal(false);
  };

  // Handle Add Department
  const handleCreateDept = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDept.nameAr || !newDept.code) return;

    const dept: DepartmentItem & { managerId?: string } = {
      id: crypto.randomUUID(),
      name: { ar: newDept.nameAr, en: newDept.nameEn || newDept.nameAr },
      code: newDept.code.toUpperCase(),
      manager: { ar: newDept.managerAr || "غير محدد", en: newDept.managerEn || "TBD" },
      headcount: 0,
      managerId: newDept.managerId,
    };

    addDepartment(dept);
    toast.success(lang === "ar" ? "تمت إضافة القسم بنجاح" : "Department added successfully");
    setShowAddDeptModal(false);
    setNewDept({ nameAr: "", nameEn: "", code: "", managerAr: "", managerEn: "", managerId: "" });
  };

  // Handle Add Position
  const handleCreatePos = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPos.titleAr) return;

    const pos: PositionItem = {
      id: crypto.randomUUID(),
      code: newPos.code || `pos-${Date.now().toString().slice(-4)}`,
      title: { ar: newPos.titleAr, en: newPos.titleEn || newPos.titleAr },
      departmentId: newPos.departmentId,
      level: newPos.level,
    };

    addPosition(pos);
    toast.success(lang === "ar" ? "تمت إضافة المسمى الوظيفي بنجاح" : "Position added successfully");
    setShowAddPosModal(false);
    setNewPos({ code: "", titleAr: "", titleEn: "", departmentId: deptList[0]?.id || "", level: "specialist" });
  };

  // Toggle Page permission for new user
  const togglePage = (path: string) => {
    setNewUser((prev) => ({
      ...prev,
      allowedPages: prev.allowedPages.includes(path)
        ? prev.allowedPages.filter((p) => p !== path)
        : [...prev.allowedPages, path],
    }));
  };

  // Toggle Action permission for new user
  const toggleAction = (actionId: string) => {
    setNewUser((prev) => ({
      ...prev,
      allowedActions: prev.allowedActions.includes(actionId)
        ? prev.allowedActions.filter((a) => a !== actionId)
        : [...prev.allowedActions, actionId],
    }));
  };

  // Toggle sidebar visibility for existing user
  const toggleSelectedUserSidebar = () => {
    if (!selectedUserForDetail) return;
    const next = !selectedUserForDetail.sidebarVisible;
    updateUser(selectedUserForDetail.id, { sidebarVisible: next });
    setSelectedUserForDetail((prev) => (prev ? { ...prev, sidebarVisible: next } : prev));
    if (selectedUserForDetail.id === CURRENT_USER_ID) setSidebarVisible(next);
  };

  // Handle Edit User submit
  const handleEditUserSubmit = async (
    updatedData: Partial<UserItem> & {
      password?: string | undefined;
      employeeId?: string | undefined;
      employeeCode?: string | undefined;
      helpdeskScope?: "branch_only" | "own_created_only" | "assigned_to_me_only" | "all_tickets" | undefined;
      helpdeskBranch?: string | undefined;
      branch?: string | undefined;
    }
  ) => {
    if (!editingUser) return;
    try {
      const explicitNewPassword = updatedData.password?.trim() || undefined;
      const finalPassword =
        explicitNewPassword ||
        updatedData.erpPassword ||
        editingUser.erpPassword;

      const editPayload: Partial<UserItem> = {
        ...updatedData,
        branch: updatedData.branch !== undefined ? updatedData.branch : editingUser.branch,
        ...(finalPassword ? { erpPassword: finalPassword } : {}),
        helpdeskScope: updatedData.helpdeskScope !== undefined ? updatedData.helpdeskScope : editingUser.helpdeskScope,
        helpdeskBranch: updatedData.helpdeskBranch !== undefined ? updatedData.helpdeskBranch : editingUser.helpdeskBranch,
      };

      await updateUser(editingUser.id, editPayload);

      setSelectedUserForDetail((prev) =>
        prev && prev.id === editingUser.id
          ? {
              ...prev,
              ...editPayload,
            }
          : prev
      );

      // Only invoke saveProvisionedAccount (which calls server auth admin) if password was explicitly changed,
      // otherwise sync local provisioned cache in background without blocking.
      if (explicitNewPassword) {
        await saveProvisionedAccount({
          email: updatedData.email || editingUser.email,
          password: explicitNewPassword,
          role: updatedData.role || editingUser.role,
          userId: editingUser.id,
          name: updatedData.name || editingUser.name,
          branch: updatedData.branch !== undefined ? updatedData.branch : editingUser.branch,
          allowedPages: updatedData.allowedPages || editingUser.allowedPages,
          allowedActions: updatedData.allowedActions || editingUser.allowedActions,
          helpdeskScope: updatedData.helpdeskScope !== undefined ? updatedData.helpdeskScope : editingUser.helpdeskScope,
          helpdeskBranch: updatedData.helpdeskBranch !== undefined ? updatedData.helpdeskBranch : editingUser.helpdeskBranch,
        });
      }

      if (updatedData.employeeId) {
        updateEmployee(updatedData.employeeId, { userId: editingUser.id });
        supabase
          .from("employees")
          .update({ user_id: editingUser.id } as any)
          .eq("id", updatedData.employeeId)
          .then();
      }

      toast.success(
        lang === "ar"
          ? explicitNewPassword
            ? `تم حفظ تعديلات المستخدم وتحديث كلمة المرور بنجاح!`
            : `تم حفظ تعديلات المستخدم والصلاحيات بنجاح!`
          : explicitNewPassword
          ? `User and password updated successfully!`
          : `User and permissions updated successfully!`
      );
      setEditingUser(null);
    } catch (err: any) {
      console.error("Error saving user edits:", err);
      toast.error(
        lang === "ar"
          ? `تعذر حفظ التعديلات: ${err?.message || "خطأ غير متوقع"}`
          : `Failed to save changes: ${err?.message || "Unexpected error"}`
      );
      throw err;
    }
  };

  // Handle Edit Dept submit
  const handleEditDeptSubmit = (updatedData: Partial<DepartmentItem> & { managerId?: string }) => {
    if (!editingDept) return;
    updateDepartment(editingDept.id, updatedData);
    toast.success(lang === "ar" ? "تم حفظ تعديلات القسم بنجاح" : "Department updated successfully");
    setEditingDept(null);
  };

  // Handle Edit Pos submit
  const handleEditPosSubmit = (updatedData: Partial<PositionItem>) => {
    if (!editingPos) return;
    updatePosition(editingPos.id, updatedData);
    toast.success(lang === "ar" ? "تم حفظ تعديلات المسمى الوظيفي بنجاح" : "Position updated successfully");
    setEditingPos(null);
  };

  // Handle Create Role submit
  const handleCreateRole = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRole.nameAr || !newRole.key) return;

    const sanitizedKey = newRole.key
      .trim()
      .toLowerCase()
      .replace(/\s+/g, "_")
      .replace(/[^a-z0-9_]/g, "");

    if (rolesList.some((r) => r.key === sanitizedKey)) {
      toast.error(
        lang === "ar"
          ? "رمز هذا الدور مستخدم مسبقاً، يرجى اختيار رمز آخر"
          : "Role key already exists, please choose another"
      );
      return;
    }

    const createdRole: RoleItem = {
      id: `role-${sanitizedKey}-${Date.now().toString().slice(-4)}`,
      key: sanitizedKey,
      name: { ar: newRole.nameAr, en: newRole.nameEn || newRole.nameAr },
      description: {
        ar: newRole.descriptionAr || newRole.nameAr,
        en: newRole.descriptionEn || newRole.nameEn || newRole.nameAr,
      },
      allowedPages: newRole.allowedPages,
      allowedActions: newRole.allowedActions,
      isSystem: false,
    };

    addRole(createdRole);
    toast.success(lang === "ar" ? "تمت إضافة الدور بنجاح" : "Role created successfully");
    setShowAddRoleModal(false);
    setNewRole({
      key: "",
      nameAr: "",
      nameEn: "",
      descriptionAr: "",
      descriptionEn: "",
      allowedPages: ["/", "/sales", "/inventory"],
      allowedActions: ["invoice.create"],
    });
  };

  // Handle Edit Role submit
  const handleEditRoleSubmit = (updatedData: Partial<RoleItem>) => {
    if (!editingRole) return;
    updateRole(editingRole.id, updatedData);
    toast.success(lang === "ar" ? "تم حفظ تعديلات الدور بنجاح" : "Role updated successfully");
    setEditingRole(null);
  };

  // Filtered Roles
  const filteredRoles = useMemo(() => {
    return rolesList.filter((r) => {
      const q = roleSearchQuery.toLowerCase();
      const matchesSearch =
        r.name.ar.toLowerCase().includes(q) ||
        r.name.en.toLowerCase().includes(q) ||
        r.key.toLowerCase().includes(q) ||
        r.description.ar.toLowerCase().includes(q) ||
        r.description.en.toLowerCase().includes(q);
      const matchesType =
        roleTypeFilter === "all"
          ? true
          : roleTypeFilter === "system"
          ? !!r.isSystem
          : !r.isSystem;
      return matchesSearch && matchesType;
    });
  }, [rolesList, roleSearchQuery, roleTypeFilter]);

  return (
    <div className="space-y-6">
      {/* Top Stat Cards - Compact & Responsive on Mobile */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
        <div className="surface-panel rounded-xl p-3.5 sm:p-4.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] sm:text-xs uppercase font-bold text-muted-foreground truncate">
              {lang === "ar" ? "إجمالي المستخدمين" : "Total Users"}
            </span>
            <Users className="size-4 sm:size-5 text-primary shrink-0" />
          </div>
          <p className="text-xl sm:text-2xl font-black mt-1 sm:mt-2">{usersList.length}</p>
          <span className="text-[10px] sm:text-xs text-emerald-600 font-bold">
            {usersList.filter((u) => u.status === "active").length} {lang === "ar" ? "نشط" : "Active"}
          </span>
        </div>

        <div className="surface-panel rounded-xl p-3.5 sm:p-4.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] sm:text-xs uppercase font-bold text-muted-foreground truncate">
              {t("departments")}
            </span>
            <Building2 className="size-4 sm:size-5 text-accent shrink-0" />
          </div>
          <p className="text-xl sm:text-2xl font-black mt-1 sm:mt-2">{deptList.length}</p>
          <span className="text-[10px] sm:text-xs text-muted-foreground font-semibold">
            {lang === "ar" ? "إدارات وهيكل تنظيمي" : "Operational Units"}
          </span>
        </div>

        <div className="surface-panel rounded-xl p-3.5 sm:p-4.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] sm:text-xs uppercase font-bold text-muted-foreground truncate">
              {t("positions")}
            </span>
            <Briefcase className="size-4 sm:size-5 text-amber-500 shrink-0" />
          </div>
          <p className="text-xl sm:text-2xl font-black mt-1 sm:mt-2">{posList.length}</p>
          <span className="text-[10px] sm:text-xs text-muted-foreground font-semibold">
            {lang === "ar" ? "مسميات ودرجات وظيفية" : "Job Titles & Levels"}
          </span>
        </div>

        <div className="surface-panel rounded-xl p-3.5 sm:p-4.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] sm:text-xs uppercase font-bold text-muted-foreground truncate">
              {t("roles")}
            </span>
            <ShieldCheck className="size-4 sm:size-5 text-emerald-600 shrink-0" />
          </div>
          <p className="text-xl sm:text-2xl font-black mt-1 sm:mt-2">{rolesList.length}</p>
          <span className="text-[10px] sm:text-xs text-muted-foreground font-semibold">
            {systemActions.length} {t("allowedActions")}
          </span>
        </div>
      </div>

      {/* Sub navigation bar - Responsive Horizontal Scroll on Mobile */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 border-b border-border/60 pb-3">
        <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto pb-1 no-scrollbar w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setActiveTab("users")}
            className={`px-3 sm:px-4 py-1.5 sm:py-2 text-xs font-bold uppercase tracking-wider rounded-lg transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === "users"
                ? "bg-primary text-primary-foreground shadow-sm"
                : "bg-card border border-border/70 text-foreground hover:bg-muted"
            }`}
          >
            <Users className="w-4 h-4" />
            {t("users")} ({usersList.length})
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("departments")}
            className={`px-3 sm:px-4 py-1.5 sm:py-2 text-xs font-bold uppercase tracking-wider rounded-lg transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === "departments"
                ? "bg-primary text-primary-foreground shadow-sm"
                : "bg-card border border-border/70 text-foreground hover:bg-muted"
            }`}
          >
            <Building2 className="w-4 h-4" />
            {t("departments")} ({deptList.length})
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("positions")}
            className={`px-3 sm:px-4 py-1.5 sm:py-2 text-xs font-bold uppercase tracking-wider rounded-lg transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === "positions"
                ? "bg-primary text-primary-foreground shadow-sm"
                : "bg-card border border-border/70 text-foreground hover:bg-muted"
            }`}
          >
            <Briefcase className="w-4 h-4" />
            {t("positions")} ({posList.length})
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("roles")}
            className={`px-3 sm:px-4 py-1.5 sm:py-2 text-xs font-bold uppercase tracking-wider rounded-lg transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === "roles"
                ? "bg-primary text-primary-foreground shadow-sm"
                : "bg-card border border-border/70 text-foreground hover:bg-muted"
            }`}
          >
            <Shield className="w-4 h-4" />
            {t("roles")} ({rolesList.length})
          </button>
        </div>

        {/* Action Buttons depending on tab */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              refreshAll();
              toast.success(lang === "ar" ? "تم تحديث البيانات من قاعدة البيانات" : "Refreshed data from database");
            }}
            title={lang === "ar" ? "تحديث البيانات" : "Refresh data"}
            className="p-2 bg-card border border-border/70 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-all cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
          </button>

          {activeTab === "users" && (
            <button
              type="button"
              onClick={() => setShowAddUserModal(true)}
              className="flex-1 sm:flex-initial px-3.5 py-1.5 sm:py-2 bg-primary text-primary-foreground rounded-lg font-bold text-xs shadow-sm hover:opacity-95 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              {t("addUser")}
            </button>
          )}
          {activeTab === "departments" && (
            <button
              type="button"
              onClick={() => setShowAddDeptModal(true)}
              className="flex-1 sm:flex-initial px-3.5 py-1.5 sm:py-2 bg-primary text-primary-foreground rounded-lg font-bold text-xs shadow-sm hover:opacity-95 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {t("addDepartment")}
            </button>
          )}
          {activeTab === "positions" && (
            <button
              type="button"
              onClick={() => setShowAddPosModal(true)}
              className="flex-1 sm:flex-initial px-3.5 py-1.5 sm:py-2 bg-primary text-primary-foreground rounded-lg font-bold text-xs shadow-sm hover:opacity-95 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {t("addPosition")}
            </button>
          )}
          {activeTab === "roles" && (
            <button
              type="button"
              onClick={() => setShowAddRoleModal(true)}
              className="flex-1 sm:flex-initial px-3.5 py-1.5 sm:py-2 bg-primary text-primary-foreground rounded-lg font-bold text-xs shadow-sm hover:opacity-95 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {t("addRole")}
            </button>
          )}
        </div>
      </div>

      {/* VIEW 1: USERS LIST */}
      {activeTab === "users" && (
        <div className="space-y-4">
          {/* Filter / Search toolbar */}
          <div className="flex flex-wrap items-center gap-3 bg-card rounded-xl p-3 border border-border/60 shadow-sm">
            <div className="relative flex-1 min-w-[240px]">
              <Search className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3 text-muted-foreground" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={lang === "ar" ? "بحث بالاسم أو البريد..." : "Search by user name or email..."}
                className="w-full ps-9 pe-3 py-1.5 text-xs bg-secondary/50 rounded-lg border border-border/60 focus:bg-card focus:outline-none focus:border-primary transition-all"
              />
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-muted-foreground">
                {t("departments")}:
              </span>
              <select
                value={deptFilter}
                onChange={(e) => setDeptFilter(e.target.value)}
                className="px-3 py-1.5 text-xs bg-secondary/50 rounded-lg border border-border/60 font-bold focus:outline-none"
              >
                <option value="all">{lang === "ar" ? "كل الإدارات" : "All Departments"}</option>
                {deptList.map((d) => (
                  <option key={d.id} value={d.id}>
                    {pick(d.name.ar, d.name.en)}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-muted-foreground">
                {t("roles")}:
              </span>
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                className="px-3 py-1.5 text-xs bg-secondary/50 rounded-lg border border-border/60 font-bold focus:outline-none"
              >
                <option value="all">{lang === "ar" ? "كل الأدوار" : "All Roles"}</option>
                {rolesList.map((r) => (
                  <option key={r.key} value={r.key}>
                    {formatRoleLabelByLang(r.name, lang)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Mobile User Cards View (Small & Medium Screens) */}
          <div className="md:hidden space-y-3">
            {filteredUsers.length === 0 ? (
              <div className="p-8 text-center text-muted-foreground text-xs bg-card rounded-xl border border-border/60">
                {lang === "ar" ? "لا توجد نتائج تطابق بحثك" : "No users match your criteria"}
              </div>
            ) : (
              filteredUsers.map((user) => {
                const dept = deptList.find((d) => d.id === user.departmentId);
                const pos = posList.find((p) => p.id === user.positionId);
                const matchedEmp = employees.find(
                  (e) => (user.employeeId && e.id === user.employeeId) || e.userId === user.id || (e.email && e.email.toLowerCase() === user.email.toLowerCase())
                );

                return (
                  <div
                    key={user.id}
                    className="surface-panel rounded-xl p-3.5 border border-border/80 shadow-xs space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="size-9 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center font-black text-primary text-sm shrink-0">
                          {user.name.ar.charAt(0) || user.name.en.charAt(0) || "U"}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p className="font-bold text-sm text-foreground truncate">
                              {pick(user.name.ar, user.name.en)}
                            </p>
                            <span
                              className={`inline-block px-1.5 py-0.2 rounded-md text-[10px] font-bold border ${getRoleBadgeClass(
                                user.role
                              )}`}
                            >
                              {user.role}
                            </span>
                          </div>
                          <p className="text-[11px] text-muted-foreground font-mono truncate">{user.email}</p>
                        </div>
                      </div>

                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                          user.status === "active"
                            ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                            : "bg-destructive/15 text-destructive"
                        }`}
                      >
                        <span className={`size-1.5 rounded-full ${user.status === "active" ? "bg-emerald-500 animate-pulse" : "bg-destructive"}`} />
                        {user.status === "active" ? (lang === "ar" ? "نشط" : "Active") : (lang === "ar" ? "معطل" : "Inactive")}
                      </span>
                    </div>

                    {/* Department, Position, Allowed Pages */}
                    <div className="grid grid-cols-2 gap-2 text-[11px] bg-secondary/50 rounded-lg p-2.5 border border-border/50">
                      <div>
                        <span className="text-muted-foreground block text-[10px]">{t("departments")}:</span>
                        <span className="font-semibold text-foreground truncate block">
                          {dept ? pick(dept.name.ar, dept.name.en) : "—"}
                        </span>
                      </div>
                      <div>
                        <span className="text-muted-foreground block text-[10px]">{t("positions")}:</span>
                        <span className="font-semibold text-foreground truncate block">
                          {pos ? pick(pos.title.ar, pos.title.en) : "—"}
                        </span>
                      </div>
                      <div>
                        <span className="text-muted-foreground block text-[10px]">{t("allowedPages")}:</span>
                        <span className="font-semibold text-foreground truncate block">
                          {user.allowedPages.includes("*") ? (lang === "ar" ? "كافة الصفحات (*)" : "All (*)") : `${user.allowedPages.length} ${pick("صفحات", "pages")}`}
                        </span>
                      </div>
                      <div>
                        <span className="text-muted-foreground block text-[10px]">{lang === "ar" ? "الملف الوظيفي" : "HR Dossier"}:</span>
                        {matchedEmp ? (
                          <Link
                            to="/hr/$employeeId"
                            params={{ employeeId: matchedEmp.id }}
                            className="font-mono text-purple-600 dark:text-purple-400 font-bold hover:underline"
                          >
                            {matchedEmp.code}
                          </Link>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </div>
                    </div>

                    {/* Actions row */}
                    <div className="flex items-center justify-end gap-1.5 pt-1 border-t border-border/40">
                      <button
                        type="button"
                        onClick={() => setSelectedUserForDetail(user)}
                        className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-secondary hover:bg-secondary/80 text-foreground flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <Eye className="size-3 text-muted-foreground" />
                        <span>{lang === "ar" ? "الصلاحيات" : "Perms"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingUser(user)}
                        className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-primary/10 hover:bg-primary/20 text-primary flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <Edit2 className="size-3" />
                        <span>{t("edit")}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const newStatus = user.status === "active" ? "inactive" : "active";
                          updateUser(user.id, { status: newStatus });
                          toast.info(
                            lang === "ar"
                              ? `تم ${newStatus === "active" ? "تفعيل" : "تعطيل"} حساب المستخدم`
                              : `User account ${newStatus}`
                          );
                        }}
                        className="p-1.5 rounded-lg border border-border bg-card hover:bg-muted text-muted-foreground cursor-pointer"
                        title={lang === "ar" ? "تغيير الحالة" : "Toggle status"}
                      >
                        <Power className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget({ kind: "user", id: user.id, label: pick(user.name.ar, user.name.en) })}
                        className="p-1.5 rounded-lg bg-destructive/10 hover:bg-destructive/20 text-destructive cursor-pointer"
                        title={t("delete")}
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Desktop Table View */}
          <div className="hidden md:block surface-panel rounded-xl overflow-x-auto">
            <table className="w-full text-start text-xs border-collapse">
              <thead>
                <tr className="bg-muted/40 border-b border-border/70 text-muted-foreground uppercase font-bold text-start">
                  <th className="p-3 text-start">{t("user")}</th>
                  <th className="p-3 text-start">{lang === "ar" ? "الملف الوظيفي (HR)" : "HR Dossier"}</th>
                  <th className="p-3 text-start">{t("departments")}</th>
                  <th className="p-3 text-start">{t("positions")}</th>
                  <th className="p-3 text-start">{t("roles")}</th>
                  <th className="p-3 text-start">{t("allowedPages")}</th>
                  <th className="p-3 text-start">{t("allowedActions")}</th>
                  <th className="p-3 text-start">{lang === "ar" ? "الشريط" : "Sidebar"}</th>
                  <th className="p-3 text-start">{t("active")}</th>
                  <th className="p-3 text-center">{lang === "ar" ? "الإجراءات" : "Actions"}</th>
                </tr>
              </thead>
              <tbody className="divide-y-2 divide-ink">
                {filteredUsers.map((user) => {
                  const dept = deptList.find((d) => d.id === user.departmentId);
                  const pos = posList.find((p) => p.id === user.positionId);
                  const matchedEmp = employees.find(
                    (e) => (user.employeeId && e.id === user.employeeId) || e.userId === user.id || (e.email && e.email.toLowerCase() === user.email.toLowerCase())
                  );

                  return (
                    <tr key={user.id} className="hover:bg-muted/30 transition-colors">
                      {/* Name & Email */}
                      <td className="p-3">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-lg bg-primary/10 border border-border flex items-center justify-center font-black text-primary text-xs">
                            {user.name.ar.charAt(0) || user.name.en.charAt(0) || "U"}
                          </div>
                          <div>
                            <p className="font-bold text-foreground">
                              {pick(user.name.ar, user.name.en)}
                            </p>
                            <p className="text-[11px] text-muted-foreground font-mono">{user.email}</p>
                          </div>
                        </div>
                      </td>

                      {/* Linked HR Employee Dossier */}
                      <td className="p-3">
                        {matchedEmp ? (
                          <Link
                            to="/hr/$employeeId"
                            params={{ employeeId: matchedEmp.id }}
                            className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-purple-500/10 text-purple-700 dark:text-purple-300 border border-purple-500/25 hover:bg-purple-500/20 font-bold text-[11px] transition-all group"
                            title={pick("فتح الملف الوظيفي بالكامل في الموارد البشرية", "Open full personnel dossier in HR")}
                          >
                            <User className="size-3 text-purple-600 dark:text-purple-400 group-hover:scale-110 transition-transform" />
                            <span className="font-mono">{matchedEmp.code}</span>
                          </Link>
                        ) : (
                          <span className="inline-block px-1.5 py-0.5 rounded text-[10px] text-muted-foreground bg-muted font-medium">
                            {pick("غير مرتبط", "Unlinked")}
                          </span>
                        )}
                      </td>

                      {/* Department & Branch */}
                      <td className="p-3">
                        <div className="space-y-0.5">
                          <span className="inline-flex items-center gap-1 font-bold">
                            <Building2 className="w-3.5 h-3.5 text-muted-foreground" />
                            {dept ? pick(dept.name.ar, dept.name.en) : user.departmentId || "—"}
                          </span>
                          {user.branch && (
                            <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
                              <MapPin className="w-2.5 h-2.5 text-primary/70 shrink-0" />
                              <span className="truncate max-w-[140px]">{user.branch}</span>
                            </div>
                          )}
                        </div>
                      </td>

                      {/* Position */}
                      <td className="p-3 whitespace-nowrap">
                        <span className="inline-block px-2 py-0.5 rounded-md border border-border bg-muted text-[11px] font-bold whitespace-nowrap">
                          {pos ? pick(pos.title.ar, pos.title.en) : user.positionId || "—"}
                        </span>
                      </td>

                      {/* Role */}
                      <td className="p-3 whitespace-nowrap">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-md border font-bold text-[10px] uppercase whitespace-nowrap ${getRoleBadgeClass(
                            user.role
                          )}`}
                        >
                          {user.role}
                        </span>
                      </td>

                      {/* Allowed Pages Badge Count */}
                      <td className="p-3 whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5 whitespace-nowrap">
                          <span className="px-2 py-0.5 rounded-md bg-background border border-border font-mono font-bold text-xs whitespace-nowrap">
                            {user.allowedPages.length} / {systemPages.length}
                          </span>
                          <span className="text-[10px] text-muted-foreground font-medium whitespace-nowrap">
                            {lang === "ar" ? "صفحة" : "pages"}
                          </span>
                        </div>
                      </td>

                      {/* Allowed Actions Count */}
                      <td className="p-3 whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5 whitespace-nowrap">
                          <span className="px-2 py-0.5 rounded-md bg-accent/15 text-accent-foreground border border-border font-mono font-bold text-xs whitespace-nowrap">
                            {user.allowedActions.length} / {systemActions.length}
                          </span>
                          <span className="text-[10px] text-muted-foreground font-medium whitespace-nowrap">
                            {lang === "ar" ? "إجراء" : "actions"}
                          </span>
                        </div>
                      </td>

                      {/* Sidebar Visibility */}
                      <td className="p-3">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                            user.sidebarVisible
                              ? "bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30"
                              : "bg-muted text-muted-foreground border-border/60"
                          }`}
                          title={
                            user.sidebarVisible
                              ? lang === "ar"
                                ? "الشريط الجانبي مرئي"
                                : "Sidebar visible"
                              : lang === "ar"
                              ? "الشريط الجانبي مخفي"
                              : "Sidebar hidden"
                          }
                        >
                          {user.sidebarVisible ? (
                            <PanelLeft className="w-3 h-3" />
                          ) : (
                            <PanelLeftClose className="w-3 h-3" />
                          )}
                          {user.sidebarVisible
                            ? lang === "ar"
                              ? "مرئي"
                              : "Visible"
                            : lang === "ar"
                            ? "مخفي"
                            : "Hidden"}
                        </span>
                      </td>

                      {/* Status */}
                      <td className="p-3">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                            user.status === "active"
                              ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                              : "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30"
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              user.status === "active" ? "bg-emerald-600" : "bg-rose-600"
                            }`}
                          />
                          {user.status === "active"
                            ? t("active")
                            : lang === "ar"
                            ? "معطل"
                            : "Inactive"}
                        </span>
                      </td>

                      {/* Actions */}
                      <td className="p-3 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedUserForDetail(user)}
                            className="px-2.5 py-1 rounded-lg text-[11px] font-bold border border-border bg-card hover:bg-primary hover:text-primary-foreground hover:border-primary transition-all shadow-sm"
                          >
                            {lang === "ar" ? "الصلاحيات" : "Perms"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingUser(user)}
                            title={lang === "ar" ? "تعديل" : "Edit"}
                            className="p-1.5 rounded-md border border-border bg-card text-primary hover:bg-primary/10 transition-colors"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const newStatus = user.status === "active" ? "inactive" : "active";
                              updateUser(user.id, { status: newStatus });
                              toast.info(
                                lang === "ar"
                                  ? `تم ${newStatus === "active" ? "تفعيل" : "تعطيل"} حساب المستخدم`
                                  : `User account ${newStatus}`
                              );
                            }}
                            title={lang === "ar" ? "تغيير الحالة" : "Toggle status"}
                            className="p-1.5 rounded-md border border-border bg-card hover:bg-muted"
                          >
                            <Power className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDeleteTarget({
                                kind: "user",
                                id: user.id,
                                label: pick(user.name.ar, user.name.en),
                              })
                            }
                            title={lang === "ar" ? "حذف" : "Delete"}
                            className="p-1.5 rounded-md border border-border bg-card text-destructive hover:bg-destructive/10"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VIEW 2: DEPARTMENTS (Table View by Default) */}
      {activeTab === "departments" && (
        <div className="surface-panel rounded-xl overflow-hidden border border-border/80">
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead className="border-b border-border bg-muted/50 text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 text-start font-bold w-12">#</th>
                  <th className="px-4 py-3 text-start font-bold whitespace-nowrap">
                    {lang === "ar" ? "الكود" : "Code"}
                  </th>
                  <th className="px-4 py-3 text-start font-bold whitespace-nowrap">
                    {lang === "ar" ? "القسم / الإدارة" : "Department"}
                  </th>
                  <th className="px-4 py-3 text-start font-bold whitespace-nowrap">
                    {lang === "ar" ? "المدير المسؤول" : "Department Head"}
                  </th>
                  <th className="px-4 py-3 text-start font-bold whitespace-nowrap">
                    {lang === "ar" ? "الأعضاء" : "Staff"}
                  </th>
                  <th className="px-4 py-3 text-start font-bold">
                    {lang === "ar" ? "المسميات الوظيفية التابعة" : "Designated Job Titles"}
                  </th>
                  <th className="px-4 py-3 text-start font-bold whitespace-nowrap">
                    {lang === "ar" ? "الإجراءات" : "Actions"}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {deptList.map((dept, idx) => {
                  const deptPositions = posList.filter((p) => p.departmentId === dept.id);
                  const deptUsers = usersList.filter((u) => u.departmentId === dept.id);
                  const managerUser = deptUsers.find((u) => u.status === "active");
                  const managerName = managerUser
                    ? pick(managerUser.name.ar, managerUser.name.en)
                    : pick(dept.manager?.ar || "—", dept.manager?.en || "—");

                  return (
                    <tr key={dept.id} className="hover:bg-muted/30 transition-colors align-top">
                      <td className="px-4 py-3 font-mono text-muted-foreground">{idx + 1}</td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="font-mono text-xs font-bold px-2 py-0.5 bg-muted rounded">
                          {dept.code}
                        </span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <Building2 className="w-4 h-4 text-primary shrink-0" />
                          <span className="font-bold text-foreground">
                            {pick(dept.name.ar, dept.name.en)}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap font-semibold text-foreground">
                        {managerName}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="font-mono font-bold px-2 py-0.5 bg-muted rounded">
                          {deptUsers.length} {lang === "ar" ? "أعضاء" : "members"}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1 max-w-md">
                          {deptPositions.map((pos) => (
                            <span
                              key={pos.id}
                              className="px-2 py-0.5 bg-secondary text-secondary-foreground rounded text-[11px] font-medium"
                            >
                              {pick(pos.title.ar, pos.title.en)}
                            </span>
                          ))}
                          {deptPositions.length === 0 && (
                            <span className="text-[10px] text-muted-foreground italic">
                              {lang === "ar" ? "لا توجد وظائف مخصصة" : "No positions assigned"}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="flex items-center gap-3 text-[11px]">
                          <button
                            type="button"
                            onClick={() => {
                              setDeptFilter(dept.id);
                              setActiveTab("users");
                            }}
                            className="font-bold text-primary hover:underline flex items-center gap-0.5"
                          >
                            {lang === "ar" ? "عرض الموظفين" : "Users"}
                            {lang === "ar" ? (
                              <ChevronLeft className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronRight className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingDept(dept)}
                            className="inline-flex items-center gap-1 font-bold text-primary hover:underline"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                            {lang === "ar" ? "تعديل" : "Edit"}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDeleteTarget({
                                kind: "dept",
                                id: dept.id,
                                label: pick(dept.name.ar, dept.name.en),
                              })
                            }
                            className="inline-flex items-center gap-1 font-bold text-destructive hover:underline"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            {lang === "ar" ? "حذف" : "Delete"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VIEW 3: POSITIONS */}
      {activeTab === "positions" && (
        <div className="space-y-3">
          {/* Mobile Position Cards View */}
          <div className="md:hidden space-y-3">
            {posList.length === 0 ? (
              <div className="p-8 text-center text-muted-foreground text-xs bg-card rounded-xl border border-border/60">
                {lang === "ar" ? "لا توجد مسميات وظيفية" : "No positions found"}
              </div>
            ) : (
              posList.map((pos) => {
                const dept = deptList.find((d) => d.id === pos.departmentId);
                const assignedUsers = usersList.filter((u) => u.positionId === pos.id);

                return (
                  <div
                    key={pos.id}
                    className="surface-panel rounded-xl p-3.5 border border-border/80 shadow-xs space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="font-mono text-[10px] font-bold text-primary px-1.5 py-0.5 rounded bg-primary/10">
                          {pos.code || pos.id.slice(0, 8)}
                        </span>
                        <h4 className="font-bold text-sm text-foreground mt-1">
                          {pick(pos.title.ar, pos.title.en)}
                        </h4>
                      </div>
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          pos.level === "c-level"
                            ? "bg-primary text-primary-foreground"
                            : pos.level === "manager"
                            ? "bg-accent/20 text-accent-foreground"
                            : "bg-muted text-muted-foreground"
                        }`}
                      >
                        {pos.level}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-[11px] bg-secondary/50 rounded-lg p-2.5 border border-border/50">
                      <div>
                        <span className="text-muted-foreground block text-[10px]">{t("departments")}:</span>
                        <span className="font-semibold text-foreground truncate block">
                          {dept ? pick(dept.name.ar, dept.name.en) : "—"}
                        </span>
                      </div>
                      <div>
                        <span className="text-muted-foreground block text-[10px]">{lang === "ar" ? "الموظفون" : "Staff"}:</span>
                        <span className="font-bold font-mono text-foreground">
                          {assignedUsers.length} {lang === "ar" ? "موظف" : "employees"}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-1 border-t border-border/40">
                      <button
                        type="button"
                        onClick={() => setEditingPos(pos)}
                        className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-primary/10 text-primary flex items-center gap-1 cursor-pointer"
                      >
                        <Edit2 className="size-3" />
                        <span>{t("edit")}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setDeleteTarget({
                            kind: "pos",
                            id: pos.id,
                            label: pick(pos.title.ar, pos.title.en),
                          })
                        }
                        className="p-1.5 rounded-lg bg-destructive/10 text-destructive cursor-pointer"
                        title={t("delete")}
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Desktop Table View */}
          <div className="hidden md:block surface-panel rounded-xl overflow-x-auto">
            <table className="w-full text-start text-xs border-collapse">
              <thead>
                <tr className="bg-muted/40 border-b border-border/70 text-muted-foreground uppercase font-bold">
                  <th className="p-3 text-start">{lang === "ar" ? "الكود" : "Code"}</th>
                  <th className="p-3 text-start">{t("positions")}</th>
                  <th className="p-3 text-start">{t("departments")}</th>
                  <th className="p-3 text-start">{t("level")}</th>
                  <th className="p-3 text-start">{lang === "ar" ? "الموظفون المعينون" : "Assigned Staff"}</th>
                  <th className="p-3 text-center">{lang === "ar" ? "الإجراءات" : "Actions"}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {posList.map((pos) => {
                  const dept = deptList.find((d) => d.id === pos.departmentId);
                  const assignedUsers = usersList.filter((u) => u.positionId === pos.id);

                  return (
                    <tr key={pos.id} className="hover:bg-muted/30">
                      <td className="p-3 font-mono font-bold text-primary">
                        {pos.code || pos.id.slice(0, 10) + "…"}
                      </td>
                      <td className="p-3 font-bold text-foreground text-sm">
                        {pick(pos.title.ar, pos.title.en)}
                      </td>
                      <td className="p-3 font-bold">
                        {dept ? pick(dept.name.ar, dept.name.en) : pos.departmentId || "—"}
                      </td>
                      <td className="p-3">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                            pos.level === "c-level"
                              ? "bg-primary text-primary-foreground"
                              : pos.level === "manager"
                              ? "bg-accent/20 text-accent-foreground"
                              : "bg-muted text-muted-foreground"
                          }`}
                        >
                          {pos.level}
                        </span>
                      </td>
                      <td className="p-3">
                        <span className="font-mono font-bold">
                          {assignedUsers.length} {lang === "ar" ? "موظف" : "employees"}
                        </span>
                      </td>
                      <td className="p-3 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingPos(pos)}
                            title={lang === "ar" ? "تعديل" : "Edit"}
                            className="p-1.5 rounded-md border border-border bg-card text-primary hover:bg-primary/10 transition-colors"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDeleteTarget({
                                kind: "pos",
                                id: pos.id,
                                label: pick(pos.title.ar, pos.title.en),
                              })
                            }
                            title={lang === "ar" ? "حذف" : "Delete"}
                            className="p-1.5 rounded-md border border-border bg-card text-destructive hover:bg-destructive/10"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VIEW 4: ROLES */}
      {activeTab === "roles" && (
        <div className="space-y-4">
          {/* Roles Search & Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-card p-3 rounded-xl border border-border/70">
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search className="w-4 h-4 absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                value={roleSearchQuery}
                onChange={(e) => setRoleSearchQuery(e.target.value)}
                placeholder={lang === "ar" ? "بحث في مسميات الأدوار، الكود، أو الوصف..." : "Search roles, keys, or descriptions..."}
                className="w-full ps-9 pe-3 py-1.5 text-xs rounded-lg border border-border bg-background focus:border-primary focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-1.5 bg-muted/60 p-1 rounded-lg border border-border/60">
              <button
                type="button"
                onClick={() => setRoleTypeFilter("all")}
                className={`px-3 py-1 text-xs font-bold rounded-md transition-all ${
                  roleTypeFilter === "all"
                    ? "bg-background text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {lang === "ar" ? "الكل" : "All"} ({rolesList.length})
              </button>
              <button
                type="button"
                onClick={() => setRoleTypeFilter("system")}
                className={`px-3 py-1 text-xs font-bold rounded-md transition-all ${
                  roleTypeFilter === "system"
                    ? "bg-background text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {lang === "ar" ? "أدوار النظام" : "System Roles"} ({rolesList.filter((r) => r.isSystem).length})
              </button>
              <button
                type="button"
                onClick={() => setRoleTypeFilter("custom")}
                className={`px-3 py-1 text-xs font-bold rounded-md transition-all ${
                  roleTypeFilter === "custom"
                    ? "bg-background text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {lang === "ar" ? "أدوار مخصصة" : "Custom Roles"} ({rolesList.filter((r) => !r.isSystem).length})
              </button>
            </div>
          </div>

          {/* Mobile Role Cards View */}
          <div className="md:hidden space-y-3">
            {filteredRoles.length === 0 ? (
              <div className="p-8 text-center text-muted-foreground text-xs bg-card rounded-xl border border-border/60">
                {lang === "ar" ? "لا توجد أدوار تطابق بحثك" : "No roles match your criteria"}
              </div>
            ) : (
              filteredRoles.map((role) => {
                const assignedUsers = usersList.filter((u) => u.role === role.key);

                return (
                  <div
                    key={role.id}
                    className="surface-panel rounded-xl p-3.5 border border-border/80 shadow-xs space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-extrabold uppercase border ${getRoleBadgeClass(
                              role.key
                            )}`}
                          >
                            {pick(role.name.ar, role.name.en)}
                          </span>
                          {role.isSystem ? (
                            <span className="text-[10px] px-1.5 py-0.2 rounded bg-muted text-muted-foreground border border-border/60">
                              {lang === "ar" ? "نظامي" : "System"}
                            </span>
                          ) : (
                            <span className="text-[10px] px-1.5 py-0.2 rounded bg-primary/10 text-primary border border-primary/20 font-bold">
                              {lang === "ar" ? "مخصص" : "Custom"}
                            </span>
                          )}
                        </div>
                        <span className="font-mono text-[10px] text-muted-foreground block mt-1">
                          key: <strong className="text-foreground">{role.key}</strong>
                        </span>
                      </div>

                      <span className="font-mono font-bold text-xs px-2 py-0.5 rounded bg-muted/80 border border-border/60 shrink-0">
                        {assignedUsers.length} {lang === "ar" ? "مستخدم" : "users"}
                      </span>
                    </div>

                    {role.description && (
                      <p className="text-xs text-muted-foreground leading-relaxed">
                        {pick(role.description.ar, role.description.en)}
                      </p>
                    )}

                    <div className="flex items-center gap-2 flex-wrap text-[11px] bg-secondary/50 rounded-lg p-2 border border-border/50">
                      <span className="font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 px-2 py-0.5 rounded text-[10px] border border-emerald-500/25">
                        {role.allowedPages.length} {lang === "ar" ? "صفحات مصرح بها" : "pages"}
                      </span>
                      <span className="font-bold text-accent-foreground bg-accent/15 px-2 py-0.5 rounded text-[10px] border border-accent/30">
                        {role.allowedActions.length} {lang === "ar" ? "إجراءات مصرح بها" : "actions"}
                      </span>
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-1 border-t border-border/40">
                      <button
                        type="button"
                        onClick={() => setEditingRole(role)}
                        className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-primary/10 text-primary flex items-center gap-1 cursor-pointer"
                      >
                        <Edit2 className="size-3" />
                        <span>{t("edit")}</span>
                      </button>
                      <button
                        type="button"
                        disabled={role.key === "admin"}
                        onClick={() =>
                          setDeleteTarget({
                            kind: "role",
                            id: role.id,
                            label: pick(role.name.ar, role.name.en),
                          })
                        }
                        className={`p-1.5 rounded-lg text-destructive ${
                          role.key === "admin"
                            ? "opacity-30 cursor-not-allowed"
                            : "bg-destructive/10 hover:bg-destructive/20 cursor-pointer"
                        }`}
                        title={t("delete")}
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Desktop Table View */}
          <div className="hidden md:block surface-panel rounded-xl overflow-x-auto">
            <table className="w-full text-start text-xs border-collapse">
              <thead>
                <tr className="bg-muted/40 border-b border-border/70 text-muted-foreground uppercase font-bold">
                  <th className="p-3 text-start">{lang === "ar" ? "الدور والمعرّف" : "Role & Identifier"}</th>
                  <th className="p-3 text-start">{lang === "ar" ? "الوصف ونطاق الصلاحيات" : "Scope & Description"}</th>
                  <th className="p-3 text-start">{lang === "ar" ? "المستخدمون المعينون" : "Assigned Users"}</th>
                  <th className="p-3 text-start">{t("allowedPages")}</th>
                  <th className="p-3 text-start">{t("allowedActions")}</th>
                  <th className="p-3 text-center">{lang === "ar" ? "الإجراءات" : "Actions"}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {filteredRoles.map((role) => {
                  const assignedUsers = usersList.filter((u) => u.role === role.key);
                  return (
                    <tr key={role.id} className="hover:bg-muted/30 transition-colors">
                      <td className="p-3">
                        <div className="flex flex-col gap-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded text-[11px] font-extrabold uppercase border ${getRoleBadgeClass(
                                role.key
                              )}`}
                            >
                              {pick(role.name.ar, role.name.en)}
                            </span>
                            {role.isSystem ? (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground border border-border/60">
                                {lang === "ar" ? "نظامي" : "System"}
                              </span>
                            ) : (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-primary/10 text-primary border border-primary/20 font-bold">
                                {lang === "ar" ? "مخصص" : "Custom"}
                              </span>
                            )}
                          </div>
                          <span className="font-mono text-[10px] text-muted-foreground">
                            key: <strong className="text-foreground font-mono">{role.key}</strong>
                          </span>
                        </div>
                      </td>
                      <td className="p-3 max-w-xs">
                        <p className="font-semibold text-foreground line-clamp-2 text-xs">
                          {pick(role.description.ar, role.description.en) || "—"}
                        </p>
                      </td>
                      <td className="p-3">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold px-2 py-0.5 rounded bg-muted/80 border border-border/60">
                            {assignedUsers.length} {lang === "ar" ? "مستخدم" : "users"}
                          </span>
                          {assignedUsers.length > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setSearchQuery(role.key);
                                setActiveTab("users");
                              }}
                              title={lang === "ar" ? "عرض المستخدمين بهذا الدور" : "View users with this role"}
                              className="text-primary hover:underline text-[10px] font-bold"
                            >
                              {lang === "ar" ? "عرض" : "View"}
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="p-3">
                        <div className="flex items-center gap-1.5 flex-wrap max-w-xs">
                          <span className="font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 px-2 py-0.5 rounded text-[10px] border border-emerald-500/25">
                            {role.allowedPages.length} {lang === "ar" ? "صفحات" : "pages"}
                          </span>
                          <span className="text-[10px] text-muted-foreground truncate">
                            {role.allowedPages.slice(0, 3).join(", ")}
                            {role.allowedPages.length > 3 && ` +${role.allowedPages.length - 3}`}
                          </span>
                        </div>
                      </td>
                      <td className="p-3">
                        <div className="flex items-center gap-1.5 flex-wrap max-w-xs">
                          <span className="font-bold text-accent-foreground bg-accent/15 px-2 py-0.5 rounded text-[10px] border border-accent/30">
                            {role.allowedActions.length} {lang === "ar" ? "إجراءات" : "actions"}
                          </span>
                          {role.allowedActions.length > 0 && (
                            <span className="text-[10px] text-muted-foreground truncate font-mono">
                              {role.allowedActions.slice(0, 2).join(", ")}
                              {role.allowedActions.length > 2 && ` +${role.allowedActions.length - 2}`}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="p-3 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingRole(role)}
                            title={lang === "ar" ? "تعديل الدور والصلاحيات" : "Edit Role & Permissions"}
                            className="p-1.5 rounded-md border border-border bg-card text-primary hover:bg-primary/10 transition-colors"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={role.key === "admin"}
                            onClick={() =>
                              setDeleteTarget({
                                kind: "role",
                                id: role.id,
                                label: pick(role.name.ar, role.name.en),
                              })
                            }
                            title={
                              role.key === "admin"
                                ? lang === "ar"
                                  ? "لا يمكن حذف دور مدير النظام"
                                  : "Cannot delete Admin role"
                                : lang === "ar"
                                ? "حذف الدور"
                                : "Delete Role"
                            }
                            className={`p-1.5 rounded-md border border-border bg-card transition-colors ${
                              role.key === "admin"
                                ? "opacity-30 cursor-not-allowed text-muted-foreground"
                                : "text-destructive hover:bg-destructive/10"
                            }`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ================= MODAL: ADD USER ================= */}
      {showAddUserModal && (
        <UserFormModal
          mode="add"
          deptList={deptList}
          posList={posList}
          rolesList={rolesList}
          employees={employees}
          onClose={() => setShowAddUserModal(false)}
          onSave={handleAddUserSubmit}
        />
      )}

      {/* ================= MODAL: ADD DEPARTMENT ================= */}
      {showAddDeptModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-card rounded-2xl border border-border/80 shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="bg-primary text-primary-foreground p-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Building2 className="w-5 h-5" />
                <h2 className="font-bold text-base">{t("addDepartment")}</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowAddDeptModal(false)}
                className="hover:opacity-80 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateDept} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase mb-1">
                  {lang === "ar" ? "اسم القسم أو الإدارة (عربي) *" : "Department Name (Arabic) *"}
                </label>
                <input
                  type="text"
                  required
                  value={newDept.nameAr}
                  onChange={(e) => setNewDept({ ...newDept, nameAr: e.target.value })}
                  placeholder="مثال: إدارة التسويق والعلاقات العامة"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-border/70 bg-background focus:border-primary focus:outline-none transition-colors"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase mb-1">
                  {lang === "ar" ? "اسم القسم (إنجليزي)" : "Department Name (English)"}
                </label>
                <input
                  type="text"
                  value={newDept.nameEn}
                  onChange={(e) => setNewDept({ ...newDept, nameEn: e.target.value })}
                  placeholder="e.g. Marketing & Public Relations"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-border/70 bg-background focus:border-primary focus:outline-none transition-colors"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase mb-1">
                    {lang === "ar" ? "رمز القسم (كود) *" : "Code *"}
                  </label>
                  <input
                    type="text"
                    required
                    value={newDept.code}
                    onChange={(e) => setNewDept({ ...newDept, code: e.target.value })}
                    placeholder="MKT"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-border/70 bg-background font-mono font-bold uppercase focus:border-primary focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase mb-1">
                    {lang === "ar" ? "المدير المسؤول" : "Department Manager"}
                  </label>
                  <select
                    value={newDept.managerId}
                    onChange={(e) => setNewDept({ ...newDept, managerId: e.target.value })}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-border/70 bg-background font-bold focus:border-primary focus:outline-none"
                  >
                    <option value="">{lang === "ar" ? "غير محدد" : "Unassigned"}</option>
                    {usersList.map((u) => (
                      <option key={u.id} value={u.id}>
                        {pick(u.name.ar, u.name.en)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-border/60">
                <button
                  type="button"
                  onClick={() => setShowAddDeptModal(false)}
                  className="px-4 py-2 rounded-lg border border-border bg-card text-xs font-bold hover:bg-secondary transition-colors"
                >
                  {lang === "ar" ? "إلغاء" : "Cancel"}
                </button>
                <button
                  type="submit"
                  className="px-6 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-bold uppercase shadow-sm hover:opacity-95 transition-all"
                >
                  {t("addDepartment")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL: ADD POSITION ================= */}
      {showAddPosModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-card rounded-2xl border border-border/80 shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="bg-primary text-primary-foreground p-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Briefcase className="w-5 h-5" />
                <h2 className="font-bold text-base">{t("addPosition")}</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowAddPosModal(false)}
                className="hover:opacity-80 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreatePos} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase mb-1">
                  {lang === "ar" ? "المسمى الوظيفي (عربي) *" : "Job Title (Arabic) *"}
                </label>
                <input
                  type="text"
                  required
                  value={newPos.titleAr}
                  onChange={(e) => setNewPos({ ...newPos, titleAr: e.target.value })}
                  placeholder="مثال: مسؤول مبيعات كبار العملاء"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-border/70 bg-background focus:border-primary focus:outline-none transition-colors"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase mb-1">
                  {lang === "ar" ? "المسمى الوظيفي (إنجليزي)" : "Job Title (English)"}
                </label>
                <input
                  type="text"
                  value={newPos.titleEn}
                  onChange={(e) => setNewPos({ ...newPos, titleEn: e.target.value })}
                  placeholder="e.g. Key Account Executive"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-border/70 bg-background focus:border-primary focus:outline-none transition-colors"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase mb-1">
                  {lang === "ar" ? "رمز المسمى الوظيفي (كود)" : "Position Code"}
                </label>
                <input
                  type="text"
                  value={newPos.code}
                  onChange={(e) => setNewPos({ ...newPos, code: e.target.value })}
                  placeholder="مثال: pos-sales-exec"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-border/70 bg-background font-mono focus:border-primary focus:outline-none transition-colors"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase mb-1">
                    {t("departments")}
                  </label>
                  <select
                    value={newPos.departmentId}
                    onChange={(e) => setNewPos({ ...newPos, departmentId: e.target.value })}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-border/70 bg-background font-bold focus:border-primary focus:outline-none"
                  >
                    {deptList.map((d) => (
                      <option key={d.id} value={d.id}>
                        {pick(d.name.ar, d.name.en)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase mb-1">
                    {t("level")}
                  </label>
                  <select
                    value={newPos.level}
                    onChange={(e) => setNewPos({ ...newPos, level: e.target.value as PositionItem["level"] })}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-border/70 bg-background font-bold focus:border-primary focus:outline-none"
                  >
                    <option value="c-level">C-Level (إدارة عليا)</option>
                    <option value="manager">Manager (مدير إدارة)</option>
                    <option value="specialist">Specialist (أخصائي)</option>
                    <option value="staff">Staff (فريق تنفيذ / كاشير)</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-border/60">
                <button
                  type="button"
                  onClick={() => setShowAddPosModal(false)}
                  className="px-4 py-2 rounded-lg border border-border bg-card text-xs font-bold hover:bg-secondary transition-colors"
                >
                  {lang === "ar" ? "إلغاء" : "Cancel"}
                </button>
                <button
                  type="submit"
                  className="px-6 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-bold uppercase shadow-sm hover:opacity-95 transition-all"
                >
                  {t("addPosition")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL: EDIT USER ================= */}
      {editingUser && (
        <UserFormModal
          mode="edit"
          user={editingUser}
          deptList={deptList}
          posList={posList}
          rolesList={rolesList}
          employees={employees}
          onClose={() => setEditingUser(null)}
          onSave={handleEditUserSubmit}
        />
      )}

      {/* ================= MODAL: EDIT DEPARTMENT ================= */}
      {editingDept && (
        <EditDeptModal
          dept={editingDept}
          usersList={usersList}
          onClose={() => setEditingDept(null)}
          onSave={handleEditDeptSubmit}
        />
      )}

      {/* ================= MODAL: EDIT POSITION ================= */}
      {editingPos && (
        <EditPosModal
          pos={editingPos}
          deptList={deptList}
          onClose={() => setEditingPos(null)}
          onSave={handleEditPosSubmit}
        />
      )}

      {/* ================= MODAL: ADD ROLE ================= */}
      {showAddRoleModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-card rounded-2xl border border-border/80 shadow-2xl w-full max-w-5xl max-h-[90vh] overflow-y-auto">
            <div className="bg-primary text-primary-foreground p-4 flex items-center justify-between sticky top-0 z-10">
              <div className="flex items-center gap-2">
                <Shield className="w-5 h-5" />
                <h2 className="font-bold text-base">{t("addRole")}</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowAddRoleModal(false)}
                className="hover:opacity-80 p-1 text-primary-foreground"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateRole} className="p-4 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase mb-1">
                    {lang === "ar" ? "رمز الدور الإنجليزي (كود / Key) *" : "Role Key (slug) *"}
                  </label>
                  <input
                    type="text"
                    required
                    value={newRole.key}
                    onChange={(e) => setNewRole({ ...newRole, key: e.target.value })}
                    placeholder="e.g. supervisor, team_leader"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-border/70 bg-background font-mono focus:border-primary focus:outline-none transition-colors"
                  />
                  <span className="text-[10px] text-muted-foreground block mt-1">
                    {lang === "ar" ? "يستخدم كرمز تعريف بالنظام (حروف وأرقام و _)" : "Used as an identifier in system"}
                  </span>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase mb-1">
                    {lang === "ar" ? "اسم الدور (عربي) *" : "Role Name (Arabic) *"}
                  </label>
                  <input
                    type="text"
                    required
                    value={newRole.nameAr}
                    onChange={(e) => setNewRole({ ...newRole, nameAr: e.target.value })}
                    placeholder="مثال: مشرف تشغيل وورديات"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-border/70 bg-background focus:border-primary focus:outline-none transition-colors"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase mb-1">
                  {lang === "ar" ? "اسم الدور (إنجليزي)" : "Role Name (English)"}
                </label>
                <input
                  type="text"
                  value={newRole.nameEn}
                  onChange={(e) => setNewRole({ ...newRole, nameEn: e.target.value })}
                  placeholder="e.g. Operations Shift Supervisor"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-border/70 bg-background focus:border-primary focus:outline-none transition-colors"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase mb-1">
                    {lang === "ar" ? "الوصف والمهام (عربي)" : "Description (Arabic)"}
                  </label>
                  <textarea
                    rows={2}
                    value={newRole.descriptionAr}
                    onChange={(e) => setNewRole({ ...newRole, descriptionAr: e.target.value })}
                    placeholder="موجز عن مسؤوليات هذا الدور..."
                    className="w-full px-3 py-2 text-xs rounded-lg border border-border/70 bg-background focus:border-primary focus:outline-none transition-colors resize-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase mb-1">
                    {lang === "ar" ? "الوصف والمهام (إنجليزي)" : "Description (English)"}
                  </label>
                  <textarea
                    rows={2}
                    value={newRole.descriptionEn}
                    onChange={(e) => setNewRole({ ...newRole, descriptionEn: e.target.value })}
                    placeholder="Summary of role responsibilities..."
                    className="w-full px-3 py-2 text-xs rounded-lg border border-border/70 bg-background focus:border-primary focus:outline-none transition-colors resize-none"
                  />
                </div>
              </div>

              {/* Allowed Pages Matrix */}
              <div className="border border-border/70 rounded-xl p-3 bg-muted/20">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold uppercase flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-primary" />
                    {t("allowedPages")} ({newRole.allowedPages.length}/{systemPages.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      if (newRole.allowedPages.length === systemPages.length) {
                        setNewRole({ ...newRole, allowedPages: [] });
                      } else {
                        setNewRole({ ...newRole, allowedPages: systemPages.map((p) => p.path) });
                      }
                    }}
                    className="text-[11px] font-bold text-primary hover:underline"
                  >
                    {newRole.allowedPages.length === systemPages.length
                      ? lang === "ar" ? "إلغاء تحديد الكل" : "Deselect All"
                      : lang === "ar" ? "تحديد الكل" : "Select All"}
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 p-1">
                  {systemPages.map((page) => {
                    const checked = newRole.allowedPages.includes(page.path);
                    return (
                      <button
                        type="button"
                        key={page.id}
                        onClick={() => {
                          setNewRole({
                            ...newRole,
                            allowedPages: checked
                              ? newRole.allowedPages.filter((p) => p !== page.path)
                              : [...newRole.allowedPages, page.path],
                          });
                        }}
                        className={`p-2 rounded-lg border text-start text-xs flex items-center justify-between transition-all ${
                          checked
                            ? "bg-primary/10 border-primary text-primary font-bold shadow-xs"
                            : "bg-card border-border/60 text-muted-foreground hover:bg-muted"
                        }`}
                      >
                        <span className="truncate">{pick(page.name.ar, page.name.en)}</span>
                        {checked && <Check className="w-3.5 h-3.5 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Allowed Actions Matrix */}
              <div className="border border-border/70 rounded-xl p-3 bg-muted/20">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold uppercase flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-accent" />
                    {t("allowedActions")} ({newRole.allowedActions.length}/{systemActions.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      if (newRole.allowedActions.length === systemActions.length) {
                        setNewRole({ ...newRole, allowedActions: [] });
                      } else {
                        setNewRole({ ...newRole, allowedActions: systemActions.map((a) => a.id) });
                      }
                    }}
                    className="text-[11px] font-bold text-primary hover:underline"
                  >
                    {newRole.allowedActions.length === systemActions.length
                      ? lang === "ar" ? "إلغاء تحديد الكل" : "Deselect All"
                      : lang === "ar" ? "تحديد الكل" : "Select All"}
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 p-1">
                  {systemActions.map((act) => {
                    const checked = newRole.allowedActions.includes(act.id);
                    return (
                      <button
                        type="button"
                        key={act.id}
                        onClick={() => {
                          setNewRole({
                            ...newRole,
                            allowedActions: checked
                              ? newRole.allowedActions.filter((a) => a !== act.id)
                              : [...newRole.allowedActions, act.id],
                          });
                        }}
                        className={`p-2 rounded-lg border text-start text-xs flex items-center justify-between transition-all ${
                          checked
                            ? "bg-accent/15 border-accent text-accent-foreground font-bold shadow-xs"
                            : "bg-card border-border/60 text-muted-foreground hover:bg-muted"
                        }`}
                      >
                        <div className="flex flex-col truncate">
                          <span className="truncate">{pick(act.name.ar, act.name.en)}</span>
                          <span className="font-mono text-[9px] text-muted-foreground">{act.id}</span>
                        </div>
                        {checked && <Check className="w-3.5 h-3.5 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-border/60">
                <button
                  type="button"
                  onClick={() => setShowAddRoleModal(false)}
                  className="px-4 py-2 rounded-lg border border-border bg-card text-xs font-bold hover:bg-secondary transition-colors"
                >
                  {lang === "ar" ? "إلغاء" : "Cancel"}
                </button>
                <button
                  type="submit"
                  className="px-6 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-bold uppercase shadow-sm hover:opacity-95 transition-all"
                >
                  {t("addRole")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL: EDIT ROLE ================= */}
      {editingRole && (
        <EditRoleModal
          role={editingRole}
          onClose={() => setEditingRole(null)}
          onSave={handleEditRoleSubmit}
        />
      )}

      {/* ================= DETAIL DRAWER / MODAL ================= */}
      {selectedUserForDetail && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-card rounded-2xl border border-border/80 shadow-2xl w-full max-w-2xl max-h-[85vh] overflow-y-auto">
            <div className="bg-primary text-primary-foreground p-4 flex items-center justify-between sticky top-0 z-10">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-5 h-5" />
                <div>
                  <h2 className="font-bold text-base">
                    {pick(selectedUserForDetail.name.ar, selectedUserForDetail.name.en)}
                  </h2>
                  <p className="text-xs opacity-90 font-mono">{selectedUserForDetail.email}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedUserForDetail(null)}
                className="hover:opacity-80 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-6">
              {/* Profile summary */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3 bg-secondary/50 rounded-xl border border-border/60 text-xs">
                <div>
                  <span className="text-muted-foreground block mb-0.5">{t("departments")}</span>
                  <span className="font-bold">
                    {pick(
                      deptList.find((d) => d.id === selectedUserForDetail.departmentId)?.name.ar || "—",
                      deptList.find((d) => d.id === selectedUserForDetail.departmentId)?.name.en || "—"
                    )}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground block mb-0.5">{t("positions")}</span>
                  <span className="font-bold">
                    {pick(
                      posList.find((p) => p.id === selectedUserForDetail.positionId)?.title.ar || "—",
                      posList.find((p) => p.id === selectedUserForDetail.positionId)?.title.en || "—"
                    )}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground block mb-0.5">{lang === "ar" ? "الفرع" : "Branch"}</span>
                  <span className="font-bold flex items-center gap-1 text-primary">
                    <MapPin className="w-3 h-3 shrink-0" />
                    <span className="truncate">
                      {selectedUserForDetail.branch || selectedUserForDetail.helpdeskBranch || (lang === "ar" ? "كافة الفروع / عام" : "All Branches")}
                    </span>
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground block mb-0.5">{lang === "ar" ? "آخر نشاط" : "Last Active"}</span>
                  <span className="font-bold">{selectedUserForDetail.lastActive}</span>
                </div>
              </div>

              {/* Sidebar Visibility Toggle */}
              <div className="rounded-xl border border-border/60 p-4 bg-secondary/30">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div
                      className={`w-9 h-9 rounded-lg border flex items-center justify-center ${
                        selectedUserForDetail.sidebarVisible
                          ? "bg-primary text-primary-foreground border-primary"
                          : "bg-muted text-muted-foreground border-border"
                      }`}
                    >
                      {selectedUserForDetail.sidebarVisible ? (
                        <PanelLeft className="w-4 h-4" />
                      ) : (
                        <PanelLeftClose className="w-4 h-4" />
                      )}
                    </div>
                    <div>
                      <h4 className="font-bold text-xs uppercase">
                        {lang === "ar" ? "إظهار الشريط الجانبي" : "Sidebar Visibility"}
                      </h4>
                      <p className="text-[11px] text-muted-foreground">
                        {selectedUserForDetail.sidebarVisible
                          ? lang === "ar" ? "القائمة الجانبية ظاهرة للمستخدم" : "Sidebar is shown for this user"
                          : lang === "ar" ? "القائمة الجانبية مخفية للمستخدم" : "Sidebar is hidden for this user"}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    dir="ltr"
                    onClick={toggleSelectedUserSidebar}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors ${
                      selectedUserForDetail.sidebarVisible
                        ? "bg-primary border-primary"
                        : "bg-muted border-border"
                    }`}
                    aria-pressed={selectedUserForDetail.sidebarVisible}
                  >
                    <span
                      className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                        selectedUserForDetail.sidebarVisible ? "translate-x-6" : "translate-x-1"
                      }`}
                    />
                  </button>
                </div>
              </div>

              {/* Permitted Pages */}
              <div>
                <h4 className="font-bold text-xs uppercase mb-2 flex items-center gap-1.5">
                  <Layers className="w-4 h-4 text-primary" />
                  {t("allowedPages")} ({selectedUserForDetail.allowedPages.length})
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {systemPages.map((page) => {
                    const isGranted = selectedUserForDetail.allowedPages.includes(page.path);
                    return (
                      <div
                        key={page.id}
                        className={`p-2.5 rounded-lg border text-xs flex items-center justify-between ${
                          isGranted ? "bg-emerald-500/10 font-bold border-emerald-500/30 text-emerald-800" : "opacity-40 line-through bg-muted border-border/50"
                        }`}
                      >
                        <span>{pick(page.name.ar, page.name.en)}</span>
                        {isGranted ? (
                          <Check className="w-3.5 h-3.5 text-emerald-700" />
                        ) : (
                          <X className="w-3.5 h-3.5 text-muted-foreground" />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Permitted Actions */}
              <div>
                <h4 className="font-bold text-xs uppercase mb-2 flex items-center gap-1.5">
                  <KeyRound className="w-4 h-4 text-accent" />
                  {t("allowedActions")} ({selectedUserForDetail.allowedActions.length})
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {systemActions.map((act) => {
                    const isGranted = selectedUserForDetail.allowedActions.includes(act.id);
                    return (
                      <div
                        key={act.id}
                        className={`p-2.5 rounded-lg border text-xs flex items-center justify-between ${
                          isGranted ? "bg-accent/15 font-bold border-accent/40" : "opacity-40 line-through bg-muted border-border/50"
                        }`}
                      >
                        <span>{pick(act.name.ar, act.name.en)}</span>
                        <span className="font-mono text-[10px] text-muted-foreground">{act.id}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end pt-3 border-t border-border/60">
                <button
                  type="button"
                  onClick={() => setSelectedUserForDetail(null)}
                  className="px-6 py-2 rounded-lg bg-primary text-primary-foreground font-bold text-xs uppercase shadow-sm hover:opacity-95"
                >
                  {lang === "ar" ? "إغلاق" : "Close"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= CONFIRM DELETE DIALOG ================= */}
      <ConfirmDeleteDialog
        open={!!deleteTarget}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title={lang === "ar" ? "تأكيد الحذف" : "Confirm delete"}
        message={
          lang === "ar"
            ? `سيتم حذف «${deleteTarget?.label ?? ""}» نهائياً.`
            : `"${deleteTarget?.label ?? ""}" will be permanently deleted.`
        }
        onConfirm={() => {
          if (deleteTarget) {
            if (deleteTarget.kind === "user") {
              deleteUser(deleteTarget.id);
              toast.success(lang === "ar" ? "تم حذف المستخدم بنجاح" : "User deleted successfully");
            }
            if (deleteTarget.kind === "dept") {
              deleteDepartment(deleteTarget.id);
              toast.success(lang === "ar" ? "تم حذف القسم بنجاح" : "Department deleted successfully");
            }
            if (deleteTarget.kind === "pos") {
              deletePosition(deleteTarget.id);
              toast.success(lang === "ar" ? "تم حذف المسمى الوظيفي بنجاح" : "Position deleted successfully");
            }
            if (deleteTarget.kind === "role") {
              deleteRole(deleteTarget.id);
              toast.success(lang === "ar" ? "تم حذف الدور بنجاح" : "Role deleted successfully");
            }
          }
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}

// =====================================================================
// UNIFIED USER FORM MODAL (ADD & EDIT)
// =====================================================================
interface UserFormModalProps {
  mode: "add" | "edit";
  user?: UserItem;
  deptList: DepartmentItem[];
  posList: PositionItem[];
  rolesList?: RoleItem[];
  employees?: any[];
  onClose: () => void;
  onSave: (formData: {
    name: { ar: string; en: string };
    email: string;
    departmentId: string;
    positionId: string;
    branch?: string | undefined;
    role: UserItem["role"];
    password?: string | undefined;
    erpPassword?: string | undefined;
    status: "active" | "inactive";
    sidebarVisible: boolean;
    allowedPages: string[];
    allowedActions: string[];
    employeeId?: string | undefined;
    employeeCode?: string | undefined;
    helpdeskScope?: "branch_only" | "own_created_only" | "assigned_to_me_only" | "all_tickets" | undefined;
    helpdeskBranch?: string | undefined;
  }) => void;
}

const HELPDESK_PERMISSIONS: { id: string; labelAr: string; labelEn: string; descAr: string; descEn: string }[] = [
  { id: "helpdesk.create", labelAr: "إنشاء (Create)", labelEn: "Create", descAr: "إنشاء وتسجيل تذاكر جديدة", descEn: "Submit & register new tickets" },
  { id: "helpdesk.view", labelAr: "استعراض (View)", labelEn: "View", descAr: "عرض واستعراض تذاكر الدعم الفني", descEn: "Browse & inspect support tickets" },
  { id: "helpdesk.edit", labelAr: "تعديل (Edit)", labelEn: "Edit", descAr: "تعديل تفاصيل وأولويات التذاكر", descEn: "Modify details & ticket priorities" },
  { id: "helpdesk.delete", labelAr: "حذف (Delete)", labelEn: "Delete", descAr: "حذف التذاكر من النظام", descEn: "Remove tickets permanently" },
  { id: "helpdesk.reply", labelAr: "رد ومحادثة (Reply)", labelEn: "Reply", descAr: "إرسال ردود ومراسلة المستفيدين", descEn: "Post replies and interact with clients" },
  { id: "helpdesk.attachments", labelAr: "مرفقات (Attachments)", labelEn: "Attachments", descAr: "رفع وإدارة ملفات ومستندات التذاكر", descEn: "Upload & manage ticket attachments" },
  { id: "helpdesk.assign", labelAr: "إسناد (Assign)", labelEn: "Assign", descAr: "إسناد التذاكر للفنيين أو النفس", descEn: "Assign tickets to technicians or self" },
  { id: "helpdesk.resolve", labelAr: "حل التذكرة (Resolve)", labelEn: "Resolve", descAr: "تحديد حالة التذكرة كمحلولة", descEn: "Mark ticket as resolved" },
  { id: "helpdesk.close", labelAr: "إغلاق نهائي (Close)", labelEn: "Close", descAr: "إغلاق التذكرة نهائياً في النظام", descEn: "Formally close ticket in system" },
  { id: "helpdesk.report", labelAr: "تقارير (Report)", labelEn: "Report", descAr: "استخراج وتصدير تقارير الدعم الفني", descEn: "Export reports & support analytics" },
];

function UserFormModal({
  mode,
  user,
  deptList,
  posList,
  rolesList,
  employees,
  onClose,
  onSave,
}: UserFormModalProps) {
  const { lang, t, pick } = useI18n();

  const isEdit = mode === "edit";

  const initialPassword =
    user?.erpPassword ||
    (user?.email ? getProvisionedAccount(user.email)?.passwordPlain : undefined) ||
    "Wazeer@2026#";

  const [activeTab, setActiveTab] = useState<"profile" | "pages" | "actions" | "settings">("profile");
  const [showPassword, setShowPassword] = useState(false);
  const [copiedPassword, setCopiedPassword] = useState(false);
  const [pageSearch, setPageSearch] = useState("");
  const [actionSearch, setActionSearch] = useState("");
  const [actionCategory, setActionCategory] = useState("all");

  const [branchesList, setBranchesList] = useState<{ id: string; nameAr: string; nameEn: string; code: string }[]>([]);

  useEffect(() => {
    let isMounted = true;
    supabase
      .from("branches")
      .select("id, name_ar, name_en, code")
      .order("name_ar")
      .then(({ data, error }) => {
        if (!error && data && data.length > 0) {
          if (isMounted) {
            setBranchesList(
              data.map((b: any) => ({
                id: b.id,
                nameAr: b.name_ar,
                nameEn: b.name_en || b.name_ar,
                code: b.code || "",
              }))
            );
          }
        } else {
          if (isMounted) {
            setBranchesList([
              { id: "br-main", nameAr: "الفرع الرئيسي - الرياض", nameEn: "Main Branch - Riyadh", code: "RUH-01" },
              { id: "br-jeddah", nameAr: "فرع جدة - طريق الملك", nameEn: "Jeddah Branch - King Rd", code: "JED-01" },
              { id: "br-dammam", nameAr: "فرع الدمام - الكورنيش", nameEn: "Dammam Branch - Corniche", code: "DMM-01" },
              { id: "br-khobar", nameAr: "فرع الخبر", nameEn: "Khobar Branch", code: "KHB-01" },
            ]);
          }
        }
      });
    return () => {
      isMounted = false;
    };
  }, []);

  const [selectedLinkedEmployeeId, setSelectedLinkedEmployeeId] = useState<string>(
    user?.employeeId ||
      employees?.find(
        (e: any) =>
          (user && e.userId === user.id) ||
          (user && e.email && e.email.toLowerCase() === user.email.toLowerCase())
      )?.id ||
      ""
  );

  const [formData, setFormData] = useState({
    nameAr: user?.name.ar || "",
    nameEn: user?.name.en || "",
    email: user?.email || "",
    departmentId: user?.departmentId || (deptList[0]?.id ?? "dept-it"),
    positionId: user?.positionId || (posList[0]?.id ?? "pos-it-1"),
    branch: user?.branch || user?.helpdeskBranch || "",
    role: user?.role || ("user" as UserItem["role"]),
    password: initialPassword,
    status: user?.status || ("active" as "active" | "inactive"),
    sidebarVisible: user?.sidebarVisible ?? true,
    allowedPages: user ? [...user.allowedPages] : ["/dashboard"],
    allowedActions: user ? [...user.allowedActions] : [],
    employeeCode: user?.employeeCode || "",
    helpdeskScope: (user?.helpdeskScope || "assigned_to_me_only") as
      | "branch_only"
      | "own_created_only"
      | "assigned_to_me_only"
      | "all_tickets",
    helpdeskBranch: user?.helpdeskBranch || user?.branch || "",
  });

  // Calculate password strength (0 to 4)
  const passwordStrength = useMemo(() => {
    const pwd = formData.password || "";
    let score = 0;
    if (pwd.length >= 6) score++;
    if (pwd.length >= 8) score++;
    if (/[A-Z]/.test(pwd) && /[a-z]/.test(pwd)) score++;
    if (/[0-9]/.test(pwd) && /[^A-Za-z0-9]/.test(pwd)) score++;
    return score;
  }, [formData.password]);

  // Handle employee link selection
  const handleSelectEmployeeForUser = (empId: string) => {
    setSelectedLinkedEmployeeId(empId);
    if (!empId) {
      setFormData((prev) => ({ ...prev, employeeCode: "" }));
      return;
    }
    const emp = employees?.find((e: any) => e.id === empId);
    if (!emp) return;

    const matchedDept = deptList.find(
      (d) =>
        d.id === emp.departmentId ||
        d.name.ar === emp.departmentName?.ar ||
        d.name.en === emp.departmentName?.en
    );
    const matchedPos = posList.find(
      (p) =>
        p.id === emp.positionId ||
        p.title.ar === emp.positionName?.ar ||
        p.title.en === emp.positionName?.en
    );

    let suggestedRole: UserItem["role"] = formData.role;
    const posTitle = ((emp.positionName?.ar || "") + " " + (emp.positionName?.en || "")).toLowerCase();
    if (posTitle.includes("مدير عام") || posTitle.includes("owner") || posTitle.includes("gm")) {
      suggestedRole = "admin";
    } else if (posTitle.includes("موارد") || posTitle.includes("hr")) {
      suggestedRole = "hr";
    } else if (posTitle.includes("محاسب") || posTitle.includes("accountant") || posTitle.includes("مالي")) {
      suggestedRole = "accountant";
    } else if (posTitle.includes("مشتريات") || posTitle.includes("purchase")) {
      suggestedRole = "purchase";
    } else if (posTitle.includes("فرع") || posTitle.includes("branch")) {
      suggestedRole = "branch_manager";
    } else if (posTitle.includes("دعم") || posTitle.includes("helpdesk")) {
      suggestedRole = "helpdesk";
    } else if (posTitle.includes("تقني") || posTitle.includes("cto") || posTitle.includes("مبرمج")) {
      suggestedRole = "cto";
    }

    const matchedBranch = branchesList.find(
      (b) =>
        b.id === emp.branchId ||
        b.nameAr === emp.branchName?.ar ||
        b.nameEn === emp.branchName?.en ||
        b.nameAr === emp.branch
    );

    setFormData((prev) => ({
      ...prev,
      nameAr: emp.name?.ar || emp.name || prev.nameAr,
      nameEn: emp.name?.en || emp.nameAr || prev.nameEn,
      email: emp.email || prev.email,
      departmentId: matchedDept ? matchedDept.id : prev.departmentId,
      positionId: matchedPos ? matchedPos.id : prev.positionId,
      branch: matchedBranch ? matchedBranch.nameAr : (emp.branchName?.ar || emp.branch || prev.branch),
      role: suggestedRole,
      employeeCode: emp.employeeCode || emp.code || prev.employeeCode,
    }));

    toast.info(
      lang === "ar"
        ? `تم جلب بيانات الموظف: ${emp.name?.ar || emp.name || ""}`
        : `Fetched employee details: ${emp.name?.en || emp.name || ""}`
    );
  };

  // Generate random password
  const generateRandomPassword = () => {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%&*";
    let pwd = "";
    for (let i = 0; i < 12; i++) {
      pwd += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setFormData((prev) => ({ ...prev, password: pwd }));
    toast.success(lang === "ar" ? "تم توليد كلمة مرور عشوائية قوية" : "Strong random password generated");
  };

  // Copy password to clipboard
  const copyPassword = () => {
    if (!formData.password) return;
    navigator.clipboard.writeText(formData.password);
    setCopiedPassword(true);
    toast.success(lang === "ar" ? "تم نسخ كلمة المرور إلى الحافظة" : "Password copied to clipboard");
    setTimeout(() => setCopiedPassword(false), 2000);
  };

  // Apply default pages & actions dynamically from rolesList (with legacy fallback)
  const applyRoleDefaults = (role: UserItem["role"]) => {
    const matchedRole = (rolesList || []).find((r) => r.key === role);
    if (matchedRole) {
      const resolvedPages = matchedRole.allowedPages?.includes("*")
        ? systemPages.map((p) => p.path)
        : [...(matchedRole.allowedPages || [])];
      const resolvedActions = matchedRole.allowedActions?.includes("*")
        ? systemActions.map((a) => a.id)
        : [...(matchedRole.allowedActions || [])];
      setFormData((prev) => ({
        ...prev,
        role,
        allowedPages: resolvedPages,
        allowedActions: resolvedActions,
      }));
      toast.success(
        lang === "ar"
          ? `تم تطبيق صلاحيات دور "${matchedRole.name.ar || matchedRole.key}" (${resolvedPages.length} صفحة · ${resolvedActions.length} عملية)`
          : `Applied permissions for "${matchedRole.name.en || matchedRole.key}" (${resolvedPages.length} pages · ${resolvedActions.length} actions)`
      );
      return;
    }

    if (role === "admin") {
      setFormData((prev) => ({
        ...prev,
        allowedPages: systemPages.map((p) => p.path),
        allowedActions: systemActions.map((a) => a.id),
      }));
    } else if (role === "hr") {
      setFormData((prev) => ({
        ...prev,
        allowedPages: ["/dashboard", "/hr", "/attendance", "/payroll", "/tasks"],
      }));
    } else if (role === "accountant") {
      setFormData((prev) => ({
        ...prev,
        allowedPages: ["/dashboard", "/accounting", "/sales", "/purchases", "/inventory", "/reports"],
      }));
    } else if (role === "production_manager") {
      setFormData((prev) => ({
        ...prev,
        allowedPages: ["/", "/manufacturing", "/inventory", "/dispatch", "/reports", "/todo"],
        allowedActions: ["stock.adjust", "stock.transfer", "reports.export"],
      }));
    } else if (role === "kitchen_supervisor" || role === "chef") {
      setFormData((prev) => ({
        ...prev,
        allowedPages: ["/", "/manufacturing", "/inventory", "/todo"],
        allowedActions: ["stock.adjust"],
      }));
    } else if (role === "branch_manager") {
      setFormData((prev) => ({
        ...prev,
        allowedPages: ["/", "/branch-manager", "/branch-sales", "/pos", "/sales", "/inventory"],
      }));
    } else if (role === "purchase") {
      setFormData((prev) => ({
        ...prev,
        allowedPages: ["/dashboard", "/purchases", "/inventory", "/vendors"],
      }));
    } else if (role === "helpdesk") {
      setFormData((prev) => ({
        ...prev,
        allowedPages: ["/dashboard", "/helpdesk", "/tasks", "/support"],
      }));
    } else {
      setFormData((prev) => ({
        ...prev,
        allowedPages: ["/dashboard", "/tasks", "/attendance"],
      }));
    }
    toast.success(lang === "ar" ? "تم تطبيق الصلاحيات الافتراضية للدور" : "Applied role default permissions");
  };

  // Filtered pages for search
  const filteredPages = useMemo(() => {
    const q = pageSearch.trim().toLowerCase();
    if (!q) return systemPages;
    return systemPages.filter(
      (p) =>
        p.name.ar.toLowerCase().includes(q) ||
        p.name.en.toLowerCase().includes(q) ||
        p.path.toLowerCase().includes(q)
    );
  }, [pageSearch]);

  // Action categories
  const actionCategories = useMemo(() => {
    const cats = Array.from(new Set(systemActions.map((a) => a.category)));
    return cats.sort();
  }, []);

  // Filtered actions
  const filteredActions = useMemo(() => {
    const q = actionSearch.trim().toLowerCase();
    return systemActions.filter((a) => {
      const matchCat = actionCategory === "all" || a.category === actionCategory;
      const matchQ =
        !q ||
        a.name.ar.toLowerCase().includes(q) ||
        a.name.en.toLowerCase().includes(q) ||
        a.id.toLowerCase().includes(q);
      return matchCat && matchQ;
    });
  }, [actionCategory, actionSearch]);

  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    setSaveError(null);
    if (!formData.nameAr.trim() && !formData.nameEn.trim()) {
      toast.error(lang === "ar" ? "يرجى إدخال اسم المستخدم" : "Please enter user name");
      setActiveTab("profile");
      return;
    }
    if (!formData.email.trim()) {
      toast.error(lang === "ar" ? "يرجى إدخال البريد الإلكتروني" : "Please enter email");
      setActiveTab("profile");
      return;
    }

    const effectiveHelpdeskBranch = formData.helpdeskBranch.trim() || formData.branch.trim();
    if (formData.allowedPages.includes("/helpdesk")) {
      if (formData.helpdeskScope === "branch_only" && !effectiveHelpdeskBranch) {
        toast.error(
          lang === "ar"
            ? "يرجى تحديد الفرع المصرّح به لقسم الدعم الفني (نطاق الفرع فقط يتطلب اختيار فرع)"
            : "Please select an authorized branch for the Help Desk (Branch Only scope requires selecting a branch)"
        );
        setActiveTab("pages");
        return;
      }
    }

    setIsSaving(true);
    try {
      await onSave({
        name: {
          ar: formData.nameAr.trim() || formData.nameEn.trim(),
          en: formData.nameEn.trim() || formData.nameAr.trim(),
        },
        email: formData.email.trim(),
        departmentId: formData.departmentId,
        positionId: formData.positionId,
        branch: formData.branch.trim() || undefined,
        role: formData.role,
        password: formData.password?.trim() || undefined,
        erpPassword: formData.password?.trim() || undefined,
        status: formData.status,
        sidebarVisible: formData.sidebarVisible,
        allowedPages: formData.allowedPages,
        allowedActions: formData.allowedActions,
        employeeId: selectedLinkedEmployeeId || undefined,
        employeeCode: formData.employeeCode || undefined,
        helpdeskScope: formData.allowedPages.includes("/helpdesk") ? formData.helpdeskScope : undefined,
        helpdeskBranch:
          formData.allowedPages.includes("/helpdesk") && formData.helpdeskScope === "branch_only"
            ? effectiveHelpdeskBranch
            : undefined,
      });
    } catch (err: any) {
      setSaveError(err?.message || (lang === "ar" ? "تعذر حفظ التعديلات" : "Failed to save changes"));
    } finally {
      setIsSaving(false);
    }
  };

  const tabs = [
    {
      id: "profile" as const,
      labelAr: "الملف التعريفي والحساب",
      labelEn: "Profile & Credentials",
      icon: User,
    },
    {
      id: "pages" as const,
      labelAr: "صلاحيات الصفحات",
      labelEn: "Page Permissions",
      icon: Layers,
      count: formData.allowedPages.length,
    },
    {
      id: "actions" as const,
      labelAr: "صلاحيات العمليات",
      labelEn: "Action Permissions",
      icon: ShieldCheck,
      count: formData.allowedActions.length,
    },
    {
      id: "settings" as const,
      labelAr: "الواجهة والنظام",
      labelEn: "Interface & System",
      icon: SlidersHorizontal,
    },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 overflow-y-auto animate-in fade-in duration-200">
      <div className="bg-card text-card-foreground rounded-2xl border border-border/70 shadow-2xl w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden my-auto">
        {/* Header */}
        <div className="px-6 py-4 border-b border-border/60 bg-gradient-to-r from-card via-secondary/30 to-card flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary border border-primary/20 flex items-center justify-center shadow-sm">
              {isEdit ? <User className="w-5 h-5" /> : <UserPlus className="w-5 h-5" />}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-bold text-base text-foreground">
                  {isEdit
                    ? lang === "ar"
                      ? `تعديل المستخدم: ${pick(formData.nameAr, formData.nameEn) || formData.email}`
                      : `Edit User: ${pick(formData.nameEn, formData.nameAr) || formData.email}`
                    : lang === "ar"
                    ? "إضافة مستخدم جديد للنظام"
                    : "Add New System User"}
                </h2>
                {isEdit && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary/15 text-primary border border-primary/20">
                    {formData.role.toUpperCase()}
                  </span>
                )}
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                {isEdit
                  ? lang === "ar"
                    ? "تحديث بيانات الحساب وتعيين كلمة المرور وضبط الصلاحيات"
                    : "Update account credentials, set ERP password, and configure permissions"
                  : lang === "ar"
                  ? "إنشاء حساب موظف جديد وضبط الوصول وتعيين كلمة المرور"
                  : "Create an employee account, configure access, and set ERP password"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg border border-border/80 flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="px-6 pt-3 pb-2 border-b border-border/50 bg-secondary/20 flex items-center gap-2 overflow-x-auto shrink-0 scrollbar-none">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
                  isActive
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "bg-card text-muted-foreground hover:text-foreground hover:bg-secondary/70 border border-border/60"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{lang === "ar" ? tab.labelAr : tab.labelEn}</span>
                {typeof tab.count === "number" && (
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                      isActive ? "bg-white/25 text-white" : "bg-primary/10 text-primary"
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 flex flex-col overflow-hidden">
          {saveError && (
            <div className="mx-6 mt-3 rounded-lg border border-destructive/40 bg-destructive/10 px-3.5 py-2 text-xs font-semibold text-destructive">
              {saveError}
            </div>
          )}
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {/* ================= TAB 1: PROFILE & CREDENTIALS ================= */}
            {activeTab === "profile" && (
              <div className="space-y-5 animate-in fade-in-50 duration-200">
                {/* HR Link Card */}
                {employees && employees.length > 0 && (
                  <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-sm">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                        <Users className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-foreground">
                          {lang === "ar"
                            ? "ربط بسجل موظف في الموارد البشرية (اختياري)"
                            : "Link with HR Employee Record (Optional)"}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          {lang === "ar"
                            ? "يقوم بتعبئة الاسم والقسم والمنصب وتحديث حساب الموظف تلقائياً"
                            : "Auto-fills name, department, position, and keeps employee record in sync"}
                        </div>
                      </div>
                    </div>
                    <div className="w-full sm:w-64 shrink-0">
                      <select
                        value={selectedLinkedEmployeeId}
                        onChange={(e) => handleSelectEmployeeForUser(e.target.value)}
                        className="w-full text-xs rounded-lg border border-primary/30 bg-card px-3 py-2 text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 shadow-sm"
                      >
                        <option value="">{lang === "ar" ? "-- بدون ربط --" : "-- Not Linked --"}</option>
                        {employees.map((emp: any) => (
                          <option key={emp.id} value={emp.id}>
                            {pick(emp.name?.ar, emp.name?.en) || emp.name} (
                            {emp.employeeCode || emp.code || "HR"})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}

                {/* Basic Info Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-foreground mb-1.5 flex items-center gap-1.5">
                      <User className="w-3.5 h-3.5 text-primary" />
                      <span>{t("fullNameAr")}</span>
                      <span className="text-destructive">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.nameAr}
                      onChange={(e) => setFormData({ ...formData, nameAr: e.target.value })}
                      placeholder={lang === "ar" ? "مثال: م. أحمد فايزان" : "e.g. Eng. Ahmad Faizan"}
                      className="w-full text-xs rounded-xl border border-border/80 bg-background px-3.5 py-2.5 text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-all shadow-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-foreground mb-1.5 flex items-center gap-1.5">
                      <User className="w-3.5 h-3.5 text-muted-foreground" />
                      <span>{t("fullNameEn")}</span>
                    </label>
                    <input
                      type="text"
                      value={formData.nameEn}
                      onChange={(e) => setFormData({ ...formData, nameEn: e.target.value })}
                      placeholder="e.g. Ahmad Faizan"
                      className="w-full text-xs rounded-xl border border-border/80 bg-background px-3.5 py-2.5 text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-all shadow-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-foreground mb-1.5 flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5 text-primary" />
                      <span>{t("email")}</span>
                      <span className="text-destructive">*</span>
                    </label>
                    <input
                      type="email"
                      required
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      placeholder="user@wazeer.com"
                      className="w-full text-xs rounded-xl border border-border/80 bg-background px-3.5 py-2.5 text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-all shadow-sm font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-foreground mb-1.5 flex items-center gap-1.5">
                      <Shield className="w-3.5 h-3.5 text-primary" />
                      <span>{lang === "ar" ? "الدور الوظيفي في النظام" : "System Role"}</span>
                    </label>
                    <div className="flex gap-2">
                      <SearchableSelect
                        className="flex-1 min-w-0"
                        value={formData.role}
                        onChange={(val) => {
                          const newRole = val as UserItem["role"];
                          setFormData((prev) => ({ ...prev, role: newRole }));
                          applyRoleDefaults(newRole);
                        }}
                        searchPlaceholder={lang === "ar" ? "ابحث عن الدور..." : "Search role..."}
                        emptyText={lang === "ar" ? "لا توجد نتائج" : "No matching roles"}
                        options={[
                          ...(rolesList && rolesList.length > 0
                            ? rolesList.map((r) => ({
                                value: r.key,
                                label: formatRoleLabelByLang(r.name, lang),
                                searchText: `${r.name.ar} ${r.name.en} ${r.key}`,
                              }))
                            : AVAILABLE_ROLES.map((r) => ({
                                value: r.value,
                                label: lang === "ar" ? r.ar : r.en,
                                searchText: `${r.ar} ${r.en} ${r.value}`,
                              }))),
                          ...(rolesList &&
                          rolesList.length > 0 &&
                          formData.role &&
                          !rolesList.some((r) => r.key === formData.role)
                            ? [{ value: formData.role, label: formData.role }]
                            : []),
                        ]}
                      />
                      <button
                        type="button"
                        onClick={() => applyRoleDefaults(formData.role)}
                        title={lang === "ar" ? "تطبيق الصلاحيات الافتراضية لهذا الدور" : "Apply role defaults"}
                        className="px-3 py-2 rounded-xl border border-primary/30 bg-primary/10 text-primary text-xs font-bold hover:bg-primary/20 transition-all flex items-center gap-1.5 shrink-0"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">
                          {lang === "ar" ? "صلاحيات الدور" : "Role Defaults"}
                        </span>
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-foreground mb-1.5 flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-primary" />
                      <span>{lang === "ar" ? "الإدارة / القسم" : "Department"}</span>
                    </label>
                    <SearchableSelect
                      value={formData.departmentId}
                      onChange={(val) => setFormData({ ...formData, departmentId: val })}
                      searchPlaceholder={lang === "ar" ? "ابحث عن الإدارة..." : "Search department..."}
                      emptyText={lang === "ar" ? "لا توجد نتائج" : "No matching departments"}
                      options={deptList.map((d) => ({
                        value: d.id,
                        label: pick(d.name.ar, d.name.en),
                        searchText: `${d.name.ar} ${d.name.en} ${d.code}`,
                      }))}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-foreground mb-1.5 flex items-center gap-1.5">
                      <Briefcase className="w-3.5 h-3.5 text-primary" />
                      <span>{lang === "ar" ? "المسمى الوظيفي" : "Position"}</span>
                    </label>
                    <SearchableSelect
                      value={formData.positionId}
                      onChange={(val) => setFormData({ ...formData, positionId: val })}
                      searchPlaceholder={lang === "ar" ? "ابحث عن المسمى الوظيفي..." : "Search position..."}
                      emptyText={lang === "ar" ? "لا توجد نتائج" : "No matching positions"}
                      options={posList.map((p) => ({
                        value: p.id,
                        label: pick(p.title.ar, p.title.en),
                        searchText: `${p.title.ar} ${p.title.en}`,
                      }))}
                    />
                  </div>

                  {/* Branch Selection */}
                  <div className="md:col-span-2">
                    <label className="block text-xs font-bold text-foreground mb-1.5 flex items-center justify-between">
                      <span className="flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-primary" />
                        <span>{lang === "ar" ? "الفرع التابع له" : "Assigned Branch"}</span>
                      </span>
                      <span className="text-[11px] text-muted-foreground font-normal">
                        {lang === "ar"
                          ? "(اختياري — تحديد مقر عمل الموظف ونطاق عملياته)"
                          : "(Optional — Primary work location & operational scope)"}
                      </span>
                    </label>
                    <SearchableSelect
                      value={formData.branch}
                      onChange={(val) => {
                        setFormData((prev) => ({
                          ...prev,
                          branch: val,
                          helpdeskBranch: !prev.helpdeskBranch || prev.helpdeskBranch === prev.branch ? val : prev.helpdeskBranch,
                        }));
                      }}
                      searchPlaceholder={lang === "ar" ? "ابحث عن الفرع..." : "Search branch..."}
                      emptyText={lang === "ar" ? "لا توجد فروع مطابقة" : "No matching branches"}
                      options={[
                        {
                          value: "",
                          label:
                            lang === "ar"
                              ? "-- عام / كافة الفروع / الإدارة المركزية --"
                              : "-- General / All Branches / Headquarters --",
                        },
                        ...branchesList.map((b) => ({
                          value: b.nameAr,
                          label: pick(b.nameAr, b.nameEn),
                          searchText: `${b.nameAr} ${b.nameEn} ${b.code || ""}`,
                        })),
                      ]}
                    />
                  </div>
                </div>

                {/* Password & Security Card */}
                <div className="rounded-2xl border border-primary/25 bg-gradient-to-br from-primary/5 via-card to-background p-4 sm:p-5 shadow-sm space-y-3.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-primary/15 text-primary border border-primary/30 flex items-center justify-center">
                        <KeyRound className="w-4 h-4" />
                      </div>
                      <div>
                        <h3 className="text-xs font-bold text-foreground">
                          {lang === "ar" ? "تعيين كلمة مرور الحساب (ERP Access)" : "Account Password (ERP Access)"}
                        </h3>
                        <p className="text-[11px] text-muted-foreground">
                          {lang === "ar"
                            ? "تُستخدم لتسجيل دخول الموظف إلى النظام فور الحفظ"
                            : "Used for employee system login immediately upon saving"}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={generateRandomPassword}
                        className="px-2.5 py-1.5 rounded-lg border border-primary/30 bg-primary/10 text-primary text-[11px] font-bold hover:bg-primary/20 transition-all flex items-center gap-1.5 shadow-sm"
                      >
                        <Sparkles className="w-3 h-3" />
                        <span>{lang === "ar" ? "توليد كلمة عشوائية" : "Generate"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={copyPassword}
                        className="px-2.5 py-1.5 rounded-lg border border-border bg-card text-foreground text-[11px] font-bold hover:bg-secondary transition-all flex items-center gap-1.5 shadow-sm"
                      >
                        {copiedPassword ? (
                          <>
                            <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                            <span className="text-emerald-600 dark:text-emerald-400">
                              {lang === "ar" ? "تم النسخ" : "Copied"}
                            </span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>{lang === "ar" ? "نسخ" : "Copy"}</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="relative">
                    <input
                      type={showPassword ? "text" : "password"}
                      value={formData.password}
                      onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                      placeholder="Wazeer@2026#"
                      className="w-full text-xs font-mono rounded-xl border border-border/80 bg-card px-3.5 py-2.5 pe-10 text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary shadow-sm tracking-wider"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute end-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors p-1"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>

                  {/* Password Strength Indicator */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-muted-foreground">
                        {lang === "ar" ? "قوة كلمة المرور:" : "Password strength:"}
                      </span>
                      <span
                        className={`font-bold ${
                          passwordStrength <= 1
                            ? "text-rose-500"
                            : passwordStrength === 2
                            ? "text-amber-500"
                            : passwordStrength === 3
                            ? "text-blue-500"
                            : "text-emerald-500"
                        }`}
                      >
                        {passwordStrength <= 1
                          ? lang === "ar"
                            ? "ضعيفة"
                            : "Weak"
                          : passwordStrength === 2
                          ? lang === "ar"
                            ? "مقبولة"
                            : "Fair"
                          : passwordStrength === 3
                          ? lang === "ar"
                            ? "جيدة"
                            : "Good"
                          : lang === "ar"
                          ? "قوية جداً"
                          : "Very Strong"}
                      </span>
                    </div>
                    <div className="grid grid-cols-4 gap-1.5 h-1.5">
                      {[1, 2, 3, 4].map((step) => (
                        <div
                          key={step}
                          className={`rounded-full transition-all ${
                            passwordStrength >= step
                              ? step <= 1
                                ? "bg-rose-500"
                                : step === 2
                                ? "bg-amber-500"
                                : step === 3
                                ? "bg-blue-500"
                                : "bg-emerald-500"
                              : "bg-border/60"
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ================= TAB 2: ALLOWED PAGES ================= */}
            {activeTab === "pages" && (
              <div className="space-y-4 animate-in fade-in-50 duration-200">
                {/* Search & Actions Bar */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-3 rounded-xl border border-border/70 bg-secondary/30">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-muted-foreground absolute start-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={pageSearch}
                      onChange={(e) => setPageSearch(e.target.value)}
                      placeholder={lang === "ar" ? "بحث في الصفحات والواجهات..." : "Search pages & routes..."}
                      className="w-full text-xs rounded-lg border border-border/80 bg-background ps-9 pe-3 py-2 text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-primary/30"
                    />
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setFormData((prev) => ({
                          ...prev,
                          allowedPages: systemPages.map((p) => p.path),
                        }))
                      }
                      className="px-2.5 py-1.5 rounded-lg border border-border bg-card hover:bg-secondary text-[11px] font-bold text-foreground transition-all"
                    >
                      {lang === "ar" ? "تحديد الكل" : "Select All"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormData((prev) => ({ ...prev, allowedPages: [] }))}
                      className="px-2.5 py-1.5 rounded-lg border border-border bg-card hover:bg-secondary text-[11px] font-bold text-foreground transition-all"
                    >
                      {lang === "ar" ? "إلغاء الكل" : "Deselect All"}
                    </button>
                    <button
                      type="button"
                      onClick={() => applyRoleDefaults(formData.role)}
                      className="px-2.5 py-1.5 rounded-lg border border-primary/30 bg-primary/10 hover:bg-primary/20 text-primary text-[11px] font-bold transition-all flex items-center gap-1"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>{lang === "ar" ? "استعادة الافتراضي" : "Role Defaults"}</span>
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs text-muted-foreground px-1">
                  <span>
                    {lang === "ar"
                      ? `${formData.allowedPages.length} من أصل ${systemPages.length} صفحة مفعّلة`
                      : `${formData.allowedPages.length} of ${systemPages.length} pages enabled`}
                  </span>
                  {pageSearch && (
                    <span>
                      {lang === "ar"
                        ? `نتائج البحث: ${filteredPages.length}`
                        : `Found: ${filteredPages.length}`}
                    </span>
                  )}
                </div>

                {/* Pages Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5 p-1">
                  {filteredPages.map((page) => {
                    const isAllowed = formData.allowedPages.includes(page.path);
                    return (
                      <button
                        key={page.id}
                        type="button"
                        onClick={() => {
                          setFormData((prev) => ({
                            ...prev,
                            allowedPages: isAllowed
                              ? prev.allowedPages.filter((p) => p !== page.path)
                              : [...prev.allowedPages, page.path],
                          }));
                        }}
                        className={`flex items-center justify-between p-3 rounded-xl border text-start transition-all ${
                          isAllowed
                            ? "bg-primary/10 border-primary/40 shadow-sm"
                            : "bg-card border-border/70 hover:bg-secondary/60 hover:border-border"
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-all ${
                              isAllowed
                                ? "bg-primary text-primary-foreground border-primary"
                                : "border-border bg-background"
                            }`}
                          >
                            {isAllowed && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                          </div>
                          <div className="truncate">
                            <div
                              className={`text-xs truncate ${
                                isAllowed ? "font-bold text-foreground" : "text-foreground/80"
                              }`}
                            >
                              {pick(page.name.ar, page.name.en)}
                            </div>
                            <div className="text-[10px] text-muted-foreground truncate font-mono mt-0.5">
                              {page.path}
                            </div>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* ================= HELPDESK EXCLUSIVE PERMISSION & SCOPE BLOCK ================= */}
                {formData.allowedPages.includes("/helpdesk") && (
                  <div className="rounded-2xl border-2 border-primary/40 bg-gradient-to-br from-primary/5 via-card to-background p-4 sm:p-5 shadow-lg space-y-4 animate-in fade-in-50 duration-200 mt-4">
                    {/* Header */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border/70">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-primary text-primary-foreground flex items-center justify-center shadow-md">
                          <LifeBuoy className="w-5 h-5" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="text-sm font-bold text-foreground">
                              {lang === "ar" ? "صلاحيات ونطاق بيانات الدعم الفني (Help Desk)" : "Help Desk Permissions & Data Scope"}
                            </h3>
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-primary/20 text-primary font-bold">
                              {lang === "ar" ? "مفعّل" : "Active"}
                            </span>
                          </div>
                          <p className="text-[11px] text-muted-foreground mt-0.5">
                            {lang === "ar"
                              ? "حدد الصلاحيات يدويًا - لا يتم منح أي صلاحية تلقائيًا لنظام الدعم الفني"
                              : "Configure permissions manually - no permissions are auto-granted"}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const helpdeskIds = HELPDESK_PERMISSIONS.map((p) => p.id);
                            setFormData((prev) => ({
                              ...prev,
                              allowedActions: Array.from(new Set([...prev.allowedActions, ...helpdeskIds])),
                            }));
                          }}
                          className="px-2.5 py-1.5 rounded-lg border border-primary/30 bg-primary/10 hover:bg-primary/20 text-primary text-[11px] font-bold transition-all shadow-sm"
                        >
                          {lang === "ar" ? "تحديد كل صلاحيات الدعم" : "Select All Helpdesk"}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const helpdeskIds = new Set(HELPDESK_PERMISSIONS.map((p) => p.id));
                            setFormData((prev) => ({
                              ...prev,
                              allowedActions: prev.allowedActions.filter((a) => !helpdeskIds.has(a)),
                            }));
                          }}
                          className="px-2.5 py-1.5 rounded-lg border border-border bg-card hover:bg-secondary text-[11px] font-bold text-foreground transition-all shadow-sm"
                        >
                          {lang === "ar" ? "إلغاء التحديد" : "Clear"}
                        </button>
                      </div>
                    </div>

                    {/* Manual Data Scope Selector */}
                    <div className="rounded-xl border border-border/80 bg-background/60 p-3.5 space-y-3">
                      <div className="flex items-center justify-between">
                        <label className="block text-xs font-bold text-foreground flex items-center gap-2">
                          <ShieldCheck className="w-4 h-4 text-primary" />
                          <span>{lang === "ar" ? "نطاق رؤية البيانات (Data Scope) *" : "Data Scope Selector *"}</span>
                        </label>
                        <span className="text-[10px] text-muted-foreground font-mono">
                          {formData.helpdeskScope}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                        {[
                          {
                            key: "branch_only" as const,
                            titleAr: "الفرع فقط (Branch Only)",
                            titleEn: "Branch Only",
                            descAr: "مقيد بفرع محدد يتم اختياره",
                            descEn: "Bound to a selected branch",
                          },
                          {
                            key: "own_created_only" as const,
                            titleAr: "المنشأة بواسطتي فقط",
                            titleEn: "Own Created Only",
                            descAr: "تذاكره المنشأة فقط",
                            descEn: "Tickets created by this user",
                          },
                          {
                            key: "assigned_to_me_only" as const,
                            titleAr: "المسندة إليّ فقط (فني)",
                            titleEn: "Assigned to Me Only",
                            descAr: "الفنيون (غير مقيدين بفرع)",
                            descEn: "Technicians across all branches",
                          },
                          {
                            key: "all_tickets" as const,
                            titleAr: "كافة التذاكر (مسؤول)",
                            titleEn: "All Tickets (Admin)",
                            descAr: "كامل تذاكر النظام مع إسناد وإغلاق",
                            descEn: "Full access across system",
                          },
                        ].map((opt) => {
                          const isSelected = formData.helpdeskScope === opt.key;
                          return (
                            <button
                              key={opt.key}
                              type="button"
                              onClick={() =>
                                setFormData((prev) => ({
                                  ...prev,
                                  helpdeskScope: opt.key,
                                  helpdeskBranch: opt.key === "branch_only" ? (prev.helpdeskBranch || branchesList[0]?.nameAr || "الفرع الرئيسي") : "",
                                }))
                              }
                              className={`p-3 rounded-xl border text-start transition-all ${
                                isSelected
                                  ? "border-primary bg-primary/10 shadow-sm ring-1 ring-primary/40"
                                  : "border-border/70 bg-card hover:bg-secondary/60 hover:border-border"
                              }`}
                            >
                              <div className="flex items-center justify-between mb-1">
                                <span className={`text-xs font-bold ${isSelected ? "text-primary" : "text-foreground"}`}>
                                  {lang === "ar" ? opt.titleAr : opt.titleEn}
                                </span>
                                <div
                                  className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                                    isSelected ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/40"
                                  }`}
                                >
                                  {isSelected && <div className="w-1.5 h-1.5 rounded-full bg-primary-foreground" />}
                                </div>
                              </div>
                              <p className="text-[10px] text-muted-foreground">
                                {lang === "ar" ? opt.descAr : opt.descEn}
                              </p>
                            </button>
                          );
                        })}
                      </div>

                      {/* If Branch Only, require selecting a branch */}
                      {formData.helpdeskScope === "branch_only" && (
                        <div className="p-3 rounded-xl border border-amber-500/30 bg-amber-500/10 space-y-2 animate-in fade-in-50 duration-150">
                          <label className="block text-xs font-bold text-amber-900 dark:text-amber-200 flex items-center gap-2">
                            <MapPin className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                            <span>
                              {lang === "ar" ? "تحديد الفرع المصرّح به (إلزامي لنطاق الفرع) *" : "Authorized Branch (Mandatory for Branch Scope) *"}
                            </span>
                          </label>
                          <SearchableSelect
                            value={formData.helpdeskBranch}
                            onChange={(val) => setFormData((prev) => ({ ...prev, helpdeskBranch: val }))}
                            searchPlaceholder={lang === "ar" ? "ابحث عن الفرع..." : "Search branch..."}
                            emptyText={lang === "ar" ? "لا توجد فروع مطابقة" : "No matching branches"}
                            options={[
                              {
                                value: "",
                                label: lang === "ar" ? "-- اختر الفرع المصرّح به --" : "-- Select Authorized Branch --",
                              },
                              ...branchesList.map((b) => ({
                                value: b.nameAr,
                                label: pick(b.nameAr, b.nameEn),
                                searchText: `${b.nameAr} ${b.nameEn} ${b.code || ""}`,
                              })),
                            ]}
                          />
                          <p className="text-[10px] text-amber-800 dark:text-amber-300">
                            {lang === "ar"
                              ? "⚠️ لن يتمكن هذا المستخدم سوى من استعراض وإدارة التذاكر التابعة لهذا الفرع فقط."
                              : "⚠️ This user will only be permitted to view and manage tickets belonging to this branch."}
                          </p>
                        </div>
                      )}
                    </div>

                    {/* 10 Checkboxes for Help Desk permissions */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs font-bold text-foreground">
                        <span className="flex items-center gap-1.5">
                          <ShieldCheck className="w-4 h-4 text-primary" />
                          {lang === "ar" ? "صلاحيات العمليات (10 صلاحيات مخصصة للدعم الفني):" : "Operation Permissions (10 Help Desk Actions):"}
                        </span>
                        <span className="text-[11px] text-muted-foreground font-normal">
                          {
                            HELPDESK_PERMISSIONS.filter((p) => formData.allowedActions.includes(p.id)).length
                          }{" "}
                          / {HELPDESK_PERMISSIONS.length}{" "}
                          {lang === "ar" ? "محددة" : "granted"}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                        {HELPDESK_PERMISSIONS.map((perm) => {
                          const isChecked = formData.allowedActions.includes(perm.id);
                          return (
                            <button
                              key={perm.id}
                              type="button"
                              onClick={() => {
                                setFormData((prev) => ({
                                  ...prev,
                                  allowedActions: isChecked
                                    ? prev.allowedActions.filter((a) => a !== perm.id)
                                    : [...prev.allowedActions, perm.id],
                                }));
                              }}
                              className={`p-2.5 rounded-xl border text-start flex items-start gap-2.5 transition-all ${
                                isChecked
                                  ? "border-primary/50 bg-primary/10 shadow-xs"
                                  : "border-border/70 bg-card hover:bg-secondary/60"
                              }`}
                            >
                              <div
                                className={`w-4 h-4 rounded mt-0.5 border flex items-center justify-center shrink-0 transition-all ${
                                  isChecked
                                    ? "bg-primary text-primary-foreground border-primary"
                                    : "border-border bg-background"
                                }`}
                              >
                                {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
                              </div>
                              <div className="min-w-0">
                                <div className={`text-xs font-bold truncate ${isChecked ? "text-primary" : "text-foreground"}`}>
                                  {lang === "ar" ? perm.labelAr : perm.labelEn}
                                </div>
                                <div className="text-[10px] text-muted-foreground line-clamp-1 mt-0.5">
                                  {lang === "ar" ? perm.descAr : perm.descEn}
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ================= TAB 3: ALLOWED ACTIONS ================= */}
            {activeTab === "actions" && (
              <div className="space-y-4 animate-in fade-in-50 duration-200">
                {/* Search & Category Filter Bar */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-3 rounded-xl border border-border/70 bg-secondary/30">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-muted-foreground absolute start-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={actionSearch}
                      onChange={(e) => setActionSearch(e.target.value)}
                      placeholder={lang === "ar" ? "بحث في العمليات والصلاحيات..." : "Search actions..."}
                      className="w-full text-xs rounded-lg border border-border/80 bg-background ps-9 pe-3 py-2 text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-primary/30"
                    />
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      value={actionCategory}
                      onChange={(e) => setActionCategory(e.target.value)}
                      className="text-xs rounded-lg border border-border/80 bg-background px-3 py-2 text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
                    >
                      <option value="all">
                        {lang === "ar"
                          ? `جميع الأقسام (${systemActions.length})`
                          : `All Modules (${systemActions.length})`}
                      </option>
                      {actionCategories.map((cat) => {
                        const meta = ACTION_CATEGORY_LABELS[cat as keyof typeof ACTION_CATEGORY_LABELS];
                        const catCount = systemActions.filter((a) => a.category === cat).length;
                        return (
                          <option key={cat} value={cat}>
                            {meta ? (lang === "ar" ? meta.ar : meta.en) : cat} ({catCount})
                          </option>
                        );
                      })}
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        const idsToAdd = filteredActions.map((a) => a.id);
                        setFormData((prev) => ({
                          ...prev,
                          allowedActions: Array.from(new Set([...prev.allowedActions, ...idsToAdd])),
                        }));
                      }}
                      className="px-2.5 py-1.5 rounded-lg border border-border bg-card hover:bg-secondary text-[11px] font-bold text-foreground transition-all"
                    >
                      {lang === "ar" ? "تحديد المعروض" : "Select Filtered"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormData((prev) => ({ ...prev, allowedActions: [] }))}
                      className="px-2.5 py-1.5 rounded-lg border border-border bg-card hover:bg-secondary text-[11px] font-bold text-foreground transition-all"
                    >
                      {lang === "ar" ? "إلغاء الكل" : "Deselect All"}
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs text-muted-foreground px-1">
                  <span>
                    {lang === "ar"
                      ? `${formData.allowedActions.length} من أصل ${systemActions.length} عملية مصرح بها`
                      : `${formData.allowedActions.length} of ${systemActions.length} actions permitted`}
                  </span>
                  <span>
                    {lang === "ar"
                      ? `العمليات المعروضة: ${filteredActions.length}`
                      : `Showing: ${filteredActions.length}`}
                  </span>
                </div>

                {/* Actions Grid */}
                {/* Actions Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 p-1">
                  {filteredActions.map((act) => {
                    const isAllowed = formData.allowedActions.includes(act.id);
                    return (
                      <button
                        key={act.id}
                        type="button"
                        onClick={() => {
                          setFormData((prev) => ({
                            ...prev,
                            allowedActions: isAllowed
                              ? prev.allowedActions.filter((a) => a !== act.id)
                              : [...prev.allowedActions, act.id],
                          }));
                        }}
                        className={`flex items-center justify-between p-3 rounded-xl border text-start transition-all ${
                          isAllowed
                            ? "bg-accent/15 border-accent/40 shadow-sm"
                            : "bg-card border-border/70 hover:bg-secondary/60 hover:border-border"
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-all ${
                              isAllowed
                                ? "bg-accent text-accent-foreground border-accent"
                                : "border-border bg-background"
                            }`}
                          >
                            {isAllowed && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                          </div>
                          <div className="truncate">
                            <div
                              className={`text-xs truncate ${
                                isAllowed ? "font-bold text-foreground" : "text-foreground/80"
                              }`}
                            >
                              {pick(act.name.ar, act.name.en)}
                            </div>
                            <div className="text-[10px] text-muted-foreground font-mono mt-0.5 truncate">
                              {act.id}
                            </div>
                          </div>
                        </div>
                        <span className="text-[10px] px-2 py-0.5 rounded-md bg-secondary text-muted-foreground shrink-0 ms-2">
                          {act.category}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* ================= TAB 4: SETTINGS & SYSTEM ================= */}
            {activeTab === "settings" && (
              <div className="space-y-4 animate-in fade-in-50 duration-200">
                {/* Account Status Card */}
                <div className="rounded-2xl border border-border/80 bg-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                        formData.status === "active"
                          ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
                          : "bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/20"
                      }`}
                    >
                      <Power className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-foreground">
                        {lang === "ar" ? "حالة الحساب في النظام" : "System Account Status"}
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        {formData.status === "active"
                          ? lang === "ar"
                            ? "الحساب مفعّل ويستطيع تسجيل الدخول والعمل على النظام"
                            : "Account is active and can log in and use the ERP"
                          : lang === "ar"
                          ? "الحساب معطل وممنوع من تسجيل الدخول إلى النظام"
                          : "Account is disabled and cannot log in"}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setFormData({ ...formData, status: "active" })}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                        formData.status === "active"
                          ? "bg-emerald-600 text-white shadow-sm"
                          : "border border-border bg-card text-muted-foreground hover:bg-secondary"
                      }`}
                    >
                      {lang === "ar" ? "نشط ومفعّل" : "Active"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormData({ ...formData, status: "inactive" })}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                        formData.status === "inactive"
                          ? "bg-amber-600 text-white shadow-sm"
                          : "border border-border bg-card text-muted-foreground hover:bg-secondary"
                      }`}
                    >
                      {lang === "ar" ? "معطل / موقوف" : "Inactive"}
                    </button>
                  </div>
                </div>

                {/* Sidebar Visibility Card */}
                <div className="rounded-2xl border border-border/80 bg-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary border border-primary/20 flex items-center justify-center">
                      {formData.sidebarVisible ? (
                        <PanelLeft className="w-5 h-5" />
                      ) : (
                        <PanelLeftClose className="w-5 h-5" />
                      )}
                    </div>
                    <div>
                      <div className="text-xs font-bold text-foreground">
                        {lang === "ar" ? "إظهار الشريط الجانبي (Sidebar)" : "Show Navigation Sidebar"}
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        {formData.sidebarVisible
                          ? lang === "ar"
                            ? "الشريط الجانبي يظهر بشكل افتراضي لهذا المستخدم"
                            : "Sidebar is visible by default for this user"
                          : lang === "ar"
                          ? "الشريط الجانبي مخفي افتراضياً (نمط الشاشات المصغرة أو نقاط البيع)"
                            : "Sidebar is hidden by default (POS or focused mode)"}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, sidebarVisible: !formData.sidebarVisible })}
                    className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                      formData.sidebarVisible
                        ? "bg-primary text-primary-foreground shadow-sm"
                        : "border border-border bg-card text-muted-foreground hover:bg-secondary"
                    }`}
                  >
                    {formData.sidebarVisible
                      ? lang === "ar"
                        ? "ظاهر"
                        : "Visible"
                      : lang === "ar"
                      ? "مخفي"
                      : "Hidden"}
                  </button>
                </div>

                {/* Audit & Extra Details in Edit Mode */}
                {isEdit && user && (
                  <div className="rounded-xl border border-border/60 bg-secondary/20 p-4 space-y-2 text-xs">
                    <div className="font-bold text-foreground mb-1">
                      {lang === "ar" ? "معلومات إضافية عن السجل" : "Record Metadata"}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-muted-foreground">
                      <div>
                        <span className="font-semibold text-foreground/80">User ID: </span>
                        <span className="font-mono text-[11px]">{user.id}</span>
                      </div>
                      <div>
                        <span className="font-semibold text-foreground/80">
                          {lang === "ar" ? "آخر نشاط:" : "Last Active:"}{" "}
                        </span>
                        <span>{user.lastActive}</span>
                      </div>
                      {formData.employeeCode && (
                        <div>
                          <span className="font-semibold text-foreground/80">
                            {lang === "ar" ? "كود الموظف:" : "Employee Code:"}{" "}
                          </span>
                          <span className="font-mono text-[11px] font-bold text-primary">
                            {formData.employeeCode}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="px-6 py-4 border-t border-border/60 bg-gradient-to-r from-card via-secondary/20 to-card flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary font-bold text-[11px]">
                {formData.allowedPages.length} {lang === "ar" ? "صفحة" : "pages"}
              </span>
              <span>•</span>
              <span className="px-2 py-0.5 rounded-full bg-accent/10 text-accent font-bold text-[11px]">
                {formData.allowedActions.length} {lang === "ar" ? "عملية" : "actions"}
              </span>
            </div>

            <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl border border-border bg-card text-xs font-bold hover:bg-secondary transition-colors"
              >
                {lang === "ar" ? "إلغاء" : "Cancel"}
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="flex-1 sm:flex-none px-6 py-2.5 rounded-xl bg-primary text-primary-foreground text-xs font-bold shadow-md hover:opacity-95 transition-all flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>
                  {isSaving
                    ? lang === "ar"
                      ? "جاري الحفظ..."
                      : "Saving..."
                    : isEdit
                    ? lang === "ar"
                      ? "حفظ التعديلات"
                      : "Save Changes"
                    : lang === "ar"
                    ? "إضافة المستخدم"
                    : "Create User"}
                </span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

// =====================================================================
// EDIT DEPARTMENT MODAL COMPONENT
// =====================================================================
function EditDeptModal({
  dept,
  usersList,
  onClose,
  onSave,
}: {
  dept: DepartmentItem;
  usersList: UserItem[];
  onClose: () => void;
  onSave: (updated: Partial<DepartmentItem> & { managerId?: string }) => void;
}) {
  const { lang, pick } = useI18n();
  const [nameAr, setNameAr] = useState(dept.name.ar);
  const [nameEn, setNameEn] = useState(dept.name.en);
  const [code, setCode] = useState(dept.code);
  const [managerId, setManagerId] = useState(
    usersList.find((u) => u.departmentId === dept.id)?.id || ""
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameAr || !code) return;

    onSave({
      name: { ar: nameAr, en: nameEn || nameAr },
      code: code.toUpperCase(),
      managerId,
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl border border-border/80 shadow-2xl w-full max-w-lg overflow-hidden">
        <div className="bg-primary text-primary-foreground p-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Building2 className="w-5 h-5" />
            <h2 className="font-bold text-base">
              {lang === "ar" ? "تعديل بيانات القسم / الإدارة" : "Edit Department"}
            </h2>
          </div>
          <button type="button" onClick={onClose} className="hover:opacity-80 p-1">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-bold uppercase mb-1">
              {lang === "ar" ? "اسم القسم أو الإدارة (عربي) *" : "Department Name (Arabic) *"}
            </label>
            <input
              type="text"
              required
              value={nameAr}
              onChange={(e) => setNameAr(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-lg border border-border/70 bg-background focus:border-primary focus:outline-none transition-colors"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase mb-1">
              {lang === "ar" ? "اسم القسم (إنجليزي)" : "Department Name (English)"}
            </label>
            <input
              type="text"
              value={nameEn}
              onChange={(e) => setNameEn(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-lg border border-border/70 bg-background focus:border-primary focus:outline-none transition-colors"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold uppercase mb-1">
                {lang === "ar" ? "رمز القسم (كود) *" : "Code *"}
              </label>
              <input
                type="text"
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-border/70 bg-background font-mono font-bold uppercase focus:border-primary focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase mb-1">
                {lang === "ar" ? "المدير المسؤول" : "Department Manager"}
              </label>
              <select
                value={managerId}
                onChange={(e) => setManagerId(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-border/70 bg-background font-bold focus:border-primary focus:outline-none"
              >
                <option value="">{lang === "ar" ? "غير محدد" : "Unassigned"}</option>
                {usersList.map((u) => (
                  <option key={u.id} value={u.id}>
                    {pick(u.name.ar, u.name.en)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-border/60">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-border bg-card text-xs font-bold hover:bg-secondary transition-colors"
            >
              {lang === "ar" ? "إلغاء" : "Cancel"}
            </button>
            <button
              type="submit"
              className="px-6 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-bold uppercase shadow-sm hover:opacity-95 transition-all"
            >
              {lang === "ar" ? "حفظ التعديلات" : "Save Changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// =====================================================================
// EDIT POSITION MODAL COMPONENT
// =====================================================================
function EditPosModal({
  pos,
  deptList,
  onClose,
  onSave,
}: {
  pos: PositionItem;
  deptList: DepartmentItem[];
  onClose: () => void;
  onSave: (updated: Partial<PositionItem>) => void;
}) {
  const { lang, t, pick } = useI18n();
  const [titleAr, setTitleAr] = useState(pos.title.ar);
  const [titleEn, setTitleEn] = useState(pos.title.en);
  const [code, setCode] = useState(pos.code || "");
  const [departmentId, setDepartmentId] = useState(pos.departmentId);
  const [level, setLevel] = useState<PositionItem["level"]>(pos.level || "specialist");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!titleAr) return;

    onSave({
      title: { ar: titleAr, en: titleEn || titleAr },
      ...(code ? { code: code.toLowerCase() } : {}),
      departmentId,
      level,
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl border border-border/80 shadow-2xl w-full max-w-lg overflow-hidden">
        <div className="bg-primary text-primary-foreground p-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Briefcase className="w-5 h-5" />
            <h2 className="font-bold text-base">
              {lang === "ar" ? "تعديل المسمى الوظيفي" : "Edit Position"}
            </h2>
          </div>
          <button type="button" onClick={onClose} className="hover:opacity-80 p-1">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-bold uppercase mb-1">
              {lang === "ar" ? "المسمى الوظيفي (عربي) *" : "Job Title (Arabic) *"}
            </label>
            <input
              type="text"
              required
              value={titleAr}
              onChange={(e) => setTitleAr(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-lg border border-border/70 bg-background focus:border-primary focus:outline-none transition-colors"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase mb-1">
              {lang === "ar" ? "المسمى الوظيفي (إنجليزي)" : "Job Title (English)"}
            </label>
            <input
              type="text"
              value={titleEn}
              onChange={(e) => setTitleEn(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-lg border border-border/70 bg-background focus:border-primary focus:outline-none transition-colors"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase mb-1">
              {lang === "ar" ? "رمز المسمى (كود)" : "Position Code"}
            </label>
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="e.g. pos-gm, pos-cashier"
              className="w-full px-3 py-2 text-xs rounded-lg border border-border/70 bg-background font-mono focus:border-primary focus:outline-none transition-colors"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold uppercase mb-1">
                {t("departments")}
              </label>
              <select
                value={departmentId}
                onChange={(e) => setDepartmentId(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-border/70 bg-background font-bold focus:border-primary focus:outline-none"
              >
                <option value="">{lang === "ar" ? "غير محدد" : "Unassigned"}</option>
                {deptList.map((d) => (
                  <option key={d.id} value={d.id}>
                    {pick(d.name.ar, d.name.en)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase mb-1">
                {t("level")}
              </label>
              <select
                value={level}
                onChange={(e) => setLevel(e.target.value as PositionItem["level"])}
                className="w-full px-3 py-2 text-xs rounded-lg border border-border/70 bg-background font-bold focus:border-primary focus:outline-none"
              >
                <option value="c-level">C-Level (إدارة عليا)</option>
                <option value="manager">Manager (مدير إدارة)</option>
                <option value="specialist">Specialist (أخصائي)</option>
                <option value="staff">Staff (فريق تنفيذ / كاشير)</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-border/60">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-border bg-card text-xs font-bold hover:bg-secondary transition-colors"
            >
              {lang === "ar" ? "إلغاء" : "Cancel"}
            </button>
            <button
              type="submit"
              className="px-6 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-bold uppercase shadow-sm hover:opacity-95 transition-all"
            >
              {lang === "ar" ? "حفظ التعديلات" : "Save Changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// =====================================================================
// EDIT ROLE MODAL COMPONENT
// =====================================================================
function EditRoleModal({
  role,
  onClose,
  onSave,
}: {
  role: RoleItem;
  onClose: () => void;
  onSave: (updatedData: Partial<RoleItem>) => void;
}) {
  const { lang, t, pick } = useI18n();
  const [nameAr, setNameAr] = useState(role.name.ar);
  const [nameEn, setNameEn] = useState(role.name.en);
  const [descriptionAr, setDescriptionAr] = useState(role.description.ar);
  const [descriptionEn, setDescriptionEn] = useState(role.description.en);
  const [allowedPages, setAllowedPages] = useState<string[]>(role.allowedPages || []);
  const [allowedActions, setAllowedActions] = useState<string[]>(role.allowedActions || []);

  const togglePage = (path: string) => {
    setAllowedPages((prev) =>
      prev.includes(path) ? prev.filter((p) => p !== path) : [...prev, path]
    );
  };

  const toggleAction = (actId: string) => {
    setAllowedActions((prev) =>
      prev.includes(actId) ? prev.filter((a) => a !== actId) : [...prev, actId]
    );
  };

  const toggleAllPages = () => {
    if (allowedPages.length === systemPages.length) {
      setAllowedPages([]);
    } else {
      setAllowedPages(systemPages.map((p) => p.path));
    }
  };

  const toggleAllActions = () => {
    if (allowedActions.length === systemActions.length) {
      setAllowedActions([]);
    } else {
      setAllowedActions(systemActions.map((a) => a.id));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameAr) return;
    onSave({
      name: { ar: nameAr, en: nameEn || nameAr },
      description: { ar: descriptionAr, en: descriptionEn || descriptionAr },
      allowedPages,
      allowedActions,
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-card rounded-2xl border border-border/80 shadow-2xl w-full max-w-5xl max-h-[90vh] overflow-y-auto">
        <div className="bg-primary text-primary-foreground p-4 flex items-center justify-between sticky top-0 z-10">
          <div className="flex items-center gap-2">
            <Edit2 className="w-4 h-4" />
            <h3 className="font-bold text-sm">
              {lang === "ar" ? "تعديل الدور والصلاحيات" : "Edit Role & Permissions"}
            </h3>
            <span className="font-mono text-xs opacity-90 px-2 py-0.5 rounded bg-black/20">
              {role.key}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="hover:opacity-80 p-1 text-primary-foreground"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold uppercase mb-1">
                {lang === "ar" ? "اسم الدور (عربي) *" : "Role Name (Arabic) *"}
              </label>
              <input
                type="text"
                required
                value={nameAr}
                onChange={(e) => setNameAr(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-border/70 bg-background focus:border-primary focus:outline-none transition-colors"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase mb-1">
                {lang === "ar" ? "اسم الدور (إنجليزي)" : "Role Name (English)"}
              </label>
              <input
                type="text"
                value={nameEn}
                onChange={(e) => setNameEn(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-border/70 bg-background focus:border-primary focus:outline-none transition-colors"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold uppercase mb-1">
                {lang === "ar" ? "الوصف والمهام (عربي)" : "Description (Arabic)"}
              </label>
              <textarea
                rows={2}
                value={descriptionAr}
                onChange={(e) => setDescriptionAr(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-border/70 bg-background focus:border-primary focus:outline-none transition-colors resize-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase mb-1">
                {lang === "ar" ? "الوصف والمهام (إنجليزي)" : "Description (English)"}
              </label>
              <textarea
                rows={2}
                value={descriptionEn}
                onChange={(e) => setDescriptionEn(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-border/70 bg-background focus:border-primary focus:outline-none transition-colors resize-none"
              />
            </div>
          </div>

          {/* Permitted Pages Section */}
          <div className="border border-border/70 rounded-xl p-3 bg-muted/20">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold uppercase flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-primary" />
                {t("allowedPages")} ({allowedPages.length}/{systemPages.length})
              </span>
              <button
                type="button"
                onClick={toggleAllPages}
                className="text-[11px] font-bold text-primary hover:underline"
              >
                {allowedPages.length === systemPages.length
                  ? lang === "ar" ? "إلغاء تحديد الكل" : "Deselect All"
                  : lang === "ar" ? "تحديد الكل" : "Select All"}
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-48 overflow-y-auto p-1">
              {systemPages.map((page) => {
                const checked = allowedPages.includes(page.path);
                return (
                  <button
                    type="button"
                    key={page.id}
                    onClick={() => togglePage(page.path)}
                    className={`p-2 rounded-lg border text-start text-xs flex items-center justify-between transition-all ${
                      checked
                        ? "bg-primary/10 border-primary text-primary font-bold shadow-xs"
                        : "bg-card border-border/60 text-muted-foreground hover:bg-muted"
                    }`}
                  >
                    <span className="truncate">{pick(page.name.ar, page.name.en)}</span>
                    {checked && <Check className="w-3.5 h-3.5 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Permitted Actions Section */}
          <div className="border border-border/70 rounded-xl p-3 bg-muted/20">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold uppercase flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-accent" />
                {t("allowedActions")} ({allowedActions.length}/{systemActions.length})
              </span>
              <button
                type="button"
                onClick={toggleAllActions}
                className="text-[11px] font-bold text-primary hover:underline"
              >
                {allowedActions.length === systemActions.length
                  ? lang === "ar" ? "إلغاء تحديد الكل" : "Deselect All"
                  : lang === "ar" ? "تحديد الكل" : "Select All"}
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto p-1">
              {systemActions.map((act) => {
                const checked = allowedActions.includes(act.id);
                return (
                  <button
                    type="button"
                    key={act.id}
                    onClick={() => toggleAction(act.id)}
                    className={`p-2 rounded-lg border text-start text-xs flex items-center justify-between transition-all ${
                      checked
                        ? "bg-accent/15 border-accent text-accent-foreground font-bold shadow-xs"
                        : "bg-card border-border/60 text-muted-foreground hover:bg-muted"
                    }`}
                  >
                    <div className="flex flex-col truncate">
                      <span className="truncate">{pick(act.name.ar, act.name.en)}</span>
                      <span className="font-mono text-[9px] text-muted-foreground">{act.id}</span>
                    </div>
                    {checked && <Check className="w-3.5 h-3.5 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-border/60">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-border bg-card text-xs font-bold hover:bg-secondary transition-colors"
            >
              {lang === "ar" ? "إلغاء" : "Cancel"}
            </button>
            <button
              type="submit"
              className="px-6 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-bold uppercase shadow-sm hover:opacity-95 transition-all"
            >
              {lang === "ar" ? "حفظ التعديلات" : "Save Changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
