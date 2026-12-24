import type { Metadata } from "next";
import { Fool } from "../../ui/Fool.tsx";

export const metadata: Metadata = { title: "Try to fool it" };
export default function Page() { return <Fool />; }
