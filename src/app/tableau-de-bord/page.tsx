"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { PageHeader } from "@/components/page-header";
import { MetricCard, Section } from "@/components/ui";
import { formatDt } from "@/lib/finance";

type Summary = {
  exerciseName: string | null;
  objectiveMillimes: number;
  salesHtMillimes: number;
  salesMonthHtMillimes: number;
  realizationRate: number | null;
  invoicedTtcMillimes: number;
  effectiveCollectionsMillimes: number;
  pendingCollectionsMillimes: number;
  unreconciledMillimes: number;
  openReceivablesMillimes: number;
  overdueMillimes: number;
  expensesEngagedMillimes: number;
  expensesPaidMillimes: number;
  treasuryMillimes: number | null;
  accountsConfigured: boolean;
};

const empty: Summary = {
  exerciseName: null,
  objectiveMillimes: 0,
  salesHtMillimes: 0,
  salesMonthHtMillimes: 0,
  realizationRate: null,
  invoicedTtcMillimes: 0,
  effectiveCollectionsMillimes: 0,
  pendingCollectionsMillimes: 0,
  unreconciledMillimes: 0,
  openReceivablesMillimes: 0,
  overdueMillimes: 0,
  expensesEngagedMillimes: 0,
  expensesPaidMillimes: 0,
  treasuryMillimes: null,
  accountsConfigured: false,
};

export default function TableauDeBordPage() {
  const [summary, setSummary] = useState<Summary>(empty);
  const [monthly, setMonthly] = useState<{ name: string; ht: number }[]>([]);

  useEffect(() => {
    void Promise.all([
      fetch("/api/v1/summary").then((response) => (response.ok ? response.json() : empty)),
      fetch("/api/v1/sales").then((response) => (response.ok ? response.json() : [])),
    ]).then(([nextSummary, sales]: [Summary, { saleDate: string; htMillimes: number }[]]) => {
      setSummary(nextSummary);
      const now = new Date();
      setMonthly(Array.from({ length: 6 }, (_, index) => {
        const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5 + index, 1));
        const value = sales.filter((item) => {
          const saleDate = new Date(item.saleDate);
          return saleDate.getUTCMonth() === date.getUTCMonth() && saleDate.getUTCFullYear() === date.getUTCFullYear();
        }).reduce((sum, item) => sum + item.htMillimes, 0);
        return { name: date.toLocaleDateString("fr-TN", { month: "short", timeZone: "UTC" }), ht: Math.round(value / 1000) };
      }));
    });
  }, []);

  const rate = summary.realizationRate === null ? "Objectif non défini" : `${Math.round(summary.realizationRate * 1000) / 10} %`;

  return (
    <>
      <PageHeader title="Tableau de bord" description={summary.exerciseName ? `Exercice ${summary.exerciseName}` : "Aucun exercice configuré : toutes les opérations sont prises en compte."} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard href="/parametres" label="Objectif annuel HT" value={summary.objectiveMillimes > 0 ? formatDt(summary.objectiveMillimes) : "Non défini"} detail="Paramètres de l’exercice" accent="blue" />
        <MetricCard href="/ventes" label="Chiffre d’affaires HT" value={formatDt(summary.salesHtMillimes)} detail="Ventes hors taxes" accent="green" />
        <MetricCard href="/ventes" label="CA HT du mois" value={formatDt(summary.salesMonthHtMillimes)} detail={rate} />
        <MetricCard href="/recouvrement" label="Montant facturé TTC" value={formatDt(summary.invoicedTtcMillimes)} detail="Factures émises" accent="orange" />
      </div>
      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard href="/tresorerie" label="Encaissements effectifs" value={formatDt(summary.effectiveCollectionsMillimes)} detail="Règlements rapprochés d’un compte" accent="green" />
        <MetricCard href="/recouvrement?filtre=ouvertes" label="Créances ouvertes" value={formatDt(summary.openReceivablesMillimes)} detail="Solde restant à recouvrer" accent="blue" />
        <MetricCard href="/recouvrement?filtre=echues" label="Créances échues" value={formatDt(summary.overdueMillimes)} detail="Échéance dépassée" accent="red" />
        <MetricCard href="/tresorerie" label="Trésorerie disponible" value={summary.accountsConfigured && summary.treasuryMillimes !== null ? formatDt(summary.treasuryMillimes) : "Aucun compte configuré"} detail={summary.accountsConfigured ? "Soldes initiaux et mouvements validés" : "Configurer un compte"} accent="green" />
      </div>
      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard href="/depenses" label="Dépenses engagées" value={formatDt(summary.expensesEngagedMillimes)} detail="Engagements hors annulés" accent="blue" />
        <MetricCard href="/depenses?filtre=payees" label="Dépenses payées" value={formatDt(summary.expensesPaidMillimes)} detail="Paiements validés" accent="green" />
        <MetricCard href="/recouvrement?filtre=attente" label="Effets non encaissés" value={formatDt(summary.pendingCollectionsMillimes)} detail="Chèques et effets en attente" accent="orange" />
        <MetricCard href="/tresorerie?onglet=rapprochement" label="Règlements à rapprocher" value={formatDt(summary.unreconciledMillimes)} detail="Validés sans mouvement de trésorerie" accent="orange" />
      </div>
      <div className="mt-4">
        <Section title="Chiffre d’affaires HT sur 6 mois" action={<Link href="/ventes" className="text-[13px] font-medium text-[#059669]">Voir les ventes</Link>}>
          <div className="h-[260px] px-5 py-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthly}>
                <CartesianGrid stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: "#64748B" }} />
                <YAxis tick={{ fontSize: 12, fill: "#64748B" }} />
                <Tooltip />
                <Bar dataKey="ht" name="HT" fill="#10B981" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Section>
      </div>
    </>
  );
}
