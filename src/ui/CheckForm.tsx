"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { exampleB } from "../engine/examples.ts";
import { hourlyStore } from "./engine.ts";
import { blankDraft, newShift, readDraft, toDraft, type Draft, type ShiftDraft } from "./form.ts";
import { Logo } from "./Logo.tsx";
import { PayKind } from "./PayKind.tsx";
import { RotaBox } from "./RotaBox.tsx";
import type { RotaShift } from "./rota.ts";

/** Screen 5: pay rules, shifts and the amount paid. */
export function CheckForm() {
  const router = useRouter();
  const [draft, setDraft] = useState<Draft>(blankDraft);
  const [example, setExample] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);
  const nextId = useRef(1000);
  const problemBox = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const fromExample = new URLSearchParams(window.location.search).get("from") === "example";
    const saved = fromExample ? exampleB : hourlyStore.load();
    if (saved) setDraft(toDraft(saved));
    setExample(fromExample);
  }, []);
  useEffect(() => { if (problems.length) problemBox.current?.focus(); }, [problems]);

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }));
  const setShift = (id: string, change: Partial<ShiftDraft>) =>
    setDraft((d) => ({ ...d, shifts: d.shifts.map((s) => (s.id === id ? { ...s, ...change } : s)) }));
  const money = (key: "rate" | "previousRate" | "paid" | "eveningExtra" | "weekendExtra", label: string, hint: string) => (
    <label>{label}<input inputMode="decimal" autoComplete="off" placeholder={hint} value={draft[key]} onChange={(e) => set(key, e.target.value)} /></label>
  );

  /** Pasted shifts go after the ones already typed. Empty ones make way. */
  const addRota = (found: RotaShift[]) => setDraft((d) => ({
    ...d, shifts: [
      ...d.shifts.filter((s) => s.date || s.start || s.end),
      ...found.map((f) => ({ ...newShift(`n${nextId.current++}`), date: f.date, start: f.start, end: f.end, breakMinutes: String(f.breakMinutes) })),
    ],
  }));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const read = readDraft(draft);
    if ("problems" in read) { setProblems(read.problems); return; }
    if (!hourlyStore.save(read.input)) { setProblems(["Your browser is blocking storage for this page. Allow it, or leave private mode, and try again."]); return; }
    router.push("/find");
  };

  return (
    <main className="page">
      <div className="top">
        <Logo />
        <h1>Check my own pay</h1>
        <p>{example ? "These are example numbers. Change any of them and see what happens." : "Your numbers stay in this browser tab and are gone when you close it."}</p>
        <PayKind now="hourly" />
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
          <div className="pair">
            {money("rate", "Pay per hour", "18.40")}
            <label>Currency<select value={draft.currency} onChange={(e) => set("currency", e.target.value as Draft["currency"])}><option value="USD">$ dollars</option><option value="GBP">£ pounds</option><option value="NGN">₦ naira</option></select></label>
          </div>
          <details open={example}>
            <summary>Evening, weekend, overtime and old rate</summary>
            <div>
              <p className="small">Leave out anything you don’t get.</p>
              {money("eveningExtra", "Evening extra per hour", "1.50")}
              <div className="pair">
                <label>Evening starts<input type="time" value={draft.eveningStart} onChange={(e) => set("eveningStart", e.target.value)} /></label>
                <label>Evening ends<input type="time" value={draft.eveningEnd} onChange={(e) => set("eveningEnd", e.target.value)} /></label>
              </div>
              {money("weekendExtra", "Weekend extra per hour", "2.00")}
              <div className="pair">
                <label>Overtime after (hours a week)<input inputMode="decimal" placeholder="40" value={draft.overtimeAfter} onChange={(e) => set("overtimeAfter", e.target.value)} /></label>
                <label>Overtime pay (percent)<input inputMode="numeric" value={draft.overtimePercent} onChange={(e) => set("overtimePercent", e.target.value)} /></label>
              </div>
              <label className="tick"><input type="checkbox" checked={draft.overtimeExtras} onChange={(e) => set("overtimeExtras", e.target.checked)} />Overtime counts my extras too (usual in the US)</label>
              <label>Week starts on<select value={draft.weekStartsOn} onChange={(e) => set("weekStartsOn", e.target.value)}>{["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"].map((d, i) => <option key={d} value={i}>{d}</option>)}</select></label>
              {money("previousRate", "Old pay per hour, if it changed", "17.90")}
              <label>Holiday pay (percent of normal)<input inputMode="numeric" placeholder="200" value={draft.holidayPercent} onChange={(e) => set("holidayPercent", e.target.value)} /></label>
            </div>
          </details>
          <h2>Your shifts</h2>
          <RotaBox usa={draft.currency === "USD"} onAdd={addRota} />
          <div>
            {draft.shifts.map((s, i) => (
              <fieldset key={s.id}>
                <legend>Shift {i + 1}</legend>
                <div className="pair">
                  <label>Date<input type="date" value={s.date} onChange={(e) => setShift(s.id, { date: e.target.value })} /></label>
                  <label>Unpaid break (minutes)<input inputMode="numeric" value={s.breakMinutes} onChange={(e) => setShift(s.id, { breakMinutes: e.target.value })} /></label>
                  <label>Started<input type="time" value={s.start} onChange={(e) => setShift(s.id, { start: e.target.value })} /></label>
                  <label>Finished<input type="time" value={s.end} onChange={(e) => setShift(s.id, { end: e.target.value })} /></label>
                </div>
                <label className={s.sureness === "sure" ? "" : "unsure"}>How sure are you of these times?
                  <select value={s.sureness} onChange={(e) => setShift(s.id, { sureness: e.target.value as ShiftDraft["sureness"] })}>
                    <option value="sure">Sure</option><option value="roughly">Roughly (15 minutes either way)</option><option value="not-sure">Not sure (30 minutes either way)</option>
                  </select>
                </label>
                <details>
                  <summary>Rota times or holiday</summary>
                  <div>
                    <div className="pair">
                      <label>Rota start<input type="time" value={s.rotaStart} onChange={(e) => setShift(s.id, { rotaStart: e.target.value })} /></label>
                      <label>Rota finish<input type="time" value={s.rotaEnd} onChange={(e) => setShift(s.id, { rotaEnd: e.target.value })} /></label>
                    </div>
                    <label className="tick"><input type="checkbox" checked={s.holiday} onChange={(e) => setShift(s.id, { holiday: e.target.checked })} />This was a public holiday</label>
                  </div>
                </details>
                {draft.shifts.length > 1 && <button type="button" className="plain" onClick={() => set("shifts", draft.shifts.filter((x) => x.id !== s.id))}>Remove shift {i + 1}</button>}
              </fieldset>
            ))}
          </div>
          <button type="button" className="second" onClick={() => set("shifts", [...draft.shifts, newShift(`n${nextId.current++}`, draft.shifts.at(-1))])}>Add a shift</button>
          <label><strong>Pay you received, before tax</strong><input inputMode="decimal" autoComplete="off" placeholder="1396.30" value={draft.paid} onChange={(e) => set("paid", e.target.value)} /></label>
        </div>
        <div className="actions">
          <button type="submit" className="main">Find the mistake</button>
          <button type="button" className="plain" onClick={() => { hourlyStore.clear(); setDraft(blankDraft()); setExample(false); setProblems([]); }}>Clear everything</button>
        </div>
      </form>
    </main>
  );
}
