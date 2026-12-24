"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { exampleB, exampleC } from "../engine/examples.ts";
import type { HourlyResult } from "../engine/hourly/find.ts";
import type { HourlyInput } from "../engine/hourly/types.ts";
import { formatMoney } from "../engine/money.ts";
import { Answer } from "./Answer.tsx";
import { loadInput, runHourly } from "./engine.ts";
import { Logo } from "./Logo.tsx";

type State =
  | { step: "loading" }
  | { step: "empty" }
  | { step: "error"; message: string }
  | { step: "ready"; input: HourlyInput; result: HourlyResult; example: boolean };

/** Screens 2 and 3: the search, then the answer. */
export function Find() {
  const [state, setState] = useState<State>({ step: "loading" });
  const [showAnswer, setShowAnswer] = useState(false);

  useEffect(() => {
    let live = true;
    const name = new URLSearchParams(window.location.search).get("example");
    const example = name === "b" ? exampleB : name === "c" ? exampleC : null;
    const input = example ?? loadInput();
    if (!input) { setState({ step: "empty" }); return; }
    runHourly(input).then(
      (result) => live && setState({ step: "ready", input, result, example: example !== null }),
      (error: Error) => live && setState({ step: "error", message: error.message }),
    );
    return () => { live = false; };
  }, []);

  if (state.step === "loading") return <Notice title="Checking your pay" text="This happens on your device." />;
  if (state.step === "empty") return <Notice title="Nothing to check yet" text="Add your pay rules, your shifts and what you were paid." link />;
  if (state.step === "error") return <Notice title="That didn’t work" text={state.message} link />;
  return showAnswer ? <Answer {...state} /> : <Search {...state} onDone={() => { setShowAnswer(true); window.scrollTo(0, 0); }} />;
}

function Notice({ title, text, link }: { title: string; text: string; link?: boolean }) {
  return (
    <main className="page">
      <div className="top"><Logo /><h1>{title}</h1><p role="status">{text}</p></div>
      {link && <div className="actions"><Link href="/check" className="main">Check my own pay</Link></div>}
    </main>
  );
}

const WORDS = ["None", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"];

function Search({ input, result, example, onDone }: { input: HourlyInput; result: HourlyResult; example: boolean; onDone: () => void }) {
  const { tested } = result;
  const [step, setStep] = useState(0);
  const [run, setRun] = useState(0);
  const money = (m: number) => formatMoney(m, input.rules.currency);
  const done = step >= tested.length;

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setStep(tested.length); return; }
    setStep(0);
    const timer = setInterval(() => setStep((s) => { if (s >= tested.length) clearInterval(timer); return s + 1; }), Math.min(650, 4500 / Math.max(1, tested.length)));
    return () => clearInterval(timer);
  }, [run, tested.length]);

  const fits = tested.filter((t) => t.fits).length;
  const status = result.status === "correct" ? "Your pay matches your hours."
    : !done ? `Testing ${Math.min(step + 1, tested.length)} of ${tested.length} kinds of mistake`
      : `${result.versionsTested} versions tested. ${WORDS[fits] ?? fits} kind${fits === 1 ? "" : "s"} of mistake fit${fits === 1 ? "s" : ""} to the cent.`;

  return (
    <main className="page search">
      <div className="top"><Logo /><h1>Which mistake gives exactly {money(input.paid)}?</h1></div>
      <section className="paper">
        <div className="between small"><strong>{example ? "Example: if this went wrong" : "If this went wrong"}</strong><span>Closest pay</span></div>
        <ul className="tests">
          {tested.map((t, i) => (
            <li key={t.kind} className={i >= step ? "" : t.fits ? "fits" : "out"}>
              <span>{t.name}</span><span>{money(t.amount)}</span>
              <svg viewBox="0 0 310 54" preserveAspectRatio="none" aria-hidden="true"><path d="M2 32C60 24 120 33 176 26S270 22 308 27" pathLength={1} fill="none" stroke="var(--red)" strokeWidth="3.2" strokeLinecap="round" /></svg>
              {i < step && <span className="hidden">{t.fits ? "Fits" : "Ruled out"}</span>}
            </li>
          ))}
        </ul>
      </section>
      <div className="actions" style={{ marginTop: "auto" }}>
        <p className="status" role="status">{status}</p>
        <button type="button" className="main" onClick={onDone}>{fits || result.status === "correct" ? "Show me the answer" : "Show me what that means"}</button>
        <button type="button" className="plain" onClick={() => setRun((r) => r + 1)}>Watch the search again</button>
      </div>
    </main>
  );
}
