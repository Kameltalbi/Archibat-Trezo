"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Save } from "lucide-react";
import { PageHeader } from "@/components/page-header";

type Movement = {
  id: string;
  date: string;
  amountMillimes: number;
  direction: string;
  status: string;
  designation: string;
  reference: string | null;
  transferGroupId?: string | null;
  payment?: { id: string } | null;
  settlement?: { id: string } | null;
};

export default function ModifierMouvementPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [movement, setMovement] = useState<Movement | null | undefined>(undefined);
  const [error, setError] = useState("");

  useEffect(() => {
    void fetch(`/api/v1/movements?id=${params.id}`).then((response) => response.ok ? response.json() : []).then((movements: Movement[]) => {
      setMovement(movements.find((item) => item.id === params.id) ?? null);
    });
  }, [params.id]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const form = new FormData(event.currentTarget);
    const linked = Boolean(movement?.payment || movement?.settlement);
    const transfer = Boolean(movement?.transferGroupId);
    const response = await fetch("/api/v1/movements", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: params.id,
        date: form.get("date"),
        designation: form.get("designation"),
        reference: form.get("reference"),
        amountMillimes: linked ? undefined : Math.round(Number(form.get("amount")) * 1000),
        direction: linked || transfer ? undefined : form.get("direction"),
        status: linked ? undefined : form.get("status"),
      }),
    });
    if (!response.ok) {
      setError((await response.json()).error ?? "Modification impossible.");
      return;
    }
    router.push("/tresorerie?onglet=mouvements");
  }

  if (movement === undefined) return <p className="text-[13px] text-[#64748B]">Chargement du mouvement…</p>;
  if (!movement) return <p className="text-[13px]">Mouvement introuvable. <Link href="/tresorerie?onglet=mouvements" className="text-[#059669]">Retour</Link></p>;
  const linked = Boolean(movement.payment || movement.settlement);
  const transfer = Boolean(movement.transferGroupId);

  return (
    <>
      <PageHeader title="Modifier le mouvement" description={movement.designation} action={<Link href="/tresorerie?onglet=mouvements" className="flex h-9 items-center gap-2 rounded-md border border-[#E2E8F0] bg-white px-3 text-[13px]"><ArrowLeft size={16} /> Retour</Link>} />
      <form onSubmit={submit} className="mx-auto max-w-[750px] rounded-md border border-[#E2E8F0] bg-white p-5">
        {linked && <p className="mb-4 text-[13px] text-[#64748B]">Ce mouvement vient d’un règlement. Le montant et le sens se modifient depuis le recouvrement ou la dépense.</p>}
        {transfer && <p className="mb-4 text-[13px] text-[#64748B]">Virement interne. Le montant, la date et le statut sont appliqués aux deux comptes.</p>}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="text-[13px] font-medium sm:col-span-2">Désignation<input name="designation" required defaultValue={movement.designation} className="mt-2 h-10 w-full rounded-md border border-[#E2E8F0] px-3" /></label>
          <label className="text-[13px] font-medium">Date<input name="date" required type="date" defaultValue={movement.date.slice(0, 10)} className="mt-2 h-10 w-full rounded-md border border-[#E2E8F0] px-3" /></label>
          <label className="text-[13px] font-medium">Référence<input name="reference" defaultValue={movement.reference ?? ""} className="mt-2 h-10 w-full rounded-md border border-[#E2E8F0] px-3" /></label>
          <label className="text-[13px] font-medium">Montant<input name="amount" required type="number" inputMode="decimal" min="0.001" step="0.001" defaultValue={(movement.amountMillimes / 1000).toFixed(3)} disabled={linked} className="mt-2 h-10 w-full rounded-md border border-[#E2E8F0] px-3 tabular-nums disabled:bg-[#F8FAFC]" /></label>
          {transfer ? <div className="text-[13px] font-medium">Sens<div className="mt-2 flex h-10 items-center text-[13px] font-normal text-[#64748B]">Virement interne</div></div> : (
            <label className="text-[13px] font-medium">Sens<select name="direction" defaultValue={movement.direction === "OUT" ? "OUT" : "IN"} disabled={linked} className="mt-2 h-10 w-full rounded-md border border-[#E2E8F0] px-3 disabled:bg-[#F8FAFC]"><option value="IN">Entrée</option><option value="OUT">Sortie</option></select></label>
          )}
          <label className="text-[13px] font-medium">Statut<select name="status" defaultValue={movement.status} disabled={linked} className="mt-2 h-10 w-full rounded-md border border-[#E2E8F0] px-3 disabled:bg-[#F8FAFC]"><option value="PENDING">En attente</option><option value="VALIDATED">Validé</option><option value="CANCELLED">Annulé</option></select></label>
        </div>
        {error && <p className="mt-4 text-[13px] text-[#DC3545]">{error}</p>}
        <div className="mt-5 flex justify-end gap-2">
          <Link href="/tresorerie?onglet=mouvements" className="flex h-10 items-center rounded-md border border-[#E2E8F0] px-4 text-[13px]">Annuler</Link>
          <button className="flex h-10 items-center gap-2 rounded-md bg-[#059669] px-4 text-[13px] font-medium text-white"><Save size={16} /> Enregistrer</button>
        </div>
      </form>
    </>
  );
}
