import type { CSSProperties } from "react";

interface Side { label: string; value: string }

/** Two giant numbers: what it was, and what it became. The first is crossed out when it was a mistake. */
export function Swap({ from, to, mistake = true }: { from: Side; to: Side; mistake?: boolean }) {
  const size = { "--a": from.value.length, "--b": to.value.length, "--most": Math.max(from.value.length, to.value.length) } as CSSProperties;
  return (
    <dl className={mistake ? "swapped wrong" : "swapped"} style={size}>
      <div><dt>{from.label}</dt><dd>{from.value}{mistake && <svg viewBox="0 0 310 54" preserveAspectRatio="none" aria-hidden="true"><path d="M2 32C60 24 120 33 176 26S270 22 308 27" pathLength={1} fill="none" stroke="var(--red)" strokeWidth="6" strokeLinecap="round" /></svg>}</dd></div>
      <svg className="arrow" viewBox="0 0 60 40" fill="none" stroke="currentColor" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 20h50M38 5l16 15-16 15" /></svg>
      <div><dt>{to.label}</dt><dd><span>{to.value}</span></dd></div>
    </dl>
  );
}
