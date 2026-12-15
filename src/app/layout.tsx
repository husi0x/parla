import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Parla — Персональная система изучения языков",
  description:
    "Системное изучение английского и испанского: CEFR A0–C1, адаптивная диагностика, разговорный тренажёр и FSRS.",
  manifest: "/manifest.json",
  icons: { icon: "/icon.svg" },
};

export const viewport: Viewport = {
  themeColor: "#0f172a",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ru">
      <body className="min-h-screen bg-[#fafaf9] text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}
