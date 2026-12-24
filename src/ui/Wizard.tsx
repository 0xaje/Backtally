"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Masthead } from "./Masthead.tsx";

/** One question at a time. Each question has its own #address, so the browser's Back button works. */
export function useQuestions<Name extends string>(names: readonly Name[]) {
  const [at, setAt] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  useEffect(() => {
    const back = () => { moved.current = true; setAt(Math.max(0, names.indexOf(window.location.hash.slice(1) as Name))); };
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, [names]);
  useEffect(() => { if (moved.current) { window.scrollTo(0, 0); heading.current?.focus({ preventScroll: true }); } }, [at]);
  const go = useCallback((name: Name, how: "push" | "replace" = "push") => {
    window.history[how === "push" ? "pushState" : "replaceState"](null, "", `${window.location.pathname}${window.location.search}#${name}`);
    moved.current = how === "push";
    setAt(names.indexOf(name));
  }, [names]);
  return { at, name: names[at]!, go, heading };
}

export interface SlipRow { label: string; value: string; go: () => void }

interface Props {
  at: number; of: number; title: string; text: ReactNode; heading: React.RefObject<HTMLHeadingElement | null>; example: boolean;
  problems: string[]; children: ReactNode; next: string; onNext: () => void; onBack?: (() => void) | undefined; onClear: () => void;
  /** The payslip that fills in beside the questions. */
  slip: SlipRow[] | null;
}

export function Wizard({ at, of, title, text, heading, example, problems, children, next, onNext, onBack, onClear, slip }: Props) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (problems.length) box.current?.focus(); }, [problems]);
  const last = at === of - 1;
  return (
    <main className={`ask${slip ? "" : " full"}${last ? " last" : ""}`}>
      <Masthead />
      <form onSubmit={(e) => { e.preventDefault(); onNext(); }} noValidate>
        <div className="progress">
          <svg viewBox={`0 0 ${of * 16 + 8} 30`} height="30" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" aria-hidden="true">{Array.from({ length: of }, (_, i) => <path key={i} className={i <= at ? "on" : ""} d={`M${12 + i * 16} 4v22`} />)}</svg>
          <span>Question {at + 1} of {of}{example && ". Example numbers, change any of them"}</span>
        </div>
        <h1 ref={heading} tabIndex={-1}>{title}</h1>
        <div className="helper">{text}</div>
        <p className="private"><svg width="18" height="22" viewBox="0 0 18 22" fill="none" stroke="currentColor" strokeWidth="2.6" aria-hidden="true"><path d="M4.5 9V6a4.5 4.5 0 0 1 9 0v3" /><rect x="2" y="9" width="14" height="11" rx="2" fill="currentColor" /></svg>Your numbers stay in this browser tab and are gone when you close it.</p>
        {problems.length > 0 && (
          <div className="problems" role="alert" tabIndex={-1} ref={box}>
            <strong>Please fix {problems.length === 1 ? "this" : "these"}:</strong>
            <ul>{problems.map((p) => <li key={p}>{p}</li>)}</ul>
          </div>
        )}
        <div className="question" key={at}>{children}</div>
        <div className="onward">
          <button type="submit" className="main">{next}</button>
          {onBack && <button type="button" className="second" onClick={onBack}>Back</button>}
          {(at > 0 || example) && <button type="button" className="plain" onClick={onClear}>Clear everything</button>}
        </div>
      </form>
      {slip && (
        <aside aria-label="Your payslip so far">
          <div className="paper filling">
            <strong>{example ? "Example payslip" : "Your payslip so far"}</strong>
            <dl>{slip.map((r) => <div key={r.label} className={r.value ? "" : "blank"}><dt>{r.label}</dt><dd>{r.value || "Not yet"}</dd><button type="button" onClick={r.go}>Change<span className="hidden"> {r.label.toLowerCase()}</span></button></div>)}</dl>
          </div>
        </aside>
      )}
    </main>
  );
}

export function PayKind({ now }: { now: "hourly" | "monthly" }) {
  return (
    <nav aria-label="How are you paid?" className="kinds">
      <Link href="/check" aria-current={now === "hourly" ? "page" : undefined}>Paid by the hour</Link>
      <Link href="/check/monthly" aria-current={now === "monthly" ? "page" : undefined}>Paid by the month</Link>
    </nav>
  );
}
