import { Button } from "@/components/ui/button";
import type { Habit, HabitLog } from "@/lib/data";

export type LoggerKind =
  "complete" | "clean" | "tap-grid" | "duration" | "allowance" | "tally" | "stepper";

/** Pick the logging interaction that actually suits this habit. */
export function loggerKind(habit: Habit): LoggerKind {
  const target = Number(habit.target) || 0;
  if (habit.tracking_type === "complete") return habit.mode === "break" ? "clean" : "complete";
  if (habit.mode === "break" && habit.break_mode === "avoid") return "clean";
  if (habit.tracking_type === "duration") return habit.mode === "break" ? "allowance" : "duration";
  if (habit.mode === "break") return target > 0 ? "tally" : "tally";
  if (Number.isInteger(target) && target > 0 && target <= 12) return "tap-grid";
  return "stepper";
}

function unitLabel(habit: Habit, n: number) {
  const u = habit.unit?.trim();
  if (!u) return String(n);
  return `${n} ${u}`;
}

function durationSteps(target: number): number[] {
  if (target <= 20) return [5, 10, target];
  if (target <= 60) return [5, 15, 30];
  if (target <= 180) return [15, 30, 60];
  return [30, 60, 120];
}

function ProgressBar({ pct, tone }: { pct: number; tone: "good" | "over" }) {
  return (
    <div className="h-2 overflow-hidden rounded-full bg-muted">
      <div
        className={`h-full rounded-full transition-[width] duration-300 ${
          tone === "over" ? "bg-destructive" : "bg-primary"
        }`}
        style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
      />
    </div>
  );
}

export function HabitLogger({
  habit,
  todayLog,
  onLog,
}: {
  habit: Habit;
  todayLog: HabitLog | undefined;
  onLog: (value: number, done: boolean) => void;
}) {
  const kind = loggerKind(habit);
  const target = Number(habit.target) || 1;
  const value = todayLog?.value ?? 0;
  const logged = !!todayLog;

  if (kind === "complete") {
    const done = !!todayLog?.done;
    return (
      <Button
        size="sm"
        variant={done ? "secondary" : "default"}
        className="w-full"
        onClick={() => onLog(done ? 0 : 1, !done)}
      >
        {done ? "Done today ✓" : "Mark done"}
      </Button>
    );
  }

  if (kind === "clean") {
    const clean = !!todayLog?.done;
    const slipped = logged && !todayLog?.done;
    return (
      <div className="grid grid-cols-2 gap-2">
        <Button size="sm" variant={clean ? "default" : "outline"} onClick={() => onLog(0, true)}>
          {clean ? "Stayed clean ✓" : "Stayed clean"}
        </Button>
        <Button size="sm" variant={slipped ? "secondary" : "ghost"} onClick={() => onLog(1, false)}>
          {slipped ? "Slipped — that's ok" : "I slipped"}
        </Button>
      </div>
    );
  }

  if (kind === "tap-grid") {
    return (
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>
            {value} / {unitLabel(habit, target)}
          </span>
          {value > 0 ? (
            <button type="button" className="underline" onClick={() => onLog(0, false)}>
              Reset
            </button>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {Array.from({ length: target }, (_, i) => i + 1).map((n) => {
            const filled = value >= n;
            return (
              <button
                key={n}
                type="button"
                aria-label={unitLabel(habit, n)}
                onClick={() => onLog(filled && value === n ? n - 1 : n, n >= target)}
                className={`h-10 min-w-10 flex-1 rounded-xl border text-sm transition-all active:scale-95 ${
                  filled
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-background hover:bg-secondary"
                }`}
              >
                {filled ? "✓" : n}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  if (kind === "duration") {
    const steps = durationSteps(target);
    const unit = habit.unit?.trim() || "min";
    return (
      <div className="space-y-2.5">
        <div className="flex items-baseline justify-between">
          <span className="font-display text-2xl font-semibold tabular-nums">
            {value}
            <span className="ml-1 text-sm font-normal text-muted-foreground">
              / {target} {unit}
            </span>
          </span>
          {value > 0 ? (
            <button
              type="button"
              className="text-xs underline text-muted-foreground"
              onClick={() => onLog(0, false)}
            >
              Reset
            </button>
          ) : null}
        </div>
        <ProgressBar pct={(value / target) * 100} tone="good" />
        <div className="flex flex-wrap gap-1.5">
          {steps.map((s) => (
            <Button
              key={s}
              size="sm"
              variant="outline"
              onClick={() => onLog(value + s, value + s >= target)}
            >
              +{s}
            </Button>
          ))}
          <Button size="sm" variant="ghost" onClick={() => onLog(target, true)}>
            Full {target}
          </Button>
        </div>
      </div>
    );
  }

  if (kind === "allowance") {
    const steps = durationSteps(target);
    const over = value > target;
    const left = Math.max(0, target - value);
    const unit = habit.unit?.trim() || "min";
    return (
      <div className="space-y-2.5">
        <div className="flex items-baseline justify-between text-sm">
          <span className={over ? "text-destructive" : "text-muted-foreground"}>
            {over ? `${value - target} ${unit} over` : `${left} ${unit} left today`}
          </span>
          <span className="tabular-nums text-muted-foreground">
            {value} / {target}
          </span>
        </div>
        <ProgressBar pct={(value / target) * 100} tone={over ? "over" : "good"} />
        <div className="flex flex-wrap gap-1.5">
          <Button
            size="sm"
            variant={logged && value === 0 ? "default" : "outline"}
            onClick={() => onLog(0, true)}
          >
            None today
          </Button>
          {steps.map((s) => (
            <Button
              key={s}
              size="sm"
              variant="outline"
              onClick={() => onLog(value + s, value + s <= target)}
            >
              +{s}
            </Button>
          ))}
          {value > 0 ? (
            <Button size="sm" variant="ghost" onClick={() => onLog(0, true)}>
              Reset
            </Button>
          ) : null}
        </div>
      </div>
    );
  }

  if (kind === "tally") {
    const limit = Number(habit.target) || 0;
    const over = limit > 0 && value > limit;
    return (
      <div className="space-y-2.5">
        <div className="flex items-baseline justify-between text-sm">
          <span className="font-display text-2xl font-semibold tabular-nums">{value}</span>
          <span className={over ? "text-destructive" : "text-muted-foreground"}>
            {limit > 0
              ? over
                ? `${value - limit} over your limit`
                : `limit ${limit} ${habit.unit || ""}`
              : "today"}
          </span>
        </div>
        {limit > 0 ? (
          <ProgressBar pct={(value / limit) * 100} tone={over ? "over" : "good"} />
        ) : null}
        <div className="flex flex-wrap gap-1.5">
          <Button
            size="sm"
            variant={logged && value === 0 ? "default" : "outline"}
            onClick={() => onLog(0, true)}
          >
            None today
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => onLog(value + 1, limit === 0 || value + 1 <= limit)}
          >
            +1
          </Button>
          {value > 0 ? (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => onLog(value - 1, limit === 0 || value - 1 <= limit)}
            >
              −1
            </Button>
          ) : null}
        </div>
      </div>
    );
  }

  // stepper — large or fractional targets
  const step = target > 100 ? 10 : target > 20 ? 5 : 1;
  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-3">
        <Button
          size="sm"
          variant="outline"
          disabled={value <= 0}
          onClick={() => onLog(Math.max(0, value - step), value - step >= target)}
        >
          −{step}
        </Button>
        <span className="font-display text-2xl font-semibold tabular-nums">
          {value}
          <span className="ml-1 text-sm font-normal text-muted-foreground">
            / {unitLabel(habit, target)}
          </span>
        </span>
        <Button size="sm" onClick={() => onLog(value + step, value + step >= target)}>
          +{step}
        </Button>
      </div>
      <ProgressBar pct={(value / target) * 100} tone="good" />
    </div>
  );
}
