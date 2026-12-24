export function Tally({ on }: { on: boolean }) {
  return (
    <svg className={on ? "tally on" : "tally"} viewBox="0 0 250 168" fill="none" strokeWidth="16" strokeLinecap="round" role="img" aria-label={on ? "Five tally marks: enough people" : "Dotted tally marks: not enough people yet"}>
      <path d="M52 20l-6 128M101 15l-3 134M149 20l3 128M198 15l4 134" /><path className="cross" d="M14 128 236 42" pathLength="1" />
    </svg>
  );
}
