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

const TITLE = "punkrose.fm — Music World";
const DESCRIPTION = "A cozy kawaii music player and memory scrapbook powered by Spotify.";
const ADDRESS = process.env.VERCEL_PROJECT_PRODUCTION_URL;

/** Chat apps show a shared link as a card: these words, and the picture `opengraph-image.jpg` (the start screen). */
export const metadata: Metadata = {
  metadataBase: new URL(ADDRESS ? `https://${ADDRESS}` : "http://127.0.0.1:3000"),
  title: TITLE,
  description: DESCRIPTION,
  openGraph: { type: "website", siteName: "punkrose", title: TITLE, description: DESCRIPTION, url: "/" },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION },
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
