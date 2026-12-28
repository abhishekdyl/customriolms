/**
 * Small "label above field" wrapper used by the admin create/edit forms
 * that got a polish pass together — Categories (both the full page and
 * the inline manager on the Courses page), Teams, and Question Banks.
 * Purely cosmetic (a label the HTML <label> element, no form wiring),
 * so it's fine to share across otherwise-unrelated pages.
 */
export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <label className="text-[11px] font-medium uppercase tracking-wide text-ink-faint">{label}</label>
      {children}
    </div>
  );
}
