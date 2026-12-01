import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4 border-b border-border/60 pb-3 sm:pb-4">
      <div className="min-w-0 text-center sm:text-start">
        <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold uppercase leading-tight tracking-tight truncate">{title}</h1>
        {subtitle ? <p className="mt-1 text-xs sm:text-sm text-muted-foreground line-clamp-2 sm:line-clamp-none">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center justify-center sm:justify-end gap-1.5 sm:gap-2 shrink-0">{actions}</div> : null}
    </div>
  );
}

export function Panel({
  title,
  aside,
  className,
  children,
  tone = "plain",
}: {
  title?: string;
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
  tone?: "plain" | "ink" | "brand";
}) {
  return (
    <section
      className={cn(
        "surface-panel rounded-xl overflow-hidden",
        tone === "ink" && "gradient-ink text-ink-foreground shadow-md",
        tone === "brand" && "gradient-brand text-primary-foreground shadow-md",
        className,
      )}
    >
      {title ? (
        <header
          className={cn(
            "flex items-center justify-between gap-3 border-b px-5 py-3.5",
            tone === "plain" ? "border-border/60 bg-card" : "border-ink-foreground/20",
          )}
        >
          <h2 className="text-sm font-bold uppercase tracking-wide">{title}</h2>
          {aside}
        </header>
      ) : null}
      <div className="p-5">{children}</div>
    </section>
  );
}

export function Btn({
  children,
  variant = "solid",
  size = "md",
  className,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "solid" | "outline" | "ghost" | "gold" | "ink" | "primary" | "danger";
  size?: "sm" | "md" | "lg";
}) {
  return (
    <button
      {...rest}
      className={cn(
        "inline-flex items-center gap-2 rounded-lg font-bold uppercase tracking-wide transition-all shadow-sm active:translate-y-px",
        size === "sm" && "px-3 py-1.5 text-xs",
        size === "md" && "px-4 py-2 text-sm",
        size === "lg" && "px-5 py-2.5 text-base",
        (variant === "solid" || variant === "primary") && "bg-primary text-primary-foreground hover:opacity-95 shadow-primary/20",
        variant === "danger" && "bg-destructive text-destructive-foreground hover:opacity-95 shadow-destructive/20",
        variant === "gold" && "bg-gold text-gold-foreground hover:opacity-95",
        variant === "ink" && "bg-ink text-ink-foreground hover:opacity-95",
        variant === "outline" && "bg-card text-foreground border border-border hover:bg-secondary",
        variant === "ghost" && "bg-transparent hover:bg-secondary shadow-none",
        className,
      )}
    >
      {children}
    </button>
  );
}

export function StatusPill({ status }: { status: "paid" | "partial" | "overdue" | "draft" }) {
  const { t } = useI18n();
  return (
    <span
      className={cn(
        "inline-block rounded-md px-2.5 py-0.5 text-[11px] font-bold uppercase",
        status === "paid" && "bg-success/15 text-success font-bold",
        status === "partial" && "bg-gold/20 text-gold-foreground font-bold",
        status === "overdue" && "bg-destructive/15 text-destructive font-bold",
        status === "draft" && "bg-secondary text-muted-foreground font-semibold",
      )}
    >
      {t(status)}
    </span>
  );
}

export type KpiColor =
  | "rose"
  | "blue"
  | "amber"
  | "emerald"
  | "indigo"
  | "purple"
  | "cyan"
  | "orange"
  | "fuchsia"
  | "teal"
  | "lime"
  | "violet"
  | "sky"
  | "yellow"
  | "slate";

const KPI_COLOR_MAP: Record<
  KpiColor,
  { bg: string; bar: string; label: string; wave: string }
> = {
  rose: {
    bg: "border-rose-200/90 dark:border-rose-800/60 bg-gradient-to-br from-rose-50/90 via-white to-rose-100/70 dark:from-rose-950/30 dark:via-card dark:to-rose-900/20",
    bar: "bg-rose-500",
    label: "text-rose-700 dark:text-rose-300 font-black",
    wave: "#fb7185",
  },
  blue: {
    bg: "border-blue-200/90 dark:border-blue-800/60 bg-gradient-to-br from-blue-50/90 via-white to-blue-100/70 dark:from-blue-950/30 dark:via-card dark:to-blue-900/20",
    bar: "bg-blue-500",
    label: "text-blue-700 dark:text-blue-300 font-black",
    wave: "#60a5fa",
  },
  amber: {
    bg: "border-amber-200/90 dark:border-amber-800/60 bg-gradient-to-br from-amber-50/90 via-white to-amber-100/70 dark:from-amber-950/30 dark:via-card dark:to-amber-900/20",
    bar: "bg-amber-500",
    label: "text-amber-700 dark:text-amber-300 font-black",
    wave: "#fbbf24",
  },
  emerald: {
    bg: "border-emerald-200/90 dark:border-emerald-800/60 bg-gradient-to-br from-emerald-50/90 via-white to-emerald-100/70 dark:from-emerald-950/30 dark:via-card dark:to-emerald-900/20",
    bar: "bg-emerald-500",
    label: "text-emerald-700 dark:text-emerald-300 font-black",
    wave: "#34d399",
  },
  indigo: {
    bg: "border-indigo-200/90 dark:border-indigo-800/60 bg-gradient-to-br from-indigo-50/90 via-white to-indigo-100/70 dark:from-indigo-950/30 dark:via-card dark:to-indigo-900/20",
    bar: "bg-indigo-500",
    label: "text-indigo-700 dark:text-indigo-300 font-black",
    wave: "#818cf8",
  },
  purple: {
    bg: "border-purple-200/90 dark:border-purple-800/60 bg-gradient-to-br from-purple-50/90 via-white to-purple-100/70 dark:from-purple-950/30 dark:via-card dark:to-purple-900/20",
    bar: "bg-purple-500",
    label: "text-purple-700 dark:text-purple-300 font-black",
    wave: "#a855f7",
  },
  cyan: {
    bg: "border-cyan-200/90 dark:border-cyan-800/60 bg-gradient-to-br from-cyan-50/90 via-white to-cyan-100/70 dark:from-cyan-950/30 dark:via-card dark:to-cyan-900/20",
    bar: "bg-cyan-500",
    label: "text-cyan-700 dark:text-cyan-300 font-black",
    wave: "#22d3ee",
  },
  orange: {
    bg: "border-orange-200/90 dark:border-orange-800/60 bg-gradient-to-br from-orange-50/90 via-white to-orange-100/70 dark:from-orange-950/30 dark:via-card dark:to-orange-900/20",
    bar: "bg-orange-500",
    label: "text-orange-700 dark:text-orange-300 font-black",
    wave: "#fb923c",
  },
  fuchsia: {
    bg: "border-fuchsia-200/90 dark:border-fuchsia-800/60 bg-gradient-to-br from-fuchsia-50/90 via-white to-fuchsia-100/70 dark:from-fuchsia-950/30 dark:via-card dark:to-fuchsia-900/20",
    bar: "bg-fuchsia-500",
    label: "text-fuchsia-700 dark:text-fuchsia-300 font-black",
    wave: "#e879f9",
  },
  teal: {
    bg: "border-teal-200/90 dark:border-teal-800/60 bg-gradient-to-br from-teal-50/90 via-white to-teal-100/70 dark:from-teal-950/30 dark:via-card dark:to-teal-900/20",
    bar: "bg-teal-500",
    label: "text-teal-700 dark:text-teal-300 font-black",
    wave: "#2dd4bf",
  },
  lime: {
    bg: "border-lime-200/90 dark:border-lime-800/60 bg-gradient-to-br from-lime-50/90 via-white to-lime-100/70 dark:from-lime-950/30 dark:via-card dark:to-lime-900/20",
    bar: "bg-lime-500",
    label: "text-lime-700 dark:text-lime-300 font-black",
    wave: "#a3e635",
  },
  violet: {
    bg: "border-violet-200/90 dark:border-violet-800/60 bg-gradient-to-br from-violet-50/90 via-white to-violet-100/70 dark:from-violet-950/30 dark:via-card dark:to-violet-900/20",
    bar: "bg-violet-500",
    label: "text-violet-700 dark:text-violet-300 font-black",
    wave: "#a78bfa",
  },
  sky: {
    bg: "border-sky-200/90 dark:border-sky-800/60 bg-gradient-to-br from-sky-50/90 via-white to-sky-100/70 dark:from-sky-950/30 dark:via-card dark:to-sky-900/20",
    bar: "bg-sky-500",
    label: "text-sky-700 dark:text-sky-300 font-black",
    wave: "#38bdf8",
  },
  yellow: {
    bg: "border-amber-200/90 dark:border-amber-800/60 bg-gradient-to-br from-amber-50/90 via-white to-amber-100/70 dark:from-amber-950/30 dark:via-card dark:to-amber-900/20",
    bar: "bg-amber-500",
    label: "text-amber-700 dark:text-amber-300 font-black",
    wave: "#facc15",
  },
  slate: {
    bg: "border-slate-200/90 dark:border-slate-700/60 bg-gradient-to-br from-slate-50/90 via-white to-slate-100/70 dark:from-slate-900/40 dark:via-card dark:to-slate-800/25",
    bar: "bg-slate-600",
    label: "text-slate-700 dark:text-slate-300 font-black",
    wave: "#94a3b8",
  },
};

const ACCENT_TO_COLOR: Record<"brand" | "primary" | "gold" | "ink", KpiColor> = {
  brand: "sky",
  primary: "rose",
  gold: "amber",
  ink: "slate",
};

export function KpiCard({
  label,
  value,
  delta,
  accent = "brand",
  color,
  hideDelta = false,
  className,
}: {
  label: string;
  value: string;
  delta?: number;
  accent?: "brand" | "primary" | "gold" | "ink";
  color?: KpiColor;
  hideDelta?: boolean;
  className?: string;
}) {
  const { t } = useI18n();
  const resolvedColor = color || ACCENT_TO_COLOR[accent] || "sky";
  const theme = KPI_COLOR_MAP[resolvedColor];

  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-2xl p-3 sm:p-4 border shadow-xs transition-all hover:shadow-sm flex flex-col justify-between",
        theme.bg,
        className
      )}
    >
      <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 relative z-10">
        <span className={cn("h-3.5 sm:h-4 w-1 sm:w-1.5 rounded-full shrink-0", theme.bar)} />
        <p
          className={cn(
            "text-[10px] sm:text-[11px] font-bold uppercase tracking-wide truncate",
            theme.label
          )}
          title={label}
        >
          {label}
        </p>
      </div>
      <p
        className="num mt-1.5 sm:mt-2.5 text-base sm:text-xl md:text-2xl font-black tracking-tight leading-tight truncate text-foreground relative z-10"
        title={value}
      >
        {value}
      </p>
      {typeof delta === "number" && !hideDelta ? (
        <p
          className={cn(
            "mt-1 sm:mt-1.5 text-[10px] sm:text-xs font-semibold flex items-center gap-1 sm:gap-1.5 relative z-10",
            delta >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
          )}
        >
          <span
            className={cn(
              "px-1 sm:px-1.5 py-0.2 sm:py-0.5 rounded-md text-[10px] sm:text-[11px] font-bold",
              delta >= 0
                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                : "bg-rose-500/10 text-rose-600 dark:text-rose-400"
            )}
          >
            {delta >= 0 ? "▲" : "▼"} {Math.abs(delta)}%
          </span>
          <span className="text-muted-foreground">· {t("vsYesterday")}</span>
        </p>
      ) : null}

      <svg
        viewBox="0 0 120 48"
        fill="none"
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 end-0 w-24 h-10 opacity-70"
      >
        <path
          d="M0 48 C 35 44, 52 20, 82 18 C 102 16, 112 6, 120 0 L 120 48 Z"
          fill={theme.wave}
          fillOpacity="0.35"
        />
      </svg>
    </div>
  );
}

export function DataTable({
  head,
  columns,
  children,
}: {
  head?: string[];
  columns?: ({ header: string; className?: string } | { header: string })[];
  children: ReactNode;
}) {
  const headers = columns
    ? columns.map((col) => ({ title: col.header, className: "className" in col ? col.className : undefined }))
    : (head ?? []).map((h) => ({ title: h, className: undefined }));

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border/80 text-start">
            {headers.map((h, i) => (
              <th
                key={i}
                className={cn(
                  "px-3 py-2.5 text-start text-[11px] font-bold uppercase tracking-wider text-muted-foreground/80",
                  h.className
                )}
              >
                {h.title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border/50">{children}</tbody>
      </table>
    </div>
  );
}

export function Td({ children, className, colSpan }: { children: ReactNode; className?: string; colSpan?: number }) {
  return <td colSpan={colSpan} className={cn("px-3 py-3", className)}>{children}</td>;
}

export { TablePagination, usePagination } from "@/components/ui/TablePagination";
export type { TablePaginationProps } from "@/components/ui/TablePagination";
