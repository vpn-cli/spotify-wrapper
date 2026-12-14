import type { Metadata, Viewport } from "next";
import QueryProvider from "@/providers/QueryProvider";
import { SpotifyPlayerProvider } from "@/providers/SpotifyPlayerProvider";
import { ServiceWorkerRegister } from "@/components/pwa/ServiceWorkerRegister";
import { SpotifyModeBadge } from "@/components/SpotifyModeBadge";
import { CursorProvider } from "@/context/CursorContext";
import HelloKittyCursor from "@/components/ui/HelloKittyCursor";
import "./globals.css";

export const metadata: Metadata = {
  title: "punkrose.fm — Music World",
  description: "A cozy kawaii music player and memory scrapbook powered by Spotify.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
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
            <CursorProvider>
              <ServiceWorkerRegister />
              <HelloKittyCursor />
              {children}
              <div className="fixed bottom-24 lg:bottom-3 right-3 z-50 flex items-center gap-2 pointer-events-none select-none">
                <SpotifyModeBadge />
              </div>
            </CursorProvider>
          </SpotifyPlayerProvider>
        </QueryProvider>
      </body>
    </html>
  );
}
