import { expect, test } from "vitest";
import { readRota } from "../src/ui/rota.ts";

const read = (text: string, firstDay = "2026-11-30", dayFirst = true) => readRota(text, { firstDay, dayFirst });
const one = (text: string, firstDay?: string, dayFirst?: boolean) => {
  const r = read(text, firstDay, dayFirst);
  return r.unread.length ? `? ${r.unread[0]!.why}` : r.shifts.map((s) => `${s.date} ${s.start}-${s.end}${s.breakMinutes ? ` b${s.breakMinutes}` : ""}`).join(", ");
};

test.each([
  ["Mon 7:00–14:45", "2026-11-30 07:00-14:45"],
  ["Tuesday 7am to 2:45pm", "2026-12-01 07:00-14:45"],
  ["Weds: 0700-1445 30 min break", "2026-12-02 07:00-14:45 b30"],
  ["Thurs 22:00 - 06:00, break 1 hour", "2026-12-03 22:00-06:00 b60"],
  ["Fri 7.30-15.15 half hour break", "2026-12-04 07:30-15:15 b30"],
  ["Sat 9-17", "2026-12-05 09:00-17:00"],
  ["Sun 12pm - 12am", "2026-12-06 12:00-00:00"],
  ["2026-12-08 08:00-16:00", "2026-12-08 08:00-16:00"],
  ["3/12 14:00-21:45", "2026-12-03 14:00-21:45"],
  ["Tue 1 Dec 14:00-21:45", "2026-12-01 14:00-21:45"],
  ["December 4th, 2026 2pm-9:30pm", "2026-12-04 14:00-21:30"],
  ["2 Jan 9:00-17:00", "2027-01-02 09:00-17:00"],
  ["Mon-Wed 9:00-17:00", "2026-11-30 09:00-17:00, 2026-12-01 09:00-17:00, 2026-12-02 09:00-17:00"],
])("reads %s", (text, expected) => { expect(one(text)).toBe(expected); });

test("3/12 follows the chosen order", () => { expect(one("3/12 9:00-17:00", "2026-03-01", false)).toBe("2026-03-12 09:00-17:00"); });

test("weekday names run on into the next week, past days off", () => {
  const r = read("Mon 14:00-21:45\nTue off\nFri 13:45-21:30\n\nMon 14:00-21:45");
  expect(r.shifts.map((s) => s.date)).toEqual(["2026-11-30", "2026-12-04", "2026-12-07"]);
  expect(r.unread).toEqual([]);
});

test.each([
  ["Mon 7-3", "am or pm"], ["Mon 7-3pm", "am or pm after both"], ["Mon 7:00-3:00", "20 hours"], ["Mon", "start and finish"], ["7:00-15:00", "day or date"],
  ["Mon 7:00-11:00 12:00-16:00", "own line"], ["Mon 25:00-30:00", "Check the times"], ["Tue 30 Nov 9:00-17:00", "don’t match"], ["31/11 9:00-17:00", "doesn’t exist"],
  ["Mon 9:00-17:00 with lunch", "how long the break"], ["Mon 9:00-10:00 90 min break", "longer than the shift"], ["see you soon", "day and times"], ["Mon 9:00-17:75", "Check the times"],
])("hands back %s instead of guessing", (text, why) => { expect(one(text)).toMatch(new RegExp(`^\\? .*${why}`)); });

test("a weekday needs the first day of the payslip", () => { expect(one("Mon 9:00-17:00", "")).toContain("Choose the first day"); });
