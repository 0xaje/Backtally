import type { Metadata } from "next";
import Link from "next/link";
import results from "../../../test/hidden/results.json";
import { LiveTotals } from "../../ui/LiveTotals.tsx";
import { Masthead } from "../../ui/Masthead.tsx";

export const metadata: Metadata = { title: "How often is it right?" };

const SETS = [["one mistake", "One mistake"], ["no known cause", "No known cause"], ["two mistakes", "Two mistakes together"], ["one time misremembered", "One time remembered wrongly"]] as const;

export default function Accuracy() {
  const total = SETS.reduce((n, [key]) => n + results[key].total, 0);
  const all = (key: "right" | "unsure" | "wrong") => SETS.reduce((n, [set]) => n + results[set][key], 0);
  return (
    <main className="page">
      <Masthead />
      <div className="top"><h1>How often is it right?</h1><p>We tested it, and we count every time a visitor tries to fool it. The misses too.</p></div>
      <section className="paper" aria-label="Our own test">
        <h2>Our own test</h2>
        <p>We made {total} payslips, locked them away, then let Backtally answer each one once.</p>
        <dl className="counted">
          <div><dt><b>Right</b>of {total}</dt><dd>{all("right")}</dd></div>
          <div><dt><b>Unsure</b>so it said so</dt><dd>{all("unsure")}</dd></div>
          <div className="missed"><dt><b>Wrong</b>explained below</dt><dd>{all("wrong")}</dd></div>
        </dl>
        <table className="compare">
          <thead><tr><th scope="col">Payslips</th><th scope="col">Right</th><th scope="col">Unsure</th><th scope="col">Wrong</th></tr></thead>
          <tbody>{SETS.map(([key, name]) => { const r = results[key]; return <tr key={key}><th scope="row">{name}<br /><span className="small">{r.total} payslips</span></th><td>{r.right}</td><td>{r.unsure}</td><td>{r.wrong}</td></tr>; })}</tbody>
        </table>
        <p className="small">Tested on 24 December 2026. For “no known cause”, right means it didn’t blame anything.</p>
      </section>
      <LiveTotals />
      <section className="aside stack">
        <h2>What it gets wrong</h2>
        <p>These payslips were invented by us, so they only contain mistakes we thought of. Real payslips will be harder.</p>
        <p>When two mistakes happen together, a third one can give the same total by chance. That caused the {results["two mistakes"].wrong} wrong answers above.</p>
        <p>Backtally says “unsure” when two mistakes give the same amount, or when it can’t find one that fits.</p>
      </section>
      <div className="actions"><Link href="/fool" className="main">Try to fool it</Link><Link href="/built" className="second">How it’s built</Link></div>
    </main>
  );
}
