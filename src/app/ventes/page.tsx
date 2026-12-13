"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { PageHeader } from "@/components/page-header";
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
  invoices?: { id: string }[];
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
  const [month, setMonth] = useState(() => new Date().getMonth() + 1);
  const [year, setYear] = useState(() => new Date().getFullYear());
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
  const ht = inMonth.reduce((sum, sale) => sum + sale.htMillimes, 0);
  const ttc = inMonth.reduce((sum, sale) => sum + sale.ttcMillimes, 0);
  function shiftMonth(delta: number) {
    const next = new Date(Date.UTC(year, month - 1 + delta, 1));
    setMonth(next.getUTCMonth() + 1);
    setYear(next.getUTCFullYear());
  }

  return (
    <>
      <PageHeader title="Ventes" description={`${months[month - 1]} ${year} · ${formatDt(ht)} HT · ${formatDt(ttc)} TTC facturable`} action={canWrite ? <Link href="/ventes/nouvelle" className="flex h-9 items-center gap-2 rounded-md bg-[#059669] px-3 text-[13px] font-medium text-white"><Plus size={16} /> Nouvelle vente</Link> : undefined} />
      <div className="mb-4 flex items-end gap-2">
        <button type="button" onClick={() => shiftMonth(-1)} aria-label="Mois précédent" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-[#E2E8F0] bg-white text-[#1E293B] hover:bg-[#F8FAFC]"><ChevronLeft size={18} /></button>
        <div className="grid flex-1 grid-cols-2 gap-2 sm:max-w-[320px]">
          <label className="text-[12px] font-medium text-[#64748B]">Mois
            <select value={month} onChange={(event) => setMonth(Number(event.target.value))} suppressHydrationWarning className="mt-1 h-10 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-[13px] text-[#1E293B]">
              {months.map((label, index) => <option key={label} value={index + 1}>{label}</option>)}
            </select>
          </label>
          <label className="text-[12px] font-medium text-[#64748B]">Année
            <select value={year} onChange={(event) => setYear(Number(event.target.value))} suppressHydrationWarning className="mt-1 h-10 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-[13px] text-[#1E293B]">
              {years.map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>
        </div>
        <button type="button" onClick={() => shiftMonth(1)} aria-label="Mois suivant" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-[#E2E8F0] bg-white text-[#1E293B] hover:bg-[#F8FAFC]"><ChevronRight size={18} /></button>
      </div>
      {notice && <p className="mb-4 text-[13px] text-[#DC3545]">{notice}</p>}
      <Section title="Ventes réalisées">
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
