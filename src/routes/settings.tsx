import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Check, X, ShieldAlert, Building2, ShieldCheck, Users, Radio, Search } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { Btn, DataTable, PageHeader, Panel, Td } from "@/components/kit";
import { CompanyBrandingSettings } from "@/components/settings/CompanyBrandingSettings";
import { UsersManagement } from "@/components/settings/UsersManagement";
import { GatewaySettings } from "@/components/settings/GatewaySettings";
import { SecurityCenter } from "@/components/settings/SecurityCenter";
import { useOrgStore } from "@/lib/org-store";
import { systemActions, systemPages } from "@/lib/demo-data";

export const Route = createFileRoute("/settings")({
  head: () => ({
    meta: [
      { title: "Settings, Users & Branding — Hafez ERP" },
      {
        name: "description",
        content: "Configure company info, color palette, invoice branding, users, departments, positions, roles, and SMS/SMTP gateways.",
      },
      { property: "og:title", content: "Settings, Users & Branding — Hafez ERP" },
      { property: "og:description", content: "Company branding, invoice customization, users, departments, and permissions." },
    ],
  }),
  component: Settings,
});

function Settings() {
  const { t, pick, n } = useI18n();
  const [activeTab, setActiveTab] = useState<"branding" | "users" | "roles" | "gateways" | "security">("branding");
  const { roles, users } = useOrgStore();
  const [matrixMode, setMatrixMode] = useState<"actions" | "pages">("actions");
  const [matrixSearch, setMatrixSearch] = useState("");
  const [matrixCategory, setMatrixCategory] = useState<string>("all");

  const actionCategories = useMemo(
    () => Array.from(new Set(systemActions.map((a) => a.category))),
    []
  );

  const filteredActions = useMemo(() => {
    const q = matrixSearch.trim().toLowerCase();
    return systemActions.filter((a) => {
      if (matrixCategory !== "all" && a.category !== matrixCategory) return false;
      if (!q) return true;
      return (
        a.id.toLowerCase().includes(q) ||
        a.name.ar.toLowerCase().includes(q) ||
        a.name.en.toLowerCase().includes(q)
      );
    });
  }, [matrixSearch, matrixCategory]);

  const filteredPages = useMemo(() => {
    const q = matrixSearch.trim().toLowerCase();
    if (!q) return systemPages;
    return systemPages.filter(
      (p) =>
        p.path.toLowerCase().includes(q) ||
        p.name.ar.toLowerCase().includes(q) ||
        p.name.en.toLowerCase().includes(q)
    );
  }, [matrixSearch]);

  const highRiskSystemActions = useMemo(() => {
    const highRiskIds = new Set([
      "invoice.delete",
      "payment.approve",
      "accounting.edit",
      "purchase.pay",
      "stock.adjust",
      "stocktake.post",
      "ai.configure",
      "helpdesk.delete",
    ]);
    return systemActions.filter((a) => a.category === "admin" || highRiskIds.has(a.id));
  }, []);

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("nav_settings")}
        subtitle={pick(
          "إعدادات الشركة، الهوية البصرية، المستخدمون، مصفوفة الصلاحيات، وبوابات الرسائل",
          "Company profile, visual branding, users, departments, security matrix, and notification gateways"
        )}
      />

      {/* Main Settings Navigation Tabs - Responsive Scrollable Bar on Mobile */}
      <div className="flex items-center gap-2 overflow-x-auto pb-3 border-b border-border/70 no-scrollbar text-xs">
        <Btn
          variant={activeTab === "branding" ? "solid" : "outline"}
          onClick={() => setActiveTab("branding")}
          className="text-xs whitespace-nowrap shrink-0"
        >
          <Building2 className="size-4" />
          {t("companyBranding")}
        </Btn>
        <Btn
          variant={activeTab === "users" ? "solid" : "outline"}
          onClick={() => setActiveTab("users")}
          className="text-xs whitespace-nowrap shrink-0"
        >
          <Users className="size-4" />
          {t("usersAndOrg")}
        </Btn>
        <Btn
          variant={activeTab === "roles" ? "solid" : "outline"}
          onClick={() => setActiveTab("roles")}
          className="text-xs whitespace-nowrap shrink-0"
        >
          <ShieldCheck className="size-4" />
          {t("rolesAndSecurity")}
        </Btn>
        <Btn
          variant={activeTab === "gateways" ? "solid" : "outline"}
          onClick={() => setActiveTab("gateways")}
          className="text-xs whitespace-nowrap shrink-0"
        >
          <Radio className="size-4" />
          {pick("بوابات الرسائل والبريد (SMS & SMTP)", "Gateways & Notifications")}
        </Btn>
        <Btn
          variant={activeTab === "security" ? "solid" : "outline"}
          onClick={() => setActiveTab("security")}
          className="text-xs border-primary/30 whitespace-nowrap shrink-0"
        >
          <ShieldAlert className="size-4 text-primary" />
          {pick("مركز الأمان والحماية (OWASP & APIs)", "Security Center & OWASP")}
        </Btn>
      </div>

      {/* Tab 1: Company Profile & Document Branding */}
      {activeTab === "branding" && <CompanyBrandingSettings />}

      {/* Tab 2: Users, Departments, Positions, Allowed Pages & Actions */}
      {activeTab === "users" && <UsersManagement />}

      {/* Tab 3: Gateways & SMS / SMTP Notifications */}
      {activeTab === "gateways" && <GatewaySettings />}

      {/* Tab 4: Roles & Security Matrix */}
      {activeTab === "roles" && (
        <div className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-3">
            <Panel
              title={`${t("roles")} (${n(roles.length)})`}
              aside={
                <span className="text-xs text-muted-foreground">
                  {n(users.length)} {pick("مستخدم", "users")}
                </span>
              }
            >
              <ul className="space-y-2">
                {roles.map((r) => {
                  const roleUsersCount = users.filter((u) => u.role === r.key).length;
                  const label = r.name || { ar: r.key, en: r.key };
                  const isAdminRole = r.key === "admin";
                  const pagesCount = isAdminRole || r.allowedPages.includes("*") ? systemPages.length : r.allowedPages.length;
                  const actionsCount = isAdminRole || r.allowedActions.includes("*") ? systemActions.length : r.allowedActions.length;
                  return (
                    <li key={r.id || r.key} className="surface-flat flex items-center justify-between gap-2 rounded-md px-3 py-2 text-sm">
                      <div className="min-w-0">
                        <div className="font-semibold truncate">{pick(label.ar, label.en)}</div>
                        <div className="text-[11px] text-muted-foreground">
                          {n(pagesCount)} {pick("صفحة", "pages")} · {n(actionsCount)} {pick("عملية", "actions")}
                        </div>
                      </div>
                      <span className="num shrink-0 text-xs font-medium text-muted-foreground">
                        {n(roleUsersCount)} {pick("مستخدم", "users")}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </Panel>

            <Panel
              title={t("permissionMatrix")}
              className="lg:col-span-2"
              aside={
                <div className="flex items-center gap-1.5">
                  <Btn
                    variant={matrixMode === "actions" ? "solid" : "outline"}
                    onClick={() => setMatrixMode("actions")}
                    className="h-7 px-2.5 text-xs"
                  >
                    {pick(`العمليات (${systemActions.length})`, `Actions (${systemActions.length})`)}
                  </Btn>
                  <Btn
                    variant={matrixMode === "pages" ? "solid" : "outline"}
                    onClick={() => setMatrixMode("pages")}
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
                    value={matrixSearch}
                    onChange={(e) => setMatrixSearch(e.target.value)}
                    placeholder={pick("ابحث في الصلاحيات أو الصفحات...", "Search permissions or pages...")}
                    className="h-8 w-full rounded-md border border-border bg-background ps-8 pe-3 text-xs focus:outline-none focus:ring-1 focus:ring-primary"
                  />
                </div>
                {matrixMode === "actions" && (
                  <select
                    value={matrixCategory}
                    onChange={(e) => setMatrixCategory(e.target.value)}
                    className="h-8 rounded-md border border-border bg-background px-2.5 text-xs focus:outline-none focus:ring-1 focus:ring-primary"
                  >
                    <option value="all">{pick("جميع الأقسام", "All Categories")}</option>
                    {actionCategories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {matrixMode === "actions" ? (
                <DataTable
                  head={[
                    t("permissions"),
                    ...roles.map((r) => (
                      <span key={r.key} className="whitespace-nowrap text-[11px]" title={pick(r.name.ar, r.name.en)}>
                        {r.key}
                      </span>
                    )),
                  ]}
                >
                  {filteredActions.map((act) => (
                    <tr key={act.id}>
                      <Td className="min-w-[220px]">
                        <div className="font-medium text-xs">{pick(act.name.ar, act.name.en)}</div>
                        <div className="font-mono text-[10px] text-muted-foreground">{act.id}</div>
                      </Td>
                      {roles.map((r) => {
                        const ok =
                          r.key === "admin" ||
                          r.allowedActions.includes("*") ||
                          r.allowedActions.includes(act.id);
                        return (
                          <Td key={r.key} className="text-center">
                            {ok ? (
                              <Check className="mx-auto size-4 text-success" />
                            ) : (
                              <X className="mx-auto size-4 text-muted-foreground/40" />
                            )}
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
                    <tr key={pg.id}>
                      <Td className="min-w-[220px]">
                        <div className="font-medium text-xs">{pick(pg.name.ar, pg.name.en)}</div>
                        <div className="font-mono text-[10px] text-muted-foreground">{pg.path}</div>
                      </Td>
                      {roles.map((r) => {
                        const ok =
                          r.key === "admin" ||
                          r.allowedPages.includes("*") ||
                          r.allowedPages.includes(pg.path);
                        return (
                          <Td key={r.key} className="text-center">
                            {ok ? (
                              <Check className="mx-auto size-4 text-success" />
                            ) : (
                              <X className="mx-auto size-4 text-muted-foreground/40" />
                            )}
                          </Td>
                        );
                      })}
                    </tr>
                  ))}
                </DataTable>
              )}
            </Panel>
          </div>

          <Panel
            title={`${t("highRisk")} (${n(highRiskSystemActions.length)})`}
            tone="ink"
            aside={<ShieldAlert className="size-4" />}
          >
            <div className="flex flex-wrap gap-2">
              {highRiskSystemActions.map((a) => (
                <span
                  key={a.id}
                  className="surface-sunken border-destructive/30 inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold text-destructive shadow-sm"
                >
                  <ShieldAlert className="size-3.5 shrink-0" />
                  <span>{pick(a.name.ar, a.name.en)}</span>
                  <span className="font-mono text-[10px] opacity-75">({a.id})</span>
                </span>
              ))}
            </div>
          </Panel>
        </div>
      )}

      {/* Tab 5: Enterprise Security & OWASP Center */}
      {activeTab === "security" && <SecurityCenter />}
    </div>
  );
}
