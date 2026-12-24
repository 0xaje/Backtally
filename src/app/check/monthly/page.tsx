import type { Metadata } from "next";
import { MonthlyForm } from "../../../ui/MonthlyForm.tsx";

export const metadata: Metadata = { title: "Check my monthly pay" };
export default function Page() { return <MonthlyForm />; }
