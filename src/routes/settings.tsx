import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ShieldAlert, Building2, ShieldCheck, Users, Radio } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { Btn, PageHeader } from "@/components/kit";
import { CompanyBrandingSettings } from "@/components/settings/CompanyBrandingSettings";
import { UsersManagement } from "@/components/settings/UsersManagement";
import { GatewaySettings } from "@/components/settings/GatewaySettings";
import { SecurityCenter } from "@/components/settings/SecurityCenter";
import { RolesSecurityMatrix } from "@/components/settings/RolesSecurityMatrix";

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
  const { t, pick } = useI18n();
  const [activeTab, setActiveTab] = useState<"branding" | "users" | "roles" | "gateways" | "security">("branding");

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

      {/* Tab 4: Dynamic Roles & Security Matrix */}
      {activeTab === "roles" && <RolesSecurityMatrix />}

      {/* Tab 5: Enterprise Security & OWASP Center */}
      {activeTab === "security" && <SecurityCenter />}
    </div>
  );
}
