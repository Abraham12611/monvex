import type { Metadata } from "next";
import { Inter, Inter_Tight } from "next/font/google";
import "./globals.css";
import Providers from "./providers";
import { Footer, Nav } from "@/components/Nav";

const sans = Inter({ subsets: ["latin"], variable: "--font-sans", display: "swap" });
const display = Inter_Tight({ subsets: ["latin"], variable: "--font-display-face", weight: ["500", "600", "700"], display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL("https://monvex-two.vercel.app"),
  title: "Monvex: borrow against your prediction",
  description: "Borrow USDC against pm-AMM prediction-market positions on Solana. Keep your position. Loans end before markets do.",
  openGraph: {
    title: "Monvex: borrow against your prediction",
    description: "Borrow USDC against pm-AMM YES/NO tokens on Solana. Keep your position. Loans end before markets do.",
    images: ["/art/hero.jpg"],
  },
  twitter: { card: "summary_large_image", images: ["/art/hero.jpg"] },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${display.variable}`}>
      <body>
        <Providers>
          <div className="disclosure">Devnet demo · unaudited · test money only · caps apply</div>
          <Nav />
          <main className="main">{children}</main>
          <Footer />
        </Providers>
      </body>
    </html>
  );
}