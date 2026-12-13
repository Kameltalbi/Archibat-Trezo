"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { RowMenu } from "@/components/row-menu";
import { MetricCard, Section, StatusBadge } from "@/components/ui";
import { expenseLabel, formatDt, statusTone } from "@/lib/finance";
import { useCan } from "@/lib/use-access";

type Expense = { id: string; designation: string; toPayMillimes: number; paidMillimes: number; status: string; commitmentDate: string; predictedPaymentDate?: string | null; category?: { name: string }; project?: { name: string } | null };

const months = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];

function expenseMonth(item: Expense) {
  const date = new Date(item.predictedPaymentDate || item.commitmentDate);
  return { month: date.getUTCMonth() + 1, year: date.getUTCFullYear() };
}

function DepensesContent() {
  const filtre = useSearchParams().get("filtre");
  const canWrite = useCan("expenses:write");
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [notice, setNotice] = useState("");
  const [month, setMonth] = useState(() => new Date().getMonth() + 1);
  const [year, setYear] = useState(() => new Date().getFullYear());
  function load() { void fetch("/api/v1/expenses?vue=liste").then((response) => response.ok ? response.json() : []).then(setExpenses); }
  useEffect(() => { load(); }, []);
  async function remove(item: Expense) {
    if (!window.confirm(`Supprimer la dépense « ${item.designation} » et ses paiements ?`)) return;
    const response = await fetch(`/api/v1/expenses?id=${item.id}`, { method: "DELETE" });
    if (!response.ok) { setNotice((await response.json()).error ?? "Suppression impossible."); return; }
    setNotice("");
    load();
  }
  const years = [...new Set([year, ...expenses.map((item) => expenseMonth(item).year)])].sort((a, b) => a - b);
  const inMonth = expenses.filter((item) => { const period = expenseMonth(item); return period.month === month && period.year === year; });
  const visible = inMonth.filter((item) => filtre === "payees" ? item.paidMillimes > 0 : true);
  const engaged = inMonth.filter((item) => item.status !== "CANCELLED").reduce((sum, item) => sum + item.toPayMillimes, 0);
  const paid = inMonth.reduce((sum, item) => sum + item.paidMillimes, 0);
  function shiftMonth(delta: number) {
    const next = new Date(Date.UTC(year, month - 1 + delta, 1));
    setMonth(next.getUTCMonth() + 1);
    setYear(next.getUTCFullYear());
  }

  return (
    <>
      <PageHeader title="Dépenses" description={`${months[month - 1]} ${year}`} action={canWrite ? <Link href="/depenses/nouvelle" className="flex h-9 items-center gap-2 rounded-md bg-[#059669] px-3 text-[13px] font-medium text-white"><Plus size={16} /> Nouvelle dépense</Link> : undefined} />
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
      <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <MetricCard href="/depenses" label="Dépenses engagées" value={formatDt(engaged)} detail="Montant à décaisser" accent="blue" />
        <MetricCard href="/depenses?filtre=payees" label="Montants payés" value={formatDt(paid)} detail="Paiements validés" accent="green" />
        <MetricCard href="/depenses" label="Soldes ouverts" value={formatDt(engaged - paid)} detail="Reste à payer" accent="red" />
      </div>
      {notice && <p className="mb-4 text-[13px] text-[#DC3545]">{notice}</p>}
      <Section title={filtre === "payees" ? "Dépenses payées" : "Dépenses et engagements"}>
        <div className="grid min-w-[760px] grid-cols-12 border-b border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3 text-[12px] font-medium text-[#64748B]">
          <div className="col-span-3">Désignation</div><div className="col-span-2">Catégorie</div><div className="col-span-1">Projet</div><div className="col-span-2">À décaisser</div><div className="col-span-2">Payé</div><div className="col-span-1">Statut</div><div className="col-span-1 text-right">Actions</div>
        </div>
        {visible.length === 0 ? <div className="flex h-44 items-center justify-center text-[13px] text-[#64748B]">Aucune dépense pour ce mois</div> : visible.map((item) => (
          <div key={item.id} className="grid min-w-[760px] grid-cols-12 items-center border-b border-[#E2E8F0] px-5 py-3 text-[13px] text-[#1E293B] hover:bg-[#F8FAFC]">
            <Link href={`/depenses/${item.id}`} className="contents">
              <div className="col-span-3 font-medium">{item.designation}</div>
              <div className="col-span-2">{item.category?.name}</div>
              <div className="col-span-1">{item.project?.name || "—"}</div>
              <div className="col-span-2 tabular-nums">{formatDt(item.toPayMillimes)}</div>
              <div className="col-span-2 tabular-nums">{formatDt(item.paidMillimes)}</div>
              <div className="col-span-1"><StatusBadge label={expenseLabel(item.status)} tone={statusTone(item.status)} /></div>
            </Link>
            <div className="col-span-1">
              <RowMenu label={`Actions pour ${item.designation}`} actions={[
                { label: "Voir", href: `/depenses/${item.id}` },
                ...(canWrite ? [
                  { label: "Modifier", href: `/depenses/${item.id}/modifier` },
                  ...(item.status !== "CANCELLED" && item.paidMillimes < item.toPayMillimes ? [{ label: "Payée", href: `/depenses/${item.id}#paiement` }] : []),
                  { label: "Enregistrer un paiement", href: `/depenses/${item.id}#paiement` },
                  { label: "Supprimer", danger: true, onSelect: () => void remove(item) },
                ] : []),
              ]} />
            </div>
          </div>
        ))}
      </Section>
    </>
  );
}

export default function DepensesPage() {
  return <Suspense fallback={<p className="text-[13px] text-[#64748B]">Chargement des dépenses…</p>}><DepensesContent /></Suspense>;
}
