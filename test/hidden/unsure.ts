/** Practice data only: how often a gap with no known cause still gets a "possible" match when times are unsure. */
import { findMistake } from "../../src/engine/hourly/find.ts";
import type { Sureness } from "../../src/engine/hourly/types.ts";
import { makeCases } from "./referee.ts";

const cases = makeCases(11, { "one mistake": 0, "no known cause": 300, "two mistakes": 0, "one time misremembered": 0 });
for (const count of [1, 3, 20]) {
  for (const sureness of ["roughly", "not-sure"] as Sureness[]) {
    let some = 0, many = 0, finding = 0;
    for (const { input } of cases) {
      const r = findMistake({ ...input, shifts: input.shifts.map((s, i) => (i < count ? { ...s, sureness } : s)) });
      if (r.explanations.length) some++;
      if (r.explanations.length > 3) many++;
      if (r.status === "explained" || r.status === "several") finding++;
    }
    console.log(`${count === 20 ? "all" : count} shift(s) ${sureness}: false possibility ${(some / 3).toFixed(1)}%, more than 3 of them ${(many / 3).toFixed(1)}%, false finding ${(finding / 3).toFixed(1)}%`);
  }
}
