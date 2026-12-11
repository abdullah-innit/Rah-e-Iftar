import { useMemo, useState } from "react";
import { Link } from "wouter";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Search, MapPin, Clock, Users, LocateFixed, Map as MapIcon, List, UtensilsCrossed, CheckCircle2, Loader2 } from "lucide-react";
import {
  useListMeals, useListDemoMeals, reserveMeal, reserveDemoMeal, getListMealsQueryKey, getListMyReservationsQueryKey, getGetImpactQueryKey,
  getListDemoMealsQueryKey, getListMyDemoReservationsQueryKey, type ReservationInput,
  type Meal, type Reservation,
} from "@workspace/api-client-react";
import { PageHeader, ErrorState, EmptyState, DemoTag, btnPrimary, btnGhost, inputCls } from "@/components/shell";
import { MealMap, type MapPoint } from "@/components/meal-map";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { formatDeadline, relativeDeadline, distanceKm, errorMessage } from "@/lib/format";

type Sort = "deadline" | "quantity" | "distance";

export default function Meals({ demo = false, planner = false }: { demo?: boolean; planner?: boolean }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const liveMeals = useListMeals({ query: { enabled: !demo, refetchInterval: 15000 } });
  const demoMeals = useListDemoMeals({ query: { enabled: demo, refetchInterval: 15000 } });
  const meals = demo ? demoMeals : liveMeals;
  const reserve = useMutation({ mutationFn: (data: ReservationInput) => demo ? reserveDemoMeal(data) : reserveMeal(data) });
  const [q, setQ] = useState("");
  const [area, setArea] = useState("all");
  const [minQty, setMinQty] = useState(1);
  const [sort, setSort] = useState<Sort>("deadline");
  const [view, setView] = useState<"list" | "map">("list");
  const [selected, setSelected] = useState<string | null>(null);
  const [user, setUser] = useState<{ lat: number; lng: number } | null>(null);
  const [geoState, setGeoState] = useState<"idle" | "loading" | "error">("idle");
  const [confirmed, setConfirmed] = useState<Reservation | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);

  const list = useMemo(() => meals.data ?? [], [meals.data]);
  const areas = useMemo(() => Array.from(new Set(list.map((m) => m.area))).sort(), [list]);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    const rows = list
      .filter((m) => area === "all" || m.area === area)
      .filter((m) => m.available >= minQty)
      .filter((m) => !s || [m.title, m.organisation, m.address, m.area, m.description].some((f) => f.toLowerCase().includes(s)))
      .map((m) => ({ m, km: user && m.latitude != null && m.longitude != null ? distanceKm(user, { lat: m.latitude, lng: m.longitude }) : null }));
    rows.sort((a, b) =>
      sort === "quantity" ? b.m.available - a.m.available :
      sort === "distance" ? (a.km ?? 1e9) - (b.km ?? 1e9) :
      new Date(a.m.deadline).getTime() - new Date(b.m.deadline).getTime());
    return rows;
  }, [list, area, minQty, q, sort, user]);

  const points: MapPoint[] = useMemo(() => filtered.filter((r) => r.m.latitude != null && r.m.longitude != null)
    .map((r) => ({ id: r.m.id, lat: r.m.latitude as number, lng: r.m.longitude as number, label: `${r.m.title} — ${r.m.available} left` })), [filtered]);

  const locate = () => {
    if (!navigator.geolocation) { setGeoState("error"); return; }
    setGeoState("loading");
    navigator.geolocation.getCurrentPosition(
      (p) => { setUser({ lat: p.coords.latitude, lng: p.coords.longitude }); setSort("distance"); setGeoState("idle"); },
      () => setGeoState("error"), { timeout: 10000 });
  };

  const doReserve = (m: Meal) => {
    setPendingId(m.id);
    reserve.mutate({ listingId: m.id }, {
      onSuccess: (r) => setConfirmed(r),
      onError: (e) => toast({ variant: "destructive", title: "Could not reserve", description: errorMessage(e) }),
      onSettled: () => {
        setPendingId(null);
        qc.invalidateQueries({ queryKey: demo ? getListDemoMealsQueryKey() : getListMealsQueryKey() });
        qc.invalidateQueries({ queryKey: demo ? getListMyDemoReservationsQueryKey() : getListMyReservationsQueryKey() });
        if (!demo) qc.invalidateQueries({ queryKey: getGetImpactQueryKey() });
      },
    });
  };

  return (
    <>
      {planner ? <div className="mx-auto max-w-6xl px-4 py-12 text-[#29241f]"><p className="text-xs uppercase tracking-[.24em]">Raah-e-Iftar · Ramadan meal planner</p><h1 className="mt-4 max-w-xl font-display text-5xl font-bold leading-tight md:text-7xl">Find your Iftar.<br/><span className="underline decoration-wavy decoration-[#e8b53f] underline-offset-8">Reserve. Collect.</span></h1><p className="mt-6 max-w-lg text-sm">Choose a free meal from an approved provider. Reserve one portion and show your pickup code at collection.</p></div> : <PageHeader eyebrow={demo ? "Fictional demo" : "Find"} title={demo ? "Try finding a demo meal" : "Meals open for pickup"}>
        {demo ? "These listings are fictional. Do not travel to these locations for pickup." : "Find open Iftar listings from approved providers. Deadlines are in Pakistan Standard Time."}
      </PageHeader>}
      <div className="mx-auto max-w-6xl px-4">
        <div className="rounded-2xl bg-card border border-border p-3 md:p-4 grid gap-3 md:grid-cols-[1fr_auto_auto_auto] items-end">
          <label className="relative block">
            <span className="sr-only">Search meals</span>
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" aria-hidden />
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by meal, organisation or street" className={`${inputCls} pl-10`} data-testid="input-search" />
          </label>
          <label className="text-xs font-medium text-muted-foreground grid gap-1">Area
            <select value={area} onChange={(e) => setArea(e.target.value)} className={inputCls} data-testid="select-area">
              <option value="all">All areas</option>
              {areas.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
          </label>
          <label className="text-xs font-medium text-muted-foreground grid gap-1">At least
            <select value={minQty} onChange={(e) => setMinQty(Number(e.target.value))} className={inputCls} data-testid="select-quantity">
              {[1, 5, 10, 25, 50].map((n) => <option key={n} value={n}>{n} left</option>)}
            </select>
          </label>
          <label className="text-xs font-medium text-muted-foreground grid gap-1">Sort
            <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className={inputCls} data-testid="select-sort">
              <option value="deadline">Soonest deadline</option>
              <option value="quantity">Most portions</option>
              <option value="distance" disabled={!user}>Nearest{user ? "" : " (share location)"}</option>
            </select>
          </label>
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button onClick={locate} className={btnGhost} disabled={geoState === "loading"} data-testid="button-locate">
              {geoState === "loading" ? <Loader2 className="h-4 w-4 animate-spin" /> : <LocateFixed className="h-4 w-4" />}
              {user ? "Location on" : "Use my location"}
            </button>
            <p className="text-xs text-muted-foreground max-w-[16rem]" aria-live="polite">
              {geoState === "error" ? "Location unavailable. You can still search by area." : user ? "Distances are estimated in your browser only." : "Optional. Never sent to our server."}
            </p>
          </div>
          <div role="tablist" aria-label="View" className="inline-flex rounded-full bg-secondary p-1 md:hidden">
            {(["list", "map"] as const).map((v) => (
              <button key={v} role="tab" aria-selected={view === v} onClick={() => setView(v)} data-testid={`button-view-${v}`}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-medium ${view === v ? "bg-card shadow-sm text-primary" : "text-muted-foreground"}`}>
                {v === "list" ? <List className="h-4 w-4" /> : <MapIcon className="h-4 w-4" />}{v === "list" ? "List" : "Map"}
              </button>
            ))}
          </div>
        </div>

        <div className={`mt-6 grid gap-6 items-start ${planner ? "md:grid-cols-[minmax(0,3fr)_minmax(0,1fr)]" : "md:grid-cols-[1fr_1.05fr]"}`}>
          <section aria-label="Meal list" className={`${view === "map" ? "hidden md:block" : ""} ${planner ? "rounded-3xl border-2 border-[#29241f] bg-[#fffdf8] p-4" : ""}`}>
            <p className="text-sm text-muted-foreground mb-3" aria-live="polite" data-testid="text-result-count">
              {meals.isSuccess && `${filtered.length} of ${list.length} listing${list.length === 1 ? "" : "s"}`}
            </p>
            {meals.isLoading ? (
              <div className="grid gap-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-44 rounded-2xl" />)}</div>
            ) : meals.isError ? (
              <ErrorState message={errorMessage(meals.error)} onRetry={() => meals.refetch()} />
            ) : filtered.length === 0 ? (
              <EmptyState icon={<UtensilsCrossed className="h-6 w-6" />} title={list.length ? "Nothing matches" : "No meals listed yet"}
                body={list.length ? "Try a different area or lower the portion filter." : "Providers have not published any Iftar yet. Check back closer to Maghrib."}
                action={list.length ? <button className={btnGhost} onClick={() => { setQ(""); setArea("all"); setMinQty(1); }} data-testid="button-clear-filters">Clear filters</button> : undefined} />
            ) : (
              <ul className={`grid gap-3 ${planner ? "sm:grid-cols-2 lg:grid-cols-3" : ""}`}>
                {filtered.map(({ m, km }, i) => {
                  const rel = relativeDeadline(m.deadline);
                  const sold = m.available <= 0;
                  return (
                    <li key={m.id} className="rise" style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}>
                      <article onMouseEnter={() => setSelected(m.id)} data-testid={`card-meal-${m.id}`}
                        style={planner ? {backgroundColor: ["#FFE9E2", "#E9F1E0", "#FBF0D8", "#F1E7F7", "#E3EEF9"][i % 5]} : undefined}
                        className={`rounded-2xl bg-card border p-5 transition-all ${selected === m.id ? "border-accent shadow-[0_12px_30px_-18px_hsl(40_62%_40%/0.6)]" : "border-border"}`}>
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-xs font-medium text-muted-foreground">{m.organisation}</p>
                            <h3 className="font-display text-xl text-primary mt-0.5">{m.title}</h3>
                          </div>
                          {m.demo && <DemoTag />}
                        </div>
                        <p className="text-sm text-foreground/75 mt-2 line-clamp-2">{m.description}</p>
                        <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                          <div className="flex items-start gap-2 col-span-2"><MapPin className="h-4 w-4 text-accent mt-0.5 shrink-0" aria-hidden /><dt className="sr-only">Location</dt><dd>{m.address}, {m.area}{km != null && <span className="text-muted-foreground"> &middot; {km.toFixed(1)} km</span>}</dd></div>
                          <div className="flex items-center gap-2"><Clock className="h-4 w-4 text-accent shrink-0" aria-hidden /><dt className="sr-only">Deadline</dt><dd>{formatDeadline(m.deadline)}</dd></div>
                          <div className="flex items-center gap-2"><Users className="h-4 w-4 text-accent shrink-0" aria-hidden /><dt className="sr-only">Portions</dt><dd data-testid={`text-available-${m.id}`}><strong>{m.available}</strong> of {m.quantity} left</dd></div>
                        </dl>
                        <div className="mt-4 h-1.5 rounded-full bg-secondary overflow-hidden" aria-hidden>
                          <div className="h-full bg-primary rounded-full origin-left transition-transform duration-700" style={{ transform: `scaleX(${m.quantity ? m.available / m.quantity : 0})` }} />
                        </div>
                        <div className="mt-4 flex items-center justify-between gap-3">
                          <span className={`text-xs font-semibold ${rel.urgent ? "text-destructive" : "text-muted-foreground"}`}>{rel.label}</span>
                          <button onClick={() => doReserve(m)} disabled={sold || rel.passed || pendingId === m.id} className={btnPrimary} data-testid={`button-reserve-${m.id}`}>
                            {pendingId === m.id && <Loader2 className="h-4 w-4 animate-spin" />}
                            {sold ? "All reserved" : rel.passed ? "Closed" : "Reserve one"}
                          </button>
                        </div>
                      </article>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
          <section aria-label="Map" className={`md:sticky md:top-24 ${view === "list" && !planner ? "hidden md:block" : ""}`}>
            {planner && <aside className="mb-5 rounded-3xl bg-[#29241f] p-5 text-white shadow-[4px_5px_0_#e8b53f]"><h2 className="font-display text-2xl">Your pickup</h2><p className="my-3 text-sm text-white/80">After reserving, find your six-digit code and collection deadline in My reservations.</p><Link href="/reservations" className="block rounded-xl bg-[#ff7859] px-3 py-2 text-center font-semibold text-[#29241f]">My reservations</Link><Link href="/demo/meals" className="mt-4 block text-sm underline">Try fictional demo meals</Link></aside>}
            <MealMap points={points} selectedId={selected} onSelect={setSelected} user={user} className="h-[60vh] md:h-[560px]" />
            <p className="text-xs text-muted-foreground mt-2">{points.length} pinned. Listings without coordinates appear only in the list.</p>
          </section>
        </div>
      </div>

      <Dialog open={!!confirmed} onOpenChange={(o) => !o && setConfirmed(null)}>
        <DialogContent className="rounded-3xl bg-card sm:max-w-md">
          <div className="text-center">
            <CheckCircle2 className="h-10 w-10 text-primary mx-auto" aria-hidden />
            <DialogTitle className="font-display text-3xl text-primary mt-3">Reserved</DialogTitle>
            <DialogDescription className="mt-1">{confirmed?.title} &middot; {confirmed?.organisation}</DialogDescription>
            <p className="mt-6 text-xs uppercase tracking-[0.2em] text-muted-foreground">Your pickup code</p>
            <p className="font-mono text-5xl font-bold tracking-[0.25em] text-primary mt-2 rounded-2xl bg-secondary py-5" data-testid="text-confirm-code" aria-label={`Code ${confirmed?.code.split("").join(" ")}`}>{confirmed?.code}</p>
            <p className="text-sm text-muted-foreground mt-4">
              {demo ? "This is a practice reservation. Do not travel to the demo pickup point." :
                <>Collect by {confirmed && formatDeadline(confirmed.deadline)} at {confirmed?.address}. Show your six-digit code to the volunteer at pickup.</>}
            </p>
            <div className="mt-6 flex gap-2 justify-center">
              <Link href={demo ? "/demo/reservations" : "/reservations"} className={btnPrimary} data-testid="link-view-reservations">View my reservations</Link>
              <button className={btnGhost} onClick={() => setConfirmed(null)} data-testid="button-close-confirm">Keep browsing</button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
