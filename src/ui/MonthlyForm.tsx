"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { exampleA } from "../engine/examples.ts";
import { formatMoney, parseMoney } from "../engine/money.ts";
import type { SlipLine } from "../engine/monthly/compare.ts";
import { monthlyStore } from "./engine.ts";
import { blankMonthly, newLine, readMonthly, toMonthlyDraft, type Have, type LineDraft, type MonthlyDraft, type Said } from "./monthlyForm.ts";
import { PayKind, useQuestions, Wizard } from "./Wizard.tsx";

const ALL = ["have", "lines", "totals"] as const;
const HAVE: [Have, string, string][] = [["both", "Both payslips", "The best check"], ["last", "Only last month’s payslip", "Gives an estimate"], ["bank", "Only bank amounts", "Shows how much, never why"]];

export function MonthlyForm() {
  const router = useRouter();
  const [draft, setDraft] = useState<MonthlyDraft>(blankMonthly);
  const [example, setExample] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);
  const { at, name, go, heading } = useQuestions(ALL);
  const nextId = useRef(1000);

  useEffect(() => {
    const fromExample = new URLSearchParams(window.location.search).get("from") === "example";
    const saved = fromExample ? exampleA : monthlyStore.load();
    setExample(fromExample);
    if (!saved) { if (window.location.hash) go("have", "replace"); return; }
    setDraft(toMonthlyDraft(saved));
    go(saved.last ? "lines" : "totals", "replace");
  }, [go]);
  useEffect(() => setProblems([]), [at]);

  const { have } = draft;
  const asked = ALL.filter((q) => q !== "lines" || have !== "bank");
  const place = asked.indexOf(name);
  const set = (change: Partial<MonthlyDraft>) => setDraft((d) => ({ ...d, ...change }));
  const setLine = (id: string, change: Partial<LineDraft>) => setDraft((d) => ({ ...d, lines: d.lines.map((l) => (l.id === id ? { ...l, ...change } : l)) }));
  const amount = (key: "totalLast" | "totalNow" | "bankLast" | "bankNow", label: string) => (
    <label>{label}<input inputMode="decimal" autoComplete="off" value={draft[key]} onChange={(e) => set({ [key]: e.target.value })} /></label>
  );

  const next = () => {
    if (name === "have") { go(asked[1]!); return; }
    // The lines are judged alone, with the last question filled in for now.
    const read = readMonthly(name === "lines" ? { ...draft, totalLast: "", totalNow: "", bankNow: "1" } : draft);
    if ("problems" in read) { setProblems(read.problems); return; }
    if (name === "lines") { go("totals"); return; }
    if (!monthlyStore.save(read.input)) { setProblems(["Your browser is blocking storage for this page. Allow it, or leave private mode, and try again."]); return; }
    router.push("/month");
  };
  const clear = () => { monthlyStore.clear(); setDraft(blankMonthly()); setExample(false); setProblems([]); window.history.replaceState(null, "", "/check/monthly"); go("have"); };

  const money = (text: string) => { const m = parseMoney(text); return m === null ? "" : formatMoney(m, draft.currency); };
  const filled = draft.lines.filter((l) => l.last.trim() || l.now.trim()).length;
  const slip = [
    { label: "You have", value: HAVE.find(([id]) => id === have)![1], go: () => go("have") },
    ...(have === "bank" ? [] : [{ label: "Payslip lines", value: filled ? String(filled) : "", go: () => go("lines") }]),
    { label: "Reached your bank", value: money(draft.bankNow), go: () => go("totals") },
  ];
  const SAY = {
    have: ["What do you have in front of you?", "Backtally compares last month with this month."],
    lines: ["What’s on the payslip?", have === "last" ? "You’ll get an estimate, not a firm answer. Tell us which lines you know have changed." : "Copy each line for both months. Leave a month empty if the line wasn’t on that payslip."],
    totals: [have === "bank" ? "How much reached your bank?" : "What did it come to?", have === "bank" ? "Bank amounts alone can show how much your pay changed, but never why. For that you need a payslip." : "The take-home pay printed on the payslip, and what really arrived."],
  } as const;

  return (
    <Wizard at={place} of={asked.length} title={SAY[name][0]} text={<p>{SAY[name][1]}</p>} heading={heading} example={example} problems={problems} slip={name === "lines" ? null : slip}
      next={name === "totals" ? "Explain my pay" : "Next"} onNext={next} onBack={place > 0 ? () => go(asked[place - 1]!) : undefined} onClear={clear}>
      {name === "have" && (
        <>
          <fieldset className="picks">
            <legend className="hidden">What do you have?</legend>
            {HAVE.map(([id, label, why]) => <label key={id}><input type="radio" name="have" checked={have === id} onChange={() => set({ have: id })} /><span><b>{label}</b>{why}</span></label>)}
          </fieldset>
          <label>Currency
            <select value={draft.currency} onChange={(e) => set({ currency: e.target.value as MonthlyDraft["currency"] })}><option value="NGN">₦ naira</option><option value="USD">$ dollars</option><option value="GBP">£ pounds</option></select>
          </label>
          <PayKind now="monthly" />
        </>
      )}
      {name === "lines" && (
        <>
          <div className="paper line-list">
                {draft.lines.map((l, i) => (
                  <fieldset key={l.id}>
                    <legend className="hidden">Line {i + 1}</legend>
                    <div className="pair one-line">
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
          <p className="small">“Printed only” is for lines not counted in your total, such as your employer’s share of a pension.</p>
        </>
      )}
      {name === "totals" && (
        <>
          {have !== "bank" && <div className="pair">{amount("totalLast", "Take-home printed last month")}{have === "both" && amount("totalNow", "Take-home printed this month")}</div>}
          {have === "bank" && amount("bankLast", "Reached your bank last month")}
          <div className="giant">{amount("bankNow", "Reached your bank this month")}</div>
        </>
      )}
    </Wizard>
  );
}
