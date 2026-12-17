import { useState, useEffect } from "react";
import {
  Lock,
  Mail,
  User,
  ShieldCheck,
  ChefHat,
  Calculator,
  Boxes,
  Building2,
  Check,
  Sparkles,
  KeyRound,
  AlertCircle,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  Store,
  Eye,
  EyeOff,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { useCompanySettings } from "@/lib/settings-store";
import { useAuthStore } from "@/lib/auth-store";
import { cn } from "@/lib/utils";

interface LoginOverlayProps {
  onLoginSuccess?: () => void;
}

const SLIDER_IMAGES = [
  {
    src: "/wazeer.png",
    tag: { ar: "حلويات شرقية فاخرة", en: "Royal Confectionery" },
    title: {
      ar: "حلويات شرقية فاخرة وتراث مصري عريق",
      en: "Authentic Luxury Oriental Sweets & Heritage",
    },
    subtitle: {
      ar: "صناعة الحلويات الملكية بأجود خامات السمن البلدي والفستق الحلبي بإشراف كبار الشيفات.",
      en: "Crafting royal confectionery using pure baladi ghee and the finest pistachios under master chef supervision.",
    },
  },
  {
    src: "/wazeer1.png",
    tag: { ar: "تشكيلات الهدايا", en: "Gift Collections" },
    title: {
      ar: "علب المناسبات وضيافة الفنادق الراقية",
      en: "Luxury Event Boxes & Hotel Hospitality",
    },
    subtitle: {
      ar: "تغليف استثنائي وتشكيلات فاخرة تلبي كبرى المؤتمرات وحفلات الاستقبال في الجمهورية.",
      en: "Exquisite gift packaging and royal platters catering to prestigious hotels, banquets, and summits.",
    },
  },
  {
    src: "/wazeer2.png",
    tag: { ar: "المطبخ المركزي", en: "Central Factory" },
    title: {
      ar: "مطبخ مركزي ذكي بخطوط إنتاج مؤتمتة",
      en: "Automated Central Kitchen & Batch Precision",
    },
    subtitle: {
      ar: "تخطيط دقيق لجميع مراحل التصنيع (BOM) والتحكم الرقمي في درجات الخبز وأوزان العبوات.",
      en: "Real-time production recipes (BOM), automated ingredient distribution, and hygienic batch control.",
    },
  },
  {
    src: "/wazeer3.png",
    tag: { ar: "سلاسل الإمداد", en: "Cold Chain Supply" },
    title: {
      ar: "سلاسل إمداد مبردة ومستودعات مركزية",
      en: "Integrated Cold Hubs & Supply Chain Network",
    },
    subtitle: {
      ar: "مراقبة درجات الحرارة والأرصدة لحظة بلحظة مع تدوير المخزون (FIFO) بين المستودعات والفروع.",
      en: "Continuous cold-hub telemetry, FIFO stock rotation, and real-time automated branch replenishment.",
    },
  },
  {
    src: "/wazeer4.png",
    tag: { ar: "ذكاء تشغيلي", en: "AI Operating Layer" },
    title: {
      ar: "منظومة تخطيط الموارد المدعومة بالذكاء الاصطناعي",
      en: "AI-First Enterprise Resource Planning",
    },
    subtitle: {
      ar: "وكلاء تشغيليون متخصصون للمبيعات والمشتريات والمخازن لتحليل الطلب وأتمتة القرارات.",
      en: "Autonomous AI sentinels across sales, finance, and logistics providing predictive insights and decision support.",
    },
  },
  {
    src: "/wazeer5.png",
    tag: { ar: "انتشار الفروع", en: "Nationwide Reach" },
    title: {
      ar: "شبكة فروع واسعة وخدمة توريد متكاملة",
      en: "Extensive Branch Network & Daily Logistics",
    },
    subtitle: {
      ar: "ربط رقمي لحظي بين فروع الكوربة والمعادي والتجمع والساحل لتحديث المبيعات فورا.",
      en: "Instant point-of-sale synchronization across Korba, Maadi, New Cairo, and North Coast outlets.",
    },
  },
];

export function LoginOverlay({ onLoginSuccess }: LoginOverlayProps) {
  const { pick, dir, lang } = useI18n();
  const { settings } = useCompanySettings();
  const { loginAsync } = useAuthStore();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // Slider state
  const [activeSlide, setActiveSlide] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  // Auto-slide every 5 seconds unless paused
  useEffect(() => {
    if (isPaused) return;
    const interval = setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % SLIDER_IMAGES.length);
    }, 5000);
    return () => clearInterval(interval);
  }, [isPaused]);

  const handleNext = () => {
    setActiveSlide((prev) => (prev + 1) % SLIDER_IMAGES.length);
  };

  const handlePrev = () => {
    setActiveSlide((prev) => (prev - 1 + SLIDER_IMAGES.length) % SLIDER_IMAGES.length);
  };

  const companyLogo = settings.logoUrl;
  const companyName = lang === "ar" ? settings.nameAr : settings.nameEn;

  const handleManualLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    const ok = await loginAsync(email, password);
    setLoading(false);
    if (ok) {
      onLoginSuccess?.();
    } else {
      setError(
        pick(
          "البريد الإلكتروني أو كلمة المرور غير صحيحة.",
          "Invalid email or password."
        )
      );
    }
  };

  const currentSlide = SLIDER_IMAGES[activeSlide] ?? SLIDER_IMAGES[0]!;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/85 backdrop-blur-md p-3 sm:p-4 overflow-hidden select-none [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
      dir={dir}
    >
      {/* Expanded wide container (max-w-6xl on desktop, max-w-7xl on XL) - No scrollbar */}
      <div className="w-full max-w-6xl xl:max-w-7xl my-auto grid lg:grid-cols-12 rounded-3xl border border-border/50 bg-card shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* ============================================================ */}
        {/* Left Side (Desktop): Extended Image Slider Showcase (8 cols) */}
        {/* ============================================================ */}
        <div
          className="lg:col-span-7 xl:col-span-8 relative flex flex-col justify-between p-5 sm:p-7 text-white min-h-[300px] lg:min-h-[580px] overflow-hidden select-none bg-zinc-950"
          onMouseEnter={() => setIsPaused(true)}
          onMouseLeave={() => setIsPaused(false)}
        >
          {/* Background Images Slider with object-contain */}
          {SLIDER_IMAGES.map((item, idx) => {
            const isActive = idx === activeSlide;
            return (
              <div
                key={item.src}
                className={cn(
                  "absolute inset-0 transition-opacity duration-1000 ease-in-out flex items-center justify-center",
                  isActive ? "opacity-100 z-0" : "opacity-0 -z-10 pointer-events-none"
                )}
              >
                {/* Subtle ambient blur of the same image */}
                <img
                  src={item.src}
                  alt=""
                  aria-hidden="true"
                  className="absolute inset-0 w-full h-full object-cover blur-2xl opacity-30 scale-110"
                />

                {/* Primary full image in contain format - uncropped */}
                <div className="absolute inset-0 flex items-center justify-center p-6 sm:p-10 lg:p-12 pb-24 sm:pb-28">
                  <img
                    src={item.src}
                    alt={pick(item.title.ar, item.title.en)}
                    className={cn(
                      "w-full h-full object-contain drop-shadow-[0_25px_50px_rgba(0,0,0,0.85)] transition-all duration-700 ease-out",
                      isActive ? "scale-100 opacity-100" : "scale-95 opacity-0"
                    )}
                  />
                </div>

                {/* Dark Gradient Overlay for Maximum Readability */}
                <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/35 to-black/40 pointer-events-none" />
                <div className="absolute inset-0 bg-gradient-to-r from-black/60 via-transparent to-black/40 pointer-events-none" />
              </div>
            );
          })}

          {/* Top Bar: Slider Counter & Play/Pause */}
          <div className="relative z-10 flex items-center justify-end">
            <div className="flex items-center gap-1.5 rounded-full bg-black/50 backdrop-blur-md border border-white/20 px-2.5 py-1 text-xs text-white shadow-lg">
              <span className="font-mono text-xs font-bold text-amber-400">0{activeSlide + 1}</span>
              <span className="text-white/40">/</span>
              <span className="font-mono text-xs text-white/60">0{SLIDER_IMAGES.length}</span>
              <button
                type="button"
                onClick={() => setIsPaused((prev) => !prev)}
                className="ms-1 p-0.5 rounded-full hover:bg-white/20 text-white/80 hover:text-white transition-colors"
                title={isPaused ? pick("تشغيل العرض التلقائي", "Resume Autoplay") : pick("إيقاف مؤقت", "Pause Autoplay")}
              >
                {isPaused ? <Play className="size-3 fill-current" /> : <Pause className="size-3 fill-current" />}
              </button>
            </div>
          </div>

          {/* Middle/Bottom: Active Slide Caption & Navigation */}
          <div className="relative z-10 space-y-3 pt-6 sm:pt-12">
            {/* Tag Badge */}
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-500/20 backdrop-blur-md border border-amber-400/40 text-amber-300 text-[11px] font-bold">
              <Sparkles className="size-2.5" />
              <span>{pick(currentSlide.tag.ar, currentSlide.tag.en)}</span>
            </div>

            {/* Slide Title & Subtitle */}
            <div className="space-y-1.5">
              <h3 className="text-lg sm:text-xl lg:text-2xl font-black text-white tracking-tight leading-snug drop-shadow-md">
                {pick(currentSlide.title.ar, currentSlide.title.en)}
              </h3>
              <p className="text-xs sm:text-sm text-white/90 leading-relaxed max-w-xl drop-shadow line-clamp-2 sm:line-clamp-none">
                {pick(currentSlide.subtitle.ar, currentSlide.subtitle.en)}
              </p>
            </div>

            {/* Navigation Dots & Arrow Buttons */}
            <div className="flex items-center justify-between pt-1">
              {/* Dots Indicator */}
              <div className="flex items-center gap-1.5">
                {SLIDER_IMAGES.map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setActiveSlide(idx)}
                    className={cn(
                      "h-1.5 rounded-full transition-all duration-300 cursor-pointer",
                      idx === activeSlide
                        ? "w-7 bg-amber-400 shadow-sm"
                        : "w-2 bg-white/40 hover:bg-white/70"
                    )}
                    title={`Slide ${idx + 1}`}
                  />
                ))}
              </div>

              {/* Prev / Next Arrows */}
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handlePrev}
                  className="size-8 rounded-full bg-black/50 hover:bg-white/20 border border-white/25 text-white flex items-center justify-center backdrop-blur-md transition-colors shadow-md hover:scale-105 active:scale-95 cursor-pointer"
                  title={pick("السابق", "Previous")}
                >
                  {dir === "rtl" ? <ChevronRight className="size-3.5" /> : <ChevronLeft className="size-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={handleNext}
                  className="size-8 rounded-full bg-black/50 hover:bg-white/20 border border-white/25 text-white flex items-center justify-center backdrop-blur-md transition-colors shadow-md hover:scale-105 active:scale-95 cursor-pointer"
                  title={pick("التالي", "Next")}
                >
                  {dir === "rtl" ? <ChevronLeft className="size-3.5" /> : <ChevronRight className="size-3.5" />}
                </button>
              </div>
            </div>

            {/* Developer Credit Footer */}
            <div className="pt-2.5 border-t border-white/15 flex items-center justify-between text-[10px] text-white/75">
              <a
                href="https://odooteams.com"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 hover:text-white transition-colors group underline-offset-4 hover:underline"
                title="https://odooteams.com"
              >
                <span>Developer: Mr.Hafez Rahim</span>
                <ExternalLink className="size-2.5 text-white/70 group-hover:text-white transition-colors shrink-0" />
              </a>
              <span className="text-white/50 font-mono">Wazeer El-Helw ERP v1.0</span>
            </div>
          </div>
        </div>

        {/* ============================================================ */}
        {/* Right Side: Clean Professional Login Form */}
        {/* ============================================================ */}
        <div className="lg:col-span-5 xl:col-span-4 p-6 sm:p-8 space-y-4 bg-card flex flex-col justify-center">
          <div>
            {/* Form Header - Centered with Logo */}
            <div className="flex flex-col items-center text-center pb-2">
              {companyLogo ? (
                <div className="mb-2.5 p-2 px-3.5 rounded-2xl bg-white shadow-xs border border-border/50 inline-flex items-center justify-center">
                  <img
                    src={companyLogo}
                    alt={companyName}
                    className="h-9 sm:h-10 w-auto max-w-[130px] object-contain"
                  />
                </div>
              ) : (
                <div className="mb-2.5 px-3.5 py-2 rounded-2xl bg-primary/10 border border-primary/20 inline-flex items-center justify-center">
                  <span className="text-sm font-black text-primary">{companyName}</span>
                </div>
              )}
              <h1 className="text-xl font-black text-foreground tracking-tight">
                {pick("تسجيل الدخول للنظام", "Sign In to ERP Workspace")}
              </h1>
              <p className="text-xs text-muted-foreground mt-1 max-w-xs">
                {pick(
                  "أدخل بريدك الإلكتروني وكلمة المرور للدخول إلى المنظومة",
                  "Enter your credentials to securely access your workspace"
                )}
              </p>
            </div>

            {error && (
              <div className="mt-3 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 text-xs font-semibold flex items-center gap-2">
                <AlertCircle className="size-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Form */}
            <form onSubmit={handleManualLogin} className="space-y-3.5 mt-4">
              <div>
                <label className="block text-xs font-bold text-foreground mb-1">
                  {pick("اسم المستخدم أو البريد الإلكتروني", "Username or Email")}
                </label>
                <div className="relative">
                  <User className="absolute start-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                  <input
                    type="text"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={pick("البريد الإلكتروني أو اسم المستخدم", "user@company.com")}
                    className="w-full rounded-xl border border-border/80 bg-secondary/40 ps-9 pe-3 py-2 text-xs font-medium outline-none focus:border-primary focus:bg-card focus:ring-2 focus:ring-primary/10 transition-all text-foreground placeholder:text-muted-foreground/60"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground mb-1">
                  {pick("كلمة المرور", "Password")}
                </label>
                <div className="relative">
                  <Lock className="absolute start-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-xl border border-border/80 bg-secondary/40 ps-9 pe-10 py-2 text-xs font-medium outline-none focus:border-primary focus:bg-card focus:ring-2 focus:ring-primary/10 transition-all text-foreground placeholder:text-muted-foreground/60"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute end-2.5 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-foreground focus:outline-none transition-colors rounded-lg hover:bg-muted/60 cursor-pointer"
                    title={showPassword ? pick("إخفاء كلمة المرور", "Hide password") : pick("إظهار كلمة المرور", "Show password")}
                    tabIndex={-1}
                  >
                    {showPassword ? (
                      <EyeOff className="size-4" />
                    ) : (
                      <Eye className="size-4" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 rounded-xl bg-primary text-primary-foreground text-xs font-bold shadow-md hover:opacity-95 active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer mt-2"
              >
                <KeyRound className="size-4" />
                <span>{loading ? pick("جاري التحقق...", "Signing in...") : pick("تسجيل الدخول", "Sign In")}</span>
              </button>
            </form>

            <div className="mt-6 pt-4 border-t border-border/50 text-center">
              <p className="text-[11px] text-muted-foreground/80">
                {pick(
                  "منظومة تخطيط موارد المؤسسة الموحدة • وزير الحلو",
                  "Unified Enterprise Resource Planning • Wazeer El-Helw"
                )}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
