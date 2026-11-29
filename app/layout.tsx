import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Glowleaf · Creator Outreach",
  description: "Upload a campaign roster and lock creator collaborations in a day.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="top">
          <a href="/" className="brand">
            <span className="leaf">❦</span> Glowleaf <span className="muted">Creator Outreach</span>
          </a>
          <nav>
            <a href="/">Upload</a>
            <a href="/how-it-works">How it works</a>
          </nav>
        </header>
        <main>{children}</main>
        <footer className="foot">Glowleaf Skincare · Mumbai · Mesa T2 mid-term build</footer>
      </body>
    </html>
  );
}
