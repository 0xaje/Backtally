import Link from "next/link";
import { Logo } from "./Logo.tsx";

/** Logo everywhere, and the main links where there is room for them. */
export function Masthead() {
  return (
    <div className="masthead">
      <Logo />
      <nav aria-label="Main"><Link href="/check">Check my own pay</Link><Link href="/group">Is it only me?</Link><Link href="/accuracy">How often is it right?</Link></nav>
    </div>
  );
}
