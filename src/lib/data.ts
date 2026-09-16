import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { istToday } from "@/lib/ist";

export type Profile = Database["public"]["Tables"]["profiles"]["Row"];
export type Exam = Database["public"]["Tables"]["exams"]["Row"];
export type Assignment = Database["public"]["Tables"]["assignments"]["Row"];
export type ScheduleItem = Database["public"]["Tables"]["schedule_items"]["Row"];
export type Todo = Database["public"]["Tables"]["todos"]["Row"];

export type Chapter = { name: string; confidence?: number };

export type SubjectKind = "positive" | "neutral" | "negative";

/** Columns added after the generated types were last refreshed. */
export type ProfileExtras = {
  subjects?: unknown;
  tracked_exams?: unknown;
  onboarded?: boolean;
  subject_types?: unknown;
  timer_state?: unknown;
  planner_prefs?: unknown;
};

/** Off = ignore, pause = stop the clock, subtract = burn study time while distracted. */
export type DistractionMode = "off" | "pause" | "subtract";

export const DEFAULT_BLOCKED_SITES = [
  "youtube.com",
  "instagram.com",
  "facebook.com",
  "reddit.com",
  "x.com",
  "twitter.com",
  "netflix.com",
  "tiktok.com",
  "snapchat.com",
  "primevideo.com",
  "hotstar.com",
  "twitch.tv",
  "discord.com",
];

export type StudySettings = {
  dailyResetTime: string;
  autoPauseDistractions: boolean;
  distractionMode: DistractionMode;
  blockedSites: string[];
  guardianEmail: string;
  dailyReportEnabled: boolean;
};

export function studySettingsOf(profile: (Profile & ProfileExtras) | null | undefined): StudySettings {
  const raw = profile?.planner_prefs;
  const prefs = raw && typeof raw === "object" && !Array.isArray(raw) ? raw as Record<string, unknown> : {};
  const legacyPause = prefs["autoPauseDistractions"] === true;
  const modeRaw = prefs["distractionMode"];
  const mode: DistractionMode =
    modeRaw === "off" || modeRaw === "pause" || modeRaw === "subtract"
      ? modeRaw
      : legacyPause
        ? "pause"
        : "off";
  const sites = Array.isArray(prefs["blockedSites"])
    ? (prefs["blockedSites"] as unknown[]).filter((s): s is string => typeof s === "string" && !!s.trim())
    : null;
  return {
    dailyResetTime: typeof prefs["dailyResetTime"] === "string" ? prefs["dailyResetTime"] : "00:00",
    autoPauseDistractions: mode !== "off",
    distractionMode: mode,
    blockedSites: sites && sites.length ? sites : DEFAULT_BLOCKED_SITES,
    guardianEmail: typeof prefs["guardianEmail"] === "string" ? prefs["guardianEmail"] : "",
    dailyReportEnabled: prefs["dailyReportEnabled"] === true,
  };
}


function stringList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((v): v is string => typeof v === "string");
}

export function subjectsOf(profile: (Profile & ProfileExtras) | null | undefined): string[] {
  return stringList(profile?.subjects);
}

export function trackedExamsOf(profile: (Profile & ProfileExtras) | null | undefined): string[] {
  return stringList(profile?.tracked_exams);
}

/** Map of subject name -> positive | neutral | negative (defaults to positive). */
export function subjectTypesOf(
  profile: (Profile & ProfileExtras) | null | undefined,
): Record<string, SubjectKind> {
  const raw = profile?.subject_types;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: Record<string, SubjectKind> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (v === "positive" || v === "neutral" || v === "negative") out[k] = v;
  }
  return out;
}

export function kindOf(
  profile: (Profile & ProfileExtras) | null | undefined,
  subject: string,
): SubjectKind {
  return subjectTypesOf(profile)[subject] ?? "positive";
}

export function signFor(kind: SubjectKind): number {
  return kind === "positive" ? 1 : kind === "negative" ? -1 : 0;
}

export function chaptersOf(exam: Pick<Exam, "chapters">): string[] {
  const raw = exam.chapters;
  if (!Array.isArray(raw)) return [];
  return raw.filter((c): c is string => typeof c === "string");
}

async function requireUserId() {
  const { data } = await supabase.auth.getUser();
  if (!data.user) throw new Error("Not signed in");
  return data.user.id;
}

export function useProfile() {
  return useQuery({
    queryKey: ["profile"],
    queryFn: async (): Promise<(Profile & ProfileExtras) | null> => {
      const { data: auth } = await supabase.auth.getUser();
      const user = auth.user;
      if (!user) throw new Error("Not signed in");
      const { data, error } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();
      if (error) throw error;
      if (data) return data as Profile & ProfileExtras;
      // Self-heal: an account without a profile row cannot save subjects or timers.
      const { data: created, error: insertError } = await supabase
        .from("profiles")
        .insert({
          id: user.id,
          email: user.email ?? null,
          name:
            (user.user_metadata?.["name"] as string | undefined) ??
            (user.email ? user.email.split("@")[0]! : "Student"),
        })
        .select("*")
        .maybeSingle();
      if (insertError) throw insertError;
      return (created ?? null) as (Profile & ProfileExtras) | null;
    },
    staleTime: 60_000,
  });
}


export function useIsAdmin() {
  return useQuery({
    queryKey: ["is-admin"],
    queryFn: async () => {
      const userId = await requireUserId();
      const { data, error } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", userId)
        .eq("role", "admin")
        .maybeSingle();
      if (error) throw error;
      return !!data;
    },
    staleTime: 5 * 60_000,
  });
}

export function useUpdateProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (patch: Database["public"]["Tables"]["profiles"]["Update"]) => {
      const userId = await requireUserId();
      // Upsert so a missing profile row can never swallow the change silently.
      const { error } = await supabase
        .from("profiles")
        .upsert({ ...patch, id: userId }, { onConflict: "id" });
      if (error) throw error;
    },
    onMutate: async (patch) => {
      await qc.cancelQueries({ queryKey: ["profile"] });
      const previous = qc.getQueryData(["profile"]);
      qc.setQueryData(["profile"], (old: unknown) =>
        old && typeof old === "object" ? { ...(old as object), ...patch } : old,
      );
      return { previous };
    },
    onError: (_e, _patch, ctx) => {
      if (ctx?.previous !== undefined) qc.setQueryData(["profile"], ctx.previous);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ["profile"] }),
  });
}

export function useExams() {
  return useQuery({
    queryKey: ["exams"],
    queryFn: async (): Promise<Exam[]> => {
      const userId = await requireUserId();
      const { data, error } = await supabase
        .from("exams")
        .select("*")
        .eq("user_id", userId)
        .order("exam_date");
      if (error) throw error;
      return data ?? [];
    },
    staleTime: 30_000,
  });
}

export function useAssignments() {
  return useQuery({
    queryKey: ["assignments"],
    queryFn: async (): Promise<Assignment[]> => {
      const userId = await requireUserId();
      const { data, error } = await supabase
        .from("assignments")
        .select("*")
        .eq("user_id", userId)
        .order("due_date", { nullsFirst: false });
      if (error) throw error;
      return data ?? [];
    },
    staleTime: 30_000,
  });
}

export function useSchedule() {
  return useQuery({
    queryKey: ["schedule"],
    queryFn: async (): Promise<ScheduleItem[]> => {
      const userId = await requireUserId();
      const { data, error } = await supabase
        .from("schedule_items")
        .select("*")
        .eq("user_id", userId)
        .order("day")
        .order("start_time");
      if (error) throw error;
      return data ?? [];
    },
    staleTime: 30_000,
  });
}

export function useTodos() {
  return useQuery({
    queryKey: ["todos"],
    queryFn: async (): Promise<Todo[]> => {
      const userId = await requireUserId();
      const { data, error } = await supabase
        .from("todos")
        .select("*")
        .eq("user_id", userId)
        .order("created_at");
      if (error) throw error;
      return data ?? [];
    },
    staleTime: 30_000,
  });
}

type TableName = "exams" | "assignments" | "schedule_items" | "todos" | "habits" | "habit_logs";

const keyFor: Record<TableName, string> = {
  exams: "exams",
  assignments: "assignments",
  schedule_items: "schedule",
  todos: "todos",
  habits: "habits",
  habit_logs: "habit_logs",
};

export function useInsertRows<T extends TableName>(table: T) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (rows: Array<Record<string, unknown>>) => {
      const userId = await requireUserId();
      const payload = rows.map((r) => ({ ...r, user_id: userId }));
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { error } = await (supabase.from(table) as any).insert(payload);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: [keyFor[table]] }),
  });
}

export function useUpdateRow<T extends TableName>(table: T) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: Record<string, unknown> }) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { error } = await (supabase.from(table) as any).update(patch).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: [keyFor[table]] }),
  });
}

export function useDeleteRows<T extends TableName>(table: T) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (ids: string[] | "all") => {
      const userId = await requireUserId();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      let q = (supabase.from(table) as any).delete().eq("user_id", userId);
      if (ids !== "all") q = q.in("id", ids);
      const { error } = await q;
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: [keyFor[table]] }),
  });
}

/* ---------------------------------------------------------------- */
/* Study sessions (timers)                                           */
/* ---------------------------------------------------------------- */

export type StudySession = Database["public"]["Tables"]["study_sessions"]["Row"];

export function useStudySessions() {
  return useQuery({
    queryKey: ["study_sessions"],
    queryFn: async (): Promise<StudySession[]> => {
      const userId = await requireUserId();
      const { data, error } = await supabase
        .from("study_sessions")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(500);
      if (error) throw error;
      return data ?? [];
    },
    staleTime: 30_000,
  });
}

export function useLogStudySession() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: Array<{
      subject: string;
      mode: string;
      seconds: number;
      day?: string;
      started_at?: string | null;
      ended_at?: string | null;
    }>) => {
      const userId = await requireUserId();
      const rows = input.map((row) => ({ ...row, user_id: userId, day: row.day ?? istToday() }));
      const { error } = await supabase
        .from("study_sessions")
        .insert(rows);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["study_sessions"] }),
  });
}

export function useDeleteStudySession() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("study_sessions").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["study_sessions"] }),
  });
}

/* ---------------------------------------------------------------- */
/* Habits                                                            */
/* ---------------------------------------------------------------- */

export type Habit = Database["public"]["Tables"]["habits"]["Row"];
export type HabitLog = Database["public"]["Tables"]["habit_logs"]["Row"];

export function useHabits() {
  return useQuery({
    queryKey: ["habits"],
    queryFn: async (): Promise<Habit[]> => {
      const userId = await requireUserId();
      const { data, error } = await supabase
        .from("habits")
        .select("*")
        .eq("user_id", userId)
        .order("sort_order")
        .order("created_at");
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useHabitLogs() {
  return useQuery({
    queryKey: ["habit_logs"],
    queryFn: async (): Promise<HabitLog[]> => {
      const userId = await requireUserId();
      const { data, error } = await supabase
        .from("habit_logs")
        .select("*")
        .eq("user_id", userId)
        .order("day", { ascending: false })
        .limit(2000);
      if (error) throw error;
      return data ?? [];
    },
  });
}

/** Upsert one habit log for a day (unique on habit_id + day, so never duplicates). */
export function useSetHabitLog() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (row: { habit_id: string; day: string; value: number; done: boolean }) => {
      const userId = await requireUserId();
      const { error } = await supabase
        .from("habit_logs")
        .upsert({ ...row, user_id: userId }, { onConflict: "habit_id,day" });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["habit_logs"] }),
  });
}

/* ---------------------------------------------------------------- */
/* Cross-device sync                                                 */
/* ---------------------------------------------------------------- */

const SYNC_TABLES = [
  ["profiles", "profile"],
  ["exams", "exams"],
  ["assignments", "assignments"],
  ["schedule_items", "schedule"],
  ["todos", "todos"],
  ["study_sessions", "study_sessions"],
] as const;

/** Keeps every device on the same data: realtime pushes + refetch on focus/reconnect. */
export function useRealtimeSync() {
  const qc = useQueryClient();

  useEffect(() => {
    const pending = new Set<string>();
    let flush: ReturnType<typeof setTimeout> | null = null;
    const queueInvalidate = (key: string) => {
      pending.add(key);
      if (flush) return;
      flush = setTimeout(() => {
        flush = null;
        const keys = Array.from(pending);
        pending.clear();
        for (const k of keys) qc.invalidateQueries({ queryKey: [k], refetchType: "active" });
      }, 800);
    };

    const channel = supabase.channel("zenith-sync");
    for (const [table, key] of SYNC_TABLES) {
      channel.on("postgres_changes", { event: "*", schema: "public", table }, () => {
        queueInvalidate(key);
      });
    }
    channel.subscribe();

    const refetchAll = () => qc.refetchQueries({ type: "active", stale: true });
    const onVisible = () => {
      if (document.visibilityState === "visible") refetchAll();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", refetchAll);

    return () => {
      if (flush) clearTimeout(flush);
      supabase.removeChannel(channel);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", refetchAll);
    };
  }, [qc]);
}