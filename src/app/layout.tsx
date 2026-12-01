import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { AccountLink, AuthProvider, DemoBanner } from "@/components/Auth";
import { BottomTabs, HeaderLinks } from "@/components/Nav";
import "./globals.css";

export const metadata: Metadata = {
  title: "Roadkill",
  description: "Report roadkill from your phone, check your state's salvage rules, call the warden, and claim a pickup.",
  appleWebApp: { capable: true, title: "Roadkill", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#ea580c",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full flex-col">
        <AuthProvider>
          <DemoBanner />
          <header className="sticky top-0 z-30 border-b border-zinc-200 bg-[var(--background)]/95 backdrop-blur dark:border-zinc-800">
            <nav className="mx-auto flex max-w-3xl items-center gap-4 px-4 py-2.5 text-sm">
              <Link href="/" className="text-lg font-extrabold tracking-tight">
                Road<span className="text-orange-600">kill</span>
              </Link>
              <HeaderLinks />
              <AccountLink />
            </nav>
          </header>
          <main className="mx-auto w-full max-w-3xl flex-1 px-4 pt-4 pb-24 sm:pb-8">{children}</main>
          <BottomTabs />
        </AuthProvider>
      </body>
    </html>
  );
}
