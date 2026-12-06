import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: 'Neon Bruiser - 3D Multiplayer Fighting Terrain',
  description: 'First-person 3D multiplayer fighting arena built with Next.js.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  return (
    // Browser cursor extensions may add attributes before React hydrates.
    <html lang="en" suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
