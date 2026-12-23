import type { Metadata, Viewport } from "next";
import QueryProvider from "@/providers/QueryProvider";
import { SpotifyPlayerProvider } from "@/providers/SpotifyPlayerProvider";
import { ConnectionNotice } from "@/components/pwa/ConnectionNotice";
import { ServiceWorkerRegister } from "@/components/pwa/ServiceWorkerRegister";
import { SpotifyModeBadge } from "@/components/SpotifyModeBadge";
import { CursorProvider } from "@/context/CursorContext";
import { MotionProvider } from "@/providers/MotionProvider";
import HelloKittyCursor from "@/components/ui/HelloKittyCursor";
import { TapHaptics } from "@/components/ui/TapHaptics";
import { HydrationMarker } from "@/components/HydrationMarker";
import { LaunchOverlay, LaunchScript } from "@/components/pwa/LaunchOverlay";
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
  themeColor: "#FAEDF2",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="h-full" suppressHydrationWarning>
      <head>
        <LaunchScript />
      </head>
      <body className="min-h-full antialiased">
        <LaunchOverlay />
        <QueryProvider>
          <SpotifyPlayerProvider>
            <CursorProvider>
              <MotionProvider>
                <ServiceWorkerRegister />
                <ConnectionNotice />
                <HelloKittyCursor />
                <TapHaptics />
                {children}
                <HydrationMarker />
                <div className="hidden lg:flex fixed bottom-3 right-3 z-(--z-overlay) items-center gap-2 pointer-events-none select-none">
                  <SpotifyModeBadge />
                </div>
              </MotionProvider>
            </CursorProvider>
          </SpotifyPlayerProvider>
        </QueryProvider>
      </body>
    </html>
  );
}
