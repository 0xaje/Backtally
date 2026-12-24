"use client";
import { useState } from "react";

export function CopyMessage({ text, label }: { text: string; label: string }) {
  const [state, setState] = useState<"ready" | "copied" | "failed">("ready");
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); setState("copied"); } catch { setState("failed"); }
  };
  return (
    <section className="message note" id="message" aria-labelledby="send-this">
      <h2 id="send-this">Send this to payroll</h2>
      <p className="message-text">{text}</p>
      <button type="button" className="main" onClick={copy}>{state === "copied" ? "Message copied" : label}</button>
      <p role="status" className="small">
        {state === "failed" ? "Copying is blocked here. Select the message above and copy it." : "Backtally never sends anything. You choose who sees it."}
      </p>
    </section>
  );
}
