"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { RowMenu } from "@/components/row-menu";
import { MetricCard, Section, StatusBadge } from "@/components/ui";
import { dayStamp, formatDate, formatDt, invoiceLabel, remainingMillimes, statusTone } from "@/lib/finance";
import { useCan } from "@/lib/use-access";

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

function invoiceMonth(item: Invoice) {
  const date = new Date(item.dueDate);
  return { month: date.getUTCMonth() + 1, year: date.getUTCFullYear() };
}

function RecouvrementContent() {
  const filtre = useSearchParams().get("filtre");
  const canWrite = useCan("collections:write");
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [notice, setNotice] = useState("");
  const [month, setMonth] = useState(() => new Date().getMonth() + 1);
  const [year, setYear] = useState(() => new Date().getFullYear());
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
  const visible = inMonth.filter((item) => {
    const remaining = remainingMillimes(item.ttcMillimes, item.receivedMillimes, item.withholdingMillimes);
    if (filtre === "ouvertes") return remaining > 0;
    if (filtre === "echues") return remaining > 0 && dayStamp(item.dueDate) < dayStamp(today);
    if (filtre === "attente") return item.payments?.some((payment) => payment.status === "PENDING");
    return true;
  });
  const openAmount = inMonth.reduce((sum, item) => sum + Math.max(0, remainingMillimes(item.ttcMillimes, item.receivedMillimes, item.withholdingMillimes)), 0);
  const overdueAmount = inMonth.filter((item) => dayStamp(item.dueDate) < dayStamp(today)).reduce((sum, item) => sum + Math.max(0, remainingMillimes(item.ttcMillimes, item.receivedMillimes, item.withholdingMillimes)), 0);
  const titles: Record<string, string> = { ouvertes: "Créances ouvertes", echues: "Créances échues", attente: "Effets non encaissés" };
  function shiftMonth(delta: number) {
    const next = new Date(Date.UTC(year, month - 1 + delta, 1));
    setMonth(next.getUTCMonth() + 1);
    setYear(next.getUTCFullYear());
  }

  return (
    <>
      <PageHeader title="Recouvrement" description={`${months[month - 1]} ${year}${filtre && titles[filtre] ? ` · ${titles[filtre]}` : ""}`} action={canWrite ? <Link href="/recouvrement/nouveau" className="flex h-9 items-center gap-2 rounded-md bg-[#059669] px-3 text-[13px] font-medium text-white"><Plus size={16} /> Enregistrer un règlement</Link> : undefined} />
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
      <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <MetricCard href="/recouvrement?filtre=ouvertes" label="Créances ouvertes" value={formatDt(openAmount)} detail="Solde restant" accent="blue" />
        <MetricCard href="/recouvrement?filtre=echues" label="Créances échues" value={formatDt(overdueAmount)} detail="Échéance dépassée" accent="red" />
      </div>
      {notice && <p className="mb-4 text-[13px] text-[#DC3545]">{notice}</p>}
      <Section title={titles[filtre ?? ""] ?? "Liste des créances"}>
        <div className="grid min-w-[760px] grid-cols-12 border-b border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3 text-[12px] font-medium text-[#64748B]">
          <div className="col-span-2">Client</div><div className="col-span-2">Facture</div><div className="col-span-2">Montant TTC</div><div className="col-span-2">Échéance</div><div className="col-span-2">Solde</div><div className="col-span-1">Statut</div><div className="col-span-1 text-right">Actions</div>
        </div>
        {visible.length === 0 ? <div className="flex h-44 items-center justify-center text-[13px] text-[#64748B]">{inMonth.length === 0 ? "Aucune créance pour ce mois" : "Aucune facture dans cette sélection"}</div> : visible.map((item) => (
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
