import { parseMoney, type Currency, type Money } from "../engine/money.ts";
import type { MonthlyInput, SlipLine } from "../engine/monthly/compare.ts";

export type Have = "both" | "last" | "bank";
export type Said = "same" | "ended" | "amount" | "unknown";
export interface LineDraft { id: string; name: string; kind: SlipLine["kind"]; last: string; now: string; said: Said }
export interface MonthlyDraft { have: Have; currency: Currency; lines: LineDraft[]; totalLast: string; totalNow: string; bankLast: string; bankNow: string }

export const newLine = (id: string, name = "", kind: SlipLine["kind"] = "deduction"): LineDraft => ({ id, name, kind, last: "", now: "", said: "same" });
export const blankMonthly = (): MonthlyDraft => ({
  have: "both", currency: "NGN", totalLast: "", totalNow: "", bankLast: "", bankNow: "",
  lines: [newLine("l1", "Basic pay", "earning"), newLine("l2", "Allowance", "earning"), newLine("l3", "Tax"), newLine("l4", "Loan")],
});

const typed = (m?: Money) => (m === undefined ? "" : (m / 100).toFixed(2).replace(/\.00$/, ""));

export function toMonthlyDraft(input: MonthlyInput): MonthlyDraft {
  const said = new Map((input.saidChanges ?? []).map((c) => [c.name, c.amount]));
  const used = new Set<SlipLine>();
  const lines: LineDraft[] = (input.last?.lines ?? []).map((l, i) => {
    const now = input.current?.lines.find((c) => c.name === l.name && c.kind === l.kind && !used.has(c));
    if (now) used.add(now);
    const s = said.get(l.name);
    return {
      id: `x${i}`, name: l.name, kind: l.kind, last: typed(l.amount), now: input.current ? typed(now?.amount) : typed(s || undefined),
      said: !said.has(l.name) ? "same" : s === null ? "unknown" : s === 0 ? "ended" : "amount",
    };
  });
  (input.current?.lines ?? []).filter((c) => !used.has(c)).forEach((c, i) => lines.push({ id: `y${i}`, name: c.name, kind: c.kind, last: "", now: typed(c.amount), said: "same" }));
  return {
    have: input.current ? "both" : input.last ? "last" : "bank", currency: input.currency, lines: lines.length ? lines : blankMonthly().lines,
    totalLast: typed(input.last?.printedTotal), totalNow: typed(input.current?.printedTotal), bankLast: typed(input.bankLast), bankNow: typed(input.bankNow),
  };
}

export function readMonthly(d: MonthlyDraft): { input: MonthlyInput } | { problems: string[] } {
  const problems: string[] = [];
  const optional = (text: string, name: string): Money | undefined => {
    if (text.trim() === "") return undefined;
    const v = parseMoney(text);
    if (v === null) problems.push(`Check ${name}. Use numbers only, such as 12600.`);
    return v ?? undefined;
  };
  const bankNow = optional(d.bankNow, "what reached your bank this month");
  if (d.have === "bank") {
    const bankLast = optional(d.bankLast, "what reached your bank last month");
    if (!problems.length && (bankNow === undefined || bankLast === undefined)) problems.push("Enter both bank amounts.");
    return problems.length ? { problems } : { input: { currency: d.currency, bankLast: bankLast!, bankNow: bankNow! } };
  }

  const last: SlipLine[] = [], current: SlipLine[] = [];
  const saidChanges: NonNullable<MonthlyInput["saidChanges"]> = [];
  for (const line of d.lines) {
    const name = line.name.trim();
    const before = optional(line.last, `last month’s ${name || "amount"}`);
    const now = d.have === "both" || line.said === "amount" ? optional(line.now, `this month’s ${name || "amount"}`) : undefined;
    if (before === undefined && now === undefined) continue;
    if (!name) { problems.push("Give every line a name."); continue; }
    if (before !== undefined) last.push({ name, kind: line.kind, amount: before });
    if (d.have === "both") { if (now !== undefined) current.push({ name, kind: line.kind, amount: now }); continue; }
    if (line.said === "ended") saidChanges.push({ name, amount: 0 });
    if (line.said === "unknown") saidChanges.push({ name, amount: null });
    if (line.said === "amount") { if (now === undefined) problems.push(`Enter the new amount for ${name}, or choose “Changed, not sure how much”.`); else saidChanges.push({ name, amount: now }); }
  }
  if (!last.length) problems.push("Enter the lines from last month’s payslip.");
  if (d.have === "both" && !current.length) problems.push("Enter the lines from this month’s payslip, or choose “Only last month’s payslip”.");
  if (d.have === "last" && bankNow === undefined) problems.push("Enter what reached your bank this month.");
  const totalLast = optional(d.totalLast, "last month’s take-home"), totalNow = d.have === "both" ? optional(d.totalNow, "this month’s take-home") : undefined;
  if (problems.length) return { problems: [...new Set(problems)] };
  return {
    input: {
      currency: d.currency, last: { lines: last, ...(totalLast !== undefined && { printedTotal: totalLast }) },
      ...(d.have === "both" ? { current: { lines: current, ...(totalNow !== undefined && { printedTotal: totalNow }) } } : { saidChanges }),
      ...(bankNow !== undefined && { bankNow }),
    },
  };
}
