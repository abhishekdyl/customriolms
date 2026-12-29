"use client";
import { useEffect, useState } from "react";
import {
  AlertCircle, CheckCircle2, Clock, Loader2, Send, Server, ShieldCheck, ShieldOff, Wifi, WifiOff,
} from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { useMyOrg } from "@/lib/hooks/use-orgs";
import {
  useRequestPlatformFallback, useSaveSmtp, useSmtp, useSmtpStatus, useTestSmtp,
} from "@/lib/hooks/use-notifications";
import { RulesTab } from "@/components/shell/notifications/rules-tab";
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

// Common providers' ports almost always imply one protocol — far more
// reliably than whatever the Encryption dropdown happens to be left at.
// 465 without SSL (or vice versa for 587) is exactly what produces
// "SMTPServerDisconnected": the server slams the connection shut on the
// wrong handshake. Nudge the dropdown to match whenever the port changes
// to one of these, so most orgs never hit that error in the first place.
const PORT_ENCRYPTION_HINTS: Record<string, "TLS" | "SSL"> = { "465": "SSL", "587": "TLS", "25": "TLS", "2525": "TLS" };

const input = "w-full text-[13px] border border-line rounded-md px-2.5 py-2 outline-none focus:border-primary bg-surface";
const label = "text-[11.5px] text-ink-soft mb-1";

type SubTab = "sending" | "reminders" | "status";

export function SmtpTab() {
  const str = useStr();
  const [sub, setSub] = useState<SubTab>("sending");
  const subTabs: [SubTab, string][] = [
    ["sending", str("notifications.subtab_sending")],
    ["reminders", str("notifications.subtab_reminders")],
    ["status", str("notifications.subtab_status")],
  ];
  return (
    <div>
      <div className="mb-5 flex items-center gap-1 border-b border-line">
        {subTabs.map(([id, lbl]) => (
          <button
            key={id} type="button" onClick={() => setSub(id)}
            className={`relative px-3.5 py-2.5 text-[12.5px] font-medium ${sub === id ? "text-ink" : "text-ink-faint"}`}
          >
            {lbl}
            {sub === id && <span className="absolute inset-x-0 -bottom-px h-[2px] rounded-full bg-primary" />}
          </button>
        ))}
      </div>
      {sub === "sending" && <SendingSubTab />}
      {sub === "reminders" && <RulesTab />}
      {sub === "status" && <IsItRunningSubTab />}
    </div>
  );
}

function SendingSubTab() {
  const str = useStr();
  const { data: smtp } = useSmtp();
  const { data: org } = useMyOrg(true);
  const save = useSaveSmtp();
  const test = useTestSmtp();
  const requestFallback = useRequestPlatformFallback();

  const [f, setF] = useState({
    use_custom: false, host: "", port: "587", encryption: "TLS" as "TLS" | "SSL" | "None",
    username: "", password: "", from_name: "", from_email: "", rate_limit_per_hour: "0",
  });
  const [testAddr, setTestAddr] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [saved, setSaved] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; detail: string } | null>(null);

  useEffect(() => {
    if (!smtp || loaded) return;
    setF({
      use_custom: smtp.use_custom, host: smtp.host, port: String(smtp.port), encryption: smtp.encryption,
      username: smtp.username, password: "",
      from_name: smtp.from_name || (org ? `${org.name} Learning` : ""),
      from_email: smtp.from_email || org?.contact_email || "",
      rate_limit_per_hour: String(smtp.rate_limit_per_hour ?? 0),
    });
    setLoaded(true);
  }, [smtp, org, loaded]);

  const body = () => ({
    use_custom: f.use_custom, host: f.host, port: Number(f.port) || 587, encryption: f.encryption,
    username: f.username, password: f.password || undefined, from_name: f.from_name, from_email: f.from_email,
    rate_limit_per_hour: Number(f.rate_limit_per_hour) || 0,
  });
  const doSave = (then?: () => void) =>
    save.mutate(body(), {
      onSuccess: () => { setF((p) => ({ ...p, password: "" })); setSaved(true); setTimeout(() => setSaved(false), 2000); then?.(); },
    });
  const sendTest = () => {
    setResult(null);
    // test uses the saved settings, so save first
    doSave(() => test.mutate(testAddr.trim(), { onSuccess: (r) => setResult(r) }));
  };
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const setPort = (e: React.ChangeEvent<HTMLInputElement>) => {
    const port = e.target.value;
    const hint = PORT_ENCRYPTION_HINTS[port.trim()];
    setF((p) => ({ ...p, port, encryption: hint ?? p.encryption }));
  };

  return (
    <div className="grid max-w-[1040px] gap-6 lg:grid-cols-2">
      <div>
        <div className="flex items-start gap-3 px-4 py-3.5 mb-5 bg-primary-soft border-l-[3px] border-primary rounded-md">
          <Server size={16} className="text-primary mt-0.5 shrink-0" />
          <div className="text-[13px] text-ink">{str("notifications.smtp_default_notice")}</div>
        </div>

        <div className="flex items-center justify-between p-4 mb-4 bg-surface border border-line rounded-[10px]">
          <div>
            <div className="text-[13.5px] text-ink font-medium">{str("notifications.smtp_use_own_label")}</div>
            <div className="text-[11.5px] text-ink-faint">{str("notifications.smtp_use_own_desc")}</div>
          </div>
          <Switch
            checked={f.use_custom}
            onCheckedChange={(v) => {
              setF({ ...f, use_custom: v });
              if (!v) save.mutate({ ...body(), use_custom: false }); // turning off applies immediately
            }}
          />
        </div>

        {f.use_custom && (
          <div className="bg-surface border border-line rounded-[10px] p-5">
            <div className={`${label} mb-2 font-medium text-ink`}>{str("notifications.smtp_section_mail_server")}</div>
            <div className="grid grid-cols-2 gap-4">
              <div className="col-span-2">
                <div className={label}>{str("notifications.smtp_host_label")}</div>
                <input className={input} value={f.host} onChange={set("host")} placeholder="smtp.yourcompany.com" />
              </div>
              <div>
                <div className={label}>{str("notifications.smtp_port_label")}</div>
                <input className={input} value={f.port} onChange={setPort} inputMode="numeric" />
              </div>
              <div>
                <div className={label}>{str("notifications.smtp_encryption_label")}</div>
                <select className={input} value={f.encryption} onChange={set("encryption")}>
                  {["TLS", "SSL", "None"].map((o) => <option key={o}>{o}</option>)}
                </select>
              </div>
              <div>
                <div className={label}>{str("notifications.smtp_username_label")}</div>
                <input className={input} value={f.username} onChange={set("username")} placeholder="smtp-user@yourcompany.com" />
              </div>
              <div>
                <div className={label}>{str("notifications.smtp_password_label")}</div>
                <input className={input} type="password" value={f.password} onChange={set("password")} placeholder={smtp?.has_password ? "•••••••• (saved)" : "••••••••"} />
              </div>
            </div>
          </div>
        )}

        {!f.use_custom && <PlatformFallbackCard status={smtp?.fallback_status ?? "none"} requestFallback={requestFallback} />}
      </div>

      <div>
        <div className="bg-surface border border-line rounded-[10px] p-5">
          <div className={`${label} mb-3 font-medium text-ink`}>{str("notifications.smtp_section_sender")}</div>
          <div className="grid grid-cols-2 gap-4 mb-4">
            <div>
              <div className={label}>{str("notifications.smtp_from_email_label")}</div>
              <input className={input} value={f.from_email} onChange={set("from_email")} />
            </div>
            <div>
              <div className={label}>{str("notifications.smtp_from_name_label")}</div>
              <input className={input} value={f.from_name} onChange={set("from_name")} />
            </div>
          </div>

          <div className="mb-4">
            <div className={label}>{str("notifications.smtp_rate_limit_label")}</div>
            <input className={`${input} max-w-[160px]`} value={f.rate_limit_per_hour} onChange={set("rate_limit_per_hour")} inputMode="numeric" />
            <div className="mt-1 text-[11px] text-ink-faint">{str("notifications.smtp_rate_limit_help")}</div>
          </div>

          <div className="mb-2">
            <div className={label}>{str("notifications.smtp_test_to_label")}</div>
            <input className={input} value={testAddr} onChange={(e) => setTestAddr(e.target.value)} placeholder={str("notifications.smtp_test_to_placeholder")} />
          </div>

          {result?.ok && (
            <div className="flex items-center gap-2 px-3 py-2.5 mt-3 bg-success-soft rounded-lg">
              <CheckCircle2 size={14} className="text-success" /><span className="text-[12.5px] text-ink">{result.detail}</span>
            </div>
          )}
          {result && !result.ok && (
            <div className="flex items-center gap-2 px-3 py-2.5 mt-3 bg-danger-soft rounded-lg">
              <AlertCircle size={14} className="text-danger" /><span className="text-[12.5px] text-ink">{result.detail}</span>
            </div>
          )}

          <div className="mt-4 flex items-center gap-3 flex-wrap">
            <button type="button" onClick={() => doSave()} disabled={save.isPending} className="px-4 py-2 bg-primary rounded-md text-[12.5px] text-white font-medium disabled:opacity-60">
              {str("notifications.smtp_save_button")}
            </button>
            <button type="button" onClick={sendTest} disabled={test.isPending || save.isPending} className="flex items-center gap-1.5 px-4 py-2 border border-line rounded-md disabled:opacity-60">
              {test.isPending ? <Loader2 size={13} className="text-ink-soft animate-spin" /> : <Send size={13} className="text-ink-soft" />}
              <span className="text-[12.5px] text-ink-soft font-medium">{test.isPending ? str("notifications.smtp_sending") : str("notifications.smtp_send_test_button")}</span>
            </button>
            <button type="button" onClick={() => doSave()} disabled={save.isPending} className="px-4 py-2 text-[12.5px] text-ink-soft font-medium">
              {str("notifications.smtp_save_only_button")}
            </button>
            {saved && <span className="text-[12px] text-success">{str("notifications.smtp_saved")}</span>}
            {save.isError && <span className="text-[12px] text-danger">{str("notifications.smtp_save_error")}</span>}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Tier 3 of the SMTP setup: an org with no mail server of its own can ask
 * to borrow the platform's shared one instead of configuring its own —
 * but nothing sends through it until a Super Admin explicitly approves. */
function PlatformFallbackCard({
  status, requestFallback,
}: {
  status: "none" | "requested" | "approved" | "denied";
  requestFallback: ReturnType<typeof useRequestPlatformFallback>;
}) {
  const str = useStr();
  return (
    <div className="flex items-center justify-between gap-3 rounded-[10px] border border-line bg-surface p-4">
      <div className="flex items-start gap-3">
        {status === "approved" ? (
          <ShieldCheck size={16} className="mt-0.5 shrink-0 text-success" />
        ) : (
          <ShieldOff size={16} className="mt-0.5 shrink-0 text-ink-faint" />
        )}
        <div>
          <div className="text-[13.5px] font-medium text-ink">{str("notifications.smtp_fallback_label")}</div>
          <div className="text-[11.5px] text-ink-faint">
            {status === "approved" && str("notifications.smtp_fallback_approved")}
            {status === "requested" && str("notifications.smtp_fallback_requested")}
            {status === "denied" && str("notifications.smtp_fallback_denied")}
            {status === "none" && str("notifications.smtp_fallback_none")}
          </div>
        </div>
      </div>
      {status === "requested" ? (
        <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-paper px-2.5 py-1 text-[11px] font-medium text-ink-soft">
          <Clock size={12} /> {str("notifications.smtp_fallback_pending_badge")}
        </span>
      ) : status === "approved" ? (
        <span className="shrink-0 rounded-full bg-success-soft px-2.5 py-1 text-[11px] font-semibold text-success">{str("notifications.smtp_fallback_active_badge")}</span>
      ) : (
        <button
          type="button"
          onClick={() => requestFallback.mutate()}
          disabled={requestFallback.isPending}
          className="shrink-0 rounded-md border border-line px-3.5 py-1.5 text-[12.5px] font-medium text-ink-soft disabled:opacity-60"
        >
          {requestFallback.isPending ? str("notifications.smtp_fallback_requesting") : status === "denied" ? str("notifications.smtp_fallback_request_again_button") : str("notifications.smtp_fallback_request_button")}
        </button>
      )}
    </div>
  );
}

/** "Is it running?" — a quick connectivity check (connect only, no send)
 * plus the most recent real send's own outcome. */
function IsItRunningSubTab() {
  const str = useStr();
  const { data, isLoading, refetch, isFetching } = useSmtpStatus();

  return (
    <div className="max-w-[560px]">
      {isLoading && <p className="text-[12.5px] text-ink-faint">{str("audit_log.loading")}</p>}
      {data && (
        <div className="flex flex-col gap-4">
          <div className={`flex items-center gap-3 rounded-[10px] border p-4 ${data.connect_ok ? "border-success/30 bg-success-soft" : data.configured === "none" ? "border-line bg-surface" : "border-danger/30 bg-danger-soft"}`}>
            {data.connect_ok ? (
              <Wifi size={18} className="shrink-0 text-success" />
            ) : (
              <WifiOff size={18} className="shrink-0 text-ink-faint" />
            )}
            <div>
              <div className="text-[13.5px] font-medium text-ink">
                {data.configured === "none" ? str("notifications.status_not_configured") : data.connect_ok ? str("notifications.status_connected") : str("notifications.status_failed")}
              </div>
              <div className="text-[11.5px] text-ink-faint">{data.detail}</div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-[10px] border border-line bg-surface p-4">
              <div className="text-[11px] text-ink-faint">{str("notifications.status_last_sent")}</div>
              <div className="mt-1 text-[13px] text-ink">{data.last_sent_at ? new Date(data.last_sent_at).toLocaleString() : str("notifications.status_never")}</div>
            </div>
            <div className="rounded-[10px] border border-line bg-surface p-4">
              <div className="text-[11px] text-ink-faint">{str("notifications.status_sent_last_hour")}</div>
              <div className="mt-1 text-[13px] text-ink">
                {data.sent_last_hour}{data.rate_limit_per_hour > 0 ? ` / ${data.rate_limit_per_hour}` : ""}
              </div>
            </div>
          </div>

          {data.last_error && (
            <div className="rounded-[10px] border border-danger/30 bg-danger-soft p-4">
              <div className="text-[11px] font-medium text-danger">{str("notifications.status_last_error")}</div>
              <div className="mt-1 text-[12.5px] text-ink">{data.last_error}</div>
            </div>
          )}

          <button
            type="button" onClick={() => refetch()} disabled={isFetching}
            className="w-fit rounded-md border border-line px-3.5 py-1.5 text-[12.5px] font-medium text-ink-soft disabled:opacity-60"
          >
            {isFetching ? str("notifications.status_checking") : str("notifications.status_recheck")}
          </button>
        </div>
      )}
    </div>
  );
}
