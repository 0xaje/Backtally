import type { Metadata } from "next";
import Link from "next/link";
import { Masthead } from "../../ui/Masthead.tsx";

export const metadata: Metadata = { title: "How it’s built" };

export default function Built() {
  return (
    <main className="answer">
      <header className="hero"><Masthead /><h1>Your pay is worked out on your own device.</h1><p>The server is only used where a device can’t be trusted to do the job alone.</p>
        <div className="halves">
          <section aria-label="On your device"><h2>On your device</h2><ul className="options"><li>Your shifts, payslips and pay</li><li>All the pay sums, and the search for the mistake</li><li>The message for payroll</li></ul></section>
          <div className="crosses" role="group" aria-label="What crosses from your device to the server">
            <svg width="28" height="44" viewBox="0 0 28 44" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M14 3v37M5 31l9 9 9-9" /></svg>
            <p>Only a challenge answer, a kind of problem, or a “Was this right?”. Never your pay amounts.</p>
          </div>
          <section className="cloud" aria-label="On AWS Amplify"><h2>On AWS Amplify</h2><ul className="options">
          <li>Referee <span>Makes a payslip, hides a mistake, and works out the pay with its own separate sums. The app can’t read the answer until it has given its own.</span></li>
          <li>Counter <span>Counts coworker reports. Says nothing below five people, then only a range.</span></li>
          <li>Sign-in <span>Only for real coworker groups, so each person counts once.</span></li>
        </ul></section>
        </div>
      </header>
      <div className="columns"><section className="stack">
        <h2>What is kept</h2>
        <p>Challenge results, kinds of problems reported to groups, “Was this right?” answers, and an email address if you make an account. Deleting your account removes your group places and reports too. No pay amounts from real people, no employers and no names.</p>
      </section>
      <section className="stack">
        <h2>How it’s protected</h2>
        <p>The database refuses every direct read and write. Visitors and members can only use a short list of functions, and each one checks who is asking.</p>
        <p>Built with AWS Amplify Gen 3, its Postgres database and sign-in, the AWS Agent Toolkit’s Amplify skill, Next.js and TypeScript.</p>
      </section></div>
      <div className="lower"><Link href="/accuracy" className="main">How often is it right?</Link><Link href="/" className="second">Back to the start</Link></div>
    </main>
  );
}
