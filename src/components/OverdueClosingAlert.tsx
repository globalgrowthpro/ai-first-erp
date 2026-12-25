import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  AlertTriangle,
  Clock,
  Volume2,
  VolumeX,
  X,
  ArrowUpRight,
  BellRing,
  RefreshCw,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const TWO_HOURS_MS = 2 * 60 * 60 * 1000;
const SNOOZE_KEY = "wazeer_admin_overdue_alert_snooze_until";
const MUTE_KEY = "wazeer_admin_overdue_alert_muted";

export interface OverdueClosingItem {
  key: string;
  branchId: string;
  branchName: string;
  managerName: string;
  type: "business_day" | "shift";
  label: string;
  hoursOpen: number;
  severity: "rose" | "amber";
}

function playAlertChime() {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [659.25, 880, 1046.5];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, ctx.currentTime + idx * 0.14);
      gain.gain.setValueAtTime(0.001, ctx.currentTime + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.16, ctx.currentTime + idx * 0.14 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.14 + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + idx * 0.14);
      osc.stop(ctx.currentTime + idx * 0.14 + 0.38);
    });
  } catch {
    // Ignore autoplay restrictions gracefully
  }
}

export function OverdueClosingAlert({ enabled }: { enabled: boolean }) {
  const { lang, pick, dir } = useI18n();
  const navigate = useNavigate();

  const [items, setItems] = useState<OverdueClosingItem[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [muted, setMuted] = useState<boolean>(() => {
    try {
      return localStorage.getItem(MUTE_KEY) === "1";
    } catch {
      return false;
    }
  });
  const [refreshing, setRefreshing] = useState(false);
  const timerRef = useRef<number | null>(null);

  const toggleMute = () => {
    setMuted((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(MUTE_KEY, next ? "1" : "0");
      } catch {}
      if (!next) playAlertChime();
      return next;
    });
  };

  const checkOverdue = useCallback(
    async (allowPopup: boolean) => {
      if (!enabled) return;
      try {
        const cutoff48hIso = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();
        const [brRes, dayRes, shfRes] = await Promise.all([
          supabase.from("branches").select("id, code, name_ar, name_en, manager_name"),
          supabase
            .from("pos_business_days")
            .select("id, branch_id, business_date, status, opened_at, scheduled_end")
            .eq("status", "open"),
          supabase
            .from("pos_shifts")
            .select("id, branch_id, shift_number, cashier_name, status, opened_at")
            .eq("status", "open")
            .gte("opened_at", cutoff48hIso)
            .order("opened_at", { ascending: false }),
        ]);

        const branches = Array.isArray(brRes.data) ? brRes.data : [];
        const findBranch = (rawId?: string | null) => {
          const key = String(rawId || "").trim().toLowerCase();
          return branches.find(
            (b: any) =>
              String(b.id || "").toLowerCase() === key ||
              String(b.code || "").toLowerCase() === key
          );
        };

        const nowMs = Date.now();
        const todayCairo = new Intl.DateTimeFormat("en-CA", {
          timeZone: "Africa/Cairo",
        }).format(new Date());

        const overdue: OverdueClosingItem[] = [];

        // 1. Overdue open business days
        for (const d of Array.isArray(dayRes.data) ? dayRes.data : []) {
          const openedMs = d.opened_at ? new Date(d.opened_at).getTime() : nowMs;
          const schedEndMs = d.scheduled_end ? new Date(d.scheduled_end).getTime() : 0;
          const hoursOpen = Math.max(1, Math.floor((nowMs - openedMs) / (1000 * 60 * 60)));
          const isPastDate = d.business_date && String(d.business_date) < todayCairo;
          const isPastEnd = schedEndMs > 0 && nowMs > schedEndMs + 30 * 60 * 1000;
          if (!isPastDate && !isPastEnd && hoursOpen < 12) continue;

          const br = findBranch(d.branch_id);
          const brName = br
            ? pick(br.name_ar || br.code, br.name_en || br.name_ar || br.code)
            : String(d.branch_id || "—");
          const mgr = br?.manager_name || pick("مدير الفرع", "Branch Manager");
          const label = isPastDate
            ? pick(`يوم عمل (${d.business_date}) لم يُقفل`, `Open day (${d.business_date})`)
            : pick(`يوم عمل مفتوح منذ ${hoursOpen} ساعة`, `Open day for ${hoursOpen}h`);

          overdue.push({
            key: `day-${d.id}`,
            branchId: String(d.branch_id || ""),
            branchName: brName,
            managerName: mgr,
            type: "business_day",
            label,
            hoursOpen,
            severity: "rose",
          });
        }

        // 2. Overdue open shifts
        for (const s of Array.isArray(shfRes.data) ? shfRes.data : []) {
          const openedMs = s.opened_at ? new Date(s.opened_at).getTime() : nowMs;
          const hoursOpen = Math.max(1, Math.floor((nowMs - openedMs) / (1000 * 60 * 60)));
          const openedDateCairo = s.opened_at
            ? new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" }).format(
                new Date(s.opened_at)
              )
            : todayCairo;
          const isPastDate = openedDateCairo < todayCairo;
          if (!isPastDate && hoursOpen < 10) continue;

          const br = findBranch(s.branch_id);
          const brName = br
            ? pick(br.name_ar || br.code, br.name_en || br.name_ar || br.code)
            : String(s.branch_id || "—");
          const mgr = s.cashier_name || br?.manager_name || pick("الكاشير", "Cashier");
          const shfRef = s.shift_number ? `#${String(s.shift_number).slice(-8)}` : "";
          const label = pick(
            `وردية ${shfRef} لم تُقفل (${hoursOpen} س)`.replace(/\s+/g, " "),
            `Shift ${shfRef} open (${hoursOpen}h)`.replace(/\s+/g, " ")
          );

          overdue.push({
            key: `shf-${s.id}`,
            branchId: String(s.branch_id || ""),
            branchName: brName,
            managerName: mgr,
            type: "shift",
            label,
            hoursOpen,
            severity: isPastDate || hoursOpen >= 16 ? "rose" : "amber",
          });
        }

        // Sort oldest / most urgent first
        overdue.sort((a, b) => b.hoursOpen - a.hoursOpen);
        setItems(overdue);

        if (allowPopup && overdue.length > 0) {
          let snoozedUntil = 0;
          try {
            snoozedUntil = Number(localStorage.getItem(SNOOZE_KEY) || 0);
          } catch {}
          if (Date.now() >= snoozedUntil) {
            setIsOpen(true);
            if (!muted) playAlertChime();
          }
        }
      } catch {
        // Silent fail so topbar is never disrupted
      }
    },
    [enabled, muted, pick]
  );

  useEffect(() => {
    if (!enabled) return;
    // Initial check shortly after mount
    const initTimer = window.setTimeout(() => {
      checkOverdue(true);
    }, 2500);

    // Repeat every 2 hours
    timerRef.current = window.setInterval(() => {
      checkOverdue(true);
    }, TWO_HOURS_MS);

    return () => {
      window.clearTimeout(initTimer);
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, [enabled, checkOverdue]);

  const handleSnooze = () => {
    try {
      localStorage.setItem(SNOOZE_KEY, String(Date.now() + TWO_HOURS_MS));
    } catch {}
    setIsOpen(false);
  };

  if (!enabled || items.length === 0) return null;

  return (
    <>
      {/* Subtle pill button to re-open when dismissed */}
      {!isOpen && (
        <button
          type="button"
          onClick={() => {
            setIsOpen(true);
            if (!muted) playAlertChime();
          }}
          className={cn(
            "fixed bottom-4 z-40 inline-flex items-center gap-2 rounded-full border border-rose-200 bg-white/95 backdrop-blur px-3.5 py-2 text-xs font-bold text-rose-700 shadow-lg hover:bg-rose-50 transition cursor-pointer",
            dir === "rtl" ? "left-4" : "right-4"
          )}
          title={pick("تنبيهات تأخير إقفال الورديات واليوم", "Overdue shift/day closing alerts")}
        >
          <BellRing className="size-3.5 animate-pulse" />
          <span>{pick(`${items.length} تأخير إقفال`, `${items.length} overdue`)}</span>
        </button>
      )}

      {/* Floating Slide-Down Alert Popup */}
      {isOpen && (
        <div
          dir={dir}
          className={cn(
            "fixed top-16 z-50 w-[min(94vw,430px)] rounded-2xl border border-rose-200/80 bg-white/98 backdrop-blur-md shadow-2xl overflow-hidden animate-in slide-in-from-top-4 fade-in duration-300",
            dir === "rtl" ? "left-3 sm:left-5" : "right-3 sm:right-5"
          )}
        >
          {/* Top Accent Bar */}
          <div className="h-1.5 w-full bg-gradient-to-r from-amber-500 via-rose-500 to-[#D10056]" />

          {/* Header */}
          <div className="flex items-start justify-between gap-2 px-4 pt-3.5 pb-2.5 border-b border-slate-100">
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="size-9 rounded-xl bg-rose-50 border border-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="size-4.5" />
              </div>
              <div className="min-w-0">
                <h4 className="text-sm font-black text-slate-900 leading-tight">
                  {pick("تنبيه تأخير إقفال الورديات / اليوم", "Overdue Shift / Day Closing")}
                </h4>
                <div className="mt-1 inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200/80 px-2 py-0.5 text-[10px] font-bold text-amber-700">
                  <Clock className="size-3" />
                  <span>{pick("تذكير تلقائي كل ساعتين", "Auto-reminder every 2h")}</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={async () => {
                  setRefreshing(true);
                  await checkOverdue(false);
                  setRefreshing(false);
                }}
                title={pick("تحديث الآن", "Refresh now")}
                className="size-8 rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-slate-900 hover:bg-slate-50 flex items-center justify-center transition cursor-pointer"
              >
                <RefreshCw className={cn("size-3.5", refreshing && "animate-spin")} />
              </button>
              <button
                type="button"
                onClick={toggleMute}
                title={
                  muted
                    ? pick("تشغيل الصوت", "Unmute sound")
                    : pick("كتم الصوت", "Mute sound")
                }
                className={cn(
                  "size-8 rounded-lg border flex items-center justify-center transition cursor-pointer",
                  muted
                    ? "border-slate-200 bg-slate-50 text-slate-400 hover:text-slate-700"
                    : "border-rose-200 bg-rose-50 text-[#D10056] hover:bg-rose-100"
                )}
              >
                {muted ? <VolumeX className="size-3.5" /> : <Volume2 className="size-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label={pick("إغلاق", "Close")}
                className="size-8 rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-slate-900 hover:bg-slate-50 flex items-center justify-center transition cursor-pointer"
              >
                <X className="size-3.5" />
              </button>
            </div>
          </div>

          {/* Overdue Rows */}
          <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 px-3 py-1">
            {items.slice(0, 8).map((item) => (
              <div
                key={item.key}
                className="flex items-center justify-between gap-2.5 py-2.5 px-1"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-xs font-black text-slate-900 truncate">
                    {item.branchName}
                  </p>
                  <p className="text-[11px] font-medium text-slate-600 truncate">
                    {pick(
                      item.type === "business_day" ? "المدير:" : "الكاشير:",
                      item.type === "business_day" ? "Manager:" : "Cashier:"
                    )}{" "}
                    <span className="font-bold text-slate-800">{item.managerName}</span>
                  </p>
                  <span
                    className={cn(
                      "inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-bold border",
                      item.severity === "rose"
                        ? "bg-rose-50 text-rose-700 border-rose-200"
                        : "bg-amber-50 text-amber-700 border-amber-200"
                    )}
                  >
                    {item.label}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    navigate({ to: "/pos-shifts" });
                  }}
                  className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 px-2.5 py-1.5 text-[11px] font-bold text-slate-800 transition cursor-pointer"
                >
                  <span>{pick("متابعة", "Review")}</span>
                  <ArrowUpRight className="size-3" />
                </button>
              </div>
            ))}
          </div>

          {/* Footer Actions */}
          <div className="flex items-center justify-between gap-2 px-4 py-3 bg-slate-50/90 border-t border-slate-100">
            <button
              type="button"
              onClick={handleSnooze}
              className="rounded-xl border border-slate-200 bg-white hover:bg-slate-100 px-3 py-2 text-[11px] font-bold text-slate-700 transition cursor-pointer"
            >
              {pick("تأجيل ساعتين (Snooze)", "Snooze 2h")}
            </button>
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                navigate({ to: "/pos-shifts" });
              }}
              className="rounded-xl bg-[#D10056] hover:bg-[#b8004b] px-3.5 py-2 text-[11px] font-bold text-white shadow-sm transition cursor-pointer"
            >
              {lang === "ar"
                ? `عرض كل الورديات المفتوحة (${items.length})`
                : `View all open (${items.length})`}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
