"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";

type Account = { id: string; name: string; active?: boolean; referenceDate?: string };

function localToday() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

const field = "mt-1.5 h-10 w-full rounded-md border border-[#E2E8F0] px-3 text-[13px]";

export default function NouveauMouvementPage() {
  const router = useRouter();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [kind, setKind] = useState<"manual" | "transfer">("manual");
  const [direction, setDirection] = useState<"IN" | "OUT">("IN");
  const [status, setStatus] = useState<"VALIDATED" | "PENDING">("VALIDATED");
  const [date, setDate] = useState(localToday);
  const [error, setError] = useState("");

  useEffect(() => {
    void fetch("/api/v1/accounts").then((response) => response.ok ? response.json() : []).then((rows: Account[]) => setAccounts(rows.filter((account) => account.active !== false)));
  }, []);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const form = new FormData(event.currentTarget);
    const amountMillimes = Math.round(Number(form.get("amount")) * 1000);
    const body = kind === "transfer"
      ? { kind, fromAccountId: form.get("fromAccountId"), toAccountId: form.get("toAccountId"), date, amountMillimes, designation: form.get("designation"), status }
      : { kind, accountId: form.get("accountId"), date, amountMillimes, direction, status, designation: form.get("designation"), reference: form.get("reference") };
    const response = await fetch("/api/v1/movements", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (!response.ok) { setError((await response.json()).error ?? "Enregistrement impossible."); return; }
    router.push("/tresorerie?onglet=mouvements");
  }

  return (
    <div className="mx-auto w-full max-w-[750px]">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h1 className="text-[24px] font-semibold text-[#1E293B]">Nouveau mouvement</h1>
        <Link href="/tresorerie" className="flex h-9 items-center gap-2 rounded-md border border-[#E2E8F0] bg-white px-3 text-[13px]"><ArrowLeft size={16} /> Retour</Link>
      </div>
      {accounts.length === 0 ? (
        <section className="rounded-md border border-[#E2E8F0] bg-white px-5 py-8">
          <p className="text-[14px] text-[#1E293B]">Configurez vos comptes bancaires et vos caisses dans les paramètres pour suivre votre trésorerie.</p>
          <Link href="/parametres?section=comptes" className="mt-3 inline-flex text-[13px] font-medium text-[#059669]">Accéder aux paramètres</Link>
        </section>
      ) : (
        <form onSubmit={submit} className="rounded-md border border-[#E2E8F0] bg-white p-4 sm:p-5">
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Type de mouvement">
            <button type="button" onClick={() => setKind("manual")} className={`h-10 rounded-md text-[13px] font-medium ${kind === "manual" ? "bg-[#142C3E] text-white" : "border border-[#E2E8F0] text-[#64748B]"}`}>Mouvement</button>
            <button type="button" onClick={() => setKind("transfer")} disabled={accounts.length < 2} className={`h-10 rounded-md text-[13px] font-medium disabled:cursor-not-allowed disabled:opacity-40 ${kind === "transfer" ? "bg-[#142C3E] text-white" : "border border-[#E2E8F0] text-[#64748B]"}`}>Virement interne</button>
          </div>
          <p className="mt-3 text-[12px] text-[#64748B]">Les encaissements clients et les paiements de dépenses se saisissent dans leurs modules, pour éviter une seconde écriture.</p>
          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
            {kind === "manual" ? (
              <label className="text-[13px] font-medium sm:col-span-2">Compte
                <select name="accountId" required className={field}><option value="">Sélectionner</option>{accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select>
              </label>
            ) : (
              <>
                <label className="text-[13px] font-medium">Compte à débiter<select name="fromAccountId" required className={field}><option value="">Sélectionner</option>{accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select></label>
                <label className="text-[13px] font-medium">Compte à créditer<select name="toAccountId" required className={field}><option value="">Sélectionner</option>{accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select></label>
              </>
            )}
            <label className="text-[13px] font-medium sm:col-span-2">Montant
              <input name="amount" required type="number" inputMode="decimal" min="0.001" step="0.001" className="mt-1.5 h-14 w-full rounded-md border border-[#E2E8F0] px-3 text-[28px] font-semibold tabular-nums" />
            </label>
            <label className="text-[13px] font-medium">Date
              <input name="date" required type="date" value={date} onChange={(event) => setDate(event.target.value)} suppressHydrationWarning className={field} />
            </label>
            <label className="text-[13px] font-medium sm:col-span-1">Désignation
              <input name="designation" required className={field} />
            </label>
            {kind === "manual" && <label className="text-[13px] font-medium sm:col-span-2">Référence<input name="reference" className={field} /></label>}
          </div>
          {kind === "manual" && (
            <div className="mt-3 grid grid-cols-2 gap-2" role="radiogroup" aria-label="Sens">
              <button type="button" onClick={() => setDirection("IN")} className={`h-10 rounded-md text-[13px] font-medium ${direction === "IN" ? "bg-[#059669] text-white" : "border border-[#E2E8F0] text-[#64748B]"}`}>Entrée</button>
              <button type="button" onClick={() => setDirection("OUT")} className={`h-10 rounded-md text-[13px] font-medium ${direction === "OUT" ? "bg-[#142C3E] text-white" : "border border-[#E2E8F0] text-[#64748B]"}`}>Sortie</button>
            </div>
          )}
          <div className="mt-3 grid grid-cols-2 gap-2" role="radiogroup" aria-label="Statut">
            <button type="button" onClick={() => setStatus("VALIDATED")} className={`h-10 rounded-md text-[13px] font-medium ${status === "VALIDATED" ? "bg-[#059669] text-white" : "border border-[#E2E8F0] text-[#64748B]"}`}>Validé</button>
            <button type="button" onClick={() => setStatus("PENDING")} className={`h-10 rounded-md text-[13px] font-medium ${status === "PENDING" ? "bg-[#142C3E] text-white" : "border border-[#E2E8F0] text-[#64748B]"}`}>En attente</button>
          </div>
          {error && <p className="mt-3 text-[13px] text-[#DC3545]">{error}</p>}
          <div className="mt-5 flex justify-end gap-2">
            <Link href="/tresorerie" className="flex h-10 items-center rounded-md border border-[#E2E8F0] px-4 text-[13px]">Annuler</Link>
            <button className="h-10 rounded-md bg-[#059669] px-4 text-[13px] font-medium text-white">Enregistrer</button>
          </div>
        </form>
      )}
    </div>
  );
}
