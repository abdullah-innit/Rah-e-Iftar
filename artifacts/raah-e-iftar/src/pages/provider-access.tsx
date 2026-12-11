import { useAuth } from "@clerk/react";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "wouter";
import { getGetProviderAccessQueryKey, useApplyForProviderAccess, useGetProviderAccess } from "@workspace/api-client-react";
import { PageHeader, ErrorState, btnPrimary, btnGhost, inputCls } from "@/components/shell";
import { ProviderSignOut, providerAuthAvailable } from "@/components/provider-auth";
import { DistributionDesk } from "@/pages/provider";
import { errorMessage } from "@/lib/format";

export default function ProviderAccessPage() {
  if (!providerAuthAvailable) {
    return <AccessIntro><p role="alert">Provider sign-in is not available right now.</p></AccessIntro>;
  }
  return <ProviderSession />;
}

function ProviderSession() {
  const { isLoaded, userId, sessionId } = useAuth();
  if (!isLoaded) return <AccessIntro><p role="status">Checking sign-in…</p></AccessIntro>;
  if (!userId || !sessionId) return (
    <AccessIntro>
      <div className="flex flex-wrap gap-3">
        <Link className={btnPrimary} href="/sign-in">Sign in</Link>
        <Link className={btnGhost} href="/sign-up">Create an account</Link>
      </div>
    </AccessIntro>
  );
  return <SignedInAccess key={sessionId} identity={sessionId} />;
}

function AccessIntro({ children }: { children: React.ReactNode }) {
  return (
    <>
      <PageHeader eyebrow="Provider workspace" title="Provider access">
        Sign in to request approval for your organisation. Once approved, you can publish real Iftar listings and confirm pickups at your assigned provider.
      </PageHeader>
      <div className="mx-auto max-w-6xl px-4">
        <div className="max-w-xl rounded-3xl border border-border bg-card p-6 grid gap-5">
          {children}
          <Link className={`${btnGhost} justify-self-start`} href="/demo/provider">Try the fictional provider demo</Link>
        </div>
      </div>
    </>
  );
}

function SignedInAccess({ identity }: { identity: string }) {
  const queryClient = useQueryClient();
  const key = [...getGetProviderAccessQueryKey(), identity] as const;
  const access = useGetProviderAccess({ query: { queryKey: key, refetchInterval: 10000 } });
  const apply = useApplyForProviderAccess();
  const [organisation, setOrganisation] = useState("");
  const [details, setDetails] = useState("");

  if (!access.isError && access.data?.status === "APPROVED" && access.data.provider) {
    return <DistributionDesk key={access.data.provider.id} providerId={access.data.provider.id} identity={identity} />;
  }
  return (
    <AccessIntro>
      {access.isError ? <ErrorState message={errorMessage(access.error)} onRetry={() => void access.refetch()} /> :
        !access.data ? <p role="status">Checking provider access…</p> :
        access.data.status === "PENDING" ? <div role="status">
          <h2 className="font-display text-2xl text-primary">Application pending</h2>
          <p className="mt-1 text-sm text-muted-foreground">A Raah-e-Iftar site operator will review your request and verify that you represent the organisation. Provider accounts cannot approve themselves or other applicants. This page updates after review.</p>
        </div> : access.data.status === "REJECTED" ? <div role="status">
          <h2 className="font-display text-2xl text-primary">Application not approved</h2>
          <p className="mt-1 text-sm text-muted-foreground">This account does not have access to the live workspace.</p>
        </div> :
        <form className="grid gap-4" onSubmit={(event) => {
          event.preventDefault();
          apply.mutate({ data: { organisation: organisation.trim(), details: details.trim() } }, {
            onSuccess: (result) => {
              queryClient.setQueryData(key, result);
              void queryClient.invalidateQueries({ queryKey: key });
            },
          });
        }}>
          <h2 className="font-display text-2xl text-primary">Request provider access</h2>
          <label className="grid gap-1 text-sm font-medium">Organisation name
            <input className={inputCls} required minLength={2} maxLength={100} value={organisation} onChange={(e) => setOrganisation(e.target.value)} />
          </label>
          <label className="grid gap-1 text-sm font-medium">How can we verify your organisation?
            <textarea className={inputCls} required rows={4} minLength={10} maxLength={1000} value={details}
              onChange={(e) => setDetails(e.target.value)} placeholder="Share a public website or organiser contact and describe your Iftar distribution." />
          </label>
          <p className="text-xs text-muted-foreground">Your verified account email and these details go to the review team, not to the public.</p>
          {apply.isError && <p role="alert" className="text-sm text-destructive">{errorMessage(apply.error)}</p>}
          <button className={`${btnPrimary} justify-self-start`} disabled={apply.isPending || organisation.trim().length < 2 || details.trim().length < 10}>
            {apply.isPending ? "Submitting…" : "Submit application"}
          </button>
        </form>}
      <div><ProviderSignOut /></div>
    </AccessIntro>
  );
}
