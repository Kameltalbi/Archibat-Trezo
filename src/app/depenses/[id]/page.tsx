"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/ui";
import { expenseLabel, formatDate, formatDt, movementLabel, statusTone } from "@/lib/finance";
import { useCan } from "@/lib/use-access";

type Account = { id: string; name: string; active?: boolean };
type Settlement = { id: string; date: string; amountMillimes: number; method: string; status: string; reference: string | null; account?: { name: string } | null };
type Expense = {
  id: string;
  designation: string;
  beneficiary: string | null;
  toPayMillimes: number;
  paidMillimes: number;
  status: string;
  commitmentDate: string;
  predictedPaymentDate?: string | null;
  category?: { name: string };
  project?: { name: string } | null;
  settlements: Settlement[];
};

export default function DepenseDetailPage() {
  const params = useParams<{ id: string }>();
  const canWrite = useCan("expenses:write");
  const router = useRouter();
  const [expense, setExpense] = useState<Expense | null | undefined>(undefined);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [status, setStatus] = useState("VALIDATED");
  const [error, setError] = useState("");

  const load = useCallback(() => {
    void Promise.all([
      fetch(`/api/v1/expenses?id=${params.id}`).then((response) => response.ok ? response.json() : []),
      fetch("/api/v1/accounts").then((response) => response.ok ? response.json() : []),
    ]).then(([expenses, nextAccounts]: [Expense[], Account[]]) => {
      setExpense(expenses.find((item) => item.id === params.id) ?? null);
      setAccounts(nextAccounts.filter((account) => account.active !== false));
    });
  }, [params.id]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (!expense || window.location.hash !== "#paiement") return;
    document.getElementById("paiement")?.scrollIntoView({ block: "start" });
    document.querySelector<HTMLInputElement>("#paiement input[name=amount]")?.focus();
  }, [expense]);

  if (expense === undefined) return <p className="text-[13px] text-[#64748B]">Chargement de la dépense…</p>;
  if (!expense) return <p className="text-[13px]">Dépense introuvable. <Link href="/depenses" className="text-[#059669]">Retour</Link></p>;
  const current = expense;
  const remaining = current.toPayMillimes - current.paidMillimes;

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const form = new FormData(event.currentTarget);
    const response = await fetch("/api/v1/expense-settlements", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        expenseId: current.id,
        date: form.get("date"),
        amountMillimes: Math.round(Number(form.get("amount")) * 1000),
        method: form.get("method"),
        accountId: form.get("accountId") || null,
        reference: form.get("reference"),
        status,
      }),
    });
    if (!response.ok) {
      setError((await response.json()).error ?? "Paiement impossible.");
      return;
    }
    router.refresh();
    load();
  }

  async function cancel(id: string) {
    const response = await fetch("/api/v1/expense-settlements", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, status: "CANCELLED" }) });
    if (!response.ok) setError("Annulation impossible.");
    else load();
  }

  return (
    <>
      <nav className="mb-4 hidden gap-2 text-[13px] text-[#64748B] lg:flex"><Link href="/depenses">Dépenses</Link><span>›</span><span className="text-[#1E293B]">{expense.designation}</span></nav>
      <PageHeader mobile="title" title={current.designation} description={`${current.category?.name ?? "Sans catégorie"} · ${formatDate(current.commitmentDate)}`} status={<StatusBadge label={expenseLabel(current.status)} tone={statusTone(current.status)} />} action={<Link href="/depenses" aria-label="Retour" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#E2E8F0] bg-white text-[13px] text-[#1E293B] lg:h-9 lg:w-auto lg:gap-2 lg:rounded-md lg:px-3"><ArrowLeft size={16} /><span className="hidden lg:inline">Retour</span></Link>} />
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <Info label="Engagé" value={formatDt(current.toPayMillimes)} />
        <Info label="Payé" value={formatDt(current.paidMillimes)} />
        <Info label="Reste à payer" value={formatDt(remaining)} />
      </div>
      <p className="mt-3 text-[13px] text-[#64748B]">{current.beneficiary || "Bénéficiaire non renseigné"}{current.project ? ` · ${current.project.name}` : ""}</p>
      <section className="mt-4 rounded-md border border-[#E2E8F0] bg-white px-5 py-4">
        <h2 className="text-[16px] font-semibold">Paiements</h2>
        {current.settlements.length === 0 ? <p className="mt-2 text-[13px] text-[#64748B]">Aucun paiement. L’engagement n’a pas encore de décaissement.</p> : current.settlements.map((settlement) => (
          <div key={settlement.id} className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[13px]">
            <span>{formatDate(settlement.date)} · {formatDt(settlement.amountMillimes)} · {settlement.method} · {movementLabel(settlement.status)}{settlement.account ? ` · ${settlement.account.name}` : ""}</span>
            {canWrite && settlement.status !== "CANCELLED" && <button type="button" onClick={() => void cancel(settlement.id)} className="text-[#DC3545]">Annuler</button>}
          </div>
        ))}
        {canWrite && remaining > 0 && current.status !== "CANCELLED" && (
          <form id="paiement" key={current.paidMillimes} onSubmit={submit} className="mt-5 grid grid-cols-1 gap-3 border-t border-[#E2E8F0] pt-4 md:grid-cols-2">
            <label className="text-[13px] font-medium">Date<input name="date" required type="date" defaultValue={(current.predictedPaymentDate || current.commitmentDate).slice(0, 10)} className="mt-1 h-10 w-full rounded-md border border-[#E2E8F0] px-3" /></label>
            <label className="text-[13px] font-medium">Montant<input name="amount" required type="number" inputMode="decimal" min="0.001" max={(remaining / 1000).toFixed(3)} step="0.001" defaultValue={(remaining / 1000).toFixed(3)} className="mt-1 h-10 w-full rounded-md border border-[#E2E8F0] px-3" /></label>
            <label className="text-[13px] font-medium">Mode<select name="method" className="mt-1 h-10 w-full rounded-md border border-[#E2E8F0] px-3"><option>Virement bancaire</option><option>Chèque</option><option>Espèces</option><option>Autre</option></select></label>
            <label className="text-[13px] font-medium">Compte<select name="accountId" required={status === "VALIDATED"} className="mt-1 h-10 w-full rounded-md border border-[#E2E8F0] px-3"><option value="">{accounts.length === 0 ? "Aucun compte configuré" : "Sélectionner"}</option>{accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select></label>
            <label className="text-[13px] font-medium">Référence<input name="reference" className="mt-1 h-10 w-full rounded-md border border-[#E2E8F0] px-3" /></label>
            <label className="text-[13px] font-medium">Statut<select value={status} onChange={(event) => setStatus(event.target.value)} className="mt-1 h-10 w-full rounded-md border border-[#E2E8F0] px-3"><option value="PENDING">À payer, non encore débité</option><option value="VALIDATED">Paiement effectif</option></select></label>
            {accounts.length === 0 && <p className="text-[13px] text-[#64748B] sm:col-span-2">Aucun compte configuré. <Link href="/parametres?section=comptes" className="text-[#059669]">Créer un compte</Link></p>}
            {error && <p className="text-[13px] text-[#DC3545] sm:col-span-2">{error}</p>}
            <button className="h-10 rounded-md bg-[#059669] px-4 text-[13px] font-medium text-white sm:col-span-2">Enregistrer le paiement</button>
          </form>
        )}
      </section>
    </>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return <div className="rounded-md border border-[#E2E8F0] bg-white px-4 py-3"><div className="text-[12px] text-[#64748B]">{label}</div><div className="mt-1 text-[16px] font-semibold tabular-nums">{value}</div></div>;
}
