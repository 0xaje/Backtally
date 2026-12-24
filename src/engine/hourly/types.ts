import type { Currency, Money } from "../money.ts";

/** How sure the person is of a shift's times. */
export type Sureness = "sure" | "roughly" | "not-sure";

export interface Shift {
  id: string;
  /** The day the shift started, as YYYY-MM-DD. */
  date: string;
  /** Minutes after midnight. An end at or before the start means the next day. */
  start: number;
  end: number;
  /** Unpaid break, in minutes. */
  breakMinutes: number;
  sureness: Sureness;
  /** The rota's times, when the person worked longer than planned. */
  scheduled?: { start: number; end: number };
  isHoliday?: boolean;
}

export interface PayRules {
  currency: Currency;
  /** Pay per hour. */
  rate: Money;
  /** Hourly pay before the last rise, if there was one. */
  previousRate?: Money;
  /** 0 is Sunday, 1 is Monday. */
  weekStartsOn: number;
  overtime?: {
    afterMinutesPerWeek: number;
    /** 150 means time and a half. */
    percent: number;
    /** True when overtime is worked out on pay including evening and weekend extras (US rule). */
    includesExtras: boolean;
  };
  /** The window may pass midnight, for example 20:00 to 06:00. */
  evening?: { start: number; end: number; extraPerHour: Money };
  weekend?: { extraPerHour: Money };
  /** 200 means double pay on a holiday. */
  holidayPercent?: number;
}

export type MistakeKind =
  | "missing-shift"
  | "moved-week"
  | "cut-to-schedule"
  | "extra-break"
  | "rounded-down"
  | "minutes-as-decimals"
  | "weekend-by-start-day"
  | "old-rate"
  | "no-evening-extra"
  | "no-weekend-extra"
  | "holiday-at-normal-rate"
  | "overtime-at-normal-rate"
  | "overtime-averaged"
  | "overtime-without-extras";

export interface HourlyInput {
  rules: PayRules;
  shifts: Shift[];
  paid: Money;
}
