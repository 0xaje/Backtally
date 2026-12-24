"use client";
import { useEffect, useState } from "react";
import type { TestedMistake } from "../engine/hourly/find.ts";

/** Counts through the suspects. The search itself is already done; this shows it at a speed people can follow. */
export function useSteps(count: number, longest: number, run = 0) {
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setStep(count); return; }
    setStep(0);
    const timer = setInterval(() => setStep((s) => { if (s >= count) clearInterval(timer); return Math.min(s + 1, count); }), Math.min(650, longest / Math.max(1, count)));
    return () => clearInterval(timer);
  }, [run, count, longest]);
  return step;
}

export function Suspects({ tested, step, money, title }: { tested: TestedMistake[]; step: number; money: (m: number) => string; title: string }) {
  return (
    <section className="paper board" aria-label="The suspects">
      <div className="between small"><strong>{title}</strong><span>Closest pay</span></div>
      <ul className="tests">
        {tested.map((t, i) => (
          <li key={t.kind} className={i >= step ? "" : t.fits ? "fits" : "out"}>
            <span>{t.name}</span><span>{money(t.amount)}</span>
            <svg viewBox="0 0 310 54" preserveAspectRatio="none" aria-hidden="true"><path d="M2 32C60 24 120 33 176 26S270 22 308 27" pathLength={1} fill="none" stroke="var(--red)" strokeWidth="3.2" strokeLinecap="round" /></svg>
            {i < step && <span className="hidden">{t.fits ? "Fits" : "Ruled out"}</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}
