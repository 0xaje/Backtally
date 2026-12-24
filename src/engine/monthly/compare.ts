import { formatMoney, type Currency, type Money } from "../money.ts";

/**
 * "counted" is money added or taken off. "info" is printed on the slip but not part
 * of the total, such as the employer's share of a pension.
 */
export interface SlipLine {
  name: string;
  kind: "earning" | "deduction" | "info";
  /** Always positive; the kind says which way it goes. */
  amount: Money;
}

export interface Slip { lines: SlipLine[]; printedTotal?: Money }

export interface SlipCheck {
  sum: Money;
  printedTotal?: Money;
  /** Undefined when the slip shows no total to check against. */
  addsUp?: boolean;
  /** Lines that are printed but not part of the total. */
  notCounted: SlipLine[];
  /** Counted lines that would make the slip add up if they were left out. A hint, not proof. */
  mayNotCount: SlipLine[];
}

export type LineChangeType = "ended" | "started" | "up" | "down";
export type Topic = "loan" | "tax" | "pension" | "arrears" | "absence" | "penalty" | "allowance" | "other";

export interface LineChange {
  name: string;
  kind: "earning" | "deduction";
  topic: Topic;
  type: LineChangeType;
  before: Money;
  after: Money;
  /** Effect on take-home pay: positive means more money. */
  effect: Money;
}

export interface MonthlyInput {
  currency: Currency;
  last?: Slip;
  current?: Slip;
  /** Without this month's slip: what the person says changed. An amount of null means "I don't know". */
  saidChanges?: { name: string; amount: Money | null }[];
  bankLast?: Money;
  bankNow?: Money;
}

export interface MonthlyResult {
  /** "checked" has both slips, "estimate" has one, "not-enough" has bank amounts only. */
  label: "checked" | "estimate" | "not-enough";
  lastCheck?: SlipCheck;
  currentCheck?: SlipCheck;
  changes: LineChange[];
  /** Lines the person says changed to an amount they don't know. These cannot be worked out. */
  unknownLines: string[];
  expected?: Money;
  /** Bank amount minus expected pay: negative means less arrived. Never hidden, however small. */
  notExplained?: Money;
  /** Change in take-home pay between the two months, when both are known. */
  totalChange?: Money;
  sentence: string;
  askFor: string[];
}

const signed = (line: SlipLine): Money => (line.kind === "earning" ? line.amount : line.kind === "deduction" ? -line.amount : 0);
const key = (name: string) => name.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

export function checkSlip(slip: Slip): SlipCheck {
  const sum = slip.lines.reduce((total, line) => total + signed(line), 0);
  const notCounted = slip.lines.filter((l) => l.kind === "info");
  if (slip.printedTotal === undefined) return { sum, notCounted, mayNotCount: [] };
  const printedTotal = slip.printedTotal;
  return {
    sum, printedTotal, addsUp: sum === printedTotal, notCounted,
    mayNotCount: sum === printedTotal ? [] : slip.lines.filter((l) => l.kind !== "info" && l.amount !== 0 && sum - signed(l) === printedTotal),
  };
}

function topicOf(name: string): Topic {
  const n = key(name);
  const has = (...words: string[]) => words.some((w) => new RegExp(`\\b${w}`).test(n));
  if (has("loan", "salary advance")) return "loan";
  if (has("tax", "paye")) return "tax";
  if (has("pension")) return "pension";
  if (has("arrear", "back pay")) return "arrears";
  if (has("absen", "unpaid leave")) return "absence";
  if (has("penalt", "fine", "surcharge")) return "penalty";
  if (has("allowance", "support", "subsidy")) return "allowance";
  return "other";
}

/** Same-named lines on one slip are matched in the order they appear. */
function numbered(lines: SlipLine[]) {
  const seen = new Map<string, number>();
  return new Map(lines.filter((l) => l.kind !== "info").map((line) => {
    const name = `${line.kind}:${key(line.name)}`;
    const count = (seen.get(name) ?? 0) + 1;
    seen.set(name, count);
    return [`${name}:${count}`, line] as const;
  }));
}

export function compareLines(last: SlipLine[], current: SlipLine[]): LineChange[] {
  const before = numbered(last), after = numbered(current);
  const changes: LineChange[] = [];
  for (const id of new Set([...before.keys(), ...after.keys()])) {
    const a = before.get(id), b = after.get(id);
    const line = (b ?? a)!;
    const was = a?.amount ?? 0, now = b?.amount ?? 0;
    if (was === now) continue;
    changes.push({
      name: line.name, kind: line.kind as "earning" | "deduction", topic: topicOf(line.name),
      type: now === 0 ? "ended" : was === 0 ? "started" : now > was ? "up" : "down",
      before: was, after: now, effect: line.kind === "earning" ? now - was : was - now,
    });
  }
  return changes;
}

const COUNT = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];

/** "Two loans ended. One loan went up by ₦14,500." */
export function describeChanges(changes: LineChange[], currency: Currency): string[] {
  const groups = new Map<string, LineChange[]>();
  for (const c of changes) {
    const id = `${c.topic === "loan" || c.topic === "allowance" ? c.topic : c.kind + c.name}|${c.type}`;
    groups.set(id, [...(groups.get(id) ?? []), c]);
  }
  return [...groups.values()].map((list) => {
    const { topic, type, name } = list[0]!;
    const many = topic === "loan" || topic === "allowance";
    const count = COUNT[list.length] ?? String(list.length);
    const subject = many ? `${count} ${topic}${list.length > 1 ? "s" : ""}` : name;
    const total = formatMoney(list.reduce((sum, c) => sum + Math.abs(c.after - c.before), 0), currency);
    const altogether = list.length > 1 ? " in total" : "";
    if (type === "ended") return `${subject} ended.`;
    if (type === "started") return `${subject} started, at ${total}${altogether}.`;
    return `${subject} went ${type} by ${total}${altogether}.`;
  });
}

const HR_QUESTIONS = [
  "Please send my payslips for both months.",
  "Which lines ended, started or changed since last month?",
  "Was the amount sent to my bank the same as the take-home on my payslip?",
];

export function explainMonthly(input: MonthlyInput): MonthlyResult {
  const { currency, last, current, bankLast, bankNow } = input;
  const money = (m: Money) => formatMoney(m, currency);

  if (!last || (!current && bankNow === undefined)) {
    const totalChange = bankLast !== undefined && bankNow !== undefined ? bankNow - bankLast : undefined;
    const size = totalChange === undefined ? "" : totalChange === 0 ? "Your pay did not change. "
      : `Your pay went ${totalChange > 0 ? "up" : "down"} by ${money(Math.abs(totalChange))}. `;
    return {
      label: "not-enough", changes: [], unknownLines: [], ...(totalChange !== undefined && { totalChange }),
      sentence: `${size}Bank amounts alone can’t show why. You need a payslip for that.`, askFor: HR_QUESTIONS,
    };
  }

  const lastCheck = checkSlip(last);
  const currentCheck = current && checkSlip(current);
  const unknownLines: string[] = [];
  let lines = current?.lines;
  if (!lines) {
    const said = new Map((input.saidChanges ?? []).map((c) => [key(c.name), c] as const));
    lines = last.lines.map((line) => {
      const change = said.get(key(line.name));
      if (!change) return line;
      if (change.amount !== null) return { ...line, amount: change.amount };
      unknownLines.push(line.name);
      return line;
    });
  }

  const changes = compareLines(last.lines, lines);
  const expected = lines.reduce((sum, line) => sum + signed(line), 0);
  const notExplained = bankNow === undefined ? undefined : bankNow - expected;
  const parts = describeChanges(changes, currency);
  if (!parts.length) parts.push(current ? "No line changed." : "You told us of no exact changes.");
  if (unknownLines.length) {
    parts.push(`${unknownLines.join(" and ")} changed by an amount you don’t know, so we can’t work out the rest without the payslip.`);
  }
  if (notExplained !== undefined) {
    parts.push(notExplained === 0
      ? current ? "Everything is explained." : "The numbers match, but a match is not proof. Check it against the payslip."
      : `${money(Math.abs(notExplained))} ${notExplained > 0 ? "extra " : ""}is not explained.`);
  }

  const askFor: string[] = [];
  if (!current) askFor.push("Please send me this month’s payslip.");
  if (notExplained) askFor.push(`Why did my bank receive ${money(Math.abs(notExplained))} ${notExplained < 0 ? "less" : "more"} than ${current ? "my payslip shows" : "I expected"}?`);
  for (const check of [lastCheck, currentCheck]) {
    if (check?.addsUp === false) askFor.push(`Why do the payslip lines add up to ${money(check.sum)} when the total says ${money(check.printedTotal!)}?`);
  }

  return {
    label: current ? "checked" : "estimate", lastCheck, ...(currentCheck && { currentCheck }), changes, unknownLines, expected,
    ...(notExplained !== undefined && { notExplained }), totalChange: (bankNow ?? expected) - lastCheck.sum,
    sentence: parts.join(" "), askFor,
  };
}
