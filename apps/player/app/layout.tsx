import type { Metadata } from 'next';
import './globals.css';
import { OfflineBanner } from '@/components/OfflineBanner';

export const metadata: Metadata = {
  title: 'Jukey · Player',
  description: 'In-venue queue player.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-background font-sans antialiased">
        <OfflineBanner />
        {children}
      </body>
    </html>
  );
}
