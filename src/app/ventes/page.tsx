"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Section } from "@/components/ui";

type Option = { id: string; name: string };
type Sale = { id: string; designation: string; htMillimes: number; ttcMillimes: number; saleDate: string; status: string; client?: Option; project?: Option | null };

export default function VentesPage() {
  const [sales, setSales] = useState<Sale[]>([]);

  useEffect(() => { void fetch("/api/v1/sales").then((response) => response.ok ? response.json() : []).then(setSales); }, []);

  return <>
    <PageHeader title="Ventes" description="Budget prévisionnel, ventes réalisées et analyse commerciale" action={<Link href="/ventes/nouvelle" className="flex h-9 items-center gap-2 rounded-md bg-[#059669] px-3 text-[13px] font-medium text-white"><Plus size={16}/> Nouvelle vente</Link>} />
    <div className="mb-4 flex h-10 items-end gap-6 border-b border-[#E2E8F0] text-[13px]"><button className="border-b-2 border-[#10B981] pb-2.5 font-semibold">Ventes réalisées</button><button className="pb-2.5 text-[#64748B]">Analyse commerciale</button></div>
    <Section title="Liste des ventes"><div className="grid min-w-[760px] grid-cols-12 border-b border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3 text-[12px] font-medium text-[#64748B]"><div className="col-span-3">Client</div><div className="col-span-3">Désignation</div><div className="col-span-2">HT</div><div className="col-span-2">TTC</div><div className="col-span-1">Date</div><div className="col-span-1">Statut</div></div>{sales.length===0?<div className="flex h-44 items-center justify-center text-[13px] text-[#64748B]">Aucune vente enregistrée</div>:sales.map((sale)=><div key={sale.id} className="grid min-w-[760px] grid-cols-12 border-b border-[#E2E8F0] px-5 py-3 text-[13px]"><div className="col-span-3">{sale.client?.name}</div><div className="col-span-3">{sale.designation}</div><div className="col-span-2 tabular-nums">{(sale.htMillimes/1000).toFixed(3)} DT</div><div className="col-span-2 tabular-nums">{(sale.ttcMillimes/1000).toFixed(3)} DT</div><div className="col-span-1">{new Date(sale.saleDate).toLocaleDateString("fr-TN")}</div><div className="col-span-1">{sale.status}</div></div>)}</Section>
  </>;
}
