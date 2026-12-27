import { Suspense } from "react"
import type { Metadata } from "next"
import { AppMenu, AppProvider, UserMenu } from "@NamelessLiberty/eleuthia-lib/react"
import { AppSidebar, LanguageProvider, SidebarInset, ThemeProvider } from "@NamelessLiberty/hephaestus"
import { EleuthiaSidebarShell } from "../components/eleuthia-sidebar-shell"
import { publicAppConfig } from "../config/app"
import "./globals.css"

export const metadata: Metadata = {
  metadataBase: new URL(`http://localhost:${publicAppConfig.next.port}`),
  title: {
    default: publicAppConfig.name,
    template: `${publicAppConfig.name} | %s`,
  },
  description: publicAppConfig.description,
  applicationName: publicAppConfig.name,
  icons: {
    icon: "/favicon.ico",
    apple: "/apple-icon.png",
  },
  openGraph: {
    title: publicAppConfig.name,
    description: publicAppConfig.description,
    type: "website",
    images: [{ url: "/logo.png", width: 512, height: 512, alt: publicAppConfig.name }],
  },
  twitter: {
    card: "summary",
    title: publicAppConfig.name,
    description: publicAppConfig.description,
    images: ["/logo.png"],
  },
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang={publicAppConfig.ui.defaultLocale}
      data-theme={publicAppConfig.ui.defaultTheme}
      suppressHydrationWarning
      className="h-full font-sans antialiased"
    >
      <body className="flex min-h-full flex-col">
        <ThemeProvider defaultTheme={publicAppConfig.ui.defaultTheme}>
          <LanguageProvider defaultLocale={publicAppConfig.ui.defaultLocale}>
            <AppProvider isDev={Bun.env.BUN_ENV === "development"}>
              <EleuthiaSidebarShell>
                <Suspense>
                  <AppSidebar
                    header={<AppMenu currentAppId={publicAppConfig.id} />}
                    footer={<UserMenu />}
                    hiddenRoutes={publicAppConfig.ui.hiddenSidebarRoutes}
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
