"use client";
/**
 * Org Admin's landing-page builder. A landing page is an ordered list of
 * "sections" (see LandingPageSection in lib/types.ts) — the Org Admin adds
 * as many as they like, of any of the 12 predefined types, each filled in
 * with its own content, then reorders and enables them. The public,
 * unauthenticated render of the result lives at /{org_slug} (see
 * app/[org_slug]/page.tsx) once `enabled` is on.
 *
 * Every section's `data` is a free-form JSON object — the shapes used here
 * (documented per-editor below) are the contract the public page's
 * renderer also follows. Any field ending in "_key" is an uploaded-image
 * reference; the API resolves it to a fresh "_url" sibling on every read
 * (see landing_page_service.resolve_image_urls on the backend), so this
 * page always has a previewable URL for whatever key it stored.
 */
import { useState } from "react";
import Link from "next/link";
import {
  Globe, Plus, Trash2, ChevronUp, ChevronDown, Pencil, ImagePlus, X, ExternalLink,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { PageLoader } from "@/components/ui/loading";
import {
  useMyLandingPage, useSetLandingPageEnabled, useAddLandingPageSection, useUpdateLandingPageSection,
  useDeleteLandingPageSection, useReorderLandingPageSections, useUploadLandingPageImage,
} from "@/lib/hooks/use-landing-page";
import { useMyOrg } from "@/lib/hooks/use-orgs";
import type { LandingPageSection, LandingPageSectionType } from "@/lib/types";
import { ApiError } from "@/lib/api-client";

const SECTION_LABELS: Record<LandingPageSectionType, string> = {
  navbar: "Navbar / Header",
  hero: "Hero Banner",
  feature: "Feature / Content block",
  cta: "Call-to-Action banner",
  footer: "Footer links",
  stats: "Stats band",
  testimonials: "Testimonials",
  logo_cloud: "Logo cloud",
  faq: "FAQ accordion",
  gallery: "Image gallery",
  video: "Video section",
  team: "Team / About cards",
};

// What a brand-new section of each type starts out with — just enough
// that the editor below has something to render immediately.
const DEFAULT_DATA: Record<LandingPageSectionType, Record<string, unknown>> = {
  navbar: { links: [] },
  hero: { heading: "", subheading: "", button_text: "", button_url: "" },
  feature: { heading: "", description: "", items: [] },
  cta: { heading: "", subheading: "", button_text: "", button_url: "" },
  footer: { text: "", links: [] },
  stats: { items: [] },
  testimonials: { items: [] },
  logo_cloud: { heading: "", logos: [] },
  faq: { items: [] },
  gallery: { images: [] },
  video: { heading: "", video_url: "" },
  team: { heading: "", members: [] },
};

function field(data: Record<string, unknown>, key: string): string {
  const v = data[key];
  return typeof v === "string" ? v : "";
}

// ---------------------------------------------------------------- generic bits

function TextField({ label, value, onChange, placeholder, multiline }: {
  label: string; value: string; onChange: (v: string) => void; placeholder?: string; multiline?: boolean;
}) {
  return (
    <div>
      <Label className="mb-1 block text-[11.5px] text-ink-soft">{label}</Label>
      {multiline ? (
        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          rows={3}
          className="w-full rounded-md border border-line bg-surface px-2.5 py-2 text-[13px] outline-none focus-visible:border-primary"
        />
      ) : (
        <Input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
      )}
    </div>
  );
}

/** One uploaded image: shows a thumbnail when a key/url is already set,
 * else an upload button. Stores only the permanent key in `data` — the
 * `_url` fields come back from the API on every read (see this file's
 * header comment), so there's nothing durable to keep here but the key. */
function ImageField({ label, imageKey, imageUrl, onChange }: {
  label: string; imageKey: string; imageUrl?: string; onChange: (key: string) => void;
}) {
  const upload = useUploadLandingPageImage();
  const [error, setError] = useState<string | null>(null);

  return (
    <div>
      <Label className="mb-1 block text-[11.5px] text-ink-soft">{label}</Label>
      <div className="flex items-center gap-3">
        {imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={imageUrl} alt="" className="h-14 w-14 rounded-md border border-line object-cover" />
        ) : (
          <div className="flex h-14 w-14 items-center justify-center rounded-md border border-dashed border-line text-ink-faint">
            <ImagePlus className="h-5 w-5" />
          </div>
        )}
        <div className="flex flex-col gap-1">
          <label className="cursor-pointer text-xs font-medium text-primary">
            {upload.isPending ? "Uploading…" : imageKey ? "Replace" : "Upload image"}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="hidden"
              disabled={upload.isPending}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                setError(null);
                upload.mutate(file, {
                  onSuccess: (res) => onChange(res.key),
                  onError: (err) => setError(err instanceof ApiError ? err.message : "Upload failed."),
                });
                e.target.value = "";
              }}
            />
          </label>
          {imageKey && (
            <button type="button" onClick={() => onChange("")} className="text-left text-xs text-ink-faint">
              Remove
            </button>
          )}
          {error && <span className="text-[11px] text-danger">{error}</span>}
        </div>
      </div>
    </div>
  );
}

/** A repeating list of small objects (links, FAQ entries, testimonials…).
 * `renderRow` gets one item + a setter that patches just that item. */
function RepeatingList<T extends Record<string, unknown>>({
  items, empty, addLabel, onChange, renderRow,
}: {
  items: T[]; empty: T; addLabel: string; onChange: (items: T[]) => void;
  renderRow: (item: T, setItem: (patch: Partial<T>) => void) => React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2">
      {items.map((item, i) => (
        <div key={i} className="flex items-start gap-2 rounded-md border border-line-soft p-2.5">
          <div className="flex-1">{renderRow(item, (patch) => onChange(items.map((it, j) => (j === i ? { ...it, ...patch } : it))))}</div>
          <button type="button" onClick={() => onChange(items.filter((_, j) => j !== i))} className="mt-1 text-ink-faint hover:text-danger">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
      <button
        type="button"
        onClick={() => onChange([...items, empty])}
        className="flex items-center gap-1 self-start text-xs font-medium text-primary"
      >
        <Plus className="h-3.5 w-3.5" /> {addLabel}
      </button>
    </div>
  );
}

// ---------------------------------------------------------------- per-type editors

function SectionFields({ type, data, onChange }: {
  type: LandingPageSectionType; data: Record<string, unknown>; onChange: (patch: Record<string, unknown>) => void;
}) {
  const url = (key: string) => (typeof data[`${key}_url`] === "string" ? (data[`${key}_url`] as string) : undefined);

  switch (type) {
    case "navbar":
      return (
        <div className="flex flex-col gap-3">
          <ImageField label="Logo" imageKey={field(data, "logo_image_key")} imageUrl={url("logo_image")} onChange={(k) => onChange({ logo_image_key: k })} />
          <div>
            <Label className="mb-1 block text-[11.5px] text-ink-soft">Nav links</Label>
            <RepeatingList
              items={(data.links as { label: string; url: string }[]) ?? []}
              empty={{ label: "", url: "" }}
              addLabel="Add link"
              onChange={(links) => onChange({ links })}
              renderRow={(item, setItem) => (
                <div className="grid grid-cols-2 gap-2">
                  <Input value={item.label} onChange={(e) => setItem({ label: e.target.value })} placeholder="Label" />
                  <Input value={item.url} onChange={(e) => setItem({ url: e.target.value })} placeholder="/courses or https://…" />
                </div>
              )}
            />
          </div>
        </div>
      );

    case "hero":
      return (
        <div className="flex flex-col gap-3">
          <ImageField label="Background image" imageKey={field(data, "background_image_key")} imageUrl={url("background_image")} onChange={(k) => onChange({ background_image_key: k })} />
          <TextField label="Heading" value={field(data, "heading")} onChange={(v) => onChange({ heading: v })} placeholder="Welcome to Acme Academy" />
          <TextField label="Subheading" value={field(data, "subheading")} onChange={(v) => onChange({ subheading: v })} multiline />
          <div className="grid grid-cols-2 gap-3">
            <TextField label="Button text" value={field(data, "button_text")} onChange={(v) => onChange({ button_text: v })} placeholder="Get started" />
            <TextField label="Button link" value={field(data, "button_url")} onChange={(v) => onChange({ button_url: v })} placeholder="/login" />
          </div>
        </div>
      );

    case "feature":
      return (
        <div className="flex flex-col gap-3">
          <TextField label="Heading" value={field(data, "heading")} onChange={(v) => onChange({ heading: v })} />
          <TextField label="Description" value={field(data, "description")} onChange={(v) => onChange({ description: v })} multiline />
          <ImageField label="Image" imageKey={field(data, "image_key")} imageUrl={url("image")} onChange={(k) => onChange({ image_key: k })} />
          <div>
            <Label className="mb-1 block text-[11.5px] text-ink-soft">Feature items (optional)</Label>
            <RepeatingList
              items={(data.items as { title: string; description: string }[]) ?? []}
              empty={{ title: "", description: "" }}
              addLabel="Add item"
              onChange={(items) => onChange({ items })}
              renderRow={(item, setItem) => (
                <div className="flex flex-col gap-2">
                  <Input value={item.title} onChange={(e) => setItem({ title: e.target.value })} placeholder="Title" />
                  <Input value={item.description} onChange={(e) => setItem({ description: e.target.value })} placeholder="Description" />
                </div>
              )}
            />
          </div>
        </div>
      );

    case "cta":
      return (
        <div className="flex flex-col gap-3">
          <TextField label="Heading" value={field(data, "heading")} onChange={(v) => onChange({ heading: v })} placeholder="Ready to start learning?" />
          <TextField label="Subheading" value={field(data, "subheading")} onChange={(v) => onChange({ subheading: v })} />
          <div className="grid grid-cols-2 gap-3">
            <TextField label="Button text" value={field(data, "button_text")} onChange={(v) => onChange({ button_text: v })} placeholder="Join now" />
            <TextField label="Button link" value={field(data, "button_url")} onChange={(v) => onChange({ button_url: v })} placeholder="/login" />
          </div>
        </div>
      );

    case "footer":
      return (
        <div className="flex flex-col gap-3">
          <TextField label="Footer text" value={field(data, "text")} onChange={(v) => onChange({ text: v })} placeholder="© 2026 Acme Academy" />
          <div>
            <Label className="mb-1 block text-[11.5px] text-ink-soft">Links</Label>
            <RepeatingList
              items={(data.links as { label: string; url: string }[]) ?? []}
              empty={{ label: "", url: "" }}
              addLabel="Add link"
              onChange={(links) => onChange({ links })}
              renderRow={(item, setItem) => (
                <div className="grid grid-cols-2 gap-2">
                  <Input value={item.label} onChange={(e) => setItem({ label: e.target.value })} placeholder="Label" />
                  <Input value={item.url} onChange={(e) => setItem({ url: e.target.value })} placeholder="URL" />
                </div>
              )}
            />
          </div>
        </div>
      );

    case "stats":
      return (
        <RepeatingList
          items={(data.items as { label: string; value: string }[]) ?? []}
          empty={{ label: "", value: "" }}
          addLabel="Add stat"
          onChange={(items) => onChange({ items })}
          renderRow={(item, setItem) => (
            <div className="grid grid-cols-2 gap-2">
              <Input value={item.value} onChange={(e) => setItem({ value: e.target.value })} placeholder="10,000+" />
              <Input value={item.label} onChange={(e) => setItem({ label: e.target.value })} placeholder="Learners trained" />
            </div>
          )}
        />
      );

    case "testimonials":
      return (
        <RepeatingList
          items={(data.items as { quote: string; name: string; role: string; avatar_key?: string; avatar_url?: string }[]) ?? []}
          empty={{ quote: "", name: "", role: "" }}
          addLabel="Add testimonial"
          onChange={(items) => onChange({ items })}
          renderRow={(item, setItem) => (
            <div className="flex flex-col gap-2">
              <ImageField label="Photo" imageKey={item.avatar_key ?? ""} imageUrl={item.avatar_url} onChange={(k) => setItem({ avatar_key: k })} />
              <Input value={item.quote} onChange={(e) => setItem({ quote: e.target.value })} placeholder="Quote" />
              <div className="grid grid-cols-2 gap-2">
                <Input value={item.name} onChange={(e) => setItem({ name: e.target.value })} placeholder="Name" />
                <Input value={item.role} onChange={(e) => setItem({ role: e.target.value })} placeholder="Role / company" />
              </div>
            </div>
          )}
        />
      );

    case "logo_cloud":
      return (
        <div className="flex flex-col gap-3">
          <TextField label="Heading" value={field(data, "heading")} onChange={(v) => onChange({ heading: v })} placeholder="Trusted by teams at" />
          <RepeatingList
            items={(data.logos as { image_key?: string; image_url?: string; alt: string }[]) ?? []}
            empty={{ alt: "" }}
            addLabel="Add logo"
            onChange={(logos) => onChange({ logos })}
            renderRow={(item, setItem) => (
              <div className="flex flex-col gap-2">
                <ImageField label="Logo" imageKey={item.image_key ?? ""} imageUrl={item.image_url} onChange={(k) => setItem({ image_key: k })} />
                <Input value={item.alt} onChange={(e) => setItem({ alt: e.target.value })} placeholder="Company name" />
              </div>
            )}
          />
        </div>
      );

    case "faq":
      return (
        <RepeatingList
          items={(data.items as { question: string; answer: string }[]) ?? []}
          empty={{ question: "", answer: "" }}
          addLabel="Add question"
          onChange={(items) => onChange({ items })}
          renderRow={(item, setItem) => (
            <div className="flex flex-col gap-2">
              <Input value={item.question} onChange={(e) => setItem({ question: e.target.value })} placeholder="Question" />
              <textarea
                value={item.answer}
                onChange={(e) => setItem({ answer: e.target.value })}
                placeholder="Answer"
                rows={2}
                className="w-full rounded-md border border-line bg-surface px-2.5 py-2 text-[13px] outline-none focus-visible:border-primary"
              />
            </div>
          )}
        />
      );

    case "gallery":
      return (
        <RepeatingList
          items={(data.images as { image_key?: string; image_url?: string; caption?: string }[]) ?? []}
          empty={{ caption: "" }}
          addLabel="Add image"
          onChange={(images) => onChange({ images })}
          renderRow={(item, setItem) => (
            <div className="flex flex-col gap-2">
              <ImageField label="Image" imageKey={item.image_key ?? ""} imageUrl={item.image_url} onChange={(k) => setItem({ image_key: k })} />
              <Input value={item.caption ?? ""} onChange={(e) => setItem({ caption: e.target.value })} placeholder="Caption (optional)" />
            </div>
          )}
        />
      );

    case "video":
      return (
        <div className="flex flex-col gap-3">
          <TextField label="Heading" value={field(data, "heading")} onChange={(v) => onChange({ heading: v })} />
          <TextField label="Video URL" value={field(data, "video_url")} onChange={(v) => onChange({ video_url: v })} placeholder="https://youtube.com/embed/…" />
        </div>
      );

    case "team":
      return (
        <div className="flex flex-col gap-3">
          <TextField label="Heading" value={field(data, "heading")} onChange={(v) => onChange({ heading: v })} placeholder="Meet the team" />
          <RepeatingList
            items={(data.members as { name: string; role: string; bio?: string; photo_key?: string; photo_url?: string }[]) ?? []}
            empty={{ name: "", role: "" }}
            addLabel="Add member"
            onChange={(members) => onChange({ members })}
            renderRow={(item, setItem) => (
              <div className="flex flex-col gap-2">
                <ImageField label="Photo" imageKey={item.photo_key ?? ""} imageUrl={item.photo_url} onChange={(k) => setItem({ photo_key: k })} />
                <div className="grid grid-cols-2 gap-2">
                  <Input value={item.name} onChange={(e) => setItem({ name: e.target.value })} placeholder="Name" />
                  <Input value={item.role} onChange={(e) => setItem({ role: e.target.value })} placeholder="Role" />
                </div>
                <Input value={item.bio ?? ""} onChange={(e) => setItem({ bio: e.target.value })} placeholder="Short bio (optional)" />
              </div>
            )}
          />
        </div>
      );
  }
}

// ---------------------------------------------------------------- section card

function SectionCard({ section, isFirst, isLast, onMove }: {
  section: LandingPageSection; isFirst: boolean; isLast: boolean; onMove: (dir: -1 | 1) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(section.data);
  const update = useUpdateLandingPageSection();
  const del = useDeleteLandingPageSection();
  const dirty = JSON.stringify(draft) !== JSON.stringify(section.data);

  return (
    <div className="rounded-[12px] border border-line bg-surface">
      <div className="flex items-center justify-between px-4 py-3">
        <div className="flex items-center gap-2">
          <div className="flex flex-col">
            <button type="button" disabled={isFirst} onClick={() => onMove(-1)} className="text-ink-faint hover:text-ink disabled:opacity-30">
              <ChevronUp className="h-3.5 w-3.5" />
            </button>
            <button type="button" disabled={isLast} onClick={() => onMove(1)} className="text-ink-faint hover:text-ink disabled:opacity-30">
              <ChevronDown className="h-3.5 w-3.5" />
            </button>
          </div>
          <span className="font-head text-[13.5px] text-ink">{SECTION_LABELS[section.type]}</span>
        </div>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="sm" onClick={() => { setDraft(section.data); setEditing((v) => !v); }}>
            <Pencil className="h-3.5 w-3.5" /> {editing ? "Close" : "Edit"}
          </Button>
          <Button
            variant="ghost" size="sm"
            onClick={() => { if (confirm(`Remove this ${SECTION_LABELS[section.type]} section?`)) del.mutate(section.id); }}
          >
            <Trash2 className="h-3.5 w-3.5 text-danger" />
          </Button>
        </div>
      </div>

      {editing && (
        <div className="border-t border-line-soft p-4">
          <SectionFields type={section.type} data={draft} onChange={(patch) => setDraft({ ...draft, ...patch })} />
          <div className="mt-4 flex items-center gap-3">
            <Button
              size="sm"
              disabled={!dirty || update.isPending}
              onClick={() => update.mutate({ id: section.id, data: draft }, { onSuccess: () => setEditing(false) })}
            >
              {update.isPending ? "Saving…" : "Save section"}
            </Button>
            {dirty && (
              <button type="button" onClick={() => setDraft(section.data)} className="text-xs text-ink-faint">
                Discard changes
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- page

export default function LandingPageBuilderPage() {
  const { data: builder, isLoading } = useMyLandingPage();
  const { data: org } = useMyOrg();
  const setEnabled = useSetLandingPageEnabled();
  const addSection = useAddLandingPageSection();
  const reorder = useReorderLandingPageSections();
  const [addMenuOpen, setAddMenuOpen] = useState(false);

  if (isLoading || !builder) return <PageLoader />;

  const sections = [...builder.sections].sort((a, b) => a.position - b.position);

  const move = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= sections.length) return;
    const reordered = [...sections];
    [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
    reorder.mutate(reordered.map((s) => s.id));
  };

  return (
    <div className="mx-auto max-w-3xl p-6">
      <div className="mb-5 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Globe className="h-5 w-5 text-ink-soft" />
          <h1 className="font-head text-lg text-ink">Landing page</h1>
        </div>
        {org && (
          <Link
            href={`/${org.slug}`} target="_blank"
            className="flex items-center gap-1 text-xs font-medium text-primary"
          >
            View public page <ExternalLink className="h-3 w-3" />
          </Link>
        )}
      </div>

      <div className="mb-6 flex items-center justify-between rounded-[12px] border border-line bg-surface p-4">
        <div>
          <div className="text-[13.5px] font-medium text-ink">Show this landing page</div>
          <p className="text-[12px] text-ink-faint">
            {org ? (
              <>
                When on, <code className="rounded bg-line-soft px-1">localhost:3000/{org.slug}</code> shows the page
                built below. When off (or nothing's been built yet), it redirects to the login page instead.
              </>
            ) : (
              "When off (or nothing's been built yet), your org's base URL redirects to the login page instead."
            )}
          </p>
        </div>
        <Switch checked={builder.enabled} onCheckedChange={(v) => setEnabled.mutate(v)} disabled={setEnabled.isPending} />
      </div>

      <div className="flex flex-col gap-3">
        {sections.map((section, i) => (
          <SectionCard
            key={section.id} section={section} isFirst={i === 0} isLast={i === sections.length - 1}
            onMove={(dir) => move(i, dir)}
          />
        ))}
      </div>

      <div className="relative mt-4">
        <Button variant="secondary" onClick={() => setAddMenuOpen((v) => !v)}>
          <Plus className="h-4 w-4" /> Add section
        </Button>
        {addMenuOpen && (
          <div className="absolute left-0 z-10 mt-1 grid w-72 grid-cols-1 gap-0.5 rounded-lg border border-line bg-surface p-1.5 shadow-lg">
            {(Object.keys(SECTION_LABELS) as LandingPageSectionType[]).map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => {
                  addSection.mutate({ type, data: DEFAULT_DATA[type] });
                  setAddMenuOpen(false);
                }}
                className="rounded-md px-2.5 py-1.5 text-left text-[13px] text-ink hover:bg-line-soft"
              >
                {SECTION_LABELS[type]}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
