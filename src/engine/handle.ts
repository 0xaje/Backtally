import { findMistake, type HourlyResult } from "./hourly/find.ts";
import type { HourlyInput } from "./hourly/types.ts";
import { explainMonthly, type MonthlyInput, type MonthlyResult } from "./monthly/compare.ts";

export type EngineRequest = { id: number } & ({ type: "hourly"; input: HourlyInput } | { type: "monthly"; input: MonthlyInput });
export type EngineReply = { id: number } & (
  | { type: "hourly"; result: HourlyResult }
  | { type: "monthly"; result: MonthlyResult }
  | { type: "error"; message: string }
);

/** Errors never include the pay data that caused them. */
export function handle(request: EngineRequest): EngineReply {
  const { id } = request;
  try {
    return request.type === "hourly"
      ? { id, type: "hourly", result: findMistake(request.input) }
      : { id, type: "monthly", result: explainMonthly(request.input) };
  } catch (error) {
    return { id, type: "error", message: error instanceof RangeError ? error.message : "Something went wrong while checking. Your numbers are still here." };
  }
}
