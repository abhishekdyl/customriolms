"use client";
import { useEffect, useState } from "react";
import { Languages } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { ApiError } from "@/lib/api-client";
import { useCurrentUser, useUpdatePreferredLanguage } from "@/lib/hooks/use-auth";
import { useUIString } from "@/lib/hooks/use-ui-strings";
import { SUPPORTED_LANGUAGES, DEFAULT_LANGUAGE_CODE } from "@/lib/languages";

/**
 * Moodle calls this "Preferred language" on a user's own Edit Profile
 * page — which language their UI (nav labels, headings, buttons; see
 * lib/ui-strings.ts) is resolved in, independent of any one org's set
 * of {mlang} course/quiz languages. Shared between every role's profile
 * page (components/shell/profile-fields-page.tsx and the learner's own
 * .../learn/profile) rather than duplicated, since the field and its
 * save behavior are identical everywhere.
 */
export function PreferredLanguageCard() {
  const { data: user } = useCurrentUser();
  const update = useUpdatePreferredLanguage();
  const [lang, setLang] = useState(DEFAULT_LANGUAGE_CODE);
  const [saved, setSaved] = useState(false);
  const heading = useUIString("preferred_language.heading");
  const description = useUIString("preferred_language.description");
  const languageLabel = useUIString("preferred_language.language_label");
  const savedText = useUIString("preferred_language.saved");
  const savingText = useUIString("common.saving");
  const saveText = useUIString("common.save");
  const saveErrorText = useUIString("preferred_language.save_error");

  useEffect(() => {
    if (user) setLang(user.preferred_language || DEFAULT_LANGUAGE_CODE);
  }, [user?.preferred_language]);

  if (!user) return null;

  const dirty = lang !== (user.preferred_language || DEFAULT_LANGUAGE_CODE);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dirty) return;
    setSaved(false);
    update.mutate(lang, { onSuccess: () => setSaved(true) });
  };

  return (
    <form onSubmit={submit} className="mb-6 flex flex-col gap-3 rounded-[14px] border border-line bg-surface p-6">
      <div className="flex items-center gap-2">
        <Languages size={15} className="text-ink-faint" />
        <h2 className="font-head text-[14.5px] text-ink">{heading}</h2>
      </div>
      <p className="-mt-1 text-[12px] text-ink-faint">{description}</p>
      <div className="max-w-[260px]">
        <Label className="mb-1.5 block text-[12.5px] font-medium text-ink-soft">{languageLabel}</Label>
        <select
          value={lang}
          onChange={(e) => { setLang(e.target.value); setSaved(false); }}
          className="h-9 w-full rounded-md border border-line-soft bg-surface px-2.5 text-[13px]"
        >
          {SUPPORTED_LANGUAGES.map((l) => (
            <option key={l.code} value={l.code}>{l.label}</option>
          ))}
        </select>
      </div>
      {update.isError && (
        <p className="text-[12.5px] text-danger">
          {update.error instanceof ApiError ? update.error.message : saveErrorText}
        </p>
      )}
      <div className="flex items-center gap-3 border-t border-line-soft pt-4">
        <Button type="submit" disabled={!dirty || update.isPending}>
          {update.isPending ? savingText : saveText}
        </Button>
        {saved && !update.isError && <span className="text-xs text-success">{savedText}</span>}
      </div>
    </form>
  );
}
