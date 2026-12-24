import { expect, test } from "vitest";
import { exampleB, exampleC } from "../src/engine/examples.ts";
import { findMistake } from "../src/engine/hourly/find.ts";
import { payrollMessage } from "../src/engine/hourly/message.ts";
import { blankDraft, newShift, readDraft, toDraft } from "../src/ui/form.ts";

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
