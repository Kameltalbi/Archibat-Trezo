"use client";

import { usePathname } from "next/navigation";
import { AppShell } from "@/components/app-shell";

const PUBLIC_PATHS = new Set(["/", "/mentions-legales", "/confidentialite", "/connexion", "/inscription"]);

export function AppFrame({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  if (PUBLIC_PATHS.has(pathname)) return <>{children}</>;
  return <AppShell>{children}</AppShell>;
}
