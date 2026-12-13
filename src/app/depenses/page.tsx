"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { CardLine, FilterSheet, MobileCardList, MonthPeriodBar, RecordCard, SearchRow, metricGridClass, primaryButtonClass, saveListScroll, useMonthPeriod, useQueryMemory, useRestoreScroll } from "@/components/responsive";
import { RowMenu } from "@/components/row-menu";
import { MetricCard, Section, StatusBadge } from "@/components/ui";
import { expenseLabel, formatDate, formatDt, statusTone } from "@/lib/finance";
import { useCan } from "@/lib/use-access";

type Expense = { id: string; designation: string; beneficiary?: string | null; toPayMillimes: number; paidMillimes: number; status: string; commitmentDate: string; predictedPaymentDate?: string | null; recurringExpenseId?: string | null; category?: { name: string }; project?: { name: string } | null };

const months = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];

function expenseMonth(item: Expense) {
  const date = new Date(item.predictedPaymentDate || item.commitmentDate);
  return { month: date.getUTCMonth() + 1, year: date.getUTCFullYear() };
}

function DepensesContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const filtre = searchParams.get("filtre");
  const canWrite = useCan("expenses:write");
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [notice, setNotice] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const { month, year, setMonth, setYear, shift } = useMonthPeriod();
  const [query, setQuery] = useQueryMemory("finbat-query:depenses");
  useRestoreScroll("depenses");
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
  const selected = inMonth.filter((item) => filtre === "payees" ? item.paidMillimes > 0 : true);
  const needle = query.trim().toLowerCase();
  const visible = needle ? selected.filter((item) => `${item.designation} ${item.category?.name ?? ""} ${item.beneficiary ?? ""}`.toLowerCase().includes(needle)) : selected;
  const engaged = inMonth.filter((item) => item.status !== "CANCELLED").reduce((sum, item) => sum + item.toPayMillimes, 0);
  const paid = inMonth.reduce((sum, item) => sum + item.paidMillimes, 0);
  function setFiltre(value: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (value) params.set("filtre", value); else params.delete("filtre");
    const search = params.toString();
    router.replace(search ? `/depenses?${search}` : "/depenses", { scroll: false });
  }

  return (
    <>
      <PageHeader mobile="none" title="Dépenses" description={`${months[month - 1]} ${year}`} action={canWrite ? <Link href="/depenses/nouvelle" className="flex h-9 items-center gap-2 rounded-md bg-[#059669] px-3 text-[13px] font-medium text-white"><Plus size={16} /> Nouvelle dépense</Link> : undefined} />
      <MonthPeriodBar month={month} year={year} years={years} onMonth={setMonth} onYear={setYear} onShift={shift} />
      <div className={`${metricGridClass} lg:grid-cols-3`}>
        <MetricCard href="/depenses" label="Dépenses engagées" value={formatDt(engaged)} detail="Montant à décaisser" accent="blue" />
        <MetricCard href="/depenses?filtre=payees" label="Montants payés" value={formatDt(paid)} detail="Paiements validés" accent="green" />
        <MetricCard href="/depenses" label="Soldes ouverts" value={formatDt(engaged - paid)} detail="Reste à payer" accent="red" />
      </div>
      {canWrite ? <div className="mb-3 lg:hidden"><Link href="/depenses/nouvelle" className={primaryButtonClass}><Plus size={16} /> Nouvelle dépense</Link></div> : null}
      <SearchRow value={query} onChange={setQuery} placeholder="Désignation, catégorie ou fournisseur" activeFilters={filtre ? 1 : 0} onFilter={() => setFiltersOpen(true)} />
      <FilterSheet open={filtersOpen} onClose={() => setFiltersOpen(false)} onReset={() => { setFiltre(""); setQuery(""); setFiltersOpen(false); }}>
        <label className="block text-[13px] font-medium text-[#64748B]">Sélection
          <select value={filtre ?? ""} onChange={(event) => setFiltre(event.target.value)} className="mt-1 h-11 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-[15px]">
            <option value="">Toutes les dépenses</option>
            <option value="payees">Dépenses payées</option>
          </select>
        </label>
      </FilterSheet>
      {notice && <p className="mb-4 text-[13px] text-[#DC3545]">{notice}</p>}
      <MobileCardList title={filtre === "payees" ? "Dépenses payées" : "Dépenses et engagements"} empty={visible.length === 0 ? <p className="py-8 text-center text-[13px] text-[#64748B]">Aucune dépense pour ce mois</p> : null}>
        {visible.map((item) => {
          const remaining = item.toPayMillimes - item.paidMillimes;
          const payDate = item.predictedPaymentDate || item.commitmentDate;
          return (
            <RecordCard key={item.id} href={`/depenses/${item.id}`} onNavigate={() => saveListScroll("depenses")} title={item.designation} badge={<StatusBadge label={expenseLabel(item.status)} tone={statusTone(item.status)} />}>
              <CardLine>{item.category?.name ?? "Sans catégorie"}{item.beneficiary ? ` · ${item.beneficiary}` : ""}</CardLine>
              <CardLine>{item.status === "PAID" ? "Payée le" : "Paiement prévu"} {formatDate(payDate)}{item.recurringExpenseId ? " · Récurrente" : ""}</CardLine>
              <CardLine>Total {formatDt(item.toPayMillimes)} · Payé {formatDt(item.paidMillimes)}</CardLine>
              <CardLine emphasize>Reste à payer {formatDt(remaining)}</CardLine>
            </RecordCard>
          );
        })}
      </MobileCardList>
      <Section title={filtre === "payees" ? "Dépenses payées" : "Dépenses et engagements"} className="hidden lg:block">
        <div className="grid min-w-[760px] grid-cols-12 border-b border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3 text-[12px] font-medium text-[#64748B]">
          <div className="col-span-3">Désignation</div><div className="col-span-2">Catégorie</div><div className="col-span-1">Projet</div><div className="col-span-2">À décaisser</div><div className="col-span-2">Payé</div><div className="col-span-1">Statut</div><div className="col-span-1 text-right">Actions</div>
        </div>
        {selected.length === 0 ? <div className="flex h-44 items-center justify-center text-[13px] text-[#64748B]">Aucune dépense pour ce mois</div> : selected.map((item) => (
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
