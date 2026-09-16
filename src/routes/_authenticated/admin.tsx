import { createFileRoute } from "@tanstack/react-router";
import { PageTitle } from "@/components/AppShell";
import { useAssignments, useExams, useIsAdmin, useSchedule, useTodos } from "@/lib/data";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({
    meta: [
      { title: "Admin — StudyPilot" },
      {
        name: "description",
        content:
          "Internal StudyPilot admin overview showing data health counts for exams, assignments, schedule blocks and to-dos on your account.",
      },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Admin — StudyPilot" },
      {
        property: "og:description",
        content: "Internal StudyPilot admin overview of exam, assignment, schedule and to-do data health.",
      },
    ],
  }),
  component: AdminPage,
});

function AdminPage() {
  const { data: isAdmin, isLoading } = useIsAdmin();
  const { data: exams = [] } = useExams();
  const { data: assignments = [] } = useAssignments();
  const { data: schedule = [] } = useSchedule();
  const { data: todos = [] } = useTodos();

  if (isLoading) return <p className="text-sm text-muted-foreground">Checking access…</p>;
  if (!isAdmin) {
    return (
      <>
        <PageTitle title="Admin" sub="You don't have access to this area." />
      </>
    );
  }

  const rows = [
    { label: "Exams", value: exams.length },
    { label: "Assignments", value: assignments.length },
    { label: "Schedule blocks", value: schedule.length },
    { label: "To-dos", value: todos.length },
  ];

  return (
    <>
      <PageTitle title="Admin" sub="Data health for your own account." />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {rows.map((row) => (
          <div key={row.label} className="rounded-2xl border border-border bg-card p-5">
            <div className="section-label">{row.label}</div>
            <div className="mt-1 font-display text-3xl font-extrabold">{row.value}</div>
          </div>
        ))}
      </div>
    </>
  );
}