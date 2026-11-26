import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Users } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { useAuthStore } from "@/lib/auth-store";
import { BranchUsersTab } from "@/components/pos/BranchUsersTab";

export const Route = createFileRoute("/branches-users")({
  head: () => ({
    meta: [
      { title: "تعيين مديري وطاقم الفروع — وزير الحلو — Hafez ERP" },
      {
        name: "description",
        content: "إدارة وتعيين مديري الفروع وأطقم العمل والكاشيرية والصلاحيات لكل فرع.",
      },
    ],
  }),
  component: BranchesUsersPage,
});

function BranchesUsersPage() {
  const { pick } = useI18n();
  const { currentUser } = useAuthStore();
  const [selectedBranchId, setSelectedBranchId] = useState<string>(() => currentUser.branchCode || "korba");

  return (
    <div className="space-y-6">
      <div className="surface-panel rounded-2xl border border-border/80 p-4 flex items-center gap-3 shadow-xs">
        <div className="p-2.5 rounded-xl bg-primary/10 text-primary">
          <Users className="w-6 h-6" />
        </div>
        <div>
          <h1 className="text-lg font-black text-foreground">
            {pick("تعيين مديري وطاقم الفروع", "Branches User Management")}
          </h1>
          <p className="text-xs text-muted-foreground">
            {pick(
              "تعيين مدير كل فرع، ربط الكاشيرية والموظفين بالفروع، وإنشاء حسابات الدخول المباشرة",
              "Assign branch managers, link cashiers and staff to branches, and provision accounts"
            )}
          </p>
        </div>
      </div>

      <BranchUsersTab
        selectedBranchId={selectedBranchId}
        onBranchChange={(b) => setSelectedBranchId(b)}
      />
    </div>
  );
}
