import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { chat, chatText, parseJson, type ChatMessage } from "./ai.server";

export type ExtractedExam = {
  name: string;
  subject: string;
  date: string;
  time: string;
  duration_mins: number;
  chapters: string[];
};

export type ExtractedAssignment = {
  title: string;
  subject: string;
  due_date: string | null;
  est_mins: number;
};

export type PlannedSlot = {
  day: string;
  start_time: string;
  duration_mins: number;
  subject: string;
  chapter: string;
  notes: string;
};

const documentsInput = z.object({
  images: z.array(z.string()).max(8).default([]),
  texts: z.array(z.string()).max(8).default([]),
  files: z
    .array(z.object({ filename: z.string(), dataUrl: z.string(), mime: z.string().default("application/pdf") }))
    .max(5)
    .default([]),
});

export const analyseDocuments = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => documentsInput.parse(input))
  .handler(async ({ data }) => {
    const parts: Array<Record<string, unknown>> = [
      {
        type: "text",
        text: [
          "You are reading a student's exam datesheet and syllabus (photos of a school/coaching notice, timetable, or pasted text).",
          "Extract EVERY exam you can find, being thorough — do not skip any row, subject, or date, even if formatting is messy or handwritten.",
          "For each exam capture: name (e.g. 'Physics Unit Test 2', 'JEE Main Mock 3'), subject, date, start time, duration in minutes, and the full list of chapters/topics/syllabus for that exam.",
          "If the exam time is not stated, use \"\" (empty string). If duration is not stated, use 0.",
          "Dates must be ISO YYYY-MM-DD. If a year is missing, assume the next occurrence from today.",
          "Times must be 24-hour HH:MM (e.g. \"09:00\", \"14:30\"). Convert any AM/PM times you see.",
          "Duration must be a plain integer number of minutes (e.g. a '3 hours' exam is 180, '1 hr 30 min' is 90).",
          "Respond with STRICT JSON only, no prose, no markdown fences:",
          '{"subjects":["Physics"],"exams":[{"name":"Physics Unit Test","subject":"Physics","date":"2026-03-04","time":"09:00","duration_mins":90,"chapters":["Electrostatics","Current Electricity"]}]}',
          data.texts.length ? `Extra text from uploaded documents:\n${data.texts.join("\n---\n").slice(0, 24000)}` : "",
        ]
          .filter(Boolean)
          .join("\n"),
      },
      ...data.images.map((url) => ({ type: "image_url", image_url: { url } })),
      ...data.files.map((f) => ({
        type: "file",
        file: { filename: f.filename, file_data: f.dataUrl },
      })),
    ];

    const messages: ChatMessage[] = [
      {
        role: "system",
        content:
          "You extract structured study data with high precision and reply with JSON only. Never omit an exam that appears in the source material.",
      },
      { role: "user", content: parts },
    ];

    const raw = await chat(messages);
    const parsed = parseJson<{ subjects: string[]; exams: Array<Partial<ExtractedExam>> }>(raw, {
      subjects: [],
      exams: [],
    });
    const exams: ExtractedExam[] = (parsed.exams ?? []).map((e) => ({
      name: typeof e.name === "string" && e.name.trim() ? e.name.trim() : "Exam",
      subject: typeof e.subject === "string" ? e.subject.trim() : "",
      date: typeof e.date === "string" ? e.date.trim() : "",
      time: typeof e.time === "string" ? e.time.trim() : "",
      duration_mins: typeof e.duration_mins === "number" && Number.isFinite(e.duration_mins) ? Math.max(0, Math.round(e.duration_mins)) : 0,
      chapters: Array.isArray(e.chapters) ? e.chapters.filter((c): c is string => typeof c === "string") : [],
    }));
    return { subjects: parsed.subjects ?? [], exams };
  });

export const parseAssignments = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ text: z.string().min(3).max(8000) }).parse(input))
  .handler(async ({ data }) => {
    const raw = await chatText([
      { role: "system", content: "You extract structured assignments and reply with JSON only." },
      {
        role: "user",
        content: [
          "Extract the pending assignments from this description.",
          'Reply with STRICT JSON: {"assignments":[{"title":"Optics worksheet","subject":"Physics","due_date":"2026-04-05","est_mins":90}]}',
          "due_date is ISO YYYY-MM-DD or null. est_mins is a realistic integer estimate.",
          `Today is ${new Date().toISOString().slice(0, 10)}.`,
          "",
          data.text,
        ].join("\n"),
      },
    ]);
    return parseJson<{ assignments: ExtractedAssignment[] }>(raw, { assignments: [] });
  });

const plannerPrefsShape = z.object({
  hoursPerDay: z.number().min(1).max(16).default(4),
  unavailableTimes: z.string().default(""),
  schoolSchedule: z.string().default(""),
  weakSubjects: z.string().default(""),
  strongSubjects: z.string().default(""),
  revisionPreference: z.string().default(""),
  mockTestPreference: z.string().default(""),
  questionPracticePreference: z.string().default(""),
  additionalInstructions: z.string().default(""),
});

const scheduleInput = z.object({
  hoursPerDay: z.number().min(1).max(16),
  startDate: z.string(),
  priority: z.enum(["weak", "urgent", "balanced"]),
  exams: z.array(
    z.object({
      name: z.string(),
      subject: z.string(),
      date: z.string(),
      time: z.string().default(""),
      duration_mins: z.number().default(0),
      chapters: z.array(z.string()),
    }),
  ),
  assignments: z.array(
    z.object({ title: z.string(), subject: z.string(), due_date: z.string().nullable(), est_mins: z.number() }),
  ),
  confidence: z.record(z.string(), z.number()).default({}),
  subjects: z.array(z.string()).default([]),
  targetExams: z.array(z.string()).default([]),
  prefs: plannerPrefsShape.partial().default({}),
});

export const generateSchedule = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => scheduleInput.parse(input))
  .handler(async ({ data }) => {
    const prefs = data.prefs ?? {};

  /* A schedule is a reusable one-week plan, not a calendar through the last exam. */
    const start = new Date(`${data.startDate}T00:00:00Z`);
    const allDays: string[] = Array.from({ length: 7 }, (_, i) =>
      new Date(start.getTime() + i * 864e5).toISOString().slice(0, 10),
    );

    const context = [
      `Priority mode: ${data.priority} (weak = lowest-confidence chapters first, urgent = nearest deadlines first, balanced = mix).`,
      data.subjects.length ? `Subjects the student studies: ${data.subjects.join(", ")}.` : "",
      data.targetExams.length ? `Competitive exams being targeted: ${data.targetExams.join(", ")}.` : "",
      `Exams (date/time/duration/syllabus — never schedule during an exam): ${JSON.stringify(data.exams)}`,
      `Assignments: ${JSON.stringify(data.assignments)}`,
      `Chapter confidence 1-5 (lower = weaker): ${JSON.stringify(data.confidence)}`,
      prefs.unavailableTimes ? `Unavailable times (never schedule here): ${prefs.unavailableTimes}` : "",
      prefs.schoolSchedule ? `School/coaching schedule (avoid clashing): ${prefs.schoolSchedule}` : "",
      prefs.weakSubjects ? `Weak subjects — extra time: ${prefs.weakSubjects}` : "",
      prefs.strongSubjects ? `Strong subjects — lighter touch: ${prefs.strongSubjects}` : "",
      prefs.revisionPreference ? `Revision preference: ${prefs.revisionPreference}` : "",
      prefs.mockTestPreference ? `Mock-test preference: ${prefs.mockTestPreference}` : "",
      prefs.questionPracticePreference ? `Question-practice preference: ${prefs.questionPracticePreference}` : "",
      prefs.additionalInstructions ? `Additional instructions (follow exactly): ${prefs.additionalInstructions}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    const results = await Promise.all(
      [allDays].map(async (days) => {
        const raw = await chatText([
          {
            role: "system",
            content:
              "You are an expert JEE/board study planner. You always fill every requested day with several study blocks across different subjects. Reply with JSON only.",
          },
          {
            role: "user",
            content: [
              `Plan ONLY these exact days: ${days.join(", ")}.`,
               `Create a practical weekly timetable. Use up to ${data.hoursPerDay} hours (${data.hoursPerDay * 60} minutes) on available days.`,
               "If the preferences say the student has coaching on a named weekday, leave that whole day empty. Also leave fully unavailable days empty; otherwise schedule the day.",
              "Split each day into 3-5 blocks of 45-120 minutes, and MIX SUBJECTS within the day (e.g. Physics in the morning, Maths midday, Chemistry evening). Never give a whole day to one subject unless an exam is within 24 hours.",
              "Each block names a specific chapter from the syllabus below, plus a short note (numericals, revision, PYQs, mock, formula sheet, assignment work).",
              "Add revision passes in the days before each exam, and assignment work before its due date.",
              "Blocks on a day must not overlap each other, an exam's own time window, school/coaching, or unavailable times. Use 24h HH:MM times.",
              'Reply with STRICT JSON only: {"slots":[{"day":"2026-03-01","start_time":"09:00","duration_mins":90,"subject":"Physics","chapter":"Electrostatics","notes":"Numericals + formula sheet"}]}',
              "",
              context,
            ].join("\n"),
          },
        ]);
        return parseJson<{ slots: PlannedSlot[] }>(raw, { slots: [] }).slots ?? [];
      }),
    );

    const allowed = new Set(allDays);
    const slots = results
      .flat()
      .filter((s) => s && typeof s.day === "string" && allowed.has(s.day))
      .map((s) => ({
        day: s.day,
        start_time: typeof s.start_time === "string" ? s.start_time : "09:00",
        duration_mins:
          typeof s.duration_mins === "number" && Number.isFinite(s.duration_mins)
            ? Math.min(240, Math.max(15, Math.round(s.duration_mins)))
            : 60,
        subject: typeof s.subject === "string" ? s.subject : "General",
        chapter: typeof s.chapter === "string" ? s.chapter : "",
        notes: typeof s.notes === "string" ? s.notes : "",
      }))
      .sort((a, b) => (a.day === b.day ? a.start_time.localeCompare(b.start_time) : a.day.localeCompare(b.day)));

    return { slots };
  });

/* ------------------------------------------------------------------ */
/* Minitools: solve a maths problem from a photo                       */
/* ------------------------------------------------------------------ */

const mathImageInput = z.object({
  image: z.string().min(20),
  note: z.string().max(500).default(""),
});

export type SolvedMathProblem = { problem: string; expression: string; answer: string; steps: string[] };

export const solveMathImage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => mathImageInput.parse(input))
  .handler(async ({ data }) => {
    const raw = await chat([
      {
        role: "system",
        content: "You are a precise maths tutor. You read problems from photos and reply with JSON only.",
      },
      {
        role: "user",
        content: [
          {
            type: "text",
            text: [
              "Read the maths problem in this image and solve it.",
              data.note ? `Student note: ${data.note}` : "",
              "Respond with STRICT JSON only, no markdown fences:",
              '{"problem":"the problem as written","expression":"a plain calculator expression if applicable, else \\"\\"","answer":"the final answer","steps":["short step 1","short step 2"]}',
              "Keep steps short (max 6). If the image has no maths problem, set answer to \"\" and problem to \"\".",
            ]
              .filter(Boolean)
              .join("\n"),
          },
          { type: "image_url", image_url: { url: data.image } },
        ],
      },
    ]);
    return parseJson<SolvedMathProblem>(raw, { problem: "", expression: "", answer: "", steps: [] });
  });
