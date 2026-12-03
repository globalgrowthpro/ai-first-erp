import { useState, useEffect, useMemo } from "react";
import { Calendar, Clock, Lock, PlayCircle, CheckCircle2, AlertTriangle, Settings2 } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { useAuthStore } from "@/lib/auth-store";
import { usePosBusinessDayStore, computeSchedulePreview } from "@/lib/pos-business-day-store";
import type { AdminPosOrder } from "@/lib/pos-orders-store";
import { Btn, DataTable, Td } from "@/components/kit";
import { toast } from "sonner";

interface BusinessDayPanelProps {
  branchId: string;
  branchLabel: string;
  branchOrders: AdminPosOrder[];
  openShiftsCount: number;
  isAdminMode?: boolean;
}

export function BusinessDayPanel({
  branchId,
  branchLabel,
  branchOrders,
  openShiftsCount,
  isAdminMode = false,
}: BusinessDayPanelProps) {
  const { pick, money, n } = useI18n();
  const { currentUser } = useAuthStore();
  const {
    operatingHours,
    businessDays,
    activeBusinessDay,
    activeSchedule,
    migrationReady,
    saveOperatingHours,
    openBusinessDay,
    closeBusinessDay,
  } = usePosBusinessDayStore(branchId);

  const [opensAt, setOpensAt] = useState("10:00");
  const [closesAt, setClosesAt] = useState("03:00");
  const [timezone, setTimezone] = useState("Africa/Cairo");
  const [effectiveFrom, setEffectiveFrom] = useState(() => new Date().toISOString().slice(0, 10));
  const [allowOvertime, setAllowOvertime] = useState(false);
  const [reason, setReason] = useState("");
  const [savingHours, setSavingHours] = useState(false);

  const [closingNotes, setClosingNotes] = useState("");
  const [busyDayAction, setBusyDayAction] = useState(false);

  useEffect(() => {
    if (activeSchedule) {
      setOpensAt(activeSchedule.opensAt);
      setClosesAt(activeSchedule.closesAt);
      setTimezone(activeSchedule.timezone || "Africa/Cairo");
      setAllowOvertime(activeSchedule.allowOvertimeSales);
    }
  }, [activeSchedule?.id, activeSchedule?.opensAt, activeSchedule?.closesAt]);

  const preview = useMemo(
    () => computeSchedulePreview(effectiveFrom, opensAt, closesAt),
    [effectiveFrom, opensAt, closesAt]
  );

  // Filter orders belonging to the active business day (by business_day_id or scheduled window)
  const dayOrders = useMemo(() => {
    if (!activeBusinessDay) return [];
    const startMs = new Date(activeBusinessDay.scheduledStart).getTime();
    const endMs = new Date(activeBusinessDay.scheduledEnd).getTime();
    return branchOrders.filter((o) => {
      if (o.status === "cancelled") return false;
      const ms = new Date(o.createdAt).getTime();
      return ms >= startMs && ms < endMs;
    });
  }, [activeBusinessDay, branchOrders]);

  const daySummary = useMemo(() => {
    let gross = 0;
    let discounts = 0;
    let tax = 0;
    let netBilled = 0;
    let cash = 0;
    let card = 0;
    let wallet = 0;
    let other = 0;
    for (const o of dayOrders) {
      const tot = Number(o.total) || 0;
      gross += Number(o.subtotal) || tot;
      discounts += Number(o.discountAmount) || 0;
      tax += Number(o.vatAmount) || 0;
      netBilled += tot;
      const pm = (o.paymentMethod || "").toLowerCase();
      if (pm === "cash") cash += tot;
      else if (pm === "card" || pm === "visa" || pm === "valu") card += tot;
      else if (pm === "wallet" || pm === "fawry") wallet += tot;
      else other += tot;
    }
    return { count: dayOrders.length, gross, discounts, tax, netBilled, cash, card, wallet, other };
  }, [dayOrders]);

  const handleSaveSchedule = async () => {
    if (opensAt === closesAt) {
      toast.error(pick("وقت الفتح والإغلاق لا يمكن أن يكونا متطابقين", "Open and close times cannot be identical"));
      return;
    }
    setSavingHours(true);
    const res = await saveOperatingHours({
      branchId: branchId === "all" ? "default" : branchId,
      opensAt,
      closesAt,
      timezone,
      effectiveFrom,
      allowOvertimeSales: allowOvertime,
      updatedBy: currentUser.name.ar || currentUser.email,
      reason,
    });
    setSavingHours(false);
    if (res.ok) {
      toast.success(pick("تم حفظ ساعات عمل الفرع بنجاح", "Branch operating hours saved"));
      setReason("");
    } else {
      toast.error(res.error || pick("فشل حفظ الإعدادات", "Failed to save settings"));
    }
  };

  const handleOpenDay = async () => {
    if (!branchId || branchId === "all") return;
    setBusyDayAction(true);
    const res = await openBusinessDay({
      branchId,
      openedBy: currentUser.name.ar || currentUser.email,
    });
    setBusyDayAction(false);
    if (res.ok) {
      toast.success(pick("تم فتح يوم العمل بنجاح", "Business day opened"));
    } else {
      toast.error(res.error || pick("تعذر فتح يوم العمل", "Failed to open business day"));
    }
  };

  const handleCloseDay = async () => {
    if (!activeBusinessDay) return;
    if (openShiftsCount > 0) {
      toast.error(
        pick(
          `لا يمكن إغلاق اليومية قبل إغلاق الورديات المفتوحة (${openShiftsCount})`,
          `Close all ${openShiftsCount} open shift(s) before closing the business day`
        )
      );
      return;
    }
    if (!window.confirm(pick("تأكيد إغلاق يوم العمل وتجميد التقرير النهائي؟", "Confirm closing the business day and freezing the final snapshot?"))) {
      return;
    }
    setBusyDayAction(true);
    const res = await closeBusinessDay({
      businessDayId: activeBusinessDay.id,
      closedBy: currentUser.name.ar || currentUser.email,
      notes: closingNotes,
    });
    setBusyDayAction(false);
    if (res.ok) {
      toast.success(pick("تم إغلاق يوم العمل وحفظ اللقطة النهائية بنجاح", "Business day closed and snapshot frozen"));
      setClosingNotes("");
    } else {
      toast.error(res.error || pick("تعذر إغلاق يوم العمل", "Failed to close business day"));
    }
  };

  if (!migrationReady) {
    return (
      <div className="surface-panel rounded-2xl border border-amber-500/40 bg-amber-500/10 p-5 text-xs space-y-2">
        <div className="flex items-center gap-2 font-black text-amber-800 dark:text-amber-300">
          <AlertTriangle className="w-4 h-4" />
          <span>{pick("يتطلب تطبيق ترحيل قاعدة البيانات الخاص بأيام العمل (20261203000001_pos_business_days.sql)", "Requires applying database migration 20261203000001_pos_business_days.sql")}</span>
        </div>
        <p className="text-muted-foreground">
          {pick(
            "يرجى تشغيل ملف الترحيل في Supabase لتفعيل جداول ساعات العمل وأيام العمل وتقفيل اليومية.",
            "Run the migration in Supabase to enable pos_operating_hours, pos_business_days, and daily closing RPCs."
          )}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* 1. Active Business Day Control & Summary (when branch is selected) */}
      {branchId && branchId !== "all" && (
        <div className="surface-panel rounded-2xl border border-border/80 p-4 space-y-4 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                <Calendar className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-black text-foreground">
                  {pick("إدارة يوم العمل وتقفيل اليومية", "Business Day & Daily Closing")} — {branchLabel}
                </h3>
                <p className="text-[11px] text-muted-foreground">
                  {activeBusinessDay
                    ? `${pick("تاريخ العمل:", "Business Date:")} ${activeBusinessDay.businessDate} • ${pick("النافذة:", "Window:")} ${new Date(activeBusinessDay.scheduledStart).toLocaleTimeString("en-GB", { timeZone: "Africa/Cairo", hour: "2-digit", minute: "2-digit" })} → ${new Date(activeBusinessDay.scheduledEnd).toLocaleTimeString("en-GB", { timeZone: "Africa/Cairo", hour: "2-digit", minute: "2-digit" })}`
                    : pick("لا يوجد يوم عمل مفتوح حالياً لهذا الفرع", "No active business day open for this branch")}
                </p>
              </div>
            </div>

            {activeBusinessDay ? (
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-[11px] font-black">
                  🟢 {pick("يوم عمل مفتوح", "Open")} ({activeBusinessDay.businessDate})
                </span>
                <input
                  type="text"
                  value={closingNotes}
                  onChange={(e) => setClosingNotes(e.target.value)}
                  placeholder={pick("ملاحظات الإغلاق (اختياري)...", "Closing notes...")}
                  className="px-3 py-1.5 rounded-xl border border-border bg-background text-xs"
                />
                <Btn
                  size="sm"
                  onClick={handleCloseDay}
                  disabled={busyDayAction || openShiftsCount > 0}
                  className="gap-1.5 text-xs bg-rose-600 hover:bg-rose-700 text-white"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>{pick("إغلاق يوم العمل", "Close Business Day")}</span>
                </Btn>
              </div>
            ) : (
              <Btn size="sm" onClick={handleOpenDay} disabled={busyDayAction} className="gap-1.5 text-xs">
                <PlayCircle className="w-3.5 h-3.5" />
                <span>{pick("فتح يوم عمل جديد", "Open Business Day")}</span>
              </Btn>
            )}
          </div>

          {activeBusinessDay && openShiftsCount > 0 && (
            <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs font-bold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                {pick(
                  `يوجد ${n(openShiftsCount)} وردية مفتوحة حالياً — يجب إغلاق كافة الورديات قبل تقفيل يوم العمل.`,
                  `${n(openShiftsCount)} open shift(s) must be closed before finalizing the business day.`
                )}
              </span>
            </div>
          )}

          {activeBusinessDay && (
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5">
              {[
                { label: pick("الطلبات", "Orders"), val: n(daySummary.count), cls: "text-foreground" },
                { label: pick("إجمالي المبيعات", "Gross Sales"), val: money(daySummary.gross), cls: "text-foreground" },
                { label: pick("الخصومات", "Discounts"), val: money(daySummary.discounts), cls: "text-rose-600" },
                { label: pick("الضريبة", "Tax"), val: money(daySummary.tax), cls: "text-violet-600" },
                { label: pick("صافي الفواتير", "Net Billed"), val: money(daySummary.netBilled), cls: "text-primary font-black" },
                { label: pick("كاش / فيزا / محفظة", "Cash / Card / Wallet"), val: `${money(daySummary.cash)} | ${money(daySummary.card + daySummary.wallet)}`, cls: "text-emerald-600" },
              ].map((kpi) => (
                <div key={kpi.label} className="rounded-xl border border-border/70 bg-muted/20 p-3">
                  <span className="text-[10px] font-bold text-muted-foreground block">{kpi.label}</span>
                  <span className={`text-xs font-mono font-black mt-1 block ${kpi.cls}`}>{kpi.val}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 2. Operating Hours Settings (Admin or View) */}
      <div className="surface-panel rounded-2xl border border-border/80 p-4 space-y-3 shadow-xs">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <Settings2 className="w-4 h-4 text-primary" />
            <h3 className="text-sm font-black text-foreground">
              {pick("إعدادات ساعات عمل الفرع (Business Day Window)", "Branch Operating Hours Settings")}
            </h3>
          </div>
          <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-secondary text-muted-foreground">
            {preview.isOvernight
              ? pick(`يمتد لليوم التالي (${preview.durationHours} ساعة)`, `Overnight (${preview.durationHours}h)`)
              : pick(`نفس اليوم (${preview.durationHours} ساعة)`, `Same Day (${preview.durationHours}h)`)}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
          <div>
            <label className="block font-bold text-muted-foreground mb-1">{pick("وقت الفتح", "Opens At")}</label>
            <input
              type="time"
              value={opensAt}
              onChange={(e) => setOpensAt(e.target.value)}
              disabled={!isAdminMode}
              className="w-full px-3 py-2 rounded-xl border border-border bg-background font-mono font-bold"
            />
          </div>
          <div>
            <label className="block font-bold text-muted-foreground mb-1">{pick("وقت الإغلاق", "Closes At")}</label>
            <input
              type="time"
              value={closesAt}
              onChange={(e) => setClosesAt(e.target.value)}
              disabled={!isAdminMode}
              className="w-full px-3 py-2 rounded-xl border border-border bg-background font-mono font-bold"
            />
          </div>
          <div>
            <label className="block font-bold text-muted-foreground mb-1">{pick("تاريخ السريان", "Effective From")}</label>
            <input
              type="date"
              value={effectiveFrom}
              onChange={(e) => setEffectiveFrom(e.target.value)}
              disabled={!isAdminMode}
              className="w-full px-3 py-2 rounded-xl border border-border bg-background font-mono font-bold"
            />
          </div>
          <div>
            <label className="block font-bold text-muted-foreground mb-1">{pick("المنطقة الزمنية", "Timezone")}</label>
            <input
              type="text"
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              disabled={!isAdminMode}
              className="w-full px-3 py-2 rounded-xl border border-border bg-background font-mono font-bold"
            />
          </div>
          <div className="flex items-end">
            {isAdminMode && (
              <Btn onClick={handleSaveSchedule} disabled={savingHours} className="w-full gap-1.5 text-xs">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{savingHours ? pick("جاري الحفظ...", "Saving...") : pick("حفظ ساعات العمل", "Save Schedule")}</span>
              </Btn>
            )}
          </div>
        </div>

        <div className="text-[11px] text-muted-foreground">
          {pick(
            `معاينة النافذة: [${effectiveFrom} ${opensAt} → ${preview.endDate} ${closesAt}] بتوقيت ${timezone} (التعديلات تسري على الأيام غير المفتوحة مستقبلاً فقط).`,
            `Preview: [${effectiveFrom} ${opensAt} → ${preview.endDate} ${closesAt}] (${timezone}). Edits apply only to future unopened days.`
          )}
        </div>
      </div>

      {/* 3. Historical Business Days & Frozen Snapshots */}
      {businessDays.length > 0 && (
        <div className="surface-panel rounded-2xl border border-border/80 p-4 space-y-3 shadow-xs">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-primary" />
            <h3 className="text-sm font-black text-foreground">
              {pick("سجل أيام العمل والتقفيل اليومي", "Business Days & Daily Closing History")}
            </h3>
          </div>
          <div className="overflow-x-auto">
            <DataTable
              head={[
                pick("تاريخ العمل", "Business Date"),
                pick("الحالة", "Status"),
                pick("الطلبات", "Orders"),
                pick("صافي الفواتير", "Net Billed"),
                pick("كاش", "Cash"),
                pick("فيزا", "Card"),
                pick("محفظة", "Wallet"),
                pick("أغلق بواسطة", "Closed By"),
              ]}
            >
              {businessDays.map((d) => {
                const snap = d.closingSnapshot || {};
                return (
                  <tr key={d.id} className="border-b border-border/50 hover:bg-muted/30">
                    <Td className="font-mono text-xs font-bold">{d.businessDate}</Td>
                    <Td className="text-xs">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          d.status === "closed"
                            ? "bg-blue-500/15 text-blue-700 dark:text-blue-300"
                            : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                        }`}
                      >
                        {d.status === "closed" ? pick("مغلق", "Closed") : pick("مفتوح", "Open")}
                      </span>
                    </Td>
                    <Td className="font-mono text-xs">{n(Number(snap.orders_count || 0))}</Td>
                    <Td className="font-mono text-xs font-black text-primary">{money(Number(snap.net_billed || 0))}</Td>
                    <Td className="font-mono text-xs text-emerald-600">{money(Number(snap.cash_total || 0))}</Td>
                    <Td className="font-mono text-xs text-blue-600">{money(Number(snap.card_total || 0))}</Td>
                    <Td className="font-mono text-xs text-purple-600">{money(Number(snap.wallet_total || 0))}</Td>
                    <Td className="text-xs text-muted-foreground">{d.closedBy || "-"}</Td>
                  </tr>
                );
              })}
            </DataTable>
          </div>
        </div>
      )}
    </div>
  );
}
