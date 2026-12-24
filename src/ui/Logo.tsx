import Link from "next/link";

export function Logo() {
  return (
    <Link href="/" className="logo" aria-label="Backtally, back to the start">
      <svg width="34" height="28" viewBox="0 0 34 28" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" aria-hidden="true">
        <path d="M6 4 5 24M13 3l-.6 21M20 4l.4 20M27 3l.6 21" />
        <path d="M2 21 32 7" stroke="var(--red)" />
      </svg>
      <span>Backtally</span>
    </Link>
  );
}
