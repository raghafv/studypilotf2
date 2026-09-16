import { createFileRoute } from "@tanstack/react-router";
import { PageTitle } from "@/components/AppShell";
import { MinitoolsPanels } from "@/components/minitools/MinitoolsPanels";

export const Route = createFileRoute("/_authenticated/minitools")({
  head: () => ({
    meta: [
      { title: "Minitools — StudyPilot" },
      { name: "description", content: "Calculator, unit converter, percentile estimator and equation solver for quick study maths." },
      { property: "og:title", content: "Minitools — StudyPilot" },
      { property: "og:description", content: "Fast study utilities: calculator, converters and solvers." },
    ],
  }),
  component: () => (
    <>
      <PageTitle title="Minitools" sub="Small utilities for the maths you keep redoing by hand." />
      <MinitoolsPanels />
    </>
  ),
});