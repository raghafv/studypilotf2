import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { BREAK_PRESETS, BUILD_PRESETS, type HabitPreset } from "@/data/habit-presets";
import { HabitLogger } from "@/components/habits/HabitLogger";
import {
  type Habit,
  type HabitLog,
  useDeleteRows,
  useHabitLogs,
  useHabits,
  useInsertRows,
  useSetHabitLog,
  useUpdateRow,
} from "@/lib/data";
import { istDateLabel, istLastDays, istToday } from "@/lib/ist";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const COLORS = ["#7c9cff", "#ff9b7c", "#7cffb0", "#ffe07c", "#e07cff", "#7cf1ff", "#ff7c9d"];

function weekdayOf(day: string): number {
  return new Date(`${day}T00:00:00Z`).getUTCDay();
}

function isDueOn(habit: Habit, day: string): boolean {
  if (habit.archived) return false;
  if (habit.start_date && day < habit.start_date) return false;
  if (habit.end_date && day > habit.end_date) return false;
  if (habit.frequency === "daily") return true;
  const days = Array.isArray(habit.days) ? (habit.days as number[]) : [];
  if (!days.length) return true;
  return days.includes(weekdayOf(day));
}

/** Whether a log counts as a "success" for streak/completion purposes. Never punitive — just yes/no. */
function isSuccess(habit: Habit, log: HabitLog | undefined): boolean {
  if (!log) return false;
  if (habit.mode === "build") {
    if (habit.tracking_type === "complete") return log.done;
    return log.value >= (habit.target || 1);
  }
  // break habits
  if (habit.break_mode === "avoid") return log.done;
  // maximum / count: staying at or under the target is the win
  return log.value <= (habit.target ?? 0) || log.done;
}

function logsByDay(logs: HabitLog[]): Map<string, HabitLog> {
  const m = new Map<string, HabitLog>();
  for (const l of logs) m.set(l.day, l);
  return m;
}

function computeStreaks(habit: Habit, logMap: Map<string, HabitLog>) {
  const today = istToday();
  let current = 0;
  const days: string[] = [];
  let d = today;
  for (let i = 0; i < 3650; i++) {
    days.push(d);
    const prev = new Date(`${d}T00:00:00Z`);
    prev.setUTCDate(prev.getUTCDate() - 1);
    d = prev.toISOString().slice(0, 10);
    if (habit.start_date && d < habit.start_date) break;
  }
  current = 0;
  for (let i = 0; i < days.length; i++) {
    const day = days[i];
    if (day === undefined) break;
    if (!isDueOn(habit, day)) continue;
    const ok = isSuccess(habit, logMap.get(day));
    if (ok) {
      current++;
      continue;
    }
    if (day === today) continue; // today still open
    break;
  }
  let best = 0;
  let run = 0;
  for (let i = days.length - 1; i >= 0; i--) {
    const day = days[i];
    if (day === undefined) continue;
    if (!isDueOn(habit, day)) continue;
    if (isSuccess(habit, logMap.get(day))) {
      run++;
      best = Math.max(best, run);
    } else {
      run = 0;
    }
  }
  return { current, best };
}

function completionPct(habit: Habit, logMap: Map<string, HabitLog>, days: string[]): number {
  const due = days.filter((d) => isDueOn(habit, d));
  if (!due.length) return 0;
  const hits = due.filter((d) => isSuccess(habit, logMap.get(d))).length;
  return Math.round((hits / due.length) * 100);
}

export default function HabitsPanel() {
  const { data: habits = [] } = useHabits();
  const { data: logs = [] } = useHabitLogs();
  const [addOpen, setAddOpen] = useState(false);
  const [editing, setEditing] = useState<Habit | null>(null);
  const [creating, setCreating] = useState(false);

  const today = istToday();
  const last30 = useMemo(() => istLastDays(30), []);
  const last7 = useMemo(() => istLastDays(7), []);

  const logsByHabit = useMemo(() => {
    const m = new Map<string, HabitLog[]>();
    for (const l of logs) {
      const arr = m.get(l.habit_id) ?? [];
      arr.push(l);
      m.set(l.habit_id, arr);
    }
    return m;
  }, [logs]);

  const active = habits.filter((h) => !h.archived);
  const dueToday = active
    .filter((h) => isDueOn(h, today))
    .sort((a, b) => a.sort_order - b.sort_order);
  const archived = habits.filter((h) => h.archived);

  const weekStats = useMemo(() => {
    let due = 0;
    let hit = 0;
    for (const h of active) {
      const map = logsByDay(logsByHabit.get(h.id) ?? []);
      for (const d of last7) {
        if (!isDueOn(h, d)) continue;
        due++;
        if (isSuccess(h, map.get(d))) hit++;
      }
    }
    return due ? Math.round((hit / due) * 100) : 0;
  }, [active, logsByHabit, last7]);

  const monthStats = useMemo(() => {
    let due = 0;
    let hit = 0;
    for (const h of active) {
      const map = logsByDay(logsByHabit.get(h.id) ?? []);
      for (const d of last30) {
        if (!isDueOn(h, d)) continue;
        due++;
        if (isSuccess(h, map.get(d))) hit++;
      }
    }
    return due ? Math.round((hit / due) * 100) : 0;
  }, [active, logsByHabit, last30]);

  return (
    <div className="space-y-10">
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <StatBox label="Due today" value={String(dueToday.length)} />
        <StatBox label="This week" value={`${weekStats}%`} />
        <StatBox label="Last 30 days" value={`${monthStats}%`} />
        <StatBox label="Total habits" value={String(active.length)} />
      </div>

      <div className="flex items-center justify-between gap-3">
        <h2 className="section-label">Today</h2>
        <Dialog open={addOpen} onOpenChange={setAddOpen}>
          <DialogTrigger asChild>
            <Button size="sm">Add habits</Button>
          </DialogTrigger>
          <AddHabitsDialog
            existingCount={habits.length}
            onClose={() => setAddOpen(false)}
            onCreateCustom={() => {
              setAddOpen(false);
              setCreating(true);
            }}
          />
        </Dialog>
      </div>

      {dueToday.length === 0 ? (
        <div className="panel p-8 text-center text-sm text-muted-foreground">
          Nothing due today. Add a habit to get started.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {dueToday.map((h) => (
            <HabitCard
              key={h.id}
              habit={h}
              logs={logsByHabit.get(h.id) ?? []}
              days={last30}
              onOpen={() => setEditing(h)}
            />
          ))}
        </div>
      )}

      {archived.length > 0 && (
        <div className="space-y-3">
          <h2 className="section-label">Archived</h2>
          <div className="flex flex-wrap gap-2">
            {archived.map((h) => (
              <button
                key={h.id}
                onClick={() => setEditing(h)}
                className="rounded-full border border-border-strong px-4 py-2 text-sm text-muted-foreground transition hover:bg-accent"
              >
                {h.icon} {h.name}
              </button>
            ))}
          </div>
        </div>
      )}

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        {editing && <EditHabitDialog habit={editing} onClose={() => setEditing(null)} />}
      </Dialog>

      <Dialog open={creating} onOpenChange={setCreating}>
        {creating && <CustomHabitDialog onClose={() => setCreating(false)} />}
      </Dialog>
    </div>
  );
}

function StatBox({ label, value }: { label: string; value: string }) {
  return (
    <div className="panel p-5">
      <div className="section-label mb-2">{label}</div>
      <div className="font-display text-2xl font-semibold">{value}</div>
    </div>
  );
}

function HabitCard({
  habit,
  logs,
  days,
  onOpen,
}: {
  habit: Habit;
  logs: HabitLog[];
  days: string[];
  onOpen: () => void;
}) {
  const setLog = useSetHabitLog();
  const today = istToday();
  const map = useMemo(() => logsByDay(logs), [logs]);
  const todayLog = map.get(today);
  const { current, best } = useMemo(() => computeStreaks(habit, map), [habit, map]);
  const pct = useMemo(() => completionPct(habit, map, days), [habit, map, days]);
  const recent = days.slice(-14);

  async function log(value: number, done: boolean) {
    try {
      await setLog.mutateAsync({ habit_id: habit.id, day: today, value, done });
    } catch {
      toast.error("Couldn't save that, try again.");
    }
  }

  const done = todayLog ? isSuccess(habit, todayLog) : false;

  function handleLog(value: number, doneFlag: boolean) {
    const v = Math.max(0, Math.round(value * 100) / 100);
    void log(v, doneFlag);
  }

  return (
    <div className="panel flex flex-col gap-4 p-5">
      <div className="flex items-start justify-between gap-3">
        <button onClick={onOpen} className="flex min-w-0 items-center gap-3 text-left">
          <span className="text-2xl leading-none">{habit.icon || "✨"}</span>
          <span className="min-w-0">
            <span className="block truncate font-medium">{habit.name}</span>
            <span className="block truncate text-xs text-muted-foreground">
              {habit.category} · {habit.mode === "break" ? "Break" : "Build"}
            </span>
          </span>
        </button>
        <Badge variant={done ? "default" : "outline"} className="shrink-0">
          {done ? "Done" : "Open"}
        </Badge>
      </div>

      <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
        <span>🔥 {current}d streak</span>
        <span>Best {best}d</span>
        <span>{pct}% last 30d</span>
      </div>

      <div className="flex gap-1">
        {recent.map((d) => {
          const l = map.get(d);
          const due = isDueOn(habit, d);
          const ok = due && isSuccess(habit, l);
          return (
            <span
              key={d}
              title={istDateLabel(d)}
              className={`h-2.5 w-2.5 flex-1 rounded-full ${
                !due ? "bg-transparent" : ok ? "bg-primary" : "bg-secondary"
              }`}
            />
          );
        })}
      </div>

      <HabitLogger habit={habit} todayLog={todayLog} onLog={handleLog} />
    </div>
  );
}

function AddHabitsDialog({
  existingCount,
  onClose,
  onCreateCustom,
}: {
  existingCount: number;
  onClose: () => void;
  onCreateCustom: () => void;
}) {
  const [tab, setTab] = useState<"build" | "break">("build");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const insertHabits = useInsertRows("habits");

  const list = (tab === "build" ? BUILD_PRESETS : BREAK_PRESETS).filter((p) =>
    p.name.toLowerCase().includes(search.toLowerCase()),
  );

  function toggle(name: string) {
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  }

  async function addSelected() {
    const presets = [...BUILD_PRESETS, ...BREAK_PRESETS].filter((p) => selected.has(p.name));
    if (!presets.length) return;
    const rows = presets.map((p: HabitPreset, i: number) => ({
      name: p.name,
      description: p.description,
      icon: p.icon,
      color: COLORS[i % COLORS.length],
      category: p.category,
      mode: p.mode,
      tracking_type: p.tracking_type,
      target: p.target,
      unit: p.unit,
      frequency: p.frequency,
      break_mode: p.break_mode ?? "avoid",
      days: [],
      sort_order: existingCount + i,
    }));
    try {
      await insertHabits.mutateAsync(rows);
      toast.success(`Added ${rows.length} habit${rows.length > 1 ? "s" : ""}.`);
      onClose();
    } catch {
      toast.error("Couldn't add those habits.");
    }
  }

  return (
    <DialogContent className="max-h-[85vh] max-w-xl overflow-y-auto">
      <DialogHeader>
        <DialogTitle>Add habits</DialogTitle>
        <DialogDescription>Pick as many as you like, or create your own.</DialogDescription>
      </DialogHeader>

      <div className="flex gap-2">
        <Button
          size="sm"
          variant={tab === "build" ? "default" : "outline"}
          onClick={() => setTab("build")}
        >
          Build
        </Button>
        <Button
          size="sm"
          variant={tab === "break" ? "default" : "outline"}
          onClick={() => setTab("break")}
        >
          Break
        </Button>
        <Button size="sm" variant="ghost" className="ml-auto" onClick={onCreateCustom}>
          Create custom
        </Button>
      </div>

      <Input
        placeholder="Search habits…"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />

      <div className="grid max-h-80 grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2">
        {list.map((p) => {
          const on = selected.has(p.name);
          return (
            <button
              key={p.name}
              onClick={() => toggle(p.name)}
              className={`flex items-start gap-3 rounded-xl border p-3 text-left transition ${
                on ? "border-primary bg-accent" : "border-border-strong hover:bg-accent"
              }`}
            >
              <span className="text-xl">{p.icon}</span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{p.name}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {p.description}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      <DialogFooter>
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button onClick={addSelected} disabled={!selected.size}>
          Add {selected.size || ""} habit{selected.size === 1 ? "" : "s"}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}

type FormState = {
  name: string;
  description: string;
  icon: string;
  color: string;
  category: string;
  goal: string;
  target: string;
  unit: string;
  tracking_type: string;
  mode: string;
  break_mode: string;
  frequency: string;
  days: number[];
  start_date: string;
  end_date: string;
  reminder_time: string;
};

function defaultForm(habit?: Habit): FormState {
  return {
    name: habit?.name ?? "",
    description: habit?.description ?? "",
    icon: habit?.icon ?? "✨",
    color: habit?.color || COLORS[0] || "#7c9cff",
    category: habit?.category ?? "General",
    goal: habit?.goal ?? "",
    target: String(habit?.target ?? 1),
    unit: habit?.unit ?? "",
    tracking_type: habit?.tracking_type ?? "complete",
    mode: habit?.mode ?? "build",
    break_mode: habit?.break_mode ?? "avoid",
    frequency: habit?.frequency ?? "daily",
    days: Array.isArray(habit?.days) ? (habit?.days as number[]) : [],
    start_date: habit?.start_date ?? istToday(),
    end_date: habit?.end_date ?? "",
    reminder_time: habit?.reminder_time ?? "",
  };
}

function HabitForm({ form, setForm }: { form: FormState; setForm: (f: FormState) => void }) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-[4.5rem_1fr] gap-3">
        <div>
          <Label>Icon</Label>
          <Input
            value={form.icon}
            onChange={(e) => setForm({ ...form, icon: e.target.value })}
            maxLength={4}
          />
        </div>
        <div>
          <Label>Name</Label>
          <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </div>
      </div>

      <div>
        <Label>Description</Label>
        <Textarea
          value={form.description}
          onChange={(e) => setForm({ ...form, description: e.target.value })}
          rows={2}
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label>Mode</Label>
          <Select value={form.mode} onValueChange={(v) => setForm({ ...form, mode: v })}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="build">Build</SelectItem>
              <SelectItem value="break">Break</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>Category</Label>
          <Input
            value={form.category}
            onChange={(e) => setForm({ ...form, category: e.target.value })}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label>Tracking</Label>
          <Select
            value={form.tracking_type}
            onValueChange={(v) => setForm({ ...form, tracking_type: v })}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="complete">Complete</SelectItem>
              <SelectItem value="count">Count</SelectItem>
              <SelectItem value="duration">Duration</SelectItem>
              <SelectItem value="amount">Amount</SelectItem>
              <SelectItem value="maximum">Maximum</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {form.mode === "break" && (
          <div>
            <Label>Break style</Label>
            <Select
              value={form.break_mode}
              onValueChange={(v) => setForm({ ...form, break_mode: v })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="avoid">Avoid entirely</SelectItem>
                <SelectItem value="maximum">Stay under a limit</SelectItem>
                <SelectItem value="count">Just count occurrences</SelectItem>
              </SelectContent>
            </Select>
          </div>
        )}
      </div>

      {form.tracking_type !== "complete" && (
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>Target</Label>
            <Input
              type="number"
              value={form.target}
              onChange={(e) => setForm({ ...form, target: e.target.value })}
            />
          </div>
          <div>
            <Label>Unit</Label>
            <Input
              value={form.unit}
              onChange={(e) => setForm({ ...form, unit: e.target.value })}
              placeholder="min, glasses…"
            />
          </div>
        </div>
      )}

      <div>
        <Label>Goal (optional)</Label>
        <Input
          value={form.goal}
          onChange={(e) => setForm({ ...form, goal: e.target.value })}
          placeholder="Why this habit matters"
        />
      </div>

      <div>
        <Label>Frequency</Label>
        <Select value={form.frequency} onValueChange={(v) => setForm({ ...form, frequency: v })}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="daily">Daily</SelectItem>
            <SelectItem value="weekly">Weekly (pick days)</SelectItem>
            <SelectItem value="custom">Custom days</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {form.frequency !== "daily" && (
        <div className="flex flex-wrap gap-2">
          {WEEKDAYS.map((label, idx) => {
            const on = form.days.includes(idx);
            return (
              <button
                key={label}
                type="button"
                onClick={() =>
                  setForm({
                    ...form,
                    days: on ? form.days.filter((d) => d !== idx) : [...form.days, idx],
                  })
                }
                className={`h-10 min-w-10 rounded-full border px-3 text-xs font-medium transition ${
                  on
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border-strong text-muted-foreground"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label>Start date</Label>
          <Input
            type="date"
            value={form.start_date}
            onChange={(e) => setForm({ ...form, start_date: e.target.value })}
          />
        </div>
        <div>
          <Label>End date (optional)</Label>
          <Input
            type="date"
            value={form.end_date}
            onChange={(e) => setForm({ ...form, end_date: e.target.value })}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label>Reminder time (optional)</Label>
          <Input
            type="time"
            value={form.reminder_time}
            onChange={(e) => setForm({ ...form, reminder_time: e.target.value })}
          />
        </div>
        <div>
          <Label>Color</Label>
          <div className="flex flex-wrap gap-2 pt-1">
            {COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setForm({ ...form, color: c })}
                className="h-8 w-8 rounded-full ring-offset-2 transition"
                style={{
                  backgroundColor: c,
                  boxShadow: form.color === c ? `0 0 0 2px var(--color-ring)` : undefined,
                }}
                aria-label={c}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function toHabitPatch(form: FormState) {
  return {
    name: form.name.trim() || "Untitled habit",
    description: form.description.trim(),
    icon: form.icon || "✨",
    color: form.color,
    category: form.category.trim() || "General",
    goal: form.goal.trim(),
    target: Number(form.target) || 0,
    unit: form.unit.trim(),
    tracking_type: form.tracking_type,
    mode: form.mode,
    break_mode: form.break_mode,
    frequency: form.frequency,
    days: form.days,
    start_date: form.start_date || null,
    end_date: form.end_date || null,
    reminder_time: form.reminder_time,
  };
}

function CustomHabitDialog({ onClose }: { onClose: () => void }) {
  const [form, setForm] = useState<FormState>(defaultForm());
  const insertHabits = useInsertRows("habits");

  async function save() {
    if (!form.name.trim()) {
      toast.error("Give your habit a name.");
      return;
    }
    try {
      await insertHabits.mutateAsync([{ ...toHabitPatch(form), sort_order: 999 }]);
      toast.success("Habit created.");
      onClose();
    } catch {
      toast.error("Couldn't create that habit.");
    }
  }

  return (
    <DialogContent className="max-h-[85vh] max-w-lg overflow-y-auto">
      <DialogHeader>
        <DialogTitle>Create a custom habit</DialogTitle>
      </DialogHeader>
      <HabitForm form={form} setForm={setForm} />
      <DialogFooter>
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button onClick={save}>Create habit</Button>
      </DialogFooter>
    </DialogContent>
  );
}

function EditHabitDialog({ habit, onClose }: { habit: Habit; onClose: () => void }) {
  const [form, setForm] = useState<FormState>(defaultForm(habit));
  const updateHabit = useUpdateRow("habits");
  const deleteHabits = useDeleteRows("habits");

  async function save() {
    try {
      await updateHabit.mutateAsync({ id: habit.id, patch: toHabitPatch(form) });
      toast.success("Habit updated.");
      onClose();
    } catch {
      toast.error("Couldn't save changes.");
    }
  }

  async function toggleArchive() {
    try {
      await updateHabit.mutateAsync({ id: habit.id, patch: { archived: !habit.archived } });
      toast.success(habit.archived ? "Habit restored." : "Habit archived.");
      onClose();
    } catch {
      toast.error("Couldn't update that habit.");
    }
  }

  async function remove() {
    try {
      await deleteHabits.mutateAsync([habit.id]);
      toast.success("Habit deleted.");
      onClose();
    } catch {
      toast.error("Couldn't delete that habit.");
    }
  }

  return (
    <DialogContent className="max-h-[85vh] max-w-lg overflow-y-auto">
      <DialogHeader>
        <DialogTitle>Edit habit</DialogTitle>
        <DialogDescription>Update details, or archive / delete this habit.</DialogDescription>
      </DialogHeader>
      <HabitForm form={form} setForm={setForm} />
      <DialogFooter className="flex-wrap gap-2 sm:justify-between">
        <div className="flex gap-2">
          <Button variant="outline" onClick={toggleArchive}>
            {habit.archived ? "Restore" : "Archive"}
          </Button>
          <Button variant="destructive" onClick={remove}>
            Delete
          </Button>
        </div>
        <Button onClick={save}>Save changes</Button>
      </DialogFooter>
    </DialogContent>
  );
}
