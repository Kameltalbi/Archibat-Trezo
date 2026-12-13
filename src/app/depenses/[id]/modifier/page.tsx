"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Save } from "lucide-react";
import { PageHeader } from "@/components/page-header";

type Option = { id: string; name: string };
type Expense = {
  id: string;
  designation: string;
  beneficiary: string | null;
  categoryId: string;
  projectId: string | null;
  htMillimes: number;
  vatMillimes: number;
  toPayMillimes: number;
  commitmentDate: string;
  contractDueDate: string | null;
  predictedPaymentDate: string | null;
  comments: string | null;
};

export default function ModifierDepensePage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [expense, setExpense] = useState<Expense | null | undefined>(undefined);
  const [categories, setCategories] = useState<Option[]>([]);
  const [projects, setProjects] = useState<Option[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    void Promise.all([
      fetch(`/api/v1/expenses?id=${params.id}`).then((response) => response.ok ? response.json() : []),
      fetch("/api/v1/categories").then((response) => response.ok ? response.json() : []),
      fetch("/api/v1/projects").then((response) => response.ok ? response.json() : []),
    ]).then(([expenses, nextCategories, nextProjects]: [Expense[], Option[], Option[]]) => {
      setExpense(expenses.find((item) => item.id === params.id) ?? null);
      setCategories(nextCategories);
      setProjects(nextProjects);
    });
  }, [params.id]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const form = new FormData(event.currentTarget);
    const response = await fetch("/api/v1/expenses", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: params.id,
        designation: form.get("designation"),
        beneficiary: form.get("beneficiary"),
        categoryId: form.get("categoryId"),
        projectId: form.get("projectId"),
        htMillimes: Math.round(Number(form.get("ht") || 0) * 1000),
        vatMillimes: Math.round(Number(form.get("vat") || 0) * 1000),
        toPayMillimes: Math.round(Number(form.get("toPay") || 0) * 1000),
        commitmentDate: form.get("commitmentDate"),
        contractDueDate: form.get("contractDueDate"),
        predictedPaymentDate: form.get("predictedPaymentDate"),
        comments: form.get("comments"),
      }),
    });
    if (!response.ok) {
      setError((await response.json()).error ?? "Modification impossible.");
      return;
    }
    router.push(`/depenses/${params.id}`);
  }

  if (expense === undefined) return <p className="text-[13px] text-[#64748B]">Chargement de la dépense…</p>;
  if (!expense) return <p className="text-[13px]">Dépense introuvable. <Link href="/depenses" className="text-[#059669]">Retour</Link></p>;

  return (
    <>
      <PageHeader title="Modifier la dépense" description={expense.designation} action={<Link href={`/depenses/${expense.id}`} className="flex h-9 items-center gap-2 rounded-md border border-[#E2E8F0] bg-white px-3 text-[13px]"><ArrowLeft size={16} /> Retour</Link>} />
      <form onSubmit={submit} className="max-w-[920px] rounded-md border border-[#E2E8F0] bg-white p-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="text-[13px] font-medium">Désignation<input name="designation" required defaultValue={expense.designation} className="mt-2 h-10 w-full rounded-md border border-[#E2E8F0] px-3" /></label>
          <label className="text-[13px] font-medium">Bénéficiaire<input name="beneficiary" defaultValue={expense.beneficiary ?? ""} className="mt-2 h-10 w-full rounded-md border border-[#E2E8F0] px-3" /></label>
          <label className="text-[13px] font-medium">Catégorie<select name="categoryId" required defaultValue={expense.categoryId} className="mt-2 h-10 w-full rounded-md border border-[#E2E8F0] px-3">{categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          <label className="text-[13px] font-medium">Projet<select name="projectId" defaultValue={expense.projectId ?? ""} className="mt-2 h-10 w-full rounded-md border border-[#E2E8F0] px-3"><option value="">Sans projet</option>{projects.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          <label className="text-[13px] font-medium">Date d’engagement<input name="commitmentDate" required type="date" defaultValue={expense.commitmentDate.slice(0, 10)} className="mt-2 h-10 w-full rounded-md border border-[#E2E8F0] px-3" /></label>
          <label className="text-[13px] font-medium">Échéance<input name="contractDueDate" type="date" defaultValue={expense.contractDueDate?.slice(0, 10) ?? ""} className="mt-2 h-10 w-full rounded-md border border-[#E2E8F0] px-3" /></label>
          <label className="text-[13px] font-medium">Montant HT<input name="ht" type="number" inputMode="decimal" min="0" step="0.001" defaultValue={(expense.htMillimes / 1000).toFixed(3)} className="mt-2 h-10 w-full rounded-md border border-[#E2E8F0] px-3 tabular-nums" /></label>
          <label className="text-[13px] font-medium">TVA<input name="vat" type="number" inputMode="decimal" min="0" step="0.001" defaultValue={(expense.vatMillimes / 1000).toFixed(3)} className="mt-2 h-10 w-full rounded-md border border-[#E2E8F0] px-3 tabular-nums" /></label>
          <label className="text-[13px] font-medium">Montant à décaisser<input name="toPay" required type="number" inputMode="decimal" min="0.001" step="0.001" defaultValue={(expense.toPayMillimes / 1000).toFixed(3)} className="mt-2 h-10 w-full rounded-md border border-[#E2E8F0] px-3 tabular-nums" /></label>
          <label className="text-[13px] font-medium">Paiement prévisionnel<input name="predictedPaymentDate" type="date" defaultValue={expense.predictedPaymentDate?.slice(0, 10) ?? ""} className="mt-2 h-10 w-full rounded-md border border-[#E2E8F0] px-3" /></label>
        </div>
        <label className="mt-4 block text-[13px] font-medium">Commentaires<textarea name="comments" rows={3} defaultValue={expense.comments ?? ""} className="mt-2 w-full rounded-md border border-[#E2E8F0] px-3 py-2" /></label>
        {error && <p className="mt-4 text-[13px] text-[#DC3545]">{error}</p>}
        <div className="mt-5 flex justify-end"><button className="flex h-10 items-center gap-2 rounded-md bg-[#059669] px-4 text-[13px] font-medium text-white"><Save size={16} /> Enregistrer</button></div>
      </form>
    </>
  );
}
