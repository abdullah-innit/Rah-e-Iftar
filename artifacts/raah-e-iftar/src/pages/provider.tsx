import { useState, type ReactNode } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Pencil, Eye, EyeOff, ShieldCheck, PackageCheck, Loader2, FlaskConical, Inbox, MapPin } from "lucide-react";
import {
  useListDemoProviders, useGetProviderDashboard, useGetLiveProviderDashboard,
  createMeal, updateMeal, verifyPickup, collectMeal, createLiveMeal, updateLiveMeal, verifyLivePickup, collectLiveMeal,
  getGetProviderDashboardQueryKey, getGetLiveProviderDashboardQueryKey, getListMealsQueryKey, getGetImpactQueryKey,
  getListMyReservationsQueryKey, getListDemoMealsQueryKey, getListMyDemoReservationsQueryKey,
  type Meal, type MealInput, type PickupInput, type ProviderReservation,
} from "@workspace/api-client-react";
import { PageHeader, ErrorState, EmptyState, StatusBadge, btnPrimary, btnGhost, inputCls } from "@/components/shell";
import { MealMap } from "@/components/meal-map";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { ProviderSignOut } from "@/components/provider-auth";
import { formatDeadline, errorMessage, karachiLocalToUtcIso, utcIsoToKarachiLocal, defaultKarachiDeadline } from "@/lib/format";

type FormState = { organisation: string; title: string; address: string; area: string; description: string; quantity: string; deadline: string; lat: string; lng: string };

function toForm(m: Meal | null, org: string): FormState {
  return m ? {
    organisation: m.organisation, title: m.title, address: m.address, area: m.area, description: m.description,
    quantity: String(m.quantity), deadline: utcIsoToKarachiLocal(m.deadline),
    lat: m.latitude != null ? String(m.latitude) : "", lng: m.longitude != null ? String(m.longitude) : "",
  } : { organisation: org, title: "", address: "", area: "", description: "", quantity: "50", deadline: defaultKarachiDeadline(), lat: "", lng: "" };
}

function validate(f: FormState): Record<string, string> {
  const e: Record<string, string> = {};
  const len = (k: keyof FormState, min: number, max: number, label: string) => {
    const v = f[k].trim();
    if (v.length < min || v.length > max) e[k] = `${label} must be ${min}–${max} characters.`;
  };
  len("organisation", 2, 100, "Organisation"); len("title", 2, 100, "Title"); len("address", 3, 180, "Address");
  len("area", 2, 80, "Area"); len("description", 3, 500, "Description");
  const q = Number(f.quantity);
  if (!Number.isInteger(q) || q < 1 || q > 10000) e.quantity = "Enter a whole number from 1 to 10,000.";
  if (!f.deadline) e.deadline = "Choose a deadline.";
  const hasLat = f.lat.trim() !== "", hasLng = f.lng.trim() !== "";
  if (hasLat !== hasLng) e.coords = "Enter both latitude and longitude, or leave both empty.";
  if (hasLat && (Number.isNaN(Number(f.lat)) || Math.abs(Number(f.lat)) > 90)) e.coords = "Latitude must be between -90 and 90.";
  if (hasLng && (Number.isNaN(Number(f.lng)) || Math.abs(Number(f.lng)) > 180)) e.coords = "Longitude must be between -180 and 180.";
  return e;
}

function toInput(f: FormState, published: boolean): MealInput {
  const has = f.lat.trim() !== "" && f.lng.trim() !== "";
  return {
    organisation: f.organisation.trim(), title: f.title.trim(), address: f.address.trim(), area: f.area.trim(), description: f.description.trim(),
    quantity: Number(f.quantity), deadline: karachiLocalToUtcIso(f.deadline), published,
    latitude: has ? Number(f.lat) : null, longitude: has ? Number(f.lng) : null,
  };
}

function mealToInput(m: Meal, published: boolean): MealInput {
  return { organisation: m.organisation, title: m.title, address: m.address, area: m.area, description: m.description, quantity: m.quantity, deadline: m.deadline, published, latitude: m.latitude ?? null, longitude: m.longitude ?? null };
}

export default function Provider() {
  const providers = useListDemoProviders();
  const [selectedId, setSelectedId] = useState("");
  const providerId = selectedId || providers.data?.[0]?.id || "";
  const selector = (
    <label className="grid gap-1 text-xs font-medium text-muted-foreground min-w-[16rem]">Acting as (fictional)
      {providers.isLoading ? <Skeleton className="h-11 rounded-xl" /> :
        <select value={providerId} onChange={(e) => setSelectedId(e.target.value)} className={inputCls} data-testid="select-provider">
          {!providerId && <option value="">No demo provider available</option>}
          {(providers.data ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>}
    </label>
  );
  return <DistributionDesk key={providerId} providerId={providerId} demo selector={selector}
    providerError={providers.isError ? <ErrorState message={errorMessage(providers.error)} onRetry={() => providers.refetch()} /> : null} />;
}

export function DistributionDesk({ providerId, demo = false, identity, selector, providerError }: {
  providerId: string; demo?: boolean; identity?: string; selector?: ReactNode; providerError?: ReactNode;
}) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const demoKey = getGetProviderDashboardQueryKey(providerId);
  const liveKey = [...getGetLiveProviderDashboardQueryKey(), identity, providerId] as const;
  const demoDash = useGetProviderDashboard(providerId, { query: { enabled: demo && !!providerId, queryKey: demoKey, refetchInterval: 10000 } });
  const liveDash = useGetLiveProviderDashboard({ query: { enabled: !demo && !!identity, queryKey: liveKey, refetchInterval: 10000 } });
  const dash = demo ? demoDash : liveDash;
  const create = useMutation({ mutationFn: ({ data }: { data: MealInput }) => demo ? createMeal(providerId, data) : createLiveMeal(data) });
  const update = useMutation({ mutationFn: ({ id, data }: { id: string; data: MealInput }) => demo ? updateMeal(providerId, id, data) : updateLiveMeal(id, data) });
  const verify = useMutation({ mutationFn: (data: PickupInput) => demo ? verifyPickup(providerId, data) : verifyLivePickup(data) });
  const collect = useMutation({ mutationFn: (data: PickupInput) => demo ? collectMeal(providerId, data) : collectLiveMeal(data) });

  const [editing, setEditing] = useState<Meal | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<FormState>(toForm(null, ""));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const [pointId, setPointId] = useState("");
  const [code, setCode] = useState("");
  const [candidate, setCandidate] = useState<ProviderReservation | null>(null);
  const [pickupMsg, setPickupMsg] = useState<{ kind: "error" | "ok"; text: string } | null>(null);

  const resetPickup = () => { setCandidate(null); setPickupMsg(null); };

  const refreshAll = () => {
    qc.invalidateQueries({ queryKey: demo ? demoKey : liveKey });
    qc.invalidateQueries({ queryKey: demo ? getListDemoMealsQueryKey() : getListMealsQueryKey() });
    if (!demo) qc.invalidateQueries({ queryKey: getGetImpactQueryKey() });
    qc.invalidateQueries({ queryKey: demo ? getListMyDemoReservationsQueryKey() : getListMyReservationsQueryKey() });
  };

  const providerName = dash.data?.provider.name ?? "";
  const openForm = (m: Meal | null) => { setEditing(m); setForm(toForm(m, providerName)); setErrors({}); setFormOpen(true); };

  const submit = (published: boolean) => {
    const e = validate(form);
    setErrors(e);
    if (Object.keys(e).length) return;
    const data = toInput(form, published);
    const opts = {
      onSuccess: () => { toast({ title: editing ? "Listing updated" : published ? "Listing published" : "Draft saved" }); setFormOpen(false); },
      onError: (err: unknown) => setErrors({ submit: errorMessage(err) }),
      onSettled: refreshAll,
    };
    if (editing) update.mutate({ id: editing.id, data }, opts);
    else create.mutate({ data }, opts);
  };

  const toggle = (m: Meal) => {
    setTogglingId(m.id);
    update.mutate({ id: m.id, data: mealToInput(m, !m.published) }, {
      onSuccess: () => toast({ title: m.published ? "Unpublished" : "Published", description: m.title }),
      onError: (err) => toast({ variant: "destructive", title: "Could not change visibility", description: errorMessage(err) }),
      onSettled: () => { setTogglingId(null); refreshAll(); },
    });
  };

  const doVerify = () => {
    if (!/^\d{6}$/.test(code) || !pointId || verify.isPending || collect.isPending) return;
    resetPickup();
    verify.mutate({ code, listingId: pointId }, {
      onSuccess: (r) => { setCandidate(r); setPickupMsg({ kind: "ok", text: "Code is valid. Hand over the meal, then confirm." }); },
      onError: (err) => { setCandidate(null); setPickupMsg({ kind: "error", text: errorMessage(err, "That code did not match a reservation here.") }); },
    });
  };
  const doCollect = () => {
    if (!candidate) return;
    collect.mutate({ code, listingId: pointId }, {
      onSuccess: () => { toast({ title: "Collection confirmed", description: candidate.title }); setCode(""); setCandidate(null); setPickupMsg({ kind: "ok", text: "Marked as collected." }); },
      onError: (err) => setPickupMsg({ kind: "error", text: errorMessage(err) }),
      onSettled: refreshAll,
    });
  };

  const listings = dash.data?.listings ?? [];
  const reservations = [...(dash.data?.reservations ?? [])].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  const set = (k: keyof FormState) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const pin = form.lat && form.lng && !Number.isNaN(Number(form.lat)) && !Number.isNaN(Number(form.lng)) ? { lat: Number(form.lat), lng: Number(form.lng) } : null;
  const saving = create.isPending || (update.isPending && !togglingId);

  return (
    <>
      <PageHeader eyebrow="Provider workspace" title="Distribution desk">
        {demo ? <span className="inline-flex items-center gap-2 rounded-full bg-accent/15 border border-accent/40 px-3 py-1 text-sm font-semibold text-[hsl(40_60%_28%)]">
          <FlaskConical className="h-4 w-4" aria-hidden /> Demo only — fictional providers, no sign-in, not for real distribution.
        </span> : <span>{providerName || "Approved provider"} · Private live workspace</span>}
      </PageHeader>
      <div className="mx-auto max-w-6xl px-4 grid gap-8">
        <div className="flex flex-wrap items-end gap-3">
          {demo ? selector : <ProviderSignOut />}
          <button className={btnPrimary} onClick={() => openForm(null)} disabled={!dash.data || dash.isError} data-testid="button-new-listing"><Plus className="h-4 w-4" /> New listing</button>
        </div>
        {providerError}
        {dash.isError && <ErrorState message={errorMessage(dash.error)} onRetry={() => dash.refetch()} />}
        {!dash.isError && dash.isLoading && <Skeleton className="h-40 rounded-2xl" />}

        {dash.data && !dash.isError && <>
        <section className="rounded-3xl bg-primary text-primary-foreground p-6 md:p-8" aria-labelledby="pickup-h">
          <h2 id="pickup-h" className="font-display text-3xl">Pickup check</h2>
          <p className="text-primary-foreground/70 text-sm mt-1">1. Choose your distribution point. 2. Verify the six-digit code. 3. Confirm collection separately.</p>
          <div className="mt-5 grid gap-3 md:grid-cols-[1fr_auto_auto] items-end">
            <label className="grid gap-1 text-xs font-medium text-primary-foreground/70">Distribution point
              <select value={pointId} disabled={verify.isPending || collect.isPending} onChange={(e) => { setPointId(e.target.value); resetPickup(); }} className={`${inputCls} text-foreground`} data-testid="select-point">
                <option value="">Select a listing…</option>
                {listings.map((l) => <option key={l.id} value={l.id}>{l.title} — {l.area}</option>)}
              </select>
            </label>
            <label className="grid gap-1 text-xs font-medium text-primary-foreground/70">Code
              <input inputMode="numeric" autoComplete="off" maxLength={6} value={code} disabled={verify.isPending || collect.isPending}
                onChange={(e) => { setCode(e.target.value.replace(/\D/g, "").slice(0, 6)); resetPickup(); }}
                onKeyDown={(e) => e.key === "Enter" && doVerify()} placeholder="000000" aria-describedby="pickup-msg"
                className={`${inputCls} text-foreground font-mono text-2xl tracking-[0.4em] text-center w-full md:w-52`} data-testid="input-code" />
            </label>
            <button onClick={doVerify} disabled={!pointId || code.length !== 6 || verify.isPending || collect.isPending} className="inline-flex items-center justify-center gap-2 rounded-full bg-accent px-5 py-3 text-sm font-semibold text-accent-foreground disabled:opacity-50" data-testid="button-verify">
              {verify.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />} Verify code
            </button>
          </div>
          <div id="pickup-msg" aria-live="polite" className="mt-4">
            {pickupMsg && <p role={pickupMsg.kind === "error" ? "alert" : "status"} className={`text-sm rounded-xl px-4 py-3 ${pickupMsg.kind === "error" ? "bg-destructive/90 text-destructive-foreground" : "bg-primary-foreground/10"}`} data-testid="status-pickup">{pickupMsg.text}</p>}
          </div>
          {candidate && (
            <div className="mt-4 rounded-2xl bg-card text-foreground p-5 flex flex-col sm:flex-row sm:items-center gap-4 rise" data-testid="card-candidate">
              <div className="flex-1">
                <div className="flex items-center gap-2"><StatusBadge status={candidate.status} /><span className="font-mono text-sm text-muted-foreground">{code}</span></div>
                <p className="font-display text-xl text-primary mt-2">{candidate.title}</p>
                <p className="text-sm text-muted-foreground">Reserved {formatDeadline(candidate.createdAt)}</p>
              </div>
              <button onClick={doCollect} disabled={collect.isPending || candidate.status !== "RESERVED"} className={btnPrimary} data-testid="button-confirm-collect">
                {collect.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <PackageCheck className="h-4 w-4" />} Confirm collected
              </button>
            </div>
          )}
        </section>

        <section aria-labelledby="listings-h">
          <h2 id="listings-h" className="font-display text-3xl text-primary">Listings</h2>
          <div className="mt-4">
            {listings.length === 0 ? <EmptyState icon={<Plus className="h-6 w-6" />} title="No listings yet" body="Create a draft or publish your first Iftar listing."
                action={<button className={btnPrimary} onClick={() => openForm(null)} data-testid="button-empty-new">New listing</button>} /> : (
              <ul className="grid md:grid-cols-2 gap-3">
                {listings.map((m) => (
                  <li key={m.id} className="rounded-2xl bg-card border border-border p-5" data-testid={`card-listing-${m.id}`}>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${m.published ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"}`}>{m.published ? "Published" : "Draft"}</span>
                        <h3 className="font-display text-xl text-primary mt-2">{m.title}</h3>
                        <p className="text-sm text-muted-foreground flex gap-1 items-center"><MapPin className="h-3.5 w-3.5" />{m.area}{m.latitude == null && " · no map pin"}</p>
                      </div>
                      <p className="text-right text-sm"><strong className="font-display text-2xl text-primary">{m.available}</strong><span className="text-muted-foreground">/{m.quantity}</span></p>
                    </div>
                    <p className="text-sm mt-2">Deadline {formatDeadline(m.deadline)}</p>
                    <div className="mt-4 flex gap-2">
                      <button className={btnGhost} onClick={() => openForm(m)} data-testid={`button-edit-${m.id}`}><Pencil className="h-4 w-4" /> Edit</button>
                      <button className={btnGhost} onClick={() => toggle(m)} disabled={togglingId === m.id} data-testid={`button-toggle-${m.id}`}>
                        {togglingId === m.id ? <Loader2 className="h-4 w-4 animate-spin" /> : m.published ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        {m.published ? "Unpublish" : "Publish"}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <section aria-labelledby="res-h">
          <h2 id="res-h" className="font-display text-3xl text-primary">Reservations</h2>
          <div className="mt-4">
            {reservations.length === 0 ? (
              <EmptyState icon={<Inbox className="h-6 w-6" />} title="No reservations yet" body="When someone reserves from your listings, they will appear here. Codes stay private to the seeker." />
            ) : (
              <div className="rounded-2xl border border-border bg-card overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-left text-xs uppercase tracking-wider text-muted-foreground bg-secondary/60">
                    <tr><th className="px-4 py-3">Meal</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Reserved</th><th className="px-4 py-3">Deadline</th></tr>
                  </thead>
                  <tbody>
                    {reservations.map((r) => (
                      <tr key={r.id} className="border-t border-border" data-testid={`row-reservation-${r.id}`}>
                        <td className="px-4 py-3 font-medium">{r.title}</td>
                        <td className="px-4 py-3"><StatusBadge status={r.status} /></td>
                        <td className="px-4 py-3 whitespace-nowrap">{formatDeadline(r.createdAt)}</td>
                        <td className="px-4 py-3 whitespace-nowrap">{formatDeadline(r.deadline)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
        </>}
      </div>

      <Dialog open={formOpen && !dash.isError} onOpenChange={(o) => !saving && setFormOpen(o)}>
        <DialogContent className="rounded-3xl bg-card sm:max-w-2xl max-h-[92dvh] overflow-y-auto">
          <DialogTitle className="font-display text-3xl text-primary">{editing ? "Edit listing" : "New listing"}</DialogTitle>
          <DialogDescription>{demo && "Fictional demo data only. "}Deadline is entered in Asia/Karachi time (UTC+5) and stored in UTC.</DialogDescription>
          <form className="grid gap-4 mt-2" onSubmit={(e) => { e.preventDefault(); submit(editing ? editing.published : true); }} noValidate>
            <div className="grid sm:grid-cols-2 gap-4">
              <Field label="Organisation" err={errors.organisation}><input className={inputCls} readOnly={!demo} value={form.organisation} onChange={set("organisation")} data-testid="input-organisation" /></Field>
              <Field label="Meal title" err={errors.title}><input className={inputCls} value={form.title} onChange={set("title")} placeholder="Daal chawal and dates" data-testid="input-title" /></Field>
              <Field label="Address" err={errors.address}><input className={inputCls} value={form.address} onChange={set("address")} data-testid="input-address" /></Field>
              <Field label="Area" err={errors.area}><input className={inputCls} value={form.area} onChange={set("area")} placeholder="Saddar" data-testid="input-area" /></Field>
            </div>
            <Field label="Description" err={errors.description}><textarea rows={3} className={inputCls} value={form.description} onChange={set("description")} data-testid="input-description" /></Field>
            <div className="grid sm:grid-cols-2 gap-4">
              <Field label="Portions" err={errors.quantity}><input type="number" min={1} max={10000} className={inputCls} value={form.quantity} onChange={set("quantity")} data-testid="input-quantity" /></Field>
              <Field label="Deadline (PKT, Asia/Karachi)" err={errors.deadline}><input type="datetime-local" className={inputCls} value={form.deadline} onChange={set("deadline")} data-testid="input-deadline" /></Field>
            </div>
            <fieldset className="grid gap-3">
              <legend className="text-sm font-semibold">Map pin <span className="font-normal text-muted-foreground">(optional — both or neither)</span></legend>
              <p className="text-xs text-muted-foreground -mt-1">Click the map to drop a pin, or type decimal coordinates (Karachi is about 24.86, 67.00).</p>
              <MealMap points={[]} pick={pin} onPick={(lat, lng) => setForm((f) => ({ ...f, lat: String(lat), lng: String(lng) }))} className="h-56" />
              <div className="grid grid-cols-[1fr_1fr_auto] gap-2 items-end">
                <Field label="Latitude"><input inputMode="decimal" className={inputCls} value={form.lat} onChange={set("lat")} data-testid="input-lat" /></Field>
                <Field label="Longitude"><input inputMode="decimal" className={inputCls} value={form.lng} onChange={set("lng")} data-testid="input-lng" /></Field>
                <button type="button" className={btnGhost} onClick={() => setForm((f) => ({ ...f, lat: "", lng: "" }))} data-testid="button-clear-pin">Clear</button>
              </div>
              {errors.coords && <p role="alert" className="text-sm text-destructive">{errors.coords}</p>}
            </fieldset>
            {errors.submit && <p role="alert" className="text-sm rounded-xl bg-destructive/10 text-destructive px-4 py-3">{errors.submit}</p>}
            <div className="flex flex-wrap justify-end gap-2 pt-2">
              {editing ? (
                <button type="submit" className={btnPrimary} disabled={saving} data-testid="button-save">{saving && <Loader2 className="h-4 w-4 animate-spin" />}Save changes</button>
              ) : (<>
                <button type="button" className={btnGhost} disabled={saving} onClick={() => submit(false)} data-testid="button-save-draft">Save as draft</button>
                <button type="submit" className={btnPrimary} disabled={saving} data-testid="button-publish">{saving && <Loader2 className="h-4 w-4 animate-spin" />}Publish</button>
              </>)}
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

function Field({ label, err, children }: { label: string; err?: string; children: ReactNode }) {
  return (
    <label className="grid gap-1 text-sm font-medium">
      {label}
      {children}
      {err && <span role="alert" className="text-xs text-destructive font-normal">{err}</span>}
    </label>
  );
}
