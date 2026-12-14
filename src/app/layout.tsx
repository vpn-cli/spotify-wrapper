import type { Metadata, Viewport } from "next";
import QueryProvider from "@/providers/QueryProvider";
import { SpotifyPlayerProvider } from "@/providers/SpotifyPlayerProvider";
import { SpotifyModeBadge } from "@/components/SpotifyModeBadge";
import "./globals.css";

export const metadata: Metadata = {
  title: "Spotify Studio",
  description: "Full-featured Next.js Spotify Web API & Web Playback SDK wrapper.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="h-full" suppressHydrationWarning>
      <body className="min-h-full antialiased">
        <QueryProvider>
          <SpotifyPlayerProvider>
            {children}
            <div className="fixed bottom-3 right-3 z-50 flex items-center gap-2 pointer-events-none select-none">
              <SpotifyModeBadge />
            </div>
          </SpotifyPlayerProvider>
        </QueryProvider>
      </body>
    </html>
  );
}
