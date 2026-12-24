"use client";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { HourlyResult } from "../engine/hourly/find.ts";
import { sayExplanation } from "../engine/hourly/message.ts";
import { hoursAndMinutes, MISTAKES, shiftName } from "../engine/hourly/mistakes.ts";
import type { MistakeKind } from "../engine/hourly/types.ts";
import { formatMoney } from "../engine/money.ts";
import { createChallenge, submitAnswer, type Challenge, type Reveal } from "./backend.ts";
import { runHourly } from "./engine.ts";
import { Masthead } from "./Masthead.tsx";
import { Suspects, useSteps } from "./Suspects.tsx";
import "./game.css";

const word = (text: string, size: number) => <text x="40" y={40 + size * 0.36} textAnchor="middle" fontSize={size} fill="currentColor" stroke="none">{text}</text>;
const CARDS: [id: string, name: string, picture: ReactNode][] = [
  ["random", "Surprise me (fully sealed)", word("?", 70)],
  ["missing-shift", MISTAKES["missing-shift"].name, <><path d="M12 14v52M28 14v52M68 14v52" /><path d="M48 14v52" stroke="var(--red)" strokeDasharray="2 11" /></>],
  ["no-evening-extra", MISTAKES["no-evening-extra"].name, <path key="m" d="M52 12a29 29 0 1 0 16 40A24 24 0 0 1 52 12Z" />],
  ["extra-break", MISTAKES["extra-break"].name, <path key="c" d="M14 32h42v20a16 16 0 0 1-16 16H30a16 16 0 0 1-16-16ZM56 38h6a8 8 0 0 1 0 16h-7M26 10q-6 6 0 12M42 10q-6 6 0 12" />],
  ["old-rate", MISTAKES["old-rate"].name, <>{word("$", 58)}<path d="M12 60 68 20" stroke="var(--red)" /></>],
  ["rounded-down", MISTAKES["rounded-down"].name, <><circle cx="40" cy="40" r="29" /><path d="M40 22v18l12 9" /><path d="M40 11a29 29 0 0 0-29 29" stroke="var(--red)" strokeDasharray="2 10" /></>],
  ["minutes-as-decimals", MISTAKES["minutes-as-decimals"].name, word("7.45", 36)],
  ["unknown", "Something it has never seen", <path key="s" d="M12 50C20 8 34 8 32 40s12 28 16-2S66 22 66 40 48 70 30 62" />],
];

type Stage =
  | { at: "pick" }
  | { at: "sealed"; challenge: Challenge }
  | { at: "hunt" | "opened"; challenge: Challenge; result: HourlyResult; reveal: Reveal };

const VERDICT: Record<Reveal["outcome"], string> = {
  right: "It found your mistake", "rightly-unsure": "It didn’t guess", unsure: "It wasn’t sure", wrong: "You fooled it",
};

/** Only one kind of mistake that fits exactly counts as an answer. Anything else is "I don’t know". */
const answerFrom = (r: HourlyResult): MistakeKind | "unsure" =>
  r.status === "explained" && r.explanations[0]?.kinds.length === 1 ? r.explanations[0].kinds[0]! : "unsure";

export function Fool() {
  const [picked, setPicked] = useState<string>("random");
  const [stage, setStage] = useState<Stage>({ at: "pick" });
  const [score, setScore] = useState({ found: 0, unsure: 0, fooled: 0 });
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
    return { at: "hunt", challenge, result, reveal: await submitAnswer(challenge.id, answerFrom(result)) };
  });
  const again = () => { setProblem(""); setStage({ at: "pick" }); };
  const alert = problem && <p className="problems" role="alert">{problem}</p>;
  const played = score.found + score.unsure + score.fooled > 0;
  const board = played && (
    <dl className="score" aria-label="Your rounds so far">
      <div><dt>It found it</dt><dd>{score.found}</dd></div><div><dt>It didn’t pick one</dt><dd>{score.unsure}</dd></div><div><dt>You fooled it</dt><dd>{score.fooled}</dd></div>
    </dl>
  );

  if (stage.at === "pick") {
    return (
      <main className="game">
        <Masthead />
        <div className="intro">
          <div><h1 ref={heading} tabIndex={-1}>Try to fool it</h1><p>Pick a mistake. We’ll hide it in a made-up payslip. Backtally sees only the final pay.</p></div>
          {board}
        </div>
        {alert}
        <fieldset className="hand">
          <legend className="hidden">Choose a mistake to hide</legend>
          {CARDS.map(([id, name, picture]) => (
            <label key={id} className="card"><input type="radio" name="mistake" checked={picked === id} onChange={() => setPicked(id)} /><Picture>{picture}</Picture><span>{name}</span></label>
          ))}
        </fieldset>
        <div className="play">
          <button type="button" className="main" aria-disabled={busy} onClick={hide}>{busy ? "Sealing it…" : "Hide this mistake"}</button>
          <p>{picked === "random" ? "The database picks the mistake. Nobody sees it until Backtally has answered, not even you." : "You know this one, and so does this browser tab. Backtally’s finder is only given the payslip. For a full seal, choose “Surprise me”."}</p>
        </div>
      </main>
    );
  }

  const { challenge } = stage;
  const { input } = challenge;
  const money = (m: number) => formatMoney(m, input.rules.currency);

  if (stage.at === "sealed") {
    return (
      <main className="game">
        <Masthead />
        <div className="intro"><div><h1 ref={heading} tabIndex={-1}>{challenge.sealed ? "The secret is sealed" : "Your secret is sealed"}</h1><p>This payslip is all Backtally can see. It gets one answer.</p></div></div>
        <div className="table">
          <section className="paper dealt" aria-label="What Backtally can see">
            <strong className="small">Example payslip</strong>
            <dl className="rows">
              <div><dt>Hourly rate</dt><dd>{money(input.rules.rate)}</dd></div>
              <div><dt>Evening extra, an hour</dt><dd>{money(input.rules.evening!.extraPerHour)}</dd></div>
            </dl>
            <div className="between"><strong>Pay received</strong><span className="got">{money(input.paid)}</span></div>
            <details>
              <summary>See the {input.shifts.length} shifts and rules</summary>
              <ul className="shifts">{input.shifts.map((s) => <li key={s.id}>{shiftName(s)}: {hoursAndMinutes(s.end - s.start - s.breakMinutes)}{s.breakMinutes ? ` after a ${s.breakMinutes}-minute break` : ""}</li>)}</ul>
              <p>The old rate was {money(input.rules.previousRate!)}. Evening hours start at 20:00. Overtime is time and a half after 40 hours a week.</p>
            </details>
          </section>
          <figure className="envelope">
            <svg viewBox="0 -90 342 290" aria-hidden="true">
              <rect x="1" y="1" width="340" height="194" fill="#a87a35" />
              <g className="secret"><rect x="56" y="-70" width="230" height="180" rx="10" fill="var(--paper)" stroke="var(--ink)" strokeWidth="4" /><text x="171" y="46" textAnchor="middle" fontSize="92" fill="var(--ink)">?</text></g>
              <path d="M1 1 171 118 341 1V195H1Z" fill="#DDB06B" stroke="#A87A35" strokeWidth="2" strokeLinejoin="round" />
              <path className="flap" d="M1 1 171 118 341 1Z" fill="#E6BF80" stroke="#A87A35" strokeWidth="2" strokeLinejoin="round" />
              <g className="wax"><circle cx="171" cy="106" r="29" fill="#C4291C" /><path d="M161 97l-1 18M168 96v19M175 97v18M182 96l1 19M156 113l30-14" stroke="#FFFEF7" strokeWidth="2.6" strokeLinecap="round" /></g>
            </svg>
            <figcaption>{challenge.sealed ? "The database’s secret is in here" : "Your mistake is in here"}</figcaption>
          </figure>
        </div>
        {alert}
        <div className="play"><button type="button" className="main" aria-disabled={busy} onClick={() => answer(challenge)}>{busy ? "Working it out…" : "Let Backtally answer"}</button></div>
      </main>
    );
  }

  const { result, reveal } = stage;
  if (stage.at === "hunt") {
    const finish = () => {
      setScore((s) => reveal.outcome === "right" ? { ...s, found: s.found + 1 } : reveal.outcome === "wrong" ? { ...s, fooled: s.fooled + 1 } : { ...s, unsure: s.unsure + 1 });
      setStage({ ...stage, at: "opened" });
    };
    return (
      <main className="game">
        <Masthead />
        <div className="intro"><h1 ref={heading} tabIndex={-1}>Which one gives {money(input.paid)}?</h1></div>
        <Hunt result={result} money={money} onDone={finish} />
      </main>
    );
  }

  const fits = result.explanations;
  const unsure = answerFrom(result) === "unsure";
  const said = unsure ? "I don’t know" : sayExplanation(fits[0]!, input);
  const gap = money(Math.abs(result.shortfall));
  return (
    <main className={`game ${reveal.outcome}`}>
      <Masthead />
      <div className="intro">
        <div><h1 ref={heading} tabIndex={-1}>{reveal.outcome === "right" && challenge.sealed ? "It found the mistake" : VERDICT[reveal.outcome]}</h1><p>{explain()}</p></div>
        {board}
      </div>
      <div className="table reveal">
        <section className="told"><h2>Backtally said</h2><Picture>{pictureOf(unsure ? "random" : answerFrom(result))}</Picture><p>{said}</p></section>
        <section className="told hid"><h2>{challenge.sealed ? "The database had hidden" : "You had hidden"}</h2><Picture>{pictureOf(reveal.hidden)}</Picture><p>{reveal.detail}</p></section>
      </div>
      {result.correct.total !== reveal.shouldPay && <p className="problems" role="alert">The database and the app disagree on the correct pay: {money(reveal.shouldPay)} and {money(result.correct.total)}. That is our bug, not yours.</p>}
      <div className="play">
        <button type="button" className="main" onClick={again}>Hide another mistake</button>
        <Link href="/check" className="second">Check my own pay</Link>
        <Link href="/accuracy" className="plain">See how often it’s right</Link>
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

const pictureOf = (id: string) => (CARDS.find(([card]) => card === id) ?? CARDS[7]!)[2];
const Picture = ({ children }: { children: ReactNode }) => <svg className="picture" viewBox="0 0 80 80" fill="none" stroke="currentColor" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>;

function Hunt({ result, money, onDone }: { result: HourlyResult; money: (m: number) => string; onDone: () => void }) {
  const step = useSteps(result.tested.length, 3000);
  const done = step >= result.tested.length;
  const next = useRef(onDone);
  useEffect(() => { next.current = onDone; });
  useEffect(() => {
    if (!done) return;
    const wait = setTimeout(() => next.current(), 1100);
    return () => clearTimeout(wait);
  }, [done]);
  return <><Suspects tested={result.tested} step={step} money={money} title="If this went wrong" /><p className="status" role="status">{done ? "Opening the envelope…" : "Crossing out every mistake that doesn’t fit"}</p></>;
}
