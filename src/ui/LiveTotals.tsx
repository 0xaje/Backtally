"use client";
import { useEffect, useState } from "react";
import { accuracyTotals, backend, type Totals } from "./backend.ts";

const KEY = "backtally.totals", SIX_HOURS = 6 * 3600_000;
const sum = (t: Partial<Record<string, number>>) => Object.values(t).reduce<number>((a, b) => a + (b ?? 0), 0);

/** Home page: one line, asked for at most every six hours, and hidden until there is enough to say. */
export function LiveLine() {
  const [totals, setTotals] = useState<Totals | null>(null);
  useEffect(() => {
    // A sign-in link from an email lands on this page, and the client has to be here to finish it.
    if (window.location.search || window.location.hash) try { backend(); } catch { /* No backend: nothing to finish. */ }
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) ?? "null") as { at: number; totals: Totals } | null;
      if (saved && Date.now() - saved.at < SIX_HOURS) { setTotals(saved.totals); return; }
    } catch { /* Storage is blocked, so ask again. */ }
    accuracyTotals().then((t) => {
      setTotals(t);
      try { localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), totals: t })); } catch { /* Not saved, so the next visit asks again. */ }
    }, () => { /* The line stays hidden. The page works without it. */ });
  }, []);
  const n = totals ? sum(totals.visitors) : 0;
  if (!totals || n < 10) return null;
  return <p className="small">Visitors have tried to fool Backtally {n} times. It gave a wrong answer {totals.visitors.wrong ?? 0} {totals.visitors.wrong === 1 ? "time" : "times"}.</p>;
}

/** Accuracy page: the live counts, misses included. */
export function LiveTotals() {
  const [state, setState] = useState<Totals | "loading" | "failed">("loading");
  useEffect(() => { accuracyTotals().then(setState, () => setState("failed")); }, []);
  if (state === "loading") return <section className="paper"><p role="status">Loading the live counts…</p></section>;
  if (state === "failed") return <section className="paper"><p role="alert">The live counts can’t be loaded right now. Our own test results are above.</p></section>;
  const { visitors: v, feedback: f } = state;
  const rows: [string, string, number][] = [
    ["Right", "It named the hidden mistake", v.right ?? 0], ["Right to say “I don’t know”", "The amount was made up", v["rightly-unsure"] ?? 0],
    ["Unsure", "It didn’t pick one", v.unsure ?? 0], ["Wrong", "It named the wrong mistake", v.wrong ?? 0],
  ];
  return (
    <>
      <section className="paper" aria-label="Visitors’ challenges">
        <strong>Visitors’ challenges so far</strong>
        <dl className="counts">{rows.map(([name, what, n]) => <div key={name}><dt><b>{name}</b>{what}</dt><dd>{n}</dd></div>)}</dl>
      </section>
      <p className="aside">{sum(v) === 0 ? "No visitor challenges yet. Be the first. " : ""}The answer is locked in the database before Backtally looks. Our own test runs are not in these counts.</p>
      <section className="paper" aria-label="Was this right?">
        <strong>“Was this right?”</strong>
        {sum(f) === 0 ? <p>Nobody has answered yet.</p> : <dl className="rows"><div><dt>Yes</dt><dd>{f.yes ?? 0}</dd></div><div><dt>No</dt><dd>{f.no ?? 0}</dd></div><div><dt>Not sure</dt><dd>{f["not-sure"] ?? 0}</dd></div></dl>}
        <p className="small">Reported by visitors, not checked by us.</p>
      </section>
    </>
  );
}
