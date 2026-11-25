import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = { title: "AI Task Hub", description: "One calm workspace for routed AI work." };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
