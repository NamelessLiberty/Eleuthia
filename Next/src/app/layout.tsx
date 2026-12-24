import { readFileSync } from "node:fs"
import { Suspense } from "react"
import type { Metadata } from "next"
import { AppMenu, AppProvider, UserMenu } from "@NamelessLiberty/eleuthia-lib/react"
import { AppSidebar, LanguageProvider, SidebarInset, ThemeProvider } from "@NamelessLiberty/hephaestus"
import { EleuthiaSidebarShell } from "../components/eleuthia-sidebar-shell"
import "./globals.css"

const appConfig = JSON.parse(readFileSync("../eleuthia.json", "utf-8")) as {
  next: { port: number }
}

export const metadata: Metadata = {
  metadataBase: new URL("http://localhost:" + appConfig.next.port),
  title: {
    default: "Eleuthia",
    template: "Eleuthia | %s",
  },
  description: "Self hosted user management",
  applicationName: "Eleuthia",
  manifest: "/site.webmanifest",
  icons: {
    icon: "/favicon.ico",
    apple: "/apple-icon.png",
  },
  openGraph: {
    title: "Eleuthia",
    description: "Self hosted user management",
    type: "website",
    images: [{ url: "/logo.png", width: 512, height: 512, alt: "Eleuthia" }],
  },
  twitter: {
    card: "summary",
    title: "Eleuthia",
    description: "Self hosted user management",
    images: ["/logo.png"],
  },
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" data-theme="amoled" suppressHydrationWarning className="h-full font-sans antialiased">
      <body className="flex min-h-full flex-col">
        <ThemeProvider>
          <LanguageProvider>
            <AppProvider isDev={Bun.env.BUN_ENV === "development"}>
              <EleuthiaSidebarShell>
                <Suspense>
                  <AppSidebar
                    header={<AppMenu currentAppId="eleuthia" />}
                    footer={<UserMenu />}
                    hiddenRoutes={["/login", "/register", "/oauth"]}
                  />
                </Suspense>
                <SidebarInset>{children}</SidebarInset>
              </EleuthiaSidebarShell>
            </AppProvider>
          </LanguageProvider>
        </ThemeProvider>
      </body>
    </html>
  )
}
