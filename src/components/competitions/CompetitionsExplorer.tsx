import { useMemo, useState } from "react";
import { COMP_EXAMS, REG_INFO, type CompExam } from "@/data/comp-exams";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type Props = {
  goal: string;
  stream: string;
  year: string;
  tracked: string[];
  onToggleTracked: (id: string) => void;
  onProfileChange: (patch: { goal?: string; stream?: string; comp_year?: string }) => void;
};

const GOAL_NOTES: Record<string, Record<string, string>> = {
  engineering: {
    pcm: "You're eligible for JEE, BITSAT, VITEEE, COMEDK, MHT CET, SRMJEEE and all major engineering entrances.",
    pcmb: "You can sit all engineering exams. You also have NEET as a backup option.",
    pcb: "Your PCB stream limits most engineering exams. NEET (Medical) is your primary path. Some colleges accept PCB for Biotech/Biomed.",
    default: "Select your stream to see eligibility details.",
  },
  medical: {
    pcb: "You're fully eligible for NEET, AIIMS, MHT CET (Pharma) — the standard medical pathway.",
    pcmb: "You have both medical (NEET/AIIMS) and engineering (JEE) as options — a very flexible position!",
    pcm: "PCM students cannot appear for NEET without Biology. Consider if you can add Biology as an additional subject.",
    default: "NEET is mandatory for all medical admissions in India.",
  },
  commerce: {
    commerce: "Great! CUET (B.Com), IPMAT (IIM), CAT (after graduation), CLAT are all open to you.",
    humanities: "CLAT, CUET, IPMAT (some), CAT are accessible. Your strong analytical skills help in law and management.",
    default: "Commerce and Law exams are open to most streams. Check individual eligibility.",
  },
  law: {
    default: "CLAT is open to all streams. Your Class 12 stream doesn't matter — focus on English and GK.",
  },
  design: {
    default: "NID and NIFT are open to all streams. Creative aptitude matters more than your subjects.",
  },
  all: {
    default: "Showing all exams across all streams and goals.",
  },
};

const STREAM_LABELS: Record<string, string> = {
  pcm: "PCM",
  pcb: "PCB",
  pcmb: "PCMB",
  commerce: "Commerce",
  humanities: "Humanities",
};

const DIFFICULTY_LABELS = ["", "Easy", "Easy-Med", "Moderate", "Hard", "Very Hard"];

function getEligibilityNote(goal: string, stream: string) {
  const notes: Record<string, string> = GOAL_NOTES[goal] ?? GOAL_NOTES["all"] ?? {};
  return notes[stream] ?? notes["default"] ?? "";
}

function daysUntil(dateStr: string) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(dateStr);
  target.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

function formatDate(dateStr: string) {
  const d = new Date(dateStr);
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

function DifficultyDots({ value }: { value: number }) {
  return (
    <div className="flex items-center gap-1">
      {Array.from({ length: 5 }, (_, i) => (
        <span
          key={i}
          className={`h-1.5 w-1.5 rounded-full ${i < value ? "bg-primary" : "bg-border"}`}
        />
      ))}
    </div>
  );
}

const YEARS = ["2026", "2027", "2028", "2029", "2030", "2031", "all"];

export function CompetitionsExplorer({
  goal,
  stream,
  year,
  tracked,
  onToggleTracked,
  onProfileChange,
}: Props) {
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("All");
  const [selected, setSelected] = useState<CompExam | null>(null);

  const profileFiltered = useMemo(() => {
    const q = search.toLowerCase().trim();
    return COMP_EXAMS.filter((e) => {
      const goalMatch = goal === "all" || e.goals.includes(goal) || e.goals.includes("all");
      const streamMatch = e.streams.includes(stream);
      const yearMatch = year === "all" || e.date.startsWith(year);
      const searchMatch =
        !q ||
        e.name.toLowerCase().includes(q) ||
        e.body.toLowerCase().includes(q) ||
        e.type.toLowerCase().includes(q) ||
        e.desc.toLowerCase().includes(q) ||
        e.colleges.toLowerCase().includes(q);
      return goalMatch && streamMatch && yearMatch && searchMatch;
    }).sort((a, b) => a.date.localeCompare(b.date));
  }, [goal, stream, year, search]);

  const types = useMemo(
    () => ["All", ...Array.from(new Set(profileFiltered.map((e) => e.type)))],
    [profileFiltered]
  );

  const finalList = useMemo(
    () => (typeFilter === "All" ? profileFiltered : profileFiltered.filter((e) => e.type === typeFilter)),
    [profileFiltered, typeFilter]
  );

  const note = getEligibilityNote(goal, stream);

  return (
    <div className="space-y-6">
      <Card className="panel">
        <CardHeader>
          <CardTitle className="font-display text-lg">Your Profile</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <label className="section-label">Goal</label>
              <Select value={goal} onValueChange={(v) => onProfileChange({ goal: v })}>
                <SelectTrigger>
                  <SelectValue placeholder="Select goal" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="engineering">Engineering</SelectItem>
                  <SelectItem value="medical">Medical</SelectItem>
                  <SelectItem value="commerce">Commerce</SelectItem>
                  <SelectItem value="law">Law</SelectItem>
                  <SelectItem value="design">Design</SelectItem>
                  <SelectItem value="all">All</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <label className="section-label">Stream</label>
              <Select value={stream} onValueChange={(v) => onProfileChange({ stream: v })}>
                <SelectTrigger>
                  <SelectValue placeholder="Select stream" />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(STREAM_LABELS).map(([value, label]) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <label className="section-label">Year</label>
              <Select value={year} onValueChange={(v) => onProfileChange({ comp_year: v })}>
                <SelectTrigger>
                  <SelectValue placeholder="Select year" />
                </SelectTrigger>
                <SelectContent>
                  {YEARS.map((y) => (
                    <SelectItem key={y} value={y}>
                      {y === "all" ? "All years" : y}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="rounded-lg border-l-4 border-primary bg-surface px-4 py-3 text-sm text-muted-foreground">
            {note}
          </div>
        </CardContent>
      </Card>

      <div className="space-y-4">
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search exams, bodies, colleges…"
          className="max-w-md"
        />

        <div className="flex flex-wrap items-center gap-2">
          {types.map((t) => (
            <button
              key={t}
              onClick={() => setTypeFilter(t)}
              className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                typeFilter === t
                  ? "border-primary bg-primary-soft text-primary"
                  : "border-border bg-surface text-muted-foreground hover:bg-elevated"
              }`}
            >
              {t}
            </button>
          ))}
          <span className="ml-auto text-xs text-muted-foreground">
            {finalList.length} exam{finalList.length === 1 ? "" : "s"} match your profile
          </span>
        </div>

        <div className="space-y-3">
          {finalList.length === 0 && (
            <div className="panel py-10 text-center text-sm text-muted-foreground">
              No exams match this filter.
            </div>
          )}
          {finalList.map((exam) => {
            const days = daysUntil(exam.date);
            const past = days < 0;
            const isTracked = tracked.includes(exam.id);
            return (
              <div
                key={exam.id}
                className={`panel flex w-full items-start justify-between gap-4 p-4 text-left transition-transform hover:-translate-y-0.5 hover:shadow-md ${
                  past ? "opacity-60" : ""
                } ${isTracked ? "ring-1 ring-primary" : ""}`}
              >
                <button
                  type="button"
                  onClick={() => setSelected(exam)}
                  className="min-w-0 flex-1 space-y-1.5 text-left"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-sm font-semibold">{exam.name}</span>
                    <Badge variant="secondary" className="text-[10px]">
                      {exam.body}
                    </Badge>
                    <Badge variant="outline" className="text-[10px]">
                      {exam.type}
                    </Badge>
                    {exam.tentative && (
                      <span className="rounded-full border border-warning/40 bg-warning/10 px-2 py-0.5 text-[10px] font-mono text-warning">
                        tentative
                      </span>
                    )}
                  </div>
                  <p className="line-clamp-1 text-xs text-muted-foreground">{exam.desc}</p>
                  {REG_INFO[exam.id] && (
                    <p className="text-[11px] font-medium text-foreground">{REG_INFO[exam.id]!.window}</p>
                  )}
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
                      Difficulty
                    </span>
                    <DifficultyDots value={exam.difficulty} />
                  </div>
                </button>
                <div className="flex flex-shrink-0 flex-col items-end gap-1 text-right">
                  <span className="font-mono text-xs text-foreground">{formatDate(exam.date)}</span>
                  <span
                    className={`text-[11px] font-medium ${
                      past
                        ? "text-muted-foreground"
                        : days < 30
                        ? "text-destructive"
                        : days < 90
                        ? "text-warning"
                        : "text-success"
                    }`}
                  >
                    {past ? "past" : `in ${days} days`}
                  </span>
                  <Button
                    size="sm"
                    variant={isTracked ? "default" : "outline"}
                    className="mt-1"
                    onClick={() => onToggleTracked(exam.id)}
                  >
                    {isTracked ? "Tracking ✓" : "Add to profile"}
                  </Button>
                  {REG_INFO[exam.id] && (
                    <Button size="sm" variant="secondary" asChild>
                      <a href={REG_INFO[exam.id]!.url} target="_blank" rel="noopener noreferrer">Register ↗</a>
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <Dialog open={!!selected} onOpenChange={(open) => !open && setSelected(null)}>
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
          {selected && (
            <>
              <DialogHeader>
                <DialogTitle className="font-display text-xl">{selected.name}</DialogTitle>
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <span>{selected.body}</span>
                  <span>·</span>
                  <span>{selected.type}</span>
                  <span>·</span>
                  <span className="font-mono">{formatDate(selected.date)}</span>
                  {selected.tentative && (
                    <span className="rounded-full border border-warning/40 bg-warning/10 px-2 py-0.5 font-mono text-warning">
                      tentative
                    </span>
                  )}
                </div>
              </DialogHeader>

              <div className="space-y-5 pt-2">
                <Button
                  variant={tracked.includes(selected.id) ? "default" : "outline"}
                  onClick={() => onToggleTracked(selected.id)}
                >
                  {tracked.includes(selected.id)
                    ? "Tracking — remove from profile"
                    : "Add to my profile"}
                </Button>

                {REG_INFO[selected.id] && (
                  <div className="rounded-lg border border-border bg-surface p-3 text-sm">
                    <div className="section-label">Registration</div>
                    <p className="mt-1">{REG_INFO[selected.id]!.window}</p>
                    <a className="mt-1 inline-block font-medium underline" href={REG_INFO[selected.id]!.url} target="_blank" rel="noopener noreferrer">Open official form ↗</a>
                  </div>
                )}

                <div className="flex items-center gap-3">
                  <span className="section-label">Difficulty</span>
                  <DifficultyDots value={selected.difficulty} />
                  <span className="text-xs text-muted-foreground">
                    {DIFFICULTY_LABELS[selected.difficulty]}
                  </span>
                </div>

                <p className="text-sm leading-relaxed text-muted-foreground">{selected.desc}</p>

                <div className="space-y-2">
                  <div className="section-label">Syllabus</div>
                  <div className="rounded-lg border border-border bg-surface p-3">
                    {selected.syllabus.split("\n").map((line, i) => (
                      <div
                        key={i}
                        className="border-b border-border/60 py-1.5 text-xs text-muted-foreground last:border-none"
                      >
                        {line}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="section-label">Colleges You Can Get</div>
                  <div className="rounded-lg border border-success/30 bg-success/10 p-3 text-xs text-foreground">
                    {selected.colleges}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="section-label">Tips</div>
                  <div className="rounded-lg border border-border bg-surface p-3 text-xs text-muted-foreground">
                    {selected.tips}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="section-label">Difficulty Note</div>
                  <div className="rounded-lg border-l-4 border-primary bg-surface p-3 text-xs text-muted-foreground">
                    {selected.difficultyNote}
                  </div>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
