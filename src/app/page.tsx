import { exampleA, exampleB } from "../engine/examples.ts";
import results from "../../test/hidden/results.json";
import { findMistake } from "../engine/hourly/find.ts";
import { sayExplanation } from "../engine/hourly/message.ts";
import { correctPlan, payFor } from "../engine/hourly/pay.ts";
import { formatMoney } from "../engine/money.ts";
import { describeChanges, explainMonthly } from "../engine/monthly/compare.ts";
import { Story } from "../ui/Story.tsx";

/** Every figure in the story comes from the pay engine, worked out when the site is built. */
export default function Home() {
  const { rules, shifts, paid } = exampleB;
  const pay = payFor(correctPlan(rules, shifts));
  const result = findMistake(exampleB);
  const money = (m: number) => formatMoney(m, rules.currency);
  const gap = pay.total - paid;
  const month = explainMonthly(exampleA);
  const naira = (m: number) => formatMoney(m, exampleA.currency);
  const sets = Object.values(results);
  const count = (key: "total" | "right" | "unsure" | "wrong") => sets.reduce((n, s) => n + s[key], 0);
  return (
    <Story
      shifts={shifts.length}
      rate={money(rules.rate)}
      should={money(pay.total)}
      paid={money(paid)}
      lost={Array.from({ length: shifts.length + 1 }, (_, i) => money((gap * i) / shifts.length))}
      suspects={result.tested.map((t) => ({ name: t.name, amount: money(t.amount), fits: t.fits }))}
      versions={result.versionsTested}
      answer={sayExplanation(result.explanations[0]!, exampleB)}
      tested={{ total: count("total"), right: count("right"), unsure: count("unsure"), wrong: count("wrong") }}
      monthly={{
        why: describeChanges(month.changes, exampleA.currency).join(" "), before: naira(month.lastCheck!.sum), after: naira(exampleA.bankNow!),
        leftOver: naira(Math.abs(month.notExplained!)),
      }}
    />
  );
}
