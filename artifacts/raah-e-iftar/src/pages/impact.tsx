import { useGetImpact, getGetImpactQueryKey } from "@workspace/api-client-react";
import { PageHeader, ErrorState } from "@/components/shell";
import { Skeleton } from "@/components/ui/skeleton";
import { errorMessage } from "@/lib/format";

const KEYS = [
  { k: "published", l: "Meals published", d: "Total portions across listings that have been published." },
  { k: "available", l: "Portions available", d: "Unreserved portions right now." },
  { k: "reserved", l: "Currently reserved", d: "Codes waiting to be collected." },
  { k: "collected", l: "Collected", d: "Handovers verified and confirmed." },
  { k: "activePoints", l: "Active pickup points", d: "Distribution points with open listings." },
] as const;

export default function ImpactPage() {
  const impact = useGetImpact({ query: { queryKey: getGetImpactQueryKey(), refetchInterval: 15000 } });
  return (
    <>
      <PageHeader eyebrow="Impact" title="Live distribution activity">
        These figures cover real distributions only. Demo meals and practice pickups are excluded.
      </PageHeader>
      <div className="mx-auto max-w-6xl px-4">
        {impact.isError ? <ErrorState message={errorMessage(impact.error)} onRetry={() => impact.refetch()} /> : (
          <>
          {impact.data && KEYS.every(({ k }) => impact.data[k] === 0) && (
            <p className="mb-4 rounded-2xl border border-border bg-card p-4 text-sm text-muted-foreground">
              No live distribution activity yet. The totals will update when approved providers publish meals.
            </p>
          )}
          <div className="grid gap-px bg-border border border-border rounded-3xl overflow-hidden sm:grid-cols-2 lg:grid-cols-5">
            {KEYS.map((x, i) => (
              <div key={x.k} className={`p-6 md:p-8 rise ${i === 3 ? "bg-primary text-primary-foreground" : "bg-card"}`} style={{ animationDelay: `${i * 60}ms` }}>
                <p className="font-mono text-xs opacity-60">0{i + 1}</p>
                {impact.isLoading ? <Skeleton className="h-14 w-24 mt-6" /> :
                  <p className={`font-display text-6xl mt-6 ${i === 3 ? "text-accent" : "text-primary"}`} data-testid={`text-impact-${x.k}`}>{(impact.data?.[x.k] ?? 0).toLocaleString()}</p>}
                <p className="font-semibold mt-3">{x.l}</p>
                <p className={`text-sm mt-1 ${i === 3 ? "text-primary-foreground/70" : "text-muted-foreground"}`}>{x.d}</p>
              </div>
            ))}
          </div>
          </>
        )}
        <p className="text-xs text-muted-foreground mt-4">Refreshes every 15 seconds.</p>
      </div>
    </>
  );
}
