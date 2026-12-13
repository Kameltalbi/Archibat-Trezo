"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Save } from "lucide-react";
import { PageHeader } from "@/components/page-header";

type Option = { id: string; name: string };
type Sale = {
  id: string;
  designation: string;
  saleDate: string;
  htMillimes: number;
  vatRateBasisPoints: number;
  comments: string | null;
  clientId: string | null;
  projectId: string | null;
  invoices: { id: string }[];
};

export default function ModifierVentePage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [sale, setSale] = useState<Sale | null | undefined>(undefined);
  const [clients, setClients] = useState<Option[]>([]);
  const [projects, setProjects] = useState<Option[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    void Promise.all([
      fetch(`/api/v1/sales?id=${params.id}`).then((response) => response.ok ? response.json() : []),
      fetch("/api/v1/clients").then((response) => response.ok ? response.json() : []),
      fetch("/api/v1/projects").then((response) => response.ok ? response.json() : []),
    ]).then(([sales, nextClients, nextProjects]: [Sale[], Option[], Option[]]) => {
      setSale(sales.find((item) => item.id === params.id) ?? null);
      setClients(nextClients);
      setProjects(nextProjects);
    });
  }, [params.id]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const form = new FormData(event.currentTarget);
    const response = await fetch("/api/v1/sales", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: params.id,
        clientId: form.get("clientId"),
        projectId: form.get("projectId"),
        designation: form.get("designation"),
        saleDate: form.get("saleDate"),
        htMillimes: Math.round(Number(form.get("ht")) * 1000),
        vatRateBasisPoints: Math.round(Number(form.get("vatRate")) * 100),
        comments: form.get("comments"),
      }),
    });
    if (!response.ok) {
      setError((await response.json()).error ?? "Modification impossible.");
      return;
    }
    router.push(`/ventes/${params.id}`);
  }

  if (sale === undefined) return <p className="text-[13px] text-[#64748B]">Chargement de la vente…</p>;
  if (!sale) return <p className="text-[13px]">Vente introuvable. <Link href="/ventes" className="text-[#059669]">Retour</Link></p>;

  return (
    <>
      <PageHeader title="Modifier la vente" description={sale.designation} action={<Link href={`/ventes/${sale.id}`} className="flex h-9 items-center gap-2 rounded-md border border-[#E2E8F0] bg-white px-3 text-[13px]"><ArrowLeft size={16} /> Retour</Link>} />
      <form onSubmit={submit} className="max-w-[920px] rounded-md border border-[#E2E8F0] bg-white p-5">
        {sale.invoices.length > 0 && <p className="mb-4 text-[13px] text-[#64748B]">La facture liée reprend le nouveau montant TTC. Le montant déjà réglé est conservé.</p>}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="text-[13px] font-medium">Client<select name="clientId" defaultValue={sale.clientId ?? ""} className="mt-2 h-10 w-full rounded-md border border-[#E2E8F0] px-3"><option value="">Sans client</option>{clients.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          <label className="text-[13px] font-medium">Projet<select name="projectId" defaultValue={sale.projectId ?? ""} className="mt-2 h-10 w-full rounded-md border border-[#E2E8F0] px-3"><option value="">Sans projet</option>{projects.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          <label className="text-[13px] font-medium">Désignation<input name="designation" required defaultValue={sale.designation} className="mt-2 h-10 w-full rounded-md border border-[#E2E8F0] px-3" /></label>
          <label className="text-[13px] font-medium">Date<input name="saleDate" required type="date" defaultValue={sale.saleDate.slice(0, 10)} className="mt-2 h-10 w-full rounded-md border border-[#E2E8F0] px-3" /></label>
          <label className="text-[13px] font-medium">Montant HT<input name="ht" required type="number" inputMode="decimal" min="0" step="0.001" defaultValue={(sale.htMillimes / 1000).toFixed(3)} className="mt-2 h-10 w-full rounded-md border border-[#E2E8F0] px-3 tabular-nums" /></label>
          <label className="text-[13px] font-medium">TVA %<input name="vatRate" required type="number" inputMode="decimal" min="0" step="0.01" defaultValue={(sale.vatRateBasisPoints / 100).toFixed(2)} className="mt-2 h-10 w-full rounded-md border border-[#E2E8F0] px-3 tabular-nums" /></label>
        </div>
        <label className="mt-4 block text-[13px] font-medium">Commentaires<textarea name="comments" rows={3} defaultValue={sale.comments ?? ""} className="mt-2 w-full rounded-md border border-[#E2E8F0] px-3 py-2" /></label>
        {error && <p className="mt-4 text-[13px] text-[#DC3545]">{error}</p>}
        <div className="mt-5 flex justify-end"><button className="flex h-10 items-center gap-2 rounded-md bg-[#059669] px-4 text-[13px] font-medium text-white"><Save size={16} /> Enregistrer</button></div>
      </form>
    </>
  );
}
