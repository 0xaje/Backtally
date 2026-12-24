import Link from "next/link";
import { exampleB } from "../engine/examples.ts";
import { correctPlan, payFor } from "../engine/hourly/pay.ts";
import { formatMoney } from "../engine/money.ts";
import { LiveLine } from "../ui/LiveTotals.tsx";
import { Logo } from "../ui/Logo.tsx";

export default function Home() {
  const { rules, shifts, paid } = exampleB;
  const pay = payFor(correctPlan(rules, shifts));
  const money = (m: number) => formatMoney(m, rules.currency);
  const missing = money(pay.total - paid);
  return (
    <main className="page home">
      <div className="top"><Logo /><h1>Where did my money go?</h1></div>
      <section className="paper" aria-label="Example payslip">
        <div className="between small"><strong>Example payslip</strong><span>Two weeks</span></div>
        <dl className="rows">
          <div><dt>{shifts.length} shifts at {money(rules.rate)} an hour</dt><dd>7:45 each</dd></div>
          <div><dt>Evening extra</dt><dd>{money(pay.evening)}</dd></div>
          <div><dt>Pay should be</dt><dd>{money(pay.total)}</dd></div>
          <div><dt>Pay received</dt><dd>{money(paid)}</dd></div>
        </dl>
        <div className="between"><strong>Missing</strong><span className="big-money">{missing}</span></div>
      </section>
      <div className="lower">
        <div className="notch" aria-hidden="true">
          <i />
          <svg width="114" height="38" viewBox="138 0 114 38">
            <path d="M138 0C146 0 149 5 153 12 162 28 177 36 195 36S228 28 237 12C241 5 244 0 252 0V38H138Z" fill="var(--panel)" />
            <path d="M138 1C146 1 149 6 153 13 162 29 177 37 195 37S228 29 237 13C241 6 244 1 252 1" fill="none" stroke="var(--edge)" strokeWidth="2" />
          </svg>
          <i />
        </div>
        <Link href="/find?example=b" className="main">Find the missing {missing}</Link>
        <Link href="/check" className="second">Check my own pay</Link>
        <Link href="/fool" className="plain">Don’t trust it? Try to fool it</Link>
        <Link href="/month?example=a" className="plain">Paid monthly? See a Nigerian example</Link>
        <p className="promise">No email. No name.<br />Your pay stays on your device.</p>
        <LiveLine />
        <nav aria-label="More about Backtally" className="more"><Link href="/group">Is it only me?</Link><Link href="/accuracy">How often is it right?</Link><Link href="/built">How it’s built</Link></nav>
      </div>
    </main>
  );
}
