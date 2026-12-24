import type { Metadata, Viewport } from "next";
import { Atkinson_Hyperlegible_Next, Bricolage_Grotesque } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

const body = Atkinson_Hyperlegible_Next({ subsets: ["latin"], weight: ["400", "600", "700"], adjustFontFallback: false, variable: "--font-body" });
const display = Bricolage_Grotesque({ subsets: ["latin"], axes: ["opsz"], variable: "--font-display" });

export const metadata: Metadata = {
  title: { default: "Backtally: your pay is wrong. Here’s exactly why.", template: "%s · Backtally" },
  description: "Works backwards from a wrong pay amount to the payroll mistake that caused it. Your pay stays on your device.",
};
export const viewport: Viewport = { themeColor: "#EFD2A0" };

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="en" className={`${body.variable} ${display.variable}`}><body>{children}</body></html>;
}
