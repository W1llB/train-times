import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Bill's Trains",
  description: "Live train times and calling points for your regular route.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        {children}
      </body>
    </html>
  );
}
