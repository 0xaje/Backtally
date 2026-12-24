interface Props { shirt?: string; skin?: string; bag?: boolean }

/** An invented worker, drawn with the feet at 0,0 and facing right. The home page moves the legs and arm. */
export function Person({ shirt = "var(--red)", skin = "#7d4b2c", bag = true }: Props) {
  return (
    <g strokeLinecap="round" strokeLinejoin="round">
      <g className="leg back"><path d="M0-82V-8h12" stroke="#0e1640" strokeWidth="21" fill="none" /></g>
      {bag && <rect x="-47" y="-146" width="36" height="58" rx="10" fill="var(--mark)" stroke="var(--ink)" strokeWidth="5" />}
      <g className="leg"><path d="M0-82V-8h12" stroke="#2b3888" strokeWidth="21" fill="none" /></g>
      <rect x="-28" y="-154" width="56" height="84" rx="22" fill={shirt} stroke="var(--ink)" strokeWidth="5" />
      {bag && <path d="M-20-148 18-92" stroke="var(--mark)" strokeWidth="6" />}
      <g className="arm"><path d="M0-134 8-96" stroke="var(--ink)" strokeWidth="23" /><path d="M0-134 8-96" stroke={shirt} strokeWidth="14" /><circle cx="10" cy="-88" r="8" fill={skin} /></g>
      <circle cx="4" cy="-180" r="25" fill={skin} stroke="var(--ink)" strokeWidth="5" />
      <path d="M-22-184a26 26 0 0 1 52-4h18" fill="var(--ink)" stroke="var(--ink)" strokeWidth="5" />
      <circle cx="17" cy="-176" r="3.2" fill="var(--ink)" /><path d="M12-165q6 3 10-1" stroke="var(--ink)" strokeWidth="3.5" fill="none" />
    </g>
  );
}
