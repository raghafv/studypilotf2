import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { isSupabaseConfigured, supabase } from "@/integrations/supabase/client";
import { AuthPanel } from "@/components/AuthPanel";
import { ExtensionSimulator } from "@/components/ExtensionSimulator";


export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "StudyPilot: AI study planner for exam season" },
      {
        name: "description",
        content:
          "Upload your datesheet, rate your chapters and get a day-by-day study plan. Plus assignment tracking and a full competitive exam map.",
      },
      { property: "og:title", content: "StudyPilot: AI study planner for exam season" },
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
    title: "Times every question",
    body: "Homework mode splits each set question by question, so you know where the minutes went.",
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
      <header className="sticky top-0 z-20 border-b border-border/60 bg-background/70 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <span className="font-display text-lg font-semibold tracking-tight">StudyPilot</span>
          <a href="#get-started" className="inline-flex h-9 items-center rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90">
            Sign in
          </a>
        </div>
      </header>

      <section className="rise-in mx-auto max-w-6xl px-6 pt-24 pb-20 text-center">
        <p className="section-label">Planner, timer and focus lock in one place</p>
        <h1 className="mx-auto mt-6 max-w-3xl font-display text-5xl leading-[1.05] font-semibold tracking-tight sm:text-7xl">
          Less planning.
          <br />
          <span className="text-muted-foreground">More studying.</span>
        </h1>
        <p className="mx-auto mt-8 max-w-xl text-lg text-muted-foreground">
          Upload your datesheet and get a plan for every day until your last exam. Then lock the sites that eat your evenings.
        </p>
        <div className="mt-10 flex flex-wrap justify-center gap-3">
          <a href="#get-started" className="inline-flex h-12 items-center rounded-full bg-primary px-7 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90">
            Build my plan
          </a>
          <a href="#extension" className="inline-flex h-12 items-center rounded-full border border-border bg-card/40 px-7 text-sm font-medium backdrop-blur-xl transition-colors hover:bg-accent">
            See the extension
          </a>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 pb-24">
        <div className="grid gap-4 sm:grid-cols-6">
          {FEATURES.map((feature, i) => (
            <div
              key={feature.title}
              className={`rounded-3xl border border-border/70 bg-card/50 p-8 backdrop-blur-xl ${i === 0 || i === 3 ? "sm:col-span-4" : "sm:col-span-2"}`}
            >
              <span className="text-xs font-medium text-muted-foreground">0{i + 1}</span>
              <h2 className="mt-4 font-display text-xl font-semibold tracking-tight">{feature.title}</h2>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{feature.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="extension" className="mx-auto max-w-6xl px-6 pb-24">
        <div className="mb-8 max-w-2xl">
          <p className="section-label">StudyPilot Focus</p>
          <h2 className="mt-4 font-display text-4xl font-semibold tracking-tight">A browser that works with you.</h2>
          <p className="mt-4 text-muted-foreground">
            Daily time limits with a floating countdown, timed Nuclear Mode, a homework tracker on every new tab and a cleaner Instagram. Try the countdown below.
          </p>
        </div>
        <div className="rounded-3xl border border-border/70 bg-card/40 p-4 backdrop-blur-xl">
          <ExtensionSimulator />
        </div>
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

