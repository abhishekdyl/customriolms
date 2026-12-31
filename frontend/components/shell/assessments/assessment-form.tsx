"use client";
import { useState } from "react";
import { Plus, Upload } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useCategories } from "@/lib/hooks/use-categories";
import { useCertTemplates } from "@/lib/hooks/use-cert-templates";
import { useSkills } from "@/lib/hooks/use-skills";
import { useQuestionBanks, useQuestionBank } from "@/lib/hooks/use-question-banks";
import { AssessmentQuestionEditor, blankQuestion } from "./assessment-question-editor";
import type { AssessmentInput, AssessmentQuestionInput } from "@/lib/types";

function selectClass() {
  return "h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm outline-none focus-visible:border-primary";
}

/** Import-from-Question-Bank modal — picks a bank, then one or more of
 * its questions, and copies them in as new AssessmentQuestionInput rows
 * (default points=1, same "copy not live reference" convention as
 * question_bank_service.import_into_module / assessment_service.
 * import_questions_from_bank). Purely client-side: it builds the new
 * question rows and hands them to the parent form's own `questions`
 * state via onImport — same as clicking "Add Question" — rather than
 * POSTing to the assessment-scoped /import-from-bank endpoint. That's
 * what makes this usable on the Create page too (no assessment_id
 * exists yet there), and it only actually lands once the admin hits
 * the form's own Save button, same as every other edit here. */
function ImportFromBankDialog({
  open, onOpenChange, onImport, str,
}: {
  open: boolean; onOpenChange: (v: boolean) => void;
  onImport: (questions: AssessmentQuestionInput[]) => void; str: (key: string) => string;
}) {
  const { data: banks } = useQuestionBanks();
  const [bankId, setBankId] = useState<string>("");
  const { data: bank } = useQuestionBank(bankId || null);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const toggle = (id: string) => setSelected((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  const submit = () => {
    if (selected.size === 0 || !bank) return;
    const imported: AssessmentQuestionInput[] = bank.questions
      .filter((q) => selected.has(q.id))
      .map((q) => ({
        type: q.type, text: q.text, image_key: q.image_key,
        options: q.options.map((o) => ({ id: o.id, text: o.text, image_key: o.image_key ?? null })),
        correct_option_id: q.correct_option_id, accepted_answers: q.accepted_answers,
        points: 1, negative_marks: null,
      }));
    onImport(imported);
    setSelected(new Set());
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader><DialogTitle>{str("admin_assessments.import_bank_title")}</DialogTitle></DialogHeader>
        <div className="flex flex-col gap-3 p-6">
          <select value={bankId} onChange={(e) => { setBankId(e.target.value); setSelected(new Set()); }} className={selectClass()}>
            <option value="">{str("admin_assessments.import_bank_select_bank")}</option>
            {banks?.map((b) => <option key={b.id} value={b.id}>{b.name} ({b.question_count})</option>)}
          </select>
          {bank && (
            <div className="flex max-h-72 flex-col gap-1 overflow-auto rounded-lg border border-line p-2">
              {bank.questions.map((q) => (
                <label key={q.id} className="flex items-start gap-2 rounded-md px-2 py-1.5 text-xs hover:bg-line-soft">
                  <input type="checkbox" checked={selected.has(q.id)} onChange={() => toggle(q.id)} className="mt-0.5 h-3.5 w-3.5" />
                  <span>{q.text || "(image question)"}</span>
                </label>
              ))}
              {bank.questions.length === 0 && <p className="px-2 py-1 text-xs text-ink-faint">—</p>}
            </div>
          )}
          <Button type="button" onClick={submit} disabled={selected.size === 0}>
            <Upload className="h-3.5 w-3.5" /> {str("admin_assessments.import_bank_button")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function assessmentToInput(a: {
  name: string; description: string | null; instructions: string | null; category_id: string | null;
  skill_ids: string[]; cert_template_id: string | null;
  passing_marks: number; duration_minutes: number | null; max_attempts: number;
  negative_marking: boolean; negative_marks_per_wrong: number; shuffle_questions: boolean;
  result_visibility: AssessmentInput["result_visibility"]; allow_answer_review: boolean;
  multi_attempt_rule: AssessmentInput["multi_attempt_rule"];
  questions: { type: AssessmentInput["questions"][number]["type"]; text: string | null; image_key: string | null; options: { id: string; text: string | null; image_key?: string | null }[]; correct_option_id: string | null; accepted_answers: string[]; points: number; negative_marks: number | null }[];
}): AssessmentInput {
  return {
    name: a.name, description: a.description, instructions: a.instructions, category_id: a.category_id,
    skill_ids: a.skill_ids, cert_template_id: a.cert_template_id,
    passing_marks: a.passing_marks, duration_minutes: a.duration_minutes, max_attempts: a.max_attempts,
    negative_marking: a.negative_marking, negative_marks_per_wrong: a.negative_marks_per_wrong,
    shuffle_questions: a.shuffle_questions, result_visibility: a.result_visibility,
    allow_answer_review: a.allow_answer_review, multi_attempt_rule: a.multi_attempt_rule,
    questions: a.questions.map((q) => ({
      type: q.type, text: q.text, image_key: q.image_key,
      options: q.options.map((o) => ({ id: o.id, text: o.text, image_key: o.image_key ?? null })),
      correct_option_id: q.correct_option_id, accepted_answers: q.accepted_answers,
      points: q.points, negative_marks: q.negative_marks,
    })),
  };
}

/** The shared builder — identity + settings + question list — used both
 * for a brand-new assessment (assessmentId=null, opened from the New
 * Assessment modal on the list page) and the detail page's own Builder
 * tab (assessmentId set; the save button calls onSave with a PUT, not
 * a POST). assessmentId isn't otherwise read here anymore — Import
 * from Question Bank works purely off local `questions` state (see
 * ImportFromBankDialog's own docstring) so it's available in both
 * modes, including before the assessment is ever saved.
 * AssessmentCreate/AssessmentUpdate share this exact shape server-side
 * (full-replace, no PATCH) — see schemas/assessment.py — so one form
 * component covers both. */
export function AssessmentForm({
  initial, assessmentId, onSave, onCancel, saving, error, saveLabel, savingLabel, str,
}: {
  initial: AssessmentInput;
  assessmentId: string | null;
  onSave: (value: AssessmentInput) => void;
  // Only passed on the standalone Create page (see assessments/add/
  // page.tsx) — the detail page's own Builder tab edits this same form
  // inline, with nowhere else for "Cancel" to sensibly navigate to.
  onCancel?: () => void;
  saving: boolean;
  error: string | null;
  saveLabel: string;
  savingLabel: string;
  str: (key: string, vars?: Record<string, string | number>) => string;
}) {
  const { data: categories } = useCategories();
  const { data: certTemplates } = useCertTemplates();
  const { data: skills } = useSkills();

  const [name, setName] = useState(initial.name);
  const [description, setDescription] = useState(initial.description ?? "");
  const [instructions, setInstructions] = useState(initial.instructions ?? "");
  const [categoryId, setCategoryId] = useState(initial.category_id ?? "");
  const [skillIds, setSkillIds] = useState<string[]>(initial.skill_ids);
  const [certTemplateId, setCertTemplateId] = useState(initial.cert_template_id ?? "");
  const [passingMarks, setPassingMarks] = useState(initial.passing_marks);
  const [durationMinutes, setDurationMinutes] = useState<string>(initial.duration_minutes?.toString() ?? "");
  const [maxAttempts, setMaxAttempts] = useState(initial.max_attempts);
  const [negativeMarking, setNegativeMarking] = useState(initial.negative_marking);
  const [negativeMarksPerWrong, setNegativeMarksPerWrong] = useState(initial.negative_marks_per_wrong);
  const [shuffleQuestions, setShuffleQuestions] = useState(initial.shuffle_questions);
  const [resultVisibility, setResultVisibility] = useState(initial.result_visibility);
  const [allowAnswerReview, setAllowAnswerReview] = useState(initial.allow_answer_review);
  const [multiAttemptRule, setMultiAttemptRule] = useState(initial.multi_attempt_rule);
  const [questions, setQuestions] = useState<AssessmentQuestionInput[]>(initial.questions);
  const [importOpen, setImportOpen] = useState(false);
  // "Marks per question" bulk-set, right above the question list —
  // setting questions one at a time was tricky with many of them, per
  // the org admin's own request. An explicit "Apply to All" button
  // (rather than applying on every keystroke) so it only overwrites
  // every question's points when deliberately clicked; a question that
  // needs MORE than the bulk value can still be bumped up individually
  // afterward, right in its own points field, exactly as before.
  const [bulkPoints, setBulkPoints] = useState<string>("");
  const applyBulkPoints = () => {
    const n = Math.max(1, Number(bulkPoints) || 1);
    setQuestions((prev) => prev.map((q) => ({ ...q, points: n })));
  };

  const toggleSkill = (id: string) => setSkillIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  const totalMarks = questions.reduce((sum, q) => sum + q.points, 0);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onSave(assessmentToInput({
      name: name.trim(), description: description.trim() || null, instructions: instructions.trim() || null,
      category_id: categoryId || null, skill_ids: skillIds, cert_template_id: certTemplateId || null,
      passing_marks: passingMarks, duration_minutes: durationMinutes === "" ? null : Number(durationMinutes),
      max_attempts: maxAttempts, negative_marking: negativeMarking, negative_marks_per_wrong: negativeMarksPerWrong,
      shuffle_questions: shuffleQuestions, result_visibility: resultVisibility, allow_answer_review: allowAnswerReview,
      multi_attempt_rule: multiAttemptRule, questions,
    }));
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      {error && <p className="rounded-lg bg-danger-soft px-3 py-2 text-xs text-danger">{error}</p>}

      <div className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-5">
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={str("admin_assessments.name_placeholder")} autoFocus required />
        <Textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder={str("admin_assessments.description_placeholder")} rows={2} />
        <Textarea value={instructions} onChange={(e) => setInstructions(e.target.value)} placeholder={str("admin_assessments.instructions_placeholder")} rows={2} />
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <p className="mb-1 text-[11px] text-ink-soft">{str("admin_assessments.category_label")}</p>
            <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className={selectClass()}>
              <option value="">{str("admin_assessments.no_category_option")}</option>
              {categories?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <p className="mb-1 text-[11px] text-ink-soft">{str("admin_assessments.cert_template_label")}</p>
            <select value={certTemplateId} onChange={(e) => setCertTemplateId(e.target.value)} className={selectClass()}>
              <option value="">{str("admin_assessments.no_cert_option")}</option>
              {certTemplates?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
        </div>
        {!!skills?.length && (
          <div>
            <p className="mb-1.5 text-[11px] text-ink-soft">{str("admin_assessments.skills_label")}</p>
            <div className="flex flex-wrap gap-1.5">
              {skills.map((s) => (
                <button
                  key={s.id} type="button" onClick={() => toggleSkill(s.id)}
                  className={`rounded-full border px-2.5 py-1 text-[11px] ${skillIds.includes(s.id) ? "border-ink bg-ink text-white" : "border-line text-ink-soft"}`}
                >
                  {s.name}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-5">
        <h3 className="text-sm font-medium text-ink">{str("admin_assessments.settings_heading")}</h3>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div>
            <p className="mb-1 text-[11px] text-ink-soft">{str("admin_assessments.passing_marks_label")}</p>
            <Input type="number" min={0} value={passingMarks} onChange={(e) => setPassingMarks(Math.max(0, Number(e.target.value) || 0))} className="h-9 text-xs" />
          </div>
          <div>
            <p className="mb-1 text-[11px] text-ink-soft">{str("admin_assessments.duration_label")}</p>
            <Input type="number" min={1} value={durationMinutes} onChange={(e) => setDurationMinutes(e.target.value)} className="h-9 text-xs" />
          </div>
          <div>
            <p className="mb-1 text-[11px] text-ink-soft">{str("admin_assessments.max_attempts_label")}</p>
            <Input type="number" min={1} value={maxAttempts} onChange={(e) => setMaxAttempts(Math.max(1, Number(e.target.value) || 1))} className="h-9 text-xs" />
          </div>
        </div>
        <label className="flex items-center justify-between gap-3 text-xs text-ink-soft">
          {str("admin_assessments.negative_marking_label")}
          <Switch checked={negativeMarking} onCheckedChange={setNegativeMarking} />
        </label>
        {negativeMarking && (
          <div>
            <p className="mb-1 text-[11px] text-ink-soft">{str("admin_assessments.negative_marks_per_wrong_label")}</p>
            <Input type="number" min={0} value={negativeMarksPerWrong} onChange={(e) => setNegativeMarksPerWrong(Math.max(0, Number(e.target.value) || 0))} className="h-9 w-32 text-xs" />
          </div>
        )}
        <label className="flex items-center justify-between gap-3 text-xs text-ink-soft">
          {str("admin_assessments.shuffle_questions_label")}
          <Switch checked={shuffleQuestions} onCheckedChange={setShuffleQuestions} />
        </label>
        <label className="flex items-center justify-between gap-3 text-xs text-ink-soft">
          {str("admin_assessments.allow_answer_review_label")}
          <Switch checked={allowAnswerReview} onCheckedChange={setAllowAnswerReview} />
        </label>
        <div>
          <p className="mb-1 text-[11px] text-ink-soft">{str("admin_assessments.result_visibility_label")}</p>
          <select value={resultVisibility} onChange={(e) => setResultVisibility(e.target.value as AssessmentInput["result_visibility"])} className={selectClass()}>
            <option value="immediate">{str("admin_assessments.result_visibility_immediate")}</option>
            <option value="later">{str("admin_assessments.result_visibility_later")}</option>
          </select>
        </div>
        <div>
          <p className="mb-1 text-[11px] text-ink-soft">{str("admin_assessments.multi_attempt_rule_label")}</p>
          <select value={multiAttemptRule} onChange={(e) => setMultiAttemptRule(e.target.value as AssessmentInput["multi_attempt_rule"])} className={selectClass()}>
            <option value="highest">{str("admin_assessments.multi_attempt_highest")}</option>
            <option value="latest">{str("admin_assessments.multi_attempt_latest")}</option>
            <option value="first">{str("admin_assessments.multi_attempt_first")}</option>
          </select>
        </div>
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-5">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-medium text-ink">
            {str("admin_assessments.questions_heading")} — {str("admin_assessments.total_marks_label")}: {totalMarks}
          </h3>
          <div className="flex gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={() => setImportOpen(true)}>
              <Upload className="h-3.5 w-3.5" /> {str("admin_assessments.import_from_bank")}
            </Button>
            <Button type="button" variant="secondary" size="sm" onClick={() => setQuestions((prev) => [...prev, blankQuestion()])}>
              <Plus className="h-3.5 w-3.5" /> {str("admin_assessments.add_question")}
            </Button>
          </div>
        </div>
        {questions.length > 0 && (
          <div className="flex items-center gap-2 rounded-lg border border-line-soft bg-line-soft/40 px-3 py-2">
            <p className="text-[11px] text-ink-soft">{str("admin_assessments.marks_per_question_label")}</p>
            <Input
              type="number" min={1} value={bulkPoints}
              onChange={(e) => setBulkPoints(e.target.value)}
              className="h-8 w-20 text-xs"
            />
            <Button type="button" variant="secondary" size="sm" onClick={applyBulkPoints} disabled={!bulkPoints}>
              {str("admin_assessments.apply_to_all_button")}
            </Button>
          </div>
        )}
        {questions.length === 0 && <p className="text-xs text-ink-faint">{str("admin_assessments.no_questions_yet")}</p>}
        {questions.map((q, i) => (
          <AssessmentQuestionEditor
            key={i} q={q} index={i} str={str}
            onChange={(next) => setQuestions((prev) => prev.map((p, pi) => (pi === i ? next : p)))}
            onRemove={() => setQuestions((prev) => prev.filter((_, pi) => pi !== i))}
          />
        ))}
      </div>

      <div className="flex items-center gap-2">
        <Button type="submit" disabled={saving || !name.trim()} className="self-start">
          {saving ? savingLabel : saveLabel}
        </Button>
        {onCancel && (
          <Button type="button" variant="secondary" onClick={onCancel} disabled={saving} className="self-start">
            {str("admin_assessments.cancel_button")}
          </Button>
        )}
      </div>

      <ImportFromBankDialog
        open={importOpen} onOpenChange={setImportOpen} str={str}
        onImport={(imported) => setQuestions((prev) => [...prev, ...imported])}
      />
    </form>
  );
}
