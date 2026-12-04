/**
 * StudyPilot Focus bridge.
 *
 * Publishes a compact snapshot of today's study state for the browser
 * extension, and executes the commands the extension popup sends back
 * (timer control + quick add). All writes go through the existing data
 * layer, the extension never talks to the backend on its own.
 */
import { useEffect, useMemo, useRef } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { createPairingCode } from "@/lib/extension-pairing.functions";
import {
  chaptersOf,
  subjectsOf,
  useAssignments,
  useExams,
  useInsertRows,
  studySettingsOf,
  useProfile,
  useSchedule,
  useUpdateProfile,
} from "@/lib/data";
import { istDaysUntil, istToday } from "@/lib/ist";
import { POMODORO_LENGTHS, useTimers } from "@/lib/timer-store";

export const EXT_SOURCE = "studypilot-focus-extension";
export const APP_SOURCE = "studypilot-app";
const SNAPSHOT_KEY = "studypilot:snapshot";
const SCRATCH_KEY = "zenith:scratchpad";

type Block = { subject: string; chapter: string; start: string; end: string };

function endTime(start: string, mins: number) {
  const [h = "0", m = "0"] = start.split(":");
  const total = Number(h) * 60 + Number(m) + mins;
  const hh = String(Math.floor(total / 60) % 24).padStart(2, "0");
  const mm = String(total % 60).padStart(2, "0");
  return `${hh}:${mm}`;
}

function nowHHMM() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export function ExtensionBridge() {
  const { data: profile } = useProfile();
  const { data: schedule } = useSchedule();
  const { data: assignments } = useAssignments();
  const { data: exams } = useExams();
  const timers = useTimers();
  const addAssignment = useInsertRows("assignments");
  const addTodo = useInsertRows("todos");
  const updateProfile = useUpdateProfile();
  const createPairing = useServerFn(createPairingCode);

  /* Pair the extension only after it answers the page handshake. The page
     receives a short-lived code, never the session tokens themselves. */
  useEffect(() => {
    let active = true;
    let extensionReady = false;
    let extensionUserId: string | null = null;
    let currentSession: Awaited<ReturnType<typeof supabase.auth.getSession>>["data"]["session"] = null;
    let pairingInFlight = false;
    let attemptedUserId: string | null = null;

    const pairIfNeeded = async () => {
      const session = currentSession;
      if (!active || !extensionReady || !session?.access_token || !session.refresh_token) return;
      if (extensionUserId === session.user.id || pairingInFlight || attemptedUserId === session.user.id) return;

      const userId = session.user.id;
      attemptedUserId = userId;
      pairingInFlight = true;
      try {
        const pairing = await createPairing({
          data: { access_token: session.access_token, refresh_token: session.refresh_token },
        });
        if (!active || currentSession?.user.id !== userId) return;
        window.postMessage(
          { source: APP_SOURCE, type: "pairing-code", code: pairing.code },
          window.location.origin,
        );
      } catch {
        if (attemptedUserId === userId) attemptedUserId = null;
      } finally {
        pairingInFlight = false;
        if (active && currentSession?.user.id !== userId) void pairIfNeeded();
      }
    };

    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== window) return;
      const payload = event.data as { source?: string; type?: string; userId?: string | null };
      if (payload?.source !== EXT_SOURCE || payload.type !== "ready") return;
      extensionReady = true;
      extensionUserId = typeof payload.userId === "string" ? payload.userId : null;
      if (extensionUserId && extensionUserId === currentSession?.user.id) {
        attemptedUserId = extensionUserId;
        return;
      }
      void pairIfNeeded();
    };

    window.addEventListener("message", onMessage);
    const { data: authListener } = supabase.auth.onAuthStateChange((event, session) => {
      currentSession = session;
      if (event === "SIGNED_OUT") {
        attemptedUserId = null;
        extensionUserId = null;
        return;
      }
      if (event === "SIGNED_IN" || event === "USER_UPDATED") void pairIfNeeded();
    });

    void supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      currentSession = data.session;
      void pairIfNeeded();
    });

    const hello = () =>
      window.postMessage({ source: APP_SOURCE, type: "hello" }, window.location.origin);
    hello();
    const retry = window.setTimeout(hello, 500);

    return () => {
      active = false;
      window.removeEventListener("message", onMessage);
      window.clearTimeout(retry);
      authListener.subscription.unsubscribe();
    };
  }, [createPairing]);

  const snapshot = useMemo(() => {
    const today = istToday();
    const clock = nowHHMM();
    const blocks: Block[] = (schedule ?? [])
      .filter((s) => s.day === today && !s.done)
      .map((s) => ({
        subject: s.subject,
        chapter: s.chapter,
        start: s.start_time?.slice(0, 5) ?? "00:00",
        end: endTime(s.start_time?.slice(0, 5) ?? "00:00", s.duration_mins ?? 60),
      }))
      .sort((a, b) => a.start.localeCompare(b.start));

    const current = blocks.find((b) => b.start <= clock && clock < b.end) ?? null;
    const next = blocks.find((b) => b.start > clock) ?? null;
    const dueSoon = (assignments ?? []).filter((a) => !a.done).length;
    const upcoming = [...(exams ?? [])]
      .filter((e) => istDaysUntil(e.exam_date) >= 0)
      .sort((a, b) => a.exam_date.localeCompare(b.exam_date))[0];

    const countUp = timers.state.countUp;
    const pomo = timers.state.pomodoro;
    const cd = timers.state.countdown;
    return {
      signedIn: true,
      name: profile?.name ?? "Student",
      updatedAt: Date.now(),
      subjects: subjectsOf(profile),
      timer: countUp
        ? {
            subject: countUp.subject,
            running: countUp.startedAt !== null,
            elapsed: timers.elapsedFor(countUp.subject),
          }
        : null,
      pomodoro: pomo
        ? {
            phase: pomo.phase,
            running: pomo.endsAt !== null,
            completed: pomo.completed,
            subject: pomo.subject,
            remaining: pomo.endsAt
              ? Math.max(0, (pomo.endsAt - Date.now()) / 1000)
              : (pomo.remaining ?? POMODORO_LENGTHS[pomo.phase]),
          }
        : null,
      countdown: cd
        ? {
            running: cd.endsAt !== null,
            remaining: cd.endsAt ? Math.max(0, (cd.endsAt - Date.now()) / 1000) : cd.remaining,
          }
        : null,
      now: current,
      next,
      remaining: blocks.filter((b) => b.end > clock).length,
      assignmentsDue: dueSoon,
      exam: upcoming
        ? {
            name: upcoming.name,
            date: upcoming.exam_date,
            daysLeft: istDaysUntil(upcoming.exam_date),
            chapters: chaptersOf(upcoming).slice(0, 6),
          }
        : null,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile, schedule, assignments, exams, timers.state, timers.tick]);

  /* Mirror the distraction settings into the extension, the website owns them. */
  const focusSettings = studySettingsOf(profile);
  useEffect(() => {
    window.postMessage(
      {
        source: APP_SOURCE,
        type: "settings",
        settings: {
          mode: focusSettings.distractionMode,
          blockedSites: focusSettings.blockedSites,
        },
      },
      window.location.origin,
    );
  }, [focusSettings.distractionMode, focusSettings.blockedSites]);

  const snapRef = useRef(snapshot);

  snapRef.current = snapshot;

  /* Publish, localStorage for cold reads, postMessage for the content script. */
  useEffect(() => {
    try {
      window.localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(snapshot));
    } catch {
      /* quota, snapshot is a nicety */
    }
    window.postMessage({ source: APP_SOURCE, type: "snapshot", snapshot }, window.location.origin);
  }, [snapshot]);

  /* Execute commands coming back from the extension. */
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (event.source !== window) return;
      const data = event.data as { source?: string; type?: string; payload?: Record<string, unknown> };
      if (data?.source !== EXT_SOURCE || data.type !== "command") return;
      const payload = data.payload ?? {};
      const action = String(payload["action"] ?? "");

      switch (action) {
        case "ping":
          window.postMessage(
            { source: APP_SOURCE, type: "snapshot", snapshot: snapRef.current },
            window.location.origin,
          );
          break;
        case "timer.start":
          timers.startCountUp(String(payload["subject"] ?? snapRef.current.subjects[0] ?? "Study"));
          toast.success("Timer started from the extension");
          break;
        case "timer.pause":
          timers.pauseCountUp();
          break;
        case "timer.save":
          timers.saveCountUp();
          break;
        case "timer.reset":
          timers.resetCountUp();
          break;
        case "timer.pomodoro":
          timers.startPomodoro(String(payload["subject"] ?? ""));
          break;
        case "timer.pomodoro.pause":
          timers.pausePomodoro();
          break;
        case "timer.pomodoro.reset":
          timers.resetPomodoro(false);
          break;
        case "timer.countdown":
          timers.startCountdown(Math.max(1, Number(payload["seconds"] ?? 1500)));
          break;
        case "timer.countdown.stop":
          timers.stopCountdown();
          break;
        case "timer.resume": {
          // Sent by the extension when the user leaves a distracting site.
          const c = timers.state.countUp;
          const p = timers.state.pomodoro;
          if (c && !c.startedAt) {
            timers.startCountUp(c.subject);
            toast.success("Timer resumed, distracting site closed");
          } else if (p && !p.endsAt) {
            timers.startPomodoro(p.subject);
            toast.success("Pomodoro resumed, distracting site closed");
          }
          break;
        }
        case "subject.add": {
          const name = String(payload["subject"] ?? "").trim();
          if (!name) break;
          const existing = subjectsOf(profile);
          if (existing.some((s) => s.toLowerCase() === name.toLowerCase())) {
            toast.info(`${name} is already one of your subjects`);
            break;
          }
          updateProfile.mutate({ subjects: [...existing, name] } as never, {
            onSuccess: () => toast.success(`${name} added to your subjects`),
          });
          break;
        }
        case "add.assignment":
          addAssignment.mutate(
            [
              {
                title: String(payload["title"] ?? "Untitled"),
                subject: String(payload["subject"] ?? "General"),
                due_date: (payload["dueDate"] as string) || null,
                est_mins: Number(payload["estMins"] ?? 60),
              },
            ] as never,
            { onSuccess: () => toast.success("Assignment added from the extension") },
          );
          break;
        case "add.todo":
          addTodo.mutate([{ text: String(payload["title"] ?? "Untitled") }] as never, {
            onSuccess: () => toast.success("To-do added from the extension"),
          });
          break;
        case "add.note": {
          const note = String(payload["text"] ?? "").trim();
          if (!note) break;
          try {
            const prev = window.localStorage.getItem(SCRATCH_KEY) ?? "";
            window.localStorage.setItem(SCRATCH_KEY, prev ? `${prev}\n\n${note}` : note);
            window.dispatchEvent(new StorageEvent("storage", { key: SCRATCH_KEY }));
            toast.success("Note saved to your scratchpad");
          } catch {
            toast.error("Could not save the note");
          }
          break;
        }
        default:
          break;
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [timers, addAssignment, addTodo, updateProfile, profile]);

  return null;
}
