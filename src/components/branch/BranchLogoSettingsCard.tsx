import { useEffect, useRef, useState } from "react";
import { Upload, RotateCcw, Image as ImageIcon, CheckCircle2, Sparkles, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useI18n } from "@/lib/i18n";
import { useCompanySettings } from "@/lib/settings-store";
import {
  compressBranchLogoFile,
  fetchBranchLogos,
  readCachedBranchLogos,
  resolveBranchReceiptLogo,
  saveBranchLogo,
  type BranchLogoMap,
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
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    fetchBranchLogos().then((map) => {
      if (active) setBranchLogos(map);
    });
    return () => {
      active = false;
    };
  }, [branchId, branchCode]);

  const { logoUrl: activeLogoUrl, isCustomBranchLogo } = resolveBranchReceiptLogo(
    [branchId, branchCode],
    branchLogos,
    settings.logoUrl
  );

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
      if (res.ok) {
        toast.success(
          pick(
            `تم حفظ لوجو ريسيت "${branchNameAr}" بنجاح`,
            `Receipt logo saved for "${branchNameEn}"`
          )
        );
      } else {
        toast.warning(
          pick(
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

  const handleResetToDefault = async () => {
    setBusy(true);
    try {
      const res = await saveBranchLogo({
        branchId,
        branchCode,
        logoUrl: null,
      });
      setBranchLogos(res.map);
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

  return (
    <div className="rounded-2xl border border-border/70 bg-card p-5 sm:p-6 shadow-sm space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-border/60 pb-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <ImageIcon className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-black text-foreground">
              {pick("لوجو الريسيت الخاص بالفرع", "Branch POS Receipt Logo")}
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              {pick(
                "ارفع لوجو مخصص يظهر في إيصالات نقاط البيع (Online & Offline) لهذا الفرع. إذا لم يتم رفع لوجو، يُستخدم تلقائياً لوجو الشركة الرئيسي المرفوع في لوحة الأدمن.",
                "Upload a custom logo shown on Online & Offline POS receipts for this branch. If empty, the default Admin Dashboard company logo is used automatically."
              )}
            </p>
          </div>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold shrink-0 ${
            isCustomBranchLogo
              ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30"
              : "bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/30"
          }`}
        >
          {isCustomBranchLogo ? (
            <>
              <CheckCircle2 className="w-3.5 h-3.5" />
              {pick("لوجو مخصص للفرع", "Custom Branch Logo")}
            </>
          ) : (
            <>
              <Sparkles className="w-3.5 h-3.5" />
              {pick("لوجو الشركة الافتراضي", "Default Admin Logo")}
            </>
          )}
        </span>
      </div>

      <div className="grid gap-6 md:grid-cols-2 items-start">
        {/* Upload & Actions */}
        <div className="space-y-4">
          <div className="rounded-xl border border-border/60 bg-muted/30 p-4 space-y-2">
            <div className="text-xs font-bold text-muted-foreground">
              {pick("الفرع المحدد حالياً", "Selected Branch")}
            </div>
            <div className="text-sm font-black text-foreground">
              {pick(branchNameAr, branchNameEn)}
            </div>
            {branchCode && (
              <div className="text-[11px] font-mono text-muted-foreground">
                Code: {branchCode}
              </div>
            )}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/svg+xml"
            className="hidden"
            onChange={handleFileChange}
          />

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground shadow-sm hover:bg-primary/90 disabled:opacity-60 transition cursor-pointer"
            >
              {busy ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Upload className="w-4 h-4" />
              )}
              {isCustomBranchLogo
                ? pick("تغيير لوجو الفرع", "Change Branch Logo")
                : pick("رفع لوجو للفرع", "Upload Branch Logo")}
            </button>

            {isCustomBranchLogo && (
              <button
                type="button"
                disabled={busy}
                onClick={handleResetToDefault}
                className="inline-flex items-center gap-2 rounded-xl border border-destructive/40 bg-destructive/5 px-4 py-2.5 text-sm font-bold text-destructive hover:bg-destructive/10 disabled:opacity-60 transition cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                {pick("حذف والرجوع للوجو الرئيسي", "Reset to Default Logo")}
              </button>
            )}
          </div>

          <p className="text-[11px] text-muted-foreground leading-relaxed">
            {pick(
              "الصيغ المدعومة: PNG (يفضّل خلفية شفافة)، JPG، WebP، SVG. يتم تحسين حجم الصورة تلقائياً لتظهر بوضوح على الطابعات الحرارية 80mm.",
              "Supported formats: PNG (transparent recommended), JPG, WebP, SVG. Images are auto-resized for crisp 80mm thermal receipt printing."
            )}
          </p>
        </div>

        {/* Live 80mm Receipt Header Preview */}
        <div className="space-y-2">
          <div className="text-xs font-bold text-muted-foreground">
            {pick("معاينة رأس الريسيت الحراري (80mm)", "80mm Thermal Receipt Preview")}
          </div>
          <div className="mx-auto max-w-[300px] rounded-xl border border-dashed border-zinc-400 bg-white p-4 text-center text-black shadow-sm space-y-1.5">
            {activeLogoUrl ? (
              <div className="flex justify-center mb-1.5">
                <img
                  src={activeLogoUrl}
                  alt={pick(branchNameAr, branchNameEn)}
                  className="h-14 w-auto max-w-[180px] object-contain"
                />
              </div>
            ) : (
              <div className="mx-auto flex h-12 w-32 items-center justify-center rounded-lg border border-dashed border-zinc-300 text-[10px] text-zinc-400">
                {pick("لا يوجد لوجو", "No logo")}
              </div>
            )}
            <div className="text-sm font-black">
              {settings.nameAr || "شركة وزير الحلو للحلويات والمواد الغذائية"}
            </div>
            <div className="text-[10px] font-bold text-zinc-700">
              {settings.nameEn || "Wazeer El-Helw Pastry & Desserts"}
            </div>
            <div className="text-[10px] font-bold text-zinc-900">
              {pick(branchNameAr, branchNameEn)}
            </div>
            <div className="text-[9px] text-zinc-500 border-t border-dashed border-zinc-300 pt-1.5 mt-1.5">
              {pick("نموذج معاينة فقط — يظهر تلقائياً عند الطباعة", "Preview only — applied automatically when printing")}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
