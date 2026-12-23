import { useEffect, useState } from "react";
import { BellRing, Phone, MapPin, X, Volume2, VolumeX, ShoppingBag, ArrowRight } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { playCallCenterChime } from "@/lib/call-center-store";

export interface IncomingCcOrderAlert {
  id: string;
  orderNumber: string;
  branchId: string;
  customerName: string;
  phonePrimary?: string;
  zoneName?: string;
  address?: string;
  totalAmount: number;
  itemsCount?: number;
  isUpdate?: boolean;
}

interface Props {
  order: IncomingCcOrderAlert | null;
  onDismiss: () => void;
  onViewOrder: (order: IncomingCcOrderAlert) => void;
}

export function IncomingOrderPopupModal({ order, onDismiss, onViewOrder }: Props) {
  const { pick, money, n } = useI18n();
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    if (!order || muted) return;
    playCallCenterChime();
    const timer = setInterval(() => {
      playCallCenterChime();
    }, 6000);
    return () => clearInterval(timer);
  }, [order?.id, order?.isUpdate, muted]);

  if (!order) return null;

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
      <div className="w-full max-w-md rounded-3xl border-2 border-primary/50 bg-card shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150">
        {/* Urgent Header */}
        <div className="bg-gradient-to-r from-[#D10056] to-[#9b0041] text-white px-5 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="size-11 rounded-2xl bg-white/20 flex items-center justify-center animate-bounce">
              <BellRing className="size-6 text-white" />
            </div>
            <div>
              <h3 className="text-base font-black leading-tight">
                {order.isUpdate
                  ? pick("تعديل على أوردر كول سنتر!", "Call Center Order Updated!")
                  : pick("أوردر كول سنتر جديد!", "New Call Center Order!")}
              </h3>
              <p className="text-xs font-mono text-white/90 mt-0.5">#{order.orderNumber}</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              title={muted ? pick("تشغيل الصوت", "Unmute sound") : pick("إيقاف الصوت", "Mute sound")}
              className="size-8 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center cursor-pointer"
            >
              {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
            </button>
            <button
              type="button"
              onClick={onDismiss}
              className="size-8 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center cursor-pointer"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 space-y-3 text-sm">
          <div className="rounded-2xl bg-muted/40 border border-border p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-black text-foreground">{order.customerName}</span>
              {order.itemsCount !== undefined && order.itemsCount > 0 && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary/10 text-primary text-xs font-bold">
                  <ShoppingBag className="size-3" />
                  {n(order.itemsCount)} {pick("صنف", "items")}
                </span>
              )}
            </div>

            {order.phonePrimary && (
              <div className="flex items-center gap-2 text-xs text-muted-foreground font-mono" dir="ltr">
                <Phone className="size-3.5 shrink-0 text-primary" />
                <span>{order.phonePrimary}</span>
              </div>
            )}

            {(order.zoneName || order.address) && (
              <div className="flex items-start gap-2 text-xs text-muted-foreground">
                <MapPin className="size-3.5 shrink-0 text-primary mt-0.5" />
                <span>
                  {[order.zoneName, order.address].filter(Boolean).join(" — ")}
                </span>
              </div>
            )}
          </div>

          <div className="flex items-center justify-between rounded-2xl bg-emerald-500/10 border border-emerald-500/30 px-4 py-3">
            <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
              {pick("إجمالي الأوردر", "Order Total")}
            </span>
            <span className="text-lg font-black font-mono text-emerald-700 dark:text-emerald-400">
              {money(order.totalAmount)}
            </span>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center gap-2 px-5 pb-5">
          <button
            type="button"
            onClick={onDismiss}
            className="flex-1 px-4 py-2.5 rounded-xl border border-border bg-background hover:bg-muted text-xs font-bold cursor-pointer"
          >
            {pick("إغلاق", "Dismiss")}
          </button>
          <button
            type="button"
            onClick={() => onViewOrder(order)}
            className="flex-[1.6] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-primary-foreground hover:opacity-90 text-xs font-black cursor-pointer shadow-md"
          >
            <span>{pick("عرض وقبول الأوردر", "View & Accept Order")}</span>
            <ArrowRight className="size-4 rtl:rotate-180" />
          </button>
        </div>
      </div>
    </div>
  );
}
