import { createFileRoute, redirect } from "@tanstack/react-router";
import { PageTitle } from "@/components/AppShell";
import HabitsPanel from "@/components/habits/HabitsPanel";

export const Route = createFileRoute("/_authenticated/habits")({
  beforeLoad: () => {
    throw redirect({ to: "/dashboard" });
  },
  head: () => ({
    meta: [
      { title: "Habits — StudyPilot" },
      { name: "description", content: "Build good habits and gently reduce the ones holding you back." },
      { property: "og:title", content: "Habits — StudyPilot" },
      { property: "og:description", content: "Track daily habits and streaks, without the guilt." },
    ],
  }),
  component: HabitsRoute,
});

function HabitsRoute() {
  return (
    <div>
      <PageTitle title="Habits" sub="Build the habits you want, and quietly ease off the ones you don't." />
      <HabitsPanel />
    </div>
  );
}
