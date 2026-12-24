import { findMistake } from "../../src/engine/hourly/find.ts";
import type { HiddenCase } from "./referee.ts";

export type Verdict = "right" | "unsure" | "wrong";

/**
 * right: the only kind (or pair) named is the true one.
 * unsure: the true one is among several named, or the app says it does not know.
 * wrong: something was named, and the truth was not among it.
 */
export function judge(c: HiddenCase): { verdict: Verdict; status: string } {
  const r = findMistake(c.input);
  const named = [...new Set(r.explanations.map((e) => [...e.kinds].sort().join("+")))];
  const truth = c.truth.map((t) => t.kind).sort().join("+");
  if (c.group === "no known cause") return { verdict: named.length ? "wrong" : "right", status: r.status };
  if (named.length === 1 && named[0] === truth) return { verdict: "right", status: r.status };
  return { verdict: named.length === 0 || named.includes(truth) ? "unsure" : "wrong", status: r.status };
}

export function tally(cases: HiddenCase[]) {
  const out: Record<string, Record<string, number>> = {};
  for (const c of cases) {
    const { verdict, status } = judge(c);
    const g = (out[c.group] ??= { total: 0, right: 0, unsure: 0, wrong: 0, wrongAsFinding: 0 });
    g.total!++;
    g[verdict]!++;
    // Named as a finding ("explained" or "several"), not only as a possibility.
    if (verdict === "wrong" && (status === "explained" || status === "several")) g.wrongAsFinding!++;
  }
  return out;
}
