import type { Metadata, Viewport } from "next";
import { ServiceWorker } from "@/components/ServiceWorker";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Daily & Life Hub",
  description: "Habits, plans and ideas in one calm place.",
  applicationName: "Life Hub",
  // On iPhone: "Add to Home Screen" opens full screen, with this name under the icon.
  appleWebApp: { capable: true, title: "Life Hub", statusBarStyle: "default" },
  formatDetection: { telephone: false },
};

// The colour of the phone's status bar / browser bar while the app is open.
export const viewport: Viewport = {
  themeColor: "#f7f5f2",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full font-sans">
        {children}
        <ServiceWorker />
      </body>
    </html>
  );
}
