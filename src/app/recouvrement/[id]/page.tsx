"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AlertTriangle, ArrowLeft, CheckCircle2, ExternalLink, FileText, Handshake, Landmark, Wallet } from "lucide-react";
import { formatDate, formatDt, invoiceLabel, movementLabel, statusTone } from "@/lib/finance";
import { StatusBadge } from "@/components/ui";
import { useCan } from "@/lib/use-access";

type Account = { id: string; name: string; type: string; active?: boolean };
type Payment = {
  id: string;
  date: string;
  amountMillimes: number;
  method: string;
  status: string;
  reference: string | null;
  accountId: string | null;
  movementId?: string | null;
  account?: Account | null;
};
type Relaunch = { id: string; date: string; method: string; response: string | null; comments: string | null; promiseMillimes?: number | null; promisedDate?: string | null };
type Invoice = {
  id: string;
  number: string;
  status: string;
  ttcMillimes: number;
  receivedMillimes: number;
  withholdingMillimes: number;
  dueDate: string;
  predictedDate: string | null;
  client?: { id: string; name: string } | null;
  sale?: { id: string; designation: string; comments: string | null; activity?: { name: string } | null; project?: { name: string } | null } | null;
  payments: Payment[];
  relaunches?: Relaunch[];
};

export default function RecouvrementDetailPage() {
  const params = useParams<{ id: string }>();
  const canWrite = useCan("collections:write");
  const [invoice, setInvoice] = useState<Invoice | null | undefined>(undefined);
  const [denied, setDenied] = useState(false);
  const load = useCallback(() => {
    void fetch(`/api/v1/invoices?id=${params.id}`).then(async (response) => {
      setDenied(response.status === 401);
      const data: Invoice[] = response.ok ? await response.json() : [];
      setInvoice(response.ok ? data.find((item) => item.id === params.id) ?? null : null);
    });
  }, [params.id]);

  useEffect(() => {
    load();
  }, [load]);

  if (invoice === undefined) {
    return <p className="text-[13px] text-[#64748B]">Chargement du suivi…</p>;
  }

  if (denied) {
    return (
      <div className="rounded-md border border-[#E2E8F0] bg-white p-6">
        <p className="text-[14px] text-[#1E293B]">Connectez-vous pour ouvrir le suivi de cette facture.</p>
        <Link href="/connexion" className="mt-4 inline-flex text-[13px] font-medium text-[#059669]">Se connecter</Link>
      </div>
    );
  }

  if (!invoice) {
    return (
      <div className="rounded-md border border-[#E2E8F0] bg-white p-6">
        <p className="text-[14px] text-[#1E293B]">Cette facture est introuvable.</p>
        <Link href="/recouvrement" className="mt-4 inline-flex text-[13px] font-medium text-[#059669]">Retour au recouvrement</Link>
      </div>
    );
  }

  async function cancel(paymentId: string) {
    const response = await fetch("/api/v1/payments", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: paymentId, status: "CANCELLED" }) });
    if (response.ok) load();
  }

  const remaining = invoice.ttcMillimes - invoice.receivedMillimes - invoice.withholdingMillimes;
  const unassigned = invoice.payments.filter((payment) => payment.status === "VALIDATED" && !payment.movementId);
  const paymentLabel = invoice.receivedMillimes <= 0 ? "Aucun règlement" : remaining > 0 ? "Règlement partiel" : "Règlement";
  const promises = (invoice.relaunches ?? []).filter((relaunch) => relaunch.promisedDate || (relaunch.promiseMillimes ?? 0) > 0);

  return (
    <div className="mx-auto max-w-[1080px]">
      <div className="mb-3 flex items-start gap-2 lg:hidden">
        <Link href="/recouvrement" aria-label="Retour" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#E2E8F0] bg-white text-[#1E293B]"><ArrowLeft size={18} /></Link>
        <div className="min-w-0 flex-1">
          <h1 className="break-words text-[18px] font-semibold leading-tight text-[#1E293B]">{invoice.client?.name ?? invoice.number}</h1>
          <p className="mt-0.5 text-[13px] text-[#64748B]">{invoice.number}</p>
        </div>
        <StatusBadge label={invoiceLabel(invoice.status)} tone={statusTone(invoice.status)} />
      </div>
      <nav className="mb-4 hidden flex-wrap items-center gap-2 text-[13px] text-[#64748B] lg:flex" aria-label="Fil d’Ariane">
        <Link href="/ventes" className="hover:text-[#1E293B]">Ventes</Link>
        <span aria-hidden="true">›</span>
        <Link href="/recouvrement" className="hover:text-[#1E293B]">Factures</Link>
        <span aria-hidden="true">›</span>
        <span className="font-medium text-[#1E293B]">{invoice.number}</span>
      </nav>

      <div className="hidden flex-wrap items-center justify-between gap-3 lg:flex">
        <h1 className="text-[28px] font-semibold tracking-tight text-[#1E293B]">Suivi de la facture</h1>
        <Link href="/recouvrement" className="flex h-9 items-center gap-2 rounded-md border border-[#E2E8F0] bg-white px-3 text-[13px] text-[#1E293B]">
          <ArrowLeft size={16} /> Retour
        </Link>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#E8F7F1] text-[#059669]"><Landmark size={20} /></span>
        <span className="min-w-0 break-words text-[18px] font-semibold text-[#1E293B] lg:text-[22px]">{invoice.client?.name ?? "Client non renseigné"}</span>
        <span className="text-[#CBD5E1]" aria-hidden="true">|</span>
        {invoice.client ? <Link href={`/clients/${invoice.client.id}`} className="inline-flex items-center gap-1 text-[14px] font-medium text-[#059669]">Voir la fiche client <ExternalLink size={14} /></Link> : null}
      </div>

      <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-3">
        <article className="flex items-center gap-3 rounded-lg border border-[#E2E8F0] bg-white px-4 py-4">
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#E8F7F1] text-[#059669]"><FileText size={18} /></span>
          <div>
            <div className="text-[13px] text-[#64748B]">Facturé TTC</div>
            <div className="break-words text-[clamp(16px,4.5vw,20px)] font-semibold tabular-nums text-[#1E293B]">{formatDt(invoice.ttcMillimes)}</div>
          </div>
        </article>
        <article className="flex items-center gap-3 rounded-lg border border-[#E2E8F0] bg-white px-4 py-4">
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#E8F7F1] text-[#059669]"><CheckCircle2 size={18} /></span>
          <div>
            <div className="text-[13px] text-[#64748B]">Déjà réglé</div>
            <div className="break-words text-[clamp(16px,4.5vw,20px)] font-semibold tabular-nums text-[#1E293B]">{formatDt(invoice.receivedMillimes)}</div>
          </div>
        </article>
        <article className="flex items-center gap-3 rounded-lg border border-[#E2E8F0] bg-white px-4 py-4">
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#FDECEC] text-[#DC3545]"><Wallet size={18} /></span>
          <div>
            <div className="text-[13px] text-[#64748B]">Reste à payer</div>
            <div className="break-words text-[clamp(16px,4.5vw,20px)] font-semibold tabular-nums text-[#1E293B]">{formatDt(remaining)}</div>
          </div>
        </article>
      </div>

      <section className="mt-4 rounded-lg border border-[#E2E8F0] bg-white">
        <h2 className="border-b border-[#E2E8F0] px-5 py-4 text-[16px] font-semibold text-[#1E293B]">Opérations liées</h2>
        <ul>
          <li className="flex items-center justify-between gap-3 border-b border-[#E2E8F0] px-5 py-4">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#E8F7F1] text-[#059669]"><Handshake size={16} /></span>
              <div>
                <div className="text-[14px] font-medium text-[#059669]">Vente · {invoice.sale?.designation ?? "Vente"}</div>
                <div className="text-[12px] text-[#64748B]">{invoice.sale?.activity?.name ?? "Activité non renseignée"}{invoice.sale?.project ? ` · ${invoice.sale.project.name}` : ""}{invoice.sale?.comments ? ` · ${invoice.sale.comments}` : ""}</div>
              </div>
            </div>
            {invoice.sale ? <Link href={`/ventes/${invoice.sale.id}`} className="inline-flex items-center gap-1 text-[13px] font-medium text-[#059669]">Voir la vente <ExternalLink size={14} /></Link> : null}
          </li>
          <li className="flex items-center justify-between gap-3 border-b border-[#E2E8F0] px-5 py-4">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#E8F7F1] text-[#059669]"><FileText size={16} /></span>
              <div>
                <div className="text-[14px] font-medium text-[#059669]">Facture · {invoice.number}</div>
                <div className="text-[12px] text-[#64748B]">
                  Échéance {formatDate(invoice.dueDate)}
                  {invoice.predictedDate ? ` · Encaissement prévu ${formatDate(invoice.predictedDate)}` : ""}
                </div>
              </div>
            </div>
            <span className="text-[13px] text-[#64748B]">Facture affichée</span>
          </li>
          <li id="reglement" className="px-5 py-4">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#E8F7F1] text-[#059669]"><Landmark size={16} /></span>
              <div className="text-[14px] font-medium text-[#059669]">{paymentLabel}</div>
            </div>
            {invoice.payments.length === 0 ? <p className="mt-3 text-[13px] text-[#64748B]">Aucun règlement.</p> : invoice.payments.map((payment) => (
              <div key={payment.id} className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[13px] text-[#64748B]">
                <span>{formatDate(payment.date)} · {formatDt(payment.amountMillimes)} · {payment.method} · {movementLabel(payment.status)}{payment.account ? ` · ${payment.account.name}` : ""}{payment.reference ? ` · ${payment.reference}` : ""}</span>
                {canWrite && payment.status !== "CANCELLED" && <button type="button" onClick={() => void cancel(payment.id)} className="text-[#DC3545]">Annuler</button>}
              </div>
            ))}
          </li>
        </ul>
      </section>

      {(invoice.relaunches?.length ?? 0) > 0 && (
        <section className="mt-4 rounded-lg border border-[#E2E8F0] bg-white px-5 py-4">
          <h2 className="text-[16px] font-semibold text-[#1E293B]">Relances</h2>
          {invoice.relaunches?.map((relaunch) => (
            <p key={relaunch.id} className="mt-2 break-words text-[13px] text-[#64748B]">{formatDate(relaunch.date)} · {relaunch.method}{relaunch.response ? ` · ${relaunch.response}` : ""}{relaunch.comments ? ` · ${relaunch.comments}` : ""}</p>
          ))}
        </section>
      )}

      <section className="mt-4 rounded-lg border border-[#E2E8F0] bg-white px-5 py-4">
        <h2 className="text-[16px] font-semibold text-[#1E293B]">Promesses de règlement</h2>
        {promises.length === 0 ? <p className="mt-2 text-[13px] text-[#64748B]">Aucune promesse enregistrée.</p> : promises.map((relaunch) => (
          <p key={relaunch.id} className="mt-2 break-words text-[13px] text-[#1E293B]">{relaunch.promisedDate ? formatDate(relaunch.promisedDate) : formatDate(relaunch.date)} · {relaunch.promiseMillimes ? formatDt(relaunch.promiseMillimes) : "Montant non précisé"}{relaunch.comments ? ` · ${relaunch.comments}` : ""}</p>
        ))}
      </section>

      <div className="mt-4 rounded-lg border border-[#E2E8F0] bg-white px-5 py-4">
        <div className="text-[13px] text-[#64748B]">Solde restant</div>
        <div className="mt-1 break-words text-[24px] font-semibold tabular-nums text-[#1E293B]">{formatDt(remaining)}</div>
        {canWrite ? <div className="form-actions mt-4 flex flex-col gap-2 sm:flex-row">
          <Link href={`/recouvrement/${invoice.id}/modifier`} className="flex h-11 items-center justify-center rounded-lg border border-[#E2E8F0] px-4 text-[14px]">Modifier</Link>
          <Link href={`/recouvrement/nouveau?facture=${invoice.id}`} className="flex h-11 items-center justify-center rounded-lg bg-[#059669] px-4 text-[14px] font-medium text-white">Enregistrer un règlement</Link>
        </div> : null}
      </div>

      {unassigned.length > 0 && (
        <section className="mt-4 flex flex-col gap-4 rounded-lg border border-[#F3E2B8] bg-[#FFF8EB] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex gap-3">
            <AlertTriangle className="mt-0.5 shrink-0 text-[#D97706]" size={18} />
            <div>
              <div className="text-[14px] font-semibold text-[#1E293B]">Compte à préciser</div>
              <p className="mt-0.5 text-[13px] text-[#64748B]">Ce règlement validé n’a pas encore de mouvement de trésorerie. Le rapprochement ne crée rien sans votre confirmation.</p>
            </div>
          </div>
          <Link href="/tresorerie?onglet=rapprochement" className="inline-flex h-10 items-center justify-center rounded-md bg-[#059669] px-4 text-[13px] font-semibold text-white">Rapprocher</Link>
        </section>
      )}
    </div>
  );
}
