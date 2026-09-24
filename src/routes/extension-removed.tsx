import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/extension-removed")({
  head: () => ({
    meta: [
      { title: "StudyPilot Focus was removed" },
      { name: "description", content: "Your StudyPilot Focus extension was removed from this browser." },
      { property: "og:title", content: "StudyPilot Focus was removed" },
      { property: "og:description", content: "Your distraction protection is off in this browser." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Removed,
});

function Removed() {
  return (
    <div className="relative z-[1] flex min-h-screen items-center justify-center px-6">
      <div className="panel max-w-lg rounded-3xl p-10 text-center">
        <p className="section-label">Protection off</p>
        <h1 className="mt-4 font-display text-3xl font-semibold tracking-tight">Was that really you?</h1>
        <p className="mt-4 text-muted-foreground">
          StudyPilot Focus was just removed. Your limits, Nuclear Mode and distraction guard no longer work in this
          browser, and your dashboard will show the protection as off.
        </p>
        <Link to="/dashboard" className="mt-8 inline-flex h-11 items-center rounded-full bg-primary px-6 text-sm font-medium text-primary-foreground">
          Reinstall from the dashboard
        </Link>
      </div>
    </div>
  );
}
