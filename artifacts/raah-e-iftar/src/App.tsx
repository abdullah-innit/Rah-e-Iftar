import { type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import NotFound from '@/pages/not-found';
import Home from '@/pages/home';
import Meals from '@/pages/meals';
import Reservations from '@/pages/reservations';
import Provider from '@/pages/provider';
import ProviderAccessPage from '@/pages/provider-access';
import { ProviderAuth, ProviderAuthPage } from '@/components/provider-auth';
import ImpactPage from '@/pages/impact';
import { Shell } from '@/components/shell';
import { Route, Switch, useLocation, Router as WouterRouter } from 'wouter';

const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 5000, retry: 1 } } });

function Router() {
  return (
    <Shell>
      <RoutedErrorBoundary>
        <Switch>
          <Route path="/" component={Home} />
          <Route path="/meals"><Meals /></Route>
          <Route path="/reservations"><Reservations /></Route>
          <Route path="/provider" component={ProviderAccessPage} />
          <Route path="/sign-in/*?"><ProviderAuthPage /></Route>
          <Route path="/sign-up/*?"><ProviderAuthPage signup /></Route>
          <Route path="/demo/provider" component={Provider} />
          <Route path="/demo/meals"><Meals demo /></Route>
          <Route path="/demo/reservations"><Reservations demo /></Route>
          <Route path="/impact" component={ImpactPage} />
          <Route component={NotFound} />
        </Switch>
      </RoutedErrorBoundary>
    </Shell>
  );
}

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
          <ProviderAuth><Router /></ProviderAuth>
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
