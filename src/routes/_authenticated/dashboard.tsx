import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { PageTitle, SectionLabel } from "@/components/AppShell";
import { ExtensionCard } from "@/components/FocusExtension";
import { ExamEditDialog, groupedSyllabus } from "@/components/dashboard/ExamEditDialog";
import { TimeCorrection } from "@/components/dashboard/TimeCorrection";
import { TrackPanel } from "@/components/track/TrackPanel";
import { COMP_EXAMS } from "@/data/comp-exams";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { countdownTo, istMoment, istToday } from "@/lib/ist";
import {
  useAssignments,
  useDeleteRows,
  useExams,
  useInsertRows,
  useProfile,
  useSchedule,
  useTodos,
  useUpdateRow,
  trackedExamsOf,
  type Exam,
} from "@/lib/data";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — StudyPilot" },
      {
        name: "description",
        content:
          "Your target competitive exams, live study timers, today's blocks, assignments and quick notes in a single premium view.",
      },
      { property: "og:title", content: "Dashboard — StudyPilot" },
      {
        property: "og:description",
        content: "Target exams, Net Time tracking, study blocks and assignments at a glance.",
      },
    ],
  }),
  component: DashboardBody,
});

function daysUntil(date: string) {
  const a = Date.parse(`${istToday()}T00:00:00Z`);
  const b = Date.parse(`${date}T00:00:00Z`);
  return Math.round((b - a) / 86400000);
}

/** "3d 14h" / "6h 20m" countdown using the exam time, defaulting to 08:00 IST. */
function countdownText(date: string, time?: string | null) {
  const c = countdownTo(date, time);
  if (c.past) return "now";
  if (c.days > 0) return `${c.days}d ${c.hours}h`;
  if (c.hours > 0) return `${c.hours}h ${c.minutes}m`;
  return `${c.minutes}m`;
}

function longDate(date: string) {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function ExamCard({ exam }: { exam: Exam }) {
  const [editing, setEditing] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const groups = groupedSyllabus(exam).filter((g) => g.chapters.length);
  return (
    <div className="group relative rounded-3xl border border-border bg-card p-5 transition-colors hover:border-primary/40">
      <button
        type="button"
        aria-label={`View ${exam.name} syllabus`}
        onClick={() => setExpanded((v) => !v)}
        className="absolute inset-0 z-0"
      />
      <button
        type="button"
        aria-label={`Edit ${exam.name}`}
        onClick={() => setEditing(true)}
        className="absolute top-3 right-3 z-10 rounded-full p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-4">
          <path d="M12 20h9" strokeLinecap="round" />
          <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" strokeLinejoin="round" />
        </svg>
      </button>
      <div className="flex items-start justify-between gap-3 pr-8">
        <div className="min-w-0">
          <div className="font-display text-base font-bold">{exam.name}</div>
          <div className="text-xs text-muted-foreground">
            {exam.subject} · {longDate(exam.exam_date)}
            {exam.exam_time ? ` · ${exam.exam_time}` : ""}
            {exam.duration_mins ? ` · ${exam.duration_mins} min` : ""}
          </div>
        </div>
        <div className="shrink-0 text-right">
          <div className="font-display text-2xl font-extrabold text-primary">
            {countdownText(exam.exam_date, exam.exam_time)}
          </div>
          <div className="text-[11px] text-muted-foreground">{exam.exam_time ? "to start" : "to 8:00 AM"}</div>
        </div>
      </div>

      {expanded && groups.length ? (
        <div className="mt-3 space-y-2">
          {groups.map((g) => (
            <div key={g.subject} className="text-xs">
              <span className="font-medium">{groups.length > 1 ? `${g.subject}: ` : "Syllabus: "}</span>
              <span className="text-muted-foreground">{g.chapters.join(", ")}</span>
            </div>
          ))}
        </div>
      ) : expanded ? (
        <p className="mt-3 text-xs text-muted-foreground">No syllabus yet — tap the pencil to add it.</p>
      ) : null}

      <ExamEditDialog exam={exam} open={editing} onOpenChange={setEditing} />
    </div>
  );
}

function DashboardBody() {
  const { data: profile } = useProfile();
  const { data: exams = [] } = useExams();
  const { data: assignments = [] } = useAssignments();
  const { data: schedule = [] } = useSchedule();
  const { data: todos = [] } = useTodos();

  const addTodo = useInsertRows("todos");
  const updateTodo = useUpdateRow("todos");
  const deleteTodo = useDeleteRows("todos");
  const updateSlot = useUpdateRow("schedule_items");
  const updateAssignment = useUpdateRow("assignments");

  const [todoText, setTodoText] = useState("");

  const today = istToday();
  // Re-render every half minute so the hour/minute countdowns stay honest.
  const [tickNow, setTickNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setTickNow(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, []);

  const upcoming = [...exams]
    .filter((exam) => daysUntil(exam.exam_date) >= 0)
    .sort((a, b) => a.exam_date.localeCompare(b.exam_date));
  const todaySlots = schedule.filter((slot) => slot.day === today);
  const openAssignments = assignments.filter((item) => !item.done);
  const doneToday = todaySlots.filter((slot) => slot.done).length;
  const progress = todaySlots.length ? Math.round((doneToday / todaySlots.length) * 100) : 0;
  const currentSlot = todaySlots.find((slot) => {
    const start = istMoment(slot.day, slot.start_time);
    return tickNow >= start && tickNow < start + slot.duration_mins * 60_000;
  });
  const nextSlot = todaySlots.find((slot) => tickNow < istMoment(slot.day, slot.start_time));
  const focusSlot = currentSlot ?? nextSlot;

  const trackedIds = trackedExamsOf(profile);
  const tracked = COMP_EXAMS.filter((exam) => trackedIds.includes(exam.id))
    .map((exam) => ({ ...exam, left: daysUntil(exam.date) }))
    .filter((exam) => exam.left >= 0)
    .sort((a, b) => a.date.localeCompare(b.date));
  const hero = tracked[0];

  return (
    <>
      <PageTitle
        title={`Study dashboard — ${profile?.name?.split(" ")[0] || "you"}`}
        sub={
          hero
            ? `${hero.name} is ${hero.left} day${hero.left === 1 ? "" : "s"} away. Everything that matters today is below.`
            : upcoming[0]
              ? `${upcoming[0].name} is ${countdownText(upcoming[0].exam_date, upcoming[0].exam_time)} away.`
              : "Add your target exams in Competitions and your datesheet in the Planner."
        }
      />

      {/* 1 — target competitive exams, always first */}
      {tracked.length ? (
        <section className="mb-8">
          <SectionLabel>Target competitive exams</SectionLabel>
          <div className="grid gap-3 lg:grid-cols-[1.4fr_1fr]">
            <div className="relative overflow-hidden rounded-3xl border border-primary/30 bg-primary-soft p-7">
              <div className="section-label">Next target</div>
              <div className="mt-2 font-display text-2xl font-extrabold sm:text-3xl">{hero!.name}</div>
              <div className="mt-1 text-sm text-muted-foreground">
                {hero!.body} · {longDate(hero!.date)}
                {hero!.tentative ? " (tentative)" : ""}
              </div>
              <div className="mt-5 flex items-end gap-2">
                <span className="font-display text-6xl leading-none font-extrabold text-primary">{hero!.left}</span>
                <span className="pb-2 text-sm text-muted-foreground">days to go</span>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
              {tracked.slice(1, 4).map((exam) => (
                <div key={exam.id} className="flex items-center justify-between gap-3 rounded-3xl border border-border bg-card p-5">
                  <div className="min-w-0">
                    <div className="font-display text-sm font-semibold">{exam.name}</div>
                    <div className="mt-0.5 text-xs text-muted-foreground">{longDate(exam.date)}</div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="font-display text-2xl font-extrabold text-primary">{exam.left}</div>
                    <div className="text-[11px] text-muted-foreground">days</div>
                  </div>
                </div>
              ))}
              {tracked.length === 1 ? (
                <div className="rounded-3xl border border-dashed border-border p-5 text-sm text-muted-foreground">
                  Track more exams from the Competitions page to see them here.
                </div>
              ) : null}
            </div>
          </div>
        </section>
      ) : null}

      {/* 2 — what you should be doing right now (hidden when there is nothing) */}
      {focusSlot ? (
        <section className="mb-8 rounded-3xl border border-border bg-card px-6 py-7 text-center">
          <p className="section-label">
            {currentSlot ? "You are supposed to be studying" : `Next at ${nextSlot!.start_time.slice(0, 5)}`}
          </p>
          <div className="mt-2 font-display text-3xl font-extrabold uppercase sm:text-5xl">{focusSlot.subject}</div>
          {focusSlot.chapter ? <p className="mt-2 text-muted-foreground">{focusSlot.chapter}</p> : null}
        </section>
      ) : null}

      {/* 3 — headline numbers */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Exams ahead" value={String(upcoming.length)} />
        <StatCard label="Open assignments" value={String(openAssignments.length)} />
        <StatCard label="Blocks today" value={`${doneToday}/${todaySlots.length}`} />
        <StatCard label="Today's progress" value={`${progress}%`} />
      </div>

      {/* 4 — time tracking, merged in from the Track Time page */}
      <div className="mt-10 flex items-center justify-between gap-3">
        <SectionLabel>Time tracking</SectionLabel>
        <TimeCorrection />
      </div>
      <div className="rounded-3xl border border-border bg-card/60 p-4 sm:p-6">
        <TrackPanel />
      </div>

      {upcoming.length ? (
        <>
          <SectionLabel>School &amp; board exam countdown</SectionLabel>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {upcoming.slice(0, 6).map((exam) => (
              <ExamCard key={exam.id} exam={exam} />
            ))}
          </div>
        </>
      ) : null}

      {todaySlots.length ? (
        <>
          <SectionLabel>Today&apos;s blocks</SectionLabel>
          <div className="overflow-hidden rounded-3xl border border-border bg-card">
            {todaySlots.map((slot) => (
              <label
                key={slot.id}
                className="flex cursor-pointer items-center gap-3 border-b border-border px-5 py-3.5 last:border-b-0"
              >
                <input
                  type="checkbox"
                  checked={slot.done}
                  onChange={() => updateSlot.mutate({ id: slot.id, patch: { done: !slot.done } })}
                  className="size-4 accent-[var(--primary)]"
                />
                <span className="font-mono text-xs text-muted-foreground">{slot.start_time.slice(0, 5)}</span>
                <span className={slot.done ? "text-muted-foreground line-through" : ""}>
                  <span className="font-medium">{slot.subject}</span>
                  {slot.chapter ? <span className="text-muted-foreground"> · {slot.chapter}</span> : null}
                </span>
                <span className="ml-auto text-xs text-muted-foreground">{slot.duration_mins}m</span>
              </label>
            ))}
          </div>
        </>
      ) : null}

      <div className="mt-10 grid gap-6 lg:grid-cols-2">
        <div>
          <SectionLabel>Assignments</SectionLabel>
          {openAssignments.length === 0 ? (
            <Empty text="No pending assignments." />
          ) : (
            <div className="overflow-hidden rounded-3xl border border-border bg-card">
              {openAssignments.map((item) => (
                <label
                  key={item.id}
                  className="flex cursor-pointer items-center gap-3 border-b border-border px-5 py-3.5 last:border-b-0"
                >
                  <input
                    type="checkbox"
                    checked={item.done}
                    onChange={() => updateAssignment.mutate({ id: item.id, patch: { done: true } })}
                    className="size-4 accent-[var(--primary)]"
                  />
                  <span>
                    <span className="font-medium">{item.title}</span>
                    <span className="text-muted-foreground"> · {item.subject}</span>
                  </span>
                  <span className="ml-auto text-xs text-muted-foreground">
                    {item.due_date ? new Date(`${item.due_date}T00:00:00`).toDateString().slice(4, 10) : "no date"}
                  </span>
                </label>
              ))}
            </div>
          )}
        </div>

        <div>
          <SectionLabel>Quick to-dos</SectionLabel>
          <div className="rounded-3xl border border-border bg-card p-5">
            <form
              className="flex gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                if (!todoText.trim()) return;
                addTodo.mutate([{ text: todoText.trim() }]);
                setTodoText("");
              }}
            >
              <Input value={todoText} onChange={(e) => setTodoText(e.target.value)} placeholder="Add a quick task" />
              <Button type="submit">Add</Button>
            </form>
            <div className="mt-4 space-y-1">
              {todos.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nothing here yet.</p>
              ) : (
                todos.map((todo) => (
                  <div key={todo.id} className="flex items-center gap-3 rounded-lg px-1 py-1.5">
                    <input
                      type="checkbox"
                      checked={todo.done}
                      onChange={() => updateTodo.mutate({ id: todo.id, patch: { done: !todo.done } })}
                      className="size-4 accent-[var(--primary)]"
                    />
                    <span className={`text-sm ${todo.done ? "text-muted-foreground line-through" : ""}`}>
                      {todo.text}
                    </span>
                    <button
                      type="button"
                      onClick={() => deleteTodo.mutate([todo.id])}
                      className="ml-auto text-xs text-muted-foreground hover:text-destructive"
                    >
                      remove
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="mt-10">
        <ExtensionCard />
      </div>
    </>
  );
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-3xl border border-border bg-card p-5">
      <div className="section-label">{label}</div>
      <div className="mt-1 font-display text-3xl font-extrabold">{value}</div>
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <div className="rounded-3xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
      {text}
    </div>
  );
}
