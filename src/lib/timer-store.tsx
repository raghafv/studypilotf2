import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { toast } from "sonner";
import { humanDuration, splitStudyInterval, studyDay } from "@/lib/ist";
import { studySettingsOf, useLogStudySession, useProfile, useUpdateProfile } from "@/lib/data";

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

export type CountUpState = {
  subject: string;
  /** Seconds banked before the current run (from earlier pauses). */
  base: number;
  /** Epoch ms when the current run started, or null while paused. */
  startedAt: number | null;
  /** Epoch ms of the very first start — used as the session start time. */
  firstStartedAt: number;
};

export type PomodoroState = {
  phase: "focus" | "short" | "long";
  /** Epoch ms the current phase ends, null when paused. */
  endsAt: number | null;
  /** Seconds left while paused. */
  remaining: number;
  completed: number;
  subject: string;
};

type TimerState = {
  countUp: CountUpState | null;
  countdown: { endsAt: number | null; remaining: number; total: number } | null;
  pomodoro: PomodoroState | null;
};

const EMPTY: TimerState = { countUp: null, countdown: null, pomodoro: null };
const LOCAL_KEY = "zenith:timers";

export const POMODORO_LENGTHS = { focus: 25 * 60, short: 5 * 60, long: 15 * 60 } as const;

/* ------------------------------------------------------------------ */
/* Alarm                                                               */
/* ------------------------------------------------------------------ */

const ALARMS: number[][] = [
  [880, 660, 880, 1320],
  [523, 659, 784, 1046],
  [440, 440, 660, 880],
  [1200, 900, 1200, 900],
];

export function playAlarm() {
  try {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    const ctx = new Ctor();
    const pattern = ALARMS[Math.floor(Math.random() * ALARMS.length)] ?? ALARMS[0]!;
    pattern.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = ctx.currentTime + i * 0.35;
      osc.type = i % 2 === 0 ? "sine" : "triangle";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.25, start + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.32);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.34);
    });
    window.setTimeout(() => void ctx.close(), 2200);
  } catch {
    /* audio is a nicety, never a failure */
  }
}

/* ------------------------------------------------------------------ */
/* Context                                                             */
/* ------------------------------------------------------------------ */

type TimerApi = {
  state: TimerState;
  /** Seconds elapsed on the count-up timer for `subject` right now. */
  elapsedFor: (subject: string) => number;
  startCountUp: (subject: string) => void;
  pauseCountUp: () => void;
  resetCountUp: () => void;
  saveCountUp: () => void;
  startCountdown: (seconds: number) => void;
  stopCountdown: () => void;
  startPomodoro: (subject?: string) => void;
  pausePomodoro: () => void;
  resetPomodoro: (full?: boolean) => void;
  setPomodoroSubject: (subject: string) => void;
  /** Ticks every 250ms while anything is running — read to re-render. */
  tick: number;
};

const Ctx = createContext<TimerApi | null>(null);

function readLocal(): TimerState {
  if (typeof window === "undefined") return EMPTY;
  try {
    const raw = window.localStorage.getItem(LOCAL_KEY);
    if (!raw) return EMPTY;
    return { ...EMPTY, ...(JSON.parse(raw) as TimerState) };
  } catch {
    return EMPTY;
  }
}

export function TimerProvider({ children }: { children: ReactNode }) {
  const { data: profile } = useProfile();
  const updateProfile = useUpdateProfile();
  const log = useLogStudySession();
  const settings = studySettingsOf(profile);

  const [state, setState] = useState<TimerState>(EMPTY);
  const [tick, setTick] = useState(0);
  const hydrated = useRef(false);
  /** Set as soon as the user touches a timer — remote state must never clobber it. */
  const interacted = useRef(false);
  /** Runs already written to the log, keyed by subject + first start. */
  const committed = useRef<Set<string>>(new Set());

  const stateRef = useRef(state);
  stateRef.current = state;

  /** Every user-driven change goes through here so hydration can never overwrite it. */
  const apply = useCallback((updater: (s: TimerState) => TimerState) => {
    interacted.current = true;
    hydrated.current = true;
    setState(updater);
  }, []);

  /* Hydrate: localStorage first (instant), then the account copy. */
  useEffect(() => {
    if (hydrated.current) return;
    const local = readLocal();
    if (local.countUp || local.countdown || local.pomodoro) {
      setState(local);
      hydrated.current = true;
    }
  }, []);

  useEffect(() => {
    if (hydrated.current || interacted.current || profile === undefined) return;
    const remote = profile?.timer_state;
    if (remote && typeof remote === "object" && !Array.isArray(remote)) {
      setState({ ...EMPTY, ...(remote as TimerState) });
    }
    hydrated.current = true;
  }, [profile]);

  /* Persist on every change: localStorage now, account debounced. */
  const persistTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!hydrated.current) return;
    try {
      window.localStorage.setItem(LOCAL_KEY, JSON.stringify(state));
    } catch {
      /* storage may be unavailable — the account copy still syncs */
    }
    if (persistTimer.current) clearTimeout(persistTimer.current);
    persistTimer.current = setTimeout(() => {
      updateProfile.mutate({ timer_state: state } as never);
    }, 1200);
    return () => {
      if (persistTimer.current) clearTimeout(persistTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  /* Global ticker while anything runs. */
  const anyRunning =
    !!state.countUp?.startedAt || !!state.countdown?.endsAt || !!state.pomodoro?.endsAt;
  useEffect(() => {
    if (!anyRunning) return;
    const id = window.setInterval(() => setTick((n) => n + 1), 1000);
    return () => window.clearInterval(id);
  }, [anyRunning]);

  const elapsedFor = useCallback(
    (subject: string) => {
      const c = stateRef.current.countUp;
      if (!c || c.subject !== subject) return 0;
      return c.base + (c.startedAt ? (Date.now() - c.startedAt) / 1000 : 0);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tick, state.countUp],
  );

  /**
   * Bank a finished run. Feedback is optimistic so the button feels instant,
   * and every run can only ever be written once (spam-clicking Save used to
   * multiply the logged time).
   */
  const commit = useCallback(
    (c: CountUpState, seconds: number) => {
      if (seconds < 5) return;
      const key = `${c.subject}:${c.firstStartedAt}`;
      if (committed.current.has(key)) return;
      committed.current.add(key);

      const ended = new Date();
      const started = new Date(c.firstStartedAt);
      const chunks = splitStudyInterval(started.getTime(), ended.getTime(), settings.dailyResetTime);
      toast.success(`${humanDuration(seconds)} of ${c.subject} logged today`);
      log.mutate(
        chunks.map((chunk) => ({
          subject: c.subject,
          mode: "countup",
          seconds: chunk.seconds,
          day: chunk.day,
          started_at: new Date(chunk.startedAt).toISOString(),
          ended_at: new Date(chunk.endedAt).toISOString(),
        })),
        {
          onError: () => {
            committed.current.delete(key);
            toast.error("Could not save that session — check your connection and try again.");
          },
        },
      );
    },
    [log, settings.dailyResetTime],
  );

  const saveCountUp = useCallback(() => {
    const c = stateRef.current.countUp;
    if (!c) return;
    const seconds = Math.round(c.base + (c.startedAt ? (Date.now() - c.startedAt) / 1000 : 0));
    // Clear first: the UI reacts on the same frame, so nothing invites a second click.
    apply((s) => ({ ...s, countUp: null }));
    if (seconds >= 5) commit(c, seconds);
  }, [apply, commit]);


  const startCountUp = useCallback(
    (subject: string) => {
      apply((s) => {
        const c = s.countUp;
        // Switching subject: bank whatever is on the clock first.
        if (c && c.subject !== subject) {
          const seconds = Math.round(c.base + (c.startedAt ? (Date.now() - c.startedAt) / 1000 : 0));
          if (seconds >= 5) commit(c, seconds);
        }
        const keep = c && c.subject === subject ? c : null;
        return {
          ...s,
          countUp: {
            subject,
            base: keep?.base ?? 0,
            startedAt: Date.now(),
            firstStartedAt: keep?.firstStartedAt ?? Date.now(),
          },
        };
      });
    },
    [apply, commit],
  );

  const pauseCountUp = useCallback(() => {
    apply((s) => {
      const c = s.countUp;
      if (!c || !c.startedAt) return s;
      return {
        ...s,
        countUp: {
          ...c,
          base: c.base + (Date.now() - c.startedAt) / 1000,
          startedAt: null,
        },
      };
    });
  }, [apply]);

  const resetCountUp = useCallback(() => apply((s) => ({ ...s, countUp: null })), [apply]);

  /* Countdown ------------------------------------------------------ */
  const startCountdown = useCallback((seconds: number) => {
    apply((s) => ({
      ...s,
      countdown: { endsAt: Date.now() + seconds * 1000, remaining: seconds, total: seconds },
    }));
  }, [apply]);

  const stopCountdown = useCallback(() => apply((s) => ({ ...s, countdown: null })), [apply]);

  useEffect(() => {
    const cd = state.countdown;
    if (!cd?.endsAt) return;
    if (cd.endsAt - Date.now() > 0) return;
    playAlarm();
    toast.success("Time's up!");
    setState((s) => ({ ...s, countdown: null }));
  }, [tick, state.countdown]);

  /* Pomodoro ------------------------------------------------------- */
  const startPomodoro = useCallback((subject?: string) => {
    apply((s) => {
      const p = s.pomodoro ?? {
        phase: "focus" as const,
        endsAt: null,
        remaining: POMODORO_LENGTHS.focus,
        completed: 0,
        subject: subject ?? "",
      };
      if (p.endsAt) return s;
      return {
        ...s,
        pomodoro: {
          ...p,
          subject: subject ?? p.subject,
          endsAt: Date.now() + p.remaining * 1000,
        },
      };
    });
  }, [apply]);

  const pausePomodoro = useCallback(() => {
    apply((s) => {
      const p = s.pomodoro;
      if (!p?.endsAt) return s;
      return {
        ...s,
        pomodoro: { ...p, remaining: Math.max(0, (p.endsAt - Date.now()) / 1000), endsAt: null },
      };
    });
  }, [apply]);

  const resetPomodoro = useCallback((full = false) => {
    apply((s) => {
      const p = s.pomodoro;
      if (!p) return s;
      return {
        ...s,
        pomodoro: full
          ? { phase: "focus", endsAt: null, remaining: POMODORO_LENGTHS.focus, completed: 0, subject: p.subject }
          : { ...p, endsAt: null, remaining: POMODORO_LENGTHS[p.phase] },
      };
    });
  }, [apply]);

  const setPomodoroSubject = useCallback((subject: string) => {
    apply((s) => ({
      ...s,
      pomodoro: {
        phase: s.pomodoro?.phase ?? "focus",
        endsAt: s.pomodoro?.endsAt ?? null,
        remaining: s.pomodoro?.remaining ?? POMODORO_LENGTHS.focus,
        completed: s.pomodoro?.completed ?? 0,
        subject,
      },
    }));
  }, [apply]);

  useEffect(() => {
    const p = state.pomodoro;
    if (!p?.endsAt) return;
    if (p.endsAt - Date.now() > 0) return;
    playAlarm();
    if (p.phase === "focus") {
      const completed = p.completed + 1;
      if (p.subject) {
         log.mutate([{
          subject: p.subject,
          mode: "pomodoro",
          seconds: POMODORO_LENGTHS.focus,
           day: studyDay(p.endsAt, settings.dailyResetTime),
          started_at: new Date(p.endsAt - POMODORO_LENGTHS.focus * 1000).toISOString(),
          ended_at: new Date(p.endsAt).toISOString(),
         }]);
      }
      const next = completed % 4 === 0 ? "long" : "short";
      toast.success("Focus done — take a break.");
      setState((s) => ({
        ...s,
        pomodoro: { ...p, phase: next, completed, endsAt: null, remaining: POMODORO_LENGTHS[next] },
      }));
    } else {
      toast.success("Break over — back to it.");
      setState((s) => ({
        ...s,
        pomodoro: { ...p, phase: "focus", endsAt: null, remaining: POMODORO_LENGTHS.focus },
      }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick, state.pomodoro, settings.dailyResetTime]);

  /* Distraction guard: pause the clock, or burn study time, while on a bad site. */
  const distractedSince = useRef<number | null>(null);
  useEffect(() => {
    const mode = settings.distractionMode;
    if (mode === "off") return;

    const burn = () => {
      const startedAt = distractedSince.current;
      distractedSince.current = null;
      if (!startedAt) return;
      const seconds = Math.round((Date.now() - startedAt) / 1000);
      if (seconds < 10) return;
      const subject = stateRef.current.countUp?.subject;
      if (!subject) return;
      log.mutate([
        {
          subject,
          mode: "distraction",
          seconds: -seconds,
          day: studyDay(Date.now(), settings.dailyResetTime),
          started_at: new Date(startedAt).toISOString(),
          ended_at: new Date().toISOString(),
        },
      ]);
      toast.warning(`${humanDuration(seconds)} removed from ${subject} — you were on a distracting site.`);
    };

    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (event.source !== window || event.data?.source !== "studypilot-focus-extension") return;
      if (typeof event.data?.distracting !== "boolean") return;
      const distracting = event.data.distracting === true;

      if (mode === "pause") {
        if (distracting && stateRef.current.countUp?.startedAt) {
          pauseCountUp();
          toast.warning("Study timer paused because a distracting site became active.");
        }
        return;
      }

      // subtract
      if (distracting) {
        if (distractedSince.current === null && stateRef.current.countUp) {
          distractedSince.current = Date.now();
          toast.warning("On a distracting site — this time is being removed from your study time.");
        }
      } else {
        burn();
      }
    };

    window.addEventListener("message", onMessage);
    return () => {
      burn();
      window.removeEventListener("message", onMessage);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pauseCountUp, settings.distractionMode, settings.dailyResetTime, log]);

  /* Closing or hiding the tab must not leave the clock running. */
  useEffect(() => {
    const onHide = () => {
      const before = stateRef.current;
      // Pause anything running so a closed tab never banks an unattended night.
      const c = before.countUp;
      const p = before.pomodoro;
      const s: TimerState = {
        ...before,
        countUp:
          c && c.startedAt
            ? { ...c, base: c.base + (Date.now() - c.startedAt) / 1000, startedAt: null }
            : c,
        pomodoro:
          p && p.endsAt ? { ...p, remaining: Math.max(0, (p.endsAt - Date.now()) / 1000), endsAt: null } : p,
      };
      stateRef.current = s;
      setState(s);
      try {
        window.localStorage.setItem(LOCAL_KEY, JSON.stringify(s));
      } catch {
        /* ignore */
      }
      updateProfile.mutate({ timer_state: s } as never);
    };
    window.addEventListener("pagehide", onHide);
    return () => window.removeEventListener("pagehide", onHide);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apply]);


  const api = useMemo<TimerApi>(
    () => ({
      state,
      elapsedFor,
      startCountUp,
      pauseCountUp,
      resetCountUp,
      saveCountUp,
      startCountdown,
      stopCountdown,
      startPomodoro,
      pausePomodoro,
      resetPomodoro,
      setPomodoroSubject,
      tick,
    }),
    [
      state,
      tick,
      elapsedFor,
      startCountUp,
      pauseCountUp,
      resetCountUp,
      saveCountUp,
      startCountdown,
      stopCountdown,
      startPomodoro,
      pausePomodoro,
      resetPomodoro,
      setPomodoroSubject,
    ],
  );

  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

export function useTimers() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useTimers must be used inside <TimerProvider>");
  return ctx;
}
