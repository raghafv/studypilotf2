import { createFileRoute } from "@tanstack/react-router";
import { COMP_EXAMS } from "@/data/comp-exams";

/**
 * Public, read-only exam calendar. The browser extension reads this to show a
 * countdown to the student's next target exam. No user data is involved.
 */
export const Route = createFileRoute("/api/public/exams")({
  server: {
    handlers: {
      GET: () =>
        new Response(
          JSON.stringify(
            COMP_EXAMS.map((exam) => ({
              id: exam.id,
              name: exam.name,
              date: exam.date,
              tentative: Boolean(exam.tentative),
            })),
          ),
          {
            headers: {
              "Content-Type": "application/json",
              "Cache-Control": "public, max-age=3600",
              "Access-Control-Allow-Origin": "*",
            },
          },
        ),
    },
  },
});
