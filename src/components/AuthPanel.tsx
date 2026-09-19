/**
 * Sign in / sign up panel embedded at the bottom of the home page.
 */
import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Eye, EyeOff } from "lucide-react";

export function AuthPanel({
  redirectTo = "/dashboard",
  onSignedIn,
  autoGoogle = false,
  initialMode,
}: {
  redirectTo?: string;
  onSignedIn?: () => void;
  autoGoogle?: boolean;
  initialMode?: "signin" | "signup" | "forgot";
} = {}) {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"signin" | "signup" | "forgot">(initialMode ?? "signin");
  const [showPassword, setShowPassword] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin, data: { name } },
        });
        if (error) throw error;
        if (!data.session) {
          setSent(true);
          return;
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
      if (onSignedIn) onSignedIn();
      else navigate({ to: redirectTo, replace: true });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  async function submitForgot(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      // Preview URLs are private, so reset links must land on the public site.
      const origin = window.location.hostname.includes("id-preview--")
        ? "https://studypilotf2.lovable.app"
        : window.location.origin;
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${origin}/reset-password`,
      });
      if (error) throw error;
      setResetSent(true);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not send reset email");
    } finally {
      setBusy(false);
    }
  }

  async function google() {
    const result = await lovable.auth.signInWithOAuth("google", {
      redirect_uri: `${window.location.origin}${redirectTo === "/dashboard" ? "" : redirectTo}`,
    });
    if (result.error) {
      toast.error("Google sign-in failed. Try email instead.");
      return;
    }
    if (result.redirected) return;
    if (onSignedIn) onSignedIn();
    else navigate({ to: redirectTo, replace: true });
  }

  useEffect(() => {
    if (!autoGoogle) return;
    void google();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoGoogle]);

  if (sent) {
    return (
      <div className="panel p-8">
        <h2 className="font-display text-xl font-semibold tracking-tight">Check your inbox</h2>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          We sent a confirmation link to <span className="text-foreground">{email}</span>. Click it, then come
          back and sign in.
        </p>
        <Button
          className="mt-6 w-full"
          variant="outline"
          onClick={() => {
            setSent(false);
            setMode("signin");
          }}
        >
          Back to sign in
        </Button>
      </div>
    );
  }

  if (mode === "forgot") {
    return (
      <div className="panel p-8">
        {resetSent ? (
          <>
            <h2 className="font-display text-xl font-semibold tracking-tight">Check your inbox</h2>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              If an account exists for <span className="text-foreground">{email}</span>, we sent a link to reset
              your password.
            </p>
            <Button
              className="mt-6 w-full"
              variant="outline"
              onClick={() => {
                setResetSent(false);
                setMode("signin");
              }}
            >
              Back to sign in
            </Button>
          </>
        ) : (
          <>
            <h2 className="font-display text-xl font-semibold tracking-tight">Reset your password</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Enter your email and we&apos;ll send you a link to set a new password.
            </p>
            <form onSubmit={submitForgot} className="mt-6 space-y-5">
              <div className="space-y-2">
                <Label htmlFor="reset-email">Email</Label>
                <Input
                  id="reset-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@school.edu"
                  required
                />
              </div>
              <Button type="submit" size="lg" className="w-full" disabled={busy}>
                {busy ? "Sending…" : "Send reset link"}
              </Button>
            </form>
            <button
              type="button"
              className="mt-6 w-full text-sm text-muted-foreground transition-colors hover:text-foreground"
              onClick={() => setMode("signin")}
            >
              Back to sign in
            </button>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="panel p-8">
      <h2 className="font-display text-2xl font-semibold tracking-tight">
        {mode === "signin" ? "Welcome back" : "Create your workspace"}
      </h2>
      <p className="mt-2 text-sm text-muted-foreground">
        {mode === "signin"
          ? "Pick up your plan exactly where you left it."
          : "Two minutes to set up, then StudyPilot plans the rest."}
      </p>

      <Button type="button" variant="outline" size="lg" className="mt-8 w-full" onClick={google}>
        Continue with Google
      </Button>

      <div className="my-6 flex items-center gap-4 text-xs text-subtle">
        <span className="h-px flex-1 bg-border" /> or <span className="h-px flex-1 bg-border" />
      </div>

      <form onSubmit={submit} className="space-y-5">
        {mode === "signup" ? (
          <div className="space-y-2">
            <Label htmlFor="name">Name</Label>
            <Input
              id="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your name"
              required
            />
          </div>
        ) : null}
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@school.edu"
            required
          />
        </div>
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="password">Password</Label>
            {mode === "signin" ? (
              <button
                type="button"
                className="text-xs text-muted-foreground transition-colors hover:text-foreground"
                onClick={() => setMode("forgot")}
              >
                Forgot password?
              </button>
            ) : null}
          </div>
          <div className="relative">
            <Input
              id="password"
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              minLength={6}
              required
              className="pr-11"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-muted-foreground transition-colors hover:text-foreground"
            >
              {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
        </div>
        <Button type="submit" size="lg" className="w-full" disabled={busy}>
          {busy ? "Please wait…" : mode === "signin" ? "Sign in" : "Create account"}
        </Button>
      </form>

      <button
        type="button"
        className="mt-6 w-full text-sm text-muted-foreground transition-colors hover:text-foreground"
        onClick={() => setMode(mode === "signin" ? "signup" : "signin")}
      >
        {mode === "signin" ? "New here? Create an account" : "Already have an account? Sign in"}
      </button>
    </div>
  );
}
