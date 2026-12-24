import { expect, test } from "vitest";
import { exampleA, exampleB, exampleC } from "../src/engine/examples.ts";
import { findMistake } from "../src/engine/hourly/find.ts";
import { payrollMessage } from "../src/engine/hourly/message.ts";
import { blankMonthly, readMonthly, toMonthlyDraft } from "../src/ui/monthlyForm.ts";
import { bigChange } from "../src/ui/Answer.tsx";
import { blankDraft, newShift, QUESTIONS, questionProblems, readDraft, toDraft } from "../src/ui/form.ts";

test("the example survives a trip through the form unchanged", () => {
  expect(readDraft(toDraft(exampleB))).toEqual({ input: exampleB });
});
test("an empty form says what is missing", () => {
  expect(readDraft(blankDraft())).toMatchObject({ problems: expect.arrayContaining(["Enter your pay per hour, such as 18.40.", "Choose a date for shift 1."]) });
});
test("a new shift copies the last one onto the next day", () => {
  const last = { ...newShift("a"), date: "2026-12-31", start: "09:00", end: "17:00" };
  expect(newShift("b", last)).toMatchObject({ date: "2027-01-01", start: "09:00", end: "17:00" });
});
test("the payroll message names the amount and how to check it", () => {
  const r = findMistake(exampleB);
  const text = payrollMessage(exampleB, r, r.explanations[0]);
  expect(text).toContain("which is $55.20 less");
  expect(text).toContain("7 hours 45 minutes was entered as 7.45.");
  expect(text).toContain("Basic pay should be $1,426.00. With this mistake it comes to $1,370.80.");
});
test("with no answer, the message asks and does not guess", () => {
  expect(payrollMessage(exampleC, findMistake(exampleC))).toContain("I could not find the reason");
});

test("the monthly example survives a trip through the form unchanged", () => {
  expect(readMonthly(toMonthlyDraft(exampleA))).toEqual({ input: exampleA });
});
test("an unknown new amount is passed on as unknown, never as zero", () => {
  const d = { ...toMonthlyDraft(exampleA), have: "last" as const };
  d.lines = d.lines.map((l) => (l.name === "Loan B" ? { ...l, said: "unknown" as const } : l));
  expect(readMonthly(d)).toMatchObject({ input: { saidChanges: [{ name: "Loan B", amount: null }] } });
});
test("an empty monthly form says what is missing", () => {
  expect(readMonthly(blankMonthly())).toMatchObject({ problems: [expect.stringContaining("last month’s payslip"), expect.stringContaining("this month’s payslip")] });
});

test("each question is judged on its own answers only", () => {
  const blank = blankDraft(), full = toDraft(exampleB);
  expect(questionProblems(blank, "rate")).toEqual(["Enter your pay per hour, such as 18.40."]);
  expect(questionProblems(blank, "extras")).toEqual([]);
  expect(questionProblems(blank, "shifts")).toEqual(["Choose a date for shift 1.", "Enter the start and end times for shift 1."]);
  expect(questionProblems(blank, "paid")).toEqual(["Enter the pay you received, such as 1396.30."]);
  for (const q of QUESTIONS) expect(questionProblems(full, q)).toEqual([]);
});
test("the big numbers on the answer come from the person's own payslip", () => {
  const r = findMistake(exampleB);
  expect(bigChange(exampleB, r, r.explanations[0]!)).toMatchObject({ from: { value: "7:45" }, to: { value: "7.45" } });
});
