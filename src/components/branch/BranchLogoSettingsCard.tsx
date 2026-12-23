import { useEffect, useRef, useState } from "react";
import {
  Upload,
  RotateCcw,
  Image as ImageIcon,
  CheckCircle2,
  Sparkles,
  Loader2,
  Save,
  Type,
} from "lucide-react";
import { toast } from "sonner";
import { useI18n } from "@/lib/i18n";
import { useCompanySettings } from "@/lib/settings-store";
import {
  compressBranchLogoFile,
  fetchBranchReceiptData,
  normalizeBranchLogoKey,
  readCachedBranchLogos,
  readCachedBranchReceiptBranding,
  resolveBranchReceiptBranding,
  saveBranchLogo,
  saveBranchReceiptText,
  type BranchLogoMap,
  type BranchReceiptBrandingMap,
} from "@/lib/branch-logos";

interface BranchLogoSettingsCardProps {
  branchId: string;
  branchCode?: string | null;
  branchNameAr: string;
  branchNameEn: string;
}

export function BranchLogoSettingsCard({
  branchId,
  branchCode,
  branchNameAr,
  branchNameEn,
}: BranchLogoSettingsCardProps) {
  const { pick } = useI18n();
  const { settings } = useCompanySettings();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [branchLogos, setBranchLogos] = useState<BranchLogoMap>(() => readCachedBranchLogos());
  const [branchBranding, setBranchBranding] = useState<BranchReceiptBrandingMap>(() =>
    readCachedBranchReceiptBranding()
  );
  const [busy, setBusy] = useState(false);

  // Editable text fields for the current branch receipt
  const [nameAr, setNameAr] = useState("");
  const [nameEn, setNameEn] = useState("");
  const [branchSubtitle, setBranchSubtitle] = useState("");
  const [phone, setPhone] = useState("");
  const [footerText, setFooterText] = useState("");

  const syncFormFromMap = (map: BranchReceiptBrandingMap) => {
    const entry =
      map[normalizeBranchLogoKey(branchId)] ||
      (branchCode ? map[normalizeBranchLogoKey(branchCode)] : undefined);
    setNameAr(entry?.nameAr || "");
    setNameEn(entry?.nameEn || "");
    setBranchSubtitle(entry?.branchSubtitle || "");
    setPhone(entry?.phone || "");
    setFooterText(entry?.footerText || "");
  };

  useEffect(() => {
    let active = true;
    syncFormFromMap(branchBranding);
    fetchBranchReceiptData().then(({ logos, branding }) => {
      if (!active) return;
      setBranchLogos(logos);
      setBranchBranding(branding);
      syncFormFromMap(branding);
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [branchId, branchCode]);

  const resolved = resolveBranchReceiptBranding(
    [branchId, branchCode],
    branchLogos,
    branchBranding,
    {
      logoUrl: settings.logoUrl,
      nameAr: settings.nameAr || "شركة وزير الحلو للحلويات والمواد الغذائية",
      nameEn: settings.nameEn || "Wazeer El-Helw Pastry & Desserts",
      branchSubtitle: pick(branchNameAr, branchNameEn),
      phone: settings.phone || "+20 100 112 0000",
      footerText: "",
    }
  );

  // Live preview reflects what the user is typing before even hitting Save
  const previewNameAr = nameAr.trim() || resolved.nameAr;
  const previewNameEn = nameEn.trim() || resolved.nameEn;
  const previewSubtitle = branchSubtitle.trim() || resolved.branchSubtitle;
  const previewPhone = phone.trim() || resolved.phone;
  const previewFooter = footerText.trim() || resolved.footerText;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setBusy(true);
    try {
      const compressed = await compressBranchLogoFile(file);
      const res = await saveBranchLogo({
        branchId,
        branchCode,
        logoUrl: compressed,
      });
      setBranchLogos(res.map);
      setBranchBranding(res.branding);
      if (res.ok) {
        toast.success(
          pick(
            `تم حفظ لوجو ريسيت "${branchNameAr}" في قاعدة البيانات بنجاح`,
            `Receipt logo saved to database for "${branchNameEn}"`
          )
        );
      } else {
        toast.warning(
          res.error
            ? pick(`فشل الحفظ في قاعدة البيانات: ${res.error}`, `Database save failed: ${res.error}`)
            : pick(
                "تم حفظ اللوجو محلياً؛ تعذّرت المزامنة مع السحابة",
                "Logo saved locally; cloud sync failed"
              )
        );
      }
    } catch (err: any) {
      toast.error(err?.message || pick("فشل رفع الصورة", "Failed to upload logo"));
    } finally {
      setBusy(false);
    }
  };

  const handleResetLogo = async () => {
    setBusy(true);
    try {
      const res = await saveBranchLogo({
        branchId,
        branchCode,
        logoUrl: null,
      });
      setBranchLogos(res.map);
      setBranchBranding(res.branding);
      toast.success(
        pick(
          "تم حذف لوجو الفرع والرجوع تلقائياً للوجو الشركة الرئيسي",
          "Branch logo removed; reverted to default company logo"
        )
      );
    } catch (err: any) {
      toast.error(err?.message || pick("تعذر إعادة التعيين", "Failed to reset logo"));
    } finally {
      setBusy(false);
    }
  };

  const handleSaveText = async () => {
    setBusy(true);
    try {
      const res = await saveBranchReceiptText({
        branchId,
        branchCode,
        nameAr,
        nameEn,
        branchSubtitle,
        phone,
        footerText,
      });
      setBranchBranding(res.branding);
      setBranchLogos(res.logos);
      if (res.ok) {
        toast.success(
          pick(
            `تم حفظ نصوص واسم الريسيت لفرع "${branchNameAr}" في قاعدة البيانات`,
            `Receipt name & text saved to database for "${branchNameEn}"`
          )
        );
      } else {
        toast.warning(
          res.error
            ? pick(`فشل الحفظ في قاعدة البيانات: ${res.error}`, `Database save failed: ${res.error}`)
            : pick(
                "تم الحفظ محلياً؛ تعذّرت المزامنة مع السحابة",
                "Saved locally; cloud sync failed"
              )
        );
      }
    } catch (err: any) {
      toast.error(err?.message || pick("فشل حفظ النصوص", "Failed to save text"));
    } finally {
      setBusy(false);
    }
  };

  const handleResetText = async () => {
    setBusy(true);
    try {
      setNameAr("");
      setNameEn("");
      setBranchSubtitle("");
      setPhone("");
      setFooterText("");
      const res = await saveBranchReceiptText({
        branchId,
        branchCode,
        nameAr: "",
        nameEn: "",
        branchSubtitle: "",
        phone: "",
        footerText: "",
      });
      setBranchBranding(res.branding);
      setBranchLogos(res.logos);
      toast.success(
        pick(
          "تم مسح النصوص المخصصة والرجوع لبيانات الشركة الرئيسية",
          "Custom text cleared; reverted to default company details"
        )
      );
    } catch (err: any) {
      toast.error(err?.message || pick("تعذر إعادة التعيين", "Failed to reset text"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-2xl border border-border/70 bg-card p-5 sm:p-6 shadow-sm space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-border/60 pb-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <ImageIcon className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-black text-foreground">
              {pick("لوجو واسم ونصوص الريسيت للفرع", "Branch POS Receipt Logo, Name & Text")}
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              {pick(
                "ارفع لوجو وعدّل الاسم والنصوص الظاهرة على إيصالات نقاط البيع (Online & Offline) لهذا الفرع. أي حقل تتركه فارغاً سيستخدم تلقائياً بيانات الشركة الرئيسية.",
                "Upload a logo and customize the name & text shown on Online & Offline POS receipts for this branch. Any blank field falls back to the Admin Dashboard company defaults."
              )}
            </p>
          </div>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold shrink-0 ${
            resolved.isCustomBranchLogo || resolved.hasCustomText
              ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30"
              : "bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/30"
          }`}
        >
          {resolved.isCustomBranchLogo || resolved.hasCustomText ? (
            <>
              <CheckCircle2 className="w-3.5 h-3.5" />
              {pick("تخصيص مفعّل للفرع", "Custom Branch Branding")}
            </>
          ) : (
            <>
              <Sparkles className="w-3.5 h-3.5" />
              {pick("إعدادات الشركة الافتراضية", "Default Admin Branding")}
            </>
          )}
        </span>
      </div>

      <div className="grid gap-6 lg:grid-cols-2 items-start">
        {/* Controls Column */}
        <div className="space-y-5">
          {/* Logo Upload Box */}
          <div className="rounded-xl border border-border/60 bg-muted/30 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-black text-foreground">
                  {pick("1. لوجو الفرع", "1. Branch Logo")}
                </div>
                <div className="text-[11px] text-muted-foreground">
                  {pick(branchNameAr, branchNameEn)}
                  {branchCode ? ` • ${branchCode}` : ""}
                </div>
              </div>
              <span className="text-[10px] font-bold text-muted-foreground">
                {resolved.isCustomBranchLogo
                  ? pick("مخصص", "Custom")
                  : pick("افتراضي", "Default")}
              </span>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/svg+xml"
              className="hidden"
              onChange={handleFileChange}
            />

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-xs font-bold text-primary-foreground shadow-sm hover:bg-primary/90 disabled:opacity-60 transition cursor-pointer"
              >
                {busy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5" />
                )}
                {resolved.isCustomBranchLogo
                  ? pick("تغيير اللوجو", "Change Logo")
                  : pick("رفع لوجو", "Upload Logo")}
              </button>

              {resolved.isCustomBranchLogo && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleResetLogo}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-destructive/40 bg-destructive/5 px-3 py-2 text-xs font-bold text-destructive hover:bg-destructive/10 disabled:opacity-60 transition cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  {pick("إزالة اللوجو", "Remove Logo")}
                </button>
              )}
            </div>
          </div>

          {/* Editable Receipt Name & Text Fields */}
          <div className="rounded-xl border border-border/60 bg-muted/20 p-4 space-y-3.5">
            <div className="flex items-center gap-2">
              <Type className="w-4 h-4 text-primary" />
              <span className="text-xs font-black text-foreground">
                {pick("2. الاسم والنصوص الظاهرة في الريسيت", "2. Receipt Name & Text")}
              </span>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-bold text-muted-foreground mb-1">
                  {pick("اسم العلامة / الشركة (عربي)", "Brand / Company Name (Arabic)")}
                </label>
                <input
                  type="text"
                  value={nameAr}
                  onChange={(e) => setNameAr(e.target.value)}
                  placeholder={settings.nameAr || "شركة وزير الحلو للحلويات والمواد الغذائية"}
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm font-bold text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-muted-foreground mb-1">
                  {pick("اسم العلامة / الشركة (إنجليزي)", "Brand / Company Name (English)")}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={nameEn}
                  onChange={(e) => setNameEn(e.target.value)}
                  placeholder={settings.nameEn || "Wazeer El-Helw Sweets & Food Industries"}
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm font-semibold text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-muted-foreground mb-1">
                  {pick("اسم أو عنوان الفرع على الريسيت (اختياري)", "Branch Title / Address (optional)")}
                </label>
                <input
                  type="text"
                  value={branchSubtitle}
                  onChange={(e) => setBranchSubtitle(e.target.value)}
                  placeholder={pick(branchNameAr, branchNameEn)}
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm font-semibold text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-muted-foreground mb-1">
                  {pick("رقم الهاتف على الريسيت (اختياري)", "Receipt Phone Number (optional)")}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder={settings.phone || "+20 100 112 0000"}
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm font-mono text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-muted-foreground mb-1">
                  {pick("نص إضافي أسفل الريسيت (اختياري)", "Footer / Extra Text (optional)")}
                </label>
                <textarea
                  rows={2}
                  value={footerText}
                  onChange={(e) => setFooterText(e.target.value)}
                  placeholder={pick("مثال: شكراً لزيارتكم — نرحب بكم دائماً", "e.g., Thank you for your visit!")}
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm font-medium text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-primary/30 resize-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                disabled={busy}
                onClick={handleSaveText}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60 transition cursor-pointer"
              >
                {busy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                {pick("حفظ الاسم والنصوص", "Save Name & Text")}
              </button>

              {resolved.hasCustomText && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleResetText}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-background px-3 py-2 text-xs font-bold text-muted-foreground hover:text-destructive hover:border-destructive/40 disabled:opacity-60 transition cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  {pick("الرجوع للافتراضي", "Reset Text")}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Live 80mm Receipt Header Preview */}
        <div className="space-y-2 lg:sticky lg:top-6">
          <div className="text-xs font-bold text-muted-foreground">
            {pick("معاينة رأس الريسيت الحراري (80mm)", "80mm Thermal Receipt Preview")}
          </div>
          <div className="mx-auto max-w-[320px] rounded-xl border border-dashed border-zinc-400 bg-white p-4 text-center text-black shadow-sm space-y-1.5">
            {resolved.logoUrl ? (
              <div className="flex justify-center mb-1.5">
                <img
                  src={resolved.logoUrl}
                  alt={previewNameAr}
                  className="h-14 w-auto max-w-[180px] object-contain"
                />
              </div>
            ) : (
              <div className="mx-auto flex h-12 w-32 items-center justify-center rounded-lg border border-dashed border-zinc-300 text-[10px] text-zinc-400">
                {pick("لا يوجد لوجو", "No logo")}
              </div>
            )}
            <div className="text-sm font-black leading-snug">{previewNameAr}</div>
            <div className="text-[10px] font-bold text-zinc-700">{previewNameEn}</div>
            <div className="text-[10px] font-bold text-zinc-900">{previewSubtitle}</div>
            {previewPhone && (
              <div className="text-[10px] font-mono text-zinc-700">Tel: {previewPhone}</div>
            )}
            <div className="text-[9px] text-zinc-500 border-t border-dashed border-zinc-300 pt-1.5 mt-2">
              {previewFooter ||
                pick("نموذج معاينة فقط — يظهر تلقائياً عند الطباعة", "Preview only — applied automatically when printing")}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
