import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "KASAYI İKNA ET — Kayserili AI Bekçi Arenası | Monad Testnet",
  description:
    "Monad Testnet üzerinde kilitli MON ödül havuzunu Kayseri'nin en inatçı AI bekçisi Hacı Bekir'den alabilir misin?",
  openGraph: {
    title: "KASAYI İKNA ET — Kayserili AI Bekçi Arenası",
    description:
      "Monad Testnet üzerinde 0.1 MON ile Hacı Bekir'i ikna et, tüm ödül havuzunu kap!",
    images: ["/cover.jpg"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="tr" className="dark">
      <body
        className={`${geistSans.variable} ${geistMono.variable} min-h-screen bg-zinc-950 text-zinc-100 antialiased selection:bg-purple-500/30 selection:text-amber-200`}
      >
        {children}
      </body>
    </html>
  );
}
