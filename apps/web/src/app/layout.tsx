import type { Metadata, Viewport } from "next";
import { JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import type { ReactNode } from "react";
import { InstrumentShell } from "@/components/hardware/InstrumentShell";
import { LedgerProvider } from "@/components/providers/LedgerProvider";
import { ServiceWorkerRegistrar } from "@/components/providers/ServiceWorkerRegistrar";
import { ToyGameProvider } from "@/lib/toy/gameState";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-plus-jakarta",
  display: "swap",
});

const jetBrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["500", "600"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Saldo — Living Safe-to-Spend & Bill Sanctuary",
  description:
    "Protect your bills and savings first, then spend your weekly Safe-to-Spend allowance while growing Salo's living sanctuary.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Saldo",
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#080a0e",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${plusJakarta.variable} ${jetBrainsMono.variable}`}>
      <body className="min-h-dvh bg-canvas text-ink antialiased">
        <ServiceWorkerRegistrar />
        <LedgerProvider>
          <ToyGameProvider>
            <InstrumentShell>{children}</InstrumentShell>
          </ToyGameProvider>
        </LedgerProvider>
      </body>
    </html>
  );
}
