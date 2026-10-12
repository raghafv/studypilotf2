/**
 * StudyPilot Focus — everything the web app shows about the browser extension.
 *
 * Detection uses a small, read-only handshake. Account data and timer actions
 * are handled directly by the signed-in extension.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  DEFAULT_BLOCKED_SITES,
  studySettingsOf,
  useProfile,
  useUpdateProfile,
  type DistractionMode,
} from "@/lib/data";

const APP_SOURCE = "studypilot-app";
const EXT_SOURCE = "studypilot-focus-extension";

export const EXT_ZIP = "/studypilot-focus-extension.zip";

/** null = still probing, false = not installed, true = answered the handshake. */
export function useExtensionInstalled() {
  const [installed, setInstalled] = useState<boolean | null>(null);

  useEffect(() => {
    let done = false;
    const onMessage = (event: MessageEvent) => {
      if (event.source !== window) return;
      if ((event.data as { source?: string })?.source !== EXT_SOURCE) return;
      done = true;
      setInstalled(true);
    };
    window.addEventListener("message", onMessage);

    const hello = () =>
      window.postMessage({ source: APP_SOURCE, type: "hello" }, window.location.origin);
    hello();
    const retry = window.setTimeout(hello, 400);
    const verdict = window.setTimeout(() => {
      if (!done) setInstalled(false);
    }, 1800);

    return () => {
      window.removeEventListener("message", onMessage);
      window.clearTimeout(retry);
      window.clearTimeout(verdict);
    };
  }, []);

  return installed;
}

async function downloadPackage(path: string, filename: string, message: string) {
  try {
    const response = await fetch(path);
    if (!response.ok) throw new Error("Download failed");
    const url = URL.createObjectURL(await response.blob());
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast.success(message);
  } catch {
    toast.error("Could not download the extension package");
  }
}

export function downloadExtension() {
  return downloadPackage(EXT_ZIP, "StudyPilot-Focus-Chromium.zip", "Chromium extension downloaded");
}

export function downloadAmoPackage() {
  return downloadPackage("/studypilot-focus-firefox-amo.zip", "StudyPilot-Focus-Mozilla-Upload.zip", "Mozilla upload ZIP downloaded");
}

export function downloadFirefoxExtension() {
  return downloadPackage("/studypilot-focus-firefox.zip", "StudyPilot-Focus-Firefox.zip", "Firefox extension downloaded");
}

/* ------------------------------------------------------------------ */
/* Distraction settings                                                */
/* ------------------------------------------------------------------ */

const MODES: { id: DistractionMode; label: string; hint: string }[] = [
  { id: "off", label: "Off", hint: "Distracting sites are ignored." },
  { id: "pause", label: "Pause timer", hint: "The clock stops while you are on one." },
  { id: "subtract", label: "Subtract time", hint: "Time on the site is removed from your study time." },
];

export function DistractionSettingsDialog({
  trigger,
}: {
  trigger?: React.ReactNode;
}) {
  const { data: profile } = useProfile();
  const updateProfile = useUpdateProfile();
  const settings = studySettingsOf(profile);
  const prefs = useMemo(
    () =>
      profile?.planner_prefs && typeof profile.planner_prefs === "object" && !Array.isArray(profile.planner_prefs)
        ? (profile.planner_prefs as Record<string, unknown>)
        : {},
    [profile],
  );

  const [open, setOpen] = useState(false);
  const [sites, setSites] = useState<string[]>(settings.blockedSites);
  const [mode, setMode] = useState<DistractionMode>(settings.distractionMode);
  const [draft, setDraft] = useState("");

  useEffect(() => {
    if (open) {
      setSites(settings.blockedSites);
      setMode(settings.distractionMode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const clean = (value: string) =>
    value
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, "")
      .replace(/^www\./, "")
      .replace(/\/.*$/, "");

  const add = () => {
    const host = clean(draft);
    if (!host) return;
    if (sites.includes(host)) {
      setDraft("");
      return;
    }
    setSites((s) => [...s, host]);
    setDraft("");
  };

  const save = () => {
    updateProfile.mutate(
      {
        planner_prefs: {
          ...prefs,
          blockedSites: sites,
          distractionMode: mode,
          autoPauseDistractions: mode !== "off",
        },
      } as never,
      {
        onSuccess: () => {
          toast.success("Focus settings saved");
          setOpen(false);
        },
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button variant="outline" size="sm">
            Focus settings
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Focus settings</DialogTitle>
          <DialogDescription>What should happen when you open a distracting site?</DialogDescription>
        </DialogHeader>

        <div className="grid gap-2">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setMode(m.id)}
              className={`rounded-xl border p-3 text-left transition ${
                mode === m.id ? "border-primary bg-primary-soft" : "border-border hover:bg-muted"
              }`}
            >
              <div className="text-sm font-medium">{m.label}</div>
              <div className="text-xs text-muted-foreground">{m.hint}</div>
            </button>
          ))}
        </div>

        <div className="mt-2">
          <div className="section-label mb-2">Distracting websites</div>
          <div className="flex gap-2">
            <Input
              value={draft}
              placeholder="instagram.com"
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  add();
                }
              }}
            />
            <Button type="button" variant="outline" onClick={add}>
              Add
            </Button>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {sites.map((site) => (
              <span
                key={site}
                className="inline-flex items-center gap-2 rounded-full border border-border bg-muted px-3 py-1 text-xs"
              >
                {site}
                <button
                  type="button"
                  aria-label={`Remove ${site}`}
                  className="text-muted-foreground hover:text-foreground"
                  onClick={() => setSites((s) => s.filter((x) => x !== site))}
                >
                  ×
                </button>
              </span>
            ))}
            {sites.length === 0 ? (
              <span className="text-xs text-muted-foreground">No sites — nothing will be watched.</span>
            ) : null}
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="mt-2"
            onClick={() => setSites(DEFAULT_BLOCKED_SITES)}
          >
            Reset to defaults
          </Button>
        </div>

        <Button className="mt-2 w-full" onClick={save} disabled={updateProfile.isPending}>
          Save settings
        </Button>
      </DialogContent>
    </Dialog>
  );
}

/* ------------------------------------------------------------------ */
/* Dashboard card                                                      */
/* ------------------------------------------------------------------ */

export function ExtensionCard() {
  const installed = useExtensionInstalled();
  const { data: profile } = useProfile();
  const settings = studySettingsOf(profile);

  if (installed === null) return null;

  if (installed) {
    const label =
      settings.distractionMode === "subtract"
        ? "Distracting sites subtract study time"
        : settings.distractionMode === "pause"
          ? "Distracting sites pause your timer"
          : "Distraction guard is off";
    return (
      <div
        id="extension-card"
        className="mb-6 flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-card p-4"
      >
        <span className="inline-block size-2 rounded-full bg-success" />
        <span className="text-sm font-medium">StudyPilot Focus is connected</span>
        <span className="text-xs text-muted-foreground">{label}</span>
        <div className="ml-auto flex gap-2">
          <DistractionSettingsDialog />
          <Button variant="ghost" size="sm" onClick={downloadExtension}>
            Re-download
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div id="extension-card" className="mb-6 rounded-2xl border border-primary/40 bg-primary-soft p-6">
      <h2 className="font-display text-lg font-bold">Install StudyPilot Focus</h2>
      <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
        The browser extension guards your study time and gives you the timer, today&apos;s plan and quick
        add straight from the toolbar.
      </p>
      <ol className="mt-4 max-w-2xl list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
        <li>Download and unzip the package — you get one StudyPilot-Focus folder.</li>
        <li>
          Open <span className="font-mono">chrome://extensions</span> (works in Chrome, Brave, Edge, Arc).
        </li>
        <li>Turn on Developer mode, then click Load unpacked and pick the StudyPilot-Focus folder.</li>
      </ol>
      <Button className="mt-4" onClick={downloadExtension}>
        Download browser extension
      </Button>
    </div>
  );
}

/** Track-time control: one button that opens the focus settings. */
export function FocusGuardButton() {
  const installed = useExtensionInstalled();
  const { data: profile } = useProfile();
  const settings = studySettingsOf(profile);

  const label =
    settings.distractionMode === "subtract"
      ? "Focus: subtracting time"
      : settings.distractionMode === "pause"
        ? "Focus: pausing timer"
        : "Focus settings";

  const onMissing = useCallback(() => {
    toast.error("Install StudyPilot Focus from the dashboard to enable the guard");
  }, []);

  if (installed === false) {
    return (
      <Button variant="outline" size="sm" onClick={onMissing}>
        Focus settings
      </Button>
    );
  }

  return (
    <DistractionSettingsDialog
      trigger={
        <Button variant={settings.distractionMode === "off" ? "outline" : "default"} size="sm">
          {label}
        </Button>
      }
    />
  );
}
