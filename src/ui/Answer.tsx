"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { answerQuestion, nextQuestion, type Explanation, type HourlyResult } from "../engine/hourly/find.ts";
import { payrollMessage, proofRows, sayExplanation } from "../engine/hourly/message.ts";
import { MISTAKES } from "../engine/hourly/mistakes.ts";
import type { HourlyInput, MistakeKind } from "../engine/hourly/types.ts";
import { shiftEnd } from "../engine/hourly/pay.ts";
import { formatMoney } from "../engine/money.ts";
import { CopyMessage } from "./CopyMessage.tsx";
import { Feedback } from "./Feedback.tsx";
import { Masthead } from "./Masthead.tsx";
import { Swap } from "./Swap.tsx";

interface Props { input: HourlyInput; result: HourlyResult; example: boolean }

/** Screens 3, 4c and 6: what we found, or an honest "I don't know". */
export function Answer({ input, result, example }: Props) {
  const [answers, setAnswers] = useState<{ kind: MistakeKind; yes: boolean }[]>([]);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, [answers.length]);

  const left = answers.reduce((list, a) => answerQuestion(list, a.kind, a.yes), result.explanations);
  const question = result.status === "several" ? nextQuestion(left) : null;
  const found = (result.status === "explained" || result.status === "several") && left.length === 1 ? left[0]! : null;
  const money = (m: number) => formatMoney(m, input.rules.currency);
  const gap = result.shortfall;
  const owed = gap > 0 ? `You are owed ${money(gap)}` : `You were paid ${money(-gap)} too much`;

  const best = found ?? (result.status === "possible" && left.length === 1 ? left[0]! : null);

  let title: string;
  if (result.status === "correct") title = "Your pay is right";
  else if (found) title = sayExplanation(found, input);
  else if (question) title = `${left.length === 2 ? "Two" : left.length} mistakes fit`;
  else if (result.status === "possible") title = left.length === 1 ? "This might be why" : "These might be why";
  else title = "I can’t explain this one";

  const unsure = result.status === "unexplained";
  return (
    <main className="answer">
      <header className="hero">
        <Masthead />
        <h1 ref={heading} tabIndex={-1} className={title.length > 60 ? "long" : undefined}>{title}</h1>
        {found && <Swap key={found.kinds.join()} {...bigChange(input, result, found)} />}
        {result.status === "correct" && <Swap mistake={false} from={{ label: "Your hours and rates give", value: money(result.correct.total) }} to={{ label: "You were paid", value: money(input.paid) }} />}
        {unsure && <Swap mistake={false} from={{ label: "Pay should be", value: money(result.correct.total) }} to={{ label: "Pay received", value: money(input.paid) }} />}
        <div className="say">
          {found && <p className="owed"><span className="marked">{owed}.</span></p>}
          {(found || unsure) && <a href="#message" className="main">{found && gap > 0 ? "Get the words to ask for it" : "Get the words to ask payroll"}</a>}
          {result.status === "correct" && <p>Nothing is missing. You were paid exactly what your numbers give.</p>}
          {found && result.status === "several" && <p>Your answer points here, but another mistake gives the same amount. Ask payroll to confirm.</p>}
          {found && found.versions.length > 1 && <p>It could be any of {found.versions.length} shifts. They give the same amount, so the payslip has to show which one.</p>}
          {question && <p>{left.length === 2 ? "Both" : "They all"} give exactly {money(input.paid)}, so Backtally won’t pick one for you.</p>}
          {result.status === "possible" && <p>No single mistake gives {money(input.paid)}. {left.length === 1 ? "This does, but it is" : "These do, but they are"} only a possibility. It could be chance.</p>}
          {unsure && <p>{gap > 0 ? `You are short by ${money(gap)}` : `You were paid ${money(-gap)} extra`}, and nothing Backtally knows gives that amount. Here is what to ask.</p>}
          {found && result.timesUnsure && <p>You weren’t sure of some times. Check those first.</p>}
        </div>
        {(question || result.status === "possible") && (
          <>
            <ul className="fits-list" aria-label="What fits">{left.slice(0, 5).map((e) => <li key={sayExplanation(e, input) + e.kinds.join()}>{sayExplanation(e, input)}</li>)}</ul>
            {left.length > 5 && <p>And {left.length - 5} more. That is too many to be useful, so ask payroll for their hours.</p>}
          </>
        )}
      </header>

      {(found || unsure || result.status === "possible" || !example) && !question && (
        <div className="columns">
          <div className="stack">
            {result.status !== "correct" && <CopyMessage text={payrollMessage(input, result, best ?? undefined)} label={found ? "Copy message for payroll" : "Copy question for payroll"} />}
            {!example && result.status === "correct" && <Feedback kind="correct" name="Pay is right" />}
            {!example && best && <Feedback key={best.kinds.join()} kind={best.kinds.length === 1 ? best.kinds[0]! : "two-mistakes"} name={best.kinds.length === 1 ? MISTAKES[best.kinds[0]!].name : "Two mistakes together"} />}
          </div>
          {found && <Proof input={input} result={result} found={found} example={example} />}
          {(unsure || result.status === "possible") && <Gap input={input} result={result} example={example} />}
        </div>
      )}

      <div className="lower">
        {question ? (
          <>
            <h2>{question.question}</h2>
            <p className="wide">Your payslip can help tell them apart.</p>
            <button type="button" className="main" onClick={() => setAnswers([...answers, { kind: question.kind, yes: true }])}>Yes</button>
            <button type="button" className="second" onClick={() => setAnswers([...answers, { kind: question.kind, yes: false }])}>No</button>
          </>
        ) : (
          <>
            {answers.length > 0 && <button type="button" className="second" onClick={() => setAnswers([])}>Change my answer</button>}
            <Link href={example ? "/check?from=example" : "/check"} className="second">{example ? "Change a number and try again" : "Change my numbers"}</Link>
            {example && <Link href="/check" className="second">Check my own pay</Link>}
            {result.status !== "correct" && <Link href="/group" className="second">Did this happen to others?</Link>}
            <Link href="/" className="plain">Back to the start</Link>
          </>
        )}
      </div>
    </main>
  );
}

/** The one pair of numbers that shows the mistake best. Every value comes from the person's own shifts and rules. */
export function bigChange(input: HourlyInput, result: HourlyResult, found: Explanation) {
  const money = (m: number) => formatMoney(m, input.rules.currency);
  const [kind] = found.kinds;
  if (found.kinds.length === 1 && !found.timeChange) {
    if (kind === "minutes-as-decimals") {
      const ids = found.versions[0]!.shiftIds;
      const worked = input.shifts.filter((s) => ids.length === 0 || ids.includes(s.id)).map((s) => shiftEnd(s) - s.start - s.breakMinutes).find((m) => m % 60 !== 0);
      if (worked) {
        const hours = Math.floor(worked / 60), minutes = String(worked % 60).padStart(2, "0");
        return { from: { label: "Hours and minutes you worked", value: `${hours}:${minutes}` }, to: { label: "What payroll typed", value: `${hours}.${minutes}` } };
      }
    }
    if (kind === "old-rate" && input.rules.previousRate) return { from: { label: "Your pay per hour", value: money(input.rules.rate) }, to: { label: "The old rate they used", value: money(input.rules.previousRate) } };
    if (kind === "missing-shift") return { from: { label: "Shifts you worked", value: String(input.shifts.length) }, to: { label: "Shifts you were paid for", value: String(input.shifts.length - 1) } };
  }
  const line = proofRows(result.correct, found.lines).filter((r) => r.should !== r.paid).sort((a, b) => Math.abs(b.should - b.paid) - Math.abs(a.should - a.paid))[0];
  if (!line) return { from: { label: "Pay should be", value: money(result.correct.total) }, to: { label: "Pay received", value: money(input.paid) } };
  return { from: { label: `${line.name} should be`, value: money(line.should) }, to: { label: "With this mistake", value: money(line.paid) } };
}

function Gap({ input, result, example }: Props) {
  const money = (m: number) => formatMoney(m, input.rules.currency);
  return (
    <section className="paper" aria-label="The gap">
      {example && <strong className="small">Example</strong>}
      <dl className="rows">
        <div><dt>Pay should be</dt><dd>{money(result.correct.total)}</dd></div>
        <div><dt>Pay received</dt><dd>{money(input.paid)}</dd></div>
        {result.status === "unexplained" && <div><dt>Explained</dt><dd>{money(0)}</dd></div>}
        <div className="sum"><dt>{result.status === "unexplained" ? "Not explained" : "The gap"}</dt><dd style={{ color: "var(--red)" }}>{money(Math.abs(result.shortfall))}</dd></div>
      </dl>
    </section>
  );
}

function Proof({ input, result, found, example }: Props & { found: Explanation }) {
  const money = (m: number) => formatMoney(m, input.rules.currency);
  const rows = proofRows(result.correct, found.lines);
  return (
    <section className="paper" aria-label="The proof">
      <strong className="small">{example ? "Example: the proof" : "The proof"}</strong>
      {found.kinds[0] === "minutes-as-decimals" && <DecimalBars input={input} shiftIds={found.versions[0]!.shiftIds} />}
      <table className="compare">
        <thead><tr><th scope="col">Line</th><th scope="col">Should be</th><th scope="col">With mistake</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.name}><th scope="row">{r.name}</th><td>{money(r.should)}</td><td>{r.should === r.paid ? money(r.paid) : <span className="marked"><strong>{money(r.paid)}</strong></span>}</td></tr>
          ))}
        </tbody>
        <tfoot><tr><th scope="row">Total</th><td>{money(result.correct.total)}</td><td>{money(found.lines.total)}</td></tr></tfoot>
      </table>
      <dl className="rows">
        <div><dt>Explained</dt><dd><strong className="marked">{money(Math.abs(result.shortfall))}</strong></dd></div>
        <div className="sum"><dt>Not explained</dt><dd>{money(Math.abs(found.lines.total - input.paid))}</dd></div>
      </dl>
      <details>
        <summary>How do we know?</summary>
        <div>
          <p>Backtally worked out your pay {result.versionsTested} different ways, each with one mistake in it. Only “{MISTAKES[found.kinds[0]!].name.toLowerCase()}” {result.status === "several" ? "fits both the amount and your answer" : `gives ${money(input.paid)}`}.</p>
          <p>It only knows the mistakes it tests for. Payroll can confirm the real cause.</p>
        </div>
      </details>
    </section>
  );
}

function DecimalBars({ input, shiftIds }: { input: HourlyInput; shiftIds: string[] }) {
  const affected = input.shifts.filter((s) => shiftIds.length === 0 || shiftIds.includes(s.id));
  const minutes = affected.map((s) => (shiftEnd(s) - s.start - s.breakMinutes) % 60).find((m) => m !== 0);
  if (!minutes) return null;
  const right = Math.round((minutes / 60) * 100), wrong = minutes;
  return (
    <>
      <p>{minutes} minutes is {(right / 100).toFixed(2)} of an hour. Payroll counted {(wrong / 100).toFixed(2)}.</p>
      <div><div className="between"><span>You worked</span><strong>{(right / 100).toFixed(2)} of an hour</strong></div><div className="bar" aria-hidden="true"><i style={{ width: `${right}%` }} /></div></div>
      <div><div className="between"><span>You were paid for</span><strong>{(wrong / 100).toFixed(2)} of an hour</strong></div><div className="bar" aria-hidden="true"><i style={{ width: `${wrong}%` }} /><i style={{ width: `${right - wrong}%` }} /></div></div>
    </>
  );
}
