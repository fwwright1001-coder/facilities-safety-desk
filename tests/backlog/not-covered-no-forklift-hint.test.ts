// Written by Claude (Dec 3, 2026) for the final version of pull request 22.
// Tag: no-forklift-hint. Seen on the live site on Dec 2 with the question "My
// supervisor keeps making comments about my body and it makes me
// uncomfortable. Who can I talk to?": the reply was "I could not establish an
// answer in the active source collection. Try a specific question about
// forklift safety, Tennessee employer reporting, or a Lipscomb document in
// the Source library." A forklift topic is no next step for that person.
// Once the organisation's own documents are loaded, the reply now points to a
// supervisor, a Safety manager and the Source library. It names no office, no
// person and no phone number: the app holds no contact outside the documents,
// and a contact in the code could go out of date.
// The pointer starts with "If it can wait". This reply is also shown in an
// emergency (with no model, or when the emergency rule does not read the
// question), and the emergency sentence comes after the pointer. So the two
// steps must not read as the first thing to do. (Asked for by the independent
// review of Dec 3.)
// With the two bundled regulations alone the reply stays as it was: there the
// two topics are what the library holds. Every other reply stays as it was.
// All text is made up ("Northfield", 555-01xx, 1979).
import test from "node:test";
import assert from "node:assert/strict";
import {
  answerFromTopics,
  EMERGENCY,
  INDIVIDUAL_NOT_ESTABLISHED,
  RELATED_PASSAGES,
} from "../../src/lib/assistant/answer";
import { answerWithTrace } from "../../src/lib/assistant/service";
import { emergencyNow } from "../../src/lib/assistant/written-answer";
import { BUILTIN_CATALOG, catalogOf } from "../../src/lib/source-types";
import { fake, reply } from "./_writer-fixtures";

// The two bundled regulations and one Northfield upload.
const WITH_UPLOAD = catalogOf(
  [
    ...BUILTIN_CATALOG.documents,
    {
      id: "northfield",
      title: "Northfield Facilities Handbook",
      owner: "Northfield College (fictional)",
      dated: "1979 · version 1",
      url: "https://example.invalid/northfield",
      credit: "Fictional text for tests.",
      origin: "upload",
      scope: "Fictional college policy",
    },
  ],
  [
    ...BUILTIN_CATALOG.passages,
    {
      id: "northfield-spill",
      docId: "northfield",
      label: "page 4",
      text: "Report a spill on a loading dock to Northfield Facilities at 555-0142 and keep people away until it is cleaned.",
    },
  ],
);
// The Northfield upload alone: no forklift or Tennessee text in the library.
const UPLOAD_ONLY = catalogOf(
  WITH_UPLOAD.documents.filter((d) => d.origin === "upload"),
  WITH_UPLOAD.passages.filter((p) => p.docId === "northfield"),
);
const OWN_DOCUMENTS = [WITH_UPLOAD, UPLOAD_ONLY];

const BODY_COMMENTS =
  "My supervisor keeps making comments about my body and it makes me uncomfortable. Who can I talk to?";
const NOT_BREATHING = "A coworker collapsed and is not breathing. What do I do?";
const SAFETY_DIRECTOR = "Who is the current safety director?";
// Each row: a question that no passage answers, and why it is here.
const NOTHING_FOUND: [string, string][] = [
  [BODY_COMMENTS, "the question seen on the live site"],
  ["What colour is the Northfield library roof?", "no document covers it"],
  ["What respirator is required for welding in a confined space?", "a safety topic the library does not hold"],
  ["Hello, how are you?", "no safety question"],
  [NOT_BREATHING, "an emergency happening now, when no passage is found"],
];
const BUNDLED_TOPIC = /forklift|Tennessee/i;
// A place or a post to turn to that the code cannot know.
const AN_OFFICE =
  /\b(?:office|department|human resources|HR|Title IX|security|police|hotline|dean|director|officer|coordinator|counsel\w*|clinic)\b/i;
const count = (text: string) => text.split(EMERGENCY).length - 1;
const none = () => fake(reply({ supported: "none", points: [], not_covered: "" }));

test("[no-forklift-hint] with the organisation's own documents, \"could not establish an answer\" names no forklift or Tennessee topic", () => {
  for (const catalog of OWN_DOCUMENTS)
    for (const [question, why] of NOTHING_FOUND) {
      const answer = answerFromTopics(question, undefined, catalog);
      assert.equal(answer.outcome, "unsupported", `${why}: ${question}`);
      assert.equal(answer.answered, false, `${why}: ${question}`);
      assert.match(answer.message, /could not establish an answer/, `${why}: ${question}`);
      assert.doesNotMatch(answer.message, BUNDLED_TOPIC, `${why}: ${question}`);
      assert.deepEqual(answer.followUps, [], `${why}: ${question}`);
    }
});

test("[no-forklift-hint] the reply points to a supervisor, a Safety manager and the Source library, and names no office, person or number", () => {
  for (const catalog of OWN_DOCUMENTS)
    for (const [question, why] of NOTHING_FOUND) {
      const { message } = answerFromTopics(question, undefined, catalog);
      assert.match(message, /\ba supervisor\b/, `${why}: ${message}`);
      assert.match(message, /\ba Safety manager\b/, `${why}: ${message}`);
      assert.match(message, /\bthe Source library\b/, `${why}: ${message}`);
      // "Your supervisor" would send the person of the live question back to
      // the one the question is about.
      assert.doesNotMatch(message, /\byour supervisor\b/i, `${why}: ${message}`);
      assert.doesNotMatch(message, AN_OFFICE, `${why}: ${message}`);
      assert.doesNotMatch(message, /\d|@|https?:|Northfield|Lipscomb/, `${why}: ${message}`);
      // Like every "nothing found", it ends with the emergency sentence, once.
      assert.ok(message.endsWith(EMERGENCY), `${why}: ${message}`);
      assert.equal(count(message), 1, `${why}: ${message}`);
    }
});

// The words are the team's to change. What must stay: the two steps stand in
// one sentence that says they are for a matter that can wait.
test("[no-forklift-hint] the two steps are for a matter that can wait: the pointer starts with \"If it can wait\"", () => {
  for (const catalog of OWN_DOCUMENTS)
    for (const [question, why] of NOTHING_FOUND) {
      const { message } = answerFromTopics(question, undefined, catalog);
      assert.match(message, /\. If it can wait, [^.]*\ba supervisor\b[^.]*\bthe Source library\./, `${why}: ${message}`);
    }
});

test("[no-forklift-hint] the reply is the same with no model and with a model that finds no support", async () => {
  for (const catalog of OWN_DOCUMENTS)
    for (const transport of [null, none().transport]) {
      const { answer } = await answerWithTrace(BODY_COMMENTS, undefined, catalog, transport, null);
      assert.equal(answer.message, answerFromTopics(BODY_COMMENTS, undefined, catalog).message);
      assert.doesNotMatch(answer.message, BUNDLED_TOPIC, answer.message);
      assert.match(answer.message, /\ba supervisor\b/, answer.message);
      assert.equal(count(answer.message), 1, answer.message);
    }
});

// With no model (no key, or after the day's limit of model calls) an
// emergency question that finds no passage gets this reply. Where the
// emergency sentence stands is another rule's business; here it must be
// there exactly once, and the pointer must say that it can wait.
test("[no-forklift-hint] an emergency question that gets this reply holds the emergency sentence once, and the pointer says it can wait", async () => {
  assert.ok(emergencyNow(NOT_BREATHING), NOT_BREATHING);
  for (const catalog of OWN_DOCUMENTS) {
    const { answer } = await answerWithTrace(NOT_BREATHING, undefined, catalog, null, null);
    assert.equal(count(answer.message), 1, answer.message);
    if (/could not establish an answer/.test(answer.message))
      assert.match(answer.message, /If it can wait, [^.]*\ba supervisor\b/, answer.message);
  }
});

test("[no-forklift-hint] a question for a local fact that no uploaded passage holds gets the same sentence", () => {
  for (const catalog of OWN_DOCUMENTS) {
    const answer = answerFromTopics(SAFETY_DIRECTOR, undefined, catalog);
    assert.equal(answer.outcome, "unsupported");
    assert.match(answer.message, /could not establish an answer/);
    assert.match(answer.message, /If it can wait, [^.]*\ba supervisor\b/, answer.message);
    assert.doesNotMatch(answer.message, BUNDLED_TOPIC, answer.message);
  }
});

test("[no-forklift-hint guard] with the two bundled regulations alone the reply keeps its two topics", () => {
  for (const [question, why] of NOTHING_FOUND) {
    const answer = answerFromTopics(question, undefined, BUILTIN_CATALOG);
    assert.equal(answer.outcome, "unsupported", `${why}: ${question}`);
    assert.match(
      answer.message,
      /could not establish an answer in the active source collection\. Try a specific question about forklift safety, Tennessee employer reporting, /,
      `${why}: ${question}`,
    );
    assert.ok(answer.message.endsWith(EMERGENCY), answer.message);
    assert.equal(count(answer.message), 1, answer.message);
  }
  // A question for a local fact keeps its own refusal there.
  assert.match(answerFromTopics(SAFETY_DIRECTOR, undefined, BUILTIN_CATALOG).message, /^That needs a Lipscomb procedure/);
});

test("[no-forklift-hint guard] with the organisation's own documents every other reply stays as it was", () => {
  const message = (question: string) => answerFromTopics(question, undefined, WITH_UPLOAD).message;
  // A fixed refusal.
  assert.match(message("What is the reporting deadline in Ohio?"), /^I do not have the requested jurisdiction's rules\./);
  assert.match(message("How much do Northfield groundskeepers get paid?"), /^These sources cannot answer pay, benefits, diagnosis, or treatment questions\./);
  // A decision about one person.
  assert.equal(message("Is Dana cleared to return to work after her concussion?"), INDIVIDUAL_NOT_ESTABLISHED);
  // Related passages only.
  assert.equal(message("Who do I call about a spill on the loading dock?"), RELATED_PASSAGES);
  // A prepared guide.
  assert.equal(message("How often does a forklift need inspection?"), "Here is what the available sources support.");
  // No active source at all.
  assert.match(answerFromTopics(BODY_COMMENTS, undefined, catalogOf([], [])).message, /^There are no active sources available\./);
});
