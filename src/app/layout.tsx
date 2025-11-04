'use client';

import type { Metadata } from 'next';
import './globals.css';
import { Toaster } from "@/components/ui/toaster"

// Even though this is a server component, metadata can't be exported from a client component.
// We keep it here, but the 'use client' directive is needed for the font loader or other client-side logic.
// const metadata: Metadata = {
//   title: 'StudyBuddy AI',
//   description: 'Upload documents and generate tests to supercharge your study sessions.',
// };

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <head>
        <title>StudyBuddy AI</title>
        <meta name="description" content="Upload documents and generate tests to supercharge your study sessions." />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Lexend:wght@400;500;600;700&display=swap" rel="stylesheet" />
      </head>
      <body className="font-body antialiased">
        {children}
        <Toaster />
      </body>
    </html>
  );
}
