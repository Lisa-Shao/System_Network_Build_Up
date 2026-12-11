import type { Metadata } from "next";
import "./globals.css";
import "./network-editor-v4.css";

export const metadata: Metadata = {
  title: "System Network Editor",
  description:
    "A visual SVG editor for building Systemic Functional Linguistics system networks without LaTeX or coding.",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
