import type { Metadata } from "next";
import { Groups } from "../../ui/Groups.tsx";

export const metadata: Metadata = { title: "Your groups" };
export default function Page() { return <Groups />; }
