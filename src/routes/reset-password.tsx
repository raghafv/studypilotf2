import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/reset-password")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Reset password — StudyPilot" },
      { name: "description", content: "Set a new password for your StudyPilot study workspace." },
      { property: "og:title", content: "Reset password — StudyPilot" },
      { property: "og:description", content: "Set a new password for your StudyPilot account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ResetPasswordPage,
});

type Status = "checking" | "ready" | "expired" | "done";

function ResetPasswordPage() {
  const navigate = useNavigate();
  const [status, setStatus] = useState<Status>("checking");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let settled = false;

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" || (event === "SIGNED_IN" && session)) {
        settled = true;
        setStatus("ready");
      }
    });

    supabase.auth.getSession().then(({ data }) => {
      if (settled) return;
      if (data.session) {
        settled = true;
        setStatus("ready");
      } else {
        // Give the recovery link a moment to establish a session before giving up.
        setTimeout(() => {
          if (!settled) setStatus((current) => (current === "checking" ? "expired" : current));
        }, 2500);
      }
    });

    return () => {
      sub.subscription.unsubscribe();
    };
  }, []);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (password.length < 6) {
      toast.error("Password must be at least 6 characters.");
      return;
    }
    if (password !== confirm) {
      toast.error("Passwords don't match.");
      return;
    }
    setBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      setStatus("done");
      toast.success("Password updated.");
      setTimeout(() => navigate({ to: "/dashboard", replace: true }), 1200);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update password");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative z-[1] flex min-h-screen items-center justify-center px-6 py-16">
      <div className="rise-in w-full max-w-md">
        <Link to="/" className="font-display text-2xl font-bold tracking-tight">
          Study<span className="text-primary">Pilot</span>
        </Link>

        <div className="panel mt-8 p-8">
          {status === "checking" ? (
            <>
              <h1 className="font-display text-xl font-semibold tracking-tight">Checking your link…</h1>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                Hang tight while we verify your password reset link.
              </p>
            </>
          ) : null}

          {status === "expired" ? (
            <>
              <h1 className="font-display text-xl font-semibold tracking-tight">Link expired</h1>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                This password reset link is invalid or has expired. Request a new one from the sign-in
                section on the home page.
              </p>
              <Button asChild className="mt-6 w-full">
                <Link to="/">Back to sign in</Link>
              </Button>
            </>
          ) : null}

          {status === "ready" ? (
            <>
              <h1 className="font-display text-xl font-semibold tracking-tight">Set a new password</h1>
              <p className="mt-2 text-sm text-muted-foreground">Choose a new password for your account.</p>
              <form onSubmit={submit} className="mt-6 space-y-5">
                <div className="space-y-2">
                  <Label htmlFor="password">New password</Label>
                  <Input
                    id="password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    minLength={6}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="confirm">Confirm password</Label>
                  <Input
                    id="confirm"
                    type="password"
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                    placeholder="••••••••"
                    minLength={6}
                    required
                  />
                </div>
                <Button type="submit" size="lg" className="w-full" disabled={busy}>
                  {busy ? "Updating…" : "Update password"}
                </Button>
              </form>
            </>
          ) : null}

          {status === "done" ? (
            <>
              <h1 className="font-display text-xl font-semibold tracking-tight">Password updated</h1>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                Taking you to your dashboard…
              </p>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
