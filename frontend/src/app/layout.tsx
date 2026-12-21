import type { Metadata } from "next";
import "./globals.css";
import { AppProviders } from "@/lib/auth-context";

export const metadata: Metadata = {
  title: "SkillSwap | Share What You Know. Learn What You Don't.",
  description: "Student-to-student knowledge exchange platform, Learning Hubs, and Campus Events.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
