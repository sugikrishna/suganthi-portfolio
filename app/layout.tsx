import type { Metadata, Viewport } from "next";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

// Sans-serif throughout: a geometric display face for headings, Inter for body and labels.
const display = Plus_Jakarta_Sans({ variable: "--font-sans-display", subsets: ["latin"], weight: ["400", "500", "600", "700", "800"] });
const body = Inter({ variable: "--font-sans-body", subsets: ["latin"], weight: ["400", "500", "600"] });

export const metadata: Metadata = {
  title: "Suganthi — UI/UX Designer",
  description: "Suganthi, UI/UX designer with 3 years of experience. Portfolio presented as one unbroken cinematic shot.",
};

export const viewport: Viewport = {
  themeColor: "#EFE9DC",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable} antialiased`}>
      <body>{children}</body>
    </html>
  );
}
