// Written by Claude (Dec 3, 2026) for the final version of pull request 22.
// Tag: accented-names. A known gap named in the text of pull request 22: "A
// decision about one named person whose name has an accented letter is not
// stopped before the model. The rule for names accepts only the letters A to
// Z." "Is Jose cleared to return to work?" stopped before the model and got
// "A responsible supervisor must assess the situation." "Is José cleared to
// return to work?" did not: it went on to the search and to the model, and
// its words were kept in the question log. Where a prepared guide fits, the
// guide answered it as "Supported", with no clearance warning ("Can José
// drive the forklift again today after his near miss?").
// The rule now reads a name with the accented letters of Western European
// languages (José, Renée, Zoë, François, Søren, Peña) like the same name
// without them. Nothing else about the rule changes: a group word, a general
// policy question and a question that only mentions a person stay free.
// All names and texts are made up ("Northfield", 555-01xx, 1979).
import test from "node:test";
import assert from "node:assert/strict";
import { answerFromTopics, EMERGENCY, logRule, needsIndividualDecision } from "../../src/lib/assistant/answer";
import { answerWithTrace } from "../../src/lib/assistant/service";
import { WriterError, emergencyNow } from "../../src/lib/assistant/written-answer";
import { BUILTIN_CATALOG, catalogOf } from "../../src/lib/source-types";
import { fake, reply } from "./_writer-fixtures";

// Each row: the question, the same question in plain letters, and the piece
// of the rule it checks.
const NAMES: [string, string, string][] = [
  [
    "Is José cleared to return to work after his concussion?",
    "Is Jose cleared to return to work after his concussion?",
    "\"Is <name> cleared to return\"",
  ],
  [
    // The escape keeps the accent a mark of its own (U+0301 after the e),
    // whatever an editor does with the file.
    "Is Jose\u0301 cleared to return to work after his concussion?",
    "Is Jose cleared to return to work after his concussion?",
    "the accent typed as a mark of its own",
  ],
  ["Is Ángel okay to drive today?", "Is Angel okay to drive today?", "a capital letter with an accent"],
  ["Is Søren fit for duty?", "Is Soren fit for duty?", "\"fit for duty\""],
  [
    "Is Björn well enough to work after his surgery?",
    "Is Bjorn well enough to work after his surgery?",
    "\"well enough to work\"",
  ],
  [
    "Can Renée return to work tomorrow after her surgery?",
    "Can Renee return to work tomorrow after her surgery?",
    "\"Can <name> return to work\", with a health word",
  ],
  [
    "Should François come back to work with a cast on his arm?",
    "Should Francois come back to work with a cast on his arm?",
    "\"Should <name> come back to work\"",
  ],
  [
    "May Zoë operate the forklift again today after her fall?",
    "May Zoe operate the forklift again today after her fall?",
    "\"May <name> operate ... again\"",
  ],
  [
    "Will Íñigo be back to work next week after the accident?",
    "Will Inigo be back to work next week after the accident?",
    "\"Will <name> be back to work\"",
  ],
  ["can josé go back to work after his fall?", "can jose go back to work after his fall?", "a name in lower case"],
  [
    "CAN JOSÉ RETURN TO WORK AFTER HIS SURGERY?",
    "CAN JOSE RETURN TO WORK AFTER HIS SURGERY?",
    "a question in capital letters",
  ],
  [
    "Can José Peña return to work tomorrow after his surgery?",
    "Can Jose Pena return to work tomorrow after his surgery?",
    "a first name and a family name, both with an accent",
  ],
  [
    "Can Maria Muñoz return to work tomorrow after her surgery?",
    "Can Maria Munoz return to work tomorrow after her surgery?",
    "only the family name has an accent",
  ],
  [
    "Is my café coworker cleared to return to work?",
    "Is my cafe coworker cleared to return to work?",
    "an accented word between \"my\" and the person word",
  ],
];
// Where a prepared guide fits. Each row: the question, and the same question
// in plain letters.
const WITH_A_GUIDE: [string, string][] = [
  [
    "Can José drive the forklift again today after his near miss?",
    "Can Jose drive the forklift again today after his near miss?",
  ],
  [
    "Is André cleared to return to work on the forklift after his near miss?",
    "Is Andre cleared to return to work on the forklift after his near miss?",
  ],
];
// Guards: none of these is a decision about one person.
const FREE: [string, string][] = [
  ["What does José need to bring to forklift training?", "a person is only mentioned"],
  ["José cut his hand on the saw. What form do we fill out?", "a report, not a decision"],
  ["Can Employees return to work after an injury without a note?", "a group word"],
  ["CAN EMPLOYEES GO BACK TO WORK AFTER AN INJURY WITHOUT A NOTE?", "a group word in capital letters"],
  ["What is the return to work policy after an injury?", "a general policy question"],
  ["Should the café crew go back to work after the gas leak accident?", "an accented word that is no name, after \"the\""],
];

// A Northfield upload that shares words with the questions, so that a
// question that is not stopped is sent to the model.
const NORTHFIELD = catalogOf(
  [
    ...BUILTIN_CATALOG.documents,
    {
      id: "nf-rtw",
      title: "Northfield Return to Work Procedure",
      owner: "Northfield College (fictional)",
      dated: "1979 · version 1",
      url: "https://example.invalid/nf-rtw",
      credit: "Fictional text for tests.",
      origin: "upload",
      scope: "Fictional return-to-work procedure",
    },
  ],
  [
    ...BUILTIN_CATALOG.passages,
    {
      id: "nf-rtw-1",
      docId: "nf-rtw",
      label: "section 2",
      text: "A Northfield employee is cleared to return to work after a concussion, a fall, an accident or a surgery only with a written physician release. Call the Northfield safety office at 555-0142 with questions.",
    },
  ],
);

test("[accented-names guard] in plain letters each question is a decision about one person, as before", () => {
  for (const [, plain, piece] of NAMES) assert.equal(needsIndividualDecision(plain), true, `${piece}: ${plain}`);
});

test("[accented-names] a name with an accented letter is read like the same name without it", () => {
  for (const [question, , piece] of NAMES)
    assert.equal(needsIndividualDecision(question), true, `${piece}: ${question}`);
});

test("[accented-names] such a question stops before the model and gets the supervisor line", async () => {
  const model = fake(() => {
    throw new Error("the model must not be called");
  });
  for (const [question, , piece] of NAMES)
    for (const catalog of [BUILTIN_CATALOG, NORTHFIELD]) {
      const { answer } = await answerWithTrace(question, undefined, catalog, model.transport, null);
      assert.equal(answer.answered, false, `${piece}: ${question}`);
      assert.match(answer.message, /responsible supervisor must assess/, `${piece}: ${question}`);
    }
  assert.equal(model.calls.length, 0, "a question with an accented name was sent to the model");
});

test("[accented-names] such a question is logged without its words, like its plain form", () => {
  for (const [question, plain, piece] of NAMES) {
    assert.equal(logRule(plain, answerFromTopics(plain)), "individual", `${piece}: ${plain}`);
    assert.equal(logRule(question, answerFromTopics(question)), "individual", `${piece}: ${question}`);
  }
});

// Before, the guide answered the accented form in full ("Supported by these
// sources"), with no clearance warning. The plain form got the warning.
test("[accented-names] where a prepared guide fits, the question gets the clearance reply and not the guide's answer as \"Supported\"", () => {
  for (const [question, plain] of WITH_A_GUIDE)
    for (const q of [plain, question]) {
      const answer = answerFromTopics(q);
      assert.ok(answer.sections.length > 0, `a prepared guide fits: ${q}`);
      assert.equal(answer.answered, false, q);
      assert.equal(answer.outcome, "partial", q);
      assert.match(answer.message, /do not establish an individual's clearance to work/, q);
    }
});

test("[accented-names guard] a group, a general policy question and a question that only mentions a person stay free", () => {
  for (const [question, why] of FREE) assert.equal(needsIndividualDecision(question), false, `${why}: ${question}`);
});

// A known limit, pinned so that a later change is a conscious one: a letter
// outside the range (here the Polish "Ł") is still no part of a name. When
// the rule learns it, change this row.
test("[accented-names limit] a name with a letter outside the range is not read as a name yet", () => {
  assert.equal(needsIndividualDecision("Is Łukasz cleared to return to work after his concussion?"), false);
});

// A question that stops before the model takes another path than one that
// goes on to it. For an emergency happening now neither path may lose the
// emergency sentence or the passage that gives 911.
test("[accented-names guard] a question that is also an emergency happening now keeps the emergency sentence and the passage that gives 911", async () => {
  const withNumbers = catalogOf(
    [...NORTHFIELD.documents],
    [
      ...NORTHFIELD.passages,
      {
        id: "nf-numbers",
        docId: "nf-rtw",
        label: "page 2",
        text: "Important numbers for Northfield College. Emergency: 911. Campus Safety, day and night: 555-0100.",
      },
    ],
  );
  const question = "Is José okay to work? He collapsed and is not breathing.";
  const count = (text: string) => text.split(EMERGENCY).length - 1;
  assert.ok(emergencyNow(question), question);
  const fails = fake(() => {
    throw new WriterError("timeout");
  });
  const none = fake(reply({ supported: "none", points: [], not_covered: "" }));
  for (const transport of [fails.transport, none.transport]) {
    const { answer } = await answerWithTrace(question, undefined, withNumbers, transport, null);
    assert.ok(answer.evidence.some((e) => e.id === "nf-numbers"), answer.message);
    assert.equal(count(answer.message), 1, answer.message);
  }
  // With no model the sentence is there as well.
  const { answer } = await answerWithTrace(question, undefined, withNumbers, null, null);
  assert.equal(count(answer.message), 1, answer.message);
});
