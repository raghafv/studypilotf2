import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { PageTitle, SectionLabel } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { DEFAULT_BLOCKED_SITES, useProfile, useUpdateProfile } from "@/lib/data";
import { useExtensionInstalled, downloadExtension, downloadFirefoxExtension, downloadAmoPackage } from "@/components/FocusExtension";
import { useEffect as useFxEffect, useState as useFxState } from "react";
import { useAuth } from "@/lib/use-auth";

const AMO_URL = "https://addons.mozilla.org/en-US/firefox/addon/studypilot-focus/";
const ADMIN_EMAIL = "raghav.goyal909@gmail.com";

const SAFEGUARD_PLEDGE =
  "I am intentionally unlocking this distraction, acknowledging that doing so weakens my discipline, delays my exam preparation, and wastes valuable hours that I will never get back.";

function useIsFirefox() {
  const [fx, setFx] = useFxState(false);
  useFxEffect(() => setFx(/firefox/i.test(navigator.userAgent)), []);
  return fx;
}

export const Route = createFileRoute("/_authenticated/extension")({
  head: () => ({
    meta: [
      { title: "Extension — StudyPilot" },
      { name: "description", content: "Extension, distraction and daily site limit settings, synced instantly with StudyPilot Focus." },
      { property: "og:title", content: "Extension — StudyPilot" },
      { property: "og:description", content: "Control StudyPilot Focus from the website." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: SettingsPage,
});

type Prefs = Record<string, unknown>;
type Toggles = { guardEnabled: boolean; notificationsEnabled: boolean; limitsEnabled: boolean; instagramFocus: boolean; youtubeFocus: boolean };
type Status = { nuclearUntil?: number; locks?: Record<string, number>; incognito?: boolean; version?: string; seenAt?: number };

const TOGGLES: { key: keyof Toggles; title: string; body: string }[] = [
  { key: "instagramFocus", title: "Instagram cleanser", body: "Hide the home feed, Reels and Explore while keeping messages and profiles." },
  { key: "youtubeFocus", title: "YouTube study mode", body: "Hide Shorts, recommendations and comments while keeping videos available." },
  { key: "notificationsEnabled", title: "Notifications", body: "Browser alerts for limits, Nuclear Mode and timers." },
];

function clean(host: string) {
  return host.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "");
}

function notifyExtension() {
  window.postMessage({ source: "studypilot-app", type: "settings-updated" }, window.location.origin);
}

function SettingsPage() {
  const { data: profile } = useProfile();
  const update = useUpdateProfile();
  const installed = useExtensionInstalled();
  const { user } = useAuth();
  const isAdmin = user?.email?.toLowerCase() === ADMIN_EMAIL;
  const prefs = useMemo<Prefs>(() => {
    const raw = profile?.planner_prefs;
    return raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Prefs) : {};
  }, [profile?.planner_prefs]);

  const stored = (prefs["extensionSettings"] ?? {}) as Partial<Toggles>;
  const toggles: Toggles = {
    guardEnabled: stored.guardEnabled !== false,
    notificationsEnabled: stored.notificationsEnabled !== false,
    limitsEnabled: stored.limitsEnabled !== false,
    instagramFocus: stored.instagramFocus !== false,
    youtubeFocus: stored.youtubeFocus !== false,
  };
  const blocked = Array.isArray(prefs["blockedSites"]) ? (prefs["blockedSites"] as string[]) : DEFAULT_BLOCKED_SITES;
  const limits = (prefs["dailySiteLimits"] && typeof prefs["dailySiteLimits"] === "object" ? prefs["dailySiteLimits"] : {}) as Record<string, number>;
  const mode = (["off", "pause", "subtract"].includes(String(prefs["distractionMode"])) ? prefs["distractionMode"] : "pause") as string;
  const resetTime = /^\d{1,2}:\d{2}$/.test(String(prefs["limitResetTime"] ?? "")) ? String(prefs["limitResetTime"]) : "23:59";
  const status = (prefs["extensionStatus"] ?? {}) as Status;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 15000);
    return () => window.clearInterval(id);
  }, []);
  const locks = Object.fromEntries(Object.entries(status.locks ?? {}).filter(([, until]) => Number(until) > now));
  const anyLock = Object.keys(locks).length > 0;
  const isFirefox = useIsFirefox();
  const nuclearLive = Number(status.nuclearUntil ?? 0) > now;
  const alive = status.seenAt ? now - status.seenAt < 10 * 60_000 : false;

  const [site, setSite] = useState("");
  const [limitHost, setLimitHost] = useState("");
  const [limitMinutes, setLimitMinutes] = useState("30");
  const [reset, setReset] = useState(resetTime);
  useEffect(() => setReset(resetTime), [resetTime]);

  // Safeguard dialog state
  const [pendingAction, setPendingAction] = useState<{ type: "block" | "limit"; target: string } | null>(null);
  const [typedPledge, setTypedPledge] = useState("");
  const [waitLeft, setWaitLeft] = useState(0);
  useEffect(() => {
    if (!pendingAction) return;
    setWaitLeft(30);
    const id = setInterval(() => setWaitLeft((s) => (s > 0 ? s - 1 : 0)), 1000);
    return () => clearInterval(id);
  }, [pendingAction]);

  function handlePledgeInput(val: string) {
    if (!SAFEGUARD_PLEDGE.startsWith(val)) {
      setTypedPledge("");
      toast.error("Typo detected! The time you will spend trying to remove your block can be used better somewhere else.", {
        duration: 4000,
      });
      return;
    }
    setTypedPledge(val);
  }

  function save(patch: Prefs, message = "Saved") {
    update.mutate(
      { planner_prefs: { ...prefs, ...patch } as never },
      {
        onSuccess: () => {
          notifyExtension();
          toast.success(installed || alive ? `${message} — extension updated` : `${message} to your account — syncs when the extension connects`);
        },
        onError: () => toast.error("Could not save. Try again."),
      },
    );
  }

  function setToggle(key: keyof Toggles, value: boolean) {
    if (key === "limitsEnabled" && !value && anyLock) {
      toast.error("A limit ran out today — limits stay on until your reset.");
      return;
    }
    const next = { ...toggles, [key]: value };
    save({ extensionSettings: next, autoPauseDistractions: mode !== "off" && next.guardEnabled });
  }

  function addLimit() {
    const host = clean(limitHost);
    const minutes = Math.round(Number(limitMinutes));
    if (!host || !minutes || minutes < 1) { toast.error("Enter a site and minutes."); return; }
    if (locks[host] && minutes > (limits[host] ?? 0)) { toast.error(`${host} is locked until your reset.`); return; }
    save({ dailySiteLimits: { ...limits, [host]: Math.min(24 * 60, minutes) } });
    setLimitHost("");
  }

  function requestRemoveLimit(host: string) {
    if (locks[host]) { toast.error(`${host} is locked until your reset.`); return; }
    setTypedPledge("");
    setPendingAction({ type: "limit", target: host });
  }

  function requestRemoveBlock(host: string) {
    if (nuclearLive) { toast.error("Locked while Nuclear Mode runs."); return; }
    setTypedPledge("");
    setPendingAction({ type: "block", target: host });
  }

  function confirmRemoval() {
    if (typedPledge !== SAFEGUARD_PLEDGE || !pendingAction || waitLeft > 0) return;

    if (pendingAction.type === "limit") {
      const next = { ...limits };
      delete next[pendingAction.target];
      save({ dailySiteLimits: next }, `Limit removed for ${pendingAction.target}`);
    } else if (pendingAction.type === "block") {
      save({ blockedSites: blocked.filter((h) => h !== pendingAction.target) }, `Removed ${pendingAction.target}`);
    }

    setPendingAction(null);
    setTypedPledge("");
  }

  return (
    <>
      <PageTitle title="Extension" sub="Everything here syncs straight to the StudyPilot Focus extension — change it on either side and the other follows." />

      <div className="panel mb-8 flex flex-wrap items-center gap-4 rounded-3xl p-6">
        <span className={`size-2.5 rounded-full ${alive || installed ? "bg-primary" : "bg-destructive"}`} />
        <div className="flex-1">
          <div className="font-display font-semibold">
            {installed ? "Extension connected in this browser" : alive ? "Extension active on another browser" : "Extension not detected"}
          </div>
          <div className="text-sm text-muted-foreground">
            {status.version ? `Version ${status.version}` : "Download and install it below to enforce these settings."}
            {status.incognito === false ? (isFirefox ? " · Private windows not allowed yet — about:addons → StudyPilot → “Run in Private Windows”." : " · Incognito not allowed yet — turn on “Allow in Incognito” in chrome://extensions.") : ""}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {isFirefox ? (
            <Button asChild><a href={AMO_URL} target="_blank" rel="noreferrer">Add to Firefox</a></Button>
          ) : (
            <>
              <Button onClick={downloadExtension}>Download for Chrome / Edge / Brave</Button>
              <Button variant="outline" asChild><a href={AMO_URL} target="_blank" rel="noreferrer">Firefox Add-ons store</a></Button>
            </>
          )}
        </div>
        {!installed ? (
          <ol className="w-full list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
            {isFirefox ? (
              <li>Click “Add to Firefox” on the store page, then open the extension and sign in.</li>
            ) : (
              <>
                <li>Unzip the file — you get one StudyPilot-Focus folder.</li>
                <li>Open <code>chrome://extensions</code> and turn on Developer mode.</li>
                <li>Click “Load unpacked”, pick the StudyPilot-Focus folder, then sign in.</li>
              </>
            )}
          </ol>
        ) : null}
        {isAdmin ? (
          <div className="w-full rounded-2xl border border-border p-4">
            <div className="mb-2 text-sm font-semibold">Admin packages</div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={downloadFirefoxExtension}>Firefox temporary add-on ZIP</Button>
              <Button size="sm" variant="outline" onClick={downloadAmoPackage}>Firefox store upload ZIP</Button>
              <Button size="sm" variant="outline" onClick={downloadExtension}>Chromium ZIP</Button>
            </div>
          </div>
        ) : null}
      </div>

      {anyLock ? (
        <div className="mb-8 rounded-3xl border border-destructive/40 bg-destructive/10 p-5 text-sm">
          <strong>Locked until reset:</strong> {Object.keys(locks).join(", ")}. Limits, the reset time and the limits switch can't be loosened until {new Date(Math.max(...Object.values(locks))).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}.
        </div>
      ) : null}

      <SectionLabel>Protection</SectionLabel>
      <div className="grid gap-4 sm:grid-cols-2">
        {TOGGLES.map((t) => (
          <label key={t.key} className="panel flex cursor-pointer items-start justify-between gap-4 rounded-3xl p-6">
            <div>
              <div className="font-display font-semibold">{t.title}</div>
              <p className="mt-1 text-sm text-muted-foreground">{t.body}</p>
            </div>
            <Switch
              checked={toggles[t.key]}
              disabled={update.isPending || (t.key === "limitsEnabled" && anyLock)}
              onCheckedChange={(v) => setToggle(t.key, v)}
            />
          </label>
        ))}
      </div>

      <SectionLabel>When you open a distracting site mid-timer</SectionLabel>
      <div className="panel flex flex-wrap gap-2 rounded-3xl p-3">
        {[
          ["pause", "Pause the timer"],
          ["subtract", "Subtract the time"],
          ["off", "Do nothing"],
        ].map(([value, label]) => (
          <Button key={value} variant={mode === value ? "default" : "ghost"} className="rounded-full" onClick={() => save({ distractionMode: value, autoPauseDistractions: value !== "off" && toggles.guardEnabled })}>
            {label}
          </Button>
        ))}
      </div>

      <SectionLabel>Daily site limits</SectionLabel>
      <div className="panel rounded-3xl p-6">
        <div className="flex flex-wrap gap-2">
          <Input placeholder="youtube.com" value={limitHost} onChange={(e) => setLimitHost(e.target.value)} className="min-w-48 flex-1" />
          <Input type="number" min={1} value={limitMinutes} onChange={(e) => setLimitMinutes(e.target.value)} className="w-28" />
          <Button onClick={addLimit}>Set limit</Button>
        </div>
        <ul className="mt-5 divide-y divide-border">
          {Object.entries(limits).length === 0 ? <li className="py-3 text-sm text-muted-foreground">No limits yet.</li> : null}
          {Object.entries(limits).map(([host, minutes]) => (
            <li key={host} className="flex items-center justify-between py-3 text-sm">
              <span>
                <span className="font-medium">{host}</span> <span className="text-muted-foreground">· {minutes} min/day</span>
                {locks[host] ? <span className="ml-2 rounded-full bg-destructive/15 px-2 py-0.5 text-xs text-destructive">locked</span> : null}
              </span>
              <Button size="sm" variant="ghost" disabled={Boolean(locks[host])} onClick={() => requestRemoveLimit(host)}>Remove</Button>
            </li>
          ))}
        </ul>
        <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-border pt-5 text-sm">
          <span className="text-muted-foreground">Limits refresh daily at (IST)</span>
          <Input type="time" value={reset} disabled={anyLock} onChange={(e) => setReset(e.target.value)} className="w-32" />
          <Button variant="outline" disabled={anyLock || reset === resetTime} onClick={() => save({ limitResetTime: reset }, "Reset time saved")}>Save</Button>
        </div>
      </div>

      <SectionLabel>Distraction list (used by guard & Nuclear Mode)</SectionLabel>
      <div className="panel rounded-3xl p-6">
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const host = clean(site);
            if (!host) return;
            save({ blockedSites: [...new Set([...blocked, host])] });
            setSite("");
          }}
        >
          <Input placeholder="Add a site" value={site} onChange={(e) => setSite(e.target.value)} />
          <Button type="submit">Add</Button>
        </form>
        <div className="mt-4 flex flex-wrap gap-2">
          {blocked.map((host) => (
            <button
              key={host}
              className="rounded-full border border-border px-3 py-1.5 text-sm transition-colors hover:border-destructive hover:text-destructive"
              disabled={nuclearLive}
              onClick={() => requestRemoveBlock(host)}
            >
              {host} ×
            </button>
          ))}
        </div>
      </div>

      {/* Zero-Tolerance Typed Safeguard Dialog */}
      <Dialog open={Boolean(pendingAction)} onOpenChange={(open) => { if (!open) { setPendingAction(null); setTypedPledge(""); } }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-destructive font-display">Zero-Tolerance Safeguard</DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              To unlock <strong>{pendingAction?.target}</strong>, you must type the exact statement below character-by-character. A single typo or misplaced punctuation resets the entire paragraph.
            </DialogDescription>
          </DialogHeader>

          <div className="rounded-xl border border-destructive/20 bg-destructive/5 p-3.5 text-xs select-none leading-relaxed font-mono">
            {SAFEGUARD_PLEDGE}
          </div>

          <Textarea
            placeholder="Start typing the statement here..."
            value={typedPledge}
            onChange={(e) => handlePledgeInput(e.target.value)}
            className="h-28 text-xs font-mono"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
          />

          <div className="flex justify-between items-center text-xs text-muted-foreground">
            <span>{typedPledge.length} / {SAFEGUARD_PLEDGE.length} characters</span>
            {typedPledge === SAFEGUARD_PLEDGE ? (
              <span className="text-primary font-medium">✓ Statement verified</span>
            ) : null}
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="ghost" onClick={() => { setPendingAction(null); setTypedPledge(""); }}>
              Keep Locked
            </Button>
            <Button
              variant="destructive"
              disabled={typedPledge !== SAFEGUARD_PLEDGE || waitLeft > 0}
              onClick={confirmRemoval}
            >
              {waitLeft > 0 ? `Wait ${waitLeft}s` : "Confirm Unlock"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
