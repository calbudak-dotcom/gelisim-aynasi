import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Gelişim Aynası | Cüneyt Hocam Öğrenci Koçluğu",
  description:
    "YKS (TYT/AYT) ve LGS öğrencileri için 100 puanlık günlük hedef, sabah motivasyon katılımı, ekran süresi ve koçluk takip sistemi.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#090B10",
};

interface RootLayoutProps {
  children: ReactNode;
}

export default function RootLayout({ children }: RootLayoutProps) {
  return (
    <html lang="tr">
      <body className="min-h-screen bg-[#090B10] text-slate-100">
        {children}
      </body>
    </html>
  );
}
