import type { Metadata } from "next";
import { IBM_Plex_Mono } from "next/font/google";
import localFont from "next/font/local";
import "./globals.css";

const suisse = localFont({
  src: "../public/fonts/SuisseIntl-Regular.woff2",
  weight: "400",
  style: "normal",
  variable: "--font-suisse",
  display: "swap",
});

const plexMono = IBM_Plex_Mono({
  variable: "--font-plex-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
});

export const metadata: Metadata = {
  title: "Galley Order",
  description: "Operations dashboard for Galley Order",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${suisse.variable} ${plexMono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
