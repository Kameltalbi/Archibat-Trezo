"use client";

import { useEffect, useState } from "react";

import Link from "next/link";
import { usePathname } from "next/navigation";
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

const navigation = [
  { href: "/tableau-de-bord", label: "Tableau de bord", icon: LayoutDashboard },
  { href: "/ventes", label: "Ventes", icon: BarChart3 },
  { href: "/recouvrement", label: "Recouvrement", icon: BadgeDollarSign },
  { href: "/depenses", label: "Dépenses", icon: ReceiptText },
  { href: "/tresorerie", label: "Trésorerie", icon: Landmark },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);
  const [exerciseName, setExerciseName] = useState("Tous les exercices");
  useEffect(() => {
    void fetch("/api/v1/summary").then((response) => response.ok ? response.json() : null).then((summary) => {
      setExerciseName(summary?.exerciseName || "Tous les exercices");
    });
  }, [pathname]);

  return (
    <div className="min-h-screen bg-[#F4F6F9]">
      <aside className={`${menuOpen ? "translate-x-0" : "-translate-x-full"} ${desktopSidebarOpen ? "lg:translate-x-0" : "lg:-translate-x-full"} fixed inset-y-0 left-0 z-50 flex w-[232px] flex-col bg-[#142C3E] text-white transition-transform duration-200`}>
        <div className="flex h-[76px] items-center justify-between border-b border-white/10 px-5">
        <Link href="/tableau-de-bord" onClick={() => setMenuOpen(false)} className="flex min-w-0 items-center">
          <img src="/brand/finbat.png" alt="FinBât" className="h-8 w-auto max-w-[148px] rounded-sm bg-white px-1.5 py-0.5" />
        </Link>
        <button onClick={() => { setMenuOpen(false); setDesktopSidebarOpen(false); }} className="flex h-9 w-9 items-center justify-center rounded-md text-slate-300 hover:bg-white/10" aria-label="Fermer le menu"><X size={20} /></button>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-5" aria-label="Navigation principale">
          {navigation.map((item) => {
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
          <Link href="/clients" onClick={() => setMenuOpen(false)} className="flex h-10 w-full items-center gap-3 rounded-md px-3 text-[13px] text-slate-300 hover:bg-white/8">
            <ContactRound size={17} />
            Clients
          </Link>
          <Link href="/parametres" onClick={() => setMenuOpen(false)} className="flex h-10 w-full items-center gap-3 rounded-md px-3 text-[13px] text-slate-300 hover:bg-white/8">
            <Settings size={17} />
            Paramètres
          </Link>
        </div>
      </aside>

      {menuOpen && <button aria-label="Masquer l'arrière-plan du menu" onClick={() => setMenuOpen(false)} className="fixed inset-0 z-40 bg-slate-950/30 lg:hidden" />}

      <main className={`min-h-screen transition-[margin] duration-200 ${desktopSidebarOpen ? "lg:ml-[232px]" : "lg:ml-0"}`}>
        <header className="sticky top-0 z-30 flex h-[64px] items-center justify-between border-b border-[#E2E8F0] bg-white px-4 md:h-[76px] md:px-7">
          <div className="flex items-center gap-2 md:gap-4">
            <button onClick={() => { setMenuOpen(true); setDesktopSidebarOpen(true); }} className={`${desktopSidebarOpen ? "lg:hidden" : "lg:flex"} flex h-9 w-9 items-center justify-center rounded-md border border-[#E2E8F0] text-[#1E293B]`} aria-label="Ouvrir le menu"><Menu size={18} /></button>
            <span className="flex h-9 items-center rounded-md border border-[#E2E8F0] px-3 text-[13px] font-medium text-[#1E293B]">{exerciseName}</span>
            <button className="hidden h-9 items-center gap-2 rounded-md border border-[#E2E8F0] px-3 text-[13px] text-[#64748B] sm:flex">
              <Search size={15} />
              Recherche
            </button>
          </div>
          <div className="flex items-center gap-2 md:gap-5">
            <div className="hidden text-right xl:block">
              <div className="text-[12px] text-[#64748B]">Dernière actualisation</div>
              <div className="text-[12px] font-medium text-[#1E293B]">11/12/2026 à 11:00</div>
            </div>
            <button className="relative flex h-9 w-9 items-center justify-center text-[#64748B]" aria-label="Notifications">
              <Bell size={19} />
              <span className="absolute right-1 top-1 h-2 w-2 rounded-full border-2 border-white bg-[#F59E0B]" />
            </button>
            <button className="hidden items-center gap-2 border-l border-[#E2E8F0] pl-5 sm:flex">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#E8F7F1] text-[12px] font-semibold text-[#059669]">AD</div>
              <div className="text-left">
                <div className="text-[13px] font-medium text-[#1E293B]">Direction</div>
                <div className="text-[11px] text-[#64748B]">Administrateur</div>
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
