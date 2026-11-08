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
          "Upload your datesheet, rate your chapters and get a day-by-day study plan. Plus habit tracking, an engineering exam list and a focus extension.",
      },
      { property: "og:title", content: "StudyPilot: AI study planner for exam season" },
      {
        property: "og:description",
        content: "Upload your datesheet, rate your chapters and get a day-by-day study plan. Plus habit tracking, an engineering exam list and a focus extension.",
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
  { tag: "Planner", title: "Reads your datesheet", body: "Snap a photo of the notice board. StudyPilot pulls out every exam, subject and chapter, then checks it against your syllabus so nothing slips." },
  { tag: "Planner", title: "Plans around weak spots", body: "Rate each chapter 1 to 5. Your hours go where they actually move marks, day by day until the last paper." },
  { tag: "Exams", title: "Every PCM entrance exam", body: "JEE Main, JEE Advanced, BITSAT, MET, VITEEE, COMEDK and more, with registration links, form windows and exam dates in one list." },
  { tag: "Habits", title: "Habits with streaks", body: "Track habits you want to build and ones you want to quit. Quick logs, slip counters and a heatmap of every day." },
  { tag: "Homework", title: "Times every question", body: "Pick a subject, start the set and tap Next after each question. See your average, fastest and slowest at the end." },
  { tag: "Extension", title: "Nuclear Mode", body: "Start a timed lock and your distraction sites stay shut until it ends. No off switch, no shortcut." },
  { tag: "Extension", title: "Daily site limits", body: "Give YouTube 30 minutes a day. A floating countdown shows what is left, and the site locks the second it hits zero." },
  { tag: "Extension", title: "Cleaner Instagram and YouTube", body: "Reels, Explore and Shorts disappear. Stories and messages stay. YouTube asks why you opened it before it plays." },
  { tag: "Extension", title: "Unlocking takes effort", body: "Removing a limit means typing a long pledge perfectly. One typo and you start over." },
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
          <a href="https://addons.mozilla.org/en-US/firefox/addon/studypilot-focus/" target="_blank" rel="noreferrer" className="inline-flex h-12 items-center rounded-full border border-border bg-card/40 px-7 text-sm font-medium backdrop-blur-xl transition-colors hover:bg-accent">
            Get it for Firefox
          </a>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 pb-24">
        <div className="mb-10 max-w-2xl">
          <p className="section-label">Everything inside</p>
          <h2 className="mt-4 font-display text-4xl font-semibold tracking-tight">One app for the whole exam season.</h2>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feature) => (
            <div
              key={feature.title}
              className="rounded-3xl border border-border/70 bg-card/50 p-8 backdrop-blur-xl"
            >
              <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{feature.tag}</span>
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

