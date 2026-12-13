"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Search, SlidersHorizontal, X } from "lucide-react";

export const MONTHS = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];

const PERIOD_KEY = "finbat-month-period";

export function useMonthPeriod() {
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // sessionStorage n'est pas disponible au rendu serveur : la restauration suit l'hydratation.
    /* eslint-disable react-hooks/set-state-in-effect */
    try {
      const raw = sessionStorage.getItem(PERIOD_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { month?: number; year?: number };
        if (parsed.month && parsed.month >= 1 && parsed.month <= 12) setMonth(parsed.month);
        if (parsed.year && parsed.year > 1900 && parsed.year < 3000) setYear(parsed.year);
      }
    } catch {
      /* période locale ignorée */
    }
    setReady(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  useEffect(() => {
    if (!ready) return;
    sessionStorage.setItem(PERIOD_KEY, JSON.stringify({ month, year }));
  }, [month, year, ready]);

  function shift(delta: number) {
    const next = new Date(Date.UTC(year, month - 1 + delta, 1));
    setMonth(next.getUTCMonth() + 1);
    setYear(next.getUTCFullYear());
  }

  return { month, year, setMonth, setYear, shift };
}

export function useSessionValue(key: string, initial = "") {
  const [value, setValue] = useState(initial);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    // sessionStorage n'est pas disponible au rendu serveur : la restauration suit l'hydratation.
    /* eslint-disable react-hooks/set-state-in-effect */
    const saved = sessionStorage.getItem(key);
    if (saved !== null) setValue(saved);
    setReady(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [key]);
  useEffect(() => {
    if (ready) sessionStorage.setItem(key, value);
  }, [key, ready, value]);
  return [value, setValue] as const;
}

export function useQueryMemory(key: string) {
  return useSessionValue(key);
}

export function saveListScroll(key: string) {
  sessionStorage.setItem(`finbat-scroll:${key}`, String(window.scrollY));
}

export function useRestoreScroll(key: string) {
  useEffect(() => {
    const raw = sessionStorage.getItem(`finbat-scroll:${key}`);
    if (!raw) return;
    const y = Number(raw);
    if (!Number.isFinite(y)) return;
    requestAnimationFrame(() => window.scrollTo(0, y));
  }, [key]);
}

export function MonthPeriodBar({
  month,
  year,
  years,
  onMonth,
  onYear,
  onShift,
}: {
  month: number;
  year: number;
  years: number[];
  onMonth: (month: number) => void;
  onYear: (year: number) => void;
  onShift: (delta: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const listedYears = years.includes(year) ? years : [...years, year].sort((a, b) => a - b);

  return (
    <>
      <div className="mb-3 lg:hidden">
        <div className="flex h-11 items-center rounded-xl border border-[#E2E8F0] bg-white">
          <button type="button" onClick={() => onShift(-1)} aria-label="Mois précédent" className="flex h-11 w-11 shrink-0 items-center justify-center text-[#1E293B]"><ChevronLeft size={18} /></button>
          <button type="button" onClick={() => setOpen(true)} className="h-11 min-w-0 flex-1 text-[15px] font-semibold text-[#1E293B]">{MONTHS[month - 1]} {year}</button>
          <button type="button" onClick={() => onShift(1)} aria-label="Mois suivant" className="flex h-11 w-11 shrink-0 items-center justify-center text-[#1E293B]"><ChevronRight size={18} /></button>
        </div>
      </div>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end bg-slate-950/40 lg:hidden" onClick={() => setOpen(false)}>
          <div className="max-h-[85vh] w-full overflow-y-auto rounded-t-2xl bg-white p-4 pb-[max(16px,env(safe-area-inset-bottom))]" onClick={(event) => event.stopPropagation()} role="dialog" aria-label="Choisir le mois et l’année">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-[16px] font-semibold text-[#1E293B]">Période</h2>
              <button type="button" onClick={() => setOpen(false)} aria-label="Fermer" className="flex h-11 w-11 items-center justify-center"><X size={18} /></button>
            </div>
            <label className="block text-[13px] font-medium text-[#64748B]">Année
              <select value={year} onChange={(event) => onYear(Number(event.target.value))} className="mt-1 h-11 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-[15px] text-[#1E293B]">
                {listedYears.map((value) => <option key={value} value={value}>{value}</option>)}
              </select>
            </label>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {MONTHS.map((label, index) => (
                <button key={label} type="button" onClick={() => { onMonth(index + 1); setOpen(false); }} className={`h-11 rounded-xl text-[13px] ${month === index + 1 ? "bg-[#059669] font-semibold text-white" : "border border-[#E2E8F0] bg-white text-[#1E293B]"}`}>{label}</button>
              ))}
            </div>
          </div>
        </div>
      )}
      <div className="mb-4 hidden items-end gap-2 lg:flex">
        <button type="button" onClick={() => onShift(-1)} aria-label="Mois précédent" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-[#E2E8F0] bg-white text-[#1E293B] hover:bg-[#F8FAFC]"><ChevronLeft size={18} /></button>
        <div className="grid max-w-[320px] flex-1 grid-cols-2 gap-2">
          <label className="text-[12px] font-medium text-[#64748B]">Mois
            <select value={month} onChange={(event) => onMonth(Number(event.target.value))} suppressHydrationWarning className="mt-1 h-10 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-[13px] text-[#1E293B]">
              {MONTHS.map((label, index) => <option key={label} value={index + 1}>{label}</option>)}
            </select>
          </label>
          <label className="text-[12px] font-medium text-[#64748B]">Année
            <select value={year} onChange={(event) => onYear(Number(event.target.value))} suppressHydrationWarning className="mt-1 h-10 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-[13px] text-[#1E293B]">
              {listedYears.map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>
        </div>
        <button type="button" onClick={() => onShift(1)} aria-label="Mois suivant" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-[#E2E8F0] bg-white text-[#1E293B] hover:bg-[#F8FAFC]"><ChevronRight size={18} /></button>
      </div>
    </>
  );
}

export function RecordCard({
  href,
  title,
  badge,
  children,
  extra,
  onNavigate,
}: {
  href: string;
  title: string;
  badge?: React.ReactNode;
  children: React.ReactNode;
  extra?: React.ReactNode;
  onNavigate?: () => void;
}) {
  return (
    <article className="relative rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-3 pr-8">
      <Link href={href} onClick={onNavigate} className="block min-w-0 text-inherit">
        <div className="flex items-start justify-between gap-2">
          <h3 className="min-w-0 flex-1 break-words text-[15px] font-semibold leading-snug text-[#1E293B]">{title}</h3>
          {badge ? <span className="max-w-[46%] shrink-0">{badge}</span> : null}
        </div>
        <div className="mt-1 space-y-0.5 break-words text-[13px] leading-snug text-[#64748B]">{children}</div>
      </Link>
      {extra ? <div className="relative z-10 mt-1">{extra}</div> : null}
      <ChevronRight size={18} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[#94A3B8]" aria-hidden="true" />
    </article>
  );
}

export function CardLine({ children, emphasize = false }: { children: React.ReactNode; emphasize?: boolean }) {
  return <p className={emphasize ? "text-[14px] font-semibold text-[#1E293B]" : "text-[13px] text-[#64748B]"}>{children}</p>;
}

export function SearchRow({
  value,
  onChange,
  placeholder,
  activeFilters = 0,
  onFilter,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  activeFilters?: number;
  onFilter?: () => void;
}) {
  return (
    <div className="mb-3 flex items-center gap-2 lg:hidden">
      <label className="relative min-w-0 flex-1">
        <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#94A3B8]" />
        <input value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} aria-label={placeholder} className="h-11 w-full rounded-xl border border-[#E2E8F0] bg-white pl-9 pr-3 text-[16px] text-[#1E293B]" />
      </label>
      {onFilter ? (
        <button type="button" onClick={onFilter} aria-label={activeFilters > 0 ? `Filtres, ${activeFilters} actifs` : "Filtres"} className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#E2E8F0] bg-white text-[#1E293B]">
          <SlidersHorizontal size={18} />
          {activeFilters > 0 ? <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#059669] px-1 text-[11px] font-semibold text-white">{activeFilters}</span> : null}
        </button>
      ) : null}
    </div>
  );
}

export function FilterSheet({
  open,
  title = "Filtres",
  onClose,
  onReset,
  children,
}: {
  open: boolean;
  title?: string;
  onClose: () => void;
  onReset: () => void;
  children: React.ReactNode;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end bg-slate-950/40 lg:hidden" onClick={onClose}>
      <div className="max-h-[85vh] w-full overflow-y-auto rounded-t-2xl bg-white p-4 pb-[max(16px,env(safe-area-inset-bottom))]" onClick={(event) => event.stopPropagation()} role="dialog" aria-label={title}>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-[16px] font-semibold text-[#1E293B]">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Fermer les filtres" className="flex h-11 w-11 items-center justify-center"><X size={18} /></button>
        </div>
        <div className="space-y-3">{children}</div>
        <div className="mt-4 flex gap-2">
          <button type="button" onClick={onReset} className="h-11 flex-1 rounded-xl border border-[#E2E8F0] text-[14px] font-medium text-[#1E293B]">Réinitialiser les filtres</button>
          <button type="button" onClick={onClose} className="h-11 flex-1 rounded-xl bg-[#059669] text-[14px] font-medium text-white">Appliquer</button>
        </div>
      </div>
    </div>
  );
}

export function MobileCardList({ title, children, empty }: { title: string; children: React.ReactNode; empty?: React.ReactNode }) {
  return (
    <section className="lg:hidden">
      <h2 className="mb-2.5 text-[16px] font-semibold text-[#1E293B]">{title}</h2>
      <div className="space-y-2.5">{children}</div>
      {empty}
    </section>
  );
}

export const metricGridClass = "mb-3 grid grid-cols-2 gap-2.5 max-[340px]:grid-cols-1 lg:mb-4 lg:gap-4";
export const primaryButtonClass = "flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#059669] px-3 text-[14px] font-medium text-white lg:h-9 lg:w-auto lg:text-[13px]";
