import { ClerkProvider, SignIn, SignUp, useAuth, useClerk } from "@clerk/react";
import { publishableKeyFromHost } from "@clerk/react/internal";
import { shadcn } from "@clerk/themes";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { PageHeader, btnGhost } from "@/components/shell";

const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");
const clerkPubKey = publishableKeyFromHost(
  window.location.hostname,
  import.meta.env.VITE_CLERK_PUBLISHABLE_KEY,
);
const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL;
export const providerAuthAvailable = Boolean(clerkPubKey);

function stripBase(path: string): string {
  return basePath && (path === basePath || path.startsWith(`${basePath}/`))
    ? path.slice(basePath.length) || "/"
    : path;
}

function ClearProviderCache() {
  const { addListener } = useClerk();
  const queryClient = useQueryClient();
  const previousId = useRef<string | null | undefined>(undefined);
  useEffect(() => addListener(({ user }) => {
    const currentId = user?.id ?? null;
    if (previousId.current !== undefined && previousId.current !== currentId) {
      queryClient.removeQueries({ predicate: ({ queryKey }) =>
        queryKey[0] === "/api/provider" || queryKey[0] === "/api/provider/access",
      });
    }
    previousId.current = currentId;
  }), [addListener, queryClient]);
  return null;
}

export function ProviderAuth({ children }: { children: ReactNode }) {
  const [, setLocation] = useLocation();
  if (!clerkPubKey) return children;
  return (
    <ClerkProvider
      publishableKey={clerkPubKey}
      proxyUrl={clerkProxyUrl}
      signInUrl={`${basePath}/sign-in`}
      signUpUrl={`${basePath}/sign-up`}
      signInForceRedirectUrl={`${basePath}/provider`}
      signUpForceRedirectUrl={`${basePath}/provider`}
      routerPush={(to) => setLocation(stripBase(to))}
      routerReplace={(to) => setLocation(stripBase(to), { replace: true })}
      localization={{
        signIn: { start: { title: "Provider sign-in", subtitle: "Open your Raah-e-Iftar workspace" } },
        signUp: { start: { title: "Create a provider account", subtitle: "Sign up to request access to live distribution" } },
      }}
      appearance={{
        theme: shadcn,
        cssLayerName: "clerk",
        options: { logoPlacement: "inside", logoLinkUrl: basePath || "/", logoImageUrl: `${window.location.origin}${basePath}/logo.svg` },
        variables: {
          colorPrimary: "#194332", colorPrimaryForeground: "#fffdf6", colorForeground: "#19372c", colorMutedForeground: "#4c6055",
          colorNeutral: "#19372c", colorBackground: "#fffdf6", colorInput: "#fffdf6",
          colorInputForeground: "#19372c", colorDanger: "#a12b25", fontFamily: "Figtree, sans-serif", borderRadius: "0.75rem",
        },
        elements: {
          rootBox: "flex w-full justify-center",
          cardBox: "bg-card border border-border rounded-2xl w-[440px] max-w-full overflow-hidden",
          card: "!bg-transparent !shadow-none !rounded-none",
          footer: "!bg-transparent !shadow-none !rounded-none",
          logoImage: "size-12",
          footerActionLink: "font-semibold text-primary underline",
        },
      }}
    >
      <ClearProviderCache />
      {children}
    </ClerkProvider>
  );
}

export function HeaderAccount() {
  return providerAuthAvailable ? <HeaderSession /> : null;
}

function HeaderSession() {
  const { isLoaded, isSignedIn } = useAuth();
  if (!isLoaded) return null;
  return isSignedIn ? <ProviderSignOut /> : <Link href="/sign-in" className={btnGhost}>Sign in</Link>;
}

export function ProviderSignOut() {
  const { signOut } = useClerk();
  return <button type="button" className={btnGhost} onClick={() => void signOut({ redirectUrl: basePath || "/" })}>Sign out</button>;
}

export function ProviderAuthPage({ signup = false }: { signup?: boolean }) {
  return (
    <>
      <PageHeader eyebrow="Private workspace" title={signup ? "Join as a provider" : "Sign in as a provider"}>
        Live meal distribution is only available to approved provider teams.
      </PageHeader>
      <div className="mx-auto max-w-lg px-4 flex flex-col items-center gap-4">
        {!providerAuthAvailable ? <p role="alert">Provider sign-in is not available right now.</p> :
          signup ? <SignUp routing="path" path={`${basePath}/sign-up`} signInUrl={`${basePath}/sign-in`} /> :
            <SignIn routing="path" path={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} />}
        <Link href="/provider" className={btnGhost}>Back to provider access</Link>
      </div>
    </>
  );
}
