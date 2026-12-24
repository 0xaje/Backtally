"use client";
import Link from "next/link";
import { useState } from "react";
import { openDemo, setDemoReport, type Demo } from "./backend.ts";
import { Masthead } from "./Masthead.tsx";
import { Person } from "./Person.tsx";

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
    <main className="answer">
      <header className={shared ? "crew lit" : "crew"}>
        <Masthead />
        <h1>Is it only me?</h1>
        <p className="says" aria-live="polite">{shared ? `It’s not only you. ${shared.people} people had a small amount go missing.` : "Fewer than five people so far. The group stays in the dark."}</p>
        <svg className="street-scene" viewBox="0 0 540 240" preserveAspectRatio="xMidYMax meet" role="img" aria-label={shared ? "Five coworkers with the lights on" : "Four coworkers in the dark, and an empty place for you"}>
          {CREW.map(([shirt, skin], i) => <g key={i} className={i === 4 ? "worker you" : "worker"}><g transform={`translate(${62 + i * 104} 236)`}><Person shirt={shirt} skin={skin} bag={i % 2 === 0} /></g></g>)}
          <g className="gap" fill="none" strokeWidth="5" strokeDasharray="2 12" strokeLinecap="round"><path d="M450 232V104a28 28 0 0 1 14-24 27 27 0 1 1 36 0 28 28 0 0 1 14 24V232" /><text x="482" y="164" textAnchor="middle">You</text></g>
          <path className="floor" d="M-2000 237H3000" strokeWidth="6" />
        </svg>
      </header>
      <div className="lower join">
        <div className="stack">
          <strong className="small">Example group: four invented coworkers and you</strong>
          <p>{shared
            ? "One missing ₦193 is easy to ignore. The same thing happening to five people is worth a question to payroll. It shows the problem is shared, not why it happened. Reported by members, not checked by us."
            : "Four coworkers have each reported a small missing amount, but the group can’t see that yet. Nothing shows until five people report the same thing."}</p>
          <p className="small">You share only what kind of problem it was. Never the amount, and never your name.</p>
        </div>
        {problem && <p className="problems" role="alert">{problem}</p>}
        <button type="button" className="main" aria-disabled={busy} onClick={act}>{busy ? "One moment…" : shared ? "Take mine back" : "Add mine privately"}</button>
        <Link href="/groups" className="second">Start or join a real group</Link>
        <p className="wide small">This example needs no account. A real group does, so that each person counts once.</p>
      </div>
    </main>
  );
}

const CREW = [["#2f6f5e", "#7d4b2c"], ["#fffef7", "#c98d62"], ["#ddb06b", "#5b3320"], ["#6d86d6", "#e2b48c"], ["var(--red)", "#7d4b2c"]] as const;
