import type { AssistantAnswer } from "@/lib/assistant/answer";

// A link from a point in the answer to its source under "Check the evidence". It opens that source.
// `inline` is the small numbered form that sits inside the text of an AI-written answer.
// It is as easy to tap as the other buttons (at least 44 by 44 pixels: min-h-11 min-w-11); the
// negative margin (-my-2.5) keeps the line as tall as the text around it (leading-7, 28 pixels).
function SourceLink({ turnId, id, evidence, inline = false }: { turnId: number; id: string; evidence: AssistantAnswer["evidence"]; inline?: boolean }) {
  const number = evidence.findIndex(e => e.id === id) + 1;
  const href = `#source-${turnId}-${id}`;
  const open = () => { const detail = document.getElementById(`source-${turnId}-${id}`); if (detail instanceof HTMLDetailsElement) detail.open = true; };
  return inline
    ? <a className="-my-2.5 inline-flex min-h-11 min-w-11 items-center justify-center whitespace-nowrap align-middle text-xs font-semibold text-teal-900 underline focus-visible:outline-2" title={evidence[number - 1]?.title} onClick={open} href={href}><span className="sr-only">Source </span>[{number}]</a>
    : <a className="inline-flex min-h-11 items-center rounded-lg bg-teal-50 px-3 text-xs font-semibold text-teal-900 underline focus-visible:outline-2" onClick={open} href={href}>Source {number}</a>;
}

// The body of an answer.
// An AI-written answer reads as one answer: its points follow each other in one block, each with
// small numbered links to its sources. The documents are named once, in the list of sources below it.
// A source guide and a source search keep one block per point, because there the line above each
// point (the rule and where it applies) belongs to that point.
export default function AnswerPoints({ turnId, result }: { turnId: number; result: AssistantAnswer }) {
  if (result.method !== "ai-written") return <>{result.sections.map(section => <section key={section.id} className="border-l-4 border-teal-600 pl-4"><p className="text-xs font-semibold text-teal-800">{section.scope}</p><h4 className="mt-1 font-semibold">{section.title}</h4><p className="mt-2 text-sm leading-7 text-slate-700">{section.summary}</p><div className="mt-2 flex flex-wrap gap-2">{section.evidenceIds.map(id => <SourceLink key={id} turnId={turnId} id={id} evidence={result.evidence} />)}</div></section>)}</>;
  if (result.sections.length === 0) return null;
  return <section aria-label="Answer" className="border-l-4 border-teal-600 pl-4"><h4 className="text-xs font-semibold uppercase tracking-wide text-teal-800">Answer</h4><div className="mt-2 space-y-3">{result.sections.map(section => <p key={section.id} className="text-base leading-7 text-slate-800"><strong className="font-semibold text-slate-950">{/[.!?:]$/.test(section.title) ? section.title : `${section.title}.`}</strong> {section.summary}{section.evidenceIds.map(id => <SourceLink key={id} turnId={turnId} id={id} evidence={result.evidence} inline />)}</p>)}</div></section>;
}
