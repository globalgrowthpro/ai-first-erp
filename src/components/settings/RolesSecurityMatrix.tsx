import { useState, useMemo } from "react";
import {
  Check,
  X,
  ShieldAlert,
  ShieldCheck,
  Search,
  Plus,
  Trash2,
  Lock,
  LayoutGrid,
  Table2,
  CheckCircle2,
  Users,
  Layers,
  KeyRound,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { Btn, DataTable, Panel, Td } from "@/components/kit";
import { useOrgStore } from "@/lib/org-store";
import { ACTION_CATEGORY_LABELS, systemActions, systemPages, type RoleItem } from "@/lib/demo-data";
import { toast } from "sonner";

const HIGH_RISK_ACTION_IDS = new Set([
  "invoice.delete",
  "payment.approve",
  "accounting.edit",
  "purchase.pay",
  "stock.adjust",
  "stocktake.post",
  "ai.configure",
  "helpdesk.delete",
  "users.manage",
  "branches_users.manage",
]);

export function RolesSecurityMatrix() {
  const { pick, n } = useI18n();
  const { roles, users, addRole, updateRole, deleteRole } = useOrgStore();

  const [selectedRoleKey, setSelectedRoleKey] = useState<string>(roles[0]?.key || "admin");
  const [viewMode, setViewMode] = useState<"editor" | "matrix">("editor");
  const [targetType, setTargetType] = useState<"actions" | "pages">("actions");
  const [searchQuery, setSearchQuery] = useState("");
  const [roleSearch, setRoleSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");

  // New Role Modal state
  const [newRoleOpen, setNewRoleOpen] = useState(false);
  const [newRoleKey, setNewRoleKey] = useState("");
  const [newRoleAr, setNewRoleAr] = useState("");
  const [newRoleEn, setNewRoleEn] = useState("");
  const [newRoleDesc, setNewRoleDesc] = useState("");

  const selectedRole = useMemo(
    () => roles.find((r) => r.key === selectedRoleKey) || roles[0],
    [roles, selectedRoleKey]
  );

  const filteredRoles = useMemo(() => {
    const q = roleSearch.trim().toLowerCase();
    if (!q) return roles;
    return roles.filter(
      (r) =>
        r.key.toLowerCase().includes(q) ||
        r.name.ar.toLowerCase().includes(q) ||
        r.name.en.toLowerCase().includes(q)
    );
  }, [roles, roleSearch]);

  const actionCategories = useMemo(
    () => Array.from(new Set(systemActions.map((a) => a.category))),
    []
  );

  const filteredActions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return systemActions.filter((a) => {
      if (categoryFilter !== "all" && a.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        a.id.toLowerCase().includes(q) ||
        a.name.ar.toLowerCase().includes(q) ||
        a.name.en.toLowerCase().includes(q)
      );
    });
  }, [searchQuery, categoryFilter]);

  const filteredPages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return systemPages;
    return systemPages.filter(
      (p) =>
        p.path.toLowerCase().includes(q) ||
        p.name.ar.toLowerCase().includes(q) ||
        p.name.en.toLowerCase().includes(q)
    );
  }, [searchQuery]);

  const highRiskActions = useMemo(
    () => systemActions.filter((a) => a.category === "admin" || HIGH_RISK_ACTION_IDS.has(a.id)),
    []
  );

  const hasAction = (role: RoleItem, actionId: string) =>
    role.key === "superadmin" || role.allowedActions.includes("*") || role.allowedActions.includes(actionId);

  const hasPage = (role: RoleItem, pagePath: string) =>
    role.key === "superadmin" || role.allowedPages.includes("*") || role.allowedPages.includes(pagePath);

  const toggleRoleAction = (role: RoleItem, actionId: string) => {
    if (role.key === "superadmin") {
      toast.info(pick("صلاحيات Super Admin شاملة ولا يمكن تقييدها", "Super Admin role has immutable full access"));
      return;
    }
    const base = role.allowedActions.includes("*")
      ? systemActions.map((a) => a.id)
      : [...role.allowedActions];
    const exists = base.includes(actionId);
    const next = exists ? base.filter((id) => id !== actionId) : [...base, actionId];
    updateRole(role.id, { allowedActions: next });
  };

  const toggleRolePage = (role: RoleItem, pagePath: string) => {
    if (role.key === "superadmin") {
      toast.info(pick("صفحات Super Admin شاملة ولا يمكن تقييدها", "Super Admin role has immutable full page access"));
      return;
    }
    const base = role.allowedPages.includes("*")
      ? systemPages.map((p) => p.path)
      : [...role.allowedPages];
    const exists = base.includes(pagePath);
    const next = exists ? base.filter((p) => p !== pagePath) : [...base, pagePath];
    updateRole(role.id, { allowedPages: next });
  };

  const handleBulkToggle = (grantAll: boolean) => {
    if (!selectedRole || selectedRole.key === "superadmin") return;
    if (targetType === "actions") {
      updateRole(selectedRole.id, {
        allowedActions: grantAll ? systemActions.map((a) => a.id) : [],
      });
    } else {
      updateRole(selectedRole.id, {
        allowedPages: grantAll ? systemPages.map((p) => p.path) : ["/"],
      });
    }
    toast.success(
      grantAll
        ? pick("تم منح كافة الصلاحيات في هذا القسم", "Granted all permissions in this section")
        : pick("تم إلغاء الصلاحيات في هذا القسم", "Cleared permissions in this section")
    );
  };

  const handleCreateRole = () => {
    const cleanKey = newRoleKey.trim().toLowerCase().replace(/[^a-z0-9_]/g, "_");
    if (!cleanKey || !newRoleAr.trim()) {
      toast.error(pick("يرجى إدخال كود الدور والاسم بالعربية", "Please enter role key and Arabic name"));
      return;
    }
    if (roles.some((r) => r.key.toLowerCase() === cleanKey)) {
      toast.error(pick("كود الدور موجود بالفعل", "Role key already exists"));
      return;
    }
    const created: RoleItem = {
      id: `role-${cleanKey}-${Date.now()}`,
      key: cleanKey,
      name: { ar: newRoleAr.trim(), en: newRoleEn.trim() || cleanKey },
      description: {
        ar: newRoleDesc.trim() || "دور وظيفي مخصص",
        en: newRoleDesc.trim() || "Custom organizational role",
      },
      allowedPages: ["/"],
      allowedActions: [],
      isSystem: false,
    };
    addRole(created);
    setSelectedRoleKey(created.key);
    setNewRoleKey("");
    setNewRoleAr("");
    setNewRoleEn("");
    setNewRoleDesc("");
    setNewRoleOpen(false);
    toast.success(pick("تم إنشاء الدور الوظيفي وحفظه في السحابة", "Custom role created and synced"));
  };

  return (
    <div className="space-y-6">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/80 bg-card p-3.5 shadow-2xs">
        <div className="flex items-center gap-2.5">
          <div className="size-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
            <ShieldCheck className="size-5" />
          </div>
          <div>
            <h2 className="text-sm font-black">
              {pick("الصلاحيات ومصفوفة الأمان الديناميكية", "Dynamic Roles & Security Matrix")}
            </h2>
            <p className="text-xs text-muted-foreground">
              {pick(
                `${n(roles.length)} دور وظيفي · ${n(systemPages.length)} صفحة · ${n(systemActions.length)} عملية محمية`,
                `${n(roles.length)} Roles · ${n(systemPages.length)} Pages · ${n(systemActions.length)} Protected Actions`
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-border bg-muted/40 p-1">
            <button
              type="button"
              onClick={() => setViewMode("editor")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                viewMode === "editor" ? "bg-primary text-primary-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <LayoutGrid className="size-3.5" />
              <span>{pick("محرر الدور التفاعلي", "Role Editor")}</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("matrix")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                viewMode === "matrix" ? "bg-primary text-primary-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Table2 className="size-3.5" />
              <span>{pick("مصفوفة المقارنة الشاملة", "Full Matrix")}</span>
            </button>
          </div>

          <Btn onClick={() => setNewRoleOpen(true)}>
            <Plus className="size-4" />
            <span>{pick("إضافة دور جديد", "New Role")}</span>
          </Btn>
        </div>
      </div>

      {/* Main Split Workspace */}
      {viewMode === "editor" ? (
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Left: Dynamic Roles List */}
          <div className="lg:col-span-4 space-y-3">
            <Panel
              title={pick(`الأدوار الوظيفية (${n(roles.length)})`, `System & Custom Roles (${n(roles.length)})`)}
              aside={
                <span className="text-[11px] text-muted-foreground font-mono">
                  {n(users.length)} {pick("مستخدم", "users")}
                </span>
              }
            >
              <div className="relative mb-3">
                <Search className="pointer-events-none absolute start-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="text"
                  value={roleSearch}
                  onChange={(e) => setRoleSearch(e.target.value)}
                  placeholder={pick("بحث في الأدوار...", "Search roles...")}
                  className="h-8 w-full rounded-lg border border-border bg-background ps-8 pe-3 text-xs"
                />
              </div>

              <div className="space-y-2 max-h-[540px] overflow-y-auto pe-1">
                {filteredRoles.map((r) => {
                  const isSelected = selectedRole?.key === r.key;
                  const roleUsersCount = users.filter((u) => u.role === r.key).length;
                  const isAdmin = r.key === "admin";
                  const pCount = isAdmin || r.allowedPages.includes("*") ? systemPages.length : r.allowedPages.length;
                  const aCount = isAdmin || r.allowedActions.includes("*") ? systemActions.length : r.allowedActions.length;
                  const pct = Math.min(100, Math.round(((pCount + aCount) / (systemPages.length + systemActions.length)) * 100));

                  return (
                    <div
                      key={r.id || r.key}
                      onClick={() => setSelectedRoleKey(r.key)}
                      className={`rounded-xl border p-3 transition-all cursor-pointer ${
                        isSelected
                          ? "border-primary bg-primary/5 ring-2 ring-primary/20"
                          : "border-border/70 bg-card hover:bg-muted/40"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-black truncate">{pick(r.name.ar, r.name.en)}</span>
                            {isAdmin && <Lock className="size-3 text-primary shrink-0" />}
                          </div>
                          <span className="font-mono text-[10px] text-muted-foreground">{r.key}</span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-muted text-[10px] font-bold">
                            <Users className="size-2.5" />
                            {n(roleUsersCount)}
                          </span>
                          {!r.isSystem && r.key !== "admin" && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                deleteRole(r.id);
                                if (selectedRoleKey === r.key) setSelectedRoleKey("admin");
                              }}
                              className="p-1 text-muted-foreground hover:text-rose-600"
                              title={pick("حذف الدور", "Delete Role")}
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="mt-2.5 space-y-1">
                        <div className="flex justify-between text-[10px] text-muted-foreground">
                          <span>{n(pCount)} {pick("صفحة", "pages")} · {n(aCount)} {pick("عملية", "actions")}</span>
                          <span className="font-mono font-bold">{pct}%</span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                          <div className="h-full bg-primary rounded-full transition-all" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </Panel>
          </div>

          {/* Right: Interactive Toggle Grid for Selected Role */}
          <div className="lg:col-span-8">
            {selectedRole && (
              <Panel
                title={pick(selectedRole.name.ar, selectedRole.name.en)}
                subtitle={pick(selectedRole.description?.ar || "", selectedRole.description?.en || "")}
                aside={
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Btn
                      variant={targetType === "actions" ? "solid" : "outline"}
                      onClick={() => setTargetType("actions")}
                      className="h-8 px-3 text-xs"
                    >
                      <KeyRound className="size-3.5" />
                      <span>{pick(`العمليات (${systemActions.length})`, `Actions (${systemActions.length})`)}</span>
                    </Btn>
                    <Btn
                      variant={targetType === "pages" ? "solid" : "outline"}
                      onClick={() => setTargetType("pages")}
                      className="h-8 px-3 text-xs"
                    >
                      <Layers className="size-3.5" />
                      <span>{pick(`الصفحات (${systemPages.length})`, `Pages (${systemPages.length})`)}</span>
                    </Btn>
                  </div>
                }
              >
                {/* Search + Category + Bulk Actions */}
                <div className="flex flex-wrap items-center gap-2 mb-4 pb-3 border-b border-border/60">
                  <div className="relative flex-1 min-w-[200px]">
                    <Search className="pointer-events-none absolute start-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={pick("ابحث في الصلاحيات أو المسارات...", "Search permissions or paths...")}
                      className="h-8 w-full rounded-lg border border-border bg-background ps-8 pe-3 text-xs"
                    />
                  </div>
                  {targetType === "actions" && (
                    <select
                      value={categoryFilter}
                      onChange={(e) => setCategoryFilter(e.target.value)}
                      className="h-8 rounded-lg border border-border bg-background px-2.5 text-xs"
                    >
                      <option value="all">
                        {pick(`جميع الأقسام (${systemActions.length})`, `All Modules (${systemActions.length})`)}
                      </option>
                      {actionCategories.map((cat) => {
                        const meta = ACTION_CATEGORY_LABELS[cat as keyof typeof ACTION_CATEGORY_LABELS];
                        const catCount = systemActions.filter((a) => a.category === cat).length;
                        return (
                          <option key={cat} value={cat}>
                            {meta ? pick(meta.ar, meta.en) : cat} ({catCount})
                          </option>
                        );
                      })}
                    </select>
                  )}
                  {selectedRole.key !== "superadmin" && (
                    <div className="flex items-center gap-1.5">
                      <Btn variant="outline" className="h-8 px-2.5 text-xs" onClick={() => handleBulkToggle(true)}>
                        {pick("منح الكل", "Grant All")}
                      </Btn>
                      <Btn variant="outline" className="h-8 px-2.5 text-xs text-rose-600" onClick={() => handleBulkToggle(false)}>
                        {pick("إلغاء الكل", "Clear All")}
                      </Btn>
                    </div>
                  )}
                </div>

                {targetType === "actions" ? (
                  <div className="grid gap-2.5 sm:grid-cols-2 max-h-[520px] overflow-y-auto pe-1">
                    {filteredActions.map((act) => {
                      const enabled = hasAction(selectedRole, act.id);
                      const isHighRisk = act.category === "admin" || HIGH_RISK_ACTION_IDS.has(act.id);
                      return (
                        <button
                          key={act.id}
                          type="button"
                          onClick={() => toggleRoleAction(selectedRole, act.id)}
                          className={`text-start rounded-xl border p-3 transition-all flex items-start justify-between gap-2.5 cursor-pointer ${
                            enabled
                              ? "border-emerald-500/40 bg-emerald-500/5 hover:bg-emerald-500/10"
                              : "border-border/70 bg-card hover:bg-muted/40 opacity-80"
                          }`}
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-xs font-bold text-foreground">{pick(act.name.ar, act.name.en)}</span>
                              {isHighRisk && (
                                <span className="px-1.5 py-0.2 rounded bg-rose-500/15 text-rose-600 text-[9px] font-black">
                                  {pick("حساس", "High Risk")}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2 text-[10px] text-muted-foreground font-mono">
                              <span>{act.id}</span>
                              <span>·</span>
                              <span className="uppercase">{act.category}</span>
                            </div>
                          </div>
                          <div
                            className={`size-6 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                              enabled ? "bg-emerald-600 text-white" : "bg-muted text-muted-foreground"
                            }`}
                          >
                            {enabled ? <Check className="size-3.5" /> : <X className="size-3.5" />}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="grid gap-2.5 sm:grid-cols-2 max-h-[520px] overflow-y-auto pe-1">
                    {filteredPages.map((pg) => {
                      const enabled = hasPage(selectedRole, pg.path);
                      return (
                        <button
                          key={pg.id}
                          type="button"
                          onClick={() => toggleRolePage(selectedRole, pg.path)}
                          className={`text-start rounded-xl border p-3 transition-all flex items-start justify-between gap-2.5 cursor-pointer ${
                            enabled
                              ? "border-primary/40 bg-primary/5 hover:bg-primary/10"
                              : "border-border/70 bg-card hover:bg-muted/40 opacity-80"
                          }`}
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-bold text-foreground">{pick(pg.name.ar, pg.name.en)}</span>
                              <span className="px-1.5 py-0.2 rounded bg-muted text-[9px] font-bold text-muted-foreground">
                                {pick(pg.badge.ar, pg.badge.en)}
                              </span>
                            </div>
                            <div className="font-mono text-[10px] text-muted-foreground">{pg.path}</div>
                          </div>
                          <div
                            className={`size-6 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                              enabled ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
                            }`}
                          >
                            {enabled ? <Check className="size-3.5" /> : <X className="size-3.5" />}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </Panel>
            )}
          </div>
        </div>
      ) : (
        /* Full Cross-Role Interactive Comparison Matrix */
        <Panel
          title={pick("مصفوفة المقارنة التفاعلية (انقر للتبديل)", "Interactive Cross-Role Matrix (Click to Toggle)")}
          aside={
            <div className="flex items-center gap-1.5">
              <Btn
                variant={targetType === "actions" ? "solid" : "outline"}
                onClick={() => setTargetType("actions")}
                className="h-7 px-2.5 text-xs"
              >
                {pick(`العمليات (${systemActions.length})`, `Actions (${systemActions.length})`)}
              </Btn>
              <Btn
                variant={targetType === "pages" ? "solid" : "outline"}
                onClick={() => setTargetType("pages")}
                className="h-7 px-2.5 text-xs"
              >
                {pick(`الصفحات (${systemPages.length})`, `Pages (${systemPages.length})`)}
              </Btn>
            </div>
          }
        >
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="pointer-events-none absolute start-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={pick("ابحث في الصلاحيات أو الصفحات...", "Search permissions or pages...")}
                className="h-8 w-full rounded-lg border border-border bg-background ps-8 pe-3 text-xs"
              />
            </div>
            {targetType === "actions" && (
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="h-8 rounded-lg border border-border bg-background px-2.5 text-xs"
              >
                <option value="all">{pick("جميع الأقسام", "All Categories")}</option>
                {actionCategories.map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            )}
          </div>

          {targetType === "actions" ? (
            <DataTable
              head={[
                pick("العملية / الصلاحية", "Permission / Action"),
                ...roles.map((r) => (
                  <span key={r.key} className="whitespace-nowrap text-[11px]" title={pick(r.name.ar, r.name.en)}>
                    {r.key}
                  </span>
                )),
              ]}
            >
              {filteredActions.map((act) => (
                <tr key={act.id} className="hover:bg-muted/20">
                  <Td className="min-w-[220px]">
                    <div className="font-medium text-xs">{pick(act.name.ar, act.name.en)}</div>
                    <div className="font-mono text-[10px] text-muted-foreground">{act.id}</div>
                  </Td>
                  {roles.map((r) => {
                    const ok = hasAction(r, act.id);
                    return (
                      <Td key={r.key} className="text-center">
                        <button
                          type="button"
                          onClick={() => toggleRoleAction(r, act.id)}
                          className={`mx-auto size-7 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                            ok
                              ? "bg-emerald-500/15 text-emerald-600 hover:bg-emerald-500/25"
                              : "bg-muted/40 text-muted-foreground/40 hover:bg-muted"
                          }`}
                          title={r.key === "admin" ? "Admin (Immutable)" : pick("انقر للتبديل", "Click to toggle")}
                        >
                          {ok ? <CheckCircle2 className="size-4" /> : <X className="size-3.5" />}
                        </button>
                      </Td>
                    );
                  })}
                </tr>
              ))}
            </DataTable>
          ) : (
            <DataTable
              head={[
                pick("الصفحة", "Page"),
                ...roles.map((r) => (
                  <span key={r.key} className="whitespace-nowrap text-[11px]" title={pick(r.name.ar, r.name.en)}>
                    {r.key}
                  </span>
                )),
              ]}
            >
              {filteredPages.map((pg) => (
                <tr key={pg.id} className="hover:bg-muted/20">
                  <Td className="min-w-[220px]">
                    <div className="font-medium text-xs">{pick(pg.name.ar, pg.name.en)}</div>
                    <div className="font-mono text-[10px] text-muted-foreground">{pg.path}</div>
                  </Td>
                  {roles.map((r) => {
                    const ok = hasPage(r, pg.path);
                    return (
                      <Td key={r.key} className="text-center">
                        <button
                          type="button"
                          onClick={() => toggleRolePage(r, pg.path)}
                          className={`mx-auto size-7 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                            ok
                              ? "bg-primary/15 text-primary hover:bg-primary/25"
                              : "bg-muted/40 text-muted-foreground/40 hover:bg-muted"
                          }`}
                          title={r.key === "admin" ? "Admin (Immutable)" : pick("انقر للتبديل", "Click to toggle")}
                        >
                          {ok ? <CheckCircle2 className="size-4" /> : <X className="size-3.5" />}
                        </button>
                      </Td>
                    );
                  })}
                </tr>
              ))}
            </DataTable>
          )}
        </Panel>
      )}

      {/* High-Risk Security Audit Strip */}
      <Panel
        title={pick(`العمليات الحساسة وعالية الخطورة (${n(highRiskActions.length)})`, `High-Risk Protected Operations (${n(highRiskActions.length)})`)}
        tone="ink"
        aside={<ShieldAlert className="size-4" />}
      >
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {highRiskActions.map((a) => {
            const holdersCount = roles.filter((r) => hasAction(r, a.id)).length;
            return (
              <div
                key={a.id}
                className="surface-sunken border-destructive/30 flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-bold text-destructive truncate">{pick(a.name.ar, a.name.en)}</div>
                  <div className="font-mono text-[10px] opacity-75">{a.id}</div>
                </div>
                <span className="shrink-0 px-2 py-0.5 rounded-full bg-destructive/15 text-destructive font-mono text-[10px] font-black">
                  {n(holdersCount)} {pick("أدوار", "roles")}
                </span>
              </div>
            );
          })}
        </div>
      </Panel>

      {/* New Custom Role Modal */}
      {newRoleOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-border/60 px-5 py-4 bg-muted/30">
              <h3 className="text-sm font-bold">{pick("إنشاء دور وظيفي مخصص", "Create Custom Role")}</h3>
              <button type="button" onClick={() => setNewRoleOpen(false)} className="p-1"><X className="size-4" /></button>
            </div>
            <div className="p-5 space-y-3">
              <div>
                <label className="block text-xs font-semibold mb-1">{pick("كود الدور (إنجليزي)", "Role Key (e.g. cost_controller)")}</label>
                <input
                  type="text"
                  value={newRoleKey}
                  onChange={(e) => setNewRoleKey(e.target.value)}
                  placeholder="cost_controller"
                  className="w-full h-9 rounded-lg border border-border bg-background px-3 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">{pick("اسم الدور (عربي)", "Role Name (Arabic)")}</label>
                <input
                  type="text"
                  value={newRoleAr}
                  onChange={(e) => setNewRoleAr(e.target.value)}
                  placeholder="مراقب تكاليف الفروع"
                  className="w-full h-9 rounded-lg border border-border bg-background px-3 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">{pick("اسم الدور (إنجليزي)", "Role Name (English)")}</label>
                <input
                  type="text"
                  value={newRoleEn}
                  onChange={(e) => setNewRoleEn(e.target.value)}
                  placeholder="Branch Cost Controller"
                  className="w-full h-9 rounded-lg border border-border bg-background px-3 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">{pick("الوصف", "Description")}</label>
                <input
                  type="text"
                  value={newRoleDesc}
                  onChange={(e) => setNewRoleDesc(e.target.value)}
                  className="w-full h-9 rounded-lg border border-border bg-background px-3 text-xs"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-border/60 px-5 py-3 bg-muted/20">
              <Btn variant="outline" onClick={() => setNewRoleOpen(false)}>{pick("إلغاء", "Cancel")}</Btn>
              <Btn onClick={handleCreateRole}>{pick("إنشاء وحفظ", "Create Role")}</Btn>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
