import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";

import { platformName } from "@/app/server";

import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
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
      className={`${jakarta.variable} h-full antialiased`}
    >
      <body className="min-h-full font-sans">{children}</body>
    </html>
  );
}
