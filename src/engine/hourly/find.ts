import type { Money } from "../money.ts";
import { KIND_ORDER, MISTAKES, shiftName, variantsFor, type Variant } from "./mistakes.ts";
import { correctPlan, payFor, type PayLines, type PayPlan } from "./pay.ts";
import type { HourlyInput, MistakeKind, Shift } from "./types.ts";

/** An explanation that gives the amount paid, to the cent. */
export interface Explanation {
  kinds: MistakeKind[];
  /** Every exact version that fits. More than one means we know the type, not the shift. */
  versions: { says: string[]; shiftIds: string[] }[];
  /** What payroll's sum would have looked like, for the proof. */
  lines: PayLines;
  /** Set when it also needs a shift's remembered time to be wrong. */
  timeChange?: { shiftId: string; minutes: number };
}

/** One row of the search screen: what pay would be if this had gone wrong. */
export interface TestedMistake { kind: MistakeKind; name: string; amount: Money; fits: boolean }

export interface HourlyResult {
  status:
    | "correct"      // paid what the rules give
    | "explained"    // exactly one kind of mistake fits
    | "several"      // more than one kind fits: ask a question
    | "possible"     // only fits with two mistakes or a changed time: never a finding
    | "unexplained"; // nothing fits
  correct: PayLines;
  /** Positive when the person was paid too little. */
  shortfall: Money;
  tested: TestedMistake[];
  /** How many exact versions of single mistakes were worked out. */
  versionsTested: number;
  explanations: Explanation[];
  /** Some times were marked as unsure, so even an exact match should be checked first. */
  timesUnsure: boolean;
}

const MINUTES_OFF = { sure: 0, roughly: 15, "not-sure": 30 } as const;

export function validate({ rules, shifts, paid }: HourlyInput): string[] {
  const problems: string[] = [];
  const whole = (n: number, max: number) => Number.isInteger(n) && n >= 0 && n <= max;
  if (!whole(rules.rate, 10_000_000) || rules.rate === 0) problems.push("Enter your pay per hour.");
  if (!whole(paid, 1_000_000_000)) problems.push("Enter the amount you were paid.");
  if (shifts.length === 0) problems.push("Add at least one shift.");
  if (shifts.length > 62) problems.push("Check one payslip at a time, with up to 62 shifts.");
  if (new Set(shifts.map((s) => s.id)).size !== shifts.length) problems.push("Two shifts share the same ID.");
  for (const s of shifts) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s.date) || Number.isNaN(Date.parse(s.date))) problems.push("Choose a date for every shift.");
    else if (!whole(s.start, 1439) || !whole(s.end, 1440)) problems.push(`Check the times for ${shiftName(s)}.`);
    else {
      const length = (s.end > s.start ? s.end : s.end + 1440) - s.start;
      if (!whole(s.breakMinutes, 1440) || s.breakMinutes >= length) problems.push(`The break on ${shiftName(s)} is longer than the shift.`);
    }
  }
  return [...new Set(problems)];
}

/** Groups matches by kind, because "which kind" is the answer and "which shift" is the detail. */
function group(matches: { variants: Variant[]; lines: PayLines; timeChange?: Explanation["timeChange"] }[]): Explanation[] {
  const groups = new Map<string, Explanation>();
  for (const { variants, lines, timeChange } of matches) {
    const kinds = variants.map((v) => v.kind);
    const key = JSON.stringify([kinds, timeChange ?? null]);
    const found = groups.get(key) ?? { kinds, versions: [], lines, ...(timeChange && { timeChange }) };
    found.versions.push({ says: variants.map((v) => v.says), shiftIds: variants.flatMap((v) => v.shiftIds) });
    groups.set(key, found);
  }
  return [...groups.values()];
}

/** The search: recalculates pay under every known mistake and keeps only exact matches. */
export function findMistake(input: HourlyInput): HourlyResult {
  const problems = validate(input);
  if (problems.length) throw new RangeError(problems.join(" "));
  const { rules, shifts, paid } = input;
  const plan = correctPlan(rules, shifts);
  const correct = payFor(plan);
  const variants = variantsFor(rules, shifts, plan)
    .map((variant) => ({ variant, lines: payFor(variant.apply(plan)) }))
    .filter(({ lines }) => lines.total !== correct.total);

  const singles = variants.filter(({ lines }) => lines.total === paid);
  const tested = KIND_ORDER.flatMap((kind): TestedMistake[] => {
    const own = variants.filter((v) => v.variant.kind === kind);
    // Shows the version that comes closest, so the screen never hides a near miss.
    const shown = own.toSorted((x, y) => Math.abs(x.lines.total - paid) - Math.abs(y.lines.total - paid))[0];
    return shown ? [{ kind, name: MISTAKES[kind].name, amount: shown.lines.total, fits: shown.lines.total === paid }] : [];
  });
  const base = { correct, shortfall: correct.total - paid, tested, versionsTested: variants.length, timesUnsure: shifts.some((s) => s.sureness !== "sure") };

  if (paid === correct.total) return { ...base, status: "correct", explanations: [] };
  if (singles.length) {
    const explanations = group(singles.map(({ variant, lines }) => ({ variants: [variant], lines })));
    return { ...base, status: explanations.length === 1 ? "explained" : "several", explanations };
  }

  const explanations = [...changedTimes(input), ...pairs(plan, variants.map((v) => v.variant), correct.total, paid)];
  return { ...base, status: explanations.length ? "possible" : "unexplained", explanations };
}

/** Two mistakes at once. Per-shift versions are left out: with so many, some would fit any amount by luck. */
function pairs(plan: PayPlan, variants: Variant[], correct: Money, paid: Money): Explanation[] {
  const usable = variants
    .filter((v) => v.shiftIds.length === 0 || v.kind === "missing-shift")
    .sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind));
  const matches: Parameters<typeof group>[0] = [];
  usable.forEach((first, i) => {
    const after = first.apply(plan);
    for (const second of usable.slice(i + 1)) {
      if (second.kind === first.kind) continue;
      const lines = payFor(second.apply(after));
      if (lines.total === paid && lines.total !== correct) matches.push({ variants: [first, second], lines });
    }
  });
  return group(matches);
}

/** Moves the end of one unsure shift at a time, alone and then together with one mistake. */
function changedTimes({ rules, shifts, paid }: HourlyInput): Explanation[] {
  const alone: Explanation[] = [];
  const withMistake: Parameters<typeof group>[0] = [];
  for (const shift of shifts) {
    const most = MINUTES_OFF[shift.sureness];
    for (let minutes = -most; minutes <= most; minutes += 5) {
      const changed = minutes === 0 ? null : moveEnd(shift, minutes);
      if (!changed) continue;
      const timeChange = { shiftId: shift.id, minutes };
      const newShifts = shifts.map((s) => (s === shift ? changed : s));
      const plan = correctPlan(rules, newShifts);
      const lines = payFor(plan);
      if (lines.total === paid) alone.push({ kinds: [], versions: [{ says: [], shiftIds: [shift.id] }], lines, timeChange });
      for (const variant of variantsFor(rules, newShifts, plan)) {
        const wrong = payFor(variant.apply(plan));
        if (wrong.total === paid && wrong.total !== lines.total) withMistake.push({ variants: [variant], lines: wrong, timeChange });
      }
    }
  }
  return [...alone, ...group(withMistake)];
}

function moveEnd(shift: Shift, minutes: number): Shift | null {
  const end = (shift.end > shift.start ? shift.end : shift.end + 1440) + minutes;
  const length = end - shift.start;
  if (length <= shift.breakMinutes || length > 1440) return null;
  return { ...shift, end: end > 1440 ? end - 1440 : end };
}

/** The next question to ask when several kinds fit. Null once one is left. */
export function nextQuestion(explanations: Explanation[]): { kind: MistakeKind; question: string } | null {
  const kinds = [...new Set(explanations.map((e) => e.kinds[0]).filter((k) => k !== undefined))];
  if (kinds.length < 2) return null;
  // Ask first about what is easiest to see on a payslip.
  const easiest: MistakeKind[] = ["old-rate", "no-evening-extra", "no-weekend-extra", "extra-break", "minutes-as-decimals", "missing-shift"];
  const kind = easiest.find((k) => kinds.includes(k)) ?? kinds[0]!;
  return { kind, question: MISTAKES[kind].question };
}

/** "Yes" keeps that kind only; "no" removes it. */
export function answerQuestion(explanations: Explanation[], kind: MistakeKind, yes: boolean): Explanation[] {
  return explanations.filter((e) => (e.kinds[0] === kind) === yes);
}
