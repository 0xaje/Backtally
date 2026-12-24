/** Reads shifts from pasted text. It never guesses: a line it can't read for certain is handed back. */
export interface RotaShift { date: string; start: string; end: string; breakMinutes: number }
export interface RotaResult { shifts: RotaShift[]; unread: { line: string; why: string }[] }
export interface RotaOptions {
  /** First day of the payslip, YYYY-MM-DD. Weekday names count on from here. */
  firstDay: string;
  /** True when 3/12 means 3 December. */
  dayFirst: boolean;
}

const DAY = 86_400_000;
const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const dayWord = "(sun|mon|tue|wed|thu|fri|sat)(?:s|r|rs|day|sday|nesday|rsday|urday)?\\.?";
const monthWord = "(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?";
const clock = "(\\d{1,2})(?:[:.](\\d{2}))?\\s*(am|pm)?";
const RANGE = new RegExp(`(?<![\\d:.])${clock}\\s*(?:-|to|until)\\s*${clock}(?![\\d:.])`, "g");

const iso = (time: number) => new Date(time).toISOString().slice(0, 10);
const pad = (n: number) => String(n).padStart(2, "0");
function makeDate(y: number, m: number, d: number): number | null {
  const time = Date.UTC(y, m - 1, d);
  return m >= 1 && m <= 12 && new Date(time).getUTCMonth() === m - 1 && new Date(time).getUTCDate() === d ? time : null;
}

export function readRota(text: string, { firstDay, dayFirst }: RotaOptions): RotaResult {
  const out: RotaResult = { shifts: [], unread: [] };
  const first = Date.parse(`${firstDay}T00:00:00Z`);
  let next = first;

  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const no = (why: string) => { out.unread.push({ line, why }); };
    let s = line.toLowerCase().replace(/[\u2010-\u2015\u2212]/g, "-").replace(/\u202f|\u00a0|\t/g, " ").replace(/\b([ap])\.m\.?/g, "$1m").replace(/\b([01]\d|2[0-3])([0-5]\d)\s*-\s*([01]\d|2[0-3])([0-5]\d)\b/g, "$1:$2-$3:$4");

    // The break first, so that its number is never read as a time.
    let breakMinutes = 0;
    const half = /\bhalf (?:an )?hour (?:unpaid )?break\b/.exec(s);
    const rest = /\b(\d{1,3})\s*(hours?|hrs?|h|minutes?|mins?|m)?\s*(?:unpaid\s*)?break\b/.exec(s) ?? /\bbreak:?\s*(?:of\s*)?(\d{1,3})\s*(hours?|hrs?|h|minutes?|mins?|m)?\b/.exec(s);
    if (half) { breakMinutes = 30; s = s.replace(half[0], " "); }
    else if (rest) { breakMinutes = Number(rest[1]) * (rest[2]?.startsWith("h") ? 60 : 1); s = s.replace(rest[0], " "); }
    else if (/\b(break|lunch)\b/.test(s) && !/\bno break\b/.test(s)) { no("Say how long the break was, such as “30 min break”."); continue; }

    // Then the date.
    let dates: number[] | null = null;
    const take = (m: RegExpExecArray) => { s = s.replace(m[0], " "); };
    const nearest = (m: number, d: number) => {
      if (Number.isNaN(first)) return null;
      const y = new Date(first).getUTCFullYear();
      return [y - 1, y, y + 1].map((x) => makeDate(x, m, d)).filter((t) => t !== null).sort((a, b) => Math.abs(a - first) - Math.abs(b - first))[0] ?? null;
    };
    const year = (y: string) => Number(y.length === 2 ? `20${y}` : y);
    let m: RegExpExecArray | null, dated = false, time: number | null = null;
    if ((m = /\b(\d{4})-(\d{1,2})-(\d{1,2})\b/.exec(s))) { dated = true; time = makeDate(+m[1]!, +m[2]!, +m[3]!); take(m); }
    else if ((m = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?\b/.exec(s))) {
      dated = true;
      const [mo, d] = dayFirst ? [+m[2]!, +m[1]!] : [+m[1]!, +m[2]!];
      time = m[3] ? makeDate(year(m[3]), mo, d) : nearest(mo, d); take(m);
    } else if ((m = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${monthWord}(?:,?\\s+(\\d{4}))?(?=\\W|$)`).exec(s))) {
      dated = true; time = m[3] ? makeDate(+m[3], MONTHS.indexOf(m[2]!) + 1, +m[1]!) : nearest(MONTHS.indexOf(m[2]!) + 1, +m[1]!); take(m);
    } else if ((m = new RegExp(`\\b${monthWord}\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?(?![\\d:.]|\\s*(?:-|am|pm|to))`).exec(s))) {
      dated = true; time = m[3] ? makeDate(+m[3], MONTHS.indexOf(m[1]!) + 1, +m[2]!) : nearest(MONTHS.indexOf(m[1]!) + 1, +m[2]!); take(m);
    }
    const span = new RegExp(`\\b${dayWord}\\s*(?:-|to)\\s*${dayWord}(?=\\W|$)`).exec(s);
    const day = span ?? new RegExp(`\\b${dayWord}(?=\\W|$)`).exec(s);
    if (day) take(day);

    if (dated) {
      if (time === null) { no(Number.isNaN(first) ? "Choose the first day of your payslip, so we know the year." : "That date doesn’t exist. Check it."); continue; }
      if (span) { no("Use either a date or a range of days, not both."); continue; }
      if (day && DAYS[new Date(time).getUTCDay()] !== day[1]) { no("The day and the date don’t match."); continue; }
      dates = [time];
    } else if (day) {
      if (Number.isNaN(next)) { no("Choose the first day of your payslip, so we know which week this is."); continue; }
      const on = (from: number, name: string) => from + ((DAYS.indexOf(name) - new Date(from).getUTCDay() + 7) % 7) * DAY;
      const from = on(next, day[1]!), to = span ? on(from, span[2]!) : from;
      dates = [];
      for (let t = from; t <= to; t += DAY) dates.push(t);
    }

    const ranges = [...s.matchAll(RANGE)];
    if (ranges.length === 0) {
      if (/\b(off|rest|leave|holiday|not working|sick)\b/.test(s)) { if (dates) next = dates.at(-1)! + DAY; continue; }
      no(dates ? "We couldn’t find a start and finish time." : "We couldn’t find a day and times."); continue;
    }
    if (!dates) { no("Add the day or date."); continue; }
    if (ranges.length > 1) { no("Put each shift on its own line."); continue; }

    const [, h1, m1, a1, h2, m2, a2] = ranges[0]!;
    if (!!a1 !== !!a2) { no("Write am or pm after both times."); continue; }
    if (!a1 && !m1 && !m2 && Number(h1) <= 12 && Number(h2) <= 12) { no("Write am or pm, or use a time such as 14:45."); continue; }
    const minutes = (h: string, mm: string | undefined, half?: string) => {
      const hour = Number(h), min = Number(mm ?? 0);
      if (min > 59 || (half ? hour < 1 || hour > 12 : hour > 24 || (hour === 24 && min > 0))) return null;
      return ((half ? (hour % 12) + (half === "pm" ? 12 : 0) : hour) % 24) * 60 + min;
    };
    const start = minutes(h1!, m1, a1), end = minutes(h2!, m2, a2);
    if (start === null || end === null || start === end) { no("Check the times."); continue; }
    const length = (end - start + 1440) % 1440;
    if (length > 960) { no(`That would be a shift of ${Math.floor(length / 60)} hours. Check the times, or write am and pm.`); continue; }
    if (breakMinutes >= length) { no("The break is longer than the shift."); continue; }
    for (const t of dates) out.shifts.push({ date: iso(t), start: `${pad(Math.floor(start / 60))}:${pad(start % 60)}`, end: `${pad(Math.floor(end / 60))}:${pad(end % 60)}`, breakMinutes });
    next = dates.at(-1)! + DAY;
  }
  return out;
}
