/**
 * Self-hosted TinyMCE (see components/landing-page/rich-text-field.tsx):
 * TinyMCE's React component normally loads its editor script from
 * TinyMCE's own cloud CDN, which requires signing up for a free API key
 * tied to the domain it's served from — awkward here since this is a
 * self-hosted LMS with no single fixed domain. Instead, we ship the
 * editor's own files (which are MIT/GPL, no key needed) from
 * node_modules straight into public/tinymce, and the Editor component
 * points at that local copy (tinymceScriptSrc="/tinymce/tinymce.min.js",
 * licenseKey="gpl").
 *
 * Runs on every `npm install` (see package.json's postinstall) so
 * public/tinymce always matches whatever version is in node_modules —
 * it's never committed to git itself (see .gitignore).
 */
const fs = require("fs");
const path = require("path");

const src = path.join(__dirname, "..", "node_modules", "tinymce");
const dest = path.join(__dirname, "..", "public", "tinymce");

if (!fs.existsSync(src)) {
  console.warn("[copy-tinymce] node_modules/tinymce not found — skipping (did `npm install` run?)");
  process.exit(0);
}

fs.rmSync(dest, { recursive: true, force: true });
fs.cpSync(src, dest, { recursive: true });
console.log("[copy-tinymce] copied node_modules/tinymce -> public/tinymce");
