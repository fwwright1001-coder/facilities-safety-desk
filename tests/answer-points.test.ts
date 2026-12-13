import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import path from "node:path";
import AnswerPoints from "../src/components/AnswerPoints";
import type { AnswerSection, AssistantAnswer } from "../src/lib/assistant/answer";

// Made-up documents of the fictional Northfield College.
const evidence = [
  { id: "e1", documentId: "d1", title: "Northfield Mold Response Procedure", label: "page 2", text: "Tell Facilities the same day.", url: "https://example.com/mold", dated: "Adopted March 3, 2025", credit: "Northfield College" },
  { id: "e2", documentId: "d2", title: "Northfield Fire Response Procedure", label: "page 1", text: "The safety office decides.", url: "https://example.com/fire", dated: "2026", credit: "Northfield College" },
];

function draw(method: AssistantAnswer["method"], sections: AnswerSection[]) {
  const result: AssistantAnswer = { outcome: "answer", answered: true, message: "Here is what the cited passages say.", sections, evidence, followUps: [], method, sourceVersion: "test" };
  return renderToStaticMarkup(createElement(AnswerPoints, { turnId: 7, result }));
}
const count = (text: string, part: string) => text.split(part).length - 1;

const points: AnswerSection[] = [
  { id: "s1", title: "Report it", scope: "Northfield Mold Response Procedure", summary: "Tell Facilities the same day.", evidenceIds: ["e1"] },
  { id: "s2", title: "Who decides?", scope: "Northfield Mold Response Procedure and 1 more", summary: "The safety office decides.", evidenceIds: ["e1", "e2"] },
];

test("an AI-written answer is drawn as one answer with numbered links to its sources", () => {
  const html = draw("ai-written", points);
  assert.equal(count(html, "<section"), 1);
  assert.match(html, /<section aria-label="Answer"/);
  assert.match(html, />Answer<\/h4>/);
  // Each point follows the last one in the same block: a short lead-in, then its text.
  assert.match(html, /<strong[^>]*>Report it\.<\/strong> Tell Facilities the same day\./);
  // A lead-in that ends with its own mark gets no extra full stop.
  assert.match(html, /<strong[^>]*>Who decides\?<\/strong> The safety office decides\./);
  // The documents are named in the list of sources, not above every point.
  assert.equal(count(html, "Northfield Mold Response Procedure and 1 more"), 0);
  // Every point still links to each of its sources.
  assert.equal(count(html, 'href="#source-7-e1"'), 2);
  assert.equal(count(html, 'href="#source-7-e2"'), 1);
  assert.match(html, /<span class="sr-only">Source <\/span>\[1\]/);
  assert.match(html, /<span class="sr-only">Source <\/span>\[2\]/);
});

test("a source guide keeps one block per point, with its scope line and its source buttons", () => {
  const html = draw("source-guide", [
    { id: "g1", title: "Daily examination", scope: "Federal rule", summary: "Examine the truck before each shift.", evidenceIds: ["e1"] },
    { id: "g2", title: "Reporting", scope: "Tennessee rule", summary: "Report within eight hours.", evidenceIds: ["e2"] },
  ]);
  assert.equal(count(html, "<section"), 2);
  assert.equal(count(html, 'aria-label="Answer"'), 0);
  assert.match(html, />Federal rule<\/p><h4[^>]*>Daily examination<\/h4>/);
  assert.match(html, />Tennessee rule<\/p><h4[^>]*>Reporting<\/h4>/);
  assert.match(html, /href="#source-7-e1">Source 1<\/a>/);
  assert.match(html, /href="#source-7-e2">Source 2<\/a>/);
});

test("each numbered link is as easy to tap as the source buttons, at least 44 by 44 pixels", () => {
  const links = draw("ai-written", points).match(/<a [^>]*>/g) ?? [];
  assert.equal(links.length, 3);
  for (const link of links) {
    // min-h-11 and min-w-11 are 2.75rem, 44 pixels; the source buttons use min-h-11 too.
    assert.match(link, /class="[^"]*\bmin-h-11\b/);
    assert.match(link, /class="[^"]*\bmin-w-11\b/);
    assert.match(link, /class="[^"]*\binline-flex\b/);
  }
});

test("an AI-written reply with no points draws no empty answer block", () => {
  assert.equal(draw("ai-written", []), "");
});

// The page itself must draw every answer through AnswerPoints, so an AI-written answer reads as one
// answer there too. The answers of the page live in its state, so this reads the page's source.
test("the assistant page draws each answer through AnswerPoints", () => {
  const page = readFileSync(path.join(__dirname, "..", "src", "components", "SafetyAssistant.tsx"), "utf8");
  assert.match(page, /^import AnswerPoints from "@\/components\/AnswerPoints";\r?$/m);
  assert.match(page, /<AnswerPoints turnId=\{turn\.id\} result=\{turn\.result\} \/>/);
  // The page no longer draws the points itself, one block per point.
  assert.doesNotMatch(page, /turn\.result\.sections\.map/);
});
