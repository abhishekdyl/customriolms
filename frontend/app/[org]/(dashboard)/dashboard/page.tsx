"use client";

import { Fragment, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Sparkles, Plus, X } from "lucide-react";
import { Topbar } from "@/components/shell/topbar";
import { PageLoader } from "@/components/ui/loading";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PickUsersChecklist } from "@/components/shell/pick-users";
import { useTeams } from "@/lib/hooks/use-teams";
import { useUsers, useUpdateTeamMembership } from "@/lib/hooks/use-users";
import { useCourses, useAssignCourseToTeam } from "@/lib/hooks/use-courses";
import { useSkills } from "@/lib/hooks/use-skills";
import { useCurrentUser } from "@/lib/hooks/use-auth";
import { useLearnerProgress, useTeamSkillCoverage } from "@/lib/hooks/use-progress";
import { heatColor } from "@/lib/sample-data";
import { useResolvedUIStrings, useUIString } from "@/lib/hooks/use-ui-strings";
import { UI_STRING_DEFAULTS } from "@/lib/ui-strings";
import type { AppUser } from "@/lib/types";

function useStr() {
  const { data: resolvedStrings } = useResolvedUIStrings();
  return (key: string, vars?: Record<string, string | number>) => {
    let s = resolvedStrings?.[key] ?? UI_STRING_DEFAULTS[key] ?? key;
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v));
    return s;
  };
}

function StatBlock({
  label, value, suffix,
}: { label: string; value: string | number; suffix?: string }) {
  return (
    <div className="px-4 py-4 bg-surface border border-line rounded-lg">
      <div className="text-[12px] text-ink-soft">{label}</div>
      <div className="flex items-baseline gap-1.5 mt-1.5">
        <span className="font-head text-[24px] text-ink tabular-nums">{value}</span>
        {suffix && <span className="text-[13px] text-ink-faint">{suffix}</span>}
      </div>
    </div>
  );
}

/** Average progress_pct across a set of learners — 0 if none have anything assigned. */
function avgProgress(members: AppUser[], progressById: Map<string, { progress_pct: number }>): number {
  const pcts = members.map((m) => progressById.get(m.id)?.progress_pct ?? 0);
  return pcts.length ? Math.round(pcts.reduce((a, b) => a + b, 0) / pcts.length) : 0;
}

function OrgAdminDashboard() {
  const { data: teamsData, isLoading: teamsLoading } = useTeams();
  const { data: users, isLoading: usersLoading } = useUsers();
  const { data: skillsData, isLoading: skillsLoading } = useSkills();
  const { data: progressData, isLoading: progressLoading } = useLearnerProgress();
  const { data: coverageData } = useTeamSkillCoverage();
  const [search, setSearch] = useState("");
  const pageTitle = useUIString("page.org_dashboard");
  const str = useStr();

  // Everything below computes real stats from these four, so rendering
  // with them still undefined would show "0 active learners", "No teams
  // yet" etc. for a moment and then jump to the real numbers the instant
  // they land — a loader instead of that flash.
  const loading = teamsLoading || usersLoading || skillsLoading || progressLoading;

  const progressById = useMemo(
    () => new Map((progressData ?? []).map((p) => [p.user_id, p])),
    [progressData],
  );
  const coverageByTeam = useMemo(
    () => new Map((coverageData ?? []).map((c) => [c.team_id, c.scores])),
    [coverageData],
  );
  const learnersByTeam = useMemo(() => {
    const map = new Map<string, AppUser[]>();
    for (const u of users ?? []) {
      if (u.role !== "learner" || !u.team_id) continue;
      map.set(u.team_id, [...(map.get(u.team_id) ?? []), u]);
    }
    return map;
  }, [users]);

  const allLearners = (users ?? []).filter((u) => u.role === "learner");
  const activeLearners = allLearners.filter((u) => u.status === "active").length;
  const orgCompletion = avgProgress(allLearners, progressById);
  const notStarted = allLearners.reduce((n, u) => n + (progressById.get(u.id)?.not_started_count ?? 0), 0);

  const teams = teamsData ?? [];
  const skills = (skillsData ?? []).slice(0, 8);

  const rows = teams.map((t) => {
    const members = learnersByTeam.get(t.id) ?? [];
    return { id: t.id, name: t.name, members: t.member_count, completion: avgProgress(members, progressById) };
  });

  // The team furthest behind — a real, computed fact rather than a canned
  // "AI insight": lowest completion among teams that actually have a learner.
  const laggingTeam = rows.filter((r) => r.members > 0).sort((a, b) => a.completion - b.completion)[0];

  const q = search.trim().toLowerCase();
  const teamMatches = (name: string) => name.toLowerCase().includes(q);
  const skillMatch = q ? skills.some((s) => s.name.toLowerCase().includes(q)) : false;

  const filteredRows = !q ? rows : rows.filter((r) => teamMatches(r.name)).length > 0 || !skillMatch
    ? rows.filter((r) => teamMatches(r.name))
    : rows;
  const visibleSkills = !q ? skills : skills.filter((s) => !skillMatch || s.name.toLowerCase().includes(q));

  return (
    <div className="flex flex-col h-screen min-w-0 flex-1">
      <Topbar title={pageTitle} search={search} onSearch={setSearch} placeholder={str("dashboard.search_placeholder")} />

      {loading ? (
        <PageLoader />
      ) : (
      <div className="p-5 md:p-8 overflow-auto flex-1">
        <div className="grid gap-3 mb-6 grid-cols-2 md:grid-cols-3">
          <StatBlock label={str("dashboard.active_learners")} value={activeLearners} />
          <StatBlock label={str("dashboard.org_completion")} value={orgCompletion} suffix="%" />
          <StatBlock label={str("dashboard.not_started")} value={notStarted} />
        </div>

        {laggingTeam && laggingTeam.completion < 100 && (
          <div className="flex items-start gap-3 px-4 py-4 mb-6 bg-primary-soft border-l-[3px] border-primary rounded-md">
            <Sparkles size={16} className="text-primary mt-0.5 shrink-0" />
            <div>
              <div className="text-[13px] text-ink font-medium">{str("dashboard.lowest_completion")}</div>
              <div className="text-[13px] text-ink-soft mt-0.5">
                {str("dashboard.lowest_completion_detail", { team: laggingTeam.name, pct: laggingTeam.completion })}
              </div>
            </div>
          </div>
        )}

        <div className="mb-6 bg-surface border border-line rounded-lg">
          <div className="px-4 md:px-5 py-3.5 border-b border-line-soft">
            <span className="font-head text-[14.5px] text-ink">{str("dashboard.team_performance")}</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse min-w-[420px]">
              <thead>
                <tr>
                  {[str("dashboard.col_team"), str("dashboard.col_members"), str("dashboard.col_completion")].map((h) => (
                    <th key={h} className="text-left px-5 py-2.5 text-[11.5px] text-ink-faint font-medium border-b border-line-soft">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredRows.map((t) => (
                  <tr key={t.id}>
                    <td className="px-5 py-3 text-[13px] text-ink border-b border-line-soft">{t.name}</td>
                    <td className="px-5 py-3 text-[13px] text-ink-soft border-b border-line-soft tabular-nums">{t.members}</td>
                    <td className="px-5 py-3 border-b border-line-soft">
                      <div className="flex items-center gap-2">
                        <div className="w-[70px] h-[5px] bg-line-soft rounded-[3px]">
                          <div className="h-[5px] bg-primary rounded-[3px]" style={{ width: `${t.completion}%` }} />
                        </div>
                        <span className="text-[12.5px] text-ink-soft">{t.completion}%</span>
                      </div>
                    </td>
                  </tr>
                ))}
                {filteredRows.length === 0 && (
                  <tr><td colSpan={3} className="px-5 py-6 text-center text-[13px] text-ink-faint">
                    {teams.length === 0 ? str("dashboard.no_teams") : str("dashboard.no_teams_match", { query: search })}
                  </td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-surface border border-line rounded-lg">
          <div className="px-4 md:px-5 py-3.5 border-b border-line-soft">
            <span className="font-head text-[14.5px] text-ink">{str("dashboard.skill_coverage")}</span>
          </div>
          <div className="p-4 md:p-5 overflow-x-auto">
            {filteredRows.length === 0 || visibleSkills.length === 0 ? (
              <div className="py-4 text-center text-[13px] text-ink-faint">
                {skills.length === 0 ? str("dashboard.no_skills") : str("dashboard.no_results", { query: search })}
              </div>
            ) : (
              <div
                className="grid gap-1.5 min-w-[500px] md:min-w-0"
                style={{ gridTemplateColumns: `140px repeat(${visibleSkills.length}, minmax(80px, 96px))` }}
              >
                <div />
                {visibleSkills.map((s) => (
                  <div key={s.id} className="text-[11px] text-ink-faint text-center">{s.name}</div>
                ))}
                {filteredRows.map((t) => (
                  <Fragment key={t.id}>
                    <div className="text-[12.5px] text-ink flex items-center">{t.name}</div>
                    {visibleSkills.map((s) => {
                      const v = coverageByTeam.get(t.id)?.[s.id] ?? 0;
                      return (
                        <div key={s.id} className="rounded-[5px] h-[34px] flex items-center justify-center" style={{ background: heatColor(v) }}>
                          <span className={`text-[11.5px] tabular-nums ${v > 55 ? "text-white" : "text-ink"}`}>{v}</span>
                        </div>
                      );
                    })}
                  </Fragment>
                ))}
              </div>
            )}
            <div className="text-[10.5px] text-ink-faint mt-2 md:hidden">{str("dashboard.scroll_hint")}</div>
          </div>
        </div>
      </div>
      )}
    </div>
  );
}

/** One team a Team Lead manages — its own member list, "Assign course"
 * and "View report" (scoped to just this team), and the same
 * add/remove-member controls the Org Admin's Teams page has. A Team
 * Lead no longer needs to be a *member* of a team to show up here —
 * GET /teams already returns exactly what this lead manages (every
 * team in the org by default, or the subset their Org Admin picked —
 * see backend's User.managed_team_ids). */
function TeamLeadTeamCard({
  team, members, progressById, orgSlug, router,
}: {
  team: { id: string; name: string; member_count: number };
  members: AppUser[];
  progressById: Map<string, { progress_pct: number }>;
  orgSlug: string | null | undefined;
  router: ReturnType<typeof useRouter>;
}) {
  const { data: allUsers } = useUsers();
  const updateMembership = useUpdateTeamMembership();
  const [selectedCandidates, setSelectedCandidates] = useState<string[]>([]);
  const [assigningCourse, setAssigningCourse] = useState(false);
  const str = useStr();
  // A learner can be a member of 2+ teams — team_ids is the real,
  // possibly-several membership list; team_id is just their primary.
  const candidates = (allUsers ?? []).filter((u) => !(u.team_ids ?? (u.team_id ? [u.team_id] : [])).includes(team.id));

  const addSelected = () => {
    updateMembership.mutate(
      { user_ids: selectedCandidates, team_id: team.id, action: "add" },
      { onSuccess: () => setSelectedCandidates([]) },
    );
  };

  return (
    <div className="mb-5 rounded-lg border border-line bg-surface">
      <div className="flex items-center justify-between border-b border-line-soft px-4 py-3">
        <div>
          <span className="font-head text-[14.5px] text-ink">{team.name}</span>
          <span className="ml-2 text-[11.5px] text-ink-faint">{str("dashboard.members_count", { count: team.member_count })}</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => router.push(orgSlug ? `/${orgSlug}/reports?team=${team.id}` : "/reports")}
            className="rounded-md border border-line px-2.5 py-1.5 text-[11.5px] text-ink-soft hover:bg-paper"
          >
            {str("dashboard.view_report")}
          </button>
          <button
            onClick={() => setAssigningCourse(true)}
            className="flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5"
          >
            <Plus size={12} className="text-white" />
            <span className="text-[11.5px] font-medium text-white">{str("dashboard.assign_course")}</span>
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-2 p-4">
        {members.map((u) => {
          const progress = progressById.get(u.id)?.progress_pct ?? 0;
          return (
            <div key={u.id} className="flex items-center gap-3 rounded-lg border border-line p-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-soft">
                <span className="font-head text-[11px] text-primary">
                  {u.full_name.split(" ").map((n) => n[0]).join("")}
                </span>
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[13px] font-medium text-ink">{u.full_name}</div>
                <div className="text-[11.5px] capitalize text-ink-faint">{u.role.replace("_", " ")}</div>
              </div>
              {u.role === "learner" && (
                <>
                  <div className="flex w-[70px] items-center gap-1.5">
                    <div className="h-[5px] flex-1 rounded-[3px] bg-line-soft">
                      <div
                        className={`h-[5px] rounded-[3px] ${progress < 30 ? "bg-danger" : "bg-success"}`}
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                  </div>
                  <span className="w-[34px] text-right text-[11.5px] text-ink-faint">{progress}%</span>
                </>
              )}
              <button
                title={str("dashboard.remove_from_team")}
                onClick={() => updateMembership.mutate({ user_ids: [u.id], team_id: team.id, action: "remove" })}
                disabled={updateMembership.isPending}
                className="shrink-0 text-ink-faint hover:text-danger"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
        {members.length === 0 && (
          <div className="text-[12.5px] text-ink-faint">{str("dashboard.no_team_members")}</div>
        )}

        <div className="mt-1">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[11px] text-ink-faint">{str("dashboard.add_to_team")}</span>
            {selectedCandidates.length > 0 && (
              <button
                disabled={updateMembership.isPending}
                onClick={addSelected}
                className="rounded-md bg-primary px-3 py-1.5 text-[11.5px] font-medium text-white disabled:opacity-50"
              >
                {updateMembership.isPending ? str("dashboard.adding") : str("dashboard.add_selected", { count: selectedCandidates.length })}
              </button>
            )}
          </div>
          <PickUsersChecklist
            candidates={candidates}
            selected={selectedCandidates}
            onToggle={(id) => setSelectedCandidates((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))}
          />
        </div>
      </div>

      {assigningCourse && <AssignCourseDialog teamId={team.id} teamName={team.name} onClose={() => setAssigningCourse(false)} />}
    </div>
  );
}

/** Published-courses-only picker (a Team Lead never even sees a draft —
 * GET /courses already filters it out server-side) — selecting one
 * enrols this whole team into it via the same POST /courses/{id}/assign
 * the Org Admin's course page uses, scoped to just this one team. */
function AssignCourseDialog({ teamId, teamName, onClose }: { teamId: string; teamName: string; onClose: () => void }) {
  const { data: courses, isLoading } = useCourses();
  const assignToTeam = useAssignCourseToTeam();
  const [assignedId, setAssignedId] = useState<string | null>(null);
  const str = useStr();

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{str("dashboard.assign_course_to", { team: teamName })}</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-3 p-6">
          {isLoading && <p className="text-sm text-ink-faint">{str("dashboard.loading_courses")}</p>}
          {!isLoading && (courses ?? []).length === 0 && (
            <p className="text-sm text-ink-faint">{str("dashboard.no_published_courses")}</p>
          )}
          <div className="flex max-h-[320px] flex-col gap-1.5 overflow-y-auto">
            {courses?.map((c) => {
              const alreadyAssigned = assignedId === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  disabled={assignToTeam.isPending}
                  onClick={() => assignToTeam.mutate({ course_id: c.id, team_id: teamId }, { onSuccess: () => setAssignedId(c.id) })}
                  className={`flex items-center justify-between rounded-lg border p-3 text-left text-sm disabled:opacity-60 ${
                    alreadyAssigned ? "border-success bg-success-soft" : "border-line hover:border-primary hover:bg-primary-soft"
                  }`}
                >
                  <div>
                    <div className="font-medium text-ink">{c.title}</div>
                    <div className="text-xs text-ink-faint">{str("course_status.modules_suffix", { count: c.module_count })}</div>
                  </div>
                  {alreadyAssigned && <span className="text-xs font-medium text-success">{str("dashboard.assigned_check")}</span>}
                </button>
              );
            })}
          </div>
          <div className="flex justify-end">
            <Button type="button" variant="ghost" onClick={onClose}>{str("dashboard.close")}</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function TeamLeadDashboard() {
  const router = useRouter();
  const { data: currentUser } = useCurrentUser();
  const pageTitle = useUIString("nav.my_team");
  const str = useStr();
  // Already scoped server-side to exactly what this Team Lead manages —
  // every team in the org by default, or their Org Admin's chosen
  // subset (see GET /teams and User.managed_team_ids).
  const { data: teamsData, isLoading: teamsLoading } = useTeams();
  const { data: users, isLoading: usersLoading } = useUsers();
  const { data: progressData, isLoading: progressLoading } = useLearnerProgress();
  const loading = teamsLoading || usersLoading || progressLoading;

  const progressById = useMemo(
    () => new Map((progressData ?? []).map((p) => [p.user_id, p])),
    [progressData],
  );
  const teams = teamsData ?? [];
  const membersByTeam = useMemo(() => {
    const map = new Map<string, AppUser[]>();
    // A learner can be a member of 2+ teams — team_ids is the real,
    // possibly-several membership list; team_id is just their primary.
    for (const t of teams) map.set(t.id, (users ?? []).filter((u) => (u.team_ids ?? (u.team_id ? [u.team_id] : [])).includes(t.id)));
    return map;
  }, [teams, users]);
  // Dedupe by user id — a learner who's a member of 2+ of this Team
  // Lead's managed teams should only count once toward the aggregate
  // stats below (each still gets their own card under every team they
  // belong to; this is just the "across all my teams" summary).
  const allMembers = useMemo(() => {
    const byId = new Map<string, AppUser>();
    for (const t of teams) for (const u of membersByTeam.get(t.id) ?? []) byId.set(u.id, u);
    return Array.from(byId.values());
  }, [teams, membersByTeam]);
  const allLearners = useMemo(() => allMembers.filter((u) => u.role === "learner"), [allMembers]);

  const memberCount = allMembers.length;
  const completion = avgProgress(allLearners, progressById);
  const notStarted = allLearners.reduce((n, u) => n + (progressById.get(u.id)?.not_started_count ?? 0), 0);
  const notStartedLearners = allLearners.filter((u) => {
    const p = progressById.get(u.id);
    return p && p.assigned_count > 0 && p.progress_pct === 0;
  });

  return (
    <div className="flex flex-col h-screen min-w-0 flex-1">
      <Topbar title={pageTitle} />

      {loading ? (
        <PageLoader />
      ) : (
      <div className="p-5 md:p-8 overflow-auto flex-1">
        <div className="grid gap-3 mb-6 grid-cols-2 md:grid-cols-3">
          <StatBlock label={str("dashboard.team_members")} value={memberCount} />
          <StatBlock label={str("dashboard.team_completion")} value={completion} suffix="%" />
          <StatBlock label={str("dashboard.not_started")} value={notStarted} />
        </div>

        {notStartedLearners.length > 0 && (
          <div className="flex items-start gap-3 px-4 py-4 mb-6 bg-amber-soft border-l-[3px] border-amber rounded-md">
            <Sparkles size={16} className="text-amber mt-0.5 shrink-0" />
            <div className="text-[13px] text-ink-soft">
              {str("dashboard.nudge_notice", { n: notStartedLearners.length, total: memberCount })}
            </div>
          </div>
        )}

        <div className="mb-3 flex items-center justify-between">
          <span className="font-head text-[14.5px] text-ink">{str("dashboard.your_teams")}</span>
          {teams.length > 0 && (
            <button
              onClick={() => router.push(currentUser?.org_slug ? `/${currentUser.org_slug}/reports` : "/reports")}
              className="text-[11.5px] text-primary"
            >
              {str("dashboard.view_combined_report")}
            </button>
          )}
        </div>

        {teams.map((t) => (
          <TeamLeadTeamCard
            key={t.id} team={t} members={membersByTeam.get(t.id) ?? []} progressById={progressById}
            orgSlug={currentUser?.org_slug} router={router}
          />
        ))}
        {teams.length === 0 && (
          <p className="text-[11.5px] text-ink-faint">
            {str("dashboard.no_managed_teams")}
          </p>
        )}
      </div>
      )}
    </div>
  );
}

export default function DashboardPage() {
  const { data: currentUser, isLoading } = useCurrentUser();
  // Without this, every admin briefly sees the ORG-wide dashboard flash
  // before flipping to their real Team Lead view the instant currentUser
  // resolves — wait for the role to actually be known first.
  if (isLoading || !currentUser) return <PageLoader />;
  if (currentUser.role === "team_lead") return <TeamLeadDashboard />;
  return <OrgAdminDashboard />;
}
