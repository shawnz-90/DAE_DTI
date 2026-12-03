import type { Metadata } from "next";
import { AntdRegistry } from "@ant-design/nextjs-registry";
import { AppShell } from "@/components/app-shell";
import "./globals.css";

export const metadata: Metadata = {
  title: "GAMMA DTI+",
  description: "Application GAMMA DTI+",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fr">
      <body>
        <AntdRegistry><AppShell>{children}</AppShell></AntdRegistry>
      </body>
    </html>
  );
}
