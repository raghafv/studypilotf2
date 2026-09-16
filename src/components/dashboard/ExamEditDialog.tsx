import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { chaptersOf, useDeleteRows, useUpdateRow, type Exam } from "@/lib/data";
import { istDateLabel } from "@/lib/ist";

/** "Physics, Chemistry & Maths" -> ["Physics", "Chemistry", "Maths"] */
export function subjectsOfExam(subject: string): string[] {
  return subject
    .split(/[,/&+]|\band\b/i)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Chapters are stored flat; multi-subject exams prefix them with "Subject: ". */
export function groupedSyllabus(exam: Pick<Exam, "subject" | "chapters">) {
  const subjects = subjectsOfExam(exam.subject);
  const chapters = chaptersOf(exam);
  if (subjects.length <= 1) return [{ subject: subjects[0] ?? exam.subject, chapters }];
  const groups = subjects.map((s) => ({ subject: s, chapters: [] as string[] }));
  const other: string[] = [];
  for (const c of chapters) {
    const idx = c.indexOf(":");
    const head = idx > -1 ? c.slice(0, idx).trim().toLowerCase() : "";
    const group = groups.find((g) => g.subject.toLowerCase() === head);
    if (group) group.chapters.push(c.slice(idx + 1).trim());
    else other.push(c);
  }
  if (other.length) groups[0]!.chapters.push(...other);
  return groups;
}

export function ExamEditDialog({
  exam,
  open,
  onOpenChange,
  confidence,
  onRate,
}: {
  exam: Exam;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  /** Optional chapter-confidence map keyed by `Subject::Chapter`. */
  confidence?: Record<string, number>;
  onRate?: (key: string, level: number) => void;
}) {
  const updateExam = useUpdateRow("exams");
  const deleteExam = useDeleteRows("exams");

  const [name, setName] = useState(exam.name);
  const [subject, setSubject] = useState(exam.subject);
  const [date, setDate] = useState(exam.exam_date);
  const [time, setTime] = useState(exam.exam_time ?? "");
  const [duration, setDuration] = useState(String(exam.duration_mins ?? 0));
  const [syllabus, setSyllabus] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    setName(exam.name);
    setSubject(exam.subject);
    setDate(exam.exam_date);
    setTime(exam.exam_time ?? "");
    setDuration(String(exam.duration_mins ?? 0));
    const initial: Record<string, string> = {};
    for (const g of groupedSyllabus(exam)) initial[g.subject] = g.chapters.join("\n");
    setSyllabus(initial);
  }, [open, exam]);

  const subjectList = useMemo(() => subjectsOfExam(subject), [subject]);
  const multi = subjectList.length > 1;
  const groups = multi ? subjectList : [subjectList[0] ?? subject];

  async function save() {
    if (!date) {
      toast.error("An exam needs a date.");
      return;
    }
    const chapters: string[] = [];
    for (const g of groups) {
      const lines = (syllabus[g] ?? "")
        .split("\n")
        .map((l) => l.replace(/^[-•*]\s*/, "").trim())
        .filter(Boolean);
      for (const l of lines) chapters.push(multi ? `${g}: ${l}` : l);
    }
    try {
      await updateExam.mutateAsync({
        id: exam.id,
        patch: {
          name: name.trim() || "Exam",
          subject: subject.trim() || "Other",
          exam_date: date,
          exam_time: time.trim(),
          duration_mins: Number(duration) || 0,
          chapters,
        },
      });
      toast.success("Exam updated.");
      onOpenChange(false);
    } catch {
      toast.error("Could not save that exam.");
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit exam</DialogTitle>
          <DialogDescription>
            {date ? istDateLabel(date) : "Set the date, time and syllabus."}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label>Exam name</Label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Physics Unit Test 2"
            />
          </div>

          <div className="space-y-2">
            <Label>Subject(s)</Label>
            <Input
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Physics, Chemistry, Maths"
            />
            <p className="text-xs text-muted-foreground">
              Separate multiple subjects with commas to get a syllabus box for each.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-2">
              <Label>Date</Label>
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Start time</Label>
              <Input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Duration (min)</Label>
              <Input
                type="number"
                min={0}
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-3">
            <Label>{multi ? "Syllabus by subject" : "Syllabus"}</Label>
            {groups.map((g) => (
              <div key={g} className="space-y-1.5">
                {multi ? <div className="section-label">{g}</div> : null}
                <Textarea
                  rows={multi ? 4 : 6}
                  value={syllabus[g] ?? ""}
                  onChange={(e) => setSyllabus((prev) => ({ ...prev, [g]: e.target.value }))}
                  placeholder={"One chapter per line\nElectrostatics\nCurrent Electricity"}
                />
              </div>
            ))}
          </div>

          {onRate ? (
            <details className="rounded-xl border border-border p-3">
              <summary className="cursor-pointer text-sm font-medium">
                Confidence per chapter <span className="text-muted-foreground">(optional)</span>
              </summary>
              <div className="mt-3 space-y-2">
                {groupedSyllabus(exam).flatMap((g) =>
                  g.chapters.map((chapter) => {
                    const key = `${g.subject}::${chapter}`;
                    return (
                      <div key={key} className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm">
                          {multi ? <span className="text-muted-foreground">{g.subject} · </span> : null}
                          {chapter}
                        </span>
                        <div className="flex gap-1.5">
                          {[1, 2, 3, 4, 5].map((level) => (
                            <button
                              key={level}
                              type="button"
                              onClick={() => onRate(key, level)}
                              className={`size-7 rounded-md border text-xs transition-colors ${
                                (confidence?.[key] ?? 0) >= level
                                  ? "border-transparent bg-primary text-primary-foreground"
                                  : "border-border text-muted-foreground hover:text-foreground"
                              }`}
                            >
                              {level}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  }),
                )}
                {groupedSyllabus(exam).every((g) => !g.chapters.length) ? (
                  <p className="text-sm text-muted-foreground">Save some syllabus chapters first.</p>
                ) : null}
              </div>
            </details>
          ) : null}
        </div>

        <DialogFooter className="gap-2 sm:justify-between">
          <Button
            variant="ghost"
            className="text-destructive"
            onClick={async () => {
              await deleteExam.mutateAsync([exam.id]);
              toast.success("Exam removed.");
              onOpenChange(false);
            }}
          >
            Delete
          </Button>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button onClick={save} disabled={updateExam.isPending}>
              Save exam
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
