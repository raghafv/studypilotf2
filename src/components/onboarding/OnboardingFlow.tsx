import { useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { subjectsOf, useProfile, useUpdateProfile } from "@/lib/data";

const SUGGESTED = [
  "Physics",
  "Chemistry",
  "Maths",
  "Biology",
  "English",
  "Computer Science",
  "Economics",
  "Accountancy",
  "Business Studies",
  "History",
  "Geography",
  "Political Science",
  "Hindi",
];

const START_TOUR_EVENT = "zenith:start-tour";

/** Call from anywhere (e.g. the account page) to replay the onboarding tour. */
export function startTour() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(START_TOUR_EVENT));
}

type TourStep = {
  id: string;
  title: string;
  body: string;
  points?: string[];
  /** Route to navigate to for this step. Omit to stay put. */
  to?: string;
  /** Selector(s) tried in order to find the element to spotlight. */
  selectors?: string[];
};

const TOUR_STEPS: TourStep[] = [
  {
    id: "welcome",
    title: "Welcome to StudyPilot",
    to: "/dashboard",
    body: "Your study operating system. Everything you add syncs instantly to every device you sign in on.",
    points: [
      "Dashboard — countdowns, today's blocks and your scratchpad",
      "Planner — upload a datesheet, StudyPilot reads it and builds your plan",
      "Track Time — count up, countdown and pomodoro, per subject",
      "Competitions — track the entrance exams you're aiming for",
    ],
  },
  {
    id: "dashboard",
    title: "Your dashboard",
    to: "/dashboard",
    body: "This is home base — exam countdowns, today's schedule blocks and a quick scratchpad, all in one place.",
    selectors: ['a[href="/dashboard"]'],
  },
  {
    id: "planner",
    title: "The planner",
    to: "/planner",
    body: "Snap a photo of your datesheet or syllabus. StudyPilot extracts every exam and chapter, asks how confident you feel, then lays out a day-by-day plan.",
    points: [
      "Photos and screenshots are read automatically",
      "Rate chapters 1–5 so weak topics get more time",
      "Regenerate any time — your plan adapts",
    ],
    selectors: ['a[href="/planner"]'],
  },
  {
    id: "track",
    title: "Track your time",
    to: "/track",
    body: "Run a stopwatch, countdown or pomodoro per subject so your study hours actually get logged.",
    selectors: ['a[href="/track"]', 'a[href="/timers"]'],
  },
  {
    id: "minitools",
    title: "Minitools",
    to: "/minitools",
    body: "Quick utilities — calculators, converters and other small helpers when you need them mid-study.",
    selectors: ['a[href="/minitools"]'],
  },
  {
    id: "competitions",
    title: "Competitions",
    to: "/competitions",
    body: "Browse 270+ competitive exams filtered to your stream and goal, with dates, difficulty and prep tips.",
    selectors: ['a[href="/competitions"]'],
  },
];

const TOTAL_STEPS = TOUR_STEPS.length + 1; // + subjects step

type Rect = { top: number; left: number; width: number; height: number };

export function OnboardingFlow() {
  const navigate = useNavigate();
  const { data: profile, isLoading } = useProfile();
  const updateProfile = useUpdateProfile();

  const [step, setStep] = useState(0);
  const [subjects, setSubjects] = useState<string[]>([]);
  const [draft, setDraft] = useState("");
  const [dismissed, setDismissed] = useState(false);
  const [replaying, setReplaying] = useState(false);
  const [spotlight, setSpotlight] = useState<Rect | null>(null);
  const navigatedRef = useRef<string | null>(null);

  const needsOnboarding = !isLoading && !!profile && profile.onboarded !== true;
  const open = (needsOnboarding && !dismissed) || replaying;
  const isSubjectStep = step === TOUR_STEPS.length;
  const current = TOUR_STEPS[step];

  useEffect(() => {
    function onStart() {
      setStep(0);
      setSubjects(subjectsOf(profile));
      setDismissed(false);
      setReplaying(true);
    }
    window.addEventListener(START_TOUR_EVENT, onStart);
    return () => window.removeEventListener(START_TOUR_EVENT, onStart);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile]);

  // Navigate to the step's route.
  useEffect(() => {
    if (!open || isSubjectStep || !current?.to) return;
    if (navigatedRef.current === current.id) return;
    navigatedRef.current = current.id;
    navigate({ to: current.to }).catch(() => undefined);
  }, [open, isSubjectStep, current, navigate]);

  // Measure and re-measure the spotlight target.
  useEffect(() => {
    if (!open || isSubjectStep || !current?.selectors?.length) {
      setSpotlight(null);
      return;
    }

    function measure() {
      for (const selector of current!.selectors ?? []) {
        const el = document.querySelector(selector);
        if (el) {
          const rect = el.getBoundingClientRect();
          setSpotlight({ top: rect.top, left: rect.left, width: rect.width, height: rect.height });
          return;
        }
      }
      setSpotlight(null);
    }

    // Give the route a beat to render before measuring.
    const raf = requestAnimationFrame(measure);
    const interval = setInterval(measure, 400);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      cancelAnimationFrame(raf);
      clearInterval(interval);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [open, isSubjectStep, current]);

  useEffect(() => {
    if (!open) {
      navigatedRef.current = null;
    }
  }, [open]);

  function addSubject(name: string) {
    const clean = name.trim();
    if (!clean) return;
    setSubjects((prev) =>
      prev.some((s) => s.toLowerCase() === clean.toLowerCase()) ? prev : [...prev, clean],
    );
    setDraft("");
  }

  function closeReplay() {
    setReplaying(false);
    setStep(0);
    navigatedRef.current = null;
  }

  function skip() {
    if (replaying) {
      closeReplay();
      return;
    }
    updateProfile.mutate(
      { onboarded: true },
      {
        onSuccess: () => setDismissed(true),
        onError: () => toast.error("Could not save. Try again."),
      },
    );
  }

  function finish() {
    if (subjects.length === 0) {
      toast.error("Add at least one subject to continue.");
      return;
    }
    updateProfile.mutate(
      { subjects, onboarded: true },
      {
        onSuccess: () => {
          setDismissed(true);
          closeReplay();
          toast.success("You're all set — welcome to StudyPilot.");
        },
        onError: () => toast.error("Could not save your subjects. Try again."),
      },
    );
  }

  useEffect(() => {
    if (!open) return;
    setSubjects((prev) => (prev.length ? prev : subjectsOf(profile)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  const clampedSpotlight = spotlight ? clampToViewport(spotlight) : null;

  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-background/70 backdrop-blur-[1px]" />

      {clampedSpotlight ? (
        <div
          className="pointer-events-none absolute rounded-2xl ring-4 ring-primary shadow-[0_0_0_9999px_rgba(0,0,0,0.55)] transition-all duration-200"
          style={{
            top: clampedSpotlight.top - 6,
            left: clampedSpotlight.left - 6,
            width: clampedSpotlight.width + 12,
            height: clampedSpotlight.height + 12,
          }}
        />
      ) : null}

      <div className="absolute inset-0 flex items-center justify-center overflow-y-auto p-4">
        <div className="relative my-auto max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-pop)] sm:p-8">
          <div className="flex items-start justify-between gap-4">
            <h2 className="font-display text-xl font-semibold tracking-tight sm:text-2xl">
              {isSubjectStep ? "What do you study?" : (current?.title ?? "")}
            </h2>
            <button
              type="button"
              onClick={skip}
              className="shrink-0 rounded-full border border-border px-3 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              Skip
            </button>
          </div>

          {isSubjectStep ? (
            <div className="mt-5 space-y-5">
              <p className="text-sm leading-relaxed text-muted-foreground">
                Add every subject you study — you can add more any time from your account or the timers
                page. There's no limit.
              </p>

              <form
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  addSubject(draft);
                }}
              >
                <Input
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="e.g. Physics"
                  autoFocus
                />
                <Button type="submit" variant="outline">
                  Add
                </Button>
              </form>

              {subjects.length ? (
                <div className="flex flex-wrap gap-2">
                  {subjects.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setSubjects((prev) => prev.filter((x) => x !== s))}
                      className="rounded-full bg-primary px-3.5 py-1.5 text-sm text-primary-foreground transition-opacity hover:opacity-80"
                    >
                      {s} <span className="opacity-60">×</span>
                    </button>
                  ))}
                </div>
              ) : null}

              <div>
                <div className="section-label mb-2">Quick add</div>
                <div className="flex flex-wrap gap-2">
                  {SUGGESTED.filter((s) => !subjects.some((x) => x.toLowerCase() === s.toLowerCase())).map(
                    (s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => addSubject(s)}
                        className="rounded-full border border-border px-3.5 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                      >
                        + {s}
                      </button>
                    ),
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="mt-5 space-y-5">
              <p className="text-sm leading-relaxed text-muted-foreground">{current?.body}</p>
              {current?.points?.length ? (
                <ul className="space-y-2.5">
                  {current.points.map((point) => (
                    <li key={point} className="flex gap-3 text-sm">
                      <span className="mt-2 size-1.5 shrink-0 rounded-full bg-primary" />
                      <span className="text-muted-foreground">{point}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          )}

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <div className="flex gap-1.5">
              {Array.from({ length: TOTAL_STEPS }, (_, i) => (
                <span
                  key={i}
                  className={`h-1.5 rounded-full transition-all ${
                    i === step ? "w-6 bg-primary" : "w-1.5 bg-border"
                  }`}
                />
              ))}
            </div>
            <div className="ml-auto flex gap-2">
              {step > 0 ? (
                <Button variant="ghost" onClick={() => setStep((s) => s - 1)}>
                  Back
                </Button>
              ) : null}
              {isSubjectStep ? (
                <Button onClick={finish} disabled={updateProfile.isPending}>
                  {updateProfile.isPending ? "Saving…" : "Start studying"}
                </Button>
              ) : (
                <Button onClick={() => setStep((s) => s + 1)}>Next</Button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function clampToViewport(rect: Rect): Rect {
  if (typeof window === "undefined") return rect;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const left = Math.min(Math.max(rect.left, 0), Math.max(vw - rect.width, 0));
  const top = Math.min(Math.max(rect.top, 0), Math.max(vh - rect.height, 0));
  const width = Math.min(rect.width, vw);
  const height = Math.min(rect.height, vh);
  return { top, left, width, height };
}

export function useSubjects() {
  const { data: profile } = useProfile();
  return subjectsOf(profile);
}
