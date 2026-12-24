import type { HourlyResult } from "../engine/hourly/find.ts";
import type { HourlyInput } from "../engine/hourly/types.ts";
import type { MonthlyInput, MonthlyResult } from "../engine/monthly/compare.ts";
import type { EngineReply, EngineRequest } from "../engine/handle.ts";

/** Runs one check in a web worker on this device. Nothing is sent anywhere. */
function run(request: EngineRequest): Promise<EngineReply> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("../engine/worker.ts", import.meta.url), { type: "module" });
    const stop = () => { clearTimeout(timer); worker.terminate(); };
    const timer = setTimeout(() => { stop(); reject(new Error("This is taking too long. Please try again.")); }, 20_000);
    worker.onmessage = ({ data }: MessageEvent<EngineReply>) => {
      stop();
      if (data.type === "error") reject(new Error(data.message));
      else resolve(data);
    };
    worker.onerror = () => { stop(); reject(new Error("The checker could not start. Reload the page and try again.")); };
    worker.postMessage(request);
  });
}
export const runHourly = async (input: HourlyInput) => ((await run({ id: 1, type: "hourly", input })) as { result: HourlyResult }).result;
export const runMonthly = async (input: MonthlyInput) => ((await run({ id: 1, type: "monthly", input })) as { result: MonthlyResult }).result;

/** Kept only in this browser tab, and gone when the tab closes. */
function store<T>(key: string) {
  return {
    save(value: T): boolean { try { sessionStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; } },
    load(): T | null { try { return JSON.parse(sessionStorage.getItem(key) ?? "null") as T | null; } catch { return null; } },
    clear(): void { try { sessionStorage.removeItem(key); } catch { /* Storage is blocked, so there is nothing to clear. */ } },
  };
}
export const hourlyStore = store<HourlyInput>("backtally.hourly");
export const monthlyStore = store<MonthlyInput>("backtally.monthly");
