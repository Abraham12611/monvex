import type { Metadata } from "next";
import "./globals.css";
import Providers from "./providers";
import { Footer, Nav } from "@/components/Nav";

export const metadata: Metadata = {
  title: "Monvex: borrow against your prediction",
  description: "Borrow USDC against pm-AMM prediction-market positions on Solana. Keep your position. Loans end before markets do.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Providers>
          <Nav />
          <div className="disclosure">Devnet demo · unaudited · test money only · caps apply</div>
          <main className="main">{children}</main>
          <Footer />
        </Providers>
      </body>
    </html>
  );
}
