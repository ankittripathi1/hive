import { Button } from "@/shared/ui/button";
import type { PermissionAnswer } from "@shared/bee";
import { useId, useState } from "react";
import { MessageCircleQuestion } from "lucide-react";

export type Question = {
  question: string;
  header?: string;
  multiSelect: boolean;
  options: { label: string; description?: string }[];
};

// One question's picks. `other` is the typed answer, used when `otherOn` is set.
export type Pick = { labels: string[]; other: string; otherOn: boolean };

// Reads the questions from an AskUserQuestion input. Returns null when the input
// doesn't have the expected shape, so the caller can show the plain approval card.
export function parseQuestions(input: unknown): Question[] | null {
  const list = (input as { questions?: unknown })?.questions;
  if (!Array.isArray(list) || list.length === 0) return null;
  const questions: Question[] = [];
  for (const raw of list) {
    const q = raw as Record<string, unknown>;
    if (typeof q?.question !== "string" || !Array.isArray(q.options)) return null;
    const options: Question["options"] = [];
    for (const o of q.options) {
      const opt = o as Record<string, unknown>;
      if (typeof opt?.label !== "string" || !opt.label.trim()) return null;
      options.push({ label: opt.label, description: typeof opt.description === "string" ? opt.description : undefined });
    }
    questions.push({
      question: q.question,
      header: typeof q.header === "string" ? q.header : undefined,
      multiSelect: q.multiSelect === true,
      options,
    });
  }
  return questions;
}

// Turns the picks into Claude's answer format: question text to the chosen
// labels, joined with ", " for multi-select. Returns null while any question
// has no answer yet.
export function buildAnswers(questions: Question[], picks: Pick[]): Record<string, string> | null {
  const answers: Record<string, string> = {};
  for (const [i, q] of questions.entries()) {
    const pick = picks[i];
    const chosen = [...(pick?.labels ?? [])];
    if (pick?.otherOn) {
      if (!pick.other.trim()) return null;
      chosen.push(pick.other.trim());
    }
    if (chosen.length === 0) return null;
    answers[q.question] = chosen.join(", ");
  }
  return answers;
}

type Props = {
  questions: Question[];
  onAnswer: (answer: PermissionAnswer) => void | Promise<void>;
};

// Shows Claude's AskUserQuestion as a form. The bee waits until the user sends
// answers or skips. Each question has its options plus an "Other" text field.
export function QuestionPrompt({ questions, onAnswer }: Props) {
  const id = useId();
  const [picks, setPicks] = useState<Pick[]>(() => questions.map(() => ({ labels: [], other: "", otherOn: false })));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const answers = buildAnswers(questions, picks);

  function update(i: number, change: (pick: Pick) => Pick) {
    setPicks((all) => all.map((pick, j) => (j === i ? change(pick) : pick)));
  }
  function choose(i: number, q: Question, label: string) {
    update(i, (pick) =>
      q.multiSelect
        ? { ...pick, labels: pick.labels.includes(label) ? pick.labels.filter((l) => l !== label) : [...pick.labels, label] }
        : { ...pick, labels: [label], otherOn: false },
    );
  }
  function chooseOther(i: number, q: Question, on: boolean) {
    update(i, (pick) => (q.multiSelect ? { ...pick, otherOn: on } : { ...pick, labels: [], otherOn: true }));
  }
  async function send(value: PermissionAnswer) {
    setPending(true);
    setError("");
    try { await onAnswer(value); }
    catch (err) { setError(err instanceof Error ? err.message : String(err)); setPending(false); }
  }

  return (
    <section data-slot="question-card" aria-label="Claude has a question" aria-busy={pending} className="hive-approval-arrive mb-3 max-h-[50vh] min-w-0 space-y-4 overflow-y-auto rounded-xl border border-ask/40 bg-ask/5 p-4 text-sm">
      <div role="status" className="flex items-center gap-1.5 text-xs font-semibold text-ask">
        <MessageCircleQuestion aria-hidden="true" className="size-3.5" />
        {pending ? "Sending your answers…" : "Claude has a question for you"}
      </div>
      {questions.map((q, i) => {
        const pick = picks[i];
        const type = q.multiSelect ? "checkbox" : "radio";
        const name = `${id}-question-${i}`;
        return (
          <fieldset key={q.question} disabled={pending} className="min-w-0 space-y-2">
            <legend className="mb-2">
              {q.header && <span className="mb-1 block text-xs text-muted-foreground">{q.header}</span>}
              <span className="block break-words font-medium">{q.question}</span>
            </legend>
            {q.options.map((opt) => (
              <label key={opt.label} className="flex cursor-pointer items-start gap-2 rounded-md px-2 py-1.5 hover:bg-ask/10">
                <input type={type} name={name} className="mt-0.5 accent-ask" checked={pick.labels.includes(opt.label)} onChange={() => choose(i, q, opt.label)} />
                <span className="min-w-0">
                  <span className="block break-words">{opt.label}</span>
                  {opt.description && <span className="block break-words text-xs text-muted-foreground">{opt.description}</span>}
                </span>
              </label>
            ))}
            <div className="flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-ask/10">
              <label className="flex cursor-pointer items-center gap-2">
                <input type={type} name={name} className="accent-ask" checked={pick.otherOn} onChange={(e) => chooseOther(i, q, e.target.checked)} />
                <span>Other</span>
              </label>
              <input
                type="text"
                aria-label={`Other answer for: ${q.question}`}
                placeholder="Other"
                value={pick.other}
                onChange={(e) => {
                  const other = e.target.value;
                  update(i, (p) => ({ ...p, other, otherOn: true, labels: q.multiSelect ? p.labels : [] }));
                }}
                className="min-w-0 flex-1 rounded-md border border-border bg-background px-2 py-1 text-sm outline-none focus:border-ask"
              />
            </div>
          </fieldset>
        );
      })}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={pending || !answers} onClick={() => answers && void send({ answers })}>
          Send answers
        </Button>
        <Button size="sm" variant="outline" disabled={pending} onClick={() => void send("deny")}>
          Skip
        </Button>
      </div>
      {error && <p role="alert" className="text-xs text-destructive">Could not send your answers: {error}</p>}
    </section>
  );
}
