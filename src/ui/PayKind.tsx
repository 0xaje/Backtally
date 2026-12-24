import Link from "next/link";

export function PayKind({ now }: { now: "hourly" | "monthly" }) {
  return (
    <nav aria-label="How are you paid?">
      <p>How are you paid?</p>
      <div className="pair kinds">
        <Link href="/check" className="second" aria-current={now === "hourly" ? "page" : undefined}>Hourly</Link>
        <Link href="/check/monthly" className="second" aria-current={now === "monthly" ? "page" : undefined}>Monthly</Link>
      </div>
    </nav>
  );
}
