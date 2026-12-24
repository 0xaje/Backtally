import type { MistakeKind, PayRules, Shift } from "./types.ts";
import { isWeekend, dayNumber, measure, shiftEnd, TICKS_PER_HOUR, TICKS_PER_MINUTE, type PayPlan, type WorkItem } from "./pay.ts";

/** One exact way a mistake could have happened. */
export interface Variant {
  kind: MistakeKind;
  /** Plain words, without the amount owed. */
  says: string;
  /** Shifts it touches; empty means the whole payslip. */
  shiftIds: string[];
  apply(plan: PayPlan): PayPlan;
}

export interface MistakeInfo {
  name: string;
  /** Something the person can check. "Yes" points to this mistake. */
  question: string;
}

/** In the order payroll handles the data, so two mistakes always combine the same way. */
export const MISTAKES: Record<MistakeKind, MistakeInfo> = {
  "missing-shift": { name: "One shift was left out", question: "Does your payslip show one shift fewer than you worked?" },
  "moved-week": { name: "A shift was counted in the wrong week", question: "Does your payslip put any shift in a different week?" },
  "cut-to-schedule": { name: "Time was cut to the rota", question: "Does your payslip show the rota’s hours instead of the hours you worked?" },
  "extra-break": { name: "An extra break was taken off", question: "Does your payslip list a break you didn’t take?" },
  "rounded-down": { name: "Time was rounded down", question: "Are the hours for every shift on your payslip rounded down?" },
  "minutes-as-decimals": { name: "Minutes were typed as decimals", question: "Do the hours on your payslip look like clock times, such as 7.45 for 7 hours 45 minutes?" },
  "weekend-by-start-day": { name: "Weekend pay followed the start day only", question: "Did you work a shift that passed midnight into or out of a weekend?" },
  "old-rate": { name: "The old hourly rate was used", question: "Does your payslip show your old hourly rate?" },
  "no-evening-extra": { name: "Evening extra was not paid", question: "Is the evening extra missing from your payslip?" },
  "no-weekend-extra": { name: "Weekend extra was not paid", question: "Is the weekend extra missing from your payslip?" },
  "holiday-at-normal-rate": { name: "Holiday hours were paid at the normal rate", question: "Does your payslip show holiday hours at your normal rate?" },
  "overtime-at-normal-rate": { name: "Overtime was paid at the normal rate", question: "Is overtime missing, or shown at your normal rate?" },
  "overtime-averaged": { name: "Overtime was averaged over two weeks", question: "Does your payslip work out overtime over two weeks together?" },
  "overtime-without-extras": { name: "Overtime left out your extras", question: "Is your overtime rate based on basic pay only?" },
};

export const KIND_ORDER = Object.keys(MISTAKES) as MistakeKind[];

const each = (plan: PayPlan, change: (item: WorkItem) => WorkItem): PayPlan => ({ ...plan, items: plan.items.map(change) });

function withWorked(item: WorkItem, worked: number): WorkItem {
  const w = Math.max(0, worked);
  return {
    ...item, worked: w,
    evening: Math.min(item.evening, w), weekend: Math.min(item.weekend, w), holiday: Math.min(item.holiday, w),
  };
}

export function hoursAndMinutes(minutes: number): string {
  const h = Math.floor(minutes / 60), m = minutes % 60;
  const hours = `${h} hour${h === 1 ? "" : "s"}`;
  return m === 0 ? hours : `${hours} ${m} minute${m === 1 ? "" : "s"}`;
}

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export function shiftName(shift: Shift): string {
  const [, m, d] = shift.date.split("-").map(Number);
  return `${DAYS[(((dayNumber(shift.date) + 4) % 7) + 7) % 7]} ${d} ${MONTHS[m! - 1]}`;
}

const asDecimal = (worked: number) => {
  const hours = Math.floor(worked / TICKS_PER_HOUR);
  const minutes = Math.floor((worked % TICKS_PER_HOUR) / TICKS_PER_MINUTE);
  // 45 minutes read as .45 of an hour is 27 minutes: six tenths of a minute for each one.
  return hours * TICKS_PER_HOUR + minutes * 6;
};

/** Every single mistake worth testing for these rules and shifts. */
export function variantsFor(rules: PayRules, shifts: Shift[], correct: PayPlan): Variant[] {
  const out: Variant[] = [];
  const add = (kind: MistakeKind, says: string, apply: Variant["apply"], shiftIds: string[] = []) =>
    out.push({ kind, says, shiftIds, apply });
  /** Tests a change on every shift together, then on each shift alone. */
  const allOrOne = (kind: MistakeKind, change: (i: WorkItem) => WorkItem, all: string, one: (s: Shift) => string) => {
    add(kind, all, (p) => each(p, change));
    if (shifts.length > 1) {
      for (const s of shifts) add(kind, one(s), (p) => each(p, (i) => (i.shift.id === s.id ? change(i) : i)), [s.id]);
    }
  };

  for (const s of shifts) {
    add("missing-shift", `The shift on ${shiftName(s)} was left out`, (p) => ({ ...p, items: p.items.filter((i) => i.shift.id !== s.id) }), [s.id]);
  }

  if (rules.overtime) {
    const lastWeek = Math.max(...correct.items.map((i) => i.week));
    for (const item of correct.items) {
      for (const step of [-1, 1]) {
        const week = item.week + step;
        if (week < 0 || week > lastWeek) continue;
        add("moved-week", `The shift on ${shiftName(item.shift)} was counted in the week ${step < 0 ? "before" : "after"}`,
          (p) => each(p, (i) => (i.shift.id === item.shift.id ? { ...i, week } : i)), [item.shift.id]);
      }
    }
  }

  const planned = shifts.filter((s) => s.scheduled);
  if (planned.length) {
    const cut = (i: WorkItem): WorkItem => {
      if (!i.shift.scheduled) return i;
      const start = Math.max(i.shift.start, i.shift.scheduled.start);
      const end = Math.min(shiftEnd(i.shift), shiftEnd(i.shift.scheduled));
      return { ...i, ...measure(i.shift, rules, { start, end: Math.max(start, end) }) };
    };
    allOrOne("cut-to-schedule", cut, "Your time was cut to the rota’s hours", (s) => `The shift on ${shiftName(s)} was cut to the rota’s hours`);
  }

  for (const minutes of [15, 30, 45, 60]) {
    allOrOne("extra-break", (i) => withWorked(i, i.worked - minutes * TICKS_PER_MINUTE),
      `An extra ${minutes}-minute break was taken off each shift`,
      (s) => `An extra ${minutes}-minute break was taken off the shift on ${shiftName(s)}`);
  }

  for (const [minutes, to] of [[15, "quarter hour"], [30, "half hour"], [60, "hour"]] as const) {
    const step = minutes * TICKS_PER_MINUTE;
    add("rounded-down", `Each shift was rounded down to the ${to}`, (p) => each(p, (i) => withWorked(i, i.worked - (i.worked % step))));
  }

  const uneven = correct.items.find((i) => i.worked % TICKS_PER_HOUR !== 0);
  if (uneven) {
    const read = (i: WorkItem) => {
      const minutes = i.worked / TICKS_PER_MINUTE;
      return `${hoursAndMinutes(minutes)} was entered as ${Math.floor(minutes / 60)}.${String(minutes % 60).padStart(2, "0")}`;
    };
    // The evening, weekend and holiday hours are separate lines, so only basic hours are misread.
    const itemOf = (s: Shift) => correct.items.find((i) => i.shift.id === s.id)!;
    allOrOne("minutes-as-decimals", (i) => ({ ...i, worked: asDecimal(i.worked) }), read(uneven),
      (s) => `${read(itemOf(s))} on ${shiftName(s)}`);
  }

  if (rules.weekend) {
    add("weekend-by-start-day", "Weekend pay was decided by the day each shift started",
      (p) => each(p, (i) => ({ ...i, weekend: isWeekend(dayNumber(i.shift.date)) ? i.worked : 0 })));
    add("no-weekend-extra", "Your weekend extra was not paid", (p) => each(p, (i) => ({ ...i, weekend: 0 })));
  }
  if (rules.evening) add("no-evening-extra", "Your evening extra was not paid", (p) => each(p, (i) => ({ ...i, evening: 0 })));
  if (rules.previousRate !== undefined) {
    const rate = rules.previousRate;
    add("old-rate", "Your old hourly rate was used", (p) => each(p, (i) => ({ ...i, rate })));
  }
  if (rules.holidayPercent) {
    add("holiday-at-normal-rate", "Your holiday hours were paid at the normal rate", (p) => each(p, (i) => ({ ...i, holiday: 0 })));
  }
  if (rules.overtime) {
    add("overtime-at-normal-rate", "Your overtime was paid at the normal rate", (p) => ({ ...p, overtime: "none" }));
    add("overtime-averaged", "Your overtime was averaged over two weeks", (p) => (p.overtime === "none" ? p : { ...p, overtime: "averaged" }));
    if (rules.overtime.includesExtras) {
      add("overtime-without-extras", "Your overtime was worked out without your extras", (p) => ({ ...p, overtimeIncludesExtras: false }));
    }
  }
  return out;
}
