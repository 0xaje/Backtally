import { formatMoney } from "../money.ts";
import type { Explanation, HourlyResult } from "./find.ts";
import { MISTAKES, shiftName } from "./mistakes.ts";
import type { PayLines } from "./pay.ts";
import type { HourlyInput } from "./types.ts";

const LINES: [keyof PayLines, string][] = [
  ["basic", "Basic pay"], ["overtime", "Overtime extra"], ["evening", "Evening extra"], ["weekend", "Weekend extra"], ["holiday", "Holiday extra"],
];

export interface ProofRow { name: string; should: number; paid: number }

/** The payslip lines, as they should be and as they come out with the mistake. */
export function proofRows(correct: PayLines, wrong: PayLines): ProofRow[] {
  return LINES.map(([key, name]) => ({ name, should: correct[key], paid: wrong[key] })).filter((r) => r.should !== 0 || r.paid !== 0);
}

/** One plain sentence. When identical shifts fit equally well, it names the mistake and not the shift. */
export function sayExplanation(e: Explanation, input: HourlyInput): string {
  const parts = e.versions.length === 1 ? [...e.versions[0]!.says] : e.kinds.map((k) => MISTAKES[k].name);
  if (e.timeChange) {
    const shift = input.shifts.find((s) => s.id === e.timeChange!.shiftId)!;
    const { minutes } = e.timeChange;
    parts.unshift(`The shift on ${shiftName(shift)} was ${Math.abs(minutes)} minutes ${minutes > 0 ? "longer" : "shorter"} than you remember`);
  }
  return parts.map((p, i) => (i === 0 ? p : p[0]!.toLowerCase() + p.slice(1))).join(", and ");
}

/** A polite message to copy. It never accuses anyone, and Backtally never sends it. */
export function payrollMessage(input: HourlyInput, result: HourlyResult, e?: Explanation): string {
  const money = (m: number) => formatMoney(m, input.rules.currency);
  const gap = result.shortfall;
  const out = [
    "Hello,", "",
    `Please could you check my last payslip? By my hours and rates it should be ${money(result.correct.total)}. I was paid ${money(input.paid)}, which is ${money(Math.abs(gap))} ${gap > 0 ? "less" : "more"}.`,
  ];
  if (e) {
    const sure = result.status === "explained";
    out.push("", `${sure ? "The amount matches exactly if this happened" : "One possible reason"}: ${sayExplanation(e, input)}.`);
    if (!e.timeChange) {
      const changed = proofRows(result.correct, e.lines).filter((r) => r.should !== r.paid);
      out.push("", "How to check this yourself:", ...changed.map((r) => `- ${r.name} should be ${money(r.should)}. With this mistake it comes to ${money(r.paid)}.`));
    }
  } else {
    out.push("", "I could not find the reason. Please could you tell me the hours, rate and extras you used for each shift?");
  }
  return [...out, "", "Thank you."].join("\n");
}
