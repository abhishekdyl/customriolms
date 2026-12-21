"use client";
import { useEffect, useState } from "react";
import { Award, Globe2, MapPin, Settings2 } from "lucide-react";
import { PageLoader } from "@/components/ui/loading";
import { Label } from "@/components/ui/label";
import { useAdminLeaderboard } from "@/lib/hooks/use-point-rules";
import { usePointLevels } from "@/lib/hooks/use-point-levels";
import { useMyOrg, useUpdateMyOrg } from "@/lib/hooks/use-orgs";
import { PointsRulesPanel } from "./points-rules-panel";
import { LevelsPanel } from "./levels-panel";
import { useResolvedUIStrings } from "@/lib/hooks/use-ui-strings";
import { UI_STRING_DEFAULTS } from "@/lib/ui-strings";

function useStr() {
  const { data: resolvedStrings } = useResolvedUIStrings();
  return (key: string, vars?: Record<string, string | number>) => {
    let s = resolvedStrings?.[key] ?? UI_STRING_DEFAULTS[key] ?? key;
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v));
    return s;
  };
}

const medal: Record<number, string> = { 0: "#FFC542", 1: "#C7CBDB", 2: "#E0A672" };

function ReferralSettingsPanel() {
  const { data: org } = useMyOrg();
  const update = useUpdateMyOrg();
  const [points, setPoints] = useState("0");
  const str = useStr();

  // Seeded from the fetched org once it loads — same "plain useState,
  // filled via useEffect" convention used elsewhere in this app to
  // avoid flashing a stale/default value before the real one arrives.
  useEffect(() => {
    if (org) setPoints(String(org.referral_points));
  }, [org]);

  const dirty = org != null && Number(points || 0) !== org.referral_points;

  const save = () => {
    const n = Math.max(0, Math.min(100_000, Number(points) || 0));
    update.mutate({ referral_points: n });
  };

  return (
    <div>
      <p className="text-[12px] text-ink-faint mb-3">{str("recognition.referral_points_hint")}</p>
      <div className="flex items-center gap-2">
        <Label className="text-[12.5px] text-ink shrink-0">{str("recognition.referral_points_label")}</Label>
        <input
          type="number" min={0} max={100_000} value={points}
          onChange={(e) => setPoints(e.target.value)}
          className="w-24 text-[12.5px] border border-line rounded-md px-2 py-1 bg-paper"
        />
        <button
          type="button" onClick={save} disabled={!dirty || update.isPending}
          className="text-[12px] font-medium text-white bg-primary rounded-md px-3 py-1.5 disabled:opacity-40"
        >
          {update.isSuccess && !dirty ? str("recognition.referral_saved") : str("recognition.referral_save")}
        </button>
      </div>
    </div>
  );
}

function SettingsPanel() {
  // Levels/Tiers is what the admin lands on — Points rules and Referral
  // are a step away via the toggle, since levels is the more frequent edit.
  const [tab, setTab] = useState<"levels" | "rules" | "referral">("levels");
  const str = useStr();
  return (
    <div className="mb-4 bg-surface border border-line rounded-[10px] p-4">
      <div className="flex items-center gap-1 mb-4 border-b border-line pb-2">
        {([["levels", str("recognition.levels_tiers")], ["rules", str("recognition.points_rules")], ["referral", str("recognition.referral_tab")]] as const).map(([id, label]) => (
          <button
            key={id} type="button" onClick={() => setTab(id)}
            className={`px-2.5 py-1 rounded-md text-[12px] font-medium ${tab === id ? "bg-primary/10 text-primary" : "text-ink-soft"}`}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === "levels" && <LevelsPanel />}
      {tab === "rules" && <PointsRulesPanel />}
      {tab === "referral" && <ReferralSettingsPanel />}
    </div>
  );
}

export function LeaderboardTab({ query = "" }: { query?: string }) {
  const { data: rows = [], isLoading } = useAdminLeaderboard();
  const { data: levels = [] } = usePointLevels();
  const [tierFilter, setTierFilter] = useState<string | null>(null);
  const [scope, setScope] = useState<"global" | "country">("global");
  const [countryFilter, setCountryFilter] = useState("");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const str = useStr();

  if (isLoading) return <PageLoader />;

  const countries = Array.from(new Set(rows.map((r) => r.country).filter((c): c is string => !!c))).sort();

  const ranked = rows
    .filter((u) => !tierFilter || u.tier_name === tierFilter)
    .filter((u) => scope === "global" || !countryFilter || u.country === countryFilter)
    .filter((u) => u.name.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => b.points - a.points || a.name.localeCompare(b.name));

  return (
    <div className="max-w-[640px]">
      <div className="flex items-center justify-between gap-3 mb-3">
        <p className="text-[12.5px] text-ink-faint max-w-[280px]">
          {str("recognition.ranked_by_points")}
        </p>
        <button
          type="button" onClick={() => setSettingsOpen((v) => !v)}
          className="flex items-center gap-1.5 text-[12px] text-ink-soft border border-line rounded-md px-2.5 py-1.5 active:opacity-70 shrink-0"
        >
          <Settings2 size={13} /> {str("recognition.points_settings")}
        </button>
      </div>

      {settingsOpen && <SettingsPanel />}

      {levels.length > 0 && (
        <div className="flex items-center gap-2 mb-2 overflow-x-auto">
          {levels.map((lv) => (
            <button
              key={lv.id} type="button" onClick={() => setTierFilter(tierFilter === lv.name ? null : lv.name)}
              className="flex flex-col items-center gap-1 shrink-0"
              title={lv.name}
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

      <div className="flex items-center gap-1.5 mb-3 flex-wrap">
        <button type="button" onClick={() => setScope("global")} title={str("recognition.global_scope")} className={`flex items-center gap-1 text-[11.5px] px-2 py-1 rounded-md ${scope === "global" ? "bg-primary/10 text-primary" : "text-ink-faint"}`}><Globe2 size={13} /> {str("recognition.global_scope")}</button>
        <button type="button" onClick={() => setScope("country")} title={str("recognition.country_scope")} className={`flex items-center gap-1 text-[11.5px] px-2 py-1 rounded-md ${scope === "country" ? "bg-primary/10 text-primary" : "text-ink-faint"}`}><MapPin size={13} /> {str("recognition.country_scope")}</button>
        {scope === "country" && (
          <select value={countryFilter} onChange={(e) => setCountryFilter(e.target.value)} className="text-[11.5px] border border-line rounded-md px-1.5 py-1 bg-surface">
            <option value="">{str("recognition.all_countries")}</option>
            {countries.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        )}
        {(tierFilter || (scope === "country" && countryFilter)) && (
          <button type="button" onClick={() => { setTierFilter(null); setScope("global"); setCountryFilter(""); }} className="text-[11px] text-primary underline ml-1">{str("recognition.clear_filter")}</button>
        )}
      </div>

      <div className="flex flex-col gap-2">
        {ranked.map((u, i) => (
          <div key={u.id} className="flex items-center gap-3 p-3 bg-surface border border-line rounded-[10px]">
            {i < 3 ? (
              <div className="w-7 h-7 rounded-full shrink-0 flex items-center justify-center" style={{ background: medal[i] }}>
                <Award size={14} className="text-white" />
              </div>
            ) : (
              <div className="w-7 text-center shrink-0"><span className="font-head text-[13px] text-ink-faint">{i + 1}</span></div>
            )}
            <div className="flex-1 min-w-0">
              <div className="text-[13px] text-ink font-medium">{u.name}</div>
              <div className="text-[11px] text-ink-faint">{u.team_name ?? str("recognition.no_team")}{u.country ? ` · ${u.country}` : ""}</div>
            </div>
            {u.tier_name && (
              <span className="text-[10.5px] px-2 py-0.5 rounded-full shrink-0" style={{ background: (u.tier_color ?? "#778899") + "22", color: u.tier_color ?? "#778899" }}>
                {u.tier_name}
              </span>
            )}
            <span className="font-head text-[14px] text-ink shrink-0">{u.points.toLocaleString()}</span>
          </div>
        ))}
        {ranked.length === 0 && (
          <div className="p-6 text-center text-[13px] text-ink-faint bg-surface border border-line rounded-[10px]">No learners to rank yet.</div>
        )}
      </div>
    </div>
  );
}
