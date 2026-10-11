import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, CalendarCheck, BookOpen, ListChecks, Timer } from "lucide-react";

const URL = "https://studypilotf2.lovable.app/class-10-study-plan";

export const Route = createFileRoute("/class-10-study-plan")({
  component: Class10StudyPlanPage,
  head: () => ({
    meta: [
      { title: "Study Time Table for Class 10 — Free Board Exam Planner | StudyPilot" },
      { name: "description", content: "Make a study time table for Class 10 in minutes. Add your board datesheet, rate each chapter and get a day-by-day plan for Maths, Science, Social Science and languages." },
      { property: "og:title", content: "Class 10 Study Time Table — StudyPilot" },
      { property: "og:description", content: "Turn your Class 10 board datesheet into a day-by-day study time table — free to start." },
      { property: "og:type", content: "website" },
      { property: "og:url", content: URL },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: URL }],
  }),
});

const steps = [
  { icon: CalendarCheck, title: "Add your board datesheet", body: "Enter each paper's date and StudyPilot works backwards, giving gaps between papers to the next subject." },
  { icon: ListChecks, title: "Rate every chapter", body: "Mark chapters easy, medium or hard. Tricky ones get more days and earlier slots." },
  { icon: Timer, title: "Follow the daily time table", body: "A realistic schedule that fits around school and tuition, with revision days before each paper." },
];

const subjects = [
  { icon: BookOpen, title: "Mathematics", body: "Daily practice slots instead of one long weekly block, with extra time for chapters you rate hard and sample papers in the final weeks." },
  { icon: BookOpen, title: "Science", body: "Physics, Chemistry and Biology chapters are rotated so diagrams, reactions and numericals all stay fresh." },
  { icon: BookOpen, title: "Social Science", body: "History, Geography, Civics and Economics are spread across the weeks with short recall sessions, so dates and maps aren't left to the last night." },
  { icon: BookOpen, title: "English and second language", body: "Lighter, regular slots for literature, grammar and writing practice that fit between heavier subjects." },
];

function Class10StudyPlanPage() {
  return (
    <div className="mx-auto max-w-3xl px-6 py-16">
      <p className="text-sm font-medium text-primary">Free tool</p>
      <h1 className="mt-2 text-4xl font-bold tracking-tight">
        Study time table for Class 10, built around your board exams
      </h1>
      <p className="mt-4 text-lg text-muted-foreground">
        Copying a topper's time table rarely works. StudyPilot turns your Class 10 board datesheet
        and the chapters you find hardest into a day-by-day study plan you can actually follow.
      </p>

      <div className="mt-10 grid gap-4 sm:grid-cols-3">
        {steps.map((s) => (
          <div key={s.title} className="rounded-2xl border border-border bg-card p-5">
            <s.icon className="h-6 w-6 text-primary" />
            <h2 className="mt-3 font-semibold">{s.title}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{s.body}</p>
          </div>
        ))}
      </div>

      <h2 className="mt-12 text-2xl font-bold">How the plan handles each subject</h2>
      <div className="mt-4 space-y-4">
        {subjects.map((s) => (
          <div key={s.title} className="rounded-2xl border border-border bg-card p-5">
            <h3 className="font-semibold">{s.title}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{s.body}</p>
          </div>
        ))}
      </div>

      <h2 className="mt-12 text-2xl font-bold">Why a generated plan beats a handwritten one</h2>
      <ul className="mt-4 list-disc space-y-2 pl-6 text-muted-foreground">
        <li>Weak chapters automatically get more time and earlier slots, so you're not cramming them in the last month.</li>
        <li>Revision buffers are built in before every board paper, not as an afterthought.</li>
        <li>When you fall behind, the plan reshuffles — a paper timetable just guilt-trips you.</li>
        <li>It works alongside school and tuition: fill in the hours you actually have, and the plan fits around them.</li>
      </ul>

      <div className="mt-12 rounded-2xl border border-border bg-card p-8 text-center">
        <h2 className="text-2xl font-bold">Make your Class 10 time table in under two minutes</h2>
        <p className="mt-2 text-muted-foreground">
          Free to start. Your plan stays synced across the website and the StudyPilot focus extension.
        </p>
        <Link
          to="/"
          hash="get-started"
          className="mt-6 inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 font-semibold text-primary-foreground"
        >
          Make my Class 10 time table <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </div>
  );
}
