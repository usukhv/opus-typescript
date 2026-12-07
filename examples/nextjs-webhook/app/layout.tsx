import type { ReactNode } from "react";

export const metadata = { title: "Opus webhook starter" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
