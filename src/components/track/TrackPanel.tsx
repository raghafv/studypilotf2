import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { humanDuration, istAddDays, istClock, istDateLabel, studyDay } from "@/lib/ist";
import {
  signFor,
  studySettingsOf,
  subjectTypesOf,
  subjectsOf,
  useDeleteStudySession,
  useProfile,
  useStudySessions,
  useUpdateProfile,
  type SubjectKind,
} from "@/lib/data";
import { POMODORO_LENGTHS, playAlarm, useTimers } from "@/lib/timer-store";
import HomeworkPanel from "@/components/track/HomeworkPanel";
import { FocusGuardButton } from "@/components/FocusExtension";

/* ------------------------------------------------------------------ */

function clock(totalSeconds: number) {
  const s = Math.max(0, Math.floor(totalSeconds));
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

/** Signed "1h 04m 09s" — always hours, minutes and seconds. */
function hms(totalSeconds: number) {
  const s = Math.abs(Math.floor(totalSeconds));
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${totalSeconds < 0 ? "−" : ""}${Math.floor(s / 3600)}h ${pad(Math.floor((s % 3600) / 60))}m ${pad(s % 60)}s`;
}

const KIND_META: Record<SubjectKind, { label: string; hint: string; dot: string; text: string }> = {
  positive: {
    label: "Positive",
    hint: "Adds timer time to Net Time.",
    dot: "bg-primary",
    text: "text-primary",
  },
  neutral: {
    label: "Neutral",
    hint: "Tracks time but does not affect Net Time.",
    dot: "bg-muted-foreground",
    text: "text-muted-foreground",
  },
  negative: {
    label: "Negative",
    hint: "Subtracts timer time from Net Time.",
    dot: "bg-destructive",
    text: "text-destructive",
  },
};

const JEE_ORDER = ["physics", "chemistry", "mathematics", "maths", "math"];

function jeeRank(name: string) {
  const i = JEE_ORDER.indexOf(name.trim().toLowerCase());
  return i === -1 ? 99 : i;
}

function studyLastDays(count: number, resetTime: string): string[] {
  const today = studyDay(Date.now(), resetTime);
  return Array.from({ length: count }, (_, index) => istAddDays(today, index - count + 1));
}

/* ------------------------------------------------------------------ */
/* Subject dialog                                                      */
/* ------------------------------------------------------------------ */

function SubjectDialog({
  open,
  onOpenChange,
  initialName,
  initialKind,
  onSave,
  onDelete,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  initialName?: string;
  initialKind?: SubjectKind;
  onSave: (name: string, kind: SubjectKind) => void;
  onDelete?: () => void;
}) {
  const [name, setName] = useState(initialName ?? "");
  const [kind, setKind] = useState<SubjectKind>(initialKind ?? "positive");
  const editing = !!initialName;

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (v) {
          setName(initialName ?? "");
          setKind(initialKind ?? "positive");
        }
        onOpenChange(v);
      }}
    >
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{editing ? "Edit subject" : "Add a subject"}</DialogTitle>
          <DialogDescription>What type of subject is this?</DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          <div className="space-y-2">
            <label className="section-label">Name</label>
            <Input
              value={name}
              autoFocus
              onChange={(e) => setName(e.target.value)}
              placeholder="Physics"
            />
          </div>

          <div className="space-y-2">
            <label className="section-label">Type</label>
            <div className="grid gap-2">
              {(Object.keys(KIND_META) as SubjectKind[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setKind(k)}
                  className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                    kind === k ? "border-primary bg-primary-soft" : "border-border hover:bg-accent"
                  }`}
                >
                  <span className={`mt-1.5 size-2.5 shrink-0 rounded-full ${KIND_META[k].dot}`} />
                  <span className="min-w-0">
                    <span className="block text-sm font-medium">{KIND_META[k].label}</span>
                    <span className="block text-xs text-muted-foreground">{KIND_META[k].hint}</span>
                  </span>
                </button>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              Physics, Chemistry, Maths → Positive. English, AI → Neutral. Web series, scrolling →
              Negative.
            </p>
          </div>
        </div>

        <DialogFooter className="flex-col-reverse gap-2 sm:flex-row">
          {onDelete ? (
            <Button variant="ghost" className="sm:mr-auto" onClick={onDelete}>
              Remove subject
            </Button>
          ) : null}
          <Button
            onClick={() => {
              if (!name.trim()) return;
              onSave(name.trim(), kind);
              onOpenChange(false);
            }}
          >
            {editing ? "Save changes" : "Add subject"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ------------------------------------------------------------------ */
/* Count up                                                            */
/* ------------------------------------------------------------------ */

function CountUpPanel() {
  const { data: profile } = useProfile();
  const updateProfile = useUpdateProfile();
  const { data: sessions = [] } = useStudySessions();
  const timers = useTimers();

  const subjects = subjectsOf(profile);
  const types = subjectTypesOf(profile);
  const settings = studySettingsOf(profile);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);

  const ordered = useMemo(
    () => [...subjects].sort((a, b) => jeeRank(a) - jeeRank(b) || a.localeCompare(b)),
    [subjects],
  );

  const today = studyDay(Date.now(), settings.dailyResetTime);
  const todayBySubject = useMemo(() => {
    const acc: Record<string, number> = {};
    for (const s of sessions) {
      if (s.day !== today) continue;
      acc[s.subject] = (acc[s.subject] ?? 0) + s.seconds;
    }
    return acc;
  }, [sessions, today]);

  const savedTotals = useMemo(() => {
    const acc = { positive: 0, neutral: 0, negative: 0 };
    for (const [subject, seconds] of Object.entries(todayBySubject)) {
      acc[types[subject] ?? "positive"] += seconds;
    }
    return acc;
  }, [todayBySubject, types]);

  const active = timers.state.countUp;
  // Live, unsaved time on the running timer counts toward Net Time straight away.
  const liveSeconds = active ? Math.floor(timers.elapsedFor(active.subject)) : 0;
  const liveKind: SubjectKind | null = active ? (types[active.subject] ?? "positive") : null;
  const totals = {
    positive: savedTotals.positive + (liveKind === "positive" ? liveSeconds : 0),
    neutral: savedTotals.neutral + (liveKind === "neutral" ? liveSeconds : 0),
    negative: savedTotals.negative + (liveKind === "negative" ? liveSeconds : 0),
  };
  const liveNet = totals.positive - totals.negative;

  function saveSubject(name: string, kind: SubjectKind, previous?: string) {
    const nextSubjects = previous
      ? subjects.map((s) => (s === previous ? name : s))
      : subjects.some((s) => s.toLowerCase() === name.toLowerCase())
        ? subjects
        : [...subjects, name];
    const nextTypes: Record<string, SubjectKind> = { ...types };
    if (previous && previous !== name) delete nextTypes[previous];
    nextTypes[name] = kind;
    updateProfile.mutate({ subjects: nextSubjects, subject_types: nextTypes } as never);
  }

  function removeSubject(name: string) {
    const nextTypes = { ...types };
    delete nextTypes[name];
    updateProfile.mutate({
      subjects: subjects.filter((s) => s !== name),
      subject_types: nextTypes,
    } as never);
    setEditing(null);
    toast.success(`${name} removed — its logged sessions are kept in your history.`);
  }

  return (
    <div className="space-y-8">
      <div className="panel space-y-6 p-6">
        <div className="grid gap-4 sm:grid-cols-3">
          {(["positive", "neutral", "negative"] as const).map((k) => (
            <div key={k} className="rounded-2xl bg-muted/50 p-4">
              <div className="flex items-center gap-2">
                <span className={`size-2.5 rounded-full ${KIND_META[k].dot}`} />
                <span className="section-label">{KIND_META[k].label}</span>
              </div>
              <div className={`mt-1 font-mono text-xl tabular-nums ${KIND_META[k].text}`}>
                {hms(totals[k])}
              </div>
            </div>
          ))}
        </div>

        <div className="flex flex-col gap-4 border-t border-border pt-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <Button onClick={() => setAdding(true)} data-tour="track-add-subject">
              Add a subject
            </Button>
          </div>
          <div className="sm:text-right">
            <div className="section-label">Net time</div>
            <div
              className={`font-display text-4xl font-extrabold tabular-nums sm:text-5xl ${
                liveNet < 0 ? "text-destructive" : "text-primary"
              }`}
            >
              {hms(liveNet)}
            </div>
            <div className="mt-1 text-xs text-muted-foreground">
              positive − negative · current study day
            </div>
          </div>
        </div>
      </div>

      {ordered.length === 0 ? (
        <div className="panel py-12 text-center text-sm text-muted-foreground">
          Add your first subject to start tracking time.
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {ordered.map((subject) => {
            const kind = types[subject] ?? "positive";
            const isActive = active?.subject === subject;
            const running = isActive && !!active?.startedAt;
            const elapsed = isActive ? timers.elapsedFor(subject) : 0;
            return (
              <div
                key={subject}
                className={`panel flex flex-col gap-4 p-5 sm:p-6 ${
                  running ? "ring-2 ring-primary" : ""
                }`}
              >
                <div className="flex items-start gap-3">
                  <span className={`mt-2 size-2.5 shrink-0 rounded-full ${KIND_META[kind].dot}`} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate font-display text-base font-semibold">
                        {subject}
                      </span>
                      <button
                        type="button"
                        onClick={() => setEditing(subject)}
                        className="shrink-0 text-xs text-muted-foreground underline-offset-2 hover:underline"
                      >
                        edit
                      </button>
                    </div>
                    <div className="mt-1 font-mono text-3xl tabular-nums">{clock(elapsed)}</div>
                    <div className="mt-1 text-xs text-muted-foreground">
                      {humanDuration(
                        (todayBySubject[subject] ?? 0) + (isActive ? Math.floor(elapsed) : 0),
                      )}{" "}
                      logged today ·{" "}
                      <span className={KIND_META[kind].text}>{KIND_META[kind].label}</span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {running ? (
                    <Button size="sm" variant="outline" onClick={timers.pauseCountUp}>
                      Pause
                    </Button>
                  ) : (
                    <Button size="sm" onClick={() => timers.startCountUp(subject)}>
                      {elapsed > 0 ? "Resume" : "Start"}
                    </Button>
                  )}
                  {isActive && elapsed >= 5 ? (
                    <>
                      <Button size="sm" variant="outline" onClick={timers.saveCountUp}>
                        Save
                      </Button>
                      <Button size="sm" variant="ghost" onClick={timers.resetCountUp}>
                        Discard
                      </Button>
                    </>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <SubjectDialog
        open={adding}
        onOpenChange={setAdding}
        onSave={(name, kind) => saveSubject(name, kind)}
      />
      <SubjectDialog
        key={editing ?? "none"}
        open={!!editing}
        onOpenChange={(v) => !v && setEditing(null)}
        initialName={editing ?? ""}
        initialKind={editing ? (types[editing] ?? "positive") : "positive"}
        onSave={(name, kind) => saveSubject(name, kind, editing ?? undefined)}
        onDelete={() => editing && removeSubject(editing)}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Countdown                                                           */
/* ------------------------------------------------------------------ */

function CountdownPanel() {
  const timers = useTimers();
  const [h, setH] = useState(0);
  const [m, setM] = useState(25);
  const [s, setS] = useState(0);

  const cd = timers.state.countdown;
  const total = h * 3600 + m * 60 + s;
  const display = cd?.endsAt ? Math.max(0, (cd.endsAt - Date.now()) / 1000) : total;

  return (
    <div className="panel space-y-6 p-6 text-center sm:p-8">
      <div className="font-mono text-5xl tabular-nums sm:text-6xl">{clock(display)}</div>

      <div className="mx-auto grid max-w-sm grid-cols-3 gap-3">
        {(
          [
            ["Hours", h, setH, 23],
            ["Minutes", m, setM, 59],
            ["Seconds", s, setS, 59],
          ] as const
        ).map(([label, value, set, max]) => (
          <div key={label} className="space-y-1.5 text-left">
            <label className="section-label">{label}</label>
            <Input
              type="number"
              inputMode="numeric"
              min={0}
              max={max}
              value={value}
              disabled={!!cd?.endsAt}
              onChange={(e) => set(Math.min(max, Math.max(0, Number(e.target.value) || 0)))}
              className="text-center font-mono"
            />
          </div>
        ))}
      </div>

      <div className="flex flex-wrap justify-center gap-3">
        {cd?.endsAt ? (
          <Button variant="outline" onClick={timers.stopCountdown}>
            Stop
          </Button>
        ) : (
          <Button disabled={total <= 0} onClick={() => timers.startCountdown(total)}>
            Start countdown
          </Button>
        )}
        <Button variant="ghost" onClick={playAlarm}>
          Test sound
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">Keeps running while you move around the app.</p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Pomodoro                                                            */
/* ------------------------------------------------------------------ */

function PomodoroPanel() {
  const timers = useTimers();
  const { data: profile } = useProfile();
  const subjects = subjectsOf(profile);

  const p = timers.state.pomodoro;
  const phase = p?.phase ?? "focus";
  const left = p?.endsAt
    ? Math.max(0, (p.endsAt - Date.now()) / 1000)
    : (p?.remaining ?? POMODORO_LENGTHS.focus);
  const label = phase === "focus" ? "Focus" : phase === "short" ? "Short break" : "Long break";
  const pct = 1 - left / POMODORO_LENGTHS[phase];

  return (
    <div className="panel space-y-6 p-6 text-center sm:p-8">
      <div className="section-label">{label}</div>
      <div className="font-mono text-5xl tabular-nums sm:text-6xl">{clock(left)}</div>

      <div className="mx-auto h-1.5 w-full max-w-sm overflow-hidden rounded-full bg-border">
        <div
          className="h-full rounded-full bg-primary transition-[width] duration-500"
          style={{ width: `${Math.min(100, Math.max(0, pct * 100))}%` }}
        />
      </div>

      {subjects.length ? (
        <div className="flex flex-wrap justify-center gap-2">
          {subjects.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => timers.setPomodoroSubject(p?.subject === s ? "" : s)}
              className={`rounded-full px-3.5 py-2 text-sm transition-colors ${
                p?.subject === s
                  ? "bg-primary text-primary-foreground"
                  : "border border-border text-muted-foreground hover:bg-accent hover:text-foreground"
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      ) : null}

      <div className="flex flex-wrap justify-center gap-3">
        {p?.endsAt ? (
          <Button onClick={timers.pausePomodoro}>Pause</Button>
        ) : (
          <Button onClick={() => timers.startPomodoro()}>Start</Button>
        )}
        <Button variant="outline" onClick={() => timers.resetPomodoro(false)}>
          Reset
        </Button>
        <Button variant="ghost" onClick={() => timers.resetPomodoro(true)}>
          Restart cycle
        </Button>
      </div>

      <p className="text-xs text-muted-foreground">
        {p?.completed ?? 0} focus session{(p?.completed ?? 0) === 1 ? "" : "s"} completed · long
        break every 4
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Track dashboard                                                     */
/* ------------------------------------------------------------------ */

function StatTile({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="panel p-5">
      <div className="section-label">{label}</div>
      <div className={`mt-1 font-display text-2xl font-extrabold tabular-nums ${tone ?? ""}`}>
        {value}
      </div>
    </div>
  );
}

function StatsPanel() {
  const { data: profile } = useProfile();
  const { data: sessions = [] } = useStudySessions();
  const removeSession = useDeleteStudySession();
  const timers = useTimers();
  const types = subjectTypesOf(profile);
  const settings = studySettingsOf(profile);
  const [range, setRange] = useState<7 | 30>(7);
  const [openDay, setOpenDay] = useState<string | null>(null);

  const kind = (subject: string): SubjectKind => types[subject] ?? "positive";

  const byDay = useMemo(() => {
    const acc: Record<
      string,
      { positive: number; neutral: number; negative: number; net: number }
    > = {};
    for (const s of sessions) {
      const bucket = (acc[s.day] ??= { positive: 0, neutral: 0, negative: 0, net: 0 });
      const k = kind(s.subject);
      bucket[k] += s.seconds;
      bucket.net += s.seconds * signFor(k);
    }
    return acc;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessions, types]);

  const today = studyDay(Date.now(), settings.dailyResetTime);
  const saved = byDay[today] ?? { positive: 0, neutral: 0, negative: 0, net: 0 };

  /* Fold the currently running (unsaved) timer into today's numbers, live. */
  const running = timers.state.countUp;
  const liveSeconds = running ? Math.floor(timers.elapsedFor(running.subject)) : 0;
  const liveKind = running ? kind(running.subject) : null;
  const t = {
    positive: saved.positive + (liveKind === "positive" ? liveSeconds : 0),
    neutral: saved.neutral + (liveKind === "neutral" ? liveSeconds : 0),
    negative: saved.negative + (liveKind === "negative" ? liveSeconds : 0),
    net: saved.net + (liveKind ? liveSeconds * signFor(liveKind) : 0),
  };

  const days = studyLastDays(range, settings.dailyResetTime);
  const max = Math.max(1, ...days.map((d) => Math.abs(byDay[d]?.net ?? 0)));

  const liveNetDelta = t.net - saved.net;
  const last7 = studyLastDays(7, settings.dailyResetTime).reduce((sum, d) => sum + (byDay[d]?.net ?? 0), 0) + liveNetDelta;
  const last30 = studyLastDays(30, settings.dailyResetTime).reduce((sum, d) => sum + (byDay[d]?.net ?? 0), 0) + liveNetDelta;

  const todaySessions = sessions.filter((s) => s.day === today);
  const todaySubjects = new Set(todaySessions.map((s) => s.subject)).size;

  const breakdown = useMemo(() => {
    const acc: Record<string, number> = {};
    for (const s of sessions) {
      if (!studyLastDays(range, settings.dailyResetTime).includes(s.day)) continue;
      acc[s.subject] = (acc[s.subject] ?? 0) + s.seconds;
    }
    return Object.entries(acc).sort((a, b) => b[1] - a[1]);
  }, [sessions, range, settings.dailyResetTime]);

  const historyDays = useMemo(
    () => [...new Set(sessions.map((s) => s.day))].sort((a, b) => b.localeCompare(a)).slice(0, 60),
    [sessions],
  );

  const daySessions = openDay ? sessions.filter((s) => s.day === openDay) : [];

  return (
    <div className="space-y-8">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile
          label="Net time today"
          value={humanDuration(t.net)}
          tone={t.net < 0 ? "text-destructive" : "text-primary"}
        />
        <StatTile label="Positive" value={humanDuration(t.positive)} />
        <StatTile label="Neutral" value={humanDuration(t.neutral)} />
        <StatTile label="Negative" value={humanDuration(t.negative)} />
        <StatTile label="Subjects studied" value={String(todaySubjects)} />
        <StatTile label="Sessions today" value={String(todaySessions.length)} />
        <StatTile label="Last 7 days" value={humanDuration(last7)} />
        <StatTile label="Last 30 days" value={humanDuration(last30)} />
      </div>

      <div className="panel p-5 sm:p-6">
        <div className="mb-5 flex items-center justify-between gap-3">
          <h2 className="section-label">Net time</h2>
          <div className="inline-flex rounded-full bg-muted p-1">
            {([7, 30] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                  range === r ? "bg-background text-foreground shadow-sm" : "text-muted-foreground"
                }`}
              >
                {r}d
              </button>
            ))}
          </div>
        </div>
        <div className="flex h-36 items-end gap-1 overflow-x-auto">
          {days.map((d) => {
            const net = byDay[d]?.net ?? 0;
            const height = Math.round((Math.abs(net) / max) * 100);
            return (
              <button
                key={d}
                type="button"
                onClick={() => setOpenDay(d)}
                title={`${istDateLabel(d)} · ${humanDuration(net)}`}
                className="group flex h-full min-w-3 flex-1 flex-col justify-end"
              >
                <span
                  className={`w-full rounded-t-md transition-opacity group-hover:opacity-80 ${
                    net < 0 ? "bg-destructive" : "bg-primary"
                  }`}
                  style={{ height: `${Math.max(net === 0 ? 2 : 6, height)}%` }}
                />
              </button>
            );
          })}
        </div>
        <div className="mt-2 flex justify-between text-[11px] text-muted-foreground">
          <span>{istDateLabel(days[0] ?? today)}</span>
          <span>Today</span>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="panel p-5 sm:p-6">
          <h2 className="section-label mb-4">Subject breakdown · last {range} days</h2>
          {breakdown.length === 0 ? (
            <p className="text-sm text-muted-foreground">No sessions logged yet.</p>
          ) : (
            <div className="space-y-3">
              {breakdown.map(([subject, seconds]) => {
                const k = kind(subject);
                const top = breakdown[0]?.[1] ?? 1;
                return (
                  <div key={subject}>
                    <div className="flex items-baseline justify-between gap-3 text-sm">
                      <span className="truncate">{subject}</span>
                      <span className="shrink-0 tabular-nums text-muted-foreground">
                        {humanDuration(seconds)}
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
                      <div
                        className={`h-full rounded-full ${KIND_META[k].dot}`}
                        style={{ width: `${Math.max(3, (seconds / top) * 100)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="panel p-5 sm:p-6">
          <h2 className="section-label mb-4">History</h2>
          {historyDays.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nothing tracked yet.</p>
          ) : (
            <div className="max-h-80 space-y-1 overflow-y-auto">
              {historyDays.map((d) => {
                const b = byDay[d]!;
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setOpenDay(d)}
                    className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left transition-colors hover:bg-accent"
                  >
                    <span className="text-sm">{istDateLabel(d)}</span>
                    <span
                      className={`ml-auto text-sm font-medium tabular-nums ${
                        b.net < 0 ? "text-destructive" : "text-primary"
                      }`}
                    >
                      {humanDuration(b.net)}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <Dialog open={!!openDay} onOpenChange={(v) => !v && setOpenDay(null)}>
        <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{openDay ? istDateLabel(openDay) : ""}</DialogTitle>
            <DialogDescription>
              {openDay
                ? `Net ${humanDuration(byDay[openDay]?.net ?? 0)} · positive ${humanDuration(
                    byDay[openDay]?.positive ?? 0,
                  )} · neutral ${humanDuration(byDay[openDay]?.neutral ?? 0)} · negative ${humanDuration(
                    byDay[openDay]?.negative ?? 0,
                  )}`
                : ""}
            </DialogDescription>
          </DialogHeader>
          {daySessions.length === 0 ? (
            <p className="text-sm text-muted-foreground">No sessions on this day.</p>
          ) : (
            <div className="space-y-2">
              {daySessions.map((s) => {
                const k = kind(s.subject);
                return (
                  <div key={s.id} className="rounded-xl border border-border p-3.5">
                    <div className="flex items-center gap-2">
                      <span className={`size-2 shrink-0 rounded-full ${KIND_META[k].dot}`} />
                      <span className="truncate text-sm font-medium">{s.subject}</span>
                      <span className="ml-auto shrink-0 text-sm tabular-nums">
                        {signFor(k) > 0 ? "+" : signFor(k) < 0 ? "−" : "±"}
                        {humanDuration(s.seconds)}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
                      <span>{KIND_META[k].label}</span>
                      <span>
                        {s.started_at ? istClock(s.started_at) : "—"} →{" "}
                        {s.ended_at ? istClock(s.ended_at) : istClock(s.created_at)}
                      </span>
                      <span>{s.mode}</span>
                      <button
                        type="button"
                        onClick={() => removeSession.mutate(s.id)}
                        className="ml-auto hover:text-destructive"
                      >
                        delete
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* ------------------------------------------------------------------ */

const TABS = [
  { id: "stats", label: "Dashboard" },
  { id: "countup", label: "Count up" },
  { id: "countdown", label: "Countdown" },
  { id: "pomodoro", label: "Pomodoro" },
  { id: "homework", label: "Homework" },
] as const;

export function TrackPanel() {
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("stats");

  return (
    <div className="space-y-8">
      <div className="-mx-1 overflow-x-auto px-1">
        <div className="inline-flex rounded-full bg-muted p-1">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded-full px-4 py-2 text-sm font-medium whitespace-nowrap transition-colors sm:px-5 ${
                tab === t.id ? "bg-background text-foreground shadow-sm" : "text-muted-foreground"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        {tab === "stats" || tab === "countup" || tab === "countdown" ? (
          <span className="ml-3 inline-flex align-middle">
            <FocusGuardButton />
          </span>
        ) : null}
      </div>

      {tab === "countup" ? <CountUpPanel /> : null}
      {tab === "countdown" ? <CountdownPanel /> : null}
      {tab === "pomodoro" ? <PomodoroPanel /> : null}
      {tab === "stats" ? <StatsPanel /> : null}
      {tab === "homework" ? <HomeworkPanel /> : null}
    </div>
  );
}
