import { divideRounded, type Money } from "../money.ts";
import type { PayRules, Shift } from "./types.ts";

/**
 * Time is counted in tenths of a minute, because reading 7:45 as "7.45 hours"
 * gives 447 minutes, and 7:07 gives 424.2.
 */
export const TICKS_PER_MINUTE = 10;
export const TICKS_PER_HOUR = 600;
const DAY = 1440;

/** One shift as payroll sees it. Mistakes change these numbers, never the shift itself. */
export interface WorkItem {
  shift: Shift;
  week: number;
  rate: Money;
  worked: number;
  evening: number;
  weekend: number;
  holiday: number;
}

export interface PayPlan {
  rules: PayRules;
  items: WorkItem[];
  overtime: "weekly" | "averaged" | "none";
  overtimeIncludesExtras: boolean;
}

export interface PayLines {
  basic: Money;
  overtime: Money;
  evening: Money;
  weekend: Money;
  holiday: Money;
  total: Money;
}

export function dayNumber(date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  return Math.round(Date.UTC(y!, m! - 1, d!) / 86_400_000);
}

/** 0 is Sunday. Day 0 (1 January 1970) was a Thursday. */
export const weekday = (day: number): number => (((day + 4) % 7) + 7) % 7;
export const isWeekend = (day: number): boolean => weekday(day) === 0 || weekday(day) === 6;

const overlap = (a1: number, a2: number, b1: number, b2: number) =>
  Math.max(0, Math.min(a2, b2) - Math.max(a1, b1));

export function shiftEnd(times: { start: number; end: number }): number {
  return times.end > times.start ? times.end : times.end + DAY;
}

/**
 * Splits a shift into paid time and extras. When a break is taken, it is assumed to
 * fall outside the evening or weekend part if there is room, which favours the worker.
 */
export function measure(shift: Shift, rules: PayRules, times = { start: shift.start, end: shiftEnd(shift) }) {
  const { start, end } = times;
  const paid = Math.max(0, end - start - shift.breakMinutes);
  const day = dayNumber(shift.date);
  let evening = 0;
  if (rules.evening) {
    const from = rules.evening.start;
    const to = shiftEnd(rules.evening);
    for (const offset of [-DAY, 0, DAY]) evening += overlap(start, end, from + offset, to + offset);
  }
  let weekend = 0;
  if (rules.weekend) {
    for (const next of [0, 1]) if (isWeekend(day + next)) weekend += overlap(start, end, next * DAY, (next + 1) * DAY);
  }
  return {
    worked: paid * TICKS_PER_MINUTE,
    evening: Math.min(evening, paid) * TICKS_PER_MINUTE,
    weekend: Math.min(weekend, paid) * TICKS_PER_MINUTE,
    holiday: shift.isHoliday && rules.holidayPercent ? paid * TICKS_PER_MINUTE : 0,
  };
}

/** The plan for correct pay. A shift belongs to the week in which it starts. */
export function correctPlan(rules: PayRules, shifts: Shift[]): PayPlan {
  const weekOf = (date: string) => Math.floor((dayNumber(date) + 4 - rules.weekStartsOn) / 7);
  const first = Math.min(...shifts.map((s) => weekOf(s.date)));
  return {
    rules,
    items: shifts.map((shift) => ({ shift, week: weekOf(shift.date) - first, rate: rules.rate, ...measure(shift, rules) })),
    overtime: rules.overtime ? "weekly" : "none",
    overtimeIncludesExtras: rules.overtime?.includesExtras ?? false,
  };
}

/**
 * Turns a plan into payslip lines. Each line is rounded once for the whole payslip,
 * and overtime once per week, which is how payslips usually print them.
 */
export function payFor(plan: PayPlan): PayLines {
  const { rules, items } = plan;
  const eveningRate = rules.evening?.extraPerHour ?? 0;
  const weekendRate = rules.weekend?.extraPerHour ?? 0;
  const holidayExtra = (rules.holidayPercent ?? 100) - 100;
  let basic = 0, evening = 0, weekend = 0, holiday = 0;
  const weeks = new Map<number, { worked: number; straight: number }>();
  for (const item of items) {
    const base = item.rate * item.worked;
    const extras = eveningRate * item.evening + weekendRate * item.weekend;
    basic += base;
    evening += eveningRate * item.evening;
    weekend += weekendRate * item.weekend;
    holiday += item.rate * item.holiday * holidayExtra;
    const key = plan.overtime === "averaged" ? Math.floor(item.week / 2) : item.week;
    const week = weeks.get(key) ?? { worked: 0, straight: 0 };
    week.worked += item.worked;
    week.straight += base + (plan.overtimeIncludesExtras ? extras : 0);
    weeks.set(key, week);
  }
  let overtime = 0;
  if (rules.overtime && plan.overtime !== "none") {
    const limit = rules.overtime.afterMinutesPerWeek * TICKS_PER_MINUTE * (plan.overtime === "averaged" ? 2 : 1);
    for (const { worked, straight } of weeks.values()) {
      if (worked <= limit) continue;
      overtime += divideRounded(
        BigInt(straight) * BigInt(worked - limit) * BigInt(rules.overtime.percent - 100),
        BigInt(worked) * BigInt(TICKS_PER_HOUR * 100),
      );
    }
  }
  const line = (sum: number, per: number) => divideRounded(BigInt(sum), BigInt(per));
  const lines = {
    basic: line(basic, TICKS_PER_HOUR),
    overtime,
    evening: line(evening, TICKS_PER_HOUR),
    weekend: line(weekend, TICKS_PER_HOUR),
    holiday: line(holiday, TICKS_PER_HOUR * 100),
  };
  return { ...lines, total: lines.basic + lines.overtime + lines.evening + lines.weekend + lines.holiday };
}
