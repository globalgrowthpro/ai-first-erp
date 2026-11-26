import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ShieldAlert, Users } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { useAuthStore } from "@/lib/auth-store";
import { BranchUsersTab } from "@/components/pos/BranchUsersTab";

export const Route = createFileRoute("/branches-users")({
  head: () => ({
    meta: [
      { title: "تعيين مديري وطاقم الفروع — وزير الحلو — Hafez ERP" },
      {
        name: "description",
        content: "إدارة وتعيين مديري الفروع وأطقم العمل والكاشيرية والصلاحيات لكل فرع (للمسؤول فقط).",
      },
    ],
  }),
  component: BranchesUsersPage,
});

function BranchesUsersPage() {
  const { pick } = useI18n();
  const { currentUser } = useAuthStore();
  const [selectedBranchId, setSelectedBranchId] = useState<string>(() => currentUser.branchCode || "korba");

  const isAdmin = currentUser.role === "admin";

  if (!isAdmin) {
    return (
      <div className="surface-panel rounded-2xl border border-rose-500/30 bg-rose-500/5 p-8 text-center space-y-3 max-w-lg mx-auto mt-10">
        <div className="w-12 h-12 rounded-2xl bg-rose-500/15 text-rose-600 flex items-center justify-center mx-auto">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <h2 className="text-base font-black text-foreground">
          {pick("غير مصرح بالدخول — صلاحية Admin فقط", "Access Denied — Admin Role Only")}
        </h2>
        <p className="text-xs text-muted-foreground">
          {pick(
            "إدارة وتعيين مديري وطاقم الفروع متاحة لحساب Admin فقط.",
            "Branch user and manager assignment is restricted to Admin accounts only."
          )}
        </p>
      </div>
    );
  }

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
              "تعيين مدير كل فرع من قائمة بحث، وإضافة أو تعديل أو إزالة الموظفين والكاشيرية لكل فرع (Admin فقط)",
              "Assign a branch manager via searchable list and manage multi-select branch staff (Admin only)"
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
