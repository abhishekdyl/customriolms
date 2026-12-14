"use client";
import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Clock, Loader2, Send, Server, ShieldCheck, ShieldOff } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { useMyOrg } from "@/lib/hooks/use-orgs";
import { useRequestPlatformFallback, useSaveSmtp, useSmtp, useTestSmtp } from "@/lib/hooks/use-notifications";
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

export function SmtpTab() {
  const str = useStr();
  const { data: smtp } = useSmtp();
  const { data: org } = useMyOrg(true);
  const save = useSaveSmtp();
  const test = useTestSmtp();
  const requestFallback = useRequestPlatformFallback();

  const [f, setF] = useState({
    use_custom: false, host: "", port: "587", encryption: "TLS" as "TLS" | "SSL" | "None",
    username: "", password: "", from_name: "", from_email: "",
  });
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
    });
    setLoaded(true);
  }, [smtp, org, loaded]);

  const body = () => ({
    use_custom: f.use_custom, host: f.host, port: Number(f.port) || 587, encryption: f.encryption,
    username: f.username, password: f.password || undefined, from_name: f.from_name, from_email: f.from_email,
  });
  const doSave = (then?: () => void) =>
    save.mutate(body(), {
      onSuccess: () => { setF((p) => ({ ...p, password: "" })); setSaved(true); setTimeout(() => setSaved(false), 2000); then?.(); },
    });
  const sendTest = () => {
    setResult(null);
    // test uses the saved settings, so save first
    doSave(() => test.mutate(undefined, { onSuccess: (r) => setResult(r) }));
  };
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const setPort = (e: React.ChangeEvent<HTMLInputElement>) => {
    const port = e.target.value;
    const hint = PORT_ENCRYPTION_HINTS[port.trim()];
    setF((p) => ({ ...p, port, encryption: hint ?? p.encryption }));
  };

  return (
    <div className="max-w-[560px]">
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
          <div className="grid grid-cols-2 gap-4 mb-4">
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
            <div>
              <div className={label}>{str("notifications.smtp_from_name_label")}</div>
              <input className={input} value={f.from_name} onChange={set("from_name")} />
            </div>
            <div>
              <div className={label}>{str("notifications.smtp_from_email_label")}</div>
              <input className={input} value={f.from_email} onChange={set("from_email")} />
            </div>
          </div>

          {result?.ok && (
            <div className="flex items-center gap-2 px-3 py-2.5 mb-3 bg-success-soft rounded-lg">
              <CheckCircle2 size={14} className="text-success" /><span className="text-[12.5px] text-ink">{result.detail}</span>
            </div>
          )}
          {result && !result.ok && (
            <div className="flex items-center gap-2 px-3 py-2.5 mb-3 bg-danger-soft rounded-lg">
              <AlertCircle size={14} className="text-danger" /><span className="text-[12.5px] text-ink">{result.detail}</span>
            </div>
          )}

          <div className="flex items-center gap-3 flex-wrap">
            <button type="button" onClick={() => doSave()} disabled={save.isPending} className="px-4 py-2 bg-primary rounded-md text-[12.5px] text-white font-medium disabled:opacity-60">
              {str("notifications.smtp_save_button")}
            </button>
            <button type="button" onClick={sendTest} disabled={test.isPending || save.isPending} className="flex items-center gap-1.5 px-4 py-2 border border-line rounded-md disabled:opacity-60">
              {test.isPending ? <Loader2 size={13} className="text-ink-soft animate-spin" /> : <Send size={13} className="text-ink-soft" />}
              <span className="text-[12.5px] text-ink-soft font-medium">{test.isPending ? str("notifications.smtp_sending") : str("notifications.smtp_send_test_button")}</span>
            </button>
            {saved && <span className="text-[12px] text-success">Saved</span>}
            {save.isError && <span className="text-[12px] text-danger">{str("notifications.smtp_save_error")}</span>}
          </div>
        </div>
      )}

      {!f.use_custom && <PlatformFallbackCard status={smtp?.fallback_status ?? "none"} requestFallback={requestFallback} />}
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
    <div className="mt-4 flex items-center justify-between gap-3 rounded-[10px] border border-line bg-surface p-4">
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
