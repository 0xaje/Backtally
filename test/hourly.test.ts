import { describe, expect, test } from "vitest";
import { findMistake, validate } from "../src/engine/hourly/find.ts";
import { correctPlan, payFor } from "../src/engine/hourly/pay.ts";
import type { HourlyInput, MistakeKind, PayRules, Shift } from "../src/engine/hourly/types.ts";

const h = (hours: number) => Math.round(hours * 60);
const shift = (date: string, start: number, end: number, more: Partial<Shift> = {}): Shift =>
  ({ id: date, date, start: h(start), end: h(end), breakMinutes: 0, sureness: "sure", ...more });
const rules: PayRules = { currency: "USD", rate: 2000, weekStartsOn: 1 };
const overtime = { afterMinutesPerWeek: 2400, percent: 150, includesExtras: true };
const total = (r: PayRules, s: Shift[]) => payFor(correctPlan(r, s)).total;
const kindsFor = (input: HourlyInput) => findMistake(input).explanations.map((e) => e.kinds.join("+"));

// 2026-12-07 is a Monday.
const week = (hours: number, first = 7, days = 5) =>
  Array.from({ length: days }, (_, i) => shift(`2026-12-${String(first + i).padStart(2, "0")}`, 8, 8 + hours));

describe("correct pay, worked out by hand", () => {
  test("plain hours less a break", () => expect(total(rules, [shift("2026-12-07", 9, 17, { breakMinutes: 30 })])).toBe(15000));
  test("overtime: 50 hours is 40 + 10 at time and a half", () => expect(total({ ...rules, overtime }, week(10))).toBe(110000));
  test("overtime on extras: regular rate is pay divided by hours", () => {
    // 50 h x $20 = $1,000 plus 10 evening hours x $5 = $50. Rate $21. Premium 10 h x $10.50 = $105.
    const r = { ...rules, overtime, evening: { start: h(16), end: h(20), extraPerHour: 500 } };
    expect(total(r, week(10))).toBe(115500);
  });
  test("a night shift passes midnight; Friday night has 6 weekend hours", () => {
    const r = { ...rules, weekend: { extraPerHour: 300 } };
    expect(total(r, [shift("2026-12-11", 22, 6)])).toBe(16000 + 1800);
  });
  test("an evening window that passes midnight", () => {
    const r = { ...rules, evening: { start: h(20), end: h(6), extraPerHour: 100 } };
    expect(total(r, [shift("2026-12-07", 18, 2)])).toBe(16000 + 600);
    expect(total(r, [shift("2026-12-07", 4, 12)])).toBe(16000 + 200);
  });
  test("double pay on a holiday", () => expect(total({ ...rules, holidayPercent: 200 }, [shift("2026-12-25", 9, 17, { isHoliday: true })])).toBe(32000));
  test("half a cent rounds up", () => expect(total({ ...rules, rate: 1501 }, [shift("2026-12-07", 9, 9.5)])).toBe(751));
});

describe("each mistake is found from an amount worked out by hand", () => {
  const fiveOfTen = week(10);
  const twoWeeks = [...week(10), ...week(6, 14)]; // 50 h, then 30 h
  const cases: [MistakeKind, PayRules, Shift[], number][] = [
    ["missing-shift", rules, [shift("2026-12-07", 8, 16), shift("2026-12-08", 8, 15)], 14000],
    ["cut-to-schedule", rules, [shift("2026-12-07", 8, 17, { scheduled: { start: h(8), end: h(16.2) } })], 16400],
    ["extra-break", rules, [shift("2026-12-07", 8, 16), shift("2026-12-08", 8, 16)], 30000],
    ["minutes-as-decimals", rules, [shift("2026-12-07", 8, 15.75), shift("2026-12-08", 8, 15.75)], 29800],
    ["old-rate", { ...rules, previousRate: 1913 }, week(8), 76520],
    ["no-evening-extra", { ...rules, evening: { start: h(14), end: h(20), extraPerHour: 137 } }, week(8), 80000],
    ["no-weekend-extra", { ...rules, weekend: { extraPerHour: 137 } }, [shift("2026-12-12", 8, 16)], 16000],
    ["holiday-at-normal-rate", { ...rules, holidayPercent: 175 }, [shift("2026-12-25", 8, 16, { isHoliday: true })], 16000],
    ["overtime-at-normal-rate", { ...rules, overtime }, fiveOfTen, 100000],
    ["overtime-averaged", { ...rules, overtime: { ...overtime, percent: 200 } }, twoWeeks, 160000],
    ["overtime-without-extras", { ...rules, overtime, evening: { start: h(16), end: h(20), extraPerHour: 500 } }, fiveOfTen, 115000],
    // Friday 22:00 to 06:00: six weekend hours at $3 are lost when only the start day counts.
    ["weekend-by-start-day", { ...rules, weekend: { extraPerHour: 300 } }, [shift("2026-12-11", 22, 6), shift("2026-12-12", 8, 16)], 32000 + 2400],
  ];
  test.each(cases)("%s", (kind, r, s, paid) => expect(kindsFor({ rules: r, shifts: s, paid })).toContain(kind));

  test("rounded-down: 7:50 becomes 7:45", () => {
    const s = [shift("2026-12-07", 8, 8 + 470 / 60), shift("2026-12-08", 8, 8 + 470 / 60)];
    expect(kindsFor({ rules, shifts: s, paid: 31000 })).toContain("rounded-down");
  });
  test("moved-week: a shift pushed into a short week loses its overtime", () => {
    // 50 h + 30 h. Moving one 10 h shift gives 40 h + 40 h, so no overtime at all.
    expect(kindsFor({ rules: { ...rules, overtime }, shifts: twoWeeks, paid: 160000 })).toContain("moved-week");
  });
});

describe("honest answers", () => {
  test("correct pay is reported as correct", () => expect(findMistake({ rules, shifts: week(8), paid: 80000 }).status).toBe("correct"));
  test("a time that is off is ignored when every shift is sure", () => {
    expect(findMistake({ rules, shifts: [shift("2026-12-07", 8, 16)], paid: 15667 }).status).toBe("unexplained");
  });
  test("a changed time is only ever a possibility", () => {
    const s = [shift("2026-12-07", 8, 16, { sureness: "roughly" })];
    const r = findMistake({ rules, shifts: s, paid: 15667 }); // 7 h 50 min
    expect(r.status).toBe("possible");
    expect(r.explanations[0]).toMatchObject({ kinds: [], timeChange: { minutes: -10 } });
  });
  test("roughly stops at 15 minutes; not sure goes to 30", () => {
    const paid = 15167; // 7 h 35 min
    const alone = (sureness: "roughly" | "not-sure") => findMistake({ rules, shifts: [shift("2026-12-07", 8, 16, { sureness })], paid })
      .explanations.some((e) => e.kinds.length === 0);
    expect(alone("roughly")).toBe(false);
    expect(alone("not-sure")).toBe(true);
  });
  test("two mistakes together are only ever a possibility", () => {
    const r = { ...rules, previousRate: 1913, evening: { start: h(14), end: h(20), extraPerHour: 137 } };
    const found = findMistake({ rules: r, shifts: week(8), paid: 76520 });
    expect(found.status).toBe("possible");
    expect(found.explanations.map((e) => e.kinds)).toContainEqual(["old-rate", "no-evening-extra"]);
  });
  test("identical shifts: the type is known, the shift is not", () => {
    const missing = findMistake({ rules, shifts: week(8), paid: 64000 }).explanations.find((e) => e.kinds[0] === "missing-shift");
    expect(missing!.versions).toHaveLength(5);
  });
  test("bad input is refused in plain words", () => {
    expect(validate({ rules, shifts: [], paid: 1 })).toEqual(["Add at least one shift."]);
    expect(validate({ rules, shifts: [shift("2026-12-07", 8, 9, { breakMinutes: 60 })], paid: 1 })[0]).toMatch(/longer than the shift/);
  });
});

test("a full month with every rule finishes quickly", () => {
  const s = Array.from({ length: 28 }, (_, i) => shift(`2026-11-${String(i + 1).padStart(2, "0")}`, 13, 21.75, { sureness: "not-sure" }));
  const r: PayRules = { ...rules, previousRate: 1913, overtime, evening: { start: h(18), end: h(23), extraPerHour: 137 }, weekend: { extraPerHour: 211 } };
  const started = performance.now();
  findMistake({ rules: r, shifts: s, paid: 123457 });
  expect(performance.now() - started).toBeLessThan(5000);
});
