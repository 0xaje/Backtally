import Link from "next/link";
import { Masthead } from "./Masthead.tsx";

/** Loading, empty and error screens. */
export function Notice({ title, text, link }: { title: string; text: string; link?: string }) {
  return (
    <main className="page">
      <Masthead />
      <div className="top"><h1>{title}</h1><p role="status">{text}</p></div>
      {link && <div className="actions"><Link href={link} className="main">Check my own pay</Link></div>}
    </main>
  );
}
