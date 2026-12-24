import type { HourlyResult } from "../engine/hourly/find.ts";
import type { HourlyInput } from "../engine/hourly/types.ts";
import type { EngineReply, EngineRequest } from "../engine/handle.ts";

/** Runs one check in a web worker on this device. Nothing is sent anywhere. */
export function runHourly(input: HourlyInput): Promise<HourlyResult> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("../engine/worker.ts", import.meta.url), { type: "module" });
    const stop = () => { clearTimeout(timer); worker.terminate(); };
    const timer = setTimeout(() => { stop(); reject(new Error("This is taking too long. Please try again.")); }, 20_000);
    worker.onmessage = ({ data }: MessageEvent<EngineReply>) => {
      stop();
      if (data.type === "hourly") resolve(data.result);
      else reject(new Error(data.type === "error" ? data.message : "Something went wrong while checking."));
    };
    worker.onerror = () => { stop(); reject(new Error("The checker could not start. Reload the page and try again.")); };
    worker.postMessage({ id: 1, type: "hourly", input } satisfies EngineRequest);
  });
}

const KEY = "backtally.hourly";

/** Kept only in this browser tab, and gone when the tab closes. */
export function saveInput(input: HourlyInput): boolean {
  try { sessionStorage.setItem(KEY, JSON.stringify(input)); return true; } catch { return false; }
}
export function loadInput(): HourlyInput | null {
  try { return JSON.parse(sessionStorage.getItem(KEY) ?? "null") as HourlyInput | null; } catch { return null; }
}
export function clearInput(): void {
  try { sessionStorage.removeItem(KEY); } catch { /* Storage is blocked, so there is nothing to clear. */ }
}
