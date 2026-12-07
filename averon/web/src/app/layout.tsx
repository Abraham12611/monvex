import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import Providers from "./providers";
import { Footer, Nav } from "@/components/Nav";

const sans = Inter({ subsets: ["latin"], variable: "--font-sans", display: "swap" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-mono", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL("https://averon-eight.vercel.app"),
  title: "Averon: best price for your exact size on Solana prediction markets",
  description: "Compare what your exact amount buys on Pascal, Jupiter Predict and pm-AMM for the same market, after fees and depth.",
  openGraph: { title: "Averon", description: "The best price for your exact size, on every Solana prediction market.", images: ["/art/hero.jpg"] },
  twitter: { card: "summary_large_image", images: ["/art/hero.jpg"] },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable}`}>
      <body>
        <Providers>
          <div className="bar">
            <b>Live mainnet quotes</b> from Pascal and Jupiter Predict · in-app trades use pm-AMM test markets on devnet
          </div>
          <Nav />
          <main className="main">{children}</main>
          <Footer />
        </Providers>
      </body>
    </html>
  );
}