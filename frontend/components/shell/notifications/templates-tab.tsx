"use client";
import { useEffect, useRef, useState } from "react";
import { MessageSquare, Pencil, Plus, Trash2 } from "lucide-react";
import {
  useCreateTemplate, useDeleteTemplate, useLookSettings, usePreviewTemplate, useSaveLookSettings,
  useTemplates, useUpdateTemplate,
} from "@/lib/hooks/use-notifications";
import { templateVars, type EmailLook, type NotifTemplate, type TemplateCategory } from "@/lib/notifications";
import { ConfirmRow, IconBtn } from "@/components/shell/recognition/ui";
import { Field } from "@/components/shell/form-field";
import { Textarea } from "@/components/ui/textarea";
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

const LOOKS: { value: EmailLook; nameKey: string; descKey: string }[] = [
  { value: "card", nameKey: "notifications.look_card", descKey: "notifications.look_card_desc" },
  { value: "banner", nameKey: "notifications.look_banner", descKey: "notifications.look_banner_desc" },
  { value: "line", nameKey: "notifications.look_line", descKey: "notifications.look_line_desc" },
  { value: "letter", nameKey: "notifications.look_letter", descKey: "notifications.look_letter_desc" },
];

// The Email templates page's category tabs, in display order. "Skill
// ratings" and "Help" (from the reference mockup) aren't included — this
// app doesn't send a skill-rating or help/support email through a
// template yet, so an empty tab for them would just be confusing.
const CATEGORIES: { value: TemplateCategory; labelKey: string }[] = [
  { value: "account", labelKey: "notifications.template_cat_account" },
  { value: "course", labelKey: "notifications.template_cat_course" },
  { value: "certificate", labelKey: "notifications.template_cat_certificate" },
];

type Draft = {
  name: string; subject: string; greeting: string; body: string;
  button_label: string; button_url: string; below_button_text: string; look_override: EmailLook | null;
  category: TemplateCategory;
};

function TemplateEditor({
  id, initial, saving, onSave, onCancel,
}: { id: string | null; initial: Draft; saving: boolean; onSave: (d: Draft) => void; onCancel: () => void }) {
  const str = useStr();
  const [d, setD] = useState(initial);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const preview = usePreviewTemplate();

  const insertVar = (v: string) => {
    const el = bodyRef.current;
    const s = el?.selectionStart ?? d.body.length;
    const e = el?.selectionEnd ?? d.body.length;
    setD({ ...d, body: d.body.slice(0, s) + v + d.body.slice(e) });
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(s + v.length, s + v.length); });
  };

  useEffect(() => {
    if (!id) return;
    const timer = setTimeout(() => {
      preview.mutate({
        id,
        draft: {
          greeting: d.greeting, body: d.body, button_label: d.button_label, button_url: d.button_url,
          below_button_text: d.below_button_text, look_override: d.look_override,
        },
      });
    }, 350);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, d.greeting, d.body, d.button_label, d.button_url, d.below_button_text, d.look_override]);

  const field = "w-full text-[13px] border border-line rounded-md px-2.5 py-2 outline-none focus:border-primary bg-surface";

  return (
    <div className="grid gap-5 rounded-[10px] border-[1.5px] border-primary bg-surface p-5 lg:grid-cols-2">
      <div>
        <input value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} className="font-head text-[15px] border border-line rounded-md px-2.5 py-[7px] w-full mb-3 outline-none" />

        <div className="grid grid-cols-2 gap-3 mb-3">
          <Field label={str("notifications.template_subject_label")}>
            <input value={d.subject} onChange={(e) => setD({ ...d, subject: e.target.value })} className={field} />
          </Field>
          <Field label={str("notifications.template_greeting_label")}>
            <input value={d.greeting} onChange={(e) => setD({ ...d, greeting: e.target.value })} className={field} />
          </Field>
        </div>

        <div className="mb-3">
          <Field label={str("notifications.template_category_label")}>
            <select value={d.category} onChange={(e) => setD({ ...d, category: e.target.value as TemplateCategory })} className={`${field} max-w-[220px]`}>
              {CATEGORIES.map((c) => <option key={c.value} value={c.value}>{str(c.labelKey)}</option>)}
            </select>
          </Field>
        </div>

        <div className="mb-3">
          <Field label={str("notifications.template_body_label")}>
            <Textarea ref={bodyRef} rows={5} value={d.body} onChange={(e) => setD({ ...d, body: e.target.value })} />
          </Field>
        </div>

        <div className="mb-3">
          <div className="mb-1 text-[11px] font-medium text-ink-faint">{str("notifications.template_merge_fields_label")}</div>
          <div className="flex flex-wrap gap-1.5">
            {templateVars.map((v) => (
              <button key={v} type="button" onClick={() => insertVar(v)} className="px-2 py-1 bg-primary-soft rounded-[5px] text-[11px] text-primary">{v}</button>
            ))}
          </div>
          <div className="mt-1 text-[10.5px] text-ink-faint">{str("notifications.template_merge_fields_hint")}</div>
        </div>

        <div className="grid grid-cols-2 gap-3 mb-3">
          <Field label={str("notifications.template_button_label")}>
            <input value={d.button_label} onChange={(e) => setD({ ...d, button_label: e.target.value })} className={field} placeholder={str("notifications.template_button_placeholder")} />
          </Field>
          <Field label={str("notifications.template_button_url_label")}>
            <input value={d.button_url} onChange={(e) => setD({ ...d, button_url: e.target.value })} className={field} placeholder={str("notifications.template_button_url_placeholder")} />
          </Field>
        </div>
        <div className="mb-3 -mt-1.5 text-[10.5px] text-ink-faint">{str("notifications.template_button_url_hint")}</div>

        <div className="mb-3">
          <Field label={str("notifications.template_look_label")}>
            <select value={d.look_override ?? ""} onChange={(e) => setD({ ...d, look_override: (e.target.value || null) as EmailLook | null })} className={`${field} max-w-[260px]`}>
              <option value="">{str("notifications.template_look_same_option")}</option>
              {LOOKS.map((l) => <option key={l.value} value={l.value}>{str(l.nameKey)}</option>)}
            </select>
          </Field>
        </div>

        <div className="mb-4">
          <Field label={str("notifications.template_below_button_label")}>
            <input value={d.below_button_text} onChange={(e) => setD({ ...d, below_button_text: e.target.value })} className={field} placeholder={str("notifications.template_below_button_placeholder")} />
          </Field>
        </div>

        <div className="flex gap-2">
          <button type="button" disabled={saving || !d.name.trim() || !d.subject.trim()} onClick={() => onSave(d)} className="px-4 py-2 bg-primary rounded-md text-[12.5px] text-white font-medium disabled:opacity-60">{str("notifications.template_save_button")}</button>
          <button type="button" onClick={onCancel} className="px-4 py-2 text-[12.5px] text-ink-soft">{str("audit_log.cancel")}</button>
        </div>
      </div>

      <div>
        <div className="mb-1 text-[11px] font-medium text-ink-faint">{str("notifications.template_preview_label")}</div>
        <div className="overflow-hidden rounded-[10px] border border-line bg-paper">
          {preview.data?.html ? (
            <iframe title="preview" srcDoc={preview.data.html} className="h-[460px] w-full bg-white" />
          ) : (
            <div className="flex h-[460px] items-center justify-center text-[12px] text-ink-faint">{str("notifications.template_preview_loading")}</div>
          )}
        </div>
        <div className="mt-2 text-[10.5px] text-ink-faint">{str("notifications.template_preview_sample_hint")}</div>
      </div>
    </div>
  );
}

function TemplatesList() {
  const str = useStr();
  const { data: templates = [], isLoading } = useTemplates();
  const create = useCreateTemplate();
  const update = useUpdateTemplate();
  const remove = useDeleteTemplate();
  const [category, setCategory] = useState<TemplateCategory>("account");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const visible = templates.filter((t) => t.category === category);
  const blank: Draft = {
    name: "New template", subject: "Subject line", greeting: "Hi {{learner_name}},", body: "",
    button_label: "", button_url: "", below_button_text: "", look_override: null, category,
  };

  return (
    <div className="max-w-[900px]">
      <p className="text-[12.5px] text-ink-faint mb-4">{str("notifications.templates_desc")}</p>

      <div className="mb-4 flex items-center gap-1.5">
        {CATEGORIES.map((c) => {
          const count = templates.filter((t) => t.category === c.value).length;
          return (
            <button
              key={c.value} type="button"
              onClick={() => { setCategory(c.value); setEditingId(null); setCreating(false); setConfirmId(null); }}
              className={`rounded-full px-3 py-1.5 text-[12px] font-medium ${category === c.value ? "bg-primary text-white" : "bg-paper text-ink-faint hover:bg-line-soft"}`}
            >
              {str(c.labelKey)}{count > 0 ? ` (${count})` : ""}
            </button>
          );
        })}
      </div>

      <div className="flex flex-col gap-2.5">
        {isLoading && <div className="text-[12.5px] text-ink-faint">{str("audit_log.loading")}</div>}
        {!isLoading && visible.length === 0 && !creating && (
          <div className="rounded-[10px] border border-dashed border-line p-4 text-center text-[12px] text-ink-faint">
            {str("notifications.template_category_empty")}
          </div>
        )}
        {visible.map((t: NotifTemplate) =>
          editingId === t.id ? (
            <TemplateEditor
              key={t.id} id={t.id}
              initial={{
                name: t.name, subject: t.subject, greeting: t.greeting, body: t.body,
                button_label: t.button_label, button_url: t.button_url, below_button_text: t.below_button_text, look_override: t.look_override,
                category: t.category,
              }}
              saving={update.isPending}
              onSave={(d) => update.mutate({ id: t.id, ...d }, { onSuccess: () => setEditingId(null) })}
              onCancel={() => setEditingId(null)}
            />
          ) : (
            <div key={t.id} className="bg-surface border border-line rounded-[10px] transition-colors hover:border-line-soft">
              {confirmId === t.id ? (
                <div className="p-4 flex">
                  <ConfirmRow
                    label={str("notifications.template_delete_confirm", { name: t.name })} busy={remove.isPending}
                    onConfirm={() => remove.mutate(t.id, { onSuccess: () => setConfirmId(null) })}
                    onCancel={() => setConfirmId(null)}
                  />
                </div>
              ) : (
                <div className="flex items-center gap-3 p-4">
                  <div className="w-[34px] h-[34px] rounded-[9px] bg-primary-soft shrink-0 flex items-center justify-center">
                    <MessageSquare size={15} className="text-primary" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[13.5px] text-ink font-medium">{t.name}</span>
                      {!t.editable && <span className="text-[10.5px] text-ink-faint font-normal">· {str("notifications.template_system_badge")}</span>}
                    </div>
                    <div className="text-[11.5px] text-ink-faint truncate">{t.subject}</div>
                  </div>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-medium ${t.customized ? "bg-primary-soft text-primary" : "bg-paper text-ink-faint"}`}>
                    {t.customized ? str("notifications.template_yours_badge") : str("notifications.template_original_badge")}
                  </span>
                  <IconBtn icon={Pencil} label={str("recognition.edit_tooltip")} onClick={() => setEditingId(t.id)} />
                  {t.editable && <IconBtn icon={Trash2} danger label={str("recognition.delete")} onClick={() => setConfirmId(t.id)} />}
                </div>
              )}
            </div>
          ),
        )}
        {creating && (
          <TemplateEditor
            id={null} initial={blank} saving={create.isPending}
            onSave={(d) => create.mutate(d, { onSuccess: () => setCreating(false) })}
            onCancel={() => setCreating(false)}
          />
        )}
        {!creating && (
          <button type="button" onClick={() => setCreating(true)} className="w-full flex items-center justify-center gap-1.5 py-2.5 border-[1.5px] border-dashed border-line rounded-[10px] active:opacity-70">
            <Plus size={13} className="text-primary" />
            <span className="text-[12.5px] text-primary font-medium">{str("notifications.template_add_button")}</span>
          </button>
        )}
      </div>
    </div>
  );
}

/** A tiny visual mockup of what each layout style actually looks like —
 * a few divs standing in for the logo bar / card / lines of an email, in
 * the org's own brand color, so the picker isn't just four text labels. */
function LookThumbnail({ look, color }: { look: EmailLook; color: string }) {
  const lines = (
    <div className="flex flex-col gap-[3px]">
      <div className="h-[3px] w-[70%] rounded-full bg-ink-faint/30" />
      <div className="h-[3px] w-[85%] rounded-full bg-ink-faint/30" />
      <div className="h-[3px] w-[55%] rounded-full bg-ink-faint/30" />
    </div>
  );

  if (look === "banner") {
    return (
      <div className="h-[72px] overflow-hidden rounded-[7px] border border-line-soft bg-paper">
        <div className="h-[18px] w-full" style={{ background: color }} />
        <div className="flex h-[calc(100%-18px)] flex-col justify-center gap-1.5 bg-white px-2.5">{lines}</div>
      </div>
    );
  }
  if (look === "card") {
    return (
      <div className="flex h-[72px] items-center justify-center rounded-[7px] border border-line-soft bg-paper p-2">
        <div className="flex h-full w-full flex-col justify-center gap-1.5 rounded-[5px] bg-white px-2.5 shadow-sm">
          <div className="h-[6px] w-[6px] rounded-full" style={{ background: color }} />
          {lines}
        </div>
      </div>
    );
  }
  if (look === "line") {
    return (
      <div className="h-[72px] overflow-hidden rounded-[7px] border border-line-soft bg-white">
        <div className="h-[3px] w-full" style={{ background: color }} />
        <div className="flex h-[calc(100%-3px)] flex-col justify-center gap-1.5 px-2.5">{lines}</div>
      </div>
    );
  }
  // letter
  return (
    <div className="flex h-[72px] flex-col justify-center gap-1.5 rounded-[7px] border border-line-soft bg-white px-2.5">
      {lines}
      <span className="mt-0.5 text-[9px] underline" style={{ color }}>Button text</span>
    </div>
  );
}

function LookTab() {
  const str = useStr();
  const { data: look } = useLookSettings();
  const save = useSaveLookSettings();
  const [emailLook, setEmailLook] = useState<EmailLook>("banner");
  const [closingLines, setClosingLines] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!look || loaded) return;
    setEmailLook(look.email_look);
    setClosingLines(look.closing_lines);
    setLoaded(true);
  }, [look, loaded]);

  return (
    <div className="max-w-[720px]">
      <p className="mb-4 text-[12.5px] text-ink-faint">{str("notifications.look_desc")}</p>

      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {LOOKS.map((l) => (
          <button
            key={l.value} type="button" onClick={() => setEmailLook(l.value)}
            className={`rounded-[10px] border p-2.5 text-left ${emailLook === l.value ? "border-primary bg-primary-soft" : "border-line bg-surface hover:border-line-soft"}`}
          >
            <LookThumbnail look={l.value} color={look?.brand_color || "#14142B"} />
            <div className="mt-2 text-[13px] font-medium text-ink">{str(l.nameKey)}</div>
            <div className="mt-0.5 text-[11px] text-ink-faint">{str(l.descKey)}</div>
          </button>
        ))}
      </div>

      <div className="mb-2 flex items-center gap-2 text-[11.5px] text-ink-faint">
        {look?.logo_url ? <img src={look.logo_url} alt="" className="h-5 w-auto" /> : null}
        <span className="inline-block h-3 w-3 rounded-full" style={{ background: look?.brand_color || "#14142B" }} />
        {str("notifications.look_branding_hint")}
      </div>

      <div className="mt-3">
        <Field label={str("notifications.look_closing_lines_label")}>
          <Textarea rows={2} value={closingLines} onChange={(e) => setClosingLines(e.target.value)} placeholder={str("notifications.look_closing_lines_placeholder")} />
        </Field>
        <div className="mt-1 text-[11px] text-ink-faint">{str("notifications.look_closing_lines_hint")}</div>
      </div>

      <div className="mt-4 flex items-center gap-3">
        <button
          type="button" disabled={save.isPending}
          onClick={() => save.mutate({ email_look: emailLook, closing_lines: closingLines }, {
            onSuccess: () => { setSaved(true); setTimeout(() => setSaved(false), 2000); },
          })}
          className="px-4 py-2 bg-primary rounded-md text-[12.5px] text-white font-medium disabled:opacity-60"
        >
          {str("notifications.look_save_button")}
        </button>
        {saved && <span className="text-[12px] text-success">{str("notifications.smtp_saved")}</span>}
        {save.isError && <span className="text-[12px] text-danger">{str("notifications.look_save_error")}</span>}
      </div>
    </div>
  );
}

export function TemplatesTab() {
  const str = useStr();
  const [sub, setSub] = useState<"templates" | "look">("templates");
  return (
    <div>
      <div className="mb-5 flex items-center gap-1 border-b border-line">
        {([["templates", str("notifications.subtab_templates")], ["look", str("notifications.subtab_look")]] as const).map(([id, lbl]) => (
          <button
            key={id} type="button" onClick={() => setSub(id)}
            className={`relative px-3.5 py-2.5 text-[12.5px] font-medium ${sub === id ? "text-ink" : "text-ink-faint"}`}
          >
            {lbl}
            {sub === id && <span className="absolute inset-x-0 -bottom-px h-[2px] rounded-full bg-primary" />}
          </button>
        ))}
      </div>
      {sub === "templates" ? <TemplatesList /> : <LookTab />}
    </div>
  );
}
