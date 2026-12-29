import type { Metadata } from "next";
import "./globals.css";
import "./themes.css";
import { AppProviders } from "@/components/providers/AppProviders";

export const metadata: Metadata = {
  title: "VMCH Internal Administration & Automation System",
  description: "Enter data once. Reuse it everywhere. Lightweight internal administration system.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="font-sans antialiased">
        <script dangerouslySetInnerHTML={{ __html: "try{document.documentElement.dataset.vmch=localStorage.getItem('vmch-palette')||'vmch-classic'}catch{}" }} />
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
