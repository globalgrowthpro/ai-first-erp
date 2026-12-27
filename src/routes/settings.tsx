import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ShieldAlert, Building2, ShieldCheck, Users, Radio, Clock } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { useAuthStore } from "@/lib/auth-store";
import { canManageBranchOperatingHours } from "@/lib/pos-business-day-store";
import { Btn, PageHeader } from "@/components/kit";
import { TabOverflowBar } from "@/components/ui/TabOverflowBar";
import { CompanyBrandingSettings } from "@/components/settings/CompanyBrandingSettings";
import { UsersManagement } from "@/components/settings/UsersManagement";
import { GatewaySettings } from "@/components/settings/GatewaySettings";
import { SecurityCenter } from "@/components/settings/SecurityCenter";
import { RolesSecurityMatrix } from "@/components/settings/RolesSecurityMatrix";
import { BranchOperatingHoursManager } from "@/components/settings/BranchOperatingHoursManager";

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
  const { currentUser } = useAuthStore();
  const canEditHours = canManageBranchOperatingHours(currentUser);
  const [activeTab, setActiveTab] = useState<"branding" | "users" | "roles" | "branch_hours" | "gateways" | "security">("branding");

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("nav_settings")}
        subtitle={pick(
          "إعدادات الشركة، الهوية البصرية، المستخدمون، مصفوفة الصلاحيات، وبوابات الرسائل",
          "Company profile, visual branding, users, departments, security matrix, and notification gateways"
        )}
      />

      {/* Main Settings Navigation Tabs (first 4 inline, rest in dropdown) */}
      <div className="pb-3 border-b border-border/70">
        <TabOverflowBar
          maxVisible={4}
          activeId={activeTab}
          onSelect={(id) => setActiveTab(id as any)}
          items={[
            {
              id: "branding",
              icon: <Building2 className="size-4" />,
              label: t("companyBranding"),
            },
            {
              id: "users",
              icon: <Users className="size-4" />,
              label: t("usersAndOrg"),
            },
            {
              id: "roles",
              icon: <ShieldCheck className="size-4" />,
              label: t("rolesAndSecurity"),
            },
            ...(canEditHours
              ? [
                  {
                    id: "branch_hours",
                    icon: <Clock className="size-4 text-blue-600" />,
                    label: pick("مواعيد فتح وإغلاق الفروع (IT)", "Branch Hours (IT)"),
                  },
                ]
              : []),
            {
              id: "gateways",
              icon: <Radio className="size-4" />,
              label: pick("بوابات الرسائل والبريد (SMS & SMTP)", "Gateways & Notifications"),
            },
            {
              id: "security",
              icon: <ShieldAlert className="size-4 text-primary" />,
              label: pick("مركز الأمان والحماية (OWASP & APIs)", "Security Center & OWASP"),
            },
          ]}
        />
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

      {/* Tab 6: All Branches Operating Hours (IT Manager Only) */}
      {activeTab === "branch_hours" && <BranchOperatingHoursManager />}
    </div>
  );
}
