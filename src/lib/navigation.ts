export type SidebarNavGroupId =
  | "command"
  | "sales_pos"
  | "branches"
  | "supply_ops"
  | "finance"
  | "team_support"
  | "system";

export interface SidebarNavGroup {
  id: SidebarNavGroupId;
  label: { ar: string; en: string };
}

export const SIDEBAR_NAV_GROUPS: SidebarNavGroup[] = [
  { id: "command", label: { ar: "القيادة والذكاء الاصطناعي", en: "Command & AI" } },
  { id: "sales_pos", label: { ar: "المبيعات ونقاط البيع", en: "Sales & POS" } },
  { id: "branches", label: { ar: "إدارة الفروع", en: "Branches" } },
  { id: "supply_ops", label: { ar: "المشتريات والمخازن والتشغيل", en: "Supply, Kitchen & Fleet" } },
  { id: "finance", label: { ar: "المالية والتقارير والرقابة", en: "Finance & Audit" } },
  { id: "team_support", label: { ar: "الموارد البشرية والدعم", en: "HR & Support" } },
  { id: "system", label: { ar: "النظام والإعدادات", en: "System & Settings" } },
];

export interface SidebarNavConfigItem {
  to: string;
  key: string;
  name: { ar: string; en: string };
  badge: { ar: string; en: string };
  group: SidebarNavGroupId;
  adminOnly?: boolean;
}

export const SIDEBAR_NAV_CONFIG: SidebarNavConfigItem[] = [
  // 1. Command & AI
  { to: "/", key: "nav_dashboard", name: { ar: "لوحة التحكم التنفيذية", en: "Executive Dashboard" }, badge: { ar: "رئيسية", en: "Core" }, group: "command" },
  { to: "/approvals", key: "nav_approvals", name: { ar: "مركز الاعتمادات والموافقات", en: "Approvals Center" }, badge: { ar: "اعتماد", en: "Approve" }, group: "command", adminOnly: true },
  { to: "/ai", key: "nav_ai", name: { ar: "غرفة عمليات الذكاء الاصطناعي", en: "AI Operations Center" }, badge: { ar: "ذكاء", en: "AI" }, group: "command" },
  { to: "/ai-modules", key: "nav_ai_modules", name: { ar: "وكلاء وموديلات الذكاء", en: "AI Modules & Agents" }, badge: { ar: "إعدادات AI", en: "AI Config" }, group: "command" },

  // 2. Sales & POS
  { to: "/pos", key: "nav_pos", name: { ar: "شاشة الكاشير ونقاط البيع (POS)", en: "Point of Sale (POS)" }, badge: { ar: "كاشير", en: "POS" }, group: "sales_pos" },
  { to: "/call-center", key: "nav_call_center", name: { ar: "مركز الاتصال (الكول سنتر)", en: "Call Center" }, badge: { ar: "كول سنتر", en: "CC" }, group: "sales_pos" },
  { to: "/pos-shifts", key: "nav_pos_shifts", name: { ar: "ورديات الكاشير والصناديق", en: "POS Shifts & Drawers" }, badge: { ar: "ورديات", en: "Shifts" }, group: "sales_pos" },
  { to: "/sales", key: "nav_sales", name: { ar: "المبيعات وفواتير العملاء", en: "Sales & Invoices" }, badge: { ar: "تجاري", en: "Sales" }, group: "sales_pos" },
  { to: "/discounts", key: "nav_discounts", name: { ar: "الخصومات والعروض الترويجية", en: "Discounts & Offers" }, badge: { ar: "عروض", en: "Promo" }, group: "sales_pos" },
  { to: "/customers", key: "nav_customers", name: { ar: "العملاء", en: "Customers" }, badge: { ar: "عملاء", en: "CRM" }, group: "sales_pos" },

  // 3. Branches
  { to: "/branch-sales", key: "nav_branch_sales", name: { ar: "مبيعات الفروع", en: "Branch Sales" }, badge: { ar: "فروع", en: "Branches" }, group: "branches" },
  { to: "/branch-manager", key: "nav_branch_manager", name: { ar: "لوحة مدير الفرع", en: "Branch Manager Panel" }, badge: { ar: "فرع", en: "Branch" }, group: "branches" },
  { to: "/branch-expenses", key: "nav_branch_expenses", name: { ar: "مصاريف الفروع والاعتمادات", en: "Branch Expenses & Approvals" }, badge: { ar: "مصاريف", en: "Expenses" }, group: "branches", adminOnly: true },
  { to: "/branch-call-center-orders", key: "nav_branch_cc_orders", name: { ar: "أوردرات الكول سنتر للفرع", en: "Branch Call Center Orders" }, badge: { ar: "وارد", en: "Orders" }, group: "branches" },
  { to: "/branches-users", key: "nav_branches_users", name: { ar: "تعيين مديري وطاقم الفروع (Admin فقط)", en: "Branches User Management (Admin Only)" }, badge: { ar: "أدمن", en: "Admin" }, group: "branches", adminOnly: true },

  // 4. Supply, Kitchen & Fleet
  { to: "/purchases", key: "nav_purchases", name: { ar: "المشتريات وأوامر التوريد", en: "Purchases & Orders" }, badge: { ar: "إمداد", en: "Supply" }, group: "supply_ops" },
  { to: "/suppliers", key: "nav_suppliers", name: { ar: "الموردون", en: "Suppliers" }, badge: { ar: "موردون", en: "Vendors" }, group: "supply_ops" },
  { to: "/inventory", key: "nav_inventory", name: { ar: "مخزون أصناف حلويات الوزير", en: "Inventory & Sweets" }, badge: { ar: "مخازن", en: "Stock" }, group: "supply_ops" },
  { to: "/manufacturing", key: "nav_manufacturing", name: { ar: "التصنيع والمطبخ المركزي", en: "Manufacturing & Kitchen" }, badge: { ar: "تصنيع", en: "Mfg" }, group: "supply_ops" },
  { to: "/dispatch", key: "nav_dispatch", name: { ar: "التوزيع وتوجيه الأسطول", en: "Dispatch & Fleet" }, badge: { ar: "أسطول", en: "Fleet" }, group: "supply_ops" },

  // 5. Finance, Reports & Audit
  { to: "/accounting", key: "nav_accounting", name: { ar: "شجرة الحسابات والمالية", en: "Accounting & Ledger" }, badge: { ar: "مالي", en: "Finance" }, group: "finance" },
  { to: "/treasury", key: "nav_treasury", name: { ar: "الخزينة والبنوك", en: "Treasury & Cash" }, badge: { ar: "خزينة", en: "Cash" }, group: "finance" },
  { to: "/assets", key: "nav_assets", name: { ar: "إدارة الأصول والعهد", en: "Assets Management" }, badge: { ar: "أصول", en: "Assets" }, group: "finance" },
  { to: "/reports", key: "nav_reports", name: { ar: "تقارير الأداء والأرباح الذكية", en: "Reports & Profitability" }, badge: { ar: "تحليل", en: "BI" }, group: "finance" },
  { to: "/audit", key: "nav_audit", name: { ar: "سجل التدقيق والحركات الرقابية", en: "Audit Trail & Compliance" }, badge: { ar: "أمان", en: "Security" }, group: "finance" },
  { to: "/activity-logs", key: "nav_activity_logs", name: { ar: "سجل أنشطة المديرين والأدمن", en: "Activity Logs (Daily)" }, badge: { ar: "يومي", en: "Logs" }, group: "finance", adminOnly: true },

  // 6. HR, Tasks & Support
  { to: "/hr", key: "nav_hr", name: { ar: "الموارد البشرية وشؤون الموظفين", en: "HR & Employee Records" }, badge: { ar: "أفراد", en: "HR" }, group: "team_support" },
  { to: "/todo", key: "nav_todo", name: { ar: "المهام والالتزامات الشهرية", en: "To-Do & Monthly Commitments" }, badge: { ar: "رقابة", en: "Control" }, group: "team_support" },
  { to: "/helpdesk", key: "nav_helpdesk", name: { ar: "الدعم الفني وخدمة العملاء", en: "Helpdesk & Support" }, badge: { ar: "دعم", en: "Support" }, group: "team_support" },

  // 7. System & Settings
  { to: "/settings", key: "nav_settings", name: { ar: "إعدادات الشركة والمستخدمين", en: "Settings & Branding" }, badge: { ar: "إدارة", en: "Admin" }, group: "system" },
];
