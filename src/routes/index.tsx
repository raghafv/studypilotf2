import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { isSupabaseConfigured, supabase } from "@/integrations/supabase/client";
import { AuthPanel } from "@/components/AuthPanel";
import { ExtensionSimulator } from "@/components/ExtensionSimulator";


export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "StudyPilot — AI study planner for exam season" },
      {
        name: "description",
        content:
          "Upload your datesheet, rate your chapters and get a day-by-day study plan. Plus assignment tracking and a full competitive exam map.",
      },
      { property: "og:title", content: "StudyPilot — AI study planner for exam season" },
      {
        property: "og:description",
        content: "Upload your datesheet, rate your chapters and get a day-by-day study plan. Plus assignment tracking and a full competitive exam map.",
      },
      { property: "og:url", content: "https://studypilotf2.lovable.app/" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: "https://studypilotf2.lovable.app/" }],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "Organization",
              "@id": "https://studypilotf2.lovable.app/#organization",
              name: "StudyPilot",
              url: "https://studypilotf2.lovable.app/",
            },
            {
              "@type": "WebSite",
              "@id": "https://studypilotf2.lovable.app/#website",
              name: "StudyPilot",
              url: "https://studypilotf2.lovable.app/",
              description:
                "AI study planner that turns your datesheet and syllabus into a day-by-day plan, with assignment tracking and a competitive exam map.",
              publisher: { "@id": "https://studypilotf2.lovable.app/#organization" },
            },
          ],
        }),
      },
    ],
  }),
  component: Landing,
});

const FEATURES = [
  {
    title: "Reads your datesheet",
    body: "Snap a photo of the notice board. StudyPilot pulls out every exam, subject and chapter for you.",
  },
  {
    title: "Plans around your weak spots",
    body: "Rate each chapter 1–5. The planner spends your hours where they actually move marks.",
  },
  {
    title: "Tracks the small stuff",
    body: "Assignments, to-dos and a scratchpad, so nothing lives on a random sticky note.",
  },
  {
    title: "Maps what's next",
    body: "270+ competitive exams filtered to your stream and goal, with dates, difficulty and prep tips.",
  },
];

function Landing() {
  const navigate = useNavigate();

  useEffect(() => {
    // Authentication is optional for viewing the public landing page.
    if (!isSupabaseConfigured()) return;
    let cancelled = false;
    supabase.auth.getSession().then(({ data }) => {
      if (!cancelled && data.session) {
        navigate({ to: "/dashboard", replace: true });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [navigate]);

  return (
    <div className="relative z-[1] min-h-screen">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <span className="font-display text-xl font-bold tracking-tight">
          Study<span className="text-primary">Pilot</span>
        </span>

        <a
          href="#get-started"
          className="inline-flex h-10 items-center rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground transition-colors duration-200 hover:bg-primary/88"
        >
          Sign in
        </a>
      </header>

      <section className="rise-in mx-auto max-w-6xl px-6 pt-24 pb-24">
        <p className="section-label">Your personal study OS</p>
        <h1 className="mt-6 max-w-3xl font-display text-5xl leading-[1.05] font-semibold tracking-tight sm:text-6xl">
          Stop planning your studies.
          <br />
          <span className="text-muted-foreground">Start doing them.</span>
        </h1>
        <p className="mt-8 max-w-xl text-lg text-muted-foreground">
          StudyPilot reads your datesheet and syllabus, learns which chapters scare you, and hands back an
          hour-by-hour plan up to the last exam.
        </p>
        <div className="mt-12 flex flex-wrap gap-3">
          <a
            href="#get-started"
            className="inline-flex h-12 items-center rounded-full bg-primary px-7 text-sm font-medium text-primary-foreground transition-colors duration-200 hover:bg-primary/88"
          >
            Build my plan
          </a>
          <a
            href="#get-started"
            className="inline-flex h-12 items-center rounded-full border border-border-strong px-7 text-sm font-medium transition-colors duration-200 hover:bg-accent"
          >
            Explore competitive exams
          </a>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 pb-24">
        <div className="grid gap-6 sm:grid-cols-2">
          {FEATURES.map((feature) => (
            <div key={feature.title} className="panel p-8 transition-shadow hover:shadow-[var(--shadow-pop)]">
              <h2 className="font-display text-lg font-semibold tracking-tight">{feature.title}</h2>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{feature.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 pb-24">
        <ExtensionSimulator />
      </section>

      <section id="get-started" className="border-t border-border">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-6 py-24 lg:grid-cols-2">
          <div>
            <p className="section-label">Free to start</p>
            <h2 className="mt-4 font-display text-4xl leading-tight font-semibold tracking-tight">
              Try the app for free now
            </h2>
            <p className="mt-5 max-w-md text-muted-foreground">
              Make an account and StudyPilot builds your first plan in minutes. No card, no setup call.
            </p>
          </div>
          <div className="w-full max-w-md lg:justify-self-end">
            <AuthPanel />
          </div>
        </div>
      </section>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-8 text-sm text-muted-foreground">
          <span>StudyPilot</span>
          <span className="flex flex-wrap gap-4">
            <Link to="/free-study-schedule-generator" className="hover:text-foreground">
              Free study schedule generator
            </Link>
            <Link to="/neet-study-plan" className="hover:text-foreground">
              NEET study plan
            </Link>
            <Link to="/jee-main-study-plan" className="hover:text-foreground">
              JEE Main study plan
            </Link>
            <Link to="/class-10-study-plan" className="hover:text-foreground">
              Class 10 study time table
            </Link>
            <Link to="/upsc-study-plan" className="hover:text-foreground">
              UPSC study plan
            </Link>
          </span>
        </div>
      </footer>
    </div>
  );
}

