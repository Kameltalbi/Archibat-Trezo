"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Save } from "lucide-react";
import { PageHeader } from "@/components/page-header";

type Invoice = { id: string; number: string; dueDate: string; predictedDate: string | null; client?: { name: string } | null };

export default function ModifierFacturePage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [invoice, setInvoice] = useState<Invoice | null | undefined>(undefined);
  const [error, setError] = useState("");

  useEffect(() => {
    void fetch(`/api/v1/invoices?id=${params.id}`).then((response) => response.ok ? response.json() : []).then((invoices: Invoice[]) => {
      setInvoice(invoices.find((item) => item.id === params.id) ?? null);
    });
  }, [params.id]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const form = new FormData(event.currentTarget);
    const response = await fetch("/api/v1/invoices", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: params.id, number: form.get("number"), dueDate: form.get("dueDate"), predictedDate: form.get("predictedDate") }),
    });
    if (!response.ok) {
      setError((await response.json()).error ?? "Modification impossible.");
      return;
    }
    router.push(`/recouvrement/${params.id}`);
  }

  if (invoice === undefined) return <p className="text-[13px] text-[#64748B]">Chargement de la facture…</p>;
  if (!invoice) return <p className="text-[13px]">Facture introuvable. <Link href="/recouvrement" className="text-[#059669]">Retour</Link></p>;

  return (
    <>
      <PageHeader title="Modifier la facture" description={invoice.client?.name ?? invoice.number} action={<Link href={`/recouvrement/${invoice.id}`} className="flex h-9 items-center gap-2 rounded-md border border-[#E2E8F0] bg-white px-3 text-[13px]"><ArrowLeft size={16} /> Retour</Link>} />
      <form onSubmit={submit} className="max-w-[720px] rounded-md border border-[#E2E8F0] bg-white p-5">
        <p className="mb-4 text-[13px] text-[#64748B]">Le montant TTC se modifie depuis la vente. Ici, seuls le numéro, l’échéance et la date prévue changent.</p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="text-[13px] font-medium sm:col-span-2">Numéro<input name="number" required defaultValue={invoice.number} className="mt-2 h-10 w-full rounded-md border border-[#E2E8F0] px-3" /></label>
          <label className="text-[13px] font-medium">Échéance<input name="dueDate" required type="date" defaultValue={invoice.dueDate.slice(0, 10)} className="mt-2 h-10 w-full rounded-md border border-[#E2E8F0] px-3" /></label>
          <label className="text-[13px] font-medium">Encaissement prévu<input name="predictedDate" type="date" defaultValue={invoice.predictedDate?.slice(0, 10) ?? ""} className="mt-2 h-10 w-full rounded-md border border-[#E2E8F0] px-3" /></label>
        </div>
        {error && <p className="mt-4 text-[13px] text-[#DC3545]">{error}</p>}
        <div className="mt-5 flex justify-end"><button className="flex h-10 items-center gap-2 rounded-md bg-[#059669] px-4 text-[13px] font-medium text-white"><Save size={16} /> Enregistrer</button></div>
      </form>
    </>
  );
}
