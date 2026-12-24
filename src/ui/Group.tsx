"use client";
import Link from "next/link";
import { useState } from "react";
import { openDemo, setDemoReport, type Demo } from "./backend.ts";
import { Logo } from "./Logo.tsx";
import { Tally } from "./Tally.tsx";

/** Screen 8: an example group with four invented coworkers. The visitor can be the fifth. */
export function Group() {
  const [demo, setDemo] = useState<Demo | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const shared = demo?.patterns[0];

  const act = async () => {
    if (busy) return;
    setBusy(true); setProblem("");
    try { setDemo(await setDemoReport((demo ?? (await openDemo())).group, !shared)); } catch (e) { setProblem((e as Error).message); setDemo(null); } finally { setBusy(false); }
  };

  return (
    <main className="page">
      <div className="top"><Logo /><h1>Is it only me?</h1></div>
      <section className="paper centred" aria-label="Example group">
        <strong className="small">Example group: four invented coworkers and you</strong>
        <Tally on={!!shared} />
        <p className="says" aria-live="polite">{shared ? `${shared.people} people had a small amount go missing` : "Fewer than five people so far"}</p>
        {shared && <p className="small">Reported by members, not checked by us.</p>}
      </section>
      <p className="aside">{shared
        ? "One missing ₦193 is easy to ignore. The same thing happening to five people is worth a question to payroll. It shows the problem is shared, not why it happened."
        : "Four coworkers have each reported a small missing amount, but the group can’t see that yet. Nothing shows until five people report the same thing."}</p>
      {problem && <p className="problems" role="alert">{problem}</p>}
      <div className="actions">
        <button type="button" className="main" aria-disabled={busy} onClick={act}>{busy ? "One moment…" : shared ? "Take mine back" : "Add mine privately"}</button>
        <p className="small">You share only what kind of problem it was. Never the amount, and never your name.</p>
        <p>This example needs no account. A real group does, so that each person counts once.</p>
        <Link href="/groups" className="second">Start or join a real group</Link>
      </div>
    </main>
  );
}
