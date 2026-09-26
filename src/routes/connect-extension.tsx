import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { createPairingCode } from "@/lib/extension-pairing.functions";
import { AuthPanel } from "@/components/AuthPanel";
import { Button } from "@/components/ui/button";

const APP_SOURCE = "studypilot-app";
const EXT_SOURCE = "studypilot-focus-extension";

export const Route = createFileRoute("/connect-extension")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Connect StudyPilot Focus — sign in to the extension" },
      {
        name: "description",
        content:
          "Sign in here and StudyPilot Focus connects itself, so your timer, subjects and distraction guard work in the browser extension.",
      },
      { property: "og:title", content: "Connect StudyPilot Focus" },
      {
        property: "og:description",
        content: "Sign in once in the browser and continue in the StudyPilot Focus extension.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ConnectExtension,
});

type Phase = "checking" | "signed-out" | "handing-off" | "done" | "no-extension";

function ConnectExtension() {
  const search = typeof window === "undefined" ? "" : window.location.search;
  const autoGoogle = new URLSearchParams(search).get("provider") === "google";
  const [phase, setPhase] = useState<Phase>("checking");
  const [email, setEmail] = useState<string | null>(null);
  const createPairing = useServerFn(createPairingCode);



  const handOff = useCallback(async () => {
    const { data } = await supabase.auth.getSession();
    const session = data.session;
    if (!session) {
      setPhase("signed-out");
      return;
    }
    setEmail(session.user.email ?? null);
    let alreadyDone = false;
    setPhase((prev) => { alreadyDone = prev === "done"; return prev === "done" ? prev : "handing-off"; });
    if (alreadyDone) return;

    let pairing: { code: string };
    try {
      pairing = await createPairing({
        data: { access_token: session.access_token, refresh_token: session.refresh_token },
      });
    } catch {
      setPhase("no-extension");
      return;
    }

    let answered = false;
    const onMessage = (event: MessageEvent) => {
      const payload = event.data as { source?: string; type?: string; ok?: boolean };
      if (event.source !== window || payload?.source !== EXT_SOURCE) return;
      if (payload.type === "session-result") {
        if (answered && !payload.ok) return;
        answered = true;
        window.clearTimeout(retry);
        setPhase((prev) => (prev === "done" ? "done" : payload.ok ? "done" : "no-extension"));
      }
    };
    window.addEventListener("message", onMessage);

    // Only an opaque, single-use, 60-second pairing code is broadcast to the page —
    // never the access or refresh token.
    const send = () =>
      window.postMessage(
        { source: APP_SOURCE, type: "pairing-code", code: pairing.code },
        window.location.origin,
      );

    send();
    const retry = window.setTimeout(send, 600);
    const verdict = window.setTimeout(() => {
      if (!answered) setPhase((prev) => (prev === "done" ? "done" : "no-extension"));
    }, 8000);

    return () => {
      window.removeEventListener("message", onMessage);
      window.clearTimeout(retry);
      window.clearTimeout(verdict);
    };
  }, [createPairing]);

  useEffect(() => {
    let cleanup: (() => void) | undefined;
    void handOff().then((fn) => {
      cleanup = fn;
    });
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" || event === "USER_UPDATED") void handOff();
    });
    return () => {
      cleanup?.();
      data.subscription.unsubscribe();
    };
  }, [handOff]);

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-lg flex-col justify-center px-6 py-16">
      <p className="section-label mb-2 text-xs uppercase tracking-widest text-muted-foreground">
        StudyPilot Focus
      </p>
      <h1 className="font-display text-3xl font-semibold tracking-tight">Connect the extension</h1>

      {phase === "signed-out" ? (
        <>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            Sign in with your StudyPilot account here. The extension picks the session up automatically —
            no second password prompt.
          </p>
          <div className="mt-8">
            <AuthPanel redirectTo="/connect-extension" autoGoogle={autoGoogle} onSignedIn={() => void handOff()} />
          </div>
        </>
      ) : null}

      {phase === "checking" || phase === "handing-off" ? (
        <p className="mt-4 text-sm text-muted-foreground">Connecting your account…</p>
      ) : null}

      {phase === "done" ? (
        <div className="panel mt-6 p-8">
          <h2 className="font-display text-xl font-semibold tracking-tight">You can continue on the extension</h2>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            {email ? <span className="text-foreground">{email}</span> : "Your account"} is now signed in inside
            StudyPilot Focus. Open the extension from your toolbar — your subjects, timer and focus settings are
            already there.
          </p>
          <Button className="mt-6 w-full" onClick={() => window.close()}>
            Close this tab
          </Button>
        </div>
      ) : null}

      {phase === "no-extension" ? (
        <div className="panel mt-6 p-8">
          <h2 className="font-display text-xl font-semibold tracking-tight">Extension not detected</h2>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            You are signed in, but StudyPilot Focus did not answer. Install or enable it from the dashboard, then
            reload this page.
          </p>
          <Button className="mt-6 w-full" variant="outline" onClick={() => window.location.reload()}>
            Try again
          </Button>
        </div>
      ) : null}
    </main>
  );
}
