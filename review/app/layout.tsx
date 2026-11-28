import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "fal Serverless × WMA | Product recommendations",
  description:
    "Bhavani Kalisetty’s recommendations for fal Serverless and WMA after deploying and testing Matrix-Game.",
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
