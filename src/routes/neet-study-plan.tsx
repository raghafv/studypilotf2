import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, CalendarCheck, FlaskConical, ListChecks, Timer } from "lucide-react";

export const Route = createFileRoute("/neet-study-plan")({
  component: NeetStudyPlanPage,
  head: () => ({
    meta: [
      { title: "NEET Study Plan — Day-by-Day Revision Planner for Biology, Physics & Chemistry | StudyPilot" },
      {
        name: "description",
        content:
          "Build a realistic NEET study plan in minutes. Rate each chapter's difficulty, add your exam date, and get a day-by-day revision schedule with buffers for Biology, Physics and Chemistry.",
      },
      { property: "og:title", content: "NEET Study Plan — StudyPilot" },
      {
        property: "og:description",
        content: "Turn your NEET syllabus into a day-by-day revision plan with buffers for Biology, Physics and Chemistry — free to start.",
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://studypilotf2.lovable.app/neet-study-plan" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: "https://studypilotf2.lovable.app/neet-study-plan" }],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "WebApplication",
          name: "StudyPilot NEET Study Plan Generator",
          url: "https://studypilotf2.lovable.app/neet-study-plan",
          applicationCategory: "EducationalApplication",
          operatingSystem: "Web",
          offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
          description:
            "Free NEET study plan generator that turns the NEET syllabus and your exam date into a day-by-day revision schedule.",
        }),
      },
    ],
  }),
});

const steps = [
  {
    icon: CalendarCheck,
    title: "Add your NEET date",
    body: "Set your target attempt — May 2027 or later — and StudyPilot works backwards from it.",
  },
  {
    icon: ListChecks,
    title: "Rate every chapter",
    body: "Mark each Physics, Chemistry and Biology chapter as easy, medium or hard. Weak chapters get more days and earlier slots.",
  },
  {
    icon: Timer,
    title: "Follow the daily plan",
    body: "You get a realistic schedule with revision buffers before mock tests and the final month kept for full-length papers.",
  },
];

const subjects = [
  {
    icon: FlaskConical,
    title: "Biology (Botany + Zoology)",
    body: "360 of 720 marks. The planner spreads NCERT line-by-line revision across the whole run-up instead of one panic pass, and schedules repeated reads of high-weightage chapters like Human Physiology and Genetics.",
  },
  {
    icon: FlaskConical,
    title: "Physics",
    body: "The section most students lose marks in. Hard chapters like Rotational Mechanics and Current Electricity get longer, earlier slots so you're not deriving formulas the week before the exam.",
  },
  {
    icon: FlaskConical,
    title: "Chemistry",
    body: "Physical, Organic and Inorganic need different treatment. The plan rotates between them so Inorganic memorisation stays fresh and Physical numericals get regular practice.",
  },
];

function NeetStudyPlanPage() {
  return (
    <div className="mx-auto max-w-3xl px-6 py-16">
      <p className="text-sm font-medium text-primary">Free tool</p>
      <h1 className="mt-2 text-4xl font-bold tracking-tight">
        NEET study plan, built around your weak chapters
      </h1>
      <p className="mt-4 text-lg text-muted-foreground">
        A good NEET plan isn't a timetable you copy from a topper — it's one that knows which
        chapters scare you. StudyPilot turns the NEET syllabus and your exam date into a
        day-by-day revision schedule that spends your hours where they actually move marks.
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
        <li>Revision buffers are built in before every mock test, not as an afterthought.</li>
        <li>When you fall behind, the plan reshuffles — a paper timetable just guilt-trips you.</li>
        <li>It works alongside your coaching schedule: fill in the hours you actually have, and the plan fits around them.</li>
      </ul>

      <div className="mt-12 rounded-2xl border border-border bg-card p-8 text-center">
        <h2 className="text-2xl font-bold">Build your NEET plan in under two minutes</h2>
        <p className="mt-2 text-muted-foreground">
          Free to start. Your plan stays synced across the website and the StudyPilot focus extension.
        </p>
        <Link
          to="/"
          hash="get-started"
          className="mt-6 inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 font-semibold text-primary-foreground"
        >
          Build my NEET plan <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </div>
  );
}
