import type { Metadata } from "next";
import Link from "next/link";
import results from "../../../test/hidden/results.json";
import { LiveTotals } from "../../ui/LiveTotals.tsx";
import { Logo } from "../../ui/Logo.tsx";

export const metadata: Metadata = { title: "How often is it right?" };

const SETS = [["one mistake", "One mistake"], ["no known cause", "No known cause"], ["two mistakes", "Two mistakes together"], ["one time misremembered", "One time remembered wrongly"]] as const;

export default function Accuracy() {
  const total = SETS.reduce((n, [key]) => n + results[key].total, 0);
  return (
    <main className="page">
      <div className="top"><Logo /><h1>How often is it right?</h1><p>Every time someone tries to fool it, the result is counted here. The misses too.</p></div>
      <LiveTotals />
      <section className="paper" aria-label="Our own test">
        <h2>Our own test</h2>
        <p>We made {total} payslips, locked them away, then let Backtally answer each one once.</p>
        <table className="compare">
          <thead><tr><th scope="col">Payslips</th><th scope="col">Right</th><th scope="col">Unsure</th><th scope="col">Wrong</th></tr></thead>
          <tbody>{SETS.map(([key, name]) => { const r = results[key]; return <tr key={key}><th scope="row">{name}<br /><span className="small">{r.total} payslips</span></th><td>{r.right}</td><td>{r.unsure}</td><td>{r.wrong}</td></tr>; })}</tbody>
        </table>
        <p className="small">Tested on 24 December 2026. For “no known cause”, right means it didn’t blame anything.</p>
      </section>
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
