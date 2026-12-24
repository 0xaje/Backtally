import type { HourlyInput, MistakeKind, PayRules, Shift } from "../../src/engine/hourly/types.ts";

/**
 * A second pay calculation that shares no code with the engine (only its types).
 * It walks through each shift minute by minute, and keeps money as exact fractions.
 * The database referee for "Try to fool it" will follow the same method.
 */
export interface Hidden { kind: MistakeKind; shiftId?: string; minutes?: number }

type Row = { id: string; week: number; startsWeekend: boolean; paid: number; ev: number; we: number; hol: number; rate: number };
const MS = 60_000;
const utc = (date: string) => new Date(`${date}T00:00:00Z`).getTime();
const round = (top: bigint, bottom: bigint) => { const q = top / bottom; return Number((top % bottom) * 2n >= bottom ? q + 1n : q); };

function row(s: Shift, rules: PayRules, firstMonday: number, clip: boolean): Row {
  const length = (s.end - s.start + 1440) % 1440 || 1440;
  const day = new Date(utc(s.date)).getUTCDay();
  let minutes = 0, ev = 0, we = 0;
  const plan = clip && s.scheduled ? s.scheduled : null;
  const planLength = plan ? (plan.end - plan.start + 1440) % 1440 || 1440 : 0;
  for (let m = 0; m < length; m++) {
    const abs = s.start + m;
    if (plan && (abs < plan.start || abs >= plan.start + planLength)) continue;
    const ofDay = abs % 1440;
    minutes++;
    if (rules.evening) {
      const { start, end } = rules.evening;
      if (start < end ? ofDay >= start && ofDay < end : ofDay >= start || ofDay < end) ev++;
    }
    if (rules.weekend && [0, 6].includes((day + Math.floor(abs / 1440)) % 7)) we++;
  }
  const paid = Math.max(0, minutes - s.breakMinutes);
  return {
    id: s.id, week: Math.floor((utc(s.date) - firstMonday) / (7 * 1440 * MS)), startsWeekend: day === 0 || day === 6,
    paid, ev: Math.min(ev, paid), we: Math.min(we, paid), hol: s.isHoliday && rules.holidayPercent ? paid : 0, rate: rules.rate,
  };
}

const shorten = (r: Row, paid: number): Row => ({ ...r, paid, ev: Math.min(r.ev, paid), we: Math.min(r.we, paid), hol: Math.min(r.hol, paid) });

export function refereePay(rules: PayRules, shifts: Shift[], hidden: Hidden[] = []): number {
  const has = (k: MistakeKind) => hidden.find((x) => x.kind === k);
  const hits = (x: Hidden, r: Row) => x.shiftId === undefined || x.shiftId === r.id;
  const earliest = Math.min(...shifts.map((s) => utc(s.date)));
  const back = (new Date(earliest).getUTCDay() - rules.weekStartsOn + 7) % 7;
  const firstMonday = earliest - back * 1440 * MS;
  const clip = has("cut-to-schedule");
  let rows = shifts.map((s) => row(s, rules, firstMonday, !!clip && (clip.shiftId === undefined || clip.shiftId === s.id)));

  const gone = has("missing-shift");
  if (gone) rows = rows.filter((r) => r.id !== gone.shiftId);
  const moved = has("moved-week");
  if (moved) rows = rows.map((r) => (r.id === moved.shiftId ? { ...r, week: r.week + moved.minutes! } : r));
  const rest = has("extra-break");
  if (rest) rows = rows.map((r) => (hits(rest, r) ? shorten(r, Math.max(0, r.paid - rest.minutes!)) : r));
  const down = has("rounded-down");
  if (down) rows = rows.map((r) => shorten(r, Math.floor(r.paid / down.minutes!) * down.minutes!));
  const decimals = has("minutes-as-decimals");
  if (decimals) rows = rows.map((r) => (hits(decimals, r) ? { ...r, paid: (Math.floor(r.paid / 60) * 100 + (r.paid % 60)) * 0.6 } : r));
  if (has("weekend-by-start-day")) rows = rows.map((r) => ({ ...r, we: r.startsWeekend ? r.paid : 0 }));
  if (has("old-rate")) rows = rows.map((r) => ({ ...r, rate: rules.previousRate! }));
  if (has("no-evening-extra")) rows = rows.map((r) => ({ ...r, ev: 0 }));
  if (has("no-weekend-extra")) rows = rows.map((r) => ({ ...r, we: 0 }));
  if (has("holiday-at-normal-rate")) rows = rows.map((r) => ({ ...r, hol: 0 }));

  // Fifths of a minute keep "7.07 hours" exact.
  const units = (minutes: number) => BigInt(Math.round(minutes * 5));
  const hour = 300n;
  const sum = (f: (r: Row) => bigint) => rows.reduce((t, r) => t + f(r), 0n);
  const evening = BigInt(rules.evening?.extraPerHour ?? 0), weekend = BigInt(rules.weekend?.extraPerHour ?? 0);
  let total = round(sum((r) => BigInt(r.rate) * units(r.paid)), hour)
    + round(sum((r) => evening * units(r.ev)), hour)
    + round(sum((r) => weekend * units(r.we)), hour)
    + round(sum((r) => BigInt(r.rate) * units(r.hol) * BigInt((rules.holidayPercent ?? 100) - 100)), hour * 100n);

  if (rules.overtime && !has("overtime-at-normal-rate")) {
    const span = has("overtime-averaged") ? 2 : 1;
    const limit = units(rules.overtime.afterMinutesPerWeek * span);
    const withExtras = rules.overtime.includesExtras && !has("overtime-without-extras");
    for (let w = 0; w < 12; w += span) {
      const own = rows.filter((r) => r.week >= w && r.week < w + span);
      const worked = own.reduce((t, r) => t + units(r.paid), 0n);
      if (worked <= limit) continue;
      const straight = own.reduce((t, r) => t + BigInt(r.rate) * units(r.paid) + (withExtras ? evening * units(r.ev) + weekend * units(r.we) : 0n), 0n);
      total += round(straight * (worked - limit) * BigInt(rules.overtime.percent - 100), worked * hour * 100n);
    }
  }
  return total;
}

export interface HiddenCase {
  group: "one mistake" | "no known cause" | "two mistakes" | "one time misremembered";
  input: HourlyInput;
  truth: Hidden[];
}

/** Mulberry32: a small repeatable random generator. */
function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const KINDS: MistakeKind[] = ["missing-shift", "moved-week", "cut-to-schedule", "extra-break", "rounded-down", "minutes-as-decimals", "weekend-by-start-day",
  "old-rate", "no-evening-extra", "no-weekend-extra", "holiday-at-normal-rate", "overtime-at-normal-rate", "overtime-averaged", "overtime-without-extras"];

/** Made-up workers with varied rates, rotas and rules. Mistake kinds are used equally. */
export function makeCases(seed: number, counts: Record<HiddenCase["group"], number>): HiddenCase[] {
  const rnd = random(seed);
  const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
  const pick = <T>(list: readonly T[]): T => list[int(0, list.length - 1)]!;
  const chance = (p: number) => rnd() < p;

  const worker = (): { rules: PayRules; shifts: Shift[] } => {
    const rate = int(1100, 4200);
    const rules: PayRules = {
      currency: "USD", rate, weekStartsOn: pick([0, 1]),
      ...(chance(0.7) && { previousRate: rate - int(20, 180) }),
      ...(chance(0.85) && { overtime: { afterMinutesPerWeek: 2400, percent: pick([150, 150, 200]), includesExtras: chance(0.8) } }),
      ...(chance(0.75) && { evening: { start: pick([1080, 1140, 1200]), end: pick([0, 360]) || 1440, extraPerHour: int(50, 400) } }),
      ...(chance(0.7) && { weekend: { extraPerHour: int(75, 500) } }),
      ...(chance(0.4) && { holidayPercent: pick([150, 200]) }),
    };
    if (rules.evening?.end === 1440) rules.evening.end = 0;
    const shifts: Shift[] = [];
    const perWeek = int(4, 6), style = pick(["day", "late", "night", "mixed"] as const);
    for (let w = 0; w < 2; w++) {
      const days = [0, 1, 2, 3, 4, 5, 6].sort(() => rnd() - 0.5).slice(0, perWeek).sort((a, b) => a - b);
      for (const d of days) {
        const kind = style === "mixed" ? pick(["day", "late", "night"] as const) : style;
        const start = (kind === "day" ? int(24, 36) : kind === "late" ? int(48, 64) : int(80, 92)) * 15;
        const length = int(22, 42) * 15 + (chance(0.4) ? pick([5, 10, -5]) : 0);
        const s: Shift = {
          id: `w${w}d${d}`, date: new Date(Date.UTC(2026, 9, 5 + w * 7 + d)).toISOString().slice(0, 10),
          start, end: (start + length) % 1440, breakMinutes: pick([0, 0, 15, 30, 30, 45]), sureness: "sure",
        };
        if (chance(0.3)) s.scheduled = { start: s.start, end: (s.end - pick([10, 20, 25, 30, 45]) + 1440) % 1440 };
        shifts.push(s);
      }
    }
    if (rules.holidayPercent) pick(shifts).isHoliday = true;
    return { rules, shifts };
  };

  const mistake = (kind: MistakeKind, shifts: Shift[]): Hidden => {
    if (kind === "missing-shift") return { kind, shiftId: pick(shifts).id };
    if (kind === "moved-week") { const s = pick(shifts); return { kind, shiftId: s.id, minutes: s.id.startsWith("w0") ? 1 : -1 }; }
    if (kind === "extra-break") return { kind, minutes: pick([15, 30, 30, 45, 60]), ...(chance(0.5) && { shiftId: pick(shifts).id }) };
    if (kind === "rounded-down") return { kind, minutes: pick([15, 15, 30, 60]) };
    if (kind === "minutes-as-decimals") return chance(0.6) ? { kind } : { kind, shiftId: pick(shifts).id };
    if (kind === "cut-to-schedule") { const own = shifts.filter((s) => s.scheduled); return chance(0.6) || !own.length ? { kind } : { kind, shiftId: pick(own).id }; }
    return { kind };
  };
  const possible = (kind: MistakeKind, r: PayRules) =>
    kind === "old-rate" ? !!r.previousRate : kind.includes("overtime") || kind === "moved-week" ? !!r.overtime : kind === "no-evening-extra" ? !!r.evening
      : kind.includes("weekend") ? !!r.weekend : kind.includes("holiday") ? !!r.holidayPercent : true;

  const cases: HiddenCase[] = [];
  for (const group of Object.keys(counts) as HiddenCase["group"][]) {
    for (let made = 0; made < counts[group];) {
      const { rules, shifts } = worker();
      const right = refereePay(rules, shifts);
      if (group === "no known cause") {
        cases.push({ group, truth: [], input: { rules, shifts, paid: right - int(200, 15000) } });
        made++;
        continue;
      }
      const first = KINDS[made % KINDS.length]!;
      const second = pick(KINDS.filter((k) => k !== first));
      const kinds = group === "two mistakes" ? [first, second] : [first];
      if (!kinds.every((k) => possible(k, rules))) continue;
      const truth = kinds.map((k) => mistake(k, shifts));
      const alone = truth.map((t) => refereePay(rules, shifts, [t]));
      const paid = refereePay(rules, shifts, truth);
      // A mistake that changes nothing is not a mistake anyone could find.
      if (alone.includes(right) || paid === right || (truth.length > 1 && alone.includes(paid))) continue;
      let told = shifts;
      if (group === "one time misremembered") {
        const wrong = pick(shifts), by = pick([-15, -10, -5, 5, 10, 15]);
        told = shifts.map((s) => (s === wrong ? { ...s, end: (s.end + by + 1440) % 1440, sureness: "roughly" as const } : s));
      }
      cases.push({ group, truth, input: { rules, shifts: told, paid } });
      made++;
    }
  }
  return cases;
}
