import { Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useIsAdmin, useProfile, useRealtimeSync } from "@/lib/data";
import { OnboardingFlow } from "@/components/onboarding/OnboardingFlow";
import { TimerProvider } from "@/lib/timer-store";
import { ExtensionBridge } from "@/lib/extension-bridge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const NAV = [
  { to: "/dashboard", label: "Dashboard" },
  { to: "/planner", label: "Planner" },
  { to: "/track", label: "Track Time" },
  { to: "/habits", label: "Habits" },
  { to: "/canvas", label: "Canvas" },
  { to: "/minitools", label: "Minitools" },
  { to: "/competitions", label: "Competitions" },
  { to: "/extension", label: "Extension" },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const { data: profile } = useProfile();
  const { data: isAdmin } = useIsAdmin();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  useRealtimeSync();

  const name = profile?.name || "Student";
  const initial = name.trim().charAt(0).toUpperCase() || "?";

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    // Revoke the extension's separately stored session before signing out here.
    window.postMessage(
      { source: "studypilot-app", type: "session.signout" },
      window.location.origin,
    );
    await supabase.auth.signOut();
    navigate({ to: "/", replace: true });
  }

  return (
    <div className="relative z-[1] min-h-screen">
      <header className="sticky top-0 z-20 border-b border-border bg-background/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-8 gap-y-3 px-6 py-4">
          <Link
            to="/dashboard"
            className="font-display text-xl font-bold tracking-tight transition-opacity hover:opacity-70"
          >
            Study<span className="text-primary">Pilot</span>
          </Link>

          <nav className="order-3 flex w-full items-center gap-1 overflow-x-auto md:order-none md:w-auto">
            {NAV.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className="rounded-full px-4 py-2 text-sm font-medium whitespace-nowrap text-muted-foreground transition-colors duration-200 hover:bg-accent hover:text-foreground"
                activeProps={{ className: "bg-primary-soft text-foreground" }}
              >
                {item.label}
              </Link>
            ))}
            {isAdmin ? (
              <Link
                to="/admin"
                className="rounded-full px-4 py-2 text-sm font-medium whitespace-nowrap text-muted-foreground transition-colors duration-200 hover:bg-accent hover:text-foreground"
                activeProps={{ className: "bg-primary-soft text-foreground" }}
              >
                Admin
              </Link>
            ) : null}
          </nav>

          <div className="ml-auto flex items-center gap-2">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm" className="gap-2 pl-1.5 text-foreground">
                  <span className="grid size-7 place-items-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
                    {initial}
                  </span>
                  <span className="hidden max-w-28 truncate sm:inline">{name}</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="min-w-52">
                <DropdownMenuLabel className="font-normal">
                  <div className="font-display text-sm font-semibold">{name}</div>
                  <div className="mt-0.5 text-xs text-muted-foreground">{profile?.email ?? ""}</div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link to="/account">Account &amp; data</Link>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={signOut}>Sign out</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>

      <TimerProvider>
        <ExtensionBridge />
        <main className="rise-in mx-auto w-full max-w-6xl px-4 pt-8 pb-28 sm:px-6 sm:pt-12 sm:pb-32">
          {children}
        </main>
      </TimerProvider>
      <OnboardingFlow />
    </div>
  );
}

export function PageTitle({ title, sub }: { title: string; sub?: string }) {
  return (
    <div className="mb-10">
      <h1 className="font-display text-[2rem] leading-tight font-semibold tracking-tight sm:text-4xl">
        {title}
      </h1>
      {sub ? <p className="mt-3 max-w-2xl text-base text-muted-foreground">{sub}</p> : null}
    </div>
  );
}

export function SectionLabel({ children }: { children: ReactNode }) {
  return <h2 className="section-label mt-12 mb-4 first:mt-0">{children}</h2>;
}