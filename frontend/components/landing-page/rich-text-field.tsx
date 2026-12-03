"use client";
/**
 * Heading/subheading text editor — a self-hosted TinyMCE instance
 * (see scripts/copy-tinymce.js for why self-hosted rather than TinyMCE's
 * cloud CDN, which needs a domain-tied API key). Gives the Org Admin
 * bold/italic/underline, a real font-size and color picker, per-line
 * alignment, lists/links, and — via the "code" button — direct access to
 * the raw HTML, inline CSS included, exactly like editing a CMS page's
 * section. The resulting HTML is stored as-is on the section's `data`
 * and sanitized again at render time (see section-renderer.tsx's TextEl)
 * before ever reaching the public page, since this editor's own output
 * isn't the only way that HTML could get into a section's data (an API
 * call that skips the builder entirely, for instance).
 */
import dynamic from "next/dynamic";
import { Label } from "@/components/ui/label";

// Dynamically imported, client-only: TinyMCE's bundle reaches for
// browser globals at load time, which breaks the server-rendered first
// pass of this otherwise-"use client" page if imported normally.
const Editor = dynamic(() => import("@tinymce/tinymce-react").then((m) => m.Editor), { ssr: false });

export function RichTextField({ label, value, onChange, height = 220 }: {
  label?: string; value: string; onChange: (html: string) => void; height?: number;
}) {
  return (
    <div>
      {label && <Label className="mb-1 block text-[11.5px] text-ink-soft">{label}</Label>}
      <Editor
        tinymceScriptSrc="/tinymce/tinymce.min.js"
        licenseKey="gpl"
        value={value}
        onEditorChange={(content) => onChange(content)}
        init={{
          height,
          menubar: false,
          statusbar: false,
          plugins: "lists link code wordcount",
          toolbar:
            "undo redo | bold italic underline | fontsize forecolor backcolor | " +
            "alignleft aligncenter alignright | bullist numlist | link | code",
          // TinyMCE's own default list tops out at 36pt (fine for body
          // copy, far too small for a hero/CTA heading) — extend it up to
          // roughly 100pt so a banner heading can actually look like one.
          fontsize_formats: "8pt 10pt 12pt 14pt 16pt 18pt 24pt 36pt 48pt 60pt 72pt 84pt 96pt 100pt",
          content_style: "body { font-family: inherit; font-size: 15px; color: #14142B; }",
          branding: false,
        }}
      />
    </div>
  );
}
