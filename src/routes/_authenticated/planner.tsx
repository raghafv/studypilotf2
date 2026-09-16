import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { PageTitle, SectionLabel } from "@/components/AppShell";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ExamEditDialog } from "@/components/dashboard/ExamEditDialog";
import { analyseDocuments, generateSchedule, parseAssignments } from "@/lib/ai.functions";
import { istDateLabel } from "@/lib/ist";
import {
  chaptersOf,
  subjectsOf,
  trackedExamsOf,
  useAssignments,
  useDeleteRows,
  useExams,
  useInsertRows,
  useProfile,
  useSchedule,
  useUpdateProfile,
  type Exam,
} from "@/lib/data";
import { COMP_EXAMS } from "@/data/comp-exams";

export const Route = createFileRoute("/_authenticated/planner")({
  head: () => ({
    meta: [
      { title: "AI planner — StudyPilot" },
      {
        name: "description",
        content:
          "Upload your datesheet and syllabus, review your exams and let StudyPilot build a balanced day-by-day study plan.",
      },
      { property: "og:title", content: "AI planner — StudyPilot" },
      { property: "og:description", content: "Turn your datesheet into a day-by-day study plan." },
    ],
  }),
  component: Planner,
});

function readAsDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read file"));
    reader.readAsDataURL(file);
  });
}

type UploadPreview = { id: string; name: string; dataUrl: string; kind: "image" | "pdf" };

function newLocalId() {
  return `local-${Math.random().toString(36).slice(2)}-${Date.now()}`;
}

type PlannerPrefs = {
  hoursPerDay: number;
  unavailableTimes: string;
  schoolSchedule: string;
  weakSubjects: string;
  strongSubjects: string;
  revisionPreference: string;
  mockTestPreference: string;
  questionPracticePreference: string;
  additionalInstructions: string;
};

const DEFAULT_PREFS: PlannerPrefs = {
  hoursPerDay: 4,
  unavailableTimes: "",
  schoolSchedule: "",
  weakSubjects: "",
  strongSubjects: "",
  revisionPreference: "",
  mockTestPreference: "",
  questionPracticePreference: "",
  additionalInstructions: "",
};

function prefsFromProfile(raw: unknown): PlannerPrefs {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ...DEFAULT_PREFS };
  const p = raw as Partial<PlannerPrefs>;
  return {
    hoursPerDay: typeof p.hoursPerDay === "number" ? p.hoursPerDay : DEFAULT_PREFS.hoursPerDay,
    unavailableTimes: typeof p.unavailableTimes === "string" ? p.unavailableTimes : "",
    schoolSchedule: typeof p.schoolSchedule === "string" ? p.schoolSchedule : "",
    weakSubjects: typeof p.weakSubjects === "string" ? p.weakSubjects : "",
    strongSubjects: typeof p.strongSubjects === "string" ? p.strongSubjects : "",
    revisionPreference: typeof p.revisionPreference === "string" ? p.revisionPreference : "",
    mockTestPreference: typeof p.mockTestPreference === "string" ? p.mockTestPreference : "",
    questionPracticePreference:
      typeof p.questionPracticePreference === "string" ? p.questionPracticePreference : "",
    additionalInstructions: typeof p.additionalInstructions === "string" ? p.additionalInstructions : "",
  };
}

function Planner() {
  const { data: profile } = useProfile();
  const { data: exams = [] } = useExams();
  const { data: assignments = [] } = useAssignments();
  const { data: schedule = [] } = useSchedule();

  const analyse = useServerFn(analyseDocuments);
  const parse = useServerFn(parseAssignments);
  const plan = useServerFn(generateSchedule);

  const addExams = useInsertRows("exams");
  const addAssignments = useInsertRows("assignments");
  const addSlots = useInsertRows("schedule_items");
  const clearSlots = useDeleteRows("schedule_items");
  const updateProfile = useUpdateProfile();

  const [uploads, setUploads] = useState<UploadPreview[]>([]);
  const [pasted, setPasted] = useState("");
  const [assignmentText, setAssignmentText] = useState("");
  const [priority, setPriority] = useState<"weak" | "urgent" | "balanced">("balanced");
  const [busy, setBusy] = useState<string | null>(null);
  const [openExamId, setOpenExamId] = useState<string | null>(null);
  const [confirmOverwrite, setConfirmOverwrite] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  /* Preferences: edited locally, saved to the account on a debounce (no lag per keystroke). */
  const savedPrefs = useMemo(
    () => prefsFromProfile((profile as { planner_prefs?: unknown } | null | undefined)?.planner_prefs),
    [profile],
  );
  const [prefs, setPrefsLocal] = useState<PlannerPrefs>(savedPrefs);
  const prefsTouched = useRef(false);
  useEffect(() => {
    if (!prefsTouched.current) setPrefsLocal(savedPrefs);
  }, [savedPrefs]);

  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  function setPrefs(patch: Partial<PlannerPrefs>) {
    prefsTouched.current = true;
    setPrefsLocal((prev) => {
      const next = { ...prev, ...patch };
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => {
        updateProfile.mutate({ planner_prefs: next } as never);
      }, 700);
      return next;
    });
  }
  useEffect(() => () => { if (saveTimer.current) clearTimeout(saveTimer.current); }, []);

  const confidence = (profile?.chapter_confidence ?? {}) as Record<string, number>;

  function rateChapter(key: string, level: number) {
    updateProfile.mutate({ chapter_confidence: { ...confidence, [key]: level } });
  }

  async function handleFiles(files: File[]) {
    const usable = files.filter(
      (f) => f.type.startsWith("image/") || f.type === "application/pdf" || /\.pdf$/i.test(f.name),
    );
    if (usable.length < files.length) toast.error("Only images and PDFs can be read.");
    for (const file of usable) {
      const dataUrl = await readAsDataUrl(file);
      const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
      setUploads((prev) => [
        ...prev,
        {
          id: newLocalId(),
          name: file.name || (isPdf ? "document.pdf" : "pasted-image.png"),
          dataUrl,
          kind: isPdf ? "pdf" : "image",
        },
      ]);
    }
  }

  function handlePasteEvent(e: ClipboardEvent) {
    const items = e.clipboardData?.items;
    if (!items) return;
    let found = false;
    for (const item of Array.from(items)) {
      if (item.type.startsWith("image/")) {
        const file = item.getAsFile();
        if (file) {
          found = true;
          void readAsDataUrl(file).then((dataUrl) =>
            setUploads((prev) => [
              ...prev,
              { id: newLocalId(), name: file.name || "pasted-image.png", dataUrl, kind: "image" },
            ]),
          );
        }
      }
    }
    if (found) e.preventDefault();
  }

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => handlePasteEvent(e);
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, []);

  async function runAnalyse() {
    if (!uploads.length && pasted.trim().length < 5) {
      toast.error("Add a photo or PDF of your datesheet, or paste the text.");
      return;
    }
    setBusy("analyse");
    try {
      const result = await analyse({
        data: {
          images: uploads.filter((u) => u.kind === "image").map((u) => u.dataUrl),
          files: uploads
            .filter((u) => u.kind === "pdf")
            .map((u) => ({ filename: u.name, dataUrl: u.dataUrl, mime: "application/pdf" })),
          texts: pasted.trim() ? [pasted.trim()] : [],
        },
      });
      if (!result.exams.length) {
        toast.error("Couldn't find any exams in that. Try a clearer photo.");
        return;
      }
      await addExams.mutateAsync(
        result.exams.map((exam) => ({
          name: exam.name || "Exam",
          subject: exam.subject || "General",
          exam_date: exam.date,
          exam_time: exam.time ?? "",
          duration_mins: exam.duration_mins ?? 0,
          chapters: exam.chapters ?? [],
        })),
      );
      toast.success(`Added ${result.exams.length} exam(s) — tap any name to review it`);
      setUploads([]);
      setPasted("");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Analysis failed");
    } finally {
      setBusy(null);
    }
  }

  async function addBlankExam() {
    await addExams.mutateAsync([
      {
        name: "New exam",
        subject: "General",
        exam_date: new Date().toISOString().slice(0, 10),
        exam_time: "",
        duration_mins: 0,
        chapters: [],
      },
    ]);
    toast.success("Exam added — tap it to fill in the details");
  }

  async function runAssignments() {
    if (assignmentText.trim().length < 5) return;
    setBusy("assignments");
    try {
      const result = await parse({ data: { text: assignmentText.trim() } });
      if (!result.assignments.length) {
        toast.error("No assignments found in that text.");
        return;
      }
      addAssignments.mutate(
        result.assignments.map((item) => ({
          title: item.title,
          subject: item.subject || "General",
          due_date: item.due_date,
          est_mins: item.est_mins || 60,
        })),
        { onSuccess: () => toast.success(`Added ${result.assignments.length} assignment(s)`) },
      );
      setAssignmentText("");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Parsing failed");
    } finally {
      setBusy(null);
    }
  }

  async function actuallyGeneratePlan() {
    setBusy("plan");
    try {
      const result = await plan({
        data: {
          hoursPerDay: prefs.hoursPerDay,
          startDate: new Date().toISOString().slice(0, 10),
          priority,
          confidence,
          subjects: subjectsOf(profile),
          targetExams: COMP_EXAMS.filter((e) => trackedExamsOf(profile).includes(e.id)).map(
            (e) => `${e.name} on ${e.date}`,
          ),
          exams: exams.map((exam) => ({
            name: exam.name,
            subject: exam.subject,
            date: exam.exam_date,
            time: (exam as Exam & { exam_time?: string }).exam_time ?? "",
            duration_mins: (exam as Exam & { duration_mins?: number }).duration_mins ?? 0,
            chapters: chaptersOf(exam),
          })),
          assignments: assignments
            .filter((item) => !item.done)
            .map((item) => ({
              title: item.title,
              subject: item.subject,
              due_date: item.due_date,
              est_mins: item.est_mins,
            })),
          prefs,
        },
      });
      if (!result.slots.length) {
        toast.error("The planner came back empty — try again.");
        return;
      }
      clearSlots.mutate("all", {
        onSuccess: () =>
          addSlots.mutate(
            result.slots.map((slot) => ({
              day: slot.day,
              start_time: slot.start_time,
              duration_mins: slot.duration_mins,
              subject: slot.subject,
              chapter: slot.chapter ?? "",
              notes: slot.notes ?? "",
            })),
            { onSuccess: () => toast.success(`Planned ${result.slots.length} study blocks`) },
          ),
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Planning failed");
    } finally {
      setBusy(null);
    }
  }

  async function runPlan() {
    if (!exams.length) {
      toast.error("Add at least one exam first.");
      return;
    }
    if (schedule.length) {
      setConfirmOverwrite(true);
      return;
    }
    await actuallyGeneratePlan();
  }

  const byDay = useMemo(
    () =>
      schedule.reduce<Record<string, typeof schedule>>((acc, slot) => {
        (acc[slot.day] ??= []).push(slot);
        return acc;
      }, {}),
    [schedule],
  );

  const openExam = exams.find((e) => e.id === openExamId) ?? null;

  return (
    <>
      <PageTitle
        title="AI planner"
        sub="Feed StudyPilot your datesheet and syllabus, then get a balanced plan that fits the days you actually have."
      />

      <SectionLabel>1 · Datesheet &amp; syllabus</SectionLabel>
      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          void handleFiles(Array.from(e.dataTransfer.files ?? []));
        }}
        onPaste={(e) => handlePasteEvent(e.nativeEvent)}
        className="rounded-2xl border border-border bg-card p-4 sm:p-6"
      >
        <Label htmlFor="files">Upload photos, screenshots or PDFs</Label>
        <p className="mt-1 text-xs text-muted-foreground">
          Choose files below, drag &amp; drop, or paste a screenshot with Ctrl+V.
        </p>
        <input
          id="files"
          ref={fileInputRef}
          type="file"
          accept="image/*,application/pdf,.pdf"
          multiple
          className="sr-only"
          onChange={(e) => {
            void handleFiles(Array.from(e.target.files ?? []));
            e.target.value = "";
          }}
        />
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Button type="button" variant="outline" onClick={() => fileInputRef.current?.click()}>
            Choose files
          </Button>
          <span className="text-xs text-muted-foreground">
            {uploads.length ? `${uploads.length} file(s) ready` : "PNG, JPG or PDF"}
          </span>
        </div>
        {uploads.length ? (
          <div className="mt-3 flex flex-wrap gap-2">
            {uploads.map((u) => (
              <div key={u.id} className="relative">
                {u.kind === "pdf" ? (
                  <div
                    title={u.name}
                    className="flex h-16 w-16 flex-col items-center justify-center rounded-lg border border-border bg-muted p-1 text-center"
                  >
                    <span className="text-xs font-semibold">PDF</span>
                    <span className="w-full truncate text-[9px] text-muted-foreground">{u.name}</span>
                  </div>
                ) : (
                  <img
                    src={u.dataUrl}
                    alt={u.name}
                    className="h-16 w-16 rounded-lg border border-border object-cover"
                  />
                )}
                <button
                  type="button"
                  onClick={() => setUploads((prev) => prev.filter((p) => p.id !== u.id))}
                  className="absolute -right-1.5 -top-1.5 flex size-5 items-center justify-center rounded-full bg-destructive text-[10px] text-destructive-foreground"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        ) : null}
        <Textarea
          className="mt-4"
          rows={4}
          value={pasted}
          onChange={(e) => setPasted(e.target.value)}
          placeholder="…or paste your datesheet / syllabus text here"
        />
        <Button className="mt-4 w-full sm:w-auto" onClick={runAnalyse} disabled={busy === "analyse"}>
          {busy === "analyse" ? "Reading…" : "Extract exams"}
        </Button>
      </div>

      <SectionLabel>2 · Your exams</SectionLabel>
      <div className="rounded-2xl border border-border bg-card p-4 sm:p-6">
        {exams.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No exams yet — extract from a datesheet above or add one manually.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {exams.map((exam) => (
              <li key={exam.id}>
                <button
                  type="button"
                  onClick={() => setOpenExamId(exam.id)}
                  className="flex w-full items-center justify-between gap-3 py-3 text-left transition-colors hover:text-primary"
                >
                  <span className="truncate font-medium">{exam.name}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {exam.exam_date ? istDateLabel(exam.exam_date) : "No date"} ›
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <Button type="button" variant="outline" onClick={addBlankExam} className="mt-4 w-full sm:w-auto">
          + Add exam
        </Button>
        <p className="mt-3 text-xs text-muted-foreground">
          Tap any exam to edit its date, time, syllabus by subject and (optionally) rate your confidence.
        </p>
      </div>

      {openExam ? (
        <ExamEditDialog
          exam={openExam}
          open
          onOpenChange={(v) => !v && setOpenExamId(null)}
          confidence={confidence}
          onRate={rateChapter}
        />
      ) : null}

      <SectionLabel>3 · Assignments</SectionLabel>
      <div className="rounded-2xl border border-border bg-card p-4 sm:p-6">
        <Textarea
          rows={3}
          value={assignmentText}
          onChange={(e) => setAssignmentText(e.target.value)}
          placeholder="e.g. Physics optics worksheet due Friday, English essay 1000 words by 12 April"
        />
        <Button
          className="mt-4 w-full sm:w-auto"
          variant="outline"
          onClick={runAssignments}
          disabled={busy === "assignments"}
        >
          {busy === "assignments" ? "Reading…" : "Add assignments"}
        </Button>
      </div>

      <SectionLabel>4 · Planning preferences</SectionLabel>
      <div className="rounded-2xl border border-border bg-card p-4 sm:p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="hours">Hours per day available to study</Label>
            <Input
              id="hours"
              type="number"
              min={1}
              max={16}
              value={prefs.hoursPerDay}
              onChange={(e) => setPrefs({ hoursPerDay: Number(e.target.value) || 1 })}
            />
            <p className="text-xs text-muted-foreground">
              StudyPilot splits this across 3–5 blocks a day and mixes subjects.
            </p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="priority">Priority</Label>
            <select
              id="priority"
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              value={priority}
              onChange={(e) => setPriority(e.target.value as typeof priority)}
            >
              <option value="balanced">Balanced</option>
              <option value="weak">Weakest chapters first</option>
              <option value="urgent">Nearest deadlines first</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="unavailable">Unavailable times</Label>
            <Input
              id="unavailable"
              value={prefs.unavailableTimes}
              onChange={(e) => setPrefs({ unavailableTimes: e.target.value })}
              placeholder="e.g. 9pm–11pm daily, Sunday mornings"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="school">School / coaching schedule</Label>
            <Input
              id="school"
              value={prefs.schoolSchedule}
              onChange={(e) => setPrefs({ schoolSchedule: e.target.value })}
              placeholder="e.g. School 8am–2pm weekdays, coaching Mon/Wed/Fri 5–7pm"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="weak">Weak subjects</Label>
            <Input
              id="weak"
              value={prefs.weakSubjects}
              onChange={(e) => setPrefs({ weakSubjects: e.target.value })}
              placeholder="e.g. Physics, Organic Chemistry"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="strong">Strong subjects</Label>
            <Input
              id="strong"
              value={prefs.strongSubjects}
              onChange={(e) => setPrefs({ strongSubjects: e.target.value })}
              placeholder="e.g. Maths, English"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="revision">Revision preference</Label>
            <Input
              id="revision"
              value={prefs.revisionPreference}
              onChange={(e) => setPrefs({ revisionPreference: e.target.value })}
              placeholder="e.g. Revise every Sunday, spaced revision"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="mock">Mock-test preference</Label>
            <Input
              id="mock"
              value={prefs.mockTestPreference}
              onChange={(e) => setPrefs({ mockTestPreference: e.target.value })}
              placeholder="e.g. Full JEE mock every Saturday morning"
            />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="practice">Question-practice preference</Label>
            <Input
              id="practice"
              value={prefs.questionPracticePreference}
              onChange={(e) => setPrefs({ questionPracticePreference: e.target.value })}
              placeholder="e.g. 30 mins of numericals daily after each Physics session"
            />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="additional">Additional instructions</Label>
            <Textarea
              id="additional"
              rows={6}
              value={prefs.additionalInstructions}
              onChange={(e) => setPrefs({ additionalInstructions: e.target.value })}
              placeholder={`e.g.\nPhysics is my weakest subject.\nDon't schedule after 11 PM.\nI have coaching Monday/Wednesday/Friday.`}
            />
          </div>
        </div>
      </div>

      <SectionLabel>5 · Generate the plan</SectionLabel>
      <div className="rounded-2xl border border-border bg-card p-4 sm:p-6">
        <Button onClick={runPlan} disabled={busy === "plan"} className="w-full sm:w-auto">
          {busy === "plan" ? "Planning…" : "Generate schedule"}
        </Button>
      </div>

      <AlertDialog open={confirmOverwrite} onOpenChange={setConfirmOverwrite}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Replace your existing schedule?</AlertDialogTitle>
            <AlertDialogDescription>
              You already have a saved study schedule. Generating a new one will replace it entirely, including any
              manual edits you've made. This can't be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setConfirmOverwrite(false);
                void actuallyGeneratePlan();
              }}
            >
              Replace
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {Object.keys(byDay).length ? (
        <>
          <SectionLabel>Your schedule</SectionLabel>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {Object.entries(byDay).map(([day, slots]) => (
              <div key={day} className="rounded-2xl border border-border bg-card p-5">
                <div className="font-display text-sm font-bold">{istDateLabel(day)}</div>
                <div className="mt-3 space-y-2">
                  {slots.map((slot) => (
                    <div key={slot.id} className="text-sm">
                      <span className="font-mono text-xs text-muted-foreground">
                        {slot.start_time.slice(0, 5)}
                      </span>{" "}
                      <span className="font-medium">{slot.subject}</span>
                      {slot.chapter ? <span className="text-muted-foreground"> · {slot.chapter}</span> : null}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </>
      ) : null}
    </>
  );
}
