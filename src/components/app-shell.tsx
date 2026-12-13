"use client";

import { useEffect, useState } from "react";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { canView, firstAllowedPath, pageFromPath, ROLE_LABELS } from "@/lib/access";
import { loadAccess, useAccess } from "@/lib/use-access";
import {
  BarChart3,
  BadgeDollarSign,
  ChevronDown,
  Landmark,
  LayoutDashboard,
  ReceiptText,
  Settings,
  ContactRound,
  Bell,
  Search,
  Menu,
  X,
} from "lucide-react";

function pageTitle(pathname: string) {
  if (pathname.startsWith("/tableau-de-bord")) return "Tableau de bord";
  if (pathname.startsWith("/ventes/nouvelle")) return "Nouvelle vente";
  if (pathname.includes("/ventes/") && pathname.endsWith("/modifier")) return "Modifier la vente";
  if (pathname.startsWith("/ventes/")) return "Vente";
  if (pathname.startsWith("/ventes")) return "Ventes & Encaissements";
  if (pathname.startsWith("/recouvrement/nouveau")) return "Nouveau règlement";
  if (pathname.includes("/recouvrement/") && pathname.endsWith("/modifier")) return "Modifier la facture";
  if (pathname.startsWith("/recouvrement/")) return "Créance";
  if (pathname.startsWith("/recouvrement")) return "Recouvrement";
  if (pathname.startsWith("/depenses/nouvelle")) return "Nouvelle dépense";
  if (pathname.includes("/depenses/") && pathname.endsWith("/modifier")) return "Modifier la dépense";
  if (pathname.startsWith("/depenses/")) return "Dépense";
  if (pathname.startsWith("/depenses")) return "Dépenses";
  if (pathname.startsWith("/clients/nouveau")) return "Nouveau client";
  if (pathname.startsWith("/clients/")) return "Client";
  if (pathname.startsWith("/clients")) return "Clients";
  if (pathname.startsWith("/tresorerie/nouveau-mouvement")) return "Nouveau mouvement";
  if (pathname.startsWith("/tresorerie/mouvements/")) return "Mouvement";
  if (pathname.startsWith("/tresorerie")) return "Trésorerie";
  if (pathname.startsWith("/parametres")) return "Paramètres";
  return "FinBât";
}

const navigation = [
  { href: "/tableau-de-bord", label: "Tableau de bord", icon: LayoutDashboard, page: "dashboard" as const },
  { href: "/ventes", label: "Ventes", icon: BarChart3, page: "sales" as const },
  { href: "/recouvrement", label: "Recouvrement", icon: BadgeDollarSign, page: "collections" as const },
  { href: "/depenses", label: "Dépenses", icon: ReceiptText, page: "expenses" as const },
  { href: "/tresorerie", label: "Trésorerie", icon: Landmark, page: "treasury" as const },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const gate = useAccess();
  const [menuOpen, setMenuOpen] = useState(false);
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);
  const [exerciseName, setExerciseName] = useState("Tous les exercices");
  const [refreshedAt, setRefreshedAt] = useState("");
  const links = navigation.filter((item) => gate.ready && canView(gate.access, item.page));
  const home = gate.ready ? firstAllowedPath(gate.access) : "/tableau-de-bord";
  useEffect(() => { void loadAccess(true); }, [pathname]);
  useEffect(() => {
    if (!gate.ready || !canView(gate.access, "dashboard")) return;
    void fetch("/api/v1/summary").then((response) => response.ok ? response.json() : null).then((summary) => {
      setExerciseName(summary?.exerciseName || "Tous les exercices");
      const now = new Date();
      setRefreshedAt(`${String(now.getDate()).padStart(2, "0")}/${String(now.getMonth() + 1).padStart(2, "0")}/${now.getFullYear()}`);
    });
  }, [gate.ready, gate.access]);
  useEffect(() => {
    if (!gate.ready) return;
    if (gate.signedOut) { router.replace("/connexion"); return; }
    const page = pageFromPath(pathname);
    if (page && !canView(gate.access, page)) router.replace(firstAllowedPath(gate.access));
  }, [gate.ready, gate.signedOut, gate.access, pathname, router]);

  return (
    <div className="min-h-screen bg-[#F4F6F9]">
      <aside className={`${menuOpen ? "translate-x-0" : "-translate-x-full"} ${desktopSidebarOpen ? "lg:translate-x-0" : "lg:-translate-x-full"} fixed inset-y-0 left-0 z-50 flex w-[232px] flex-col bg-[#142C3E] text-white transition-transform duration-200`}>
        <div className="flex h-[76px] items-center justify-between border-b border-white/10 px-5">
        <Link href={home} onClick={() => setMenuOpen(false)} className="flex min-w-0 items-center">
          <img src="/brand/finbat.png" alt="FinBât" className="h-8 w-auto max-w-[168px] rounded-sm bg-white px-1.5 py-0.5" />
        </Link>
        <button onClick={() => { setMenuOpen(false); setDesktopSidebarOpen(false); }} className="flex h-9 w-9 items-center justify-center rounded-md text-slate-300 hover:bg-white/10" aria-label="Fermer le menu"><X size={20} /></button>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-5" aria-label="Navigation principale">
          {links.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMenuOpen(false)}
                className={`flex h-11 items-center gap-3 rounded-md px-3 text-[14px] transition-colors ${
                  active ? "bg-[#10B981] text-white" : "text-slate-300 hover:bg-white/8 hover:text-white"
                }`}
              >
                <Icon size={18} strokeWidth={1.8} />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-white/10 p-3">
          <div className="mb-2 rounded-md px-3 py-2 lg:hidden">
            <div className="text-[14px] font-medium">{gate.name || "Compte"}</div>
            <div className="text-[12px] text-slate-400">{gate.role ? ROLE_LABELS[gate.role] : ""}</div>
            <div className="mt-2 text-[13px] text-slate-300">Exercice · {exerciseName}</div>
            {gate.ready && canView(gate.access, "settings") && <Link href="/parametres?section=exercice" onClick={() => setMenuOpen(false)} className="mt-2 inline-flex text-[13px] text-[#6EE7B7]">Exercice et budget</Link>}
          </div>
          {gate.ready && canView(gate.access, "clients") && <Link href="/clients" onClick={() => setMenuOpen(false)} className="flex h-10 w-full items-center gap-3 rounded-md px-3 text-[13px] text-slate-300 hover:bg-white/8">
            <ContactRound size={17} />
            Clients
          </Link>}
          {gate.ready && canView(gate.access, "settings") && <Link href="/parametres" onClick={() => setMenuOpen(false)} className="flex h-10 w-full items-center gap-3 rounded-md px-3 text-[13px] text-slate-300 hover:bg-white/8">
            <Settings size={17} />
            Paramètres
          </Link>}
          {gate.isSuperAdmin && <Link href="/plateforme" onClick={() => setMenuOpen(false)} className="flex h-10 w-full items-center gap-3 rounded-md px-3 text-[13px] text-slate-300 hover:bg-white/8">Espace plateforme</Link>}
        </div>
      </aside>

      {menuOpen && <button aria-label="Masquer l'arrière-plan du menu" onClick={() => setMenuOpen(false)} className="fixed inset-0 z-40 bg-slate-950/30 lg:hidden" />}

      <main className={`min-h-screen min-w-0 transition-[margin] duration-200 ${desktopSidebarOpen ? "lg:ml-[232px]" : "lg:ml-0"}`}>
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-[#E2E8F0] bg-white px-3 lg:h-[76px] lg:px-7">
          <div className="flex items-center gap-2 lg:gap-4">
            <button onClick={() => { setMenuOpen(true); setDesktopSidebarOpen(true); }} className={`${desktopSidebarOpen ? "lg:hidden" : "lg:flex"} flex h-11 w-11 items-center justify-center rounded-md border border-[#E2E8F0] text-[#1E293B] lg:h-9 lg:w-9`} aria-label="Ouvrir le menu"><Menu size={18} /></button>
            <span className="hidden h-9 items-center rounded-md border border-[#E2E8F0] px-3 text-[13px] font-medium text-[#1E293B] lg:flex">{exerciseName}</span>
            <button className="hidden h-9 items-center gap-2 rounded-md border border-[#E2E8F0] px-3 text-[13px] text-[#64748B] lg:flex">
              <Search size={15} />
              Recherche
            </button>
          </div>
          <h1 className="pointer-events-none absolute left-16 right-16 text-center text-[16px] font-semibold leading-tight text-[#142C3E] lg:hidden">{pageTitle(pathname)}</h1>
          <div className="flex items-center gap-2 lg:gap-5">
            <div className="hidden text-right xl:block">
              <div className="text-[12px] text-[#64748B]">Dernière actualisation</div>
              <div className="text-[12px] font-medium text-[#1E293B]">{refreshedAt || "—"}</div>
            </div>
            <button className="relative flex h-9 w-9 items-center justify-center text-[#64748B]" aria-label="Notifications">
              <Bell size={19} />
              <span className="absolute right-1 top-1 h-2 w-2 rounded-full border-2 border-white bg-[#F59E0B]" />
            </button>
            <button className="hidden items-center gap-2 border-l border-[#E2E8F0] pl-5 lg:flex">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#E8F7F1] text-[12px] font-semibold text-[#059669]">AD</div>
              <div className="text-left">
                <div className="text-[13px] font-medium text-[#1E293B]">{gate.name || "Compte"}</div>
                <div className="text-[11px] text-[#64748B]">{gate.role ? ROLE_LABELS[gate.role] : ""}</div>
              </div>
              <ChevronDown size={14} className="text-[#64748B]" />
            </button>
          </div>
        </header>
        <div className="min-w-0 p-4 md:p-6 xl:p-7">{children}</div>
      </main>
    </div>
  );
}
