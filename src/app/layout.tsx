import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

// Inter is downloaded at build time and served by our app (no call to Google at runtime).
const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Team Data Hub",
  description: "One ranked fix list for your team's npm repos",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
