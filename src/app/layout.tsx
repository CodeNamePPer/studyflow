import type { Metadata, Viewport } from "next";
import { Bangers, M_PLUS_Rounded_1c } from "next/font/google";
import { GoogleAutoSync } from "@/components/integrations/GoogleAutoSync";
import { SettingsHost } from "@/components/settings/SettingsDialog";
import { ThemeApplier, themeBootScript } from "@/components/ThemeApplier";
import { Toaster } from "@/components/ui/Toaster";
import "./globals.css";

const bangers = Bangers({
  variable: "--font-bangers",
  weight: "400",
  subsets: ["latin"],
});

const rounded = M_PLUS_Rounded_1c({
  variable: "--font-rounded",
  weight: ["400", "500", "700", "800"],
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "TODO UNIVERSE",
  description: "Plan your tasks as a tree, a list, or a calendar.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  themeColor: "#16173d",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${bangers.variable} ${rounded.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootScript }} />
      </head>
      <body className="min-h-dvh">
        {children}
        <ThemeApplier />
        <GoogleAutoSync />
        <SettingsHost />
        <Toaster />
      </body>
    </html>
  );
}
