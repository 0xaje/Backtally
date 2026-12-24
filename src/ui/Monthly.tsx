"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { exampleA } from "../engine/examples.ts";
import { formatMoney } from "../engine/money.ts";
import { describeChanges, type LineChange, type MonthlyInput, type MonthlyResult, type SlipCheck } from "../engine/monthly/compare.ts";
import { CopyMessage } from "./CopyMessage.tsx";
import { monthlyStore, runMonthly } from "./engine.ts";
import { Feedback } from "./Feedback.tsx";
import { Masthead } from "./Masthead.tsx";
import { Notice } from "./Notice.tsx";
import { Swap } from "./Swap.tsx";

type State = { step: "loading" } | { step: "empty" } | { step: "error"; message: string } | { step: "ready"; input: MonthlyInput; result: MonthlyResult; example: boolean };

const LABEL = { checked: "Checked against both payslips", estimate: "Estimate", "not-enough": "Not enough to explain" } as const;

/** Screen 7: what ended, started or changed, and what is left over. */
export function Monthly() {
  const [state, setState] = useState<State>({ step: "loading" });
  useEffect(() => {
    let live = true;
    const example = new URLSearchParams(window.location.search).get("example") === "a";
    const input = example ? exampleA : monthlyStore.load();
    if (!input) { setState({ step: "empty" }); return; }
    runMonthly(input).then(
      (result) => live && setState({ step: "ready", input, result, example }),
      (error: Error) => live && setState({ step: "error", message: error.message }),
    );
    return () => { live = false; };
  }, []);

  if (state.step === "loading") return <Notice title="Checking your pay" text="This happens on your device." />;
  if (state.step === "empty") return <Notice title="Nothing to check yet" text="Add your payslip lines first." link="/check/monthly" />;
  if (state.step === "error") return <Notice title="That didn’t work" text={state.message} link="/check/monthly" />;

  const { input, result, example } = state;
  const money = (m: number) => formatMoney(m, input.currency);
  const gap = result.notExplained;
  const parts = describeChanges(result.changes, input.currency);
  const unknown = result.unknownLines.length > 0;
  const title = result.label === "not-enough" ? "A payslip is needed to say why" : parts.length > 0 && parts.length <= 3 ? parts.join(" ") : parts.length ? `${parts.length} things changed` : unknown ? "One piece is missing" : "No line changed";
  const change = result.totalChange;

  const before = result.lastCheck?.sum ?? input.bankLast, after = input.bankNow ?? result.expected;
  return (
    <main className="answer">
      <header className="hero">
        <Masthead />
        <h1 className={title.length > 45 ? "long" : undefined}>{title}</h1>
        <span className="label">{example ? "Example. " : ""}{LABEL[result.label]}</span>
        {before !== undefined && after !== undefined && <Swap mistake={false} from={{ label: "Take-home last month", value: money(before) }} to={{ label: input.bankNow === undefined ? "Should be this month" : "Reached the bank this month", value: money(after) }} />}
        {result.label === "not-enough" && <p>{change === undefined ? "" : change === 0 ? "Your pay did not change. " : `Your pay went ${change > 0 ? "up" : "down"} by ${money(Math.abs(change))}. `}Many different changes could give that number, so Backtally won’t guess.</p>}
        {unknown && <p>{result.unknownLines.join(" and ")} changed by an amount you don’t know. Without the payslip, nobody can work that out from the bank amount.</p>}
        {result.askFor.length > 0 && <a href="#message" className="main">Get the words to ask payroll</a>}
      </header>
      <div className="columns">
        <div className="stack">
          {gap === 0 && result.label === "estimate" && <p className="aside">The numbers match, but a match is not proof. Check it against the payslip.</p>}
          {gap !== undefined && gap !== 0 && result.label === "checked" && <p className="aside">No line on the payslip says why. Small amounts are easy to ignore, so Backtally always shows them.</p>}
          {result.askFor.length > 0 && <CopyMessage label="Copy questions for payroll" text={["Hello,", "", "Please could you help me understand my pay?", "", ...result.askFor.map((q) => `- ${q}`), "", "Thank you."].join("\n")} />}
          {!example && result.label === "checked" && <Feedback kind="monthly" name="Monthly pay explained" />}
        </div>
        {result.label !== "not-enough" && (
        <section className="paper" aria-label="The proof">
            {result.changes.length > 0 && (
              <table className="compare">
                <caption>Only these lines changed</caption>
                <thead><tr><th scope="col">Line</th><th scope="col">Last month</th><th scope="col">This month</th></tr></thead>
                <tbody>{result.changes.map((c, i) => <Row key={i} change={c} money={money} />)}</tbody>
              </table>
            )}
            <dl className="rows">
              <div><dt>Take-home last month</dt><dd>{money(result.lastCheck!.sum)}</dd></div>
              <div><dt>{unknown ? "This month without that change" : result.label === "estimate" ? "Estimate for this month" : "Should be this month"}</dt><dd>{money(result.expected!)}</dd></div>
              {input.bankNow !== undefined && <div><dt>Reached the bank</dt><dd>{money(input.bankNow)}</dd></div>}
            </dl>
            {gap !== undefined && <div className="between"><strong>{unknown ? "Still unknown" : gap > 0 ? "Extra, not explained" : "Not explained"}</strong><span className="big-money" style={gap === 0 ? { color: "inherit" } : { fontSize: 48 }}>{money(Math.abs(gap))}</span></div>}
            <SlipNotes when="last month’s" check={result.lastCheck} money={money} />
            <SlipNotes when="this month’s" check={result.currentCheck} money={money} />
          </section>
        )}
      </div>
      <div className="lower">
        {gap !== undefined && gap !== 0 && <Link href="/group" className="main">Did this happen to others?</Link>}
        <Link href={example ? "/check/monthly?from=example" : "/check/monthly"} className="second">{example ? "Change a number and try again" : "Change my numbers"}</Link>
        <Link href="/" className="plain">Back to the start</Link>
      </div>
    </main>
  );
}

const WORD = { ended: "Ended", started: "New", up: "Up", down: "Down" } as const;
function Row({ change: c, money }: { change: LineChange; money: (m: number) => string }) {
  return (
    <tr>
      <th scope="row">{c.name}</th>
      <td>{c.type === "started" ? "None" : c.type === "ended" ? <s>{money(c.before)}</s> : money(c.before)}</td>
      <td><strong className="marked">{WORD[c.type]}{c.type === "ended" ? "" : ` ${money(c.after)}`}</strong></td>
    </tr>
  );
}

function SlipNotes({ when, check, money }: { when: string; check: SlipCheck | undefined; money: (m: number) => string }) {
  if (!check) return null;
  return (
    <>
      {check.addsUp === true && <p>The lines on {when} payslip add up to its total.</p>}
      {check.addsUp === false && <p><strong>The lines on {when} payslip add up to {money(check.sum)}, but it says {money(check.printedTotal!)}.</strong>{check.mayNotCount.length > 0 && ` It would add up without ${check.mayNotCount.map((l) => l.name).join(" or ")}. Check whether that line is really counted.`}</p>}
      {check.notCounted.map((l) => <p key={l.name}>{l.name} ({money(l.amount)}) is printed on {when} payslip but is not part of your total.</p>)}
    </>
  );
}
