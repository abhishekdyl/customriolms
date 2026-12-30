"use client";
import { use, useRef, useState } from "react";
import { Plus, Pencil, Trash2, ChevronLeft, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { SectionTabs, LEARNING_MANAGEMENT_TABS } from "@/components/shell/settings/org-settings-tabs";
import { Field } from "@/components/shell/form-field";
import { QuestionCard } from "@/components/shell/courses/module-editor";
import { newQuestion, toQuestionInput } from "@/lib/quiz-utils";
import {
  useQuestionBanks, useQuestionBank, useCreateQuestionBank, useDeleteQuestionBank, useUpdateQuestionBank,
  useAddBankQuestion, useUpdateBankQuestion, useDeleteBankQuestion, useImportAikenQuestions,
} from "@/lib/hooks/use-question-banks";
import { api, ApiError } from "@/lib/api-client";
import { friendlyError, toastErrorMessage } from "@/lib/toast";
import type { QuizQuestion } from "@/lib/types";
import { useResolvedUIStrings, useUIString } from "@/lib/hooks/use-ui-strings";
import { UI_STRING_DEFAULTS } from "@/lib/ui-strings";

function useStr() {
  const { data: resolvedStrings } = useResolvedUIStrings();
  return (key: string, vars?: Record<string, string | number>) => {
    let s = resolvedStrings?.[key] ?? UI_STRING_DEFAULTS[key] ?? key;
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v));
    return s;
  };
}

// One file format, one sample, covering every question type the Aiken
// importer reads: a plain MCQ, a True/False (auto-detected because its
// two options are literally "True"/"False"), and two short-answer
// questions — one with a single accepted answer, one with several
// separated by "/". See aiken_parser.py for the full read-this-shape rules.
//
// The last three questions below are multi-language (mlang) examples —
// {mlang xx}...{mlang} blocks are plain text to the Aiken parser (nothing
// special about them structurally); they're only resolved into a single
// language at quiz-taking time, client-side (see lib/mlang.ts), using the
// ISO 639-1 codes in lib/languages.ts. They're here purely so an org
// admin opens this sample and immediately sees that mlang is supported.
// Note the True/False example's option text stays the bare literal words
// "True"/"False" — NOT mlang-tagged — since that's what the parser's own
// type-detection looks for, and because a T/F answer stays universal
// across languages (same reasoning as the short-answer's accepted answer).
const AIKEN_SAMPLE = `What is the capital of France?
A) Paris
B) London
C) Berlin
D) Madrid
ANSWER: A

The Great Wall of China is visible from space with the naked eye.
A) True
B) False
ANSWER: B

Name the largest planet in our solar system.
ANSWER: Jupiter

What is 2 + 2?
ANSWER: 4/four

{mlang en}What is the capital of India?{mlang}{mlang hi}भारत की राजधानी क्या है?{mlang}{mlang ta}இந்தியாவின் தலைநகரம் எது?{mlang}
A) {mlang en}New Delhi{mlang}{mlang hi}नई दिल्ली{mlang}{mlang ta}புது டெல்லி{mlang}
B) {mlang en}Mumbai{mlang}{mlang hi}मुंबई{mlang}{mlang ta}மும்பை{mlang}
C) {mlang en}Kolkata{mlang}{mlang hi}कोलकाता{mlang}{mlang ta}கொல்கத்தா{mlang}
ANSWER: A

{mlang en}The sun rises in the west.{mlang}{mlang hi}सूरज पश्चिम में उगता है।{mlang}
A) True
B) False
ANSWER: B

{mlang en}Name the longest river in the world.{mlang}{mlang hi}विश्व की सबसे लंबी नदी का नाम बताइए।{mlang}
ANSWER: Nile/The Nile
`;

function downloadAikenSample() {
  const blob = new Blob([AIKEN_SAMPLE], { type: "text/plain" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "aiken-questions-sample.txt";
  a.click();
  URL.revokeObjectURL(url);
}

// Questions with pictures need a .zip instead of a plain .txt — the server
// builds this one on demand (see aiken_sample.py) rather than it being a
// static asset here, since it bundles actual placeholder image files.
function downloadAikenPictureSample() {
  api.download("/api/v1/question-banks/aiken-sample.zip", "aiken-picture-questions-sample.zip");
}

/** Detail view for one bank — add/edit/delete its questions. Each
 * question is saved individually (not as one big PATCH like a module's
 * question list), since a bank question has no "replace the whole set"
 * notion — it's a standalone library entry. */
function BankDetail({ bankId, onBack }: { bankId: string; onBack: () => void }) {
  const { data: bank, isLoading } = useQuestionBank(bankId);
  const addQ = useAddBankQuestion(bankId);
  const updateQ = useUpdateBankQuestion(bankId);
  const deleteQ = useDeleteBankQuestion(bankId);
  const importAiken = useImportAikenQuestions(bankId);
  const [draft, setDraft] = useState<QuizQuestion | null>(null);
  const [importedCount, setImportedCount] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  // Same draft-until-Save pattern as everywhere else — editing an existing
  // question only touches this local map until its own Save is clicked;
  // nothing reaches the server mid-edit. Keyed by question id so each
  // question's edit (and Save/Cancel) is independent of the others.
  const [edits, setEdits] = useState<Record<string, QuizQuestion>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const renameBank = useUpdateQuestionBank(bankId);
  const [renaming, setRenaming] = useState(false);
  const [renameDraft, setRenameDraft] = useState("");
  const [renameDescDraft, setRenameDescDraft] = useState("");
  const str = useStr();

  if (isLoading || !bank) return <p className="text-sm text-ink-faint">{str("qbank.loading")}</p>;

  const startRename = () => { setRenameDraft(bank.name); setRenameDescDraft(bank.description ?? ""); setRenaming(true); };
  const saveRename = () => {
    const trimmed = renameDraft.trim();
    if (!trimmed) { setRenaming(false); return; }
    const trimmedDesc = renameDescDraft.trim() || null;
    if (trimmed === bank.name && trimmedDesc === bank.description) { setRenaming(false); return; }
    renameBank.mutate({ name: trimmed, description: trimmedDesc }, { onSuccess: () => setRenaming(false) });
  };

  const onAikenFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportedCount(null);
    const before = bank.questions.length;
    importAiken.mutate(file, {
      onSuccess: (updated) => setImportedCount(updated.questions.length - before),
    });
    e.target.value = "";
  };

  return (
    <div>
      <button onClick={onBack} className="mb-4 flex items-center gap-1 text-xs text-ink-soft">
        <ChevronLeft className="h-3.5 w-3.5" /> {str("qbank.all_banks")}
      </button>
      {renaming ? (
        <div className="mb-4 rounded-[10px] border-[1.5px] border-primary bg-surface p-4">
          <Field label={str("qbank.rename_placeholder")}>
            <Input
              value={renameDraft}
              onChange={(e) => setRenameDraft(e.target.value)}
              autoFocus
              className="max-w-sm"
              onKeyDown={(e) => { if (e.key === "Escape") setRenaming(false); }}
            />
          </Field>
          <div className="mt-3">
            <Field label={str("qbank.description_placeholder")}>
              <Textarea rows={2} value={renameDescDraft} onChange={(e) => setRenameDescDraft(e.target.value)} />
            </Field>
          </div>
          <div className="mt-3 flex items-center gap-2">
            <Button size="sm" onClick={saveRename} disabled={renameBank.isPending}>
              {renameBank.isPending ? str("qbank.saving") : str("common.save")}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setRenaming(false)}>{str("qbank.cancel")}</Button>
          </div>
          {renameBank.isError && (
            <p className="mt-2 text-xs text-danger">{friendlyError(renameBank.error, str("qbank.save_changes"))}</p>
          )}
        </div>
      ) : (
        <div className="mb-1 flex items-center gap-2">
          <h1 className="font-head text-xl text-ink">{bank.name}</h1>
          <button onClick={startRename} title={str("qbank.rename_tooltip")} className="rounded p-1 hover:bg-paper">
            <Pencil className="h-3.5 w-3.5 text-ink-faint" />
          </button>
        </div>
      )}
      {!renaming && bank.description && <p className="mb-4 text-sm text-ink-faint">{bank.description}</p>}

      <div className="mb-5 rounded-xl border border-dashed border-line bg-surface p-4">
        <div className="flex flex-wrap items-center gap-3">
          <Upload className="h-4 w-4 text-ink-faint" />
          <span className="text-[13px] text-ink">{str("qbank.bulk_add_title")}</span>
          <span className="text-[11px] text-ink-faint">{str("qbank.bulk_add_subtitle")}</span>
          <div className="ml-auto flex items-center gap-3">
            <button onClick={downloadAikenSample} className="text-[11px] text-ink-faint underline">{str("qbank.download_sample")}</button>
            <button onClick={downloadAikenPictureSample} className="text-[11px] text-ink-faint underline">{str("qbank.download_picture_sample")}</button>
            <button
              onClick={() => fileInputRef.current?.click()}
              className="text-xs font-medium text-primary"
              disabled={importAiken.isPending}
            >
              {importAiken.isPending ? str("qbank.importing") : str("qbank.choose_file")}
            </button>
            <input ref={fileInputRef} type="file" accept=".txt,.zip" onChange={onAikenFileSelected} className="hidden" />
          </div>
        </div>
        <p className="mt-2 text-[11px] text-ink-faint">
          {str("qbank.images_hint")}
        </p>
        {importedCount !== null && !importAiken.isError && (
          <p className="mt-2 text-[11.5px] text-success">{str("qbank.imported_count", { count: importedCount })}</p>
        )}
        {importAiken.isError && (
          <pre className="mt-2 whitespace-pre-wrap text-[11.5px] text-danger">
            {importAiken.error instanceof ApiError ? importAiken.error.message : str("qbank.import_failed")}
          </pre>
        )}
      </div>

      <div className="flex flex-col gap-2.5">
        {bank.questions.map((q) => {
          const edited = edits[q.id];
          const isDirty = !!edited;
          return (
            <div key={q.id}>
              <QuestionCard
                q={edited ?? q}
                onChange={(next) => setEdits((prev) => ({ ...prev, [q.id]: next }))}
                onDelete={() => { if (confirm(str("qbank.delete_question_confirm"))) deleteQ.mutate(q.id); }}
              />
              {isDirty && (
                <div className="mt-1.5 flex items-center justify-end gap-3">
                  <button
                    onClick={() => setEdits((prev) => { const next = { ...prev }; delete next[q.id]; return next; })}
                    disabled={savingId === q.id}
                    className="text-[12px] text-ink-faint"
                  >
                    {str("qbank.cancel")}
                  </button>
                  <Button
                    size="sm"
                    disabled={savingId === q.id}
                    onClick={() => {
                      setSavingId(q.id);
                      updateQ.mutate(
                        { questionId: q.id, ...toQuestionInput(edited) },
                        {
                          onSuccess: () => setEdits((prev) => { const next = { ...prev }; delete next[q.id]; return next; }),
                          onSettled: () => setSavingId(null),
                        },
                      );
                    }}
                  >
                    {savingId === q.id ? str("qbank.saving") : str("qbank.save_changes")}
                  </Button>
                </div>
              )}
            </div>
          );
        })}

        {draft && (
          <QuestionCard
            q={draft}
            onChange={setDraft}
            onDelete={() => setDraft(null)}
          />
        )}
        {draft ? (
          <div className="flex gap-2">
            <Button
              onClick={() => addQ.mutate(toQuestionInput(draft), { onSuccess: () => setDraft(null) })}
              disabled={addQ.isPending}
            >
              {str("qbank.save_question")}
            </Button>
            <Button variant="ghost" onClick={() => setDraft(null)}>{str("qbank.cancel")}</Button>
          </div>
        ) : (
          <button
            onClick={() => setDraft(newQuestion("mcq"))}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-line py-2.5"
          >
            <Plus className="h-3.5 w-3.5 text-primary" /> <span className="text-xs font-medium text-primary">{str("qbank.add_question")}</span>
          </button>
        )}
        {addQ.isError && <p className="text-xs text-danger">{(addQ.error as Error)?.message}</p>}
      </div>
    </div>
  );
}

export default function QuestionBanksPage({ params }: { params: Promise<{ org: string }> }) {
  const { org: orgSlug } = use(params);
  const { data: banks, isLoading } = useQuestionBanks();
  const create = useCreateQuestionBank();
  const del = useDeleteQuestionBank();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [openBankId, setOpenBankId] = useState<string | null>(null);
  const pageTitle = useUIString("nav.question_banks");
  const pageDescription = useUIString("page.question_banks_description");
  const str = useStr();

  if (openBankId) {
    return (
      <div className="p-8">
        <SectionTabs org={orgSlug} tabs={LEARNING_MANAGEMENT_TABS} />
        <div className="max-w-2xl"><BankDetail bankId={openBankId} onBack={() => setOpenBankId(null)} /></div>
      </div>
    );
  }

  return (
    <div className="p-8">
      <h1 className="font-head text-xl text-ink mb-2">{pageTitle}</h1>
      <SectionTabs org={orgSlug} tabs={LEARNING_MANAGEMENT_TABS} />
      <p className="text-sm text-ink-faint mb-6">{pageDescription}</p>
      <div className="max-w-2xl">

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) { toastErrorMessage(str("qbank.enter_name_first")); return; }
          create.mutate(
            { name: name.trim(), description: description.trim() || null },
            { onSuccess: () => { setName(""); setDescription(""); } },
          );
        }}
        className="mb-6 rounded-[10px] border border-line bg-surface p-4"
      >
        <Field label={str("qbank.new_bank_name_placeholder")}>
          <Input value={name} onChange={(e) => setName(e.target.value)} className="max-w-sm" />
        </Field>
        <div className="mt-3">
          <Field label={str("qbank.description_placeholder")}>
            <Textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
          </Field>
        </div>
        <div className="mt-3 flex justify-end">
          <Button type="submit" disabled={create.isPending}><Plus className="h-4 w-4" /> {str("qbank.create")}</Button>
        </div>
        {create.isError && <p className="mt-2 text-xs text-danger">{friendlyError(create.error, str("qbank.create_error"))}</p>}
      </form>

      {isLoading && <p className="text-sm text-ink-faint">{str("qbank.loading")}</p>}

      <div className="flex flex-col gap-2">
        {banks?.map((b) => (
          <div key={b.id} className="flex items-center gap-3 rounded-lg border border-line bg-surface p-3">
            <button onClick={() => setOpenBankId(b.id)} className="flex-1 text-left">
              <div className="text-sm text-ink">{b.name}</div>
              {b.description && <div className="text-xs text-ink-faint">{b.description}</div>}
            </button>
            <span className="text-xs text-ink-faint">{str("qbank.question_count", { count: b.question_count })}</span>
            <button onClick={() => setOpenBankId(b.id)} title={str("qbank.rename_tooltip")}><Pencil className="h-3.5 w-3.5 text-ink-faint" /></button>
            <button onClick={() => { if (confirm(str("qbank.delete_bank_confirm", { name: b.name }))) del.mutate(b.id); }}>
              <Trash2 className="h-3.5 w-3.5 text-danger" />
            </button>
          </div>
        ))}
        {banks?.length === 0 && <p className="text-sm text-ink-faint">{str("qbank.no_banks")}</p>}
      </div>
      </div>
    </div>
  );
}
