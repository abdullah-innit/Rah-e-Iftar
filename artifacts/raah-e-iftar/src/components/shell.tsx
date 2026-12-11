import { HeaderAccount } from "@/components/provider-auth";
import { useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { Menu, X, MoonStar, Info, AlertCircle, RotateCw } from "lucide-react";
import type { ProviderReservationStatus } from "@workspace/api-client-react";

const NAV = [
  { href: "/meals", label: "Find a meal" },
  { href: "/reservations", label: "My reservations" },
  { href: "/provider", label: "Providers" },
  { href: "/impact", label: "Impact" },
];

export function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2.5 group" data-testid="link-home">
      <span className="grid h-9 w-9 place-items-center rounded-full bg-primary text-primary-foreground transition-transform group-hover:rotate-[-12deg]">
        <MoonStar className="h-4.5 w-4.5 text-accent" aria-hidden />
      </span>
      <span className="font-display text-xl font-semibold text-primary">Raah-e-Iftar</span>
    </Link>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const [loc] = useLocation();
  const [open, setOpen] = useState(false);
  const demo = loc.startsWith("/demo/");
  return (
    <div className="min-h-[100dvh] flex flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[70] bg-card px-3 py-2 rounded-lg">Skip to content</a>
      {demo && <div className="bg-primary text-primary-foreground/90 text-xs">
        <p className="mx-auto max-w-6xl px-4 py-1.5 flex items-center gap-2" data-testid="text-demo-banner">
          <Info className="h-3.5 w-3.5 text-accent shrink-0" aria-hidden />
          Demo only. All organisations, meals and pickup points are fictional and are not real pickups.
        </p>
      </div>}
      <header className="sticky top-0 z-40 border-b border-border/70 bg-background/85 backdrop-blur">
        <div className="mx-auto max-w-6xl px-4 h-16 flex items-center justify-between">
          <Logo />
          <nav aria-label="Main" className="hidden md:flex items-center gap-1">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} data-testid={`link-nav-${n.href.slice(1)}`}
                aria-current={loc === n.href ? "page" : undefined}
                className={`rounded-full px-4 py-2 text-sm font-medium transition-colors ${loc === n.href ? "bg-primary text-primary-foreground" : "text-foreground/75 hover:bg-secondary hover:text-foreground"}`}>
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="flex items-center gap-1">
            <HeaderAccount />
          <button className="md:hidden grid h-10 w-10 place-items-center rounded-full hover:bg-secondary" aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} onClick={() => setOpen(!open)} data-testid="button-menu">
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
          </div>
        </div>
        {open && (
          <nav aria-label="Mobile" className="md:hidden border-t border-border px-4 py-3 grid gap-1 bg-background rise">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} onClick={() => setOpen(false)}
                className={`rounded-xl px-4 py-3 font-medium ${loc === n.href ? "bg-primary text-primary-foreground" : "hover:bg-secondary"}`}>
                {n.label}
              </Link>
            ))}
          </nav>
        )}
      </header>
      <main id="main" className="flex-1">{children}</main>
      <footer className="border-t border-border mt-20">
        <div className="mx-auto max-w-6xl px-4 py-10 grid gap-6 md:grid-cols-[1fr_auto] items-end">
          <div>
            <Logo />
            <p className="mt-3 text-sm text-muted-foreground max-w-md">Find, reserve and collect free Iftar meals from approved providers.</p>
            <nav aria-label="Fictional demo" className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-sm text-primary underline underline-offset-4">
              <Link href="/demo/meals">Demo meals</Link>
              <Link href="/demo/reservations">Demo reservations</Link>
              <Link href="/demo/provider">Demo provider desk</Link>
            </nav>
          </div>
          <p className="text-xs text-muted-foreground">Times shown in Asia/Karachi (PKT). Map data &copy; OpenStreetMap contributors.</p>
        </div>
      </footer>
    </div>
  );
}

export function PageHeader({ eyebrow, title, children }: { eyebrow: string; title: ReactNode; children?: ReactNode }) {
  return (
    <div className="mx-auto max-w-6xl px-4 pt-10 pb-6 md:pt-14 rise">
      <p className="text-xs uppercase tracking-[0.2em] text-accent font-semibold">{eyebrow}</p>
      <h1 className="font-display text-4xl md:text-5xl text-primary mt-2">{title}</h1>
      {children && <div className="mt-3 text-muted-foreground max-w-2xl">{children}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="rounded-2xl border border-destructive/30 bg-destructive/5 p-6 flex flex-col sm:flex-row gap-4 sm:items-center" data-testid="status-error">
      <AlertCircle className="h-6 w-6 text-destructive shrink-0" aria-hidden />
      <div className="flex-1">
        <p className="font-semibold">We could not load this.</p>
        <p className="text-sm text-muted-foreground">{message}</p>
      </div>
      {onRetry && (
        <button onClick={onRetry} className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-sm font-medium hover:bg-secondary" data-testid="button-retry">
          <RotateCw className="h-4 w-4" /> Try again
        </button>
      )}
    </div>
  );
}

export function EmptyState({ icon, title, body, action }: { icon: ReactNode; title: string; body: string; action?: ReactNode }) {
  return (
    <div className="rounded-3xl border border-dashed border-accent/50 bg-card/60 lattice p-10 text-center">
      <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-card border border-border text-primary">{icon}</div>
      <h3 className="font-display text-2xl text-primary mt-4">{title}</h3>
      <p className="text-muted-foreground mt-1 max-w-sm mx-auto">{body}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function DemoTag() {
  return <span className="inline-flex items-center rounded-full border border-accent/50 bg-accent/10 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-[hsl(40_60%_30%)]">Fictional demo</span>;
}

const STATUS_STYLE: Record<ProviderReservationStatus, string> = {
  RESERVED: "bg-accent/15 text-[hsl(40_60%_28%)] border-accent/40",
  COLLECTED: "bg-primary/10 text-primary border-primary/30",
  CANCELLED: "bg-muted text-muted-foreground border-border",
  EXPIRED: "bg-destructive/10 text-destructive border-destructive/30",
};
const STATUS_LABEL: Record<ProviderReservationStatus, string> = { RESERVED: "Reserved", COLLECTED: "Collected", CANCELLED: "Cancelled", EXPIRED: "Expired" };

export function StatusBadge({ status }: { status: ProviderReservationStatus }) {
  return <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STATUS_STYLE[status]}`} data-testid="status-reservation">{STATUS_LABEL[status]}</span>;
}

export const btnPrimary = "inline-flex items-center justify-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-transform hover:-translate-y-0.5 active:translate-y-0 disabled:opacity-50 disabled:pointer-events-none";
export const btnGhost = "inline-flex items-center justify-center gap-2 rounded-full border border-border bg-card px-5 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-secondary disabled:opacity-50 disabled:pointer-events-none";
export const inputCls = "w-full rounded-xl border border-input bg-card px-3.5 py-2.5 text-sm placeholder:text-muted-foreground/70 focus:outline-none focus:ring-2 focus:ring-ring/60";
