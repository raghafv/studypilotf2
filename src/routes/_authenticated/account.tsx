import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { PageTitle, SectionLabel } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { studySettingsOf, useDeleteRows, useProfile, useUpdateProfile } from "@/lib/data";
import { startTour } from "@/components/onboarding/OnboardingFlow";

export const Route = createFileRoute("/_authenticated/account")({
  head: () => ({
    meta: [
      { title: "Account | StudyPilot" },
      { name: "description", content: "Update your StudyPilot profile, stream, goal and manage your study data." },
      { property: "og:title", content: "Account | StudyPilot" },
      { property: "og:description", content: "Manage your StudyPilot profile and study data." },
    ],
  }),
  component: AccountPage,
});

const STREAMS = ["pcm", "pcb", "pcmb", "commerce", "humanities"];
const GOALS = ["engineering", "medical", "commerce", "design", "law", "civil-services", "undecided"];

function AccountPage() {
  const { data: profile } = useProfile();
  const updateProfile = useUpdateProfile();
  const clearSchedule = useDeleteRows("schedule_items");
  const clearExams = useDeleteRows("exams");
  const clearAssignments = useDeleteRows("assignments");

  const [name, setName] = useState<string | null>(null);
  const settings = studySettingsOf(profile);
  const plannerPrefs = profile?.planner_prefs && typeof profile.planner_prefs === "object" && !Array.isArray(profile.planner_prefs)
    ? profile.planner_prefs as Record<string, unknown>
    : {};

  function saveSetting(patch: Record<string, unknown>) {
    updateProfile.mutate({ planner_prefs: { ...plannerPrefs, ...patch } } as never, {
      onSuccess: () => toast.success("Study settings saved"),
    });
  }


  return (
    <>
      <PageTitle title="Account" sub="Your profile drives the planner and the exam recommendations." />

      <div className="max-w-xl space-y-5 rounded-2xl border border-border bg-card p-6">
        <div className="space-y-1.5">
          <Label htmlFor="name">Name</Label>
          <Input id="name" value={name ?? profile?.name ?? ""} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label>Email</Label>
          <Input value={profile?.email ?? ""} disabled />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="stream">Stream</Label>
            <select
              id="stream"
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              value={profile?.stream ?? "pcm"}
              onChange={(e) => updateProfile.mutate({ stream: e.target.value })}
            >
              {STREAMS.map((s) => (
                <option key={s} value={s}>
                  {s.toUpperCase()}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="goal">Goal</Label>
            <select
              id="goal"
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              value={profile?.goal ?? "engineering"}
              onChange={(e) => updateProfile.mutate({ goal: e.target.value })}
            >
              {GOALS.map((g) => (
                <option key={g} value={g}>
                  {g.replace("-", " ")}
                </option>
              ))}
            </select>
          </div>
        </div>
        <Button
          onClick={() =>
            updateProfile.mutate(
              { name: name ?? profile?.name ?? "" },
              { onSuccess: () => toast.success("Profile saved") },
            )
          }
        >
          Save profile
        </Button>
      </div>

      <SectionLabel>Study day &amp; focus</SectionLabel>
      <div className="max-w-xl space-y-5 rounded-2xl border border-border bg-card p-6">
        <div className="space-y-1.5">
          <Label htmlFor="reset-time">Daily reset time</Label>
          <Input
            id="reset-time"
            type="time"
            value={settings.dailyResetTime}
            onChange={(event) => saveSetting({ dailyResetTime: event.target.value })}
          />
          <p className="text-xs text-muted-foreground">Sessions crossing this time are split between the two study days.</p>
        </div>
        <p className="text-xs text-muted-foreground">
          Focus protection lives on your dashboard and in Track Time now.
        </p>
      </div>

      <SectionLabel>Help</SectionLabel>
      <div className="flex max-w-xl flex-wrap gap-3 rounded-2xl border border-border bg-card p-6">
        <Button variant="outline" onClick={() => startTour()}>
          Replay tutorial
        </Button>
      </div>

      <SectionLabel>Danger zone</SectionLabel>
      <div className="flex max-w-xl flex-wrap gap-3 rounded-2xl border border-border bg-card p-6">
        <Button
          variant="outline"
          onClick={() => clearSchedule.mutate("all", { onSuccess: () => toast.success("Schedule cleared") })}
        >
          Clear schedule
        </Button>
        <Button
          variant="outline"
          onClick={() => clearExams.mutate("all", { onSuccess: () => toast.success("Exams cleared") })}
        >
          Clear exams
        </Button>
        <Button
          variant="outline"
          onClick={() => clearAssignments.mutate("all", { onSuccess: () => toast.success("Assignments cleared") })}
        >
          Clear assignments
        </Button>
      </div>
    </>
  );
}