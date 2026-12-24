"use client";
import { useEffect, useState } from "react";
import { exampleB, exampleC } from "../engine/examples.ts";
import type { HourlyResult } from "../engine/hourly/find.ts";
import type { HourlyInput } from "../engine/hourly/types.ts";
import { formatMoney } from "../engine/money.ts";
import { Answer } from "./Answer.tsx";
import { hourlyStore, runHourly } from "./engine.ts";
import { Masthead } from "./Masthead.tsx";
import { Notice } from "./Notice.tsx";
import { Suspects, useSteps } from "./Suspects.tsx";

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
    const input = example ?? hourlyStore.load();
    if (!input) { setState({ step: "empty" }); return; }
    runHourly(input).then(
      (result) => live && setState({ step: "ready", input, result, example: example !== null }),
      (error: Error) => live && setState({ step: "error", message: error.message }),
    );
    return () => { live = false; };
  }, []);

  if (state.step === "loading") return <Notice title="Checking your pay" text="This happens on your device." />;
  if (state.step === "empty") return <Notice title="Nothing to check yet" text="Add your pay rules, your shifts and what you were paid." link="/check" />;
  if (state.step === "error") return <Notice title="That didn’t work" text={state.message} link="/check" />;
  return showAnswer ? <Answer {...state} /> : <Search {...state} onDone={() => { setShowAnswer(true); window.scrollTo(0, 0); }} />;
}

const WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"];

function Search({ input, result, example, onDone }: { input: HourlyInput; result: HourlyResult; example: boolean; onDone: () => void }) {
  const { tested } = result;
  const [run, setRun] = useState(0);
  const step = useSteps(tested.length, 4500, run);
  const money = (m: number) => formatMoney(m, input.rules.currency);
  const done = step >= tested.length;

  const fits = tested.filter((t) => t.fits).length;
  const status = result.status === "correct" ? "Your pay matches your hours."
    : !done ? `Testing ${Math.min(step + 1, tested.length)} of ${tested.length} kinds of mistake`
      : `${result.versionsTested} versions tested. ${WORDS[fits] ?? fits} kind${fits < 2 ? "" : "s"} of mistake fit${fits < 2 ? "s" : ""} to the cent.`;

  return (
    <main className="hunting">
      <Masthead />
      <h1>Which mistake gives exactly <span className="marked">{money(input.paid)}</span>?</h1>
      <Suspects tested={tested} step={step} money={money} title={example ? "Example: if this went wrong" : "If this went wrong"} />
      <div className="foot">
        <p className="status" role="status">{status}</p>
        <button type="button" className="main" onClick={onDone}>{fits || result.status === "correct" ? "Show me the answer" : "Show me what that means"}</button>
        <button type="button" className="plain" onClick={() => setRun((r) => r + 1)}>Watch the search again</button>
      </div>
    </main>
  );
}
