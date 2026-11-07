import { createFileRoute } from "@tanstack/react-router";
import { PageTitle } from "@/components/AppShell";
import { TrackPanel } from "@/components/track/TrackPanel";
import { TimeCorrection } from "@/components/dashboard/TimeCorrection";

export const Route = createFileRoute("/_authenticated/track")({
  head: () => ({
    meta: [
      { title: "Track Time | StudyPilot" },
      {
        name: "description",
        content:
          "Count-up timers per subject with positive, neutral and negative time, a countdown with an alarm, pomodoro, and a Net Time dashboard.",
      },
      { property: "og:title", content: "Track Time | StudyPilot" },
      {
        property: "og:description",
        content: "Net Time tracking for JEE study, with count-up, countdown and pomodoro timers.",
      },
    ],
  }),
  component: () => (
    <>
      <PageTitle
        title="Track Time"
        sub="Time only counts if it counts. Positive subjects add to Net Time, negative ones take it away."
      />
      <div className="mb-4 flex justify-end">
        <TimeCorrection />
      </div>
      <TrackPanel />
    </>
  ),
});
