'use client';

import { ErrorCard, type ErrorCardProps } from '@/components/ErrorCard';
import './globals.css';

/** Shows when the root layout itself fails, so it brings its own document and styles. */
export default function GlobalError({ error, retry }: ErrorCardProps) {
  return (
    <html lang="en" className="h-full">
      <body className="min-h-full antialiased">
        <title>Something went wrong — punkrose.fm</title>
        <ErrorCard error={error} retry={retry} />
      </body>
    </html>
  );
}
