"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/page-header";

type Option = { id: string; name: string; active?: boolean };
type Account = { id: string; name: string; active?: boolean };

const frequencies = [
  { id: "WEEKLY", label: "Hebdomadaire" },
  { id: "MONTHLY", label: "Mensuelle" },
  { id: "QUARTERLY", label: "Trimestrielle" },
  { id: "SEMIANNUAL", label: "Semestrielle" },
  { id: "ANNUAL", label: "Annuelle" },
];

const fallbackMethods = ["Virement bancaire", "Chèque", "Effet", "Espèces", "Autre"];

function localToday() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

const field = "mt-1.5 h-10 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-[13px]";

export default function NouvelleDepensePage() {
  const router = useRouter();
  const [categories, setCategories] = useState<Option[]>([]);
  const [projects, setProjects] = useState<Option[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [methods, setMethods] = useState<string[]>(fallbackMethods);
  const [categoryId, setCategoryId] = useState("");
  const [designation, setDesignation] = useState("");
  const [suggested, setSuggested] = useState("");
  const [paid, setPaid] = useState(false);
  const [paymentDate, setPaymentDate] = useState(localToday);
  const [recurring, setRecurring] = useState(false);
  const [startDate, setStartDate] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    void Promise.all(["categories", "projects", "accounts", "payment-methods"].map((resource) => fetch(`/api/v1/${resource}`).then((response) => response.ok ? response.json() : []))).then((result) => {
      const [nextCategories, nextProjects, nextAccounts, nextMethods] = result as [Option[], Option[], Account[], Option[]];
      setCategories(nextCategories.filter((item) => item.active !== false));
      setProjects(nextProjects);
      setAccounts(nextAccounts.filter((item) => item.active !== false));
      const names = nextMethods.filter((item) => item.active !== false).map((item) => item.name);
      if (names.length > 0) setMethods(names);
    });
  }, []);

  function chooseCategory(id: string) {
    const name = categories.find((item) => item.id === id)?.name ?? "";
    setCategoryId(id);
    setDesignation((current) => !current || current === suggested ? name : current);
    setSuggested(name);
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const form = new FormData(event.currentTarget);
    const amount = form.get("toPay");
    const ht = form.get("ht");
    const vat = form.get("vat");
    const response = await fetch("/api/v1/expenses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        categoryId,
        designation,
        toPayMillimes: Math.round(Number(amount) * 1000),
        paymentDate,
        paid,
        accountId: paid ? form.get("accountId") : null,
        method: paid ? form.get("method") : null,
        beneficiary: form.get("beneficiary") || null,
        projectId: form.get("projectId") || null,
        htMillimes: ht ? Math.round(Number(ht) * 1000) : null,
        vatMillimes: vat ? Math.round(Number(vat) * 1000) : null,
        commitmentDate: form.get("commitmentDate") || null,
        contractDueDate: form.get("contractDueDate") || null,
        comments: form.get("comments") || null,
        recurring: recurring ? { frequency: form.get("frequency"), startDate: form.get("startDate"), endDate: form.get("endDate") || null } : null,
      }),
    });
    if (!response.ok) {
      setError((await response.json()).error ?? "Impossible d’enregistrer la dépense.");
      return;
    }
    router.push("/depenses");
  }

  return (
    <div className="mx-auto max-w-[750px]">
      <PageHeader title="Nouvelle dépense" description="" action={<Link href="/depenses" className="flex h-9 items-center gap-2 rounded-md border border-[#E2E8F0] bg-white px-3 text-[13px]"><ArrowLeft size={16} /> Retour</Link>} />
      <form onSubmit={submit} className="rounded-md border border-[#E2E8F0] bg-white p-5">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <label className="text-[13px] font-medium text-[#1E293B]">Catégorie
            <select required value={categoryId} onChange={(event) => chooseCategory(event.target.value)} className={field}>
              <option value="">Sélectionner</option>
              {categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
          <label className="text-[13px] font-medium text-[#1E293B]">Désignation
            <input required value={designation} onChange={(event) => setDesignation(event.target.value)} className={field} />
          </label>
          <label className="text-[13px] font-medium text-[#1E293B] md:col-span-2">Montant à décaisser
            <input name="toPay" required type="number" min="0.001" step="0.001" inputMode="decimal" className="mt-1.5 h-14 w-full rounded-md border border-[#E2E8F0] px-3 text-[28px] font-semibold tabular-nums text-[#1E293B]" />
          </label>
          <label className="text-[13px] font-medium text-[#1E293B]">{paid ? "Date de paiement" : "Date de paiement prévue"}
            <input required type="date" value={paymentDate} onChange={(event) => setPaymentDate(event.target.value)} suppressHydrationWarning className={field} />
          </label>
          <div>
            <div className="text-[13px] font-medium text-[#1E293B]">Statut</div>
            <div className="mt-1.5 grid grid-cols-2 gap-2" role="radiogroup" aria-label="Statut">
              <button type="button" aria-pressed={!paid} onClick={() => setPaid(false)} className={`h-10 rounded-md text-[13px] font-medium ${paid ? "border border-[#E2E8F0] bg-white text-[#1E293B]" : "bg-[#142C3E] text-white"}`}>À payer</button>
              <button type="button" aria-pressed={paid} onClick={() => setPaid(true)} className={`h-10 rounded-md text-[13px] font-medium ${paid ? "bg-[#059669] text-white" : "border border-[#E2E8F0] bg-white text-[#1E293B]"}`}>Payée</button>
            </div>
          </div>
        </div>

        {categories.length === 0 && <p className="mt-3 text-[13px] text-[#64748B]">Aucune catégorie. <Link href="/parametres" className="text-[#059669]">Créer une catégorie</Link></p>}

        <label className="mt-4 flex items-center gap-2 text-[13px] font-medium text-[#1E293B]">
          <input type="checkbox" checked={recurring} onChange={(event) => { setRecurring(event.target.checked); if (event.target.checked) setStartDate((current) => current || paymentDate); }} />
          Dépense récurrente
        </label>
        {recurring && (
          <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-2">
            <label className="text-[13px] font-medium text-[#1E293B]">Fréquence
              <select name="frequency" className={field}>{frequencies.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select>
            </label>
            <label className="text-[13px] font-medium text-[#1E293B]">Date de début
              <input name="startDate" required type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} className={field} />
            </label>
            <label className="text-[13px] font-medium text-[#1E293B] md:col-span-2">Date de fin
              <input name="endDate" type="date" className={field} />
            </label>
          </div>
        )}

        {paid && (
          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            <label className="text-[13px] font-medium text-[#1E293B]">Compte bancaire ou caisse
              <select name="accountId" required className={field}>
                <option value="">{accounts.length === 0 ? "Aucun compte configuré" : "Sélectionner"}</option>
                {accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}
              </select>
            </label>
            <label className="text-[13px] font-medium text-[#1E293B]">Mode de paiement
              <select name="method" required className={field}>{methods.map((method) => <option key={method}>{method}</option>)}</select>
            </label>
            {accounts.length === 0 && <p className="text-[13px] text-[#64748B] md:col-span-2">Aucun compte configuré. <Link href="/parametres?section=comptes" className="text-[#059669]">Créer un compte</Link></p>}
          </div>
        )}

        <details className="mt-5 rounded-md border border-[#E2E8F0]">
          <summary className="cursor-pointer px-4 py-3 text-[13px] font-medium text-[#1E293B]">Informations complémentaires</summary>
          <div className="grid grid-cols-1 gap-4 px-4 pb-4 md:grid-cols-2">
            <label className="text-[13px] font-medium text-[#1E293B]">Fournisseur ou bénéficiaire<input name="beneficiary" className={field} /></label>
            <label className="text-[13px] font-medium text-[#1E293B]">Projet
              <select name="projectId" className={field}><option value="">Sans projet</option>{projects.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
            </label>
            <label className="text-[13px] font-medium text-[#1E293B]">Montant HT<input name="ht" type="number" inputMode="decimal" min="0" step="0.001" className={`${field} tabular-nums`} /></label>
            <label className="text-[13px] font-medium text-[#1E293B]">TVA<input name="vat" type="number" inputMode="decimal" min="0" step="0.001" className={`${field} tabular-nums`} /></label>
            <label className="text-[13px] font-medium text-[#1E293B]">Date d’engagement<input name="commitmentDate" type="date" className={field} /></label>
            <label className="text-[13px] font-medium text-[#1E293B]">Échéance contractuelle<input name="contractDueDate" type="date" className={field} /></label>
            <label className="text-[13px] font-medium text-[#1E293B] md:col-span-2">Commentaire<textarea name="comments" rows={3} className="mt-1.5 w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-[13px]" /></label>
          </div>
        </details>

        {error && <p className="mt-4 text-[13px] text-[#DC3545]">{error}</p>}
        <div className="form-actions mt-5 flex justify-end gap-2">
          <Link href="/depenses" className="flex h-10 items-center rounded-md border border-[#E2E8F0] px-4 text-[13px]">Annuler</Link>
          <button className="h-10 rounded-md bg-[#059669] px-4 text-[13px] font-medium text-white">Enregistrer</button>
        </div>
      </form>
    </div>
  );
}
