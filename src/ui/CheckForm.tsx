"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { exampleB } from "../engine/examples.ts";
import { hoursAndMinutes, shiftName } from "../engine/hourly/mistakes.ts";
import { shiftEnd } from "../engine/hourly/pay.ts";
import { formatMoney, parseMoney } from "../engine/money.ts";
import { hourlyStore } from "./engine.ts";
import { blankDraft, newShift, QUESTIONS, questionProblems, readDraft, toDraft, type Draft, type Question, type ShiftDraft } from "./form.ts";
import { RotaBox } from "./RotaBox.tsx";
import type { RotaShift } from "./rota.ts";
import { PayKind, useQuestions, Wizard } from "./Wizard.tsx";

const EXTRAS = [
  ["eveningExtra", "Evening extra", "evening extra"], ["weekendExtra", "Weekend extra", "weekend extra"], ["overtimeAfter", "Overtime", "hours before overtime"],
  ["previousRate", "My rate changed", "old pay per hour"], ["holidayPercent", "Holiday pay", "holiday pay"],
] as const;
type Extra = (typeof EXTRAS)[number][0];
const ticked = (d: Draft) => EXTRAS.map(([key]) => key).filter((key) => d[key].trim() !== "");
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** One finished shift in a few words, or null while something is missing. */
function shiftLine(s: ShiftDraft): { day: string; length: number } | null {
  const [sh, sm] = s.start.split(":").map(Number), [eh, em] = s.end.split(":").map(Number);
  if (!s.date || !s.start || !s.end) return null;
  const start = sh! * 60 + sm!, end = eh! * 60 + em!;
  const length = shiftEnd({ start, end }) - start - Number(s.breakMinutes || 0);
  return length > 0 ? { day: shiftName({ id: s.id, date: s.date, start, end, breakMinutes: 0, sureness: "sure" }), length } : null;
}

/** Screen 5: four questions, and a payslip that fills in beside them. */
export function CheckForm() {
  const router = useRouter();
  const [draft, setDraft] = useState<Draft>(blankDraft);
  const [extras, setExtras] = useState<Extra[]>([]);
  const [open, setOpen] = useState<string | null>("s1");
  const [example, setExample] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);
  const { at, name, go, heading } = useQuestions(QUESTIONS);
  const nextId = useRef(1000);

  useEffect(() => {
    const fromExample = new URLSearchParams(window.location.search).get("from") === "example";
    const saved = fromExample ? exampleB : hourlyStore.load();
    setExample(fromExample);
    if (!saved) { if (window.location.hash) go("rate", "replace"); return; }
    const d = toDraft(saved);
    setDraft(d); setExtras(ticked(d)); setOpen(null);
    // Everything is filled in already, so start where all of it can be seen and changed.
    go("paid", "replace");
  }, [go]);
  useEffect(() => setProblems([]), [at]);

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }));
  const setShift = (id: string, change: Partial<ShiftDraft>) =>
    setDraft((d) => ({ ...d, shifts: d.shifts.map((s) => (s.id === id ? { ...s, ...change } : s)) }));
  const money = (key: "rate" | "previousRate" | "eveningExtra" | "weekendExtra", label: string, hint: string) => (
    <label>{label}<input inputMode="decimal" autoComplete="off" placeholder={hint} value={draft[key]} onChange={(e) => set(key, e.target.value)} /></label>
  );
  const toggle = (key: Extra, on: boolean) => {
    setExtras((list) => (on ? [...list, key] : list.filter((k) => k !== key)));
    if (!on) set(key, "");
  };

  /** Pasted shifts go after the ones already typed. Empty ones make way. */
  const addRota = (found: RotaShift[]) => {
    setDraft((d) => ({
      ...d, shifts: [
        ...d.shifts.filter((s) => s.date || s.start || s.end),
        ...found.map((f) => ({ ...newShift(`n${nextId.current++}`), date: f.date, start: f.start, end: f.end, breakMinutes: String(f.breakMinutes) })),
      ],
    }));
    setOpen(null);
  };
  const addShift = () => { const s = newShift(`n${nextId.current++}`, draft.shifts.at(-1)); set("shifts", [...draft.shifts, s]); setOpen(s.id); };

  const check = (question: Question) => [
    ...(question === "extras" ? EXTRAS.filter(([key]) => extras.includes(key) && draft[key].trim() === "").map(([, label, what]) => `Enter the ${what}, or untick “${label}”.`) : []),
    ...questionProblems(draft, question),
  ];
  const next = () => {
    const found = check(name);
    if (found.length) { setProblems(found); return; }
    if (name !== "paid") { go(QUESTIONS[at + 1]!); return; }
    const earlier = QUESTIONS.find((q) => check(q).length > 0);
    if (earlier) { go(earlier); return; }
    const read = readDraft(draft);
    if ("problems" in read) { setProblems(read.problems); return; }
    if (!hourlyStore.save(read.input)) { setProblems(["Your browser is blocking storage for this page. Allow it, or leave private mode, and try again."]); return; }
    router.push("/find");
  };
  const clear = () => { hourlyStore.clear(); setDraft(blankDraft()); setExtras([]); setOpen("s1"); setExample(false); setProblems([]); window.history.replaceState(null, "", "/check"); go("rate"); };

  const amount = (text: string) => { const m = parseMoney(text); return m === null ? "" : formatMoney(m, draft.currency); };
  const done = draft.shifts.map(shiftLine).filter((s) => s !== null);
  const total = done.reduce((n, s) => n + s.length, 0);
  const slip = [
    { label: "Pay per hour", value: amount(draft.rate), go: () => go("rate") },
    { label: "Extras", value: extras.length ? EXTRAS.filter(([k]) => extras.includes(k)).map(([, label]) => label).join(", ") : at > 1 ? "None" : "", go: () => go("extras") },
    { label: "Shifts", value: done.length ? `${done.length} ${done.length === 1 ? "shift" : "shifts"}, ${hoursAndMinutes(total)}` : "", go: () => go("shifts") },
    { label: "Pay received", value: amount(draft.paid), go: () => go("paid") },
  ];
  const SAY = {
    rate: ["What are you paid an hour?", "Before tax. It’s on your contract or your payslip."],
    extras: ["Do you get any of these?", "Tick only what applies. If none do, just carry on."],
    shifts: ["Which shifts did you work?", "Only the shifts this payslip covers."],
    paid: ["What did they pay you?", "The total before tax, exactly as printed. This is the clue Backtally works back from."],
  } as const;

  return (
    <Wizard at={at} of={QUESTIONS.length} title={SAY[name][0]} text={<p>{SAY[name][1]}</p>} heading={heading} example={example} problems={problems} slip={slip}
      next={name === "paid" ? "Find the mistake" : "Next"} onNext={next} onBack={at > 0 ? () => go(QUESTIONS[at - 1]!) : undefined} onClear={clear}>
      {name === "rate" && (
        <>
          <div className="giant">
            <label><span className="hidden">Currency</span><select value={draft.currency} onChange={(e) => set("currency", e.target.value as Draft["currency"])}><option value="USD">$ dollars</option><option value="GBP">£ pounds</option><option value="NGN">₦ naira</option></select></label>
            {money("rate", "Pay per hour", "18.40")}
          </div>
          <PayKind now="hourly" />
        </>
      )}
      {name === "extras" && EXTRAS.map(([key, label]) => (
        <div key={key} className={extras.includes(key) ? "extra on" : "extra"}>
          <label className="tick"><input type="checkbox" checked={extras.includes(key)} onChange={(e) => toggle(key, e.target.checked)} />{label}</label>
          {extras.includes(key) && <div className="more">{extraFields(key)}</div>}
        </div>
      ))}
      {name === "shifts" && (
        <>
          <RotaBox usa={draft.currency === "USD"} onAdd={addRota} />
          <ol className="shift-list">
            {draft.shifts.map((s, i) => {
              const line = shiftLine(s);
              if (line && open !== s.id) return (
                <li key={s.id}><button type="button" className="shift-row" onClick={() => setOpen(s.id)}><b>{line.day}</b><span>{s.start} to {s.end}</span><span>{hoursAndMinutes(line.length)}</span><u>Change<span className="hidden"> shift {i + 1}</span></u></button></li>
              );
              return (
              <li key={s.id}><fieldset>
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
                <div className="pair">
                  {line && <button type="button" className="second" onClick={() => setOpen(null)}>Done</button>}
                  {draft.shifts.length > 1 && <button type="button" className="plain" onClick={() => set("shifts", draft.shifts.filter((x) => x.id !== s.id))}>Remove shift {i + 1}</button>}
                </div>
              </fieldset></li>
              );
            })}
          </ol>
          <button type="button" className="second" onClick={addShift}>Add a shift</button>
        </>
      )}
      {name === "paid" && <div className="giant"><label>Pay you received, before tax<input inputMode="decimal" autoComplete="off" placeholder="1396.30" value={draft.paid} onChange={(e) => set("paid", e.target.value)} /></label></div>}
    </Wizard>
  );

  function extraFields(key: Extra) {
    if (key === "eveningExtra") return (
      <>
        {money("eveningExtra", "Evening extra per hour", "1.50")}
        <div className="pair">
          <label>Evening starts<input type="time" value={draft.eveningStart} onChange={(e) => set("eveningStart", e.target.value)} /></label>
          <label>Evening ends<input type="time" value={draft.eveningEnd} onChange={(e) => set("eveningEnd", e.target.value)} /></label>
        </div>
      </>
    );
    if (key === "weekendExtra") return money("weekendExtra", "Weekend extra per hour", "2.00");
    if (key === "previousRate") return money("previousRate", "Old pay per hour", "17.90");
    if (key === "holidayPercent") return <><label>Holiday pay (percent of normal)<input inputMode="numeric" placeholder="200" value={draft.holidayPercent} onChange={(e) => set("holidayPercent", e.target.value)} /></label><p className="small">On the next question, open “Rota times or holiday” to mark the shift.</p></>;
    return (
      <>
        <div className="pair">
          <label>Overtime after (hours a week)<input inputMode="decimal" placeholder="40" value={draft.overtimeAfter} onChange={(e) => set("overtimeAfter", e.target.value)} /></label>
          <label>Overtime pay (percent)<input inputMode="numeric" value={draft.overtimePercent} onChange={(e) => set("overtimePercent", e.target.value)} /></label>
        </div>
        <label className="tick"><input type="checkbox" checked={draft.overtimeExtras} onChange={(e) => set("overtimeExtras", e.target.checked)} />Overtime counts my extras too (usual in the US)</label>
        <label>Week starts on<select value={draft.weekStartsOn} onChange={(e) => set("weekStartsOn", e.target.value)}>{DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}</select></label>
      </>
    );
  }
}
