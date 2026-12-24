"use client";
import Link from "next/link";
import { useEffect, useRef, type CSSProperties } from "react";
import { LiveLine } from "./LiveTotals.tsx";
import { Logo } from "./Logo.tsx";
import { Person } from "./Person.tsx";
import { Swap } from "./Swap.tsx";
import "./story.css";

interface Props {
  shifts: number; rate: string; should: string; paid: string; versions: number;
  /** The engine's own words for the example's mistake. */
  answer: string;
  tested: { total: number; right: number; unsure: number; wrong: number };
  /** Money lost after 0, 1, 2… shifts. */
  lost: string[];
  suspects: { name: string; amount: string; fits: boolean }[];
  monthly: { why: string; before: string; after: string; leftOver: string };
}

const part = (p: number, from: number, to: number) => Math.min(1, Math.max(0, (p - from) / (to - from)));
const at = (i: number) => ({ "--i": i }) as CSSProperties;
const START = 14 * 60, LENGTH = 465;
function clock(minutes: number) {
  const h = Math.floor(minutes / 60);
  return `${h > 12 ? h - 12 : h}:${String(minutes % 60).padStart(2, "0")} pm`;
}

/**
 * Screen 1: the missing $55.20, told by scrolling.
 * Each scene gets --p, from 0 to 1, as it passes. The CSS turns that into movement. Without scripts,
 * or with animations turned off, --p stays at its end value, so every scene is a finished picture.
 */
export function Story({ shifts, rate, should, paid, versions, lost, suspects, monthly, answer, tested }: Props) {
  const root = useRef<HTMLElement>(null);
  const missing = lost.at(-1)!;

  useEffect(() => {
    const main = root.current!;
    // A phone held sideways is too short for a pinned scene, so it gets the still pictures too.
    const still = window.matchMedia("(prefers-reduced-motion: reduce), (max-height: 480px)");
    const scenes = [...main.querySelectorAll<HTMLElement>(".scene")];
    const time = main.querySelector<HTMLElement>(".clock")!, gone = main.querySelector<HTMLElement>(".gone")!;
    let frame = 0;

    const draw = () => {
      frame = 0;
      const view = window.innerHeight;
      main.classList.toggle("in-story", scenes[0]!.getBoundingClientRect().top < view * 0.4 && scenes.at(-1)!.getBoundingClientRect().bottom > view * 1.2);
      for (const scene of scenes) {
        const box = scene.getBoundingClientRect();
        if (box.bottom < -view || box.top > view * 2) continue;
        const p = part(-box.top, 0, Math.max(1, box.height - view));
        scene.style.setProperty("--p", p.toFixed(4));
        if (scene.id === "shift") {
          const x = p < 0.5 ? 560 + 365 * part(p, 0, 0.2) : 925 + 900 * part(p, 0.81, 1) ** 1.8;
          scene.style.setProperty("--x", `${x.toFixed(1)}px`);
          scene.style.setProperty("--leg", `${(Math.sin(x / 17) * 26).toFixed(1)}deg`);
          time.textContent = clock(START + Math.round((LENGTH * part(p, 0.22, 0.8)) / 5) * 5);
        }
        if (scene.id === "repeat") gone.textContent = lost[Math.round(part(p, 0.06, 0.84) * shifts)]!;
      }
    };
    const ask = () => { if (!frame) frame = requestAnimationFrame(draw); };
    const begin = () => {
      window.removeEventListener("scroll", ask); window.removeEventListener("resize", ask);
      main.classList.toggle("moving", !still.matches);
      if (still.matches) {
        for (const scene of scenes) scene.removeAttribute("style");
        time.textContent = `${clock(START)} to ${clock(START + LENGTH)}`; gone.textContent = missing;
        return;
      }
      window.addEventListener("scroll", ask, { passive: true }); window.addEventListener("resize", ask);
      draw();
    };
    begin();
    still.addEventListener("change", begin);
    return () => { still.removeEventListener("change", begin); window.removeEventListener("scroll", ask); window.removeEventListener("resize", ask); cancelAnimationFrame(frame); };
  }, [lost, missing, shifts]);

  const follow = () => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const scene = document.getElementById("shift")!;
    scene.scrollIntoView({ behavior: calm ? "auto" : "smooth" });
    scene.querySelector<HTMLElement>("h2")!.focus({ preventScroll: true });
  };
  let ruled = 0;

  return (
    <main className="story" ref={root}>
      <header className="opening">
        <div className="masthead">
          <Logo />
          <nav aria-label="Main"><Link href="/check">Check my own pay</Link><Link href="/group">Is it only me?</Link><Link href="/accuracy">How often is it right?</Link></nav>
        </div>
        <div className="pitch">
          <h1>Pay looks wrong? Find the mistake behind it.</h1>
          <p>Enter your hours and what you were paid. Backtally works backwards to the payroll mistake, then gives you the words to ask for your money.</p>
          <div className="start"><Link href="/check" className="main"><span>I’m paid by the hour<small>Four short questions</small></span></Link><Link href="/check/monthly" className="main"><span>I’m paid by the month<small>Two or three questions</small></span></Link></div>
          <p className="promise">No email. No name. Your pay stays on your device.</p>
          <p className="tested">Our test, {tested.total} invented payslips: {tested.right} right, {tested.unsure} unsure, {tested.wrong} wrong. <Link href="/accuracy">See the test</Link></p>
        </div>
        <div className="clipping">
        <div className="slip" role="img" aria-label={`Example payslip: ${shifts} shifts at ${rate} an hour. Pay should be ${should}. Pay received ${paid}. Missing ${missing}.`}>
          <div className="sheet">
            <p><b>Example payslip</b><span>Two weeks</span></p>
            <p><span>{shifts} shifts at {rate}</span><span>7:45 each</span></p>
            <p><span>Pay should be</span><span>{should}</span></p>
            <p><span>Pay received</span><span>{paid}</span></p>
            <p className="torn"><b>Missing</b><i /></p>
          </div>
          <strong className="scrap">{missing}</strong>
        </div>
          <p className="solved"><b>Backtally’s answer</b><span className="marked">{answer}.</span></p>
          <button type="button" className="second" onClick={follow}>See how it happened</button>
        </div>
      </header>

      <section className="scene" id="shift">
        <div className="stage">
          <div className="words">
            <h2 tabIndex={-1}>Sam works a shift.</h2>
            <p className="clock">2:00 pm to 9:45 pm</p>
            <p className="late"><b>7 hours 45 minutes.</b> Done.</p>
          </div>
          <Street />
          <p className="hint" aria-hidden="true">Keep scrolling</p>
        </div>
      </section>

      <a href="#your-turn" className="skip">Skip the story</a>

      <section className="scene" id="slip">
        <div className="stage">
          <div className="swap">
            <h2 className="before">The timesheet says 7 hours 45 minutes.</h2>
            <h2 className="after">Payroll types 7.45.</h2>
          </div>
          <p className="digits" aria-hidden="true">7<span className="colon"><i /><i /></span>45</p>
          <div className="proof">
            <div><p><span>Sam worked</span><b>0.75 of an hour</b></p><div className="bar"><i style={{ width: "75%" }} /></div></div>
            <div><p><span>Sam was paid for</span><b>0.45 of an hour</b></p><div className="bar"><i style={{ width: "45%" }} /><i style={{ width: "30%" }} /></div></div>
            <p className="punch">45 minutes is not 0.45 of an hour. <span className="marked">18 minutes just vanished.</span></p>
          </div>
        </div>
      </section>

      <section className="scene" id="repeat">
        <div className="stage">
          <div className="coins" aria-hidden="true">{Array.from({ length: 20 }, (_, i) => <i key={i} style={{ ...at(i * 0.47), left: `${[8, 71, 34, 88, 20, 58, 92, 45, 3, 79][(i * 7) % 10]! + (i > 9 ? 4 : 0)}%` }}>$</i>)}</div>
          <h2>Ten shifts. The same slip, every time.</h2>
          <div className="tallies" role="img" aria-label="Ten tally marks, one for each shift">
            {[0, 5].map((first) => (
              <svg key={first} viewBox="0 0 250 168" fill="none" strokeLinecap="round" aria-hidden="true">
                {["M52 20l-6 128", "M101 15l-3 134", "M149 20l3 128", "M198 15l4 134", "M14 128 236 42"].map((d, i) => <path key={d} d={d} pathLength={1} style={at(first + i)} />)}
              </svg>
            ))}
          </div>
          <div className="total">
            <p>Gone from Sam’s pay<strong className="gone">{missing}</strong></p>
            <p className="late">Three hours of work, never paid.<br />Easy to miss on any one day.</p>
          </div>
        </div>
      </section>

      <section className="scene" id="hunt">
        <div className="stage">
          <div className="clue">
            <h2>Sam sees only one clue: <span className="marked">{paid}</span></h2>
            <p>So Backtally works backwards. It tries every known payroll mistake and crosses out the ones that don’t give that exact amount.</p>
          </div>
          <ul>
            {suspects.map((s) => (
              <li key={s.name} className={s.fits ? "fits" : ""} style={at(s.fits ? 0 : ruled++)}>
                <span>{s.name}</span><span>{s.amount}</span>
                {!s.fits && <svg viewBox="0 0 310 54" preserveAspectRatio="none" aria-hidden="true"><path d="M2 32C60 24 120 33 176 26S270 22 308 27" fill="none" stroke="var(--red)" strokeWidth="4" strokeLinecap="round" /></svg>}
                <span className="hidden">{s.fits ? "Fits" : "Ruled out"}</span>
              </li>
            ))}
          </ul>
          <p className="late"><b>{versions} versions tested. One kind of mistake fits, to the cent.</b></p>
        </div>
      </section>

      <section className="finish" id="your-turn">
        <div className="found">
          <h2>7 hours 45 minutes was entered as 7.45.</h2>
          <p>Sam is owed <strong>{missing}</strong>, and now has the exact words to ask for it.</p>
          <Link href="/find?example=b" className="second">See the proof and the message</Link>
        </div>
        <div className="monthly">
          <div><h2>Paid by the month?</h2><p>An example from Nigeria. The pay changed, and nobody said why.</p></div>
          <Swap mistake={false} from={{ label: "Take-home last month", value: monthly.before }} to={{ label: "Reached the bank this month", value: monthly.after }} />
          <p><strong>{monthly.why}</strong> That leaves {monthly.leftOver} that no line on the payslip explains, so Backtally says so.</p>
          <Link href="/month?example=a" className="second">See the monthly proof</Link>
        </div>
        <div className="doors">
          <Link href="/check" className="door dark">
            <svg viewBox="68 8 124 138" fill="none" stroke="var(--ink)" strokeWidth="6" strokeLinecap="round" aria-hidden="true"><path d="M72 146V14H188V146" fill="var(--paper)" strokeLinejoin="round" /><path d="M92 42h42M92 68h56M92 94h34M156 42h12M160 68h8" /><path className="pen" d="M84 122C110 112 140 126 176 114" stroke="var(--red)" /></svg>
            <b>Now check your own pay.</b><span>No email. No name. Your pay stays on your device.</span>
          </Link>
          <Link href="/fool" className="door">
            <svg viewBox="36 8 188 138" fill="none" stroke="currentColor" strokeWidth="6" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true"><path className="note" d="M70 92V22H190V92" fill="var(--mark)" /><text className="note" x="130" y="76" textAnchor="middle">?</text><path d="M40 62V140H220V62L130 112Z" fill="var(--bg)" /></svg>
            <b>Don’t trust it? Try to fool it.</b><span>Hide a mistake in a payslip. See if Backtally can find it.</span>
          </Link>
        </div>
        <footer>
          <LiveLine />
          <nav aria-label="More about Backtally"><Link href="/group">Is it only me?</Link><Link href="/accuracy">How often is it right?</Link><Link href="/built">How it’s built</Link></nav>
          <p className="small">Sam is invented. The sums are worked out by the same code that checks your pay.</p>
        </footer>
      </section>
    </main>
  );
}

const TOWN = [[0, 470, 150], [150, 560, 120], [270, 430, 130], [400, 540, 170], [1030, 520, 130], [1160, 420, 140], [1300, 560, 130], [1430, 480, 170]] as const;

/** Sam's workplace, from afternoon to night. Drawn in code. */
function Street() {
  return (
    <svg className="street" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <circle className="sun" cx="800" cy="700" r="62" /><circle className="moon" cx="1200" cy="640" r="40" />
      <g className="town">{TOWN.map(([x, y, w]) => <rect key={x} x={x} y={y} width={w + 1} height={790 - y} />)}</g>
      <g className="lights">{TOWN.flatMap(([x, y, w], b) => Array.from({ length: 8 }, (_, i) => (b * 3 + i * 5) % 7 < 4 && <rect key={`${b}-${i}`} x={x + 24 + (i % 2) * (w / 2 - 6)} y={y + 34 + Math.floor(i / 2) * 52} width="24" height="28" />))}</g>
      <rect className="ground" y="780" width="1600" height="120" />
      <path d="M0 780H1600" stroke="var(--ink)" strokeWidth="6" />

      <rect x="592" y="410" width="416" height="370" fill="var(--paper)" stroke="var(--ink)" strokeWidth="6" />
      <text x="800" y="466" textAnchor="middle" className="sign">CORNER SHOP</text>
      <rect className="pane" x="624" y="560" width="226" height="150" stroke="var(--ink)" strokeWidth="6" />
      <g stroke="var(--ink)" strokeWidth="5"><path d="M640 606H834" /><g fill="var(--red)"><rect x="652" y="582" width="20" height="24" /><rect x="764" y="578" width="24" height="28" /></g><g fill="var(--mark)"><rect x="684" y="576" width="24" height="30" /><rect x="800" y="584" width="20" height="22" /></g></g>
      <svg x="627" y="563" width="220" height="144" viewBox="627 563 220 144"><g className="inside"><Person /></g></svg>
      <rect className="pane" x="880" y="556" width="96" height="224" stroke="var(--ink)" strokeWidth="6" /><circle cx="894" cy="676" r="5" fill="var(--ink)" />
      <g stroke="var(--ink)" strokeWidth="6" strokeLinejoin="round">{Array.from({ length: 8 }, (_, i) => <path key={i} d={`M${588 + i * 53} 492h53v34a26.5 22 0 0 1-53 0z`} fill={i % 2 ? "var(--paper)" : "var(--red)"} />)}</g>
      <g className="outside"><Person /></g>
    </svg>
  );
}
