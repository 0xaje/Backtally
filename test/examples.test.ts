import { expect, test } from "vitest";
import { exampleA, exampleB, exampleC } from "../src/engine/examples.ts";
import { answerQuestion, findMistake, nextQuestion } from "../src/engine/hourly/find.ts";
import { explainMonthly } from "../src/engine/monthly/compare.ts";
import { formatMoney } from "../src/engine/money.ts";

test("Example A: two loans ended, one went up, ₦193 is not explained", () => {
  const r = explainMonthly(exampleA);
  expect(r.label).toBe("checked");
  expect([r.lastCheck!.addsUp, r.currentCheck!.addsUp]).toEqual([true, true]);
  expect(r.lastCheck!.sum).toBe(87_858_00);
  expect(r.expected).toBe(153_108_00);
  expect(r.notExplained).toBe(-193_00);
  expect(r.sentence).toBe("Two loans ended. One loan went up by ₦14,500. ₦193 is not explained.");
  expect(r.currentCheck!.notCounted.map((l) => l.name)).toEqual(["Employer pension"]);
});

test("Example B: 7:45 was entered as 7.45, and it is the only answer", () => {
  const r = findMistake(exampleB);
  expect(r.correct).toMatchObject({ basic: 142600, evening: 2550, overtime: 0, total: 145150 });
  expect(r.shortfall).toBe(5520);
  expect(r.status).toBe("explained");
  expect(r.explanations).toHaveLength(1);
  expect(r.explanations[0]!.versions).toEqual([{ says: ["7 hours 45 minutes was entered as 7.45"], shiftIds: [] }]);
  expect(formatMoney(r.shortfall, "USD")).toBe("$55.20");
});

test("Example C: nothing fits, even with two mistakes, so it says so", () => {
  const r = findMistake(exampleC);
  expect(r.shortfall).toBe(3140);
  expect(r.explanations).toEqual([]);
  expect(r.status).toBe("unexplained");
});

test("The two-fit screen: half-hour rounding and a 15-minute break both give $1,405.50", () => {
  const r = findMistake({ ...exampleB, paid: 140550 });
  expect(r.status).toBe("several");
  expect(r.explanations.map((e) => e.kinds[0]).sort()).toEqual(["extra-break", "rounded-down"]);
  const q = nextQuestion(r.explanations)!;
  expect(q.kind).toBe("extra-break");
  expect(answerQuestion(r.explanations, q.kind, true).map((e) => e.kinds)).toEqual([["extra-break"]]);
  expect(answerQuestion(r.explanations, q.kind, false).map((e) => e.kinds)).toEqual([["rounded-down"]]);
});
