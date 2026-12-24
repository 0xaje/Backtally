import type { Metadata } from "next";
import { Find } from "../../ui/Find.tsx";

export const metadata: Metadata = { title: "The search" };
export default function Page() { return <Find />; }
