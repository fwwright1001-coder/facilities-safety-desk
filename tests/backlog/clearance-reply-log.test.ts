// Written by Claude (Dec 3, 2026) for the final version of pull request 22.
// Tag: clearance-log. A known gap named in the text of pull request 22: "A
// question about one person that says only 'he' or 'she' gets the right
// refusal, but its words stay in the question log."
// With a prepared guide, the reply "These policy excerpts do not establish an
// individual's clearance to work ..." comes from a wider test ("go / return /
// get ... back to work", "certificate ... enough") than the rule that decides
// what the log keeps. That rule wants the person right after "can", "may",
// "should" or "is". So "She had a near miss on the forklift. Does she need
// retraining before she goes back to work?" got the clearance reply and was
// still logged word for word.
// The log rule now also reads the reply: a question that the wider test reads
// as a clearance question and that gets a clearance reply is logged without
// its words, whatever words it used for the person.
// This file checks the rule itself. The same through the ask route and the
// question_log table: tests/backlog/db/clearance-reply-log.test.ts.
// The cost, accepted with this change: the wider test reads pieces of words
// anywhere in the question ("safe" in "safety" before "certificate", "go" in
// "forgot" before "back to work"). So a question with nothing personal that
// gets the same reply loses its words too. The test "[clearance-log cost]"
// below names some of them, so the cost stays visible. And a question about
// one person that gets another reply keeps its words: "Can he go back to work
// on the forklift today?".
// All names and texts are made up ("Northfield", 555-01xx, 1979).
import test from "node:test";
import assert from "node:assert/strict";
import { answerFromTopics, logRule } from "../../src/lib/assistant/answer";
import { answerWithTrace } from "../../src/lib/assistant/service";
import { BUILTIN_CATALOG } from "../../src/lib/source-types";

const CLEARANCE_REPLY = /do not establish an individual's clearance to work/;
// Each row: a question that gets the clearance reply with a prepared guide,
// and the words it uses for the person.
const CLEARANCE: [string, string][] = [
  ["She had a near miss on the forklift. Does she need retraining before she goes back to work?", "\"she\""],
  ["He had a near miss on the forklift. What refresher training must happen before he gets back to driving?", "\"he\""],
  ["Pat had a near miss on the forklift. Does Pat need retraining before going back to work?", "a name that does not stand after \"can\""],
  ["Her forklift certificate is three years old. Is that certificate enough to keep her safe on the truck?", "\"her\", and a certificate as the thing that decides"],
];
// Guards: what the log kept before, it keeps now.
const ANSWERED = ["How often does a forklift need inspection?", "I had a near miss on the forklift. Do I need retraining?"];
const NOT_COVERED = ["How do I report mold in Northfield Hall?", "I forgot my badge. Can I still get back to work in the lab?"];
// More than four prepared guides fit: the reply is the same sentence ("... or
// cover every part of the question"), and nothing in it is about one person.
// This guard holds only while the question has no word pair of the wider
// test: with "safety ... certificate" in it, such a question loses its words.
const MANY_GUIDES =
  "What are the rules for forklift pre-use inspection each shift, refresher training after a near miss, operator training, the certification record, a defective forklift with bad brakes, and leaving a forklift unattended?";

test("[clearance-log] a question that gets the clearance reply is logged without its words", () => {
  for (const [question, person] of CLEARANCE) {
    const answer = answerFromTopics(question);
    assert.equal(answer.answered, false, `${person}: ${question}`);
    assert.match(answer.message, CLEARANCE_REPLY, `${person}: ${question}`);
    assert.equal(logRule(question, answer), "individual", `${person}: ${question}`);
  }
});

test("[clearance-log] the same for the reply the ask route gets from the service", async () => {
  for (const [question, person] of CLEARANCE) {
    const { answer } = await answerWithTrace(question, undefined, BUILTIN_CATALOG, null, null);
    assert.match(answer.message, CLEARANCE_REPLY, `${person}: ${question}`);
    assert.equal(logRule(question, answer), "individual", `${person}: ${question}`);
  }
});

test("[clearance-log guard] a question that a prepared guide answers keeps its words", () => {
  for (const question of ANSWERED) {
    const answer = answerFromTopics(question);
    assert.equal(answer.answered, true, question);
    assert.equal(logRule(question, answer), null, question);
  }
});

test("[clearance-log guard] a question that is not covered keeps its words, also with \"back to work\" in it", () => {
  for (const question of NOT_COVERED) {
    const answer = answerFromTopics(question);
    assert.equal(answer.outcome, "unsupported", question);
    assert.doesNotMatch(answer.message, CLEARANCE_REPLY, question);
    assert.equal(logRule(question, answer), null, question);
  }
});

test("[clearance-log guard] a question that only touches more than four guides gets the same sentence and keeps its words", () => {
  const answer = answerFromTopics(MANY_GUIDES);
  assert.equal(answer.answered, false);
  assert.match(answer.message, CLEARANCE_REPLY);
  assert.equal(logRule(MANY_GUIDES, answer), null);
});

test("[clearance-log guard] the pay rule and the one-person rule decide as before", () => {
  const pay = "How much do forklift operators at Northfield get paid before they go back to work after a near miss?";
  assert.equal(logRule(pay, answerFromTopics(pay)), "pay-medical");
  const person = "Is Dana cleared to return to work after her concussion?";
  assert.equal(logRule(person, answerFromTopics(person)), "individual");
  // A caller that passes no reply gets the answer of the two rules alone.
  assert.equal(logRule(person, { answered: false }), "individual");
  assert.equal(logRule(ANSWERED[0], { answered: false }), null);
});

// The accepted cost, named so that it shows in the test list. These questions
// hold nothing personal. A prepared guide gives them the clearance reply, and
// the wider test reads them as clearance questions (pieces of words, a group,
// a truck, "clearance" as a distance), so they are logged without their words
// as well. The reply a person sees is the same as before this change. If a
// later change makes the wider test read whole words, this test is expected
// to fail and should then be narrowed or removed with that change.
const ORDINARY_THAT_LOSE_WORDS = [
  "We tagged out a forklift with bad brakes. When can we get it back to work?",
  "Can employees go back to work after a near miss on the forklift?",
  "What must a forklift safety training certificate include?",
  "How much overhead clearance does a forklift need to be safe during the pre-use inspection?",
  "I forgot to do the forklift pre-use inspection. Do I do it when the truck is back to work after lunch?",
];

test("[clearance-log cost] some ordinary questions with nothing personal in them also lose their words in the log", async () => {
  for (const question of ORDINARY_THAT_LOSE_WORDS) {
    const answer = answerFromTopics(question);
    assert.equal(answer.answered, false, question);
    assert.match(answer.message, CLEARANCE_REPLY, question);
    assert.equal(logRule(question, answer), "individual", question);
    const { answer: routed } = await answerWithTrace(question, undefined, BUILTIN_CATALOG, null, null);
    assert.equal(logRule(question, routed), "individual", question);
  }
});
