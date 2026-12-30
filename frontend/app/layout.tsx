import type { Metadata, Viewport } from "next";
import { PwaRegister } from "@/components/shell/pwa-register";
import { Providers } from "./providers";
import { ImpersonationBanner } from "@/components/shell/impersonation-banner";
import { DebugBar } from "@/components/shell/debug-bar";
import { Toaster } from "@/components/shell/toaster";
import { ChunkErrorReload } from "@/components/shell/chunk-error-reload";
import { NavigationProgress } from "@/components/shell/navigation-progress";
import "./globals.css";
// nprogress ships its own minimal stylesheet (bar + spinner markup);
// app/globals.css's #nprogress overrides below it recolor/resize it to
// match the app's own theme instead of nprogress's default dark blue.
import "nprogress/nprogress.css";
// Video.js 10's default video skin — used by the learner's WatchPlayer
// (app/(learner)/learn/courses/[id]/page.tsx). Imported once here, same
// as globals.css, rather than per-component — Next.js App Router only
// allows a global (non-module) stylesheet import at this level.
import "@videojs/react/video/skin.css";

export const metadata: Metadata = {
  title: "Riosmart LMS",
  description: "Enterprise learning, powered by AI",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    // iOS ignores manifest.json for most of this — these meta tags are
    // what actually make "Add to Home Screen" behave like an app there
    // (standalone chrome, no Safari UI, our own icon).
    capable: true,
    statusBarStyle: "default",
    title: "Riosmart",
  },
  // app/icon.png is picked up automatically by Next's file-convention
  // metadata (serves at /icon.png, links itself) — only the apple
  // touch icon (a different file, under public/icons/) needs declaring
  // here explicitly.
  icons: {
    apple: "/icons/apple-touch-icon.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#3D5AFE",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link
          href="https://fonts.googleapis.com/css2?family=Sora:wght@500;600;700&family=Inter:wght@400;500;600&display=swap"
          rel="stylesheet"
        />
      </head>
      {/* suppressHydrationWarning here too — some browser extensions
         (antivirus web-protection add-ons, password managers) inject a
         marker attribute straight onto <body> before React hydrates.
         This only silences an *attribute* mismatch on this one element;
         it does NOT hide a real mismatch in anything rendered below it,
         so an actual bug in our own components still surfaces normally. */}
      <body suppressHydrationWarning>
        <Providers>
          <NavigationProgress />
          <ChunkErrorReload />
          <DebugBar />
          <ImpersonationBanner />
          {children}
          <Toaster />
          <PwaRegister />
        </Providers>
      </body>
    </html>
  );
}
