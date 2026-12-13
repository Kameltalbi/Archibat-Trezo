"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { CardLine, FilterSheet, MobileCardList, MonthPeriodBar, RecordCard, SearchRow, primaryButtonClass, saveListScroll, useMonthPeriod, useQueryMemory, useRestoreScroll, useSessionValue } from "@/components/responsive";
import { RowMenu } from "@/components/row-menu";
import { Section, StatusBadge } from "@/components/ui";
import { formatDate, formatDt, inPeriod, saleLabel, statusTone } from "@/lib/finance";
import { useCan, useExercise } from "@/lib/use-access";

type Sale = {
  id: string;
  designation: string;
  htMillimes: number;
  ttcMillimes: number;
  saleDate: string;
  status: string;
  client?: { name: string } | null;
  invoices?: { id: string; number?: string }[];
};

const months = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];

function saleMonth(sale: Sale) {
  const date = new Date(sale.saleDate);
  return { month: date.getUTCMonth() + 1, year: date.getUTCFullYear() };
}

export default function VentesPage() {
  const canWrite = useCan("sales:write");
  const exercise = useExercise();
  const [sales, setSales] = useState<Sale[]>([]);
  const [notice, setNotice] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const { month, year, setMonth, setYear, shift } = useMonthPeriod();
  const [query, setQuery] = useQueryMemory("finbat-query:ventes");
  const [statusFilter, setStatusFilter] = useSessionValue("finbat-filter:ventes");
  useRestoreScroll("ventes");
  function load() { void fetch("/api/v1/sales?vue=liste").then((response) => response.ok ? response.json() : []).then(setSales); }
  useEffect(() => { load(); }, []);
  async function remove(sale: Sale) {
    if (!window.confirm(`Supprimer la vente « ${sale.designation} » et sa facture liée ?`)) return;
    const response = await fetch(`/api/v1/sales?id=${sale.id}`, { method: "DELETE" });
    if (!response.ok) { setNotice((await response.json()).error ?? "Suppression impossible."); return; }
    setNotice("");
    load();
  }
  const years = [...new Set([year, ...sales.map((sale) => saleMonth(sale).year)])].sort((a, b) => a - b);
  const inMonth = sales.filter((sale) => {
    const period = saleMonth(sale);
    return period.month === month && period.year === year && (!exercise || inPeriod(sale.saleDate, exercise.startDate, exercise.endDate));
  });
  const selected = statusFilter ? inMonth.filter((sale) => sale.status === statusFilter) : inMonth;
  const needle = query.trim().toLowerCase();
  const visible = needle ? selected.filter((sale) => `${sale.client?.name ?? ""} ${sale.designation} ${sale.invoices?.[0]?.number ?? ""}`.toLowerCase().includes(needle)) : selected;
  const ht = inMonth.reduce((sum, sale) => sum + sale.htMillimes, 0);
  const ttc = inMonth.reduce((sum, sale) => sum + sale.ttcMillimes, 0);

  return (
    <>
      <PageHeader mobile="none" title="Ventes" description={`${months[month - 1]} ${year} · ${formatDt(ht)} HT · ${formatDt(ttc)} TTC facturable`} action={canWrite ? <Link href="/ventes/nouvelle" className="flex h-9 items-center gap-2 rounded-md bg-[#059669] px-3 text-[13px] font-medium text-white"><Plus size={16} /> Nouvelle vente</Link> : undefined} />
      <MonthPeriodBar month={month} year={year} years={years} onMonth={setMonth} onYear={setYear} onShift={shift} />
      {canWrite ? <div className="mb-3 lg:hidden"><Link href="/ventes/nouvelle" className={primaryButtonClass}><Plus size={16} /> Nouvelle vente</Link></div> : null}
      <SearchRow value={query} onChange={setQuery} placeholder="Client, désignation ou facture" activeFilters={statusFilter ? 1 : 0} onFilter={() => setFiltersOpen(true)} />
      <FilterSheet open={filtersOpen} onClose={() => setFiltersOpen(false)} onReset={() => { setStatusFilter(""); setQuery(""); setFiltersOpen(false); }}>
        <label className="block text-[13px] font-medium text-[#64748B]">Statut
          <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="mt-1 h-11 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-[15px]">
            <option value="">Tous les statuts</option>
            <option value="CONFIRMED">Confirmée</option>
            <option value="INVOICED">Facturée</option>
            <option value="CANCELLED">Annulée</option>
          </select>
        </label>
      </FilterSheet>
      {notice && <p className="mb-4 text-[13px] text-[#DC3545]">{notice}</p>}
      <MobileCardList title="Ventes réalisées" empty={visible.length === 0 ? <p className="py-8 text-center text-[13px] text-[#64748B]">Aucune vente pour ce mois</p> : null}>
        {visible.map((sale) => (
          <RecordCard key={sale.id} href={`/ventes/${sale.id}`} onNavigate={() => saveListScroll("ventes")} title={sale.client?.name ?? "Sans client"} badge={<StatusBadge label={saleLabel(sale.status)} tone={statusTone(sale.status)} />}>
            <CardLine>{sale.designation}</CardLine>
            <CardLine>Date {formatDate(sale.saleDate)}{sale.invoices?.[0]?.number ? ` · ${sale.invoices[0].number}` : ""}</CardLine>
            <CardLine>Montant HT {formatDt(sale.htMillimes)}</CardLine>
            <CardLine emphasize>Montant TTC {formatDt(sale.ttcMillimes)}</CardLine>
          </RecordCard>
        ))}
      </MobileCardList>
      <Section title="Ventes réalisées" className="hidden lg:block">
        <div className="grid min-w-[760px] grid-cols-12 border-b border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3 text-[12px] font-medium text-[#64748B]">
          <div className="col-span-3">Client</div><div className="col-span-2">Désignation</div><div className="col-span-2">HT</div><div className="col-span-2">TTC</div><div className="col-span-1">Date</div><div className="col-span-1">Statut</div><div className="col-span-1 text-right">Actions</div>
        </div>
        {inMonth.length === 0 ? <div className="flex h-44 items-center justify-center text-[13px] text-[#64748B]">Aucune vente pour ce mois</div> : inMonth.map((sale) => (
          <div key={sale.id} className="grid min-w-[760px] grid-cols-12 items-center border-b border-[#E2E8F0] px-5 py-3 text-[13px] text-[#1E293B] hover:bg-[#F8FAFC]">
            <Link href={`/ventes/${sale.id}`} className="contents">
              <div className="col-span-3 font-medium">{sale.client?.name ?? "Sans client"}</div>
              <div className="col-span-2">{sale.designation}</div>
              <div className="col-span-2 tabular-nums">{formatDt(sale.htMillimes)}</div>
              <div className="col-span-2 tabular-nums">{formatDt(sale.ttcMillimes)}</div>
              <div className="col-span-1">{formatDate(sale.saleDate)}</div>
              <div className="col-span-1"><StatusBadge label={saleLabel(sale.status)} tone={statusTone(sale.status)} /></div>
            </Link>
            <div className="col-span-1">
              <RowMenu label={`Actions pour ${sale.designation}`} actions={[
                { label: "Voir", href: `/ventes/${sale.id}` },
                ...(sale.invoices?.[0] ? [{ label: "Ouvrir le recouvrement", href: `/recouvrement/${sale.invoices[0].id}` }] : []),
                ...(canWrite ? [{ label: "Modifier", href: `/ventes/${sale.id}/modifier` }, { label: "Supprimer", danger: true, onSelect: () => void remove(sale) }] : []),
              ]} />
            </div>
          </div>
        ))}
      </Section>
    </>
  );
}
