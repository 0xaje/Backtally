"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { HourlyResult } from "../engine/hourly/find.ts";
import { sayExplanation } from "../engine/hourly/message.ts";
import { hoursAndMinutes, MISTAKES, shiftName } from "../engine/hourly/mistakes.ts";
import type { MistakeKind } from "../engine/hourly/types.ts";
import { formatMoney } from "../engine/money.ts";
import { createChallenge, submitAnswer, type Challenge, type Reveal } from "./backend.ts";
import { runHourly } from "./engine.ts";
import { Logo } from "./Logo.tsx";

const CHOICES = [
  ["random", "Surprise me (fully sealed)"],
  ["missing-shift", MISTAKES["missing-shift"].name],
  ["no-evening-extra", MISTAKES["no-evening-extra"].name],
  ["extra-break", MISTAKES["extra-break"].name],
  ["old-rate", MISTAKES["old-rate"].name],
  ["rounded-down", MISTAKES["rounded-down"].name],
  ["minutes-as-decimals", MISTAKES["minutes-as-decimals"].name],
  ["unknown", "Something it has never seen"],
] as const;

type Stage =
  | { at: "pick" }
  | { at: "sealed"; challenge: Challenge }
  | { at: "opened"; challenge: Challenge; result: HourlyResult; reveal: Reveal };

const VERDICT: Record<Reveal["outcome"], string> = {
  right: "It found your mistake", "rightly-unsure": "It didn’t guess", unsure: "It wasn’t sure", wrong: "You fooled it",
};

/** Only one kind of mistake that fits exactly counts as an answer. Anything else is "I don’t know". */
const answerFrom = (r: HourlyResult): MistakeKind | "unsure" =>
  r.status === "explained" && r.explanations[0]?.kinds.length === 1 ? r.explanations[0].kinds[0]! : "unsure";

export function Fool() {
  const [picked, setPicked] = useState<string>("random");
  const [stage, setStage] = useState<Stage>({ at: "pick" });
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    window.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, [stage.at]);

  const attempt = async (work: () => Promise<Stage>) => {
    if (busy) return;
    setBusy(true); setProblem("");
    try { setStage(await work()); } catch (e) { setProblem((e as Error).message); } finally { setBusy(false); }
  };
  const hide = () => attempt(async () => ({ at: "sealed", challenge: await createChallenge(picked) }));
  const answer = (challenge: Challenge) => attempt(async () => {
    const result = await runHourly(challenge.input);
    return { at: "opened", challenge, result, reveal: await submitAnswer(challenge.id, answerFrom(result)) };
  });
  const again = () => { setProblem(""); setStage({ at: "pick" }); };
  const alert = problem && <p className="problems" role="alert">{problem}</p>;

  if (stage.at === "pick") {
    return (
      <main className="page">
        <div className="top"><Logo /><h1 ref={heading} tabIndex={-1}>Try to fool it</h1><p>Hide one mistake in a made-up payslip. Backtally sees only the final pay.</p></div>
        {alert}
        <fieldset className="paper choices">
          <legend className="hidden">Choose a mistake to hide</legend>
          {CHOICES.map(([id, name]) => (
            <label key={id}><input type="radio" name="mistake" checked={picked === id} onChange={() => setPicked(id)} /><span className={picked === id ? "marked" : undefined}>{name}</span></label>
          ))}
        </fieldset>
        <div className="actions">
          <button type="button" className="main" aria-disabled={busy} onClick={hide}>{busy ? "Sealing it…" : "Hide this mistake"}</button>
          <p className="small">{picked === "random" ? "The database picks the mistake. Nobody sees it until Backtally has answered, not even you." : "You know this one, and so does this browser tab. Backtally’s finder is only given the payslip. For a full seal, choose “Surprise me”."}</p>
        </div>
      </main>
    );
  }

  const { challenge } = stage;
  const { input } = challenge;
  const money = (m: number) => formatMoney(m, input.rules.currency);

  if (stage.at === "sealed") {
    return (
      <main className="page">
        <div className="top"><Logo /><h1 ref={heading} tabIndex={-1}>{challenge.sealed ? "The secret is sealed" : "Your secret is sealed"}</h1><p>This is all Backtally can see. It gets one answer.</p></div>
        <section className="paper" aria-label="What Backtally can see">
          <strong className="small">Example payslip</strong>
          <dl className="rows">
            <div><dt>Hourly rate</dt><dd>{money(input.rules.rate)}</dd></div>
            <div><dt>Evening extra, an hour</dt><dd>{money(input.rules.evening!.extraPerHour)}</dd></div>
          </dl>
          <div className="between"><strong>Pay received</strong><span className="big-money" style={{ color: "inherit", fontSize: 38 }}>{money(input.paid)}</span></div>
          <details>
            <summary>See the {input.shifts.length} shifts and rules</summary>
            <ul className="shifts">{input.shifts.map((s) => <li key={s.id}>{shiftName(s)}: {hoursAndMinutes(s.end - s.start - s.breakMinutes)}{s.breakMinutes ? ` after a ${s.breakMinutes}-minute break` : ""}</li>)}</ul>
            <p>The old rate was {money(input.rules.previousRate!)}. Evening hours start at 20:00. Overtime is time and a half after 40 hours a week.</p>
          </details>
        </section>
        <figure className="envelope">
          <svg viewBox="0 0 342 196" aria-hidden="true"><rect x="1" y="1" width="340" height="194" fill="#DDB06B" stroke="#A87A35" strokeWidth="2" /><path d="M1 1 171 112 341 1" fill="#E6BF80" stroke="#A87A35" strokeWidth="2" strokeLinejoin="round" /><circle cx="171" cy="106" r="27" fill="#C4291C" /><path d="M161 97l-1 18M168 96v19M175 97v18M182 96l1 19M156 113l30-14" stroke="#FFFEF7" strokeWidth="2.6" strokeLinecap="round" /></svg>
          <figcaption>{challenge.sealed ? "The database’s secret is in here" : "Your mistake is in here"}</figcaption>
        </figure>
        {alert}
        <div className="actions"><button type="button" className="main" aria-disabled={busy} onClick={() => answer(challenge)}>{busy ? "Working it out…" : "Let Backtally answer"}</button></div>
      </main>
    );
  }

  const { result, reveal } = stage;
  const fits = result.explanations;
  const said = answerFrom(result) === "unsure" ? "I don’t know" : sayExplanation(fits[0]!, input);
  const gap = money(Math.abs(result.shortfall));
  return (
    <main className="page">
      <div className="top"><Logo /><h1 ref={heading} tabIndex={-1}>{reveal.outcome === "right" && challenge.sealed ? "It found the mistake" : VERDICT[reveal.outcome]}</h1></div>
      <section className="paper">
        <div><p>Backtally said</p><p className="says"><span className={said === "I don’t know" ? undefined : "marked"}>{said}</span></p></div>
        <div className="ruled"><p>{challenge.sealed ? "The database had hidden" : "You had hidden"}</p><p className="says">{reveal.detail}</p></div>
      </section>
      <p className="aside">{explain()}</p>
      {result.correct.total !== reveal.shouldPay && <p className="problems" role="alert">The database and the app disagree on the correct pay: {money(reveal.shouldPay)} and {money(result.correct.total)}. That is our bug, not yours.</p>}
      <div className="actions">
        <button type="button" className="main" onClick={again}>Hide another mistake</button>
        <Link href="/accuracy" className="second">See how often it’s right</Link>
        <Link href="/check" className="plain">Check my own pay</Link>
      </div>
    </main>
  );

  function explain() {
    if (reveal.outcome === "right") return `Of ${result.versionsTested} versions tested, only this kind of mistake gives ${money(input.paid)}.`;
    if (reveal.outcome === "rightly-unsure") return `The pay is short by ${gap}, and no single mistake it knows gives that total. So it doesn’t guess. It tells you what to ask payroll.`;
    if (reveal.outcome === "unsure") return fits.length > 1 && result.status === "several" ? `More than one mistake gives ${money(input.paid)}: ${fits.map((e) => e.kinds.map((k) => MISTAKES[k].name.toLowerCase()).join(" and ")).join("; ")}. On a real payslip it would ask you a question to tell them apart.` : "It couldn’t settle on one mistake, so it said so instead of guessing.";
    return "It gave a confident answer and it was wrong. The result is recorded, and it counts against us.";
  }
}
