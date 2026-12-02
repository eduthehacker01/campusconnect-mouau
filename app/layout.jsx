import "./globals.css";
import { AuthGateProvider } from "@/components/auth/AuthGateProvider";
import { AuthPromptModal } from "@/components/auth/AuthPromptModal";

export const metadata = {
  title: {
    default:
      "MOUAU Connect — Connecting People. Creating Opportunities. Building Communities.",
    template: "%s | MOUAU Connect",
  },
  description:
    "Explore the community-driven digital platform connecting students, graduates, young people, local businesses, and residents around MOUAU and Umudike.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className="bg-forest-950">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
        />
      </head>
      <body className="min-h-screen bg-forest-950 font-sans text-slate-100 antialiased selection:bg-brand-600/30 selection:text-white">
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 -z-10 bg-[radial-gradient(ellipse_80%_50%_at_50%_-10%,rgba(29,157,33,0.14),transparent)]"
        />
        <AuthGateProvider>
          {children}
          <AuthPromptModal />
        </AuthGateProvider>
      </body>
    </html>
  );
}
