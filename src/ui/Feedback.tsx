"use client";
import { useState } from "react";
import { giveFeedback, type FeedbackAnswer } from "./backend.ts";

const CHOICES: [FeedbackAnswer, string][] = [["yes", "Yes"], ["no", "No"], ["not-sure", "Not sure"]];

/** Sends the answer and the kind of mistake, and only when a button is pressed. */
export function Feedback({ kind, name }: { kind: string; name: string }) {
  const [state, setState] = useState<"ready" | "sending" | "sent" | "failed">("ready");
  const send = async (answer: FeedbackAnswer) => {
    if (state === "sending") return;
    setState("sending");
    try { await giveFeedback(answer, kind); setState("sent"); } catch { setState("failed"); }
  };
  return (
    <section className="message feedback" aria-label="Was this right?">
      <h2>Was this right?</h2>
      {state === "sent" ? <p role="status">Thank you. Your answer is counted.</p> : (
        <>
          <div className="three">{CHOICES.map(([id, label]) => <button key={id} type="button" className="second" aria-disabled={state === "sending"} onClick={() => send(id)}>{label}</button>)}</div>
          <p className="small">This sends two things: your answer, and “{name.toLowerCase()}”. No amounts, dates or names.</p>
          {state === "failed" && <p role="alert"><strong>That didn’t send. Check your connection and try again.</strong></p>}
        </>
      )}
    </section>
  );
}
