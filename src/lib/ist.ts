/**
 * Everything date-related in StudyPilot runs on Asia/Kolkata (IST, UTC+5:30).
 * A new day starts at 12:00 AM IST, no matter where the device clock is.
 */
export const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/** The wall-clock IST moment for a given instant, expressed as a UTC-shifted Date. */
function istShift(d: Date | number = Date.now()) {
  return new Date((typeof d === "number" ? d : d.getTime()) + IST_OFFSET_MS);
}

/** YYYY-MM-DD for the IST calendar day containing `d`. */
export function istDay(d: Date | number = Date.now()): string {
  return istShift(d).toISOString().slice(0, 10);
}

/** Today in IST. */
export function istToday(): string {
  return istDay();
}

function resetMinutes(resetTime: string): number {
  const [h = 0, m = 0] = resetTime.split(":").map((part) => Number(part) || 0);
  return Math.min(1439, Math.max(0, h * 60 + m));
}

/** Study-day label after applying a user's chosen daily reset boundary in IST. */
export function studyDay(d: Date | number = Date.now(), resetTime = "00:00"): string {
  return istDay((typeof d === "number" ? d : d.getTime()) - resetMinutes(resetTime) * 60_000);
}

/** Split an interval at every custom IST reset boundary. */
export function splitStudyInterval(startMs: number, endMs: number, resetTime = "00:00") {
  if (endMs <= startMs) return [];
  const chunks: Array<{ day: string; startedAt: number; endedAt: number; seconds: number }> = [];
  let cursor = startMs;
  while (cursor < endMs) {
    const day = studyDay(cursor, resetTime);
    const nextBoundary = istMoment(istAddDays(day, 1), resetTime);
    const chunkEnd = Math.min(endMs, Math.max(cursor + 1, nextBoundary));
    chunks.push({ day, startedAt: cursor, endedAt: chunkEnd, seconds: Math.max(1, Math.round((chunkEnd - cursor) / 1000)) });
    cursor = chunkEnd;
  }
  return chunks;
}

/** Epoch ms of `HH:MM` IST on the IST calendar day `day` (YYYY-MM-DD). */
export function istMoment(day: string, time = "00:00"): number {
  const [h = 0, m = 0] = time.split(":").map((n) => Number(n) || 0);
  return Date.parse(`${day}T00:00:00.000Z`) - IST_OFFSET_MS + (h * 3600 + m * 60) * 1000;
}

/** Whole IST days between today and `day` (negative = past). */
export function istDaysUntil(day: string): number {
  const a = Date.parse(`${istToday()}T00:00:00Z`);
  const b = Date.parse(`${day}T00:00:00Z`);
  return Math.round((b - a) / 86400000);
}

/** Offset an IST day string by n days. */
export function istAddDays(day: string, n: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
}

/** The last `count` IST days, oldest first, ending today. */
export function istLastDays(count: number): string[] {
  const today = istToday();
  return Array.from({ length: count }, (_, i) => istAddDays(today, i - count + 1));
}

/** Countdown parts to an exam. Falls back to 08:00 IST when no time is given. */
export function countdownTo(day: string, time?: string | null) {
  const target = istMoment(day, time && time.trim() ? time : "08:00");
  const diff = target - Date.now();
  const past = diff <= 0;
  const total = Math.max(0, Math.floor(diff / 1000));
  return {
    past,
    days: Math.floor(total / 86400),
    hours: Math.floor((total % 86400) / 3600),
    minutes: Math.floor((total % 3600) / 60),
    seconds: total % 60,
  };
}

/** "2d 4h 12m" style label for a countdown. */
export function countdownLabel(day: string, time?: string | null) {
  const c = countdownTo(day, time);
  if (c.past) return "done";
  if (c.days > 0) return `${c.days}d ${c.hours}h`;
  if (c.hours > 0) return `${c.hours}h ${c.minutes}m`;
  return `${c.minutes}m`;
}

/** Human duration from seconds: "1h 24m". */
export function humanDuration(seconds: number): string {
  const s = Math.max(0, Math.round(Math.abs(seconds)));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sign = seconds < 0 ? "-" : "";
  if (h && m) return `${sign}${h}h ${m}m`;
  if (h) return `${sign}${h}h`;
  if (m) return `${sign}${m}m`;
  return `${sign}${s}s`;
}

/** Clock time in IST, e.g. "09:42". */
export function istClock(iso: string | number | Date): string {
  return istShift(new Date(iso)).toISOString().slice(11, 16);
}

/** Nice IST date label, e.g. "Mon, 10 Aug". */
export function istDateLabel(day: string): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}
