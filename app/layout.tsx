import type { Metadata, Viewport } from "next";
import { League_Spartan, Roboto } from "next/font/google";
import FondueApp from "./fondue-app";
import { PwaRegister } from "./pwa-register";
import "./globals.css";

const leagueSpartan = League_Spartan({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-heading-loaded",
  display: "swap"
});

const roboto = Roboto({
  subsets: ["latin"],
  weight: ["300", "400", "500", "700"],
  variable: "--font-body-loaded",
  display: "swap"
});

export const metadata: Metadata = {
  title: "Fondue | Intentional rooms for better relationships",
  description: "Intentional applications, curated rooms, and real-world dating experiences.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Fondue"
  },
  applicationName: "Fondue",
  formatDetection: {
    telephone: false
  }
};

export const viewport: Viewport = {
  themeColor: "#264d36",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover"
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${leagueSpartan.variable} ${roboto.variable}`}>
      <body>
        <FondueApp />
        {children}
        <PwaRegister />
      </body>
    </html>
  );
}
