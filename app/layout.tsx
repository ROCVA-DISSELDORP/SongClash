import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SongClash – Muziekquiz met vrienden",
  description: "Real-time multiplayer muziekquiz. Wie herkent het snelst?",
  icons: { icon: "/favicon.ico" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0f0f1a",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="nl" className="bg-surface">
      <body className="min-h-screen bg-surface antialiased">{children}</body>
    </html>
  );
}
