import type { HourlyInput, Shift } from "./hourly/types.ts";
import type { MonthlyInput, SlipLine } from "./monthly/compare.ts";

/** All example data is invented. Screens must label it "Example". */

const at = (h: number, m = 0) => h * 60 + m;

/** Ten shifts of 7 hours 45 minutes with 17 evening hours: eight end at 21:45 and two at 21:30. */
const shifts: Shift[] = ["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11"]
  .map((date, i) => {
    const early = i === 4 || i === 9;
    return { id: `s${i + 1}`, date, start: early ? at(13, 45) : at(14), end: early ? at(21, 30) : at(21, 45), breakMinutes: 0, sureness: "sure" };
  });

export const exampleB: HourlyInput = {
  rules: {
    currency: "USD", rate: 1840, previousRate: 1790, weekStartsOn: 1,
    overtime: { afterMinutesPerWeek: 40 * 60, percent: 150, includesExtras: true },
    evening: { start: at(20), end: at(6), extraPerHour: 150 },
  },
  shifts,
  paid: 139630,
};

/** Short by $31.40, which no known mistake produces. A test keeps this true. */
export const exampleC: HourlyInput = { ...exampleB, paid: 142010 };

const slip = (rows: [string, SlipLine["kind"], number][]): SlipLine[] => rows.map(([name, kind, naira]) => ({ name, kind, amount: naira * 100 }));

export const exampleA: MonthlyInput = {
  currency: "NGN",
  last: {
    printedTotal: 87_858_00,
    lines: slip([
      ["Basic pay", "earning", 210_400], ["Shift allowance", "earning", 12_600], ["Rent support", "earning", 47_000],
      ["Income tax", "deduction", 24_300], ["Pension", "deduction", 16_832], ["Housing fund", "deduction", 5_260],
      ["Loan A", "deduction", 48_500], ["Loan B", "deduction", 31_250], ["Savings group", "deduction", 4_000],
      ["Savings group loan", "deduction", 52_000], ["Employer pension", "info", 21_040],
    ]),
  },
  current: {
    printedTotal: 153_108_00,
    lines: slip([
      ["Basic pay", "earning", 210_400], ["Shift allowance", "earning", 12_600], ["Rent support", "earning", 47_000],
      ["Income tax", "deduction", 24_300], ["Pension", "deduction", 16_832], ["Housing fund", "deduction", 5_260],
      ["Savings group", "deduction", 4_000], ["Savings group loan", "deduction", 66_500], ["Employer pension", "info", 21_040],
    ]),
  },
  bankNow: 152_915_00,
};
