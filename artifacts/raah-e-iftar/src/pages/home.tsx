import { Link } from "wouter";
import { Search, Ticket, PackageCheck, ArrowRight, HandHeart, Store } from "lucide-react";
import { useGetImpact, getGetImpactQueryKey } from "@workspace/api-client-react";
import hero from "@/assets/hero-iftar.webp";
import { btnPrimary, btnGhost } from "@/components/shell";
import { Skeleton } from "@/components/ui/skeleton";

const STEPS = [
  { icon: Search, n: "01", t: "Find", b: "Browse meals near you by area, time and how many portions remain. Every deadline is in Karachi time." },
  { icon: Ticket, n: "02", t: "Reserve", b: "Hold one portion in a tap. You get a six-digit code that belongs only to that reservation." },
  { icon: PackageCheck, n: "03", t: "Collect", b: "Show the code at the distribution point. A volunteer verifies it, then confirms the handover." },
];

export default function Home() {
  const impact = useGetImpact({ query: { queryKey: getGetImpactQueryKey(), refetchInterval: 20000 } });
  return (
    <>
      <section className="relative overflow-hidden pb-7">
        <div className="mx-auto max-w-6xl px-4 pt-10 md:pt-16 grid md:grid-cols-[1.05fr_1fr] gap-10 items-center">
          <div className="rise">
            <p className="text-xs uppercase tracking-[0.25em] text-accent font-semibold">Ramadan meal finder &middot; demo</p>
            <h1 className="font-display text-[3.2rem] leading-[0.95] md:text-[5.2rem] text-primary mt-4">
              Find.<br /><em className="text-accent not-italic">Reserve.</em><br />Collect.
            </h1>
            <p className="mt-6 text-lg text-foreground/80 max-w-md">
              A free Iftar should never begin with a queue of confusion. Raah-e-Iftar shows where meals are, holds your place, and gives volunteers one clear code to check.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/meals" className={`${btnPrimary} px-7 py-3.5 text-base`} data-testid="link-hero-browse">
                <Search className="h-4 w-4" /> Browse meals
              </Link>
              <Link href="/reservations" className={`${btnGhost} px-7 py-3.5 text-base`} data-testid="link-hero-reservations">My reservations</Link>
            </div>
          </div>
          <div className="relative rise" style={{ animationDelay: "120ms" }}>
            <div className="absolute -inset-4 rounded-[2.5rem] lattice opacity-70" aria-hidden />
            <img src={hero} alt="Illustration of an Iftar table at dusk with dates, cups and lanterns" className="relative w-full aspect-[4/5] md:aspect-[4/4.6] object-cover rounded-[2rem] rounded-tl-[9rem] border border-border" />
            <div className="absolute -bottom-5 left-4 right-4 md:-left-8 md:right-auto rounded-2xl bg-card border border-border p-4 shadow-[0_20px_40px_-20px_hsl(156_48%_19%/0.35)] flex items-center gap-3 sm:gap-4">
              <span className="whitespace-nowrap font-mono text-xl sm:text-2xl font-bold tracking-[0.24em] text-primary">482 913</span>
              <span className="text-xs text-muted-foreground leading-tight">Sample pickup code.<br />One code, one meal.</span>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 mt-24" aria-labelledby="how">
        <h2 id="how" className="font-display text-3xl md:text-4xl text-primary">How it works</h2>
        <ol className="mt-8 grid md:grid-cols-3 gap-px bg-border rounded-3xl overflow-hidden border border-border">
          {STEPS.map((s) => (
            <li key={s.n} className="bg-card p-7 group">
              <div className="flex items-center justify-between">
                <s.icon className="h-6 w-6 text-primary transition-transform group-hover:-translate-y-1" aria-hidden />
                <span className="font-mono text-sm text-accent">{s.n}</span>
              </div>
              <h3 className="font-display text-2xl mt-6 text-primary">{s.t}</h3>
              <p className="text-sm text-muted-foreground mt-2">{s.b}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mx-auto max-w-6xl px-4 mt-24 grid md:grid-cols-[1.3fr_1fr] gap-5">
        <Link href="/meals" className="group rounded-3xl bg-primary text-primary-foreground p-8 md:p-10 flex flex-col justify-between min-h-[260px]" data-testid="link-entry-seeker">
          <HandHeart className="h-8 w-8 text-accent" aria-hidden />
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-primary-foreground/60">I need an Iftar</p>
            <h3 className="font-display text-3xl md:text-4xl mt-2">See what is available tonight</h3>
            <span className="mt-5 inline-flex items-center gap-2 font-semibold text-accent">Find a meal <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" /></span>
          </div>
        </Link>
        <Link href="/provider" className="group rounded-3xl bg-card border border-border p-8 md:p-10 flex flex-col justify-between min-h-[260px]" data-testid="link-entry-provider">
          <Store className="h-8 w-8 text-primary" aria-hidden />
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">I hand out meals</p>
            <h3 className="font-display text-3xl mt-2 text-primary">Try the provider workspace</h3>
            <p className="text-sm text-muted-foreground mt-2">Demo only, with fictional organisations. No sign-in needed.</p>
            <span className="mt-4 inline-flex items-center gap-2 font-semibold text-primary">Open demo <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" /></span>
          </div>
        </Link>
      </section>

      <section className="mx-auto max-w-6xl px-4 mt-24" aria-labelledby="pulse">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="pulse" className="font-display text-3xl md:text-4xl text-primary">Demo activity, live</h2>
            <p className="text-sm text-muted-foreground mt-1">Counted from the demo database. These numbers reflect test activity, not real-world meals served.</p>
          </div>
          <Link href="/impact" className="text-sm font-semibold text-primary underline-offset-4 hover:underline" data-testid="link-impact">All five counters</Link>
        </div>
        <div className="mt-6 grid grid-cols-3 gap-3">
          {impact.isLoading ? [0, 1, 2].map((i) => <Skeleton key={i} className="h-28 rounded-2xl" />) :
            impact.isError ? <p role="alert" className="col-span-3 text-sm text-destructive">Counters are unavailable right now.</p> :
            [["Meals available", impact.data?.available], ["Reserved", impact.data?.reserved], ["Collected", impact.data?.collected]].map(([l, v]) => (
              <div key={String(l)} className="rounded-2xl bg-card border border-border p-5">
                <p className="font-display text-4xl md:text-5xl text-primary" data-testid={`text-home-${String(l).toLowerCase().replace(/ /g, "-")}`}>{Number(v ?? 0).toLocaleString()}</p>
                <p className="text-xs md:text-sm text-muted-foreground mt-1">{l}</p>
              </div>
            ))}
        </div>
      </section>
    </>
  );
}
