"use client";
import { useState } from "react";
import Link from "next/link";
import { Award, ChevronRight, Copy, Gift, Globe2, Lock, MapPin, Sparkles } from "lucide-react";
import { LearnerPage } from "@/components/learner/shell";
import { SkillRadar } from "@/components/learner/widgets";
import { useLearnLeaderboard, useLearnProgress, useMyReferral } from "@/lib/hooks/use-learn";
import { usePointLevels } from "@/lib/hooks/use-point-levels";
import { useResolvedUIStrings, useUIString } from "@/lib/hooks/use-ui-strings";
import { UI_STRING_DEFAULTS } from "@/lib/ui-strings";
import type { BadgeCriteria } from "@/lib/types";
import { cn } from "@/lib/utils";

const medalColor: Record<number, string> = { 1: "#FFC542", 2: "#C7CBDB", 3: "#E0A672" };

// Badge criteria label text, as registry keys (Language Customisation)
// — mirrors badges-tab.tsx's own badgeCriteriaLabelKey.
const badgeCriteriaLabelKey: Record<BadgeCriteria, string> = {
  streak: "recognition.criteria_streak",
  category_complete: "recognition.criteria_category_complete",
  perfect_scores: "recognition.criteria_perfect_scores",
  team_rank_pct: "recognition.criteria_team_rank_pct",
  course_complete: "recognition.criteria_course_complete",
};

// Every renameable/translatable string on this page goes through this
// local `str()` resolver — same pattern as the Home/Calendar pages —
// rather than a separate useUIString() call per label.
function useStr() {
  const { data: resolvedStrings } = useResolvedUIStrings();
  return (key: string, vars?: Record<string, string | number>) => {
    let s = resolvedStrings?.[key] ?? UI_STRING_DEFAULTS[key] ?? key;
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v));
    return s;
  };
}

function StatsRow({ streak, completed, rank, str }: { streak: number; completed: number; rank: number; str: ReturnType<typeof useStr> }) {
  return (
    <div className="flex items-center justify-around p-4 bg-surface border border-line rounded-xl">
      <div className="text-center">
        <div className="font-head text-[22px] text-ink">{streak}</div>
        <div className="text-[11px] text-ink-faint">{str("learner_progress.day_streak")}</div>
      </div>
      <div className="w-px h-8 bg-line-soft" />
      <div className="text-center">
        <div className="font-head text-[22px] text-ink">{completed}</div>
        <div className="text-[11px] text-ink-faint">{str("course_status.completed")}</div>
      </div>
      <div className="w-px h-8 bg-line-soft" />
      <div className="text-center">
        <div className="font-head text-[22px] text-ink">{rank > 0 ? rank : "—"}</div>
        <div className="text-[11px] text-ink-faint">{str("learner_progress.org_rank")}</div>
      </div>
    </div>
  );
}

function SkillCard({ axes, str }: { axes: { label: string; value: number }[]; str: ReturnType<typeof useStr> }) {
  const weakest = axes.length
    ? axes.reduce((min, a) => (a.value < min.value ? a : min), axes[0])
    : null;
  return (
    <div className="flex flex-col items-center p-4 bg-surface border border-line rounded-xl">
      <div className="flex items-center justify-between w-full mb-1">
        <span className="font-head text-[14.5px] text-ink">{str("learner_progress.skill_profile")}</span>
      </div>
      {axes.length ? (
        <>
          <SkillRadar axes={axes} />
          {weakest && (
            <div className="flex items-start gap-2 px-3 py-2.5 w-full bg-amber-soft rounded-lg">
              <Sparkles size={13} className="text-amber mt-0.5 shrink-0" />
              <span className="text-[11.5px] text-ink leading-relaxed">
                {str("learner_progress.weakest_skill_hint", { label: weakest.label })}
              </span>
            </div>
          )}
        </>
      ) : (
        <div className="py-8 text-[12.5px] text-ink-faint text-center">
          {str("learner_progress.skill_profile_empty")}
        </div>
      )}
    </div>
  );
}

function CertsBlock({ certs, str }: { certs: { id: string; course_title: string; issued_at: string }[]; str: ReturnType<typeof useStr> }) {
  return (
    <div>
      <div className="font-head text-[14.5px] text-ink mb-2.5">{str("learner_progress.certificates")}</div>
      <div className="flex flex-col gap-2">
        {certs.map((c) => (
          <Link
            key={c.id} href={`/learn/certificates/${c.id}`}
            className="flex items-center gap-3 p-3 bg-surface border border-line rounded-[10px] active:opacity-80"
          >
            <div className="w-10 h-10 rounded-[9px] bg-amber-soft flex items-center justify-center shrink-0">
              <Award size={18} className="text-amber" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[13px] text-ink font-medium truncate">{c.course_title}</div>
              <div className="text-[11px] text-ink-faint">
                {str("learner_progress.earned_on", {
                  date: new Date(c.issued_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }),
                })}
              </div>
            </div>
            <ChevronRight size={15} className="text-ink-faint shrink-0" />
          </Link>
        ))}
        <div className="flex items-center gap-3 p-3 border border-dashed border-line rounded-[10px]">
          <div className="w-10 h-10 rounded-[9px] bg-line-soft flex items-center justify-center shrink-0">
            <Lock size={16} className="text-ink-faint" />
          </div>
          <span className="text-[12px] text-ink-faint">{str("learner_progress.cert_locked")}</span>
        </div>
      </div>
    </div>
  );
}

function BadgesBlock({ badges, str }: { badges: { id: string; name: string; criteria: string; value: string; color: string; earned: boolean }[]; str: ReturnType<typeof useStr> }) {
  return (
    <div>
      <div className="font-head text-[14.5px] text-ink mb-2.5">{str("learner_progress.badges")}</div>
      {badges.length ? (
        <div className="grid grid-cols-2 gap-2.5">
          {badges.map((b) => (
            <div
              key={b.id}
              className="flex flex-col items-center gap-1.5 p-4 rounded-xl"
              style={{
                background: b.earned ? b.color + "1a" : "var(--color-surface)",
                border: b.earned ? "1px solid transparent" : "1px solid var(--color-line)",
              }}
            >
              <Award size={22} color={b.earned ? b.color : "var(--color-ink-faint)"} />
              <span className={cn("text-[11.5px] text-center font-medium", b.earned ? "text-ink" : "text-ink-soft")}>{b.name}</span>
              <span className="text-[10px] text-ink-faint text-center">
                {str(badgeCriteriaLabelKey[b.criteria as BadgeCriteria] ?? "") || b.criteria} {b.value}
              </span>
            </div>
          ))}
        </div>
      ) : (
        <div className="py-8 text-[12.5px] text-ink-faint text-center bg-surface border border-line rounded-xl">
          {str("learner_progress.no_badges")}
        </div>
      )}
    </div>
  );
}

// Internal sentinel for "no team filter applied" — kept as a fixed,
// non-translated value so the filter's own comparison logic never
// depends on which language the dropdown's label happens to render in.
const ALL_TEAMS = "__all_teams__";

function ReferralCard({ str }: { str: ReturnType<typeof useStr> }) {
  const { data } = useMyReferral();
  const [copied, setCopied] = useState(false);

  if (!data) return null;

  const copy = () => {
    navigator.clipboard.writeText(data.code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="p-4 bg-surface border border-line rounded-xl mb-4">
      <div className="flex items-center gap-1.5 mb-2">
        <Gift size={14} className="text-primary" />
        <span className="text-[13px] font-semibold text-ink">{str("learner_progress.referral_title")}</span>
      </div>
      <p className="text-[12px] text-ink-faint mb-3">
        {data.points_per_referral > 0
          ? str("learner_progress.referral_subtitle", { points: data.points_per_referral })
          : str("learner_progress.referral_subtitle_no_points")}
      </p>
      <div className="flex items-center gap-2 mb-3">
        <div className="flex-1 rounded-md bg-paper px-3 py-2 font-head text-[14px] tracking-wide text-ink">{data.code}</div>
        <button
          type="button" onClick={copy}
          className="flex items-center gap-1.5 rounded-md border border-line px-3 py-2 text-[12px] font-medium text-ink-soft active:opacity-70"
        >
          <Copy size={13} /> {copied ? str("learner_progress.referral_copied") : str("learner_progress.referral_copy")}
        </button>
      </div>
      <div className="flex items-center gap-4 text-[11.5px] text-ink-faint">
        <span>{str("learner_progress.referral_count", { count: data.referral_count })}</span>
        <span>{str("learner_progress.referral_points_earned", { points: data.points_earned })}</span>
      </div>
    </div>
  );
}

function LeaderboardTab({ str }: { str: ReturnType<typeof useStr> }) {
  const { data: rows = [], isLoading } = useLearnLeaderboard();
  const { data: levels = [] } = usePointLevels();
  const [teamFilter, setTeamFilter] = useState(ALL_TEAMS);
  const [tierFilter, setTierFilter] = useState<string | null>(null);
  const [scope, setScope] = useState<"global" | "country">("global");

  const teams = Array.from(new Set(rows.map((r) => r.team_name).filter((t): t is string => !!t)));
  const me = rows.find((r) => r.is_me);
  const fullRanked = [...rows].sort((a, b) => (b.points || 0) - (a.points || 0));
  const myRank = me ? fullRanked.findIndex((r) => r.id === me.id) + 1 : 0;

  // Next tier up from mine — sorted levels ascending by min_points so
  // "the next one up" is just the first one still above my own total.
  const sortedLevels = [...levels].sort((a, b) => a.min_points - b.min_points);
  const nextLevel = sortedLevels.find((lv) => lv.min_points > (me?.points ?? 0));
  const pointsToNext = nextLevel ? nextLevel.min_points - (me?.points ?? 0) : null;

  // A learner only ever sees Global or their own country — not an
  // open-ended country picker, which is an admin-only concern.
  const ranked = rows
    .filter((r) => teamFilter === ALL_TEAMS || r.team_name === teamFilter)
    .filter((r) => !tierFilter || r.tier_name === tierFilter)
    .filter((r) => scope === "global" || (!!me?.country && r.country === me.country))
    .sort((a, b) => (b.points || 0) - (a.points || 0));

  return (
    <div className="max-w-[560px]">
      <div className="flex items-center justify-between mb-4 gap-3">
        <div className="text-[12.5px] text-ink-faint max-w-[300px]">
          {str("learner_progress.leaderboard_description")}
        </div>
        <select
          value={teamFilter} onChange={(e) => setTeamFilter(e.target.value)}
          className="text-[12.5px] border border-line rounded-md px-2 py-1.5 bg-surface shrink-0"
        >
          <option value={ALL_TEAMS}>{str("learner_progress.all_teams")}</option>
          {teams.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
      </div>

      {sortedLevels.length > 0 && (
        <div className="flex items-center gap-2 mb-2 overflow-x-auto">
          {sortedLevels.map((lv) => (
            <button
              key={lv.id} type="button" onClick={() => setTierFilter(tierFilter === lv.name ? null : lv.name)}
              className="flex flex-col items-center gap-1 shrink-0" title={lv.name}
            >
              <div
                className="w-10 h-10 rounded-full overflow-hidden flex items-center justify-center"
                style={{ background: lv.color + "22", outline: tierFilter === lv.name ? `2px solid ${lv.color}` : "none" }}
              >
                {lv.image_url ? <img src={lv.image_url} alt={lv.name} className="w-full h-full object-cover" /> : <Award size={16} color={lv.color} />}
              </div>
              <span className="text-[10px] text-ink-faint">{lv.name}</span>
            </button>
          ))}
        </div>
      )}

      <div className="flex items-center gap-1.5 mb-4 flex-wrap">
        <button type="button" onClick={() => setScope("global")} title={str("learner_progress.global")} className={cn("flex items-center gap-1 text-[11.5px] px-2 py-1 rounded-md", scope === "global" ? "bg-primary/10 text-primary" : "text-ink-faint")}><Globe2 size={13} /> {str("learner_progress.global")}</button>
        <button
          type="button" onClick={() => me?.country && setScope("country")} disabled={!me?.country}
          title={me?.country ? str("learner_progress.country") : str("learner_progress.country_not_set")}
          className={cn("flex items-center gap-1 text-[11.5px] px-2 py-1 rounded-md disabled:opacity-40", scope === "country" ? "bg-primary/10 text-primary" : "text-ink-faint")}
        >
          <MapPin size={13} /> {str("learner_progress.country")}
        </button>
        {tierFilter && (
          <button type="button" onClick={() => { setTierFilter(null); setScope("global"); }} className="text-[11px] text-primary underline ml-1">{str("learner_progress.clear_filter")}</button>
        )}
      </div>

      {me && (
        <div className="p-4 bg-surface border border-line rounded-xl mb-4">
          <div className="flex items-center gap-4 mb-2">
            <div className="text-[12.5px] text-ink-faint">{str("learner_progress.your_rank")} <span className="font-head text-[14px] text-ink">{myRank || "—"}</span></div>
            <div className="flex items-center gap-1 text-[13px] text-ink"><Award size={13} className="text-[#FFC542]" />{me.points.toLocaleString()} {str("learner_progress.points_suffix")}</div>
          </div>
          {nextLevel && pointsToNext !== null && (
            <>
              <div className="text-[11px] text-ink-faint mb-1">{str("learner_progress.progress_colon")} <span className="font-medium text-ink">{pointsToNext}</span> {str("learner_progress.pts_to", { name: nextLevel.name })}</div>
              <div className="h-1.5 bg-line-soft rounded-full overflow-hidden">
                <div className="h-full bg-primary" style={{ width: `${Math.min(100, (me.points / nextLevel.min_points) * 100)}%` }} />
              </div>
            </>
          )}
        </div>
      )}

      <ReferralCard str={str} />

      {isLoading && <div className="text-[12.5px] text-ink-faint">{str("common.loading")}</div>}
      <div className="flex flex-col gap-2">
        {ranked.map((u, i) => (
          <div
            key={u.id}
            className={cn("flex items-center gap-3 p-3 bg-surface border rounded-[10px]", u.is_me ? "border-primary" : "border-line")}
          >
            {i < 3 ? (
              <div className="w-7 h-7 rounded-full flex items-center justify-center shrink-0" style={{ background: medalColor[i + 1] }}>
                <Award size={14} className="text-white" />
              </div>
            ) : (
              <div className="w-7 text-center shrink-0">
                <span className="font-head text-[13px] text-ink-faint">{i + 1}</span>
              </div>
            )}
            <div className="flex-1 min-w-0">
              <div className="text-[13px] text-ink font-medium truncate">{u.name}{u.is_me && " (You)"}</div>
              <div className="text-[11px] text-ink-faint truncate">{u.team_name ?? "—"}{u.country ? ` · ${u.country}` : ""}</div>
            </div>
            {u.tier_name && (
              <span className="text-[10.5px] px-2 py-0.5 rounded-full shrink-0" style={{ background: (u.tier_color ?? "#778899") + "22", color: u.tier_color ?? "#778899" }}>
                {u.tier_name}
              </span>
            )}
            <span className="font-head text-[14px] text-ink shrink-0">{(u.points || 0).toLocaleString()}</span>
          </div>
        ))}
        {!isLoading && ranked.length === 0 && <div className="text-[12.5px] text-ink-faint">{str("learner_progress.no_one_yet")}</div>}
      </div>
    </div>
  );
}

export default function ProgressPage() {
  const [tab, setTab] = useState<"me" | "board">("me");
  const { data: progress, isLoading } = useLearnProgress();
  const str = useStr();
  const pageTitle = useUIString("learner_progress.page_title");

  return (
    <LearnerPage title={pageTitle}>
      <div className="flex p-1 mb-5 bg-line-soft rounded-[10px] w-full md:w-[320px]">
        {([["me", str("learner_progress.tab_my_progress")], ["board", str("learner_progress.tab_leaderboard")]] as const).map(([id, label]) => (
          <button
            key={id} type="button" onClick={() => setTab(id)}
            className={cn("flex-1 py-2 rounded-lg", tab === id && "bg-surface")}
          >
            <span className={cn("text-[12.5px]", tab === id ? "text-ink font-semibold" : "text-ink-faint")}>{label}</span>
          </button>
        ))}
      </div>

      {tab === "board" ? (
        <LeaderboardTab str={str} />
      ) : isLoading || !progress ? (
        <div className="text-[12.5px] text-ink-faint">{str("common.loading")}</div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          <div className="flex flex-col gap-5">
            <StatsRow streak={progress.streak} completed={progress.completed_courses} rank={progress.rank} str={str} />
            <SkillCard axes={progress.skills.map((s) => ({ label: s.name, value: s.value }))} str={str} />
          </div>
          <div className="flex flex-col gap-5">
            <CertsBlock certs={progress.certificates.map((c) => ({ id: c.id, course_title: c.course_title, issued_at: c.issued_at }))} str={str} />
            <BadgesBlock badges={progress.badges} str={str} />
          </div>
        </div>
      )}
    </LearnerPage>
  );
}
