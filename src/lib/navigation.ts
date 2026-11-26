export interface SidebarNavConfigItem {
  to: string;
  key: string;
  name: { ar: string; en: string };
  badge: { ar: string; en: string };
  group: "erp" | "control";
  adminOnly?: boolean;
}

export const SIDEBAR_NAV_CONFIG: SidebarNavConfigItem[] = [
  // ERP Core Group
  { to: "/", key: "nav_dashboard", name: { ar: "لوحة التحكم التنفيذية", en: "Executive Dashboard" }, badge: { ar: "رئيسية", en: "Core" }, group: "erp" },
  { to: "/ai", key: "nav_ai", name: { ar: "غرفة عمليات الذكاء الاصطناعي", en: "AI Operations Center" }, badge: { ar: "ذكاء", en: "AI" }, group: "erp" },
  { to: "/pos", key: "nav_pos", name: { ar: "شاشة الكاشير ونقاط البيع (POS)", en: "Point of Sale (POS)" }, badge: { ar: "كاشير", en: "POS" }, group: "erp" },
  { to: "/pos-shifts", key: "nav_pos_shifts", name: { ar: "ورديات الكاشير والصناديق", en: "POS Shifts & Drawers" }, badge: { ar: "ورديات", en: "Shifts" }, group: "erp" },
  { to: "/sales", key: "nav_sales", name: { ar: "المبيعات وفواتير العملاء", en: "Sales & Invoices" }, badge: { ar: "تجاري", en: "Sales" }, group: "erp" },
  { to: "/discounts", key: "nav_discounts", name: { ar: "الخصومات والعروض الترويجية", en: "Discounts & Offers" }, badge: { ar: "عروض", en: "Promo" }, group: "erp" },
  { to: "/purchases", key: "nav_purchases", name: { ar: "المشتريات وأوامر التوريد", en: "Purchases & Orders" }, badge: { ar: "إمداد", en: "Supply" }, group: "erp" },
  { to: "/accounting", key: "nav_accounting", name: { ar: "شجرة الحسابات والمالية", en: "Accounting & Ledger" }, badge: { ar: "مالي", en: "Finance" }, group: "erp" },
  { to: "/treasury", key: "nav_treasury", name: { ar: "الخزينة والبنوك", en: "Treasury & Cash" }, badge: { ar: "خزينة", en: "Cash" }, group: "erp" },
  { to: "/inventory", key: "nav_inventory", name: { ar: "مخزون أصناف حلويات الوزير", en: "Inventory & Sweets" }, badge: { ar: "مخازن", en: "Stock" }, group: "erp" },
  { to: "/manufacturing", key: "nav_manufacturing", name: { ar: "التصنيع والمطبخ المركزي", en: "Manufacturing & Kitchen" }, badge: { ar: "تصنيع", en: "Mfg" }, group: "erp" },
  { to: "/dispatch", key: "nav_dispatch", name: { ar: "التوزيع وتوجيه الأسطول", en: "Dispatch & Fleet" }, badge: { ar: "أسطول", en: "Fleet" }, group: "erp" },
  { to: "/assets", key: "nav_assets", name: { ar: "إدارة الأصول والعهد", en: "Assets Management" }, badge: { ar: "أصول", en: "Assets" }, group: "erp" },
  { to: "/customers", key: "nav_customers", name: { ar: "العملاء", en: "Customers" }, badge: { ar: "عملاء", en: "CRM" }, group: "erp" },
  { to: "/suppliers", key: "nav_suppliers", name: { ar: "الموردون", en: "Suppliers" }, badge: { ar: "موردون", en: "Vendors" }, group: "erp" },
  { to: "/hr", key: "nav_hr", name: { ar: "الموارد البشرية وشؤون الموظفين", en: "HR & Employee Records" }, badge: { ar: "أفراد", en: "HR" }, group: "erp" },

  // Control & Reports Group
  { to: "/reports", key: "nav_reports", name: { ar: "تقارير الأداء والأرباح الذكية", en: "Reports & Profitability" }, badge: { ar: "تحليل", en: "BI" }, group: "control" },
  { to: "/branch-sales", key: "nav_branch_sales", name: { ar: "مبيعات الفروع", en: "Branch Sales" }, badge: { ar: "فروع", en: "Branches" }, group: "control" },
  { to: "/branch-manager", key: "nav_branch_manager", name: { ar: "لوحة مدير الفرع", en: "Branch Manager Panel" }, badge: { ar: "فرع", en: "Branch" }, group: "control" },
  { to: "/branches-users", key: "nav_branches_users", name: { ar: "تعيين مديري وطاقم الفروع (Admin فقط)", en: "Branches User Management (Admin Only)" }, badge: { ar: "أدمن", en: "Admin" }, group: "control", adminOnly: true },
  { to: "/audit", key: "nav_audit", name: { ar: "سجل التدقيق والحركات الرقابية", en: "Audit Trail & Compliance" }, badge: { ar: "أمان", en: "Security" }, group: "control" },
  { to: "/todo", key: "nav_todo", name: { ar: "المهام والالتزامات الشهرية", en: "To-Do & Monthly Commitments" }, badge: { ar: "رقابة", en: "Control" }, group: "control" },
  { to: "/helpdesk", key: "nav_helpdesk", name: { ar: "الدعم الفني وخدمة العملاء", en: "Helpdesk & Support" }, badge: { ar: "دعم", en: "Support" }, group: "control" },
  { to: "/ai-modules", key: "nav_ai_modules", name: { ar: "وكلاء وموديلات الذكاء", en: "AI Modules & Agents" }, badge: { ar: "إعدادات AI", en: "AI Config" }, group: "control" },
  { to: "/settings", key: "nav_settings", name: { ar: "إعدادات الشركة والمستخدمين", en: "Settings & Branding" }, badge: { ar: "إدارة", en: "Admin" }, group: "control" },
];
