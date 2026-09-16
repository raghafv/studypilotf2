/**
 * "I left the timer running all night" repair kit.
 *
 * Two ways out: delete a specific session logged today, or subtract a flat
 * amount of time from a subject (written as a negative correction row so the
 * original history stays intact).
 */
import { useMemo, useState } from "react";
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
  studySettingsOf,
  subjectsOf,
  useDeleteStudySession,
  useLogStudySession,
  useProfile,
  useStudySessions,
} from "@/lib/data";
import { humanDuration, studyDay } from "@/lib/ist";

export function TimeCorrection() {
  const { data: profile } = useProfile();
  const { data: sessions } = useStudySessions();
  const removeSession = useDeleteStudySession();
  const log = useLogStudySession();
  const settings = studySettingsOf(profile);
  const today = studyDay(Date.now(), settings.dailyResetTime);

  const [open, setOpen] = useState(false);
  const [subject, setSubject] = useState("");
  const [mins, setMins] = useState("30");

  const subjects = subjectsOf(profile);
  const todays = useMemo(
    () => (sessions ?? []).filter((s) => s.day === today),
    [sessions, today],
  );

  const chosen = subject || todays[0]?.subject || subjects[0] || "";

  const subtract = () => {
    const minutes = Number(mins);
    if (!chosen) {
      toast.error("Pick a subject first");
      return;
    }
    if (!Number.isFinite(minutes) || minutes <= 0) {
      toast.error("Enter how many minutes to remove");
      return;
    }
    const seconds = Math.round(minutes * 60);
    log.mutate(
      [
        {
          subject: chosen,
          mode: "correction",
          seconds: -seconds,
          day: today,
          started_at: new Date().toISOString(),
          ended_at: new Date().toISOString(),
        },
      ],
      {
        onSuccess: () => {
          toast.success(`${humanDuration(seconds)} removed from ${chosen}`);
          setOpen(false);
        },
        onError: () => toast.error("Could not apply that correction"),
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          Fix today&apos;s study time
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Fix today&apos;s study time</DialogTitle>
          <DialogDescription>
            Delete a session that was logged by mistake, or remove a chunk of time from a subject.
          </DialogDescription>
        </DialogHeader>

        <div>
          <div className="section-label mb-2">Sessions logged today</div>
          {todays.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nothing logged today yet.</p>
          ) : (
            <ul className="max-h-56 space-y-2 overflow-y-auto">
              {todays.map((s) => (
                <li
                  key={s.id}
                  className="flex items-center gap-3 rounded-xl border border-border px-3 py-2 text-sm"
                >
                  <span className="font-medium">{s.subject}</span>
                  <span className="text-muted-foreground">
                    {s.seconds < 0 ? "−" : ""}
                    {humanDuration(Math.abs(s.seconds))}
                  </span>
                  <span className="text-xs text-subtle">{s.mode}</span>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="ml-auto"
                    disabled={removeSession.isPending}
                    onClick={() =>
                      removeSession.mutate(s.id, {
                        onSuccess: () => toast.success("Session deleted"),
                        onError: () => toast.error("Could not delete that session"),
                      })
                    }
                  >
                    Delete
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="mt-2">
          <div className="section-label mb-2">Or remove an amount</div>
          <div className="flex flex-wrap gap-2">
            <select
              className="h-10 flex-1 rounded-lg border border-border bg-background px-3 text-sm"
              value={chosen}
              onChange={(e) => setSubject(e.target.value)}
            >
              {Array.from(new Set([...subjects, ...todays.map((s) => s.subject)])).map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
            <Input
              className="w-28"
              type="number"
              min={1}
              value={mins}
              onChange={(e) => setMins(e.target.value)}
              aria-label="Minutes to remove"
            />
            <Button onClick={subtract} disabled={log.isPending}>
              Remove
            </Button>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Corrections are stored as negative time, so your totals update everywhere.
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
