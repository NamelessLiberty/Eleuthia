import type { Metadata } from "next";
import appConfig from "../../../eleuthia.json";
import "./globals.css";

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
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased font-sans">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
