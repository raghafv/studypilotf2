import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, CalendarCheck, ListChecks, Timer } from "lucide-react";

export const Route = createFileRoute("/free-study-schedule-generator")({
  component: ScheduleGeneratorPage,
  head: () => ({
    meta: [
      { title: "Free Study Schedule Generator — Turn Your Datesheet Into a Day-by-Day Plan | StudyPilot" },
      {
        name: "description",
        content:
          "Free study schedule generator for exam season. Upload your datesheet, rate each chapter's difficulty, and get a realistic day-by-day revision plan with buffers. No sign-up needed to try.",
      },
      { property: "og:title", content: "Free Study Schedule Generator — StudyPilot" },
      {
        property: "og:description",
        content: "Upload your datesheet, rate your chapters, and get a day-by-day study plan with revision buffers — free.",
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://studypilotf2.lovable.app/free-study-schedule-generator" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: "https://studypilotf2.lovable.app/free-study-schedule-generator" }],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "WebApplication",
          name: "StudyPilot Study Schedule Generator",
          url: "https://studypilotf2.lovable.app/free-study-schedule-generator",
          applicationCategory: "EducationalApplication",
          operatingSystem: "Web",
          offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
          description:
            "Free study schedule generator that turns your exam datesheet into a day-by-day study and revision plan.",
        }),
      },
    ],
  }),
});

const steps = [
  {
    icon: CalendarCheck,
    title: "Add your exam dates",
    body: "Type in each subject and its exam date — or upload a photo of your datesheet and let StudyPilot read it for you.",
  },
  {
    icon: ListChecks,
    title: "Rate every chapter",
    body: "Mark each chapter as easy, medium or hard. The generator gives hard chapters more days and earlier slots.",
  },
  {
    icon: Timer,
    title: "Get your day-by-day plan",
    body: "You get a realistic schedule that spreads work across the days you actually have, with revision buffers before each exam.",
  },
];

function ScheduleGeneratorPage() {
  return (
    <div className="mx-auto max-w-3xl px-6 py-16">
      <p className="text-sm font-medium text-primary">Free tool</p>
      <h1 className="mt-2 text-4xl font-bold tracking-tight">
        Free study schedule generator
      </h1>
      <p className="mt-4 text-lg text-muted-foreground">
        Stop guessing what to study each day. StudyPilot turns your exam datesheet into a
        concrete day-by-day plan — which chapters to study, in what order, and when to revise —
        built around the days you actually have left.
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

      <h2 className="mt-12 text-2xl font-bold">Why a generated schedule beats a handwritten one</h2>
      <ul className="mt-4 list-disc space-y-2 pl-6 text-muted-foreground">
        <li>Hard chapters automatically get more time and earlier slots, so you're not cramming them the night before.</li>
        <li>Revision buffers are built in before every exam, not as an afterthought.</li>
        <li>When you fall behind, the plan reshuffles — a paper timetable just guilt-trips you.</li>
        <li>It works for school datesheets and competitive exams like JEE, NEET, CUET and boards.</li>
      </ul>

      <div className="mt-12 rounded-2xl border border-border bg-card p-8 text-center">
        <h2 className="text-2xl font-bold">Generate your schedule in under two minutes</h2>
        <p className="mt-2 text-muted-foreground">
          Free to start. Your plan stays synced across the website and the StudyPilot focus extension.
        </p>
        <Link
          to="/"
          hash="get-started"
          className="mt-6 inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 font-semibold text-primary-foreground"
        >
          Build my study plan <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </div>
  );
}
