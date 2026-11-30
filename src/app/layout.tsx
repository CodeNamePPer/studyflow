import { ClerkProvider } from "@clerk/nextjs";
import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans_Thai } from "next/font/google";
import { AuthProvider } from "@/components/auth/AuthProvider";
import { GoogleAutoSync } from "@/components/integrations/GoogleAutoSync";
import { SettingsHost } from "@/components/settings/SettingsDialog";
import { ThemeApplier, themeBootScript } from "@/components/ThemeApplier";
import { Toaster } from "@/components/ui/Toaster";
import { TooltipHost } from "@/components/ui/Tooltip";
import { clerkConfigured } from "@/lib/supabase/config";
import "./globals.css";

// One family for Thai and Latin, so both scripts share the same rhythm.
const plex = IBM_Plex_Sans_Thai({
  variable: "--font-plex",
  weight: ["400", "500", "600"],
  subsets: ["thai", "latin"],
});

export const metadata: Metadata = {
  title: "StudyFlow",
  description: "Capture your thoughts. Organize your life. Achieve your goals.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  themeColor: "#f6f6f4",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  const body = (
    <>
      {children}
      <AuthProvider />
      <ThemeApplier />
      <GoogleAutoSync />
      <SettingsHost />
      <Toaster />
      <TooltipHost />
    </>
  );
  return (
    <html lang="th" className={`${plex.variable} h-full`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootScript }} />
      </head>
      <body className="min-h-dvh">
        {clerkConfigured ? (
          <ClerkProvider signInUrl="/login" signUpUrl="/login" afterSignOutUrl="/login">
            {body}
          </ClerkProvider>
        ) : (
          body
        )}
      </body>
    </html>
  );
}
