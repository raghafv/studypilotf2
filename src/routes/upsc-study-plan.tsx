import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, BookOpen, CalendarCheck, ListChecks, Timer } from "lucide-react";

export const Route = createFileRoute("/upsc-study-plan")({
  component: UpscStudyPlanPage,
  head: () => ({
    meta: [
      { title: "UPSC Study Plan — Day-by-Day Revision Planner for Prelims & Mains | StudyPilot" },
      {
        name: "description",
        content:
          "Build a realistic UPSC study plan in minutes. Add your Prelims or Mains date, rate each subject's difficulty, and get a day-by-day schedule with revision buffers for GS, CSAT and your optional.",
      },
      { property: "og:title", content: "UPSC Study Plan — StudyPilot" },
      {
        property: "og:description",
        content: "Turn the UPSC syllabus into a day-by-day study and revision plan with buffers for Prelims, Mains and your optional subject — free to start.",
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://studypilotf2.lovable.app/upsc-study-plan" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: "https://studypilotf2.lovable.app/upsc-study-plan" }],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "WebApplication",
          name: "StudyPilot UPSC Study Plan Generator",
          url: "https://studypilotf2.lovable.app/upsc-study-plan",
          applicationCategory: "EducationalApplication",
          operatingSystem: "Web",
          offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
          description:
            "Free UPSC study plan generator that turns the UPSC syllabus and your exam date into a day-by-day study and revision schedule.",
        }),
      },
    ],
  }),
});

const steps = [
  {
    icon: CalendarCheck,
    title: "Add your exam date",
    body: "Set your target — Prelims, Mains or both — and StudyPilot works backwards from it.",
  },
  {
    icon: ListChecks,
    title: "Rate every subject",
    body: "Mark each GS paper, CSAT and your optional subject as easy, medium or hard. Weak areas get more days and earlier slots.",
  },
  {
    icon: Timer,
    title: "Follow the daily plan",
    body: "You get a realistic schedule with revision buffers before mock tests and the final weeks kept for answer writing and full-length papers.",
  },
];

const subjects = [
  {
    icon: BookOpen,
    title: "General Studies",
    body: "The biggest chunk of the syllabus. The planner spreads History, Geography, Polity, Economy and Environment across the whole run-up, with repeated revision passes so static topics stay fresh for months, not weeks.",
  },
  {
    icon: BookOpen,
    title: "CSAT",
    body: "Only qualifying, but it eliminates thousands every year. The plan gives comprehension, reasoning and basic numeracy short, regular practice slots instead of a last-month panic.",
  },
  {
    icon: BookOpen,
    title: "Optional subject",
    body: "500 marks in Mains. Hard optional topics get longer, earlier slots, and the plan rotates optional with GS so neither goes cold during long preparation stretches.",
  },
];

function UpscStudyPlanPage() {
  return (
    <div className="mx-auto max-w-3xl px-6 py-16">
      <p className="text-sm font-medium text-primary">Free tool</p>
      <h1 className="mt-2 text-4xl font-bold tracking-tight">
        UPSC study plan, built around your weak subjects
      </h1>
      <p className="mt-4 text-lg text-muted-foreground">
        A good UPSC plan isn't a timetable you copy from a topper — it's one that knows which
        subjects scare you. StudyPilot turns the UPSC syllabus and your exam date into a
        day-by-day schedule that spends your hours where they actually move marks.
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

      <h2 className="mt-12 text-2xl font-bold">How the plan handles each part of the exam</h2>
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
        <li>Weak subjects automatically get more time and earlier slots, so you're not cramming them in the last month.</li>
        <li>Revision buffers are built in before every mock test, not as an afterthought.</li>
        <li>When you fall behind, the plan reshuffles — a paper timetable just guilt-trips you.</li>
        <li>Current affairs get a fixed daily slot, so it never eats the time meant for static subjects.</li>
      </ul>

      <div className="mt-12 rounded-2xl border border-border bg-card p-8 text-center">
        <h2 className="text-2xl font-bold">Build your UPSC plan in under two minutes</h2>
        <p className="mt-2 text-muted-foreground">
          Free to start. Your plan stays synced across the website and the StudyPilot focus extension.
        </p>
        <Link
          to="/"
          hash="get-started"
          className="mt-6 inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 font-semibold text-primary-foreground"
        >
          Build my UPSC plan <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </div>
  );
}
