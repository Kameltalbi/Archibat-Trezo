"use client";

import { usePathname } from "next/navigation";
import { AppShell } from "@/components/app-shell";

const PUBLIC_PATHS = new Set(["/", "/mentions-legales", "/confidentialite", "/connexion", "/inscription", "/definir-mot-de-passe", "/acces-refuse"]);

export function AppFrame({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  if (PUBLIC_PATHS.has(pathname) || pathname.startsWith("/plateforme")) return <>{children}</>;
  return <AppShell>{children}</AppShell>;
}
