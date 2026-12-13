"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/ui";
import { formatDate, formatDt, invoiceLabel, movementLabel, saleLabel, statusTone } from "@/lib/finance";

type Payment = { id: string; date: string; amountMillimes: number; method: string; status: string; reference: string | null; account?: { name: string } | null };
type Relaunch = { id: string; date: string; method: string; response: string | null; comments: string | null };
type Invoice = { id: string; number: string; dueDate: string; ttcMillimes: number; receivedMillimes: number; withholdingMillimes: number; status: string; payments: Payment[]; relaunches: Relaunch[] };
type Sale = {
  id: string;
  designation: string;
  saleDate: string;
  htMillimes: number;
  vatMillimes: number;
  ttcMillimes: number;
  status: string;
  comments: string | null;
  client?: { id: string; name: string } | null;
  activity?: { name: string } | null;
  project?: { name: string } | null;
  invoices: Invoice[];
};

export default function VenteDetailPage() {
  const params = useParams<{ id: string }>();
  const [sale, setSale] = useState<Sale | null | undefined>(undefined);

  useEffect(() => {
    void fetch(`/api/v1/sales?id=${params.id}`).then((response) => response.ok ? response.json() : []).then((sales: Sale[]) => {
      setSale(sales.find((item) => item.id === params.id) ?? null);
    });
  }, [params.id]);

  if (sale === undefined) return <p className="text-[13px] text-[#64748B]">Chargement de la vente…</p>;
  if (!sale) return <p className="text-[13px] text-[#1E293B]">Vente introuvable. <Link href="/ventes" className="text-[#059669]">Retour</Link></p>;

  const invoice = sale.invoices[0];
  const remaining = invoice ? invoice.ttcMillimes - invoice.receivedMillimes - invoice.withholdingMillimes : sale.ttcMillimes;

  return (
    <>
      <nav className="mb-4 hidden flex-wrap items-center gap-2 text-[13px] text-[#64748B] lg:flex">
        <Link href="/ventes" className="hover:text-[#1E293B]">Ventes</Link><span>›</span><span className="text-[#1E293B]">{sale.designation}</span>
      </nav>
      <PageHeader mobile="title" title={sale.designation} description={formatDate(sale.saleDate)} status={<StatusBadge label={saleLabel(sale.status)} tone={statusTone(sale.status)} />} action={<Link href="/ventes" aria-label="Retour" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#E2E8F0] bg-white text-[13px] text-[#1E293B] lg:h-9 lg:w-auto lg:gap-2 lg:rounded-md lg:px-3"><ArrowLeft size={16} /><span className="hidden lg:inline">Retour</span></Link>} />
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <Info label="Client" value={sale.client ? <Link href={`/clients/${sale.client.id}`} className="text-[#059669]">{sale.client.name}</Link> : "Sans client"} />
        <Info label="Activité" value={sale.activity?.name ?? "—"} />
        <Info label="Projet" value={sale.project?.name ?? "Sans projet"} />
        <Info label="Montant HT" value={formatDt(sale.htMillimes)} />
        <Info label="TVA" value={formatDt(sale.vatMillimes)} />
        <Info label="Montant TTC" value={formatDt(sale.ttcMillimes)} />
      </div>
      {sale.comments && <p className="mt-4 text-[13px] text-[#64748B]">{sale.comments}</p>}
      <section className="mt-4 rounded-md border border-[#E2E8F0] bg-white">
        <h2 className="border-b border-[#E2E8F0] px-5 py-4 text-[16px] font-semibold">Facture et recouvrement</h2>
        {!invoice ? <p className="px-5 py-6 text-[13px] text-[#64748B]">Cette vente n’a pas encore de facture.</p> : (
          <div className="px-5 py-4 text-[13px]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Link href={`/recouvrement/${invoice.id}`} className="font-medium text-[#059669]">{invoice.number}</Link>
              <StatusBadge label={invoiceLabel(invoice.status)} tone={statusTone(invoice.status)} />
            </div>
            <p className="mt-2 text-[#64748B]">Échéance {formatDate(invoice.dueDate)} · Réglé {formatDt(invoice.receivedMillimes)} · Reste {formatDt(remaining)}</p>
            <h3 className="mt-4 font-semibold text-[#1E293B]">Règlements</h3>
            {invoice.payments.length === 0 ? <p className="mt-2 text-[#64748B]">Aucun règlement.</p> : invoice.payments.map((payment) => (
              <p key={payment.id} className="mt-2">{formatDate(payment.date)} · {formatDt(payment.amountMillimes)} · {payment.method} · {movementLabel(payment.status)}{payment.account ? ` · ${payment.account.name}` : ""}{payment.reference ? ` · ${payment.reference}` : ""}</p>
            ))}
            <h3 className="mt-4 font-semibold text-[#1E293B]">Relances</h3>
            {invoice.relaunches.length === 0 ? <p className="mt-2 text-[#64748B]">Aucune relance.</p> : invoice.relaunches.map((relaunch) => (
              <p key={relaunch.id} className="mt-2">{formatDate(relaunch.date)} · {relaunch.method}{relaunch.response ? ` · ${relaunch.response}` : ""}{relaunch.comments ? ` · ${relaunch.comments}` : ""}</p>
            ))}
          </div>
        )}
      </section>
    </>
  );
}

function Info({ label, value }: { label: string; value: React.ReactNode }) {
  return <div className="rounded-md border border-[#E2E8F0] bg-white px-4 py-3"><div className="text-[12px] text-[#64748B]">{label}</div><div className="mt-1 text-[15px] font-semibold text-[#1E293B]">{value}</div></div>;
}
