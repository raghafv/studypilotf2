import { createFileRoute } from "@tanstack/react-router";
import { PageTitle } from "@/components/AppShell";
import { CanvasWorkspace } from "@/components/canvas/CanvasWorkspace";

export const Route = createFileRoute("/_authenticated/canvas")({
  head: () => ({
    meta: [
      { title: "Canvas — StudyPilot" },
      {
        name: "description",
        content:
          "An infinite whiteboard for questions you want to revisit: paste images and text, add sticky notes, group boards by chapter, flip items into flashcards and export to PDF.",
      },
      { property: "og:title", content: "Canvas — StudyPilot" },
      {
        property: "og:description",
        content: "Paste screenshots of tough questions, organise them by chapter and turn them into flashcards.",
      },
    ],
  }),
  component: () => (
    <>
      <PageTitle
        title="Canvas"
        sub="Paste anything worth revisiting. Boards group by chapter or subject, items become flashcards, and the whole board exports to PDF."
      />
      <CanvasWorkspace />
    </>
  ),
});
