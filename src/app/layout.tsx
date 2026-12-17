import type { Metadata } from "next";
import { Inter, Playfair_Display } from "next/font/google";

import { platformName } from "@/app/server";

import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const playfair = Playfair_Display({
  variable: "--font-playfair",
  subsets: ["latin"],
  weight: ["500", "600"],
});

export async function generateMetadata(): Promise<Metadata> {
  const name = platformName();
  return {
    title: {
      default: name,
      template: `%s — ${name}`,
    },
    description: `${name} — comentário do Instagram vira direct e resposta pública, pela API oficial da Meta.`,
    robots: {
      index: false,
      follow: false,
    },
  };
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="pt-BR"
      className={`${inter.variable} ${playfair.variable} h-full antialiased`}
    >
      <body className="min-h-full font-sans">{children}</body>
    </html>
  );
}
