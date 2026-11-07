import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { CanvasWorkspace } from "@/components/canvas/CanvasWorkspace";

export const Route = createFileRoute("/_authenticated/canvas")({
  head: () => ({
    meta: [
      { title: "Canvas | StudyPilot" },
      {
        name: "description",
        content:
          "An infinite whiteboard for questions you want to revisit: paste images and text, add sticky notes, group boards by chapter, flip items into flashcards and export to PDF.",
      },
      { property: "og:title", content: "Canvas | StudyPilot" },
      {
        property: "og:description",
        content: "Paste screenshots of tough questions, organise them by chapter and turn them into flashcards.",
      },
    ],
  }),
  component: CanvasPage,
});

/** The canvas owns the viewport: the page itself never scrolls while it is open. */
function CanvasPage() {
  const [top, setTop] = useState(73);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const measure = () => setTop(document.querySelector("header")?.offsetHeight ?? 73);
    measure();
    setMounted(true);
    window.addEventListener("resize", measure);

    const html = document.documentElement;
    const body = document.body;
    const prevHtml = html.style.overflow;
    const prevBody = body.style.overflow;
    html.style.overflow = "hidden";
    body.style.overflow = "hidden";

    return () => {
      window.removeEventListener("resize", measure);
      html.style.overflow = prevHtml;
      body.style.overflow = prevBody;
    };
  }, []);

  // Portal to <body>: the page wrapper's entrance animation leaves a transform
  // behind, which would otherwise trap this fixed layer inside the content column.
  if (!mounted) return null;
  return createPortal(
    <div
      className="fixed inset-x-0 bottom-0 z-10 overflow-hidden px-3 pt-3 pb-3 sm:px-5"
      style={{ top }}
    >
      <CanvasWorkspace />
    </div>,
    document.body,
  );
}
