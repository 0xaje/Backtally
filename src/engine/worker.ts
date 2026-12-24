import { handle, type EngineRequest } from "./handle.ts";

/** Runs in a web worker, so pay data stays on the device and the screen never freezes. */
self.addEventListener("message", (event: MessageEvent<EngineRequest>) => {
  self.postMessage(handle(event.data));
});
