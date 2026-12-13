"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CalendarDays, CircleAlert, TrendingUp, Users, Wallet } from "lucide-react";
import { CoveragePanel } from "@/components/coverage-panel";
import { canView } from "@/lib/access";
import { formatDtCompact, remainingMillimes } from "@/lib/finance";
import { useAccess } from "@/lib/use-access";

type Summary = {
  salesHtMillimes: number;
  openReceivablesMillimes: number;
  overdueMillimes: number;
  unreconciledMillimes: number;
  treasuryMillimes: number | null;
  accountsConfigured: boolean;
};

type Sale = { saleDate: string; htMillimes: number };
type Movement = { date: string; amountMillimes: number; direction: string; status: string; transferGroupId?: string | null };
type Invoice = { id: string; number: string; dueDate: string; ttcMillimes: number; receivedMillimes: number; withholdingMillimes: number; status: string; client?: { name: string } | null };
type Expense = { id: string; designation: string; beneficiary?: string | null; toPayMillimes: number; paidMillimes: number; commitmentDate: string; contractDueDate?: string | null; predictedPaymentDate?: string | null; status: string };

const RANGES = [
  { id: "month", label: "Ce mois", phrase: "ce mois", months: 1 },
  { id: "3m", label: "3 derniers mois", phrase: "les 3 derniers mois", months: 3 },
  { id: "6m", label: "6 derniers mois", phrase: "les 6 derniers mois", months: 6 },
  { id: "12m", label: "12 derniers mois", phrase: "les 12 derniers mois", months: 12 },
];
const MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

function monthStart(today: Date, offset: number) {
  return new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + offset, 1));
}

function inMonth(value: string, month: Date) {
  const date = new Date(value);
  return date.getUTCFullYear() === month.getUTCFullYear() && date.getUTCMonth() === month.getUTCMonth();
}

function dayLabel(value: string) {
  const date = new Date(value);
  return `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]}`;
}

export default function TableauDeBordPage() {
  const gate = useAccess();
  const showTreasury = gate.ready && canView(gate.access, "treasury");
  const showSales = gate.ready && canView(gate.access, "sales");
  const showCollections = gate.ready && canView(gate.access, "collections");
  const showExpenses = gate.ready && canView(gate.access, "expenses");
  const [summary, setSummary] = useState<Summary | null>(null);
  const [sales, setSales] = useState<Sale[]>([]);
  const [movements, setMovements] = useState<Movement[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const firstName = gate.name.trim().split(/\s+/)[0] ?? "";
  const [range, setRange] = useState("6m");
  useEffect(() => {
    // sessionStorage n'est pas disponible au rendu serveur : la restauration suit l'hydratation.
    const saved = sessionStorage.getItem("finbat-dashboard-range");
    if (saved && RANGES.some((item) => item.id === saved)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setRange(saved);
    }
  }, []);
  useEffect(() => { sessionStorage.setItem("finbat-dashboard-range", range); }, [range]);
  const today = useMemo(() => new Date(), []);
  const months = RANGES.find((item) => item.id === range)?.months ?? 6;
  const window = useMemo(() => Array.from({ length: months }, (_, index) => monthStart(today, index - months + 1)), [months, today]);

  useEffect(() => {
    if (!gate.ready) return;
    let cancel = false;
    const take = <T,>(url: string, apply: (data: T) => void) => {
      void fetch(url).then((response) => (response.ok ? response.json() : null)).then((data) => {
        if (!cancel && data) apply(data);
      });
    };
    if (canView(gate.access, "dashboard")) take("/api/v1/summary", setSummary);
    if (canView(gate.access, "sales")) take("/api/v1/sales?vue=liste", setSales);
    if (canView(gate.access, "treasury")) take("/api/v1/movements?vue=liste", setMovements);
    if (canView(gate.access, "collections")) take("/api/v1/invoices?vue=liste", setInvoices);
    if (canView(gate.access, "expenses")) take("/api/v1/expenses?vue=liste", setExpenses);
    return () => { cancel = true; };
  }, [gate.ready, gate.access, gate.name]);

  const salesHt = sales.filter((sale) => window.some((month) => inMonth(sale.saleDate, month))).reduce((sum, sale) => sum + sale.htMillimes, 0);
  const chart = window.map((month) => {
    const rows = movements.filter((movement) => movement.status === "VALIDATED" && movement.direction !== "INTERNAL" && !movement.transferGroupId && inMonth(movement.date, month));
    return {
      name: `${MONTHS[month.getUTCMonth()].slice(0, 1).toUpperCase()}${MONTHS[month.getUTCMonth()].slice(1)}`,
      encaissements: rows.filter((movement) => movement.direction === "IN").reduce((sum, movement) => sum + movement.amountMillimes, 0) / 1000,
      decaissements: rows.filter((movement) => movement.direction === "OUT").reduce((sum, movement) => sum + movement.amountMillimes, 0) / 1000,
    };
  });
  const todayStamp = Date.parse(`${today.toISOString().slice(0, 10)}T00:00:00.000Z`);
  const upcoming = [
    ...invoices.flatMap((invoice) => {
      const remaining = remainingMillimes(invoice.ttcMillimes, invoice.receivedMillimes, invoice.withholdingMillimes);
      const date = Date.parse(invoice.dueDate);
      if (remaining <= 0 || invoice.status === "PAID" || date < todayStamp) return [];
      return [{ id: invoice.id, href: `/recouvrement/${invoice.id}`, date: invoice.dueDate, label: invoice.client?.name || invoice.number, amount: remaining }];
    }),
    ...expenses.flatMap((expense) => {
      const remaining = expense.toPayMillimes - expense.paidMillimes;
      const raw = expense.predictedPaymentDate || expense.contractDueDate || expense.commitmentDate;
      const date = Date.parse(raw);
      if (remaining <= 0 || expense.status === "CANCELLED" || expense.status === "PAID" || date < todayStamp) return [];
      return [{ id: expense.id, href: `/depenses/${expense.id}`, date: raw, label: expense.beneficiary || expense.designation, amount: remaining }];
    }),
  ].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 4);

  const treasury = summary?.accountsConfigured ? summary.treasuryMillimes ?? 0 : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[22px] font-semibold tracking-tight text-[#0F172A] lg:text-[28px]">Bonjour{firstName ? ` ${firstName}` : ""}</h1>
          <p className="text-[14px] text-[#64748B]">Votre activité financière en un coup d’œil</p>
        </div>
        <select value={range} onChange={(event) => setRange(event.target.value)} aria-label="Période" className="h-10 rounded-lg border border-[#E2E8F0] bg-white px-3 text-[13px] text-[#1E293B]">
          {RANGES.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select>
      </div>

      <div className={([showTreasury, showCollections, showSales].filter(Boolean).length > 1 ? "grid grid-cols-2 gap-2.5 max-[340px]:grid-cols-1 lg:gap-4" : "grid grid-cols-1 gap-4") + ([showTreasury, showCollections, showSales].filter(Boolean).length > 2 ? " xl:grid-cols-3" : "")}>
        {showTreasury && <Kpi href="/tresorerie" icon={Wallet} label="Trésorerie disponible" value={summary === null ? "…" : treasury === null ? "Aucun compte" : formatDtCompact(treasury)} negative={treasury !== null && treasury < 0} />}
        {showCollections && <Kpi href="/recouvrement" icon={Users} label="Créances clients" value={summary === null ? "…" : formatDtCompact(summary.openReceivablesMillimes)} />}
        {showSales && <Kpi href="/ventes" icon={TrendingUp} label="Chiffre d’affaires HT" value={formatDtCompact(salesHt)} />}
      </div>

      {showTreasury && <section className="rounded-xl border border-[#E2E8F0] bg-white">
        <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-5">
          <div>
            <h2 className="flex items-center gap-2 text-[16px] font-semibold text-[#0F172A]"><TrendingUp size={16} className="text-[#059669]" /> Flux de trésorerie</h2>
            <p className="mt-1 text-[13px] text-[#64748B]">Évolution des encaissements et décaissements sur {RANGES.find((item) => item.id === range)?.phrase}</p>
          </div>
          <div className="flex gap-4 text-[12px] text-[#64748B]">
            <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 bg-[#10B981]" /> Encaissements</span>
            <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 bg-[#F97316]" /> Décaissements</span>
          </div>
        </div>
        <div className="h-[220px] px-1 pb-3 pt-2 lg:h-[280px] lg:px-2 lg:pb-4">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chart} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid stroke="#E2E8F0" vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} interval="preserveStartEnd" />
              <YAxis tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} width={36} />
              <Tooltip trigger="click" formatter={(value, name) => [formatDtCompact(Math.round(Number(value) * 1000)), name === "encaissements" ? "Encaissements" : "Décaissements"]} />
              <Area type="monotone" dataKey="encaissements" stroke="#10B981" fill="#10B981" fillOpacity={0.15} strokeWidth={2} />
              <Area type="monotone" dataKey="decaissements" stroke="#F97316" fill="#F97316" fillOpacity={0.12} strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>}

      {showTreasury && showCollections && showExpenses && <CoveragePanel />}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {(showCollections || showTreasury) && <section className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <h2 className="flex items-center gap-2 text-[16px] font-semibold text-[#0F172A]"><CircleAlert size={16} className="text-[#059669]" /> À surveiller</h2>
          <div className="mt-4 space-y-2.5 text-[14px]">
            {showCollections && <Link href="/recouvrement" className="flex items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] px-3 py-3 lg:rounded-none lg:border-0 lg:px-0 lg:py-0"><span className="text-[#475569]">Créances échues</span><span className="font-semibold tabular-nums text-[#0F172A]">{summary === null ? "…" : formatDtCompact(summary.overdueMillimes)}</span></Link>}
            {showTreasury && <Link href="/tresorerie?onglet=rapprochement" className="flex items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] px-3 py-3 lg:rounded-none lg:border-0 lg:px-0 lg:py-0"><span className="text-[#475569]">Règlements à rapprocher</span><span className="font-semibold tabular-nums text-[#0F172A]">{summary === null ? "…" : formatDtCompact(summary.unreconciledMillimes)}</span></Link>}
          </div>
        </section>}
        {(showCollections || showExpenses) && <section className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <h2 className="flex items-center gap-2 text-[16px] font-semibold text-[#0F172A]"><CalendarDays size={16} className="text-[#059669]" /> Prochaines échéances</h2>
          {upcoming.length === 0 ? <p className="mt-4 text-[13px] text-[#64748B]">Aucune échéance à venir.</p> : (
            <div className="mt-4 space-y-3">
              {upcoming.map((item) => (
                <Link key={`${item.href}-${item.id}`} href={item.href} className="flex items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] px-3 py-3 text-[14px] lg:rounded-none lg:border-0 lg:px-0 lg:py-0">
                  <span className="shrink-0 text-[#64748B]">{dayLabel(item.date)}</span>
                  <span className="min-w-0 flex-1 break-words font-medium text-[#0F172A]">{item.label}</span>
                  <span className="shrink-0 font-semibold tabular-nums text-[#0F172A]">{formatDtCompact(item.amount)}</span>
                </Link>
              ))}
            </div>
          )}
        </section>}
      </div>
    </div>
  );
}

function Kpi({ href, icon: Icon, label, value, negative = false }: { href: string; icon: typeof Wallet; label: string; value: string; negative?: boolean }) {
  return (
    <Link href={href} className="min-w-0 rounded-xl border border-[#E2E8F0] bg-white p-3 lg:p-5">
      <div className="flex items-start gap-2 text-[12px] leading-snug text-[#64748B] lg:text-[13px]"><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#ECFDF5] text-[#059669]"><Icon size={16} /></span><span className="min-w-0 break-words">{label}</span></div>
      <div className={`mt-3 text-[clamp(16px,4.8vw,28px)] font-semibold leading-tight break-words tabular-nums ${negative ? "text-[#DC2626]" : "text-[#0F172A]"}`}>{value}</div>
    </Link>
  );
}
