import { useState, useRef, useEffect, type ReactNode } from "react";
import { ChevronDown, Check } from "lucide-react";
import { useI18n } from "@/lib/i18n";

export interface OverflowTabItem<T extends string = string> {
  id: T;
  label: string;
  icon?: ReactNode;
  badge?: ReactNode;
  hidden?: boolean;
}

interface TabOverflowBarProps<T extends string = string> {
  items: OverflowTabItem<T>[];
  activeId: T;
  onSelect: (id: T) => void;
  maxVisible?: number;
  className?: string;
}

export function TabOverflowBar<T extends string = string>({
  items,
  activeId,
  onSelect,
  maxVisible = 4,
  className = "",
}: TabOverflowBarProps<T>) {
  const { pick } = useI18n();
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, []);

  const visibleItems = items.filter((it) => !it.hidden);
  const inlineTabs = visibleItems.slice(0, maxVisible);
  const overflowTabs = visibleItems.slice(maxVisible);
  const activeOverflow = overflowTabs.find((t) => t.id === activeId);

  return (
    <div className={`flex flex-wrap items-center gap-2 ${className}`}>
      {inlineTabs.map((tab) => {
        const active = tab.id === activeId;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              setOpen(false);
              onSelect(tab.id);
            }}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-black whitespace-nowrap shrink-0 border transition cursor-pointer ${
              active
                ? "bg-primary text-primary-foreground border-primary shadow-sm"
                : "bg-card text-muted-foreground border-border/80 hover:bg-muted hover:text-foreground"
            }`}
          >
            {tab.icon && <span className="shrink-0">{tab.icon}</span>}
            <span>{tab.label}</span>
            {tab.badge !== undefined && tab.badge !== null && tab.badge !== "" && (
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                  active
                    ? "bg-white/20 text-white"
                    : "bg-muted text-foreground border border-border/60"
                }`}
              >
                {tab.badge}
              </span>
            )}
          </button>
        );
      })}

      {overflowTabs.length > 0 && (
        <div ref={menuRef} className="relative">
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-black whitespace-nowrap shrink-0 border transition cursor-pointer ${
              activeOverflow
                ? "bg-primary text-primary-foreground border-primary shadow-sm"
                : "bg-card text-foreground border-border/80 hover:bg-muted"
            }`}
          >
            {activeOverflow ? (
              <>
                {activeOverflow.icon && <span className="shrink-0">{activeOverflow.icon}</span>}
                <span>{activeOverflow.label}</span>
                {activeOverflow.badge !== undefined &&
                  activeOverflow.badge !== null &&
                  activeOverflow.badge !== "" && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-white/20 text-white">
                      {activeOverflow.badge}
                    </span>
                  )}
              </>
            ) : (
              <>
                <span>{pick("المزيد", "More")}</span>
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-muted text-muted-foreground">
                  +{overflowTabs.length}
                </span>
              </>
            )}
            <ChevronDown
              className={`w-3.5 h-3.5 shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
            />
          </button>

          {open && (
            <div className="absolute z-50 mt-1.5 end-0 min-w-[240px] rounded-xl border border-border bg-popover text-popover-foreground shadow-xl p-1.5 space-y-0.5">
              {overflowTabs.map((tab) => {
                const active = tab.id === activeId;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      onSelect(tab.id);
                      setOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-lg text-xs font-bold transition cursor-pointer text-start ${
                      active
                        ? "bg-primary/10 text-primary"
                        : "text-foreground hover:bg-muted"
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      {tab.icon && <span className="shrink-0">{tab.icon}</span>}
                      <span className="truncate">{tab.label}</span>
                    </span>
                    <span className="flex items-center gap-1.5 shrink-0">
                      {tab.badge !== undefined && tab.badge !== null && tab.badge !== "" && (
                        <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-muted text-foreground">
                          {tab.badge}
                        </span>
                      )}
                      {active && <Check className="w-3.5 h-3.5 text-primary shrink-0" />}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
