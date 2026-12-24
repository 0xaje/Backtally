import { expect, test } from "vitest";
import { exampleA } from "../src/engine/examples.ts";
import { handle } from "../src/engine/handle.ts";
import { formatMoney, parseMoney } from "../src/engine/money.ts";
import { checkSlip, explainMonthly, type SlipLine } from "../src/engine/monthly/compare.ts";

const line = (name: string, kind: SlipLine["kind"], amount: number): SlipLine => ({ name, kind, amount });
const basic = line("Basic pay", "earning", 100_000);

test("a slip that does not add up points to the line that may not count", () => {
  const pension = line("Employer pension", "deduction", 8_000);
  const r = checkSlip({ lines: [basic, line("Tax", "deduction", 5_000), pension], printedTotal: 95_000 });
  expect(r.addsUp).toBe(false);
  expect(r.mayNotCount).toEqual([pension]);
});

test("started, ended, up and down, matched despite case and spacing", () => {
  const r = explainMonthly({
    currency: "GBP",
    last: { lines: [basic, line("Tax", "deduction", 5_000), line("Bonus", "earning", 2_000), line("Pension", "deduction", 900)] },
    current: { lines: [line("BASIC  PAY", "earning", 100_000), line("tax", "deduction", 6_000), line("Union fee", "deduction", 300), line("Pension", "deduction", 800)] },
  });
  expect(r.changes.map((c) => [c.name, c.type, c.effect])).toEqual([
    ["tax", "up", -1_000], ["Bonus", "ended", -2_000], ["Pension", "down", 100], ["Union fee", "started", -300],
  ]);
  expect(r.totalChange).toBe(-3_200);
});

test("two lines with the same name stay separate", () => {
  const r = explainMonthly({
    currency: "NGN", last: { lines: [line("Loan", "deduction", 100), line("Loan", "deduction", 200)] },
    current: { lines: [line("Loan", "deduction", 100)] },
  });
  expect(r.changes).toHaveLength(1);
  expect(r.changes[0]).toMatchObject({ before: 200, after: 0 });
});

test("without this month's slip it is an estimate, and a match is not called proof", () => {
  const { currency, last } = exampleA;
  const r = explainMonthly({ currency, last, saidChanges: [{ name: "Loan A", amount: 0 }], bankNow: 136_358_00 });
  expect(r.label).toBe("estimate");
  expect(r.notExplained).toBe(0);
  expect(r.sentence).toContain("a match is not proof");
});

test("a line changed to an unknown figure is never worked out from the bank amount", () => {
  const { currency, last } = exampleA;
  const r = explainMonthly({ currency, last, saidChanges: [{ name: "Loan B", amount: null }], bankNow: 100_000_00 });
  expect(r.unknownLines).toEqual(["Loan B"]);
  expect(r.changes).toEqual([]);
  expect(r.sentence).toContain("without the payslip");
});

test("bank amounts only: the size of the change and three questions, nothing more", () => {
  const r = explainMonthly({ currency: "NGN", bankLast: 90_000_00, bankNow: 80_000_00 });
  expect(r).toMatchObject({ label: "not-enough", totalChange: -10_000_00, changes: [] });
  expect(r.askFor).toHaveLength(3);
});

test("money is read and shown without losing anything", () => {
  expect(["$1,396.30", "55.2", "₦87,858", "0"].map(parseMoney)).toEqual([139630, 5520, 8785800, 0]);
  expect(["", "abc", "1.234", "-5", "1,2"].map(parseMoney)).toEqual([null, null, null, null, null]);
  expect([formatMoney(145150, "USD"), formatMoney(-19300, "NGN"), formatMoney(5, "GBP")]).toEqual(["$1,451.50", "−₦193", "£0.05"]);
});

test("the worker replies with plain errors that hold no pay data", () => {
  const reply = handle({ id: 7, type: "hourly", input: { rules: { currency: "USD", rate: 987654, weekStartsOn: 1 }, shifts: [], paid: 123456 } });
  expect(reply).toEqual({ id: 7, type: "error", message: "Add at least one shift." });
});
