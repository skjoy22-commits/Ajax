import type { Metadata, Viewport } from "next";
import { Hind_Siliguri, Inter, Plus_Jakarta_Sans } from "next/font/google";
import { getLocale } from "@/lib/i18n";
import "./globals.css";

const hindSiliguri = Hind_Siliguri({
  variable: "--font-hind-siliguri",
  weight: ["400", "500", "600", "700"],
  subsets: ["bengali", "latin"],
  display: "swap",
});

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  weight: ["500", "600", "700", "800"],
  subsets: ["latin"],
  display: "swap",
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Ajax — AI platform for your service business",
  description:
    "Appointments, bookings, and business management for service merchants.",
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = {
  themeColor: "#0b1f1a",
  width: "device-width",
  initialScale: 1,
  // Draw under notch/home-indicator; components pad with safe-area insets.
  // Zoom stays enabled (no maximumScale) for accessibility.
  viewportFit: "cover",
  // Keyboard resizes layout viewport so fixed sheets/forms stay visible.
  interactiveWidget: "resizes-content",
};

// ভাষা-প্রিফারেন্স cookie থেকে আসে — route blocking দরকার (Next 16 cache components)
export const instant = false;

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const locale = await getLocale();
  return (
    <html
      lang={locale}
      className={`${hindSiliguri.variable} ${inter.variable} ${jakarta.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}


