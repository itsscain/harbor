"use client";

import { cn } from "@/lib/cn";
import { ChevronLeft, X } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ButtonHTMLAttributes, type HTMLAttributes, type ReactNode } from "react";
import { usePress } from "./Pressable";
import { useBox } from "./fx/useBox";
import { useGlide } from "./fx/useGlide";
import { wantsStillness } from "./fx/transition";
import { WallPortal } from "./fx/WallPortal";
import { feedback } from "@/lib/kiosk/feedback";

/* ─────────────────────────────────────────────────────────────────────────────
   Harbor kiosk UI kit — the single source of truth for the wall's look, by day AND night
   (every color here is a runtime --k-* token; see globals.css "The wall (kiosk) theme").
   Every surface, button, and pill on the kiosk should come from here so spacing,
   radius, elevation, and states stay consistent (Skylight-grade, calm dark).
   ──────────────────────────────────────────────────────────────────────────── */

/** Card / panel — one radius, one hairline, one elevation, everywhere. */
export function KCard({
  className,
  children,
  ...rest
}: { className?: string; children: ReactNode } & HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("mat-obsidian rounded-xl", className)}
      {...rest}
    >
      {children}
    </div>
  );
}

/** Small uppercase eyebrow above a group of content. */
export function KEyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p className={cn("text-[14px] font-bold uppercase tracking-[0.14em] text-kmute", className)}>
      {children}
    </p>
  );
}

const PILL_TONES = {
  default: "bg-kraise text-kmute ring-1 ring-kline/55",
  water: "bg-kwater/15 text-kwater ring-1 ring-kwater/30 shadow-[0_0_16px_-8px_rgba(60,188,217,.5)]",
  beacon: "bg-beacon/15 text-beacon ring-1 ring-beacon/30 shadow-[0_0_16px_-8px_rgba(246,178,61,.5)]",
  good: "bg-emerald-500/15 text-kgood ring-1 ring-emerald-500/30",
  warn: "bg-amber-400/15 text-kwarn ring-1 ring-amber-400/30",
  danger: "bg-red-500/15 text-kdanger ring-1 ring-red-500/30",
} as const;

/** Rounded status/label pill. */
export function KPill({
  children,
  tone = "default",
  className,
}: {
  children: ReactNode;
  tone?: keyof typeof PILL_TONES;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold",
        PILL_TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

const BTN_BASE =
  "pressable inline-flex items-center justify-center select-none whitespace-nowrap font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kwater/70 focus-visible:ring-offset-2 focus-visible:ring-offset-kbg disabled:pointer-events-none disabled:opacity-40";

const BTN_SIZES = {
  sm: "h-11 rounded-[14px] px-4 text-[15px] gap-1.5",
  md: "h-12 rounded-xl px-5 text-[15px] gap-2",
  lg: "h-14 rounded-xl px-6 text-base gap-2.5",
} as const;

// Lumen §4 — CTAs emit light. primary/beacon carry a soft accent bloom + a warm top lip
// (light catching the lip); tonal gets the faint base highlight so it reads as lit glass.
const BTN_VARIANTS = {
  primary:
    "bg-kwater text-konwater font-semibold shadow-[0_0_22px_-8px_rgba(60,188,217,.55),inset_0_1px_0_rgba(255,255,255,.18)] hover:brightness-110 active:brightness-95",
  beacon:
    "bg-beacon text-harbor font-semibold shadow-[0_0_22px_-8px_rgba(246,178,61,.6),inset_0_1px_0_rgba(255,255,255,.22)] hover:brightness-105 active:brightness-95",
  tonal:
    "bg-kraise text-ktext ring-1 ring-kline/55 shadow-[inset_0_1px_0_rgba(255,250,240,.05)] hover:brightness-125",
  /** A white (or obsidian) button that sits right on the sky. */
  panel: "bg-kpanel text-ktext font-semibold shadow-k ring-1 ring-kline/50",
  ghost: "bg-transparent text-kmute hover:bg-kraise hover:text-ktext",
  danger: "bg-red-500/15 text-kdanger ring-1 ring-red-500/30 hover:bg-red-500/25",
} as const;

type KButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: keyof typeof BTN_VARIANTS;
  size?: keyof typeof BTN_SIZES;
  /** Press haptic — pass a child's `settings.haptics` to honor their preference. Default on. */
  haptics?: boolean;
};

/** The one button. Variants: primary (accent), beacon (rewards), tonal (default), ghost, danger. */
export function KButton({ variant = "tonal", size = "md", haptics, className, children, ...rest }: KButtonProps) {
  const press = usePress({ haptics });
  return (
    <button className={cn(BTN_BASE, BTN_SIZES[size], BTN_VARIANTS[variant], className)} {...press} {...rest}>
      {children}
    </button>
  );
}

const ICON_SIZES = {
  sm: "h-11 w-11 rounded-[14px]",
  md: "h-12 w-12 rounded-xl",
  lg: "h-14 w-14 rounded-xl",
} as const;

type KIconButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: keyof typeof BTN_VARIANTS;
  size?: keyof typeof ICON_SIZES;
  haptics?: boolean;
};

/** Square icon-only button, same variants as KButton. Always pass aria-label. */
export function KIconButton({ variant = "tonal", size = "md", haptics, className, children, ...rest }: KIconButtonProps) {
  const press = usePress({ haptics });
  return (
    <button className={cn(BTN_BASE, ICON_SIZES[size], BTN_VARIANTS[variant], className)} {...press} {...rest}>
      {children}
    </button>
  );
}

export type KTab<T extends string> = {
  key: T;
  label: string;
  icon: LucideIcon;
  badge?: number | null;
};

/** Persistent bottom navigation — the wall's primary way to move between sections. */
export function KTabBar<T extends string>({
  items,
  current,
  onSelect,
}: {
  items: KTab<T>[];
  current: T | null;
  onSelect: (key: T) => void;
}) {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-kline/50 bg-kbg2/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md">
      <div className="mx-auto flex w-full max-w-2xl items-stretch gap-1 px-3 py-1.5">
        {items.map((it) => {
          const active = it.key === current;
          const Icon = it.icon;
          return (
            <button
              key={it.key}
              onClick={() => onSelect(it.key)}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex flex-1 flex-col items-center justify-center gap-1 rounded-xl py-2 transition-all duration-200 active:scale-[0.94]",
                active ? "bg-kraise text-kwater shadow-k" : "text-kmute hover:bg-kraise/60 hover:text-ktext",
              )}
            >
              {active && <span aria-hidden className="absolute top-1 h-1 w-7 rounded-full bg-kwater/80" />}
              <Icon
                className={cn("transition-all duration-200", active ? "h-[23px] w-[23px]" : "h-[22px] w-[22px]")}
                strokeWidth={active ? 2.4 : 2}
              />
              <span className={cn("text-[11px]", active ? "font-semibold" : "font-medium")}>{it.label}</span>
              {it.badge ? (
                <span className="absolute right-[26%] top-0.5 min-w-[17px] rounded-full bg-beacon px-1 text-center text-[10px] font-semibold leading-[17px] text-harbor">
                  {it.badge > 99 ? "99+" : it.badge}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    </nav>
  );
}

/** Consistent top bar for focus-mode views (a back affordance + title + optional action). */
export function KTopBar({
  onBack,
  backLabel = "Back",
  title,
  right,
}: {
  onBack?: () => void;
  backLabel?: string;
  title?: ReactNode;
  right?: ReactNode;
}) {
  return (
    <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-kline/50 bg-kbg2/90 px-4 py-3 backdrop-blur-md sm:px-6">
      <div className="flex min-w-0 items-center gap-3">
        {onBack && (
          <KButton variant="tonal" size="sm" onClick={onBack} className="px-3">
            <ChevronLeft className="h-4 w-4" /> {backLabel}
          </KButton>
        )}
        {title && <span className="truncate font-display text-lg font-bold text-ktext">{title}</span>}
      </div>
      {right && <div className="flex shrink-0 items-center gap-2">{right}</div>}
    </header>
  );
}

/* ── Harbor 3 organizer kit ─────────────────────────────────────────────────── */

export type KSegment<T extends string> = { key: T; label: string; icon?: LucideIcon };

/** Segmented control (Day · Week · Month…): a sunken track; the raised pill glides to the
 *  chosen one. */
export function KSegmented<T extends string>({
  items,
  value,
  onChange,
  size = "md",
  className,
  label,
}: {
  items: KSegment<T>[];
  value: T;
  onChange: (key: T) => void;
  size?: "sm" | "md";
  className?: string;
  label?: string;
}) {
  const { host, pill } = useGlide(value);
  return (
    <div ref={host} role="tablist" aria-label={label} className={cn("relative inline-flex items-center gap-1 rounded-xl bg-kraise p-1", className)}>
      <span ref={pill} aria-hidden className="glide rounded-[12px] bg-klift shadow-k ring-1 ring-kline/50" />
      {items.map((it) => {
        const on = it.key === value;
        const Icon = it.icon;
        return (
          <button
            key={it.key}
            role="tab"
            data-glide={it.key}
            aria-selected={on}
            onClick={() => {
              if (!on) feedback("tab-switch");
              onChange(it.key);
            }}
            className={cn(
              "kiosk-tap relative inline-flex items-center justify-center gap-1.5 rounded-[12px] font-semibold transition-colors duration-300",
              size === "sm" ? "min-h-11 px-3.5 text-[15px]" : "min-h-11 px-4 text-[15px]",
              on ? "text-ktext" : "text-kmute hover:text-ktext",
            )}
          >
            {Icon && <Icon className="h-4 w-4" />}
            {it.label}
          </button>
        );
      })}
    </div>
  );
}

/** A tab's title, sitting right on the sky, with its controls on the right. */
export function KPageHead({ title, sub, right }: { title: ReactNode; sub?: ReactNode; right?: ReactNode }) {
  return (
    <div className="tide-fade flex min-h-[60px] shrink-0 items-center justify-between gap-5 pl-1">
      <div className="min-w-0">
        <h1 className="truncate font-display text-[30px] font-extrabold leading-tight tracking-tight text-ktext">{title}</h1>
        {sub && <p className="truncate text-[16px] font-medium leading-snug text-kmute">{sub}</p>}
      </div>
      {right && <div className="flex shrink-0 items-center gap-4">{right}</div>}
    </div>
  );
}

/** How far along, as a bar that fills like water: "3/10". */
export function KMeter({ value, done, total, label, className }: { value: number; done: number; total: number; label: string; className?: string }) {
  return (
    <div className={cn("flex items-center gap-3", className)} role="img" aria-label={label}>
      <span className="block h-3 w-[clamp(90px,15vw,200px)] overflow-hidden rounded-full bg-kline/60">
        <span className="fill-tide block h-full w-full origin-left rounded-full bg-kgood" style={{ transform: `scaleX(${Math.max(0, Math.min(1, value))})` }} />
      </span>
      <span className="font-display text-[20px] font-bold tabular-nums text-ktext">
        {done}
        <span className="text-kmute">/{total}</span>
      </span>
    </div>
  );
}

/** Cards of different heights in as many columns as fit: each goes to the shortest column, in
 *  order, so nothing reshuffles while people tap. `weight` is a guess at a card's height. */
export function KColumns<T>({
  items,
  min,
  max,
  gap = 14,
  keyOf,
  weight,
  children,
}: {
  items: T[];
  /** The narrowest a column may get. */
  min: number;
  /** The widest (a lone card shouldn't stretch across the wall). */
  max?: number;
  gap?: number;
  keyOf: (item: T) => string;
  weight: (item: T) => number;
  children: (item: T, i: number) => ReactNode;
}) {
  const [host, box] = useBox();
  const fit = box ? Math.max(1, Math.floor((box.w + gap) / (min + gap))) : 0;
  // Once a card has a column it stays there: nothing hops sideways because something else shrank
  // or went away. Only a new width (or too many cards for the columns we had) starts over.
  const [plan, setPlan] = useState<{ fit: number; n: number; at: Map<string, number> }>({ fit: 0, n: 0, at: new Map() });
  if (fit > 0 && (fit !== plan.fit || items.some((item) => !plan.at.has(keyOf(item))))) {
    const n = Math.min(fit, Math.max(items.length, fit === plan.fit ? plan.n : 0));
    const stay = fit === plan.fit && n === plan.n;
    const at = new Map<string, number>();
    const h = Array.from({ length: n }, () => 0);
    for (const item of items) {
      const was = stay ? plan.at.get(keyOf(item)) : undefined;
      if (was === undefined) continue;
      at.set(keyOf(item), was);
      h[was] += weight(item) + gap;
    }
    for (const item of items) {
      if (at.has(keyOf(item))) continue;
      const c = h.indexOf(Math.min(...h)); // the shortest one so far
      at.set(keyOf(item), c);
      h[c] += weight(item) + gap;
    }
    setPlan({ fit, n, at });
  }
  return (
    <div ref={host} className="flex items-start" style={{ gap }}>
      {Array.from({ length: plan.n }, (_, c) => (
        <div key={c} className="flex min-w-0 flex-1 flex-col" style={{ gap, maxWidth: max }}>
          {items.map((item, i) => (plan.at.get(keyOf(item)) === c ? <div key={keyOf(item)}>{children(item, i)}</div> : null))}
        </div>
      ))}
    </div>
  );
}

/** Section header inside a card: title (+ count) and an optional action on the right. */
export function KSectionHeader({
  title,
  count,
  icon: Icon,
  right,
  className,
}: {
  title: ReactNode;
  count?: number | null;
  icon?: LucideIcon;
  right?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex items-center justify-between gap-3", className)}>
      <h2 className="flex min-w-0 items-center gap-2 font-display text-[19px] font-bold tracking-tight text-ktext">
        {Icon && <Icon className="h-5 w-5 shrink-0 text-kmute" />}
        <span className="truncate">{title}</span>
        {count != null && <span className="text-[15px] font-semibold tabular-nums text-kmute">{count}</span>}
      </h2>
      {right && <div className="flex shrink-0 items-center gap-2">{right}</div>}
    </div>
  );
}

/** Calm empty state — an icon, a line, a hint. */
export function KEmpty({ icon: Icon, title, hint, className }: { icon: LucideIcon; title: string; hint?: string; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center justify-center px-6 py-8 text-center", className)}>
      <span className="flex h-14 w-14 items-center justify-center rounded-[18px] bg-kraise text-kmute">
        <Icon className="h-7 w-7" strokeWidth={1.9} />
      </span>
      <p className="mt-3.5 text-balance font-display text-[20px] font-bold leading-tight text-ktext">{title}</p>
      {hint && <p className="mt-1.5 max-w-sm text-balance text-[16px] leading-snug text-kmute">{hint}</p>}
    </div>
  );
}

/** The one modal on the wall: a scrim + a card (bottom sheet on narrow screens, centered
 *  on the wall). Esc, the X and the scrim close it; focus moves in and stays in. */
export function KSheet({
  title,
  onClose,
  children,
  footer,
  size = "md",
  accent,
  labelledBy,
}: {
  title?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  size?: "sm" | "md" | "lg";
  /** A member/event color shown as the sheet's top edge. */
  accent?: string;
  labelledBy?: string;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const [closing, setClosing] = useState(false);
  const done = useRef(onClose);
  useEffect(() => {
    done.current = onClose;
  }, [onClose]);
  // Leaving is a movement too: the card sinks back, then the owner unmounts it.
  const leaving = useRef(false);
  const dismiss = useCallback(() => {
    if (leaving.current) return;
    if (wantsStillness()) {
      done.current();
      return;
    }
    leaving.current = true;
    setClosing(true);
    window.setTimeout(() => done.current(), 220);
  }, []);
  const close = useRef(dismiss);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close.current();
      if (e.key !== "Tab" || !panel.current) return;
      const f = panel.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
      );
      if (f.length === 0) return;
      const first = f[0];
      const last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      prev?.focus?.();
    };
  }, []);
  const width = size === "sm" ? "max-w-sm" : size === "lg" ? "max-w-2xl" : "max-w-md";
  return (
    <WallPortal>
    <div
      data-closing={closing || undefined}
      className="ksheet-scrim fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-6"
      style={{ background: "var(--k-scrim)" }}
      onClick={dismiss}
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className={cn(
          "ksheet-panel flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl bg-kpanel text-ktext shadow-k-pop ring-1 ring-kline/60 outline-none sm:rounded-2xl",
          width,
        )}
        style={accent ? { borderTop: `4px solid ${accent}` } : undefined}
      >
        {title != null && (
          <div className="flex items-start justify-between gap-3 px-5 pb-2 pt-5">
            <div className="min-w-0 flex-1">{title}</div>
            <KIconButton size="sm" variant="ghost" onClick={dismiss} aria-label="Close">
              <X className="h-5 w-5" />
            </KIconButton>
          </div>
        )}
        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
        {footer && <div className="flex gap-2 border-t border-kline/60 p-4">{footer}</div>}
      </div>
    </div>
    </WallPortal>
  );
}
