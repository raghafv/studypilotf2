import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { PageTitle } from "@/components/AppShell";
import { Input } from "@/components/ui/input";
import { useIsAdmin } from "@/lib/data";
import { listRoster } from "@/lib/admin.functions";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({
    meta: [
      { title: "Admin roster — StudyPilot" },
      { name: "description", content: "Internal StudyPilot admin roster of registered students, verification status and signup dates." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Admin roster — StudyPilot" },
      { property: "og:description", content: "Internal StudyPilot student roster for admins." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AdminPage,
});

const fmt = (d: string | null) =>
  d ? new Date(d).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" }) : "—";

function AdminPage() {
  const { data: isAdmin, isLoading } = useIsAdmin();
  const fetchRoster = useServerFn(listRoster);
  const roster = useQuery({ queryKey: ["admin-roster"], queryFn: () => fetchRoster(), enabled: !!isAdmin });
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<"all" | "verified" | "unverified">("all");

  const rows = useMemo(() => {
    const list = roster.data ?? [];
    return list.filter(
      (u) =>
        (filter === "all" || (filter === "verified") === u.verified) &&
        (u.email ?? "").toLowerCase().includes(q.toLowerCase()),
    );
  }, [roster.data, q, filter]);

  if (isLoading) return <p className="text-sm text-muted-foreground">Checking access…</p>;
  if (!isAdmin) return <PageTitle title="Admin" sub="You don't have access to this area." />;

  const all = roster.data ?? [];
  const verified = all.filter((u) => u.verified).length;
  const week = all.filter((u) => Date.now() - new Date(u.createdAt).getTime() < 7 * 864e5).length;

  return (
    <>
      <PageTitle title="Student roster" sub="Everyone who has signed up for StudyPilot." />
      <div className="grid gap-4 sm:grid-cols-3">
        {[
          { label: "Total students", value: all.length },
          { label: "Verified", value: verified },
          { label: "Joined this week", value: week },
        ].map((r) => (
          <div key={r.label} className="rounded-2xl border border-border bg-card p-5">
            <div className="section-label">{r.label}</div>
            <div className="mt-1 font-display text-3xl font-extrabold">{r.value}</div>
          </div>
        ))}
      </div>
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <Input placeholder="Search email…" value={q} onChange={(e) => setQ(e.target.value)} className="max-w-xs" />
        {(["all", "verified", "unverified"] as const).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`rounded-full border px-3 py-1 text-sm capitalize ${filter === f ? "bg-foreground text-background" : "border-border text-muted-foreground"}`}
          >
            {f}
          </button>
        ))}
      </div>
      <div className="mt-4 overflow-x-auto rounded-2xl border border-border bg-card">
        {roster.isLoading ? (
          <p className="p-5 text-sm text-muted-foreground">Loading students…</p>
        ) : roster.error ? (
          <p className="p-5 text-sm text-destructive">Couldn't load the roster.</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-left text-muted-foreground">
              <tr className="border-b border-border">
                <th className="p-3 font-medium">Email</th>
                <th className="p-3 font-medium">Status</th>
                <th className="p-3 font-medium">Sign-in</th>
                <th className="p-3 font-medium">Joined</th>
                <th className="p-3 font-medium">Last active</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((u) => (
                <tr key={u.id} className="border-b border-border last:border-0">
                  <td className="p-3">{u.email ?? "—"}</td>
                  <td className="p-3">
                    <span className={`rounded-full px-2 py-0.5 text-xs ${u.verified ? "bg-foreground text-background" : "border border-border text-muted-foreground"}`}>
                      {u.verified ? "Verified" : "Unverified"}
                    </span>
                  </td>
                  <td className="p-3 capitalize text-muted-foreground">{u.provider}</td>
                  <td className="p-3 text-muted-foreground">{fmt(u.createdAt)}</td>
                  <td className="p-3 text-muted-foreground">{fmt(u.lastSignInAt)}</td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr><td colSpan={5} className="p-5 text-muted-foreground">No students match.</td></tr>
              )}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
