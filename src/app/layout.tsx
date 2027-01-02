import type { Metadata } from "next";
import localFont from "next/font/local";
import "@/app/globals.css";
import { cn } from "@/lib/utils";
import { Toaster } from "@/components/ui/toaster";
import { ThemeProvider } from "@/components/theme-provider";
import { PortalQueryProvider } from "@/components/providers/portal-query-provider";
import { CookieBannerMount } from "@/components/legal/cookie-banner-mount";
import { headers } from "next/headers";

// Self-hosted (Latin subset, SIL Open Font License) so production builds do
// not depend on fetching Google Fonts; see src/app/fonts/README.md.
const plusJakartaSans = localFont({
  src: "./fonts/plus-jakarta-sans-latin.woff2",
  variable: "--font-sans",
  weight: "300 800",
  display: "swap",
});

const outfit = localFont({
  src: "./fonts/outfit-latin.woff2",
  variable: "--font-display",
  weight: "300 800",
  display: "swap",
});

const jetBrainsMono = localFont({
  src: "./fonts/jetbrains-mono-latin.woff2",
  variable: "--font-mono",
  weight: "400 700",
  display: "swap",
});

const atkinsonHyperlegible = localFont({
  src: [
    { path: "./fonts/atkinson-hyperlegible-400-normal-latin.woff2", weight: "400", style: "normal" },
    { path: "./fonts/atkinson-hyperlegible-400-italic-latin.woff2", weight: "400", style: "italic" },
    { path: "./fonts/atkinson-hyperlegible-700-normal-latin.woff2", weight: "700", style: "normal" },
    { path: "./fonts/atkinson-hyperlegible-700-italic-latin.woff2", weight: "700", style: "italic" },
  ],
  variable: "--font-atkinson",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "CTRL Assessment", template: "%s | CTRL Assessment" },
  description: "Run assessments and review the results with your hiring team.",
};

// A nonce-based CSP requires request-time rendering so Next.js can apply the
// per-request nonce to framework and inline bootstrap scripts.
export const dynamic = "force-dynamic";

/** Inline bootstrap: apply persisted CTRL theme before first paint to avoid flash. */
const THEME_BOOTSTRAP = `(function(){try{var path=location.pathname;var assessment=path==="/assessment"||path.startsWith("/assessment/")||path.startsWith("/demo/assessments/");var k=assessment?"ctrl-assessment-accessibility-settings":"ctrl-accessibility-settings";var raw=localStorage.getItem(k);var s=raw?JSON.parse(raw):{};var themeMap={"dark-blue":"slate",black:"obsidian","light-blue":"daylight","soft-cream":"parchment",slate:"slate",obsidian:"obsidian",daylight:"daylight",parchment:"parchment"};var sizeMap={default:"100",large:"112","extra-large":"125","100":"100","112":"112","115":"115","125":"125","130":"130"};var candidate=path.startsWith("/candidate-dashboard");var theme=themeMap[s.theme]||(assessment||candidate?"daylight":"slate");var textSize=sizeMap[s.textSize]||"100";var light=theme==="daylight"||theme==="parchment";var r=document.documentElement;r.dataset.ctrlTheme=theme;r.dataset.ctrlAssessment=assessment?"true":"false";if(path.startsWith("/hiring-manager-dashboard")||path.startsWith("/demo/hiring-manager-")||path.startsWith("/demo/candidate-comparison"))r.dataset.ctrlPortal="hiring-manager";if(path.startsWith("/client-dashboard")||path.startsWith("/demo/account-roles"))r.dataset.ctrlPortal="client";if(path.startsWith("/assessor-dashboard"))r.dataset.ctrlPortal="assessor";if(r.dataset.ctrlPortal)r.dataset.ctrlTheme=light?"daylight":"slate";if(candidate)r.dataset.ctrlPortal="candidate";r.dataset.ctrlTextSize=textSize;if(r.dataset.ctrlPortal){var c=localStorage.getItem("ctrl-portal-column");r.dataset.ctrlColumn=c==="full"||c==="half"?c:candidate||innerWidth>=1360?"full":"half";}if(s.lineSpacing)r.dataset.ctrlLineSpacing=s.lineSpacing;if(s.contrast)r.dataset.ctrlContrast=s.contrast;if(s.motion)r.dataset.ctrlMotion=s.motion;if(s.fontFamily)r.dataset.ctrlFontFamily=s.fontFamily;if(s.enhancedFocus)r.dataset.ctrlFocus="enhanced";if(s.grayscale)r.dataset.ctrlGrayscale="enabled";if(s.underlineLinks)r.dataset.ctrlUnderlineLinks="enabled";if(s.saturation)r.dataset.ctrlSaturation=s.saturation;r.classList.remove(light?"dark":"light");r.classList.add(light?"light":"dark");}catch(e){}})();`;

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;

  return (
    <html
      lang="en-GB"
      className={cn(
        "dark",
        plusJakartaSans.variable,
        outfit.variable,
        jetBrainsMono.variable,
        atkinsonHyperlegible.variable
      )}
      suppressHydrationWarning
    >
      <head>
        <script
          nonce={nonce}
          dangerouslySetInnerHTML={{ __html: THEME_BOOTSTRAP }}
        />
      </head>
      <body
        className={cn(
          "min-h-screen bg-background font-sans antialiased transition-colors duration-300"
        )}
      >
        <ThemeProvider nonce={nonce}>
          <PortalQueryProvider>
            {children}
          </PortalQueryProvider>
          <CookieBannerMount />
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  );
}
