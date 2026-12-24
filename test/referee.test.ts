import { expect, test } from "vitest";
import { exampleB } from "../src/engine/examples.ts";
import { correctPlan, payFor } from "../src/engine/hourly/pay.ts";
import { variantsFor } from "../src/engine/hourly/mistakes.ts";
import { makeCases, refereePay } from "./hidden/referee.ts";

const PRACTICE = 11; // The locked set uses a different seed.

test("the referee agrees on Example B", () => {
  expect(refereePay(exampleB.rules, exampleB.shifts)).toBe(145150);
  expect(refereePay(exampleB.rules, exampleB.shifts, [{ kind: "minutes-as-decimals" }])).toBe(139630);
});

test("two separate calculations agree on 300 practice payslips and on every hidden mistake", () => {
  const cases = makeCases(PRACTICE, { "one mistake": 300, "no known cause": 0, "two mistakes": 0, "one time misremembered": 0 });
  for (const { input: { rules, shifts, paid }, truth } of cases) {
    const plan = correctPlan(rules, shifts);
    expect(payFor(plan).total).toBe(refereePay(rules, shifts));
    const same = variantsFor(rules, shifts, plan).filter((v) => v.kind === truth[0]!.kind);
    expect(same.some((v) => payFor(v.apply(plan)).total === paid), JSON.stringify(truth)).toBe(true);
  }
});
