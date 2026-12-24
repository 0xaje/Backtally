import { exampleB } from "../engine/examples.ts";
import { validate } from "../engine/hourly/find.ts";
import type { HourlyInput, Shift, Sureness } from "../engine/hourly/types.ts";
import { parseMoney, type Currency } from "../engine/money.ts";

/** What the person typed, kept as text until they press the button. */
export interface ShiftDraft { id: string; date: string; start: string; end: string; breakMinutes: string; sureness: Sureness; rotaStart: string; rotaEnd: string; holiday: boolean }
export interface Draft {
  currency: Currency; rate: string; previousRate: string; paid: string; weekStartsOn: string;
  overtimeAfter: string; overtimePercent: string; overtimeExtras: boolean;
  eveningExtra: string; eveningStart: string; eveningEnd: string; weekendExtra: string; holidayPercent: string;
  shifts: ShiftDraft[];
}

const pad = (n: number) => String(n).padStart(2, "0");
export const toClock = (minutes: number) => `${pad(Math.floor((minutes % 1440) / 60))}:${pad(minutes % 60)}`;
const toMinutes = (clock: string): number | null => {
  const m = /^([01]\d|2[0-3]):([0-5]\d)/.exec(clock);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};
const typed = (amount?: number) => (amount === undefined ? "" : (amount / 100).toFixed(2));

export function nextDay(date: string): string {
  const day = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(day.getTime())) return "";
  day.setUTCDate(day.getUTCDate() + 1);
  return day.toISOString().slice(0, 10);
}

export const newShift = (id: string, last?: ShiftDraft): ShiftDraft => ({
  id, date: last ? nextDay(last.date) : "", start: last?.start ?? "", end: last?.end ?? "", breakMinutes: last?.breakMinutes ?? "0",
  sureness: "sure", rotaStart: "", rotaEnd: "", holiday: false,
});

export const blankDraft = (): Draft => ({
  currency: "USD", rate: "", previousRate: "", paid: "", weekStartsOn: "1", overtimeAfter: "", overtimePercent: "150", overtimeExtras: true,
  eveningExtra: "", eveningStart: "20:00", eveningEnd: "06:00", weekendExtra: "", holidayPercent: "", shifts: [newShift("s1")],
});

export function toDraft({ rules, shifts, paid }: HourlyInput): Draft {
  return {
    currency: rules.currency, rate: typed(rules.rate), previousRate: typed(rules.previousRate), paid: typed(paid), weekStartsOn: String(rules.weekStartsOn),
    overtimeAfter: rules.overtime ? String(rules.overtime.afterMinutesPerWeek / 60) : "", overtimePercent: String(rules.overtime?.percent ?? 150),
    overtimeExtras: rules.overtime?.includesExtras ?? true, eveningExtra: typed(rules.evening?.extraPerHour),
    eveningStart: toClock(rules.evening?.start ?? 1200), eveningEnd: toClock(rules.evening?.end ?? 360),
    weekendExtra: typed(rules.weekend?.extraPerHour), holidayPercent: rules.holidayPercent ? String(rules.holidayPercent) : "",
    shifts: shifts.map((s) => ({
      id: s.id, date: s.date, start: toClock(s.start), end: toClock(s.end), breakMinutes: String(s.breakMinutes), sureness: s.sureness,
      rotaStart: s.scheduled ? toClock(s.scheduled.start) : "", rotaEnd: s.scheduled ? toClock(s.scheduled.end) : "", holiday: s.isHoliday ?? false,
    })),
  };
}

/** The questions, in order, and the answers each one collects. */
const ANSWERS = {
  rate: ["currency", "rate"],
  extras: ["previousRate", "weekStartsOn", "overtimeAfter", "overtimePercent", "overtimeExtras", "eveningExtra", "eveningStart", "eveningEnd", "weekendExtra", "holidayPercent"],
  shifts: ["shifts"],
  paid: ["paid"],
} as const satisfies Record<string, readonly (keyof Draft)[]>;
export type Question = keyof typeof ANSWERS;
export const QUESTIONS = Object.keys(ANSWERS) as Question[];

/** What to fix on one question. The others are swapped for a finished example, so only this one is judged. */
export function questionProblems(draft: Draft, question: Question): string[] {
  const mine = Object.fromEntries(ANSWERS[question].map((key) => [key, draft[key]]));
  const read = readDraft({ ...toDraft(exampleB), ...mine });
  return "problems" in read ? read.problems : [];
}

/** Turns the form into engine input, or says in plain words what to fix. */
export function readDraft(d: Draft): { input: HourlyInput } | { problems: string[] } {
  const problems: string[] = [];
  const need = (text: string, message: string) => { const v = parseMoney(text); if (v === null) problems.push(message); return v ?? 0; };
  const optional = (text: string, name: string) => (text.trim() === "" ? undefined : need(text, `Check the ${name}. Use numbers only, such as 1.50.`));
  const percent = (text: string, name: string) => {
    const n = Number(text);
    if (!Number.isInteger(n) || n < 100 || n > 400) problems.push(`${name} should be between 100 and 400 percent.`);
    return n;
  };

  const rate = need(d.rate, "Enter your pay per hour, such as 18.40.");
  const paid = need(d.paid, "Enter the pay you received, such as 1396.30.");
  const previousRate = optional(d.previousRate, "old hourly rate");
  const eveningExtra = optional(d.eveningExtra, "evening extra");
  const weekendExtra = optional(d.weekendExtra, "weekend extra");
  const from = toMinutes(d.eveningStart), to = toMinutes(d.eveningEnd);
  if (eveningExtra && (from === null || to === null || from === to)) problems.push("Check when the evening extra starts and ends.");
  const after = d.overtimeAfter.trim() === "" ? null : Number(d.overtimeAfter);
  if (after !== null && !(after > 0 && after <= 168)) problems.push("Check how many hours a week come before overtime.");

  const shifts = d.shifts.map((s, i): Shift => {
    const start = toMinutes(s.start), end = toMinutes(s.end), rest = Number(s.breakMinutes || 0);
    const which = `shift ${i + 1}`;
    if (!s.date) problems.push(`Choose a date for ${which}.`);
    if (start === null || end === null) problems.push(`Enter the start and end times for ${which}.`);
    else if (start === end) problems.push(`The start and end of ${which} are the same.`);
    if (!Number.isInteger(rest) || rest < 0) problems.push(`Check the break for ${which}.`);
    const rs = toMinutes(s.rotaStart), re = toMinutes(s.rotaEnd);
    if ((rs === null) !== (re === null)) problems.push(`Enter both rota times for ${which}, or neither.`);
    return {
      id: s.id, date: s.date, start: start ?? 0, end: end ?? 0, breakMinutes: rest, sureness: s.sureness,
      ...(rs !== null && re !== null && { scheduled: { start: rs, end: re } }), ...(s.holiday && { isHoliday: true }),
    };
  });

  const input: HourlyInput = {
    paid, shifts,
    rules: {
      currency: d.currency, rate, weekStartsOn: Number(d.weekStartsOn),
      ...(previousRate !== undefined && { previousRate }),
      ...(after !== null && { overtime: { afterMinutesPerWeek: Math.round(after * 60), percent: percent(d.overtimePercent, "Overtime"), includesExtras: d.overtimeExtras } }),
      ...(eveningExtra && { evening: { start: from ?? 0, end: to ?? 0, extraPerHour: eveningExtra } }),
      ...(weekendExtra && { weekend: { extraPerHour: weekendExtra } }),
      ...(d.holidayPercent.trim() && { holidayPercent: percent(d.holidayPercent, "Holiday pay") }),
    },
  };
  if (!problems.length) problems.push(...validate(input));
  return problems.length ? { problems } : { input };
}
