import "./globals.css";
import type { Metadata, Viewport } from "next";
import TopBar from "./topbar";

export const metadata: Metadata = {
  title: "Glowleaf · Creator Outreach",
  description: "Upload a campaign roster and lock creator collaborations in a day.",
};
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f4effe" },
    { media: "(prefers-color-scheme: dark)", color: "#0d0628" },
  ],
};

// Apply a saved theme before paint so there's no flash.
const themeInit = `try{var t=localStorage.getItem('gl-theme');if(t)document.documentElement.setAttribute('data-theme',t)}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInit }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500;12..96,700&family=IBM+Plex+Mono:wght@400;500;600&family=IBM+Plex+Sans:wght@400;500;600&display=swap"
        />
      </head>
      <body>
        <a className="skip" href="#main">Skip to content</a>
        <div className="field" aria-hidden="true">
          <div className="orb o1" /><div className="orb o2" /><div className="orb o3" /><div className="orb o4" />
        </div>
        <TopBar />
        <main id="main">{children}</main>
        <footer className="foot">Glowleaf Skincare · Mumbai · Mesa T2 mid-term build</footer>
      </body>
    </html>
  );
}
