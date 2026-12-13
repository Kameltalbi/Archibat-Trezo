"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Save } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { formatDt, remainingMillimes } from "@/lib/finance";

type Invoice = { id: string; number: string; ttcMillimes: number; receivedMillimes: number; withholdingMillimes: number; client?: { name: string } | null };
type Account = { id: string; name: string; active?: boolean };

export default function NouveauReglementPage() {
  const router = useRouter();
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [status, setStatus] = useState("PENDING");
  const [invoiceId, setInvoiceId] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    void Promise.all([
      fetch("/api/v1/invoices").then((response) => response.ok ? response.json() : []),
      fetch("/api/v1/accounts").then((response) => response.ok ? response.json() : []),
    ]).then(([nextInvoices, nextAccounts]) => {
      setInvoices(nextInvoices);
      setAccounts(nextAccounts.filter((account: Account) => account.active !== false));
      setInvoiceId(new URLSearchParams(window.location.search).get("facture") ?? "");
    });
  }, []);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const form = new FormData(event.currentTarget);
    const response = await fetch("/api/v1/payments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        invoiceId: form.get("invoiceId"),
        date: form.get("date"),
        amountMillimes: Math.round(Number(form.get("amount")) * 1000),
        method: form.get("method"),
        accountId: form.get("accountId") || null,
        reference: form.get("reference"),
        withholdingMillimes: Math.round(Number(form.get("withholding") || 0) * 1000),
        status,
      }),
    });
    if (!response.ok) {
      setError((await response.json()).error ?? "Impossible d’enregistrer le règlement.");
      return;
    }
    router.push("/recouvrement");
  }

  return (
    <>
      <PageHeader title="Nouveau règlement" description="Un chèque ou un effet reçu n’est pas encore un encaissement effectif." action={<Link href="/recouvrement" className="flex h-9 items-center gap-2 rounded-md border border-[#E2E8F0] bg-white px-3 text-[13px]"><ArrowLeft size={16} /> Retour</Link>} />
      <form onSubmit={submit} className="max-w-[920px] rounded-md border border-[#E2E8F0] bg-white p-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="text-[13px] font-medium">Client et facture
            <select name="invoiceId" required value={invoiceId} onChange={(event) => setInvoiceId(event.target.value)} className="mt-2 h-10 w-full rounded-md border border-[#E2E8F0] px-3">
              <option value="">Sélectionner</option>
              {invoices.map((item) => <option key={item.id} value={item.id}>{item.client?.name ?? "Sans client"} — {item.number} — reste {formatDt(remainingMillimes(item.ttcMillimes, item.receivedMillimes, item.withholdingMillimes))}</option>)}
            </select>
          </label>
          <label className="text-[13px] font-medium">Date effective<input name="date" required type="date" className="mt-2 h-10 w-full rounded-md border border-[#E2E8F0] px-3" /></label>
          <label className="text-[13px] font-medium">Montant<input name="amount" required type="number" inputMode="decimal" min="0.001" step="0.001" className="mt-2 h-10 w-full rounded-md border border-[#E2E8F0] px-3 tabular-nums" /></label>
          <label className="text-[13px] font-medium">Retenue à la source<input name="withholding" type="number" inputMode="decimal" min="0" step="0.001" defaultValue="0" className="mt-2 h-10 w-full rounded-md border border-[#E2E8F0] px-3 tabular-nums" /></label>
          <label className="text-[13px] font-medium">Mode de règlement
            <select name="method" className="mt-2 h-10 w-full rounded-md border border-[#E2E8F0] px-3">
              <option>Virement bancaire</option><option>Chèque</option><option>Effet</option><option>Espèces</option><option>Autre</option>
            </select>
          </label>
          <label className="text-[13px] font-medium">Compte bancaire ou caisse
            <select name="accountId" required={status === "VALIDATED"} className="mt-2 h-10 w-full rounded-md border border-[#E2E8F0] px-3">
              <option value="">{accounts.length === 0 ? "Aucun compte configuré" : "Sélectionner"}</option>
              {accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}
            </select>
          </label>
          <label className="text-[13px] font-medium sm:col-span-2">Référence<input name="reference" className="mt-2 h-10 w-full rounded-md border border-[#E2E8F0] px-3" /></label>
          <label className="text-[13px] font-medium sm:col-span-2">Statut
            <select value={status} onChange={(event) => setStatus(event.target.value)} className="mt-2 h-10 w-full rounded-md border border-[#E2E8F0] px-3">
              <option value="PENDING">Reçu, non encore encaissé</option>
              <option value="VALIDATED">Encaissé effectivement</option>
            </select>
          </label>
        </div>
        {accounts.length === 0 && <p className="mt-4 text-[13px] text-[#64748B]">Aucun compte configuré. <Link href="/parametres?section=comptes" className="text-[#059669]">Créer un compte</Link> avant un encaissement effectif.</p>}
        {error && <p className="mt-4 text-[13px] text-[#DC3545]">{error}</p>}
        <div className="mt-5 flex justify-end gap-2">
          <Link href="/recouvrement" className="flex h-10 items-center rounded-md border border-[#E2E8F0] px-4 text-[13px]">Annuler</Link>
          <button className="flex h-10 items-center gap-2 rounded-md bg-[#059669] px-4 text-[13px] font-medium text-white"><Save size={16} /> Enregistrer</button>
        </div>
      </form>
    </>
  );
}
