"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Plus } from "lucide-react";
import { CoveragePanel } from "@/components/coverage-panel";
import { PageHeader } from "@/components/page-header";
import { CardLine, FilterSheet, MobileCardList, MonthPeriodBar, RecordCard, SearchRow, metricGridClass, primaryButtonClass, saveListScroll, useMonthPeriod, useQueryMemory, useRestoreScroll } from "@/components/responsive";
import { RowMenu } from "@/components/row-menu";
import { MetricCard, Section, StatusBadge } from "@/components/ui";
import { canView } from "@/lib/access";
import { dayStamp, formatDate, formatDt, invoiceLabel, remainingMillimes, statusTone } from "@/lib/finance";
import { useAccess, useCan } from "@/lib/use-access";

type Invoice = {
  id: string;
  number: string;
  ttcMillimes: number;
  receivedMillimes: number;
  withholdingMillimes: number;
  dueDate: string;
  status: string;
  client?: { name: string } | null;
  sale?: { id: string } | null;
  payments?: { status: string }[];
};

const months = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];
const filtreOptions = [
  { id: "", label: "Toutes les créances" },
  { id: "ouvertes", label: "Créances ouvertes" },
  { id: "echues", label: "Créances échues" },
  { id: "attente", label: "Effets non encaissés" },
];

function invoiceMonth(item: Invoice) {
  const date = new Date(item.dueDate);
  return { month: date.getUTCMonth() + 1, year: date.getUTCFullYear() };
}

function RecouvrementContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const filtre = searchParams.get("filtre");
  const gate = useAccess();
  const canWrite = useCan("collections:write");
  const showCoverage = gate.ready && canView(gate.access, "dashboard") && canView(gate.access, "treasury") && canView(gate.access, "collections") && canView(gate.access, "expenses");
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [notice, setNotice] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const { month, year, setMonth, setYear, shift } = useMonthPeriod();
  const [query, setQuery] = useQueryMemory("finbat-query:recouvrement");
  useRestoreScroll("recouvrement");
  function load() { void fetch("/api/v1/invoices?vue=liste").then((response) => response.ok ? response.json() : []).then(setInvoices); }
  useEffect(() => { load(); }, []);
  async function remove(item: Invoice) {
    if (!window.confirm(`Supprimer la facture ${item.number} et ses règlements ?`)) return;
    const response = await fetch(`/api/v1/invoices?id=${item.id}`, { method: "DELETE" });
    if (!response.ok) { setNotice((await response.json()).error ?? "Suppression impossible."); return; }
    setNotice("");
    load();
  }
  const today = new Date();
  const years = [...new Set([year, ...invoices.map((item) => invoiceMonth(item).year)])].sort((a, b) => a - b);
  const inMonth = invoices.filter((item) => { const period = invoiceMonth(item); return period.month === month && period.year === year; });
  const selected = inMonth.filter((item) => {
    const remaining = remainingMillimes(item.ttcMillimes, item.receivedMillimes, item.withholdingMillimes);
    if (filtre === "ouvertes" && remaining <= 0) return false;
    if (filtre === "echues" && !(remaining > 0 && dayStamp(item.dueDate) < dayStamp(today))) return false;
    if (filtre === "attente" && !item.payments?.some((payment) => payment.status === "PENDING")) return false;
    return true;
  });
  const needle = query.trim().toLowerCase();
  const visible = needle ? selected.filter((item) => `${item.client?.name ?? ""} ${item.number}`.toLowerCase().includes(needle)) : selected;
  const openAmount = inMonth.reduce((sum, item) => sum + Math.max(0, remainingMillimes(item.ttcMillimes, item.receivedMillimes, item.withholdingMillimes)), 0);
  const overdueAmount = inMonth.filter((item) => dayStamp(item.dueDate) < dayStamp(today)).reduce((sum, item) => sum + Math.max(0, remainingMillimes(item.ttcMillimes, item.receivedMillimes, item.withholdingMillimes)), 0);
  const titles: Record<string, string> = { ouvertes: "Créances ouvertes", echues: "Créances échues", attente: "Effets non encaissés" };
  function setFiltre(value: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (value) params.set("filtre", value); else params.delete("filtre");
    const search = params.toString();
    router.replace(search ? `/recouvrement?${search}` : "/recouvrement", { scroll: false });
  }
  const register = canWrite ? <Link href="/recouvrement/nouveau" className={primaryButtonClass}><Plus size={16} /> Enregistrer un règlement</Link> : null;

  return (
    <>
      <PageHeader mobile="none" title="Recouvrement" description={`${months[month - 1]} ${year}${filtre && titles[filtre] ? ` · ${titles[filtre]}` : ""}`} action={canWrite ? <Link href="/recouvrement/nouveau" className="flex h-9 items-center gap-2 rounded-md bg-[#059669] px-3 text-[13px] font-medium text-white"><Plus size={16} /> Enregistrer un règlement</Link> : undefined} />
      <MonthPeriodBar month={month} year={year} years={years} onMonth={setMonth} onYear={setYear} onShift={shift} />
      <div className={metricGridClass}>
        <MetricCard href="/recouvrement?filtre=ouvertes" label="Créances ouvertes" value={formatDt(openAmount)} detail="Solde restant" accent="blue" />
        <MetricCard href="/recouvrement?filtre=echues" label="Créances échues" value={formatDt(overdueAmount)} detail="Échéance dépassée" accent="red" />
      </div>
      {showCoverage ? <div className="mb-4"><CoveragePanel month={month} year={year} /></div> : null}
      {register ? <div className="mb-3 lg:hidden">{register}</div> : null}
      <SearchRow value={query} onChange={setQuery} placeholder="Client ou facture" activeFilters={filtre ? 1 : 0} onFilter={() => setFiltersOpen(true)} />
      <FilterSheet open={filtersOpen} onClose={() => setFiltersOpen(false)} onReset={() => { setFiltre(""); setQuery(""); setFiltersOpen(false); }}>
        <label className="block text-[13px] font-medium text-[#64748B]">Sélection
          <select value={filtre ?? ""} onChange={(event) => setFiltre(event.target.value)} className="mt-1 h-11 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-[15px]">
            {filtreOptions.map((option) => <option key={option.id || "toutes"} value={option.id}>{option.label}</option>)}
          </select>
        </label>
      </FilterSheet>
      {notice && <p className="mb-4 text-[13px] text-[#DC3545]">{notice}</p>}
      <MobileCardList title="Créances clients" empty={visible.length === 0 ? <p className="py-8 text-center text-[13px] text-[#64748B]">{inMonth.length === 0 ? "Aucune créance pour ce mois" : "Aucune facture dans cette sélection"}</p> : null}>
        {visible.map((item) => {
          const remaining = remainingMillimes(item.ttcMillimes, item.receivedMillimes, item.withholdingMillimes);
          return (
            <RecordCard key={item.id} href={`/recouvrement/${item.id}`} onNavigate={() => saveListScroll("recouvrement")} title={item.client?.name || "Client non renseigné"} badge={<StatusBadge label={invoiceLabel(item.status)} tone={statusTone(item.status)} />}>
              <CardLine><span className="font-medium text-[#059669]">{item.number}</span> · Échéance {formatDate(item.dueDate)}</CardLine>
              <CardLine>Total TTC {formatDt(item.ttcMillimes)}</CardLine>
              <CardLine emphasize>Reste à encaisser {formatDt(remaining)}</CardLine>
            </RecordCard>
          );
        })}
      </MobileCardList>
      <Section title={titles[filtre ?? ""] ?? "Liste des créances"} className="hidden lg:block">
        <div className="grid min-w-[760px] grid-cols-12 border-b border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3 text-[12px] font-medium text-[#64748B]">
          <div className="col-span-2">Client</div><div className="col-span-2">Facture</div><div className="col-span-2">Montant TTC</div><div className="col-span-2">Échéance</div><div className="col-span-2">Solde</div><div className="col-span-1">Statut</div><div className="col-span-1 text-right">Actions</div>
        </div>
        {selected.length === 0 ? <div className="flex h-44 items-center justify-center text-[13px] text-[#64748B]">{inMonth.length === 0 ? "Aucune créance pour ce mois" : "Aucune facture dans cette sélection"}</div> : selected.map((item) => (
          <div key={item.id} className="grid min-w-[760px] grid-cols-12 items-center border-b border-[#E2E8F0] px-5 py-3 text-[13px] text-[#1E293B] hover:bg-[#F8FAFC]">
            <Link href={`/recouvrement/${item.id}`} className="contents">
              <div className="col-span-2 font-medium">{item.client?.name}</div>
              <div className="col-span-2 text-[#059669]">{item.number}</div>
              <div className="col-span-2 tabular-nums">{formatDt(item.ttcMillimes)}</div>
              <div className="col-span-2">{formatDate(item.dueDate)}</div>
              <div className="col-span-2 tabular-nums">{formatDt(remainingMillimes(item.ttcMillimes, item.receivedMillimes, item.withholdingMillimes))}</div>
              <div className="col-span-1"><StatusBadge label={invoiceLabel(item.status)} tone={statusTone(item.status)} /></div>
            </Link>
            <div className="col-span-1">
              <RowMenu label={`Actions pour ${item.number}`} actions={[
                { label: "Voir le suivi", href: `/recouvrement/${item.id}` },
                ...(item.sale ? [{ label: "Voir la vente", href: `/ventes/${item.sale.id}` }] : []),
                ...(canWrite ? [
                  { label: "Modifier", href: `/recouvrement/${item.id}/modifier` },
                  { label: "Enregistrer un règlement", href: `/recouvrement/nouveau?facture=${item.id}` },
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

export default function RecouvrementPage() {
  return <Suspense fallback={<p className="text-[13px] text-[#64748B]">Chargement du recouvrement…</p>}><RecouvrementContent /></Suspense>;
}
