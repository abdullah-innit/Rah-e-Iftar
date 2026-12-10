import { useState } from "react";
import { Link } from "wouter";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Ticket, MapPin, Clock, Loader2 } from "lucide-react";
import {
  useListMyReservations, useListMyDemoReservations, cancelReservation, cancelDemoReservation,
  getListMyReservationsQueryKey, getListMealsQueryKey, getGetImpactQueryKey, getListMyDemoReservationsQueryKey, getListDemoMealsQueryKey,
  type Reservation,
} from "@workspace/api-client-react";
import { PageHeader, ErrorState, EmptyState, StatusBadge, DemoTag, btnPrimary, btnGhost } from "@/components/shell";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { formatDeadline, errorMessage } from "@/lib/format";

export default function Reservations({ demo = false }: { demo?: boolean }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const liveReservations = useListMyReservations({ query: { enabled: !demo, refetchInterval: 15000 } });
  const demoReservations = useListMyDemoReservations({ query: { enabled: demo, refetchInterval: 15000 } });
  const res = demo ? demoReservations : liveReservations;
  const cancel = useMutation({ mutationFn: (id: string) => demo ? cancelDemoReservation(id) : cancelReservation(id) });
  const [target, setTarget] = useState<Reservation | null>(null);

  const doCancel = () => {
    if (!target) return;
    const id = target.id;
    cancel.mutate(id, {
      onSuccess: () => toast({ title: "Reservation cancelled", description: "The portion is back for someone else." }),
      onError: (e) => toast({ variant: "destructive", title: "Could not cancel", description: errorMessage(e) }),
      onSettled: () => {
        setTarget(null);
        qc.invalidateQueries({ queryKey: demo ? getListMyDemoReservationsQueryKey() : getListMyReservationsQueryKey() });
        qc.invalidateQueries({ queryKey: demo ? getListDemoMealsQueryKey() : getListMealsQueryKey() });
        if (!demo) qc.invalidateQueries({ queryKey: getGetImpactQueryKey() });
      },
    });
  };

  const rows = [...(res.data ?? [])].sort((a, b) => (a.status === "RESERVED" ? -1 : 0) - (b.status === "RESERVED" ? -1 : 0) || new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  return (
    <>
      <PageHeader eyebrow={demo ? "Fictional demo" : "Your codes"} title={demo ? "My demo reservations" : "My reservations"}>
        {demo ? "Practice reservations are saved to this browser only. These codes cannot be used for real pickups." : "Saved to this browser only — no account needed. Show the six-digit code to the volunteer at pickup."}
      </PageHeader>
      <div className="mx-auto max-w-4xl px-4">
        {res.isLoading ? (
          <div className="grid gap-4">{[0, 1].map((i) => <Skeleton key={i} className="h-48 rounded-3xl" />)}</div>
        ) : res.isError ? (
          <ErrorState message={errorMessage(res.error)} onRetry={() => res.refetch()} />
        ) : rows.length === 0 ? (
          <EmptyState icon={<Ticket className="h-6 w-6" />} title="No reservations yet" body="When you reserve a meal, its pickup code will wait for you here."
            action={<Link href={demo ? "/demo/meals" : "/meals"} className={btnPrimary} data-testid="link-empty-browse">Find a meal</Link>} />
        ) : (
          <ul className="grid gap-4">
            {rows.map((r, i) => {
              const active = r.status === "RESERVED";
              return (
                <li key={r.id} className="rise" style={{ animationDelay: `${i * 50}ms` }}>
                  <article data-testid={`card-reservation-${r.id}`} className={`rounded-3xl border bg-card overflow-hidden grid md:grid-cols-[1fr_auto] ${active ? "border-accent/60" : "border-border opacity-80"}`}>
                    <div className="p-6">
                      <div className="flex flex-wrap items-center gap-2"><StatusBadge status={r.status} />{r.demo && <DemoTag />}</div>
                      <h2 className="font-display text-2xl text-primary mt-3">{r.title}</h2>
                      <p className="text-sm text-muted-foreground">{r.organisation}</p>
                      <div className="mt-4 grid gap-1.5 text-sm">
                        <p className="flex gap-2"><MapPin className="h-4 w-4 text-accent mt-0.5 shrink-0" aria-hidden />{r.address}</p>
                        <p className="flex gap-2"><Clock className="h-4 w-4 text-accent mt-0.5 shrink-0" aria-hidden />Collect by {formatDeadline(r.deadline)}</p>
                        <p className="text-xs text-muted-foreground">Reserved {formatDeadline(r.createdAt)}</p>
                      </div>
                      {active && (
                        <button onClick={() => setTarget(r)} className={`${btnGhost} mt-5 text-destructive`} data-testid={`button-cancel-${r.id}`}>Cancel reservation</button>
                      )}
                    </div>
                    <div className={`p-6 md:w-64 flex flex-col items-center justify-center border-t md:border-t-0 md:border-l border-dashed ${active ? "bg-primary text-primary-foreground border-accent/50" : "bg-secondary border-border"}`}>
                      <p className="text-[11px] uppercase tracking-[0.25em] opacity-70">Pickup code</p>
                      <p className={`font-mono text-4xl font-bold tracking-[0.2em] mt-2 ${active ? "" : "line-through opacity-50"}`} data-testid={`text-code-${r.id}`} aria-label={`Code ${r.code.split("").join(" ")}`}>{r.code}</p>
                    </div>
                  </article>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <AlertDialog open={!!target} onOpenChange={(o) => !o && !cancel.isPending && setTarget(null)}>
        <AlertDialogContent className="rounded-3xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display text-2xl text-primary">Cancel this reservation?</AlertDialogTitle>
            <AlertDialogDescription>{target?.title}. Your code {target?.code} will stop working and the portion is released.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-full" data-testid="button-keep">Keep it</AlertDialogCancel>
            <AlertDialogAction className="rounded-full bg-destructive text-destructive-foreground hover:bg-destructive/90" disabled={cancel.isPending}
              onClick={(e) => { e.preventDefault(); doCancel(); }} data-testid="button-confirm-cancel">
              {cancel.isPending && <Loader2 className="h-4 w-4 animate-spin" />} Yes, cancel
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
