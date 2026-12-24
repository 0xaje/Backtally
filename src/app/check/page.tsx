import type { Metadata } from "next";
import { CheckForm } from "../../ui/CheckForm.tsx";

export const metadata: Metadata = { title: "Check my own pay" };
export default function Page() { return <CheckForm />; }
