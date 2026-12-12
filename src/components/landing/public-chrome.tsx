"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";

const LINKS = [
  { href: "/#fonctionnalites", label: "Fonctionnalités" },
  { href: "/#avantages", label: "Avantages" },
  { href: "/#faq", label: "FAQ" },
];

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <img src="/brand/finbat.png" alt="FinBât" className={compact ? "h-7 w-auto" : "h-9 w-auto"} />
  );
}

export function PublicHeader({ onDemo }: { onDemo?: () => void }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <header className="sticky top-0 z-40 border-b border-[#E7EEE9] bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-[72px] w-full max-w-[1180px] items-center justify-between gap-3 px-5 sm:px-8">
        <Link href="/" aria-label="FinBât, accueil" onClick={() => setOpen(false)}>
          <Logo />
        </Link>
        <nav className="hidden items-center gap-7 lg:flex" aria-label="Navigation">
          {LINKS.map((link) => (
            <Link key={link.href} href={link.href} className="text-[14px] font-medium text-[#3E5248] hover:text-[#163042]">{link.label}</Link>
          ))}
        </nav>
        <div className="flex items-center gap-2 sm:gap-3">
          <Link href="/inscription" className="hidden h-10 items-center px-2 text-[14px] font-medium text-[#163042] md:inline-flex">S’inscrire</Link>
          <Link href="/connexion" className="hidden h-10 items-center px-2 text-[14px] font-medium text-[#163042] md:inline-flex">Se connecter</Link>
          <DemoControl onDemo={onDemo} className="inline-flex h-10 items-center rounded-full bg-[#149447] px-3 text-[13px] font-semibold text-white hover:bg-[#0F7A3A] sm:px-4 sm:text-[14px]">
            <span className="sm:hidden">Démo</span>
            <span className="hidden sm:inline">Demander une démo</span>
          </DemoControl>
          <button type="button" className="flex h-10 w-10 items-center justify-center rounded-full border border-[#E1EAE4] text-[#163042] lg:hidden" aria-expanded={open} aria-controls="menu-public" aria-label={open ? "Fermer le menu" : "Ouvrir le menu"} onClick={() => setOpen((value) => !value)}>
            {open ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </div>
      {open && (
        <nav id="menu-public" className="border-t border-[#E7EEE9] bg-white px-5 py-4 lg:hidden" aria-label="Navigation mobile">
          <div className="mx-auto flex max-w-[1180px] flex-col gap-1">
            {LINKS.map((link) => (
              <Link key={link.href} href={link.href} onClick={() => setOpen(false)} className="rounded-lg px-2 py-3 text-[16px] font-medium text-[#163042]">{link.label}</Link>
            ))}
            <Link href="/inscription" onClick={() => setOpen(false)} className="rounded-lg px-2 py-3 text-[16px] font-medium text-[#163042]">S’inscrire</Link>
            <Link href="/connexion" onClick={() => setOpen(false)} className="rounded-lg px-2 py-3 text-[16px] font-medium text-[#163042]">Se connecter</Link>
            <DemoControl onDemo={onDemo ? () => { setOpen(false); onDemo(); } : undefined} className="mt-2 inline-flex h-11 items-center justify-center rounded-full bg-[#149447] px-4 text-[15px] font-semibold text-white">
              Demander une démo
            </DemoControl>
          </div>
        </nav>
      )}
    </header>
  );
}

export function DemoControl({ onDemo, className, children }: { onDemo?: () => void; className: string; children: React.ReactNode }) {
  if (!onDemo) {
    return <Link href="/?demo=1" className={className}>{children}</Link>;
  }
  return <button type="button" onClick={onDemo} className={className}>{children}</button>;
}

export function PublicFooter({ year }: { year: number }) {
  return (
    <footer className="border-t border-[#E7EEE9] bg-white">
      <div className="mx-auto grid w-full max-w-[1180px] gap-8 px-5 py-10 sm:px-8 md:grid-cols-[1.3fr_1fr]">
        <div>
          <Logo />
          <p className="mt-3 max-w-sm text-[14px] leading-6 text-[#5E7068]">FinBât, une solution Archibat pour le suivi financier des entreprises du bâtiment.</p>
          <p className="mt-4 text-[13px] leading-6 text-[#5E7068]">
            <a href="https://archibat.info" className="font-medium text-[#0E7A3C] hover:underline" target="_blank" rel="noopener noreferrer">Site officiel Archibat</a>
            <span className="mx-2 text-[#C5D1CB]">·</span>
            <a href="mailto:contact@archibat.info" className="hover:underline">contact@archibat.info</a>
          </p>
          <p className="mt-1 text-[13px] leading-6 text-[#5E7068]">Espace Tunis, immeuble H, bureau B3-1, Montplaisir, Tunis 1073</p>
        </div>
        <nav className="grid grid-cols-2 gap-2 text-[14px] text-[#3E5248]" aria-label="Pied de page">
          <Link href="/#fonctionnalites" className="py-1 hover:text-[#163042]">Fonctionnalités</Link>
          <Link href="/#avantages" className="py-1 hover:text-[#163042]">Avantages</Link>
          <Link href="/#faq" className="py-1 hover:text-[#163042]">FAQ</Link>
          <Link href="/inscription" className="py-1 hover:text-[#163042]">S’inscrire</Link>
          <Link href="/connexion" className="py-1 hover:text-[#163042]">Se connecter</Link>
          <Link href="/mentions-legales" className="py-1 hover:text-[#163042]">Mentions légales</Link>
          <Link href="/confidentialite" className="py-1 hover:text-[#163042]">Confidentialité</Link>
        </nav>
      </div>
      <div className="border-t border-[#E7EEE9]">
        <p className="mx-auto w-full max-w-[1180px] px-5 py-4 text-[12px] text-[#7B8B84] sm:px-8">© {year} Archibat. Tous droits réservés.</p>
      </div>
    </footer>
  );
}
