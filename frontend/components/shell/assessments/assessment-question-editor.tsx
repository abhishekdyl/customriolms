"use client";
import { CheckCircle2, Circle, Plus, Trash2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { tempId } from "@/lib/quiz-utils";
import type { AssessmentQuestionInput, AssessmentQuestionType } from "@/lib/types";

/** One question row in the assessment builder. Deliberately leaner than
 * Module quiz's own QuestionEditorRow (components/shell/courses/
 * module-editor.tsx) — no image-upload support yet (every option/
 * question here is text-only for now; AssessmentQuestionInput's
 * image_key fields are still wired through end-to-end so adding image
 * upload later is additive, not a reshape). Adds the two things a
 * Module quiz question doesn't have: per-question points/negative_marks
 * (the doc's "har question ke marks define honge"), and the FILE_UPLOAD
 * type (never auto-graded — see assessment_attempt_service.submit_attempt). */
export function AssessmentQuestionEditor({
  q, index, onChange, onRemove, str,
}: {
  q: AssessmentQuestionInput;
  index: number;
  onChange: (next: AssessmentQuestionInput) => void;
  onRemove: () => void;
  str: (key: string, vars?: Record<string, string | number>) => string;
}) {
  const setType = (type: AssessmentQuestionType) => {
    if (type === "mcq" || type === "true_false") {
      const options = type === "true_false"
        ? [{ id: tempId("opt"), text: "True", image_key: null }, { id: tempId("opt"), text: "False", image_key: null }]
        : q.options.length >= 2 ? q.options : [
          { id: tempId("opt"), text: "Option A", image_key: null },
          { id: tempId("opt"), text: "Option B", image_key: null },
        ];
      onChange({ ...q, type, options, correct_option_id: options[0]?.id ?? null, accepted_answers: [] });
    } else if (type === "short_answer") {
      onChange({ ...q, type, options: [], correct_option_id: null, accepted_answers: q.accepted_answers.length ? q.accepted_answers : [""] });
    } else {
      onChange({ ...q, type, options: [], correct_option_id: null, accepted_answers: [] });
    }
  };

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4">
      <div className="flex items-start justify-between gap-3">
        <span className="mt-2 flex-shrink-0 text-xs font-medium text-ink-faint">#{index + 1}</span>
        <select
          value={q.type}
          onChange={(e) => setType(e.target.value as AssessmentQuestionType)}
          className="h-9 flex-shrink-0 rounded-lg border border-line bg-surface px-2 text-xs outline-none focus-visible:border-primary"
        >
          <option value="mcq">{str("admin_assessments.question_type_mcq")}</option>
          <option value="true_false">{str("admin_assessments.question_type_true_false")}</option>
          <option value="short_answer">{str("admin_assessments.question_type_short_answer")}</option>
          <option value="file_upload">{str("admin_assessments.question_type_file_upload")}</option>
        </select>
        <div className="flex flex-1 flex-col gap-1">
          <Input
            value={q.text ?? ""}
            onChange={(e) => onChange({ ...q, text: e.target.value })}
            placeholder={str("admin_assessments.question_text_placeholder")}
          />
        </div>
        <div className="flex flex-shrink-0 items-center gap-1.5">
          <Input
            type="number" min={1} value={q.points}
            onChange={(e) => onChange({ ...q, points: Math.max(1, Number(e.target.value) || 1) })}
            className="h-9 w-16 text-xs" title={str("admin_assessments.points_label")}
          />
          <Button type="button" variant="ghost" size="icon" onClick={onRemove} title={str("admin_assessments.remove_question")}>
            <Trash2 className="h-3.5 w-3.5 text-danger" />
          </Button>
        </div>
      </div>

      {(q.type === "mcq" || q.type === "true_false") && (
        <div className="flex flex-col gap-1.5 pl-7">
          {q.options.map((opt) => (
            <div key={opt.id} className="flex items-center gap-2">
              <button type="button" onClick={() => onChange({ ...q, correct_option_id: opt.id })} className="flex-shrink-0">
                {opt.id === q.correct_option_id ? <CheckCircle2 className="h-3.5 w-3.5 text-success" /> : <Circle className="h-3.5 w-3.5 text-ink-faint" />}
              </button>
              <Input
                value={opt.text ?? ""} disabled={q.type === "true_false"}
                onChange={(e) => onChange({ ...q, options: q.options.map((o) => (o.id === opt.id ? { ...o, text: e.target.value } : o)) })}
                className="h-8 text-xs"
              />
              {q.type === "mcq" && q.options.length > 2 && (
                <button
                  type="button"
                  onClick={() => onChange({ ...q, options: q.options.filter((o) => o.id !== opt.id), correct_option_id: q.correct_option_id === opt.id ? null : q.correct_option_id })}
                >
                  <Trash2 className="h-3 w-3 text-ink-faint" />
                </button>
              )}
            </div>
          ))}
          {q.type === "mcq" && (
            <button
              type="button"
              onClick={() => onChange({ ...q, options: [...q.options, { id: tempId("opt"), text: `Option ${String.fromCharCode(65 + q.options.length)}`, image_key: null }] })}
              className="flex items-center gap-1 self-start text-[11px] text-primary"
            >
              <Plus className="h-3 w-3" /> {str("admin_assessments.add_option")}
            </button>
          )}
        </div>
      )}

      {q.type === "short_answer" && (
        <div className="flex flex-col gap-1.5 pl-7">
          {q.accepted_answers.map((a, ai) => (
            <div key={ai} className="flex items-center gap-2">
              <Input
                value={a} placeholder={str("admin_assessments.accepted_answer_placeholder")}
                onChange={(e) => onChange({ ...q, accepted_answers: q.accepted_answers.map((x, i) => (i === ai ? e.target.value : x)) })}
                className="h-8 text-xs"
              />
              {q.accepted_answers.length > 1 && (
                <button type="button" onClick={() => onChange({ ...q, accepted_answers: q.accepted_answers.filter((_, i) => i !== ai) })}>
                  <Trash2 className="h-3 w-3 text-ink-faint" />
                </button>
              )}
            </div>
          ))}
          <button
            type="button"
            onClick={() => onChange({ ...q, accepted_answers: [...q.accepted_answers, ""] })}
            className="flex items-center gap-1 self-start text-[11px] text-primary"
          >
            <Plus className="h-3 w-3" /> {str("admin_assessments.add_accepted_answer")}
          </button>
        </div>
      )}

      <div className="pl-7">
        <Input
          type="number" min={0} value={q.negative_marks ?? ""}
          placeholder={str("admin_assessments.negative_marks_label")}
          onChange={(e) => onChange({ ...q, negative_marks: e.target.value === "" ? null : Math.max(0, Number(e.target.value)) })}
          className="h-8 w-64 text-xs"
        />
      </div>
    </div>
  );
}

export function blankQuestion(): AssessmentQuestionInput {
  return {
    type: "mcq", text: "", image_key: null,
    options: [
      { id: tempId("opt"), text: "Option A", image_key: null },
      { id: tempId("opt"), text: "Option B", image_key: null },
    ],
    correct_option_id: null, accepted_answers: [], points: 1, negative_marks: null,
  };
}
