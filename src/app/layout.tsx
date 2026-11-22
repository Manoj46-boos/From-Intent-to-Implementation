import type { Metadata } from "next";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";

export const metadata: Metadata = {
  title: "The Estate Ledger — Video Studio",
  description:
    "Renders the Family Governance & Succession film frame by frame: gilded-ink figures on a midnight estate, premium voiceover, an original estate score, and a YouTube-ready MP4.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="antialiased bg-background text-foreground font-sans">
        {children}
        <Toaster />
      </body>
    </html>
  );
}
