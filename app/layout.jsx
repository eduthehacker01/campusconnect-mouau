import "./globals.css";
import { Plus_Jakarta_Sans } from "next/font/google";
import { AuthGateProvider } from "@/components/auth/AuthGateProvider";
import { PresenceProvider } from "@/components/auth/PresenceProvider";
import { AuthPromptModal } from "@/components/auth/AuthPromptModal";
import { CallProvider } from "@/components/calls/CallProvider";
import { ThemeProvider } from "@/components/theme/ThemeProvider";
import { PwaInstallProvider } from "@/components/pwa/PwaInstallContext";
import { PwaInstallPrompt } from "@/components/pwa/PwaInstallPrompt";
import { LaunchAdOverlay } from "@/components/ads/LaunchAdOverlay";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { SITE_NAME, getSiteUrl } from "@/lib/constants/site";

const SITE_URL = getSiteUrl();

const SITE_JSON_LD = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: SITE_NAME,
  alternateName: ["MOUAUConnect", "CampusConnect MOUAU"],
  url: `${SITE_URL}/`,
};

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
  variable: "--font-jakarta",
});

export const viewport = {
  themeColor: "#f4f8f5",
  width: "device-width",
  initialScale: 1,
  minimumScale: 1,
  maximumScale: 5,
  userScalable: true,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
};

export const metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default:
      "MOUAU Connect — Connecting People. Creating Opportunities. Building Communities.",
    template: "%s | MOUAU Connect",
  },
  description:
    "Explore the community-driven digital platform connecting students, graduates, young people, local businesses, and residents around MOUAU and Umudike.",
  applicationName: SITE_NAME,
  openGraph: {
    type: "website",
    locale: "en_NG",
    url: SITE_URL,
    siteName: SITE_NAME,
    title: "MOUAU Connect — MOUAU & Umudike Community Platform",
    description:
      "Discover marketplace products, jobs, campus events, lodges, student services, scholarships, bloggers, and communities around MOUAU and Umudike.",
    images: [
      {
        url: "/mouau-admin-block.jpg",
        width: 1200,
        height: 630,
        alt: "MOUAU Connect — MOUAU & Umudike Community Platform",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "MOUAU Connect — MOUAU & Umudike Community Platform",
    description:
      "Connecting People. Creating Opportunities. Building Communities around MOUAU and Umudike.",
    images: ["/mouau-admin-block.jpg"],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "MOUAU Connect",
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png?v=3", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png?v=3", sizes: "512x512", type: "image/png" },
      { url: "/favicon.ico?v=3", sizes: "48x48", type: "image/x-icon" },
    ],
    shortcut: "/icons/icon-192.png?v=3",
    apple: [
      { url: "/icons/apple-touch-icon.png?v=2", sizes: "180x180", type: "image/png" },
    ],
  },
};

export default function RootLayout({ children }) {
  return (
    <html
      lang="en"
      translate="no"
      data-theme="light"
      suppressHydrationWarning
      className={`light notranslate overflow-x-clip bg-forest-950 ${jakarta.variable}`}
    >
      <head>
        <meta name="google" content="notranslate" />
        <meta httpEquiv="Content-Language" content="en" />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(SITE_JSON_LD) }}
        />
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('mouau_theme');if(t!=='light'&&t!=='dark'){t='light';}var r=document.documentElement;r.dataset.theme=t;r.classList.toggle('light',t==='light');r.classList.toggle('dark',t==='dark');r.style.colorScheme=t;}catch(e){}try{window.__mouauDeferredPrompt=null;window.__mouauAppInstalled=false;window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.__mouauDeferredPrompt=e;window.__mouauAppInstalled=false;window.dispatchEvent(new Event('mouau-pwa-state'));});window.addEventListener('appinstalled',function(){window.__mouauDeferredPrompt=null;window.__mouauAppInstalled=true;window.dispatchEvent(new Event('mouau-pwa-state'));});}catch(e){}})();`,
          }}
        />
      </head>
      <body className="min-h-screen overflow-x-clip bg-forest-950 font-sans text-slate-100 antialiased selection:bg-brand-600/30 selection:text-white">
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 -z-10 bg-[radial-gradient(ellipse_80%_50%_at_50%_-10%,rgba(29,157,33,0.14),transparent)]"
        />
        <ThemeProvider>
          <PwaInstallProvider>
            <AuthGateProvider>
              <PresenceProvider>
                <CallProvider>
                  {children}
                  <AuthPromptModal />
                  <PwaInstallPrompt />
                  <LaunchAdOverlay />
                  <Analytics />
                  <SpeedInsights />
                </CallProvider>
              </PresenceProvider>
            </AuthGateProvider>
          </PwaInstallProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
