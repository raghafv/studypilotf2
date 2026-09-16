import { useEffect, useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { solveMathImage, type SolvedMathProblem } from "@/lib/ai.functions";
import { studySettingsOf, subjectsOf, useLogStudySession, useProfile } from "@/lib/data";
import { splitStudyInterval } from "@/lib/ist";

type Question = { n: number; seconds: number; subject: string; done: boolean };

function clock(total: number) {
  const s = Math.max(0, Math.floor(total));
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

function mmss(total: number) {
  const s = Math.max(0, Math.round(total));
  return `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, "0")}s`;
}

const STORAGE_KEY = "zenith.homework.session";

export default function HomeworkPanel() {
  const { data: profile } = useProfile();
  const subjects = subjectsOf(profile);
  const logSession = useLogStudySession();
  const settings = studySettingsOf(profile);

  const [subject, setSubject] = useState("");
  const [questions, setQuestions] = useState<Question[]>([]);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [tick, setTick] = useState(0);

  const [solving, setSolving] = useState(false);
  const [solved, setSolved] = useState<SolvedMathProblem | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  /* restore an in-progress set so navigating away doesn't lose it */
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as {
        subject: string;
        questions: Question[];
        startedAt: number | null;
      };
      setSubject(parsed.subject ?? "");
      setQuestions(parsed.questions ?? []);
      setStartedAt(parsed.startedAt ?? null);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ subject, questions, startedAt }));
  }, [subject, questions, startedAt]);

  useEffect(() => {
    if (!startedAt) return;
    const id = window.setInterval(() => setTick((n) => n + 1), 250);
    return () => window.clearInterval(id);
  }, [startedAt]);
  void tick;

  useEffect(() => {
    if (!subject && subjects[0]) setSubject(subjects[0]);
  }, [subjects, subject]);

  const current = startedAt ? (Date.now() - startedAt) / 1000 : 0;
  const totalLogged = questions.reduce((sum, q) => sum + q.seconds, 0);
  const average = questions.length ? totalLogged / questions.length : 0;
  const slowest = useMemo(
    () =>
      questions.reduce<Question | null>(
        (best, q) => (!best || q.seconds > best.seconds ? q : best),
        null,
      ),
    [questions],
  );
  const fastest = useMemo(
    () =>
      questions.reduce<Question | null>(
        (best, q) => (!best || q.seconds < best.seconds ? q : best),
        null,
      ),
    [questions],
  );

  function completeQuestion(done: boolean) {
    if (!startedAt) return;
    const seconds = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
    setQuestions((qs) => [...qs, { n: qs.length + 1, seconds, subject: subject || "Homework", done }]);
    setStartedAt(Date.now());
  }

  async function finish() {
    let all = questions;
    if (startedAt) {
      const seconds = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
      all = [...questions, { n: questions.length + 1, seconds, subject: subject || "Homework", done: true }];
    }
    const total = all.reduce((sum, q) => sum + q.seconds, 0);
    if (!total) return;
    try {
      const endedAt = Date.now();
      const startedAtMs = endedAt - total * 1000;
      await logSession.mutateAsync(splitStudyInterval(startedAtMs, endedAt, settings.dailyResetTime).map((chunk) => ({
        subject: subject || "Homework",
        mode: "homework",
        seconds: chunk.seconds,
        day: chunk.day,
        ended_at: new Date(chunk.endedAt).toISOString(),
        started_at: new Date(chunk.startedAt).toISOString(),
      })));
      toast.success(
        `Saved ${all.length} question${all.length === 1 ? "" : "s"} · ${mmss(total / all.length)} average.`,
      );
    } catch {
      toast.error("Couldn't save that set.");
    }
    setQuestions([]);
    setStartedAt(null);
  }

  function discard() {
    setQuestions([]);
    setStartedAt(null);
  }

  async function handleImage(file: File | undefined) {
    if (!file) return;
    setSolving(true);
    setSolved(null);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error("Could not read that image"));
        reader.readAsDataURL(file);
      });
      const out = await solveMathImageCall({
        image: dataUrl,
        note: subject ? `Subject: ${subject}` : "",
      });
      if (!out.answer) {
        toast.error("Couldn't read a question in that photo.");
        return;
      }
      setSolved(out);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not solve that photo.");
    } finally {
      setSolving(false);
    }
  }

  const solve = useServerFn(solveMathImage);
  async function solveMathImageCall(input: { image: string; note: string }) {
    return solve({ data: input });
  }

  return (
    <div className="space-y-8">
      <div className="panel space-y-6 p-6 sm:p-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1.5">
            <span className="section-label">Homework set</span>
            <div className="flex flex-wrap gap-2">
              {subjects.length ? (
                subjects.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSubject(s)}
                    className={`rounded-full px-3.5 py-1.5 text-sm transition-colors ${
                      subject === s
                        ? "bg-primary text-primary-foreground"
                        : "border border-border text-muted-foreground hover:bg-accent hover:text-foreground"
                    }`}
                  >
                    {s}
                  </button>
                ))
              ) : (
                <Input
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Subject"
                  className="max-w-48"
                />
              )}
            </div>
          </div>
          <div className="text-left sm:text-right">
            <div className="section-label">Question {questions.length + 1}</div>
            <div className="font-mono text-4xl tabular-nums sm:text-5xl">{clock(current)}</div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {startedAt ? (
            <>
               <Button onClick={() => completeQuestion(true)}>Next question</Button>
               <Button variant="outline" onClick={() => completeQuestion(false)}>Question not done</Button>
              <Button variant="outline" onClick={finish}>
                Finish &amp; save
              </Button>
            </>
          ) : (
            <Button onClick={() => setStartedAt(Date.now())}>
              {questions.length ? "Start next question" : "Start question 1"}
            </Button>
          )}
          {questions.length ? (
            <>
              {!startedAt ? (
                <Button variant="outline" onClick={finish}>
                  Finish &amp; save
                </Button>
              ) : null}
              <Button variant="ghost" onClick={discard}>
                Discard set
              </Button>
            </>
          ) : null}
        </div>

        <div className="grid gap-4 sm:grid-cols-4">
           <Stat label="Questions done" value={String(questions.filter((q) => q.done).length)} />
          <Stat label="Average per question" value={questions.length ? mmss(average) : "—"} />
          <Stat label="Fastest" value={fastest ? mmss(fastest.seconds) : "—"} />
          <Stat label="Slowest" value={slowest ? mmss(slowest.seconds) : "—"} />
        </div>
      </div>

      {questions.length ? (
        <div className="panel p-5 sm:p-6">
          <h2 className="section-label mb-4">This set</h2>
          <div className="space-y-2">
            {questions.map((q) => {
              const width = slowest ? Math.max(6, (q.seconds / slowest.seconds) * 100) : 100;
              return (
                <div key={q.n}>
                  <div className="flex items-baseline justify-between text-sm">
                     <span>Q{q.n}{q.done ? "" : " · not done"}</span>
                    <span className="tabular-nums text-muted-foreground">{mmss(q.seconds)}</span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
                    <div
                      className={`h-full rounded-full ${q.seconds > average ? "bg-destructive" : "bg-primary"}`}
                      style={{ width: `${width}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      <div className="panel space-y-4 p-5 sm:p-6">
        <div>
          <h2 className="font-display text-lg font-semibold tracking-tight">
            Stuck on a question?
          </h2>
          <p className="text-sm text-muted-foreground">
            Snap the question and StudyPilot will work through it — the timer keeps running.
          </p>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            void handleImage(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <Button variant="outline" disabled={solving} onClick={() => fileRef.current?.click()}>
          {solving ? "Reading the question…" : "Upload a photo"}
        </Button>
        {solved ? (
          <div className="rounded-2xl bg-muted/50 p-4 text-sm">
            {solved.problem ? <p className="font-medium">{solved.problem}</p> : null}
            <p className="mt-2">
              <span className="section-label">Answer</span>{" "}
              <span className="font-mono text-base">{solved.answer}</span>
            </p>
            {solved.steps?.length ? (
              <ol className="mt-3 list-decimal space-y-1 pl-5 text-muted-foreground">
                {solved.steps.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ol>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-muted/50 p-4">
      <div className="section-label">{label}</div>
      <div className="mt-1 font-display text-xl font-semibold tabular-nums">{value}</div>
    </div>
  );
}
