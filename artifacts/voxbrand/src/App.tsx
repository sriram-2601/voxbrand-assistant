import { useEffect, useRef, type ReactNode } from "react";
import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { AuthProvider, Show, useUser, useClerk } from "@/lib/auth-context";
import { AuthForm } from "@/components/auth/auth-forms";
import { Link, Redirect, Route, Switch, useLocation, Router as WouterRouter } from "wouter";
import { ErrorBoundary } from "@/components/error-boundary";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";
import { VoxProvider } from "@/lib/store";
import { Shell, BrandMark } from "@/components/vox/shell";
import { CartSheet } from "@/components/vox/cart-sheet";
import { ProductDialog } from "@/components/vox/product-dialog";
import { Orb } from "@/components/vox/orb";
import AssistantPage from "@/pages/assistant";
import ComputerPage from "@/pages/computer";
import WelcomePage from "@/pages/welcome";
import BrandsPage from "@/pages/brands";
import DiscoverPage from "@/pages/discover";
import IntegrationsPage from "@/pages/integrations";
import AnalyticsPage from "@/pages/analytics";
import HistoryPage from "@/pages/history";
import AccountPage from "@/pages/account";

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } } });

const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

function stripBase(path: string): string {
  return basePath && path.startsWith(basePath)
    ? path.slice(basePath.length) || "/"
    : path;
}

function AuthFrame({ children, title, line }: { children: ReactNode; title: ReactNode; line: string }) {
  return (
    <div className="grid min-h-[100dvh] bg-[hsl(36_38%_95%)] text-[hsl(244_32%_13%)] lg:grid-cols-[1fr_1.05fr]">
      <div className="relative hidden flex-col justify-between overflow-hidden bg-[hsl(246_32%_9%)] p-10 text-[hsl(36_30%_92%)] lg:flex">
        <Link href="/" className="relative z-10" data-testid="link-auth-home"><span className="text-[hsl(36_30%_92%)]"><BrandMark /></span></Link>
        <div className="relative z-10 grid place-items-center"><Orb state="speaking" size={280} /></div>
        <div className="relative z-10">
          <h1 className="font-display text-5xl font-extrabold leading-[0.95]">{title}</h1>
          <p className="mt-4 max-w-md text-[hsl(36_30%_92%/0.7)]">{line}</p>
          <p className="mt-6 font-mono text-[10px] uppercase tracking-[0.16em] text-[hsl(36_30%_92%/0.5)]">Brands and catalogues in VoxBrand are simulated demos.</p>
        </div>
      </div>
      <div className="flex flex-col items-center justify-center px-4 py-10">
        <Link href="/" className="mb-6 lg:hidden"><BrandMark /></Link>
        {children}
        <Link href="/" className="mt-6 text-sm text-[hsl(244_10%_38%)] underline-offset-4 hover:underline" data-testid="link-continue-guest">Continue as guest</Link>
      </div>
    </div>
  );
}

function SignInPage() {
  return (
    <AuthFrame title={<>Welcome back to the <span className="font-italic-serif font-normal text-[hsl(10_88%_62%)]">counter.</span></>} line="Sign in to confirm demo orders and save brand configs. Your guest cart and conversations come with you.">
      <AuthForm mode="sign-in" />
    </AuthFrame>
  );
}

function SignUpPage() {
  return (
    <AuthFrame title={<>One voice for <span className="font-italic-serif font-normal text-[hsl(10_88%_62%)]">every shelf.</span></>} line="Create an account to check out, track orders and build your own brand assistant.">
      <AuthForm mode="sign-up" />
    </AuthFrame>
  );
}

function AccountRoute() {
  return (
    <>
      <Show when="signed-in">
        <AccountPage />
      </Show>
      <Show when="signed-out">
        <Redirect to="/sign-in" />
      </Show>
    </>
  );
}

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

function AppShellRoutes() {
  return (
    <Shell>
      <RoutedErrorBoundary>
        <Switch>
          <Route path="/" component={ComputerPage} />
          <Route path="/assistant" component={ComputerPage} />
          <Route path="/commerce-demo" component={AssistantPage} />
          <Route path="/welcome" component={WelcomePage} />
          <Route path="/brands" component={BrandsPage} />
          <Route path="/discover" component={DiscoverPage} />
          <Route path="/integrations" component={IntegrationsPage} />
          <Route path="/analytics" component={AnalyticsPage} />
          <Route path="/history" component={HistoryPage} />
          <Route path="/account" component={AccountRoute} />
          <Route component={NotFound} />
        </Switch>
      </RoutedErrorBoundary>
      <CartSheet />
      <ProductDialog />
    </Shell>
  );
}

function AuthProviderWithRoutes() {
  return (
    <AuthProvider>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <VoxProvider>
            <Switch>
              <Route path="/sign-in/*?" component={SignInPage} />
              <Route path="/sign-up/*?" component={SignUpPage} />
              <Route component={AppShellRoutes} />
            </Switch>
          </VoxProvider>
          <Toaster />
        </TooltipProvider>
      </QueryClientProvider>
    </AuthProvider>
  );
}

function App() {
  return (
    <WouterRouter base={basePath}>
      <AuthProviderWithRoutes />
    </WouterRouter>
  );
}

export default App;
