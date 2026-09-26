import { createFileRoute } from "@tanstack/react-router";
import { PageTitle } from "@/components/AppShell";
import { CompetitionsExplorer } from "@/components/competitions/CompetitionsExplorer";
import { trackedExamsOf, useProfile, useUpdateProfile } from "@/lib/data";

export const Route = createFileRoute("/_authenticated/competitions")({
  head: () => ({
    meta: [
      { title: "Competitive exams — StudyPilot" },
      { name: "description", content: "Every major competitive exam mapped to your stream and goal, with dates, syllabus and prep tips." },
      { property: "og:title", content: "Competitive exams — StudyPilot" },
      { property: "og:description", content: "Exams matched to your stream and goal, with dates and prep tips." },
    ],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "CollectionPage",
          name: "Competitive exams",
          description:
            "A curated collection of major competitive exams with dates, difficulty, syllabus and preparation tips, filtered by stream and goal.",
          isPartOf: { "@id": "https://studypilotf2.lovable.app/#website" },
        }),
      },
    ],
  }),
  component: CompetitionsPage,
});

function CompetitionsPage() {
  const { data: profile } = useProfile();
  const updateProfile = useUpdateProfile();
  const tracked = trackedExamsOf(profile);

  return (
    <>
      <PageTitle
        title="Competitive exams"
        sub="Filtered to your stream and goal. Add an exam to your profile and its countdown shows on your dashboard — the planner factors it in too."
      />
      <CompetitionsExplorer
        goal={profile?.goal ?? "engineering"}
        stream={profile?.stream ?? "pcm"}
        year={profile?.comp_year ?? "2027"}
        tracked={tracked}
        onToggleTracked={(id) =>
          updateProfile.mutate({
            tracked_exams: tracked.includes(id) ? tracked.filter((x) => x !== id) : [...tracked, id],
          })
        }
        onProfileChange={(patch) => updateProfile.mutate(patch)}
      />
    </>
  );
}