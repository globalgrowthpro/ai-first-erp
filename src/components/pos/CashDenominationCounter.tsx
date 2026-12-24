import { useMemo } from "react";
import { Banknote, Minus, Plus, Printer, RotateCcw, CheckCircle2 } from "lucide-react";
import { useI18n } from "@/lib/i18n";

export interface DenominationConfig {
  key: string;
  value: number;
  labelAr: string;
  labelEn: string;
  subAr: string;
  pillClass: string;
}

export const EGP_DENOMINATIONS: DenominationConfig[] = [
  {
    key: "200",
    value: 200,
    labelAr: "200 ج.م",
    labelEn: "200 EGP",
    subAr: "مائتا جنيه",
    pillClass: "bg-amber-500/15 text-amber-800 border-amber-500/30",
  },
  {
    key: "100",
    value: 100,
    labelAr: "100 ج.م",
    labelEn: "100 EGP",
    subAr: "مائة جنيه",
    pillClass: "bg-rose-500/15 text-rose-800 border-rose-500/30",
  },
  {
    key: "50",
    value: 50,
    labelAr: "50 ج.م",
    labelEn: "50 EGP",
    subAr: "خمسون جنيهاً",
    pillClass: "bg-orange-500/15 text-orange-800 border-orange-500/30",
  },
  {
    key: "20",
    value: 20,
    labelAr: "20 ج.م",
    labelEn: "20 EGP",
    subAr: "عشرون جنيهاً",
    pillClass: "bg-emerald-500/15 text-emerald-800 border-emerald-500/30",
  },
  {
    key: "10",
    value: 10,
    labelAr: "10 ج.م",
    labelEn: "10 EGP",
    subAr: "عشرة جنيهات",
    pillClass: "bg-sky-500/15 text-sky-800 border-sky-500/30",
  },
  {
    key: "5",
    value: 5,
    labelAr: "5 ج.م",
    labelEn: "5 EGP",
    subAr: "خمسة جنيهات",
    pillClass: "bg-teal-500/15 text-teal-800 border-teal-500/30",
  },
  {
    key: "1",
    value: 1,
    labelAr: "1 ج.م",
    labelEn: "1 EGP",
    subAr: "جنيه واحد",
    pillClass: "bg-slate-500/15 text-slate-800 border-slate-500/30",
  },
  {
    key: "0.5",
    value: 0.5,
    labelAr: "0.50 ج.م",
    labelEn: "0.50 EGP",
    subAr: "نصف جنيه",
    pillClass: "bg-purple-500/15 text-purple-800 border-purple-500/30",
  },
];

export type DenominationCounts = Record<string, number>;

export function emptyDenominationCounts(): DenominationCounts {
  return EGP_DENOMINATIONS.reduce((acc, d) => {
    acc[d.key] = 0;
    return acc;
  }, {} as DenominationCounts);
}

export function computeDenominationSummary(counts: DenominationCounts) {
  let totalAmount = 0;
  let totalNotes = 0;
  const breakdown = EGP_DENOMINATIONS.map((d) => {
    const qty = Math.max(0, Math.floor(Number(counts[d.key] || 0)));
    const subtotal = Math.round(qty * d.value * 100) / 100;
    totalAmount += subtotal;
    totalNotes += qty;
    return {
      key: d.key,
      value: d.value,
      labelAr: d.labelAr,
      labelEn: d.labelEn,
      qty,
      subtotal,
    };
  });
  return {
    totalAmount: Math.round(totalAmount * 100) / 100,
    totalNotes,
    breakdown,
  };
}

export function formatDenominationNotesSummary(
  counts: DenominationCounts,
  expectedCash: number,
  openingCash: number,
  extraNotes?: string
): string {
  const { totalAmount, totalNotes, breakdown } = computeDenominationSummary(counts);
  const variance = Math.round((totalAmount - expectedCash) * 100) / 100;
  const activeLines = breakdown
    .filter((b) => b.qty > 0)
    .map((b) => `${b.labelAr}×${b.qty}=${b.subtotal.toFixed(2)}`);
  const parts = [
    `[جرد الفئات الورقية]`,
    activeLines.length > 0 ? activeLines.join(" | ") : "لا توجد فئات مدخلة",
    `الإجمالي الفعلي: ${totalAmount.toFixed(2)} ج.م (${totalNotes} ورقة)`,
    `الكاش المتوقع: ${expectedCash.toFixed(2)} ج.م (الافتتاحي: ${openingCash.toFixed(2)})`,
    `الفرق: ${variance >= 0 ? "+" : ""}${variance.toFixed(2)} ج.م`,
  ];
  if (extraNotes?.trim()) {
    parts.push(`ملاحظات: ${extraNotes.trim()}`);
  }
  return parts.join(" — ");
}

interface CashDenominationCounterProps {
  branchLabel: string;
  businessDate: string;
  expectedCash: number;
  openingCash: number;
  dailyExpensesTotal?: number;
  counts: DenominationCounts;
  onChangeCounts: (next: DenominationCounts) => void;
  notes: string;
  onChangeNotes: (next: string) => void;
  disabled?: boolean;
  onApproveDay?: () => void;
  approving?: boolean;
}

export function CashDenominationCounter({
  branchLabel,
  businessDate,
  expectedCash,
  openingCash,
  dailyExpensesTotal = 0,
  counts,
  onChangeCounts,
  notes,
  onChangeNotes,
  disabled = false,
  onApproveDay,
  approving = false,
}: CashDenominationCounterProps) {
  const { pick, lang } = useI18n();
  const isRtl = lang === "ar";

  const { totalAmount, totalNotes, breakdown } = useMemo(
    () => computeDenominationSummary(counts),
    [counts]
  );
  const netExpectedCash = Math.max(0, Math.round((expectedCash - dailyExpensesTotal) * 100) / 100);
  const variance = Math.round((totalAmount - netExpectedCash) * 100) / 100;
  const isBalanced = Math.abs(variance) < 0.01;
  const isOver = variance > 0.009;

  const fmt = (n: number) =>
    n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const setQty = (key: string, nextVal: number) => {
    const clean = Math.max(0, Math.floor(Number.isFinite(nextVal) ? nextVal : 0));
    onChangeCounts({ ...counts, [key]: clean });
  };

  const handleReset = () => {
    onChangeCounts(emptyDenominationCounts());
  };

  const handlePrint = () => {
    const w = window.open("", "_blank", "width=420,height=640");
    if (!w) {
      window.print();
      return;
    }
    const rowsHtml = breakdown
      .map(
        (b) =>
          `<tr><td style="padding:6px;border-bottom:1px dashed #ccc">${b.labelAr}</td><td style="padding:6px;text-align:center;border-bottom:1px dashed #ccc">${b.qty}</td><td style="padding:6px;text-align:left;border-bottom:1px dashed #ccc;font-family:monospace">${fmt(b.subtotal)}</td></tr>`
      )
      .join("");
    w.document.write(`
      <html dir="rtl"><head><meta charset="utf-8"><title>جرد الفئات الورقية</title></head>
      <body style="font-family:sans-serif;padding:16px;font-size:13px">
        <h3 style="margin:0 0 4px;text-align:center">جرد الفئات الورقية — تقفيل اليومية</h3>
        <div style="text-align:center;color:#555;margin-bottom:12px">${branchLabel} • ${businessDate}</div>
        <table style="width:100%;border-collapse:collapse">
          <thead><tr style="background:#f3f4f6"><th style="padding:6px;text-align:right">الفئة</th><th style="padding:6px">العدد</th><th style="padding:6px;text-align:left">الإجمالي</th></tr></thead>
          <tbody>${rowsHtml}</tbody>
        </table>
        <hr style="margin:12px 0;border:0;border-top:1px dashed #888">
        <div style="display:flex;justify-content:space-between;font-weight:bold;font-size:15px"><span>إجمالي الفعلي (${totalNotes} ورقة)</span><span>${fmt(totalAmount)} ج.م</span></div>
        <div style="display:flex;justify-content:space-between;margin-top:6px"><span>الكاش المتوقع بالنظام</span><span>${fmt(expectedCash)} ج.م</span></div>
        <div style="display:flex;justify-content:space-between;margin-top:6px;font-weight:bold"><span>الفرق</span><span>${variance >= 0 ? "+" : ""}${fmt(variance)} ج.م</span></div>
        ${notes.trim() ? `<div style="margin-top:10px;padding:8px;background:#f9fafb;border:1px solid #e5e7eb"><strong>ملاحظات:</strong> ${notes.trim()}</div>` : ""}
      </body></html>
    `);
    w.document.close();
    w.focus();
    setTimeout(() => {
      w.print();
      w.close();
    }, 200);
  };

  return (
    <div
      dir={isRtl ? "rtl" : "ltr"}
      className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/70 px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-700">
            <Banknote className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-black text-slate-900">
              {pick("جرد الفئات الورقية (تقفيل اليومية)", "Cash Denomination Count (Daily Closing)")}
            </h3>
            <p className="text-xs text-slate-500">
              {branchLabel} • {pick("يوم العمل:", "Business Day:")}{" "}
              <span className="font-mono font-semibold">{businessDate}</span>
            </p>
          </div>
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-1.5 text-xs font-black text-emerald-800">
          <span>{pick("العد الفعلي:", "Actual Count:")}</span>
          <span className="font-mono">{fmt(totalAmount)}</span>
          <span>{pick("ج.م", "EGP")}</span>
        </span>
      </div>

      {/* Main 2-column grid */}
      <div className="grid grid-cols-1 gap-5 p-5 lg:grid-cols-12">
        {/* Denominations Table */}
        <div className="lg:col-span-8 rounded-2xl border border-slate-200 overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs font-bold text-slate-600 border-b border-slate-200">
              <tr>
                <th className="px-4 py-2.5 text-start">{pick("الفئة", "Denomination")}</th>
                <th className="px-4 py-2.5 text-center">{pick("العدد (ورقة)", "Count (Notes)")}</th>
                <th className="px-4 py-2.5 text-end">{pick("الإجمالي (ج.م)", "Subtotal (EGP)")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {EGP_DENOMINATIONS.map((d) => {
                const qty = Math.max(0, Math.floor(Number(counts[d.key] || 0)));
                const subtotal = Math.round(qty * d.value * 100) / 100;
                return (
                  <tr
                    key={d.key}
                    className={`transition-colors ${qty > 0 ? "bg-emerald-50/35" : "hover:bg-slate-50/60"}`}
                  >
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-black font-mono ${d.pillClass}`}
                        >
                          <Banknote className="h-3.5 w-3.5" />
                          {pick(d.labelAr, d.labelEn)}
                        </span>
                        <span className="hidden sm:inline text-xs font-medium text-slate-500">
                          {d.subAr}
                        </span>
                      </div>
                    </td>

                    <td className="px-4 py-2">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          disabled={disabled || qty <= 0}
                          onClick={() => setQty(d.key, qty - 1)}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                          aria-label="decrease"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <input
                          type="number"
                          min={0}
                          step={1}
                          disabled={disabled}
                          value={qty}
                          onChange={(e) => setQty(d.key, Number(e.target.value))}
                          className="h-8 w-20 rounded-lg border border-slate-300 bg-white px-2 text-center font-mono text-sm font-black text-slate-900 focus:border-rose-500 focus:outline-none focus:ring-2 focus:ring-rose-500/20 disabled:opacity-60"
                        />
                        <button
                          type="button"
                          disabled={disabled}
                          onClick={() => setQty(d.key, qty + 1)}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                          aria-label="increase"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>

                    <td className="px-4 py-2.5 text-end font-mono font-black text-slate-900">
                      {fmt(subtotal)}{" "}
                      <span className="text-[11px] font-bold text-slate-500">
                        {pick("ج.م", "EGP")}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Reconciliation Summary Sidebar */}
        <div className="lg:col-span-4 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            {/* Big Total Card */}
            <div className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50 to-teal-50/60 p-4 text-center">
              <div className="text-xs font-bold text-emerald-800">
                {pick("إجمالي الجرد الفعلي (الدرج)", "Actual Drawer Total")}
              </div>
              <div className="mt-1.5 font-mono text-3xl font-black text-emerald-700">
                {fmt(totalAmount)}{" "}
                <span className="text-base font-bold">{pick("ج.م", "EGP")}</span>
              </div>
              <div className="mt-1 text-xs font-semibold text-emerald-700/80">
                {pick(`إجمالي عدد الأوراق: ${totalNotes} ورقة`, `Total notes: ${totalNotes}`)}
              </div>
            </div>

            {/* Variance Breakdown */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-600">
                  {pick("إجمالي الكاش المتوقع", "Gross Expected Cash")}
                </span>
                <span className="font-mono font-black text-slate-900">
                  {fmt(expectedCash)} {pick("ج.م", "EGP")}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-600">
                  {pick("الرصيد الافتتاحي للدرج", "Opening Drawer Cash")}
                </span>
                <span className="font-mono font-bold text-slate-700">
                  {fmt(openingCash)} {pick("ج.م", "EGP")}
                </span>
              </div>
              {dailyExpensesTotal > 0 && (
                <>
                  <div className="flex items-center justify-between text-rose-700">
                    <span className="font-bold">
                      {pick("− مصاريف اليوم للفرع", "− Branch Daily Expenses")}
                    </span>
                    <span className="font-mono font-black">
                      -{fmt(dailyExpensesTotal)} {pick("ج.م", "EGP")}
                    </span>
                  </div>
                  <div className="flex items-center justify-between border-t border-dashed border-slate-300 pt-2">
                    <span className="font-black text-slate-900">
                      {pick("= صافي إيراد اليوم (المتوقع)", "= Net Day Revenue (Expected)")}
                    </span>
                    <span className="font-mono font-black text-emerald-700">
                      {fmt(netExpectedCash)} {pick("ج.م", "EGP")}
                    </span>
                  </div>
                </>
              )}
              <div className="border-t border-slate-200 pt-2.5 flex items-center justify-between">
                <span className="font-bold text-slate-700">
                  {pick("الفرق (الزيادة / العجز)", "Variance (Over / Short)")}
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 font-mono font-black border ${
                    isBalanced
                      ? "bg-emerald-500/15 text-emerald-800 border-emerald-500/30"
                      : isOver
                        ? "bg-sky-500/15 text-sky-800 border-sky-500/30"
                        : "bg-rose-500/15 text-rose-800 border-rose-500/30"
                  }`}
                >
                  {variance >= 0 ? "+" : ""}
                  {fmt(variance)}{" "}
                  {isBalanced
                    ? pick("مطابق", "Balanced")
                    : isOver
                      ? pick("زيادة", "Over")
                      : pick("عجز", "Short")}
                </span>
              </div>
            </div>

            {/* Notes */}
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                {pick("ملاحظات مدير الفرع عند التقفيل", "Branch Manager Closing Notes")}
              </label>
              <textarea
                rows={2}
                disabled={disabled}
                value={notes}
                onChange={(e) => onChangeNotes(e.target.value)}
                placeholder={pick("أضف أي ملاحظات حول العجز أو الزيادة...", "Optional notes about over/short...")}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:border-rose-500 focus:outline-none focus:ring-2 focus:ring-rose-500/20 resize-none disabled:opacity-60"
              />
            </div>
          </div>

          {/* Actions */}
          <div className="space-y-2">
            {onApproveDay && (
              <button
                type="button"
                disabled={disabled || approving}
                onClick={onApproveDay}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-black text-white shadow-sm hover:bg-rose-700 disabled:opacity-50 cursor-pointer transition"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>{pick("اعتماد وحفظ تقفيل اليومية", "Approve & Save Daily Closing")}</span>
              </button>
            )}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handlePrint}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>{pick("طباعة جرد الدرج", "Print Count")}</span>
              </button>
              <button
                type="button"
                disabled={disabled}
                onClick={handleReset}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-rose-600 hover:bg-rose-50 disabled:opacity-40 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{pick("تفريغ العداد", "Clear")}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
