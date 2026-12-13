"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { formatDate, formatDt } from "@/lib/finance";

type Sale = { id: string; designation: string; saleDate: string; htMillimes: number; ttcMillimes: number; invoices: { id: string; number: string }[] };
type Client = { id: string; name: string; taxId?: string | null; email?: string | null; phone?: string | null };

export default function ClientDetailPage() {
  const params = useParams<{ id: string }>();
  const [client, setClient] = useState<Client | null | undefined>(undefined);
  const [sales, setSales] = useState<Sale[]>([]);

  useEffect(() => {
    void Promise.all([
      fetch("/api/v1/clients").then((response) => response.ok ? response.json() : []),
      fetch(`/api/v1/sales?vue=liste&client=${params.id}`).then((response) => response.ok ? response.json() : []),
    ]).then(([clients, nextSales]: [Client[], Sale[]]) => {
      setClient(clients.find((item) => item.id === params.id) ?? null);
      setSales(nextSales);
    });
  }, [params.id]);

  if (client === undefined) return <p className="text-[13px] text-[#64748B]">Chargement du client…</p>;
  if (!client) return <p className="text-[13px]">Client introuvable. <Link href="/clients" className="text-[#059669]">Retour</Link></p>;

  return (
    <>
      <nav className="mb-4 hidden gap-2 text-[13px] text-[#64748B] lg:flex"><Link href="/clients">Clients</Link><span>›</span><span className="text-[#1E293B]">{client.name}</span></nav>
      <PageHeader mobile="title" title={client.name} description={[client.taxId, client.email, client.phone].filter(Boolean).join(" · ") || "Fiche client"} action={<Link href="/clients" aria-label="Retour" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#E2E8F0] bg-white text-[#1E293B] lg:h-9 lg:w-auto lg:gap-2 lg:rounded-md lg:px-3"><ArrowLeft size={16} /><span className="hidden lg:inline">Retour</span></Link>} />
      {client.phone ? <a href={`tel:${client.phone}`} className="mb-3 inline-flex text-[14px] font-medium text-[#059669] lg:hidden">{client.phone}</a> : null}
      <section className="rounded-md border border-[#E2E8F0] bg-white">
        <h2 className="border-b border-[#E2E8F0] px-5 py-4 text-[16px] font-semibold">Ventes et factures</h2>
        {sales.length === 0 ? <p className="px-5 py-6 text-[13px] text-[#64748B]">Aucune vente pour ce client.</p> : sales.map((sale) => (
          <div key={sale.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] px-5 py-3 text-[13px]">
            <div>
              <Link href={`/ventes/${sale.id}`} className="font-medium text-[#059669]">{sale.designation}</Link>
              <div className="text-[#64748B]">{formatDate(sale.saleDate)} · HT {formatDt(sale.htMillimes)} · TTC {formatDt(sale.ttcMillimes)}</div>
            </div>
            {sale.invoices[0] && <Link href={`/recouvrement/${sale.invoices[0].id}`} className="text-[#059669]">{sale.invoices[0].number}</Link>}
          </div>
        ))}
      </section>
    </>
  );
}
