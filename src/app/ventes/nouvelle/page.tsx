"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Save } from "lucide-react";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";

type Option = { id: string; name: string };

export default function NouvelleVentePage() {
  const router = useRouter();
  const [clients, setClients] = useState<Option[]>([]);
  const [projects, setProjects] = useState<Option[]>([]);
  const [ht, setHt] = useState(0);
  const [vatRate, setVatRate] = useState(19);
  const [error, setError] = useState("");

  useEffect(() => {
    void Promise.all(["clients", "projects"].map((resource) => fetch(`/api/v1/${resource}`).then((response) => response.ok ? response.json() : []))).then(([nextClients, nextProjects]) => {
      setClients(nextClients); setProjects(nextProjects);
    });
  }, []);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const form = new FormData(event.currentTarget);
    const htMillimes = Number(form.get("ht")) * 1000;
    const response = await fetch("/api/v1/sales", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        clientId: form.get("clientId"), projectId: form.get("projectId") || null,
        designation: form.get("designation"), saleDate: form.get("saleDate"),
        htMillimes, vatRateBasisPoints: Number(form.get("vatRate")) * 100, otherTaxMillimes: 0, comments: form.get("comments"),
      }),
    });
    if (!response.ok) { setError((await response.json()).error ?? "Impossible d’enregistrer la vente."); return; }
    router.push("/ventes");
  }

  const vat = ht * vatRate / 100;
  const ttc = ht + vat;

  return <><PageHeader title="Nouvelle vente" description="Saisie complète de la vente" action={<Link href="/ventes" className="flex h-9 items-center gap-2 rounded-md border border-[#E2E8F0] bg-white px-3 text-[13px] text-[#1E293B]"><ArrowLeft size={16}/> Retour</Link>} />
    <form onSubmit={submit} className="max-w-[1040px] rounded-md border border-[#E2E8F0] bg-white p-5">
      <h2 className="mb-4 text-[16px] font-semibold text-[#1E293B]">Informations commerciales</h2>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        <label className="text-[13px] font-medium">Client <Link href="/clients/nouveau?retour=/ventes/nouvelle" className="ml-1 text-[#059669] underline">+ Nouveau client</Link><select name="clientId" className="mt-2 h-10 w-full rounded-md border border-[#E2E8F0] px-3"><option value="">Sans client</option>{clients.map((item)=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <label className="text-[13px] font-medium">Projet<select name="projectId" className="mt-2 h-10 w-full rounded-md border border-[#E2E8F0] px-3"><option value="">Sans projet</option>{projects.map((item)=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <label className="text-[13px] font-medium">Date de vente<input name="saleDate" required type="date" className="mt-2 h-10 w-full rounded-md border border-[#E2E8F0] px-3"/></label>
        <label className="text-[13px] font-medium">Désignation<input name="designation" required className="mt-2 h-10 w-full rounded-md border border-[#E2E8F0] px-3"/></label>
      </div>
      <h2 className="mb-4 mt-6 text-[16px] font-semibold text-[#1E293B]">Montants</h2>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <label className="text-[13px] font-medium">Montant HT<input name="ht" required type="number" inputMode="decimal" min="0" step="0.001" value={ht || ""} onChange={(event)=>setHt(Number(event.target.value))} className="mt-2 h-10 w-full rounded-md border border-[#E2E8F0] px-3 tabular-nums"/></label>
        <label className="text-[13px] font-medium">TVA %<input name="vatRate" required type="number" inputMode="decimal" min="0" step="0.01" value={vatRate} onChange={(event)=>setVatRate(Number(event.target.value))} className="mt-2 h-10 w-full rounded-md border border-[#E2E8F0] px-3 tabular-nums"/></label>
        <div className="rounded-md border border-[#E2E8F0] p-3"><div className="text-[12px] text-[#64748B]">TVA / TTC</div><div className="mt-2 text-[13px] tabular-nums">{vat.toFixed(3)} DT / <strong>{ttc.toFixed(3)} DT</strong></div></div>
      </div>
      <label className="mt-4 block text-[13px] font-medium">Commentaires<textarea name="comments" rows={3} className="mt-2 w-full rounded-md border border-[#E2E8F0] px-3 py-2"/></label>
      {error&&<p className="mt-4 text-[13px] text-[#DC3545]">{error}</p>}
      <div className="form-actions mt-5 flex justify-end gap-2"><Link href="/ventes" className="h-10 rounded-md border border-[#E2E8F0] px-4 py-2 text-[13px]">Annuler</Link><button className="flex h-10 items-center gap-2 rounded-md bg-[#059669] px-4 text-[13px] font-medium text-white"><Save size={16}/> Enregistrer</button></div>
    </form></>;
}
