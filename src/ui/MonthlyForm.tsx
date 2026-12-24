"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { exampleA } from "../engine/examples.ts";
import type { SlipLine } from "../engine/monthly/compare.ts";
import { monthlyStore } from "./engine.ts";
import { Logo } from "./Logo.tsx";
import { blankMonthly, newLine, readMonthly, toMonthlyDraft, type Have, type LineDraft, type MonthlyDraft, type Said } from "./monthlyForm.ts";
import { PayKind } from "./PayKind.tsx";

export function MonthlyForm() {
  const router = useRouter();
  const [draft, setDraft] = useState<MonthlyDraft>(blankMonthly);
  const [example, setExample] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);
  const nextId = useRef(1000);
  const problemBox = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const fromExample = new URLSearchParams(window.location.search).get("from") === "example";
    const saved = fromExample ? exampleA : monthlyStore.load();
    if (saved) setDraft(toMonthlyDraft(saved));
    setExample(fromExample);
  }, []);
  useEffect(() => { if (problems.length) problemBox.current?.focus(); }, [problems]);

  const set = (change: Partial<MonthlyDraft>) => setDraft((d) => ({ ...d, ...change }));
  const setLine = (id: string, change: Partial<LineDraft>) => setDraft((d) => ({ ...d, lines: d.lines.map((l) => (l.id === id ? { ...l, ...change } : l)) }));
  const amount = (key: "totalLast" | "totalNow" | "bankLast" | "bankNow", label: string) => (
    <label>{label}<input inputMode="decimal" autoComplete="off" value={draft[key]} onChange={(e) => set({ [key]: e.target.value })} /></label>
  );

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const read = readMonthly(draft);
    if ("problems" in read) { setProblems(read.problems); return; }
    if (!monthlyStore.save(read.input)) { setProblems(["Your browser is blocking storage for this page. Allow it, or leave private mode, and try again."]); return; }
    router.push("/month");
  };

  const { have } = draft;
  return (
    <main className="page">
      <div className="top">
        <Logo />
        <h1>Check my own pay</h1>
        <p>{example ? "These are example numbers. Change any of them and see what happens." : "Your numbers stay in this browser tab and are gone when you close it."}</p>
        <PayKind now="monthly" />
      </div>
      {problems.length > 0 && (
        <div className="problems" role="alert" tabIndex={-1} ref={problemBox}>
          <strong>Please fix {problems.length === 1 ? "this" : "these"}:</strong>
          <ul>{problems.map((p) => <li key={p}>{p}</li>)}</ul>
        </div>
      )}
      <form onSubmit={submit} noValidate>
        <div className="paper">
          {example && <strong className="small">Example</strong>}
          <label>What do you have?
            <select value={have} onChange={(e) => set({ have: e.target.value as Have })}>
              <option value="both">Both payslips</option><option value="last">Only last month’s payslip</option><option value="bank">Only bank amounts</option>
            </select>
          </label>
          <label>Currency
            <select value={draft.currency} onChange={(e) => set({ currency: e.target.value as MonthlyDraft["currency"] })}><option value="NGN">₦ naira</option><option value="USD">$ dollars</option><option value="GBP">£ pounds</option></select>
          </label>
          {have === "bank" && <p>Bank amounts alone can show how much your pay changed, but never why. For that you need a payslip.</p>}
          {have === "last" && <p>You’ll get an estimate, not a firm answer. Tell us which lines you know have changed.</p>}
          {have !== "bank" && (
            <>
              <h2>Payslip lines</h2>
              <div>
                {draft.lines.map((l, i) => (
                  <fieldset key={l.id}>
                    <legend className="hidden">Line {i + 1}</legend>
                    <div className="pair">
                      <label>Name<input value={l.name} autoComplete="off" onChange={(e) => setLine(l.id, { name: e.target.value })} /></label>
                      <label>Type
                        <select value={l.kind} onChange={(e) => setLine(l.id, { kind: e.target.value as SlipLine["kind"] })}>
                          <option value="earning">Added</option><option value="deduction">Taken off</option><option value="info">Printed only</option>
                        </select>
                      </label>
                      <label>Last month<input inputMode="decimal" autoComplete="off" value={l.last} onChange={(e) => setLine(l.id, { last: e.target.value })} /></label>
                      {have === "both" ? (
                        <label>This month<input inputMode="decimal" autoComplete="off" value={l.now} onChange={(e) => setLine(l.id, { now: e.target.value })} /></label>
                      ) : (
                        <label>This month
                          <select value={l.said} onChange={(e) => setLine(l.id, { said: e.target.value as Said })}>
                            <option value="same">The same</option><option value="ended">Ended</option><option value="amount">New amount</option><option value="unknown">Changed, not sure how much</option>
                          </select>
                        </label>
                      )}
                    </div>
                    {have === "last" && l.said === "amount" && <label>New amount for {l.name || "this line"}<input inputMode="decimal" autoComplete="off" value={l.now} onChange={(e) => setLine(l.id, { now: e.target.value })} /></label>}
                    {draft.lines.length > 1 && <button type="button" className="plain" onClick={() => set({ lines: draft.lines.filter((x) => x.id !== l.id) })}>Remove {l.name || `line ${i + 1}`}</button>}
                  </fieldset>
                ))}
              </div>
              <button type="button" className="second" onClick={() => set({ lines: [...draft.lines, newLine(`n${nextId.current++}`)] })}>Add a line</button>
              <p className="small">Leave a month empty if the line wasn’t on that payslip. “Printed only” is for lines not counted in your total, such as your employer’s share of a pension.</p>
              <div className="pair">
                {amount("totalLast", "Take-home printed last month")}
                {have === "both" && amount("totalNow", "Take-home printed this month")}
              </div>
            </>
          )}
          <div className={have === "bank" ? "pair" : undefined}>
            {have === "bank" && amount("bankLast", "Reached your bank last month")}
            {amount("bankNow", "Reached your bank this month")}
          </div>
        </div>
        <div className="actions">
          <button type="submit" className="main">Explain my pay</button>
          <button type="button" className="plain" onClick={() => { monthlyStore.clear(); setDraft(blankMonthly()); setExample(false); setProblems([]); }}>Clear everything</button>
        </div>
      </form>
    </main>
  );
}
