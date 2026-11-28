import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "The first playable frame",
  description:
    "A product review of fal Serverless and World Model Accelerator, with browser measurements, launch economics and implementation briefs.",
  icons: { icon: { url: "/assets/fal.svg", type: "image/svg+xml" } },
};

export default function Layout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
