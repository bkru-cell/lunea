import { KeyboardScrollFix } from '@/components/KeyboardScrollFix';
import type { Viewport } from 'next';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  interactiveWidget: 'resizes-content',
};
import type { Metadata } from 'next';
import Script from 'next/script';
import './globals.css';

export const metadata: Metadata = {
  title: 'LUNÉA AI — Твоя карманная подруга с интуицией',
  description: 'Разбор переписок, Таро, астрология и бережный AI-компаньон 24/7',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ru">
      <head>
        <Script
          src="https://telegram.org/js/telegram-web-app.js"
          strategy="beforeInteractive"
        />
      </head>
      <body className="bg-[#0B0D1E] text-[#F7F5F0] antialiased selection:bg-[#E6C27A]/30">
        <KeyboardScrollFix />
        {children}
      </body>
    </html>
  );
}