"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Banknote, CalendarRange, ChevronDown, ChevronRight, Landmark, Plus, Wallet } from "lucide-react";
import { RowMenu } from "@/components/row-menu";
import { CardLine, FilterSheet, MobileCardList, RecordCard, saveListScroll } from "@/components/responsive";
import { StatusBadge } from "@/components/ui";
import { formatDate, formatDtCompact, formatSignedDt, movementLabel, statusTone } from "@/lib/finance";
import {
  accountBalanceAt, balanceAfterById, balanceSeries, buildSchedule, buildTreasuryView, chartWindow, endOfMonth, forecastTotals, isInternalMovement, openingBlocksMovement, periodBounds, realizedThrough, sameMovement,
  type ChartSpan, type PeriodPreset, type ScheduleItem, type ScheduleStatus, type TreasuryAccount, type TreasuryMovement,
} from "@/lib/treasury";
import { useCan } from "@/lib/use-access";

type Tab = "vue" | "mouvements" | "echeancier" | "rapprochement";
type Account = TreasuryAccount & { bankName?: string | null; accountNumber?: string | null; type: string };
type Movement = Omit<TreasuryMovement, "date"> & {
  date: string;
  designation: string;
  reference: string | null;
  account?: { id: string; name: string } | null;
  payment?: { invoice?: { id: string } | null } | null;
  settlement?: { expense?: { id: string } | null } | null;
};
type OpenItem = { key: string; kind: "payment" | "settlement"; id: string; date: string; amountMillimes: number; method: string; title: string; reference: string | null; accountId: string | null; direction: "IN" | "OUT"; href: string };
type InvoiceRow = { id: string; number: string; dueDate: string; predictedDate?: string | null; ttcMillimes: number; receivedMillimes: number; withholdingMillimes: number; status: string; client?: { name: string } | null; relaunches?: { promisedDate?: string | null; promiseMillimes?: number | null }[] };
type ExpenseRow = { id: string; designation: string; beneficiary?: string | null; toPayMillimes: number; paidMillimes: number; commitmentDate: string; contractDueDate?: string | null; predictedPaymentDate?: string | null; status: string };

const MONTHS = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];
const SHORT = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const PRESETS: { id: Exclude<PeriodPreset, "custom">; label: string }[] = [
  { id: "today", label: "Aujourd’hui" },
  { id: "week", label: "Cette semaine" },
  { id: "month", label: "Ce mois" },
  { id: "previous-month", label: "Mois précédent" },
  { id: "quarter", label: "Ce trimestre" },
  { id: "year", label: "Cette année" },
];
const SPANS: { id: ChartSpan; label: string }[] = [
  { id: "7d", label: "7 j" }, { id: "30d", label: "30 j" }, { id: "3m", label: "3 m" }, { id: "6m", label: "6 m" }, { id: "12m", label: "12 m" },
];
const HORIZONS = [7, 15, 30, 60, 90];
const STATUS_LABEL: Record<ScheduleStatus, string> = { retard: "En retard", prevue: "Prévue", partielle: "Partiellement réglée", reprogrammer: "À reprogrammer" };
const field = "h-10 rounded-lg border border-[#E2E8F0] bg-white px-3 text-[13px] text-[#1E293B]";
const PAGE_SIZE = 20;

function dayLabel(value: string, withYear = false) {
  const date = new Date(value);
  const base = `${date.getUTCDate()} ${SHORT[date.getUTCMonth()]}`;
  return withYear ? `${base} ${date.getUTCFullYear()}` : base;
}

function periodTitle(preset: PeriodPreset, start: string) {
  const date = new Date(`${start}T00:00:00.000Z`);
  if (preset === "month" || preset === "previous-month") return `${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
  if (preset === "today") return "Aujourd’hui";
  if (preset === "week") return "Cette semaine";
  if (preset === "quarter") return `T${Math.floor(date.getUTCMonth() / 3) + 1} ${date.getUTCFullYear()}`;
  if (preset === "year") return String(date.getUTCFullYear());
  return "Période personnalisée";
}

function toneOf(millimes: number, threshold = 0) {
  if (millimes < 0) return "negative" as const;
  if (millimes === 0) return "neutral" as const;
  if (threshold > 0 && millimes < threshold) return "warning" as const;
  return "positive" as const;
}

function originOf(movement: Movement) {
  if (movement.payment?.invoice) return "recouvrement";
  if (movement.settlement?.expense) return "depense";
  if (movement.transferGroupId || movement.direction === "INTERNAL") return "virement";
  return "manuel";
}

function StepChart({ points }: { points: { stamp: number; millimes: number }[] }) {
  const [hover, setHover] = useState<number | null>(null);
  if (points.length === 0) return <p className="px-4 py-10 text-[13px] text-[#64748B]">Aucun solde réalisé sur cette fenêtre.</p>;
  const width = 640;
  const height = 220;
  const pad = { l: 8, r: 12, t: 16, b: 28 };
  const values = points.map((point) => point.millimes);
  const min = Math.min(0, ...values);
  const max = Math.max(0, ...values);
  const span = max - min || 1;
  const x = (index: number) => pad.l + (index / Math.max(points.length - 1, 1)) * (width - pad.l - pad.r);
  const y = (value: number) => pad.t + ((max - value) / span) * (height - pad.t - pad.b);
  const zero = y(0);
  let line = `M ${x(0)} ${y(points[0].millimes)}`;
  const fills: { d: string; color: string }[] = [];
  for (let index = 1; index < points.length; index += 1) {
    const previous = points[index - 1].millimes;
    line += ` L ${x(index)} ${y(previous)} L ${x(index)} ${y(points[index].millimes)}`;
    const top = y(previous);
    fills.push({ d: `M ${x(index - 1)} ${top} L ${x(index)} ${top} L ${x(index)} ${zero} L ${x(index - 1)} ${zero} Z`, color: previous < 0 ? "rgba(220,38,38,0.12)" : "rgba(5,150,105,0.12)" });
  }
  const last = points[points.length - 1];
  const ticks = [0, Math.round((points.length - 1) / 2), points.length - 1].filter((value, index, all) => all.indexOf(value) === index);
  const active = hover === null ? null : points[hover];
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${width} ${height}`} className="h-[220px] w-full" role="img" aria-label="Évolution du solde">
        <line x1={pad.l} x2={width - pad.r} y1={zero} y2={zero} stroke="#E2E8F0" />
        {fills.map((fill) => <path key={fill.d} d={fill.d} fill={fill.color} />)}
        <path d={line} fill="none" stroke={last.millimes < 0 ? "#DC2626" : "#059669"} strokeWidth="2.5" strokeLinejoin="round" />
        {ticks.map((index) => <text key={points[index].stamp} x={x(index)} y={height - 8} textAnchor="middle" fontSize="11" fill="#64748B">{dayLabel(new Date(points[index].stamp).toISOString())}</text>)}
        <g>
          <rect x={Math.min(x(points.length - 1) - 78, width - 96)} y={y(last.millimes) - 26} width="86" height="20" rx="6" fill={last.millimes < 0 ? "#DC2626" : "#059669"} />
          <text x={Math.min(x(points.length - 1) - 35, width - 53)} y={y(last.millimes) - 12} textAnchor="middle" fontSize="11" fill="white" fontWeight="600">{formatDtCompact(last.millimes).replace(" DT", "")}</text>
        </g>
        {points.map((point, index) => <rect key={point.stamp} x={x(index) - 8} y={pad.t} width="16" height={height - pad.t - pad.b} fill="transparent" onMouseEnter={() => setHover(index)} onMouseLeave={() => setHover(null)} onClick={() => setHover(hover === index ? null : index)} />)}
      </svg>
      {active && <div className="pointer-events-none absolute left-3 top-2 rounded-md bg-[#142C3E] px-2 py-1 text-[12px] text-white">{dayLabel(new Date(active.stamp).toISOString())} · {formatDtCompact(active.millimes)}</div>}
    </div>
  );
}

function FlowBars({ inflow, outflow }: { inflow: number; outflow: number }) {
  const max = Math.max(inflow, outflow, 1);
  const rows = [
    { label: "Encaissements", amount: inflow, color: "bg-[#059669]" },
    { label: "Décaissements", amount: outflow, color: "bg-[#EA580C]" },
  ];
  return (
    <div className="flex h-full flex-col justify-center gap-5 px-4 py-4">
      {rows.map((row) => {
        const width = Math.max(8, Math.round((row.amount / max) * 100));
        const outside = width < 42;
        return (
          <div key={row.label}>
            <div className="mb-1 text-[13px] text-[#64748B]">{row.label}</div>
            <div className="flex items-center gap-2">
              <div className="h-8 flex-1 overflow-hidden rounded-md bg-[#F8FAFC]">
                <div className={`flex h-full items-center ${outside ? "" : "justify-end"} rounded-md ${row.color}`} style={{ width: `${width}%` }}>
                  {!outside && <span className="px-2 text-[12px] font-semibold text-white">{formatDtCompact(row.amount)}</span>}
                </div>
              </div>
              {outside && <span className="shrink-0 text-[12px] font-semibold text-[#1E293B]">{formatDtCompact(row.amount)}</span>}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default function TresoreriePage() {
  const router = useRouter();
  const canWrite = useCan("treasury:write");
  const initial = periodBounds("month", new Date());
  const [tab, setTab] = useState<Tab>("vue");
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [movements, setMovements] = useState<Movement[]>([]);
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRow[]>([]);
  const [openItems, setOpenItems] = useState<OpenItem[]>([]);
  const [threshold, setThreshold] = useState(0);
  const [accountId, setAccountId] = useState("");
  const [preset, setPreset] = useState<PeriodPreset>("month");
  const [start, setStart] = useState(initial.start);
  const [end, setEnd] = useState(initial.end);
  const [periodOpen, setPeriodOpen] = useState(false);
  const [origin, setOrigin] = useState("");
  const [status, setStatus] = useState("");
  const [direction, setDirection] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [span, setSpan] = useState<ChartSpan>("30d");
  const [horizon, setHorizon] = useState(30);
  const [customHorizon, setCustomHorizon] = useState(false);
  const [horizonStart, setHorizonStart] = useState(initial.start);
  const [horizonEnd, setHorizonEnd] = useState(initial.end);
  const [notice, setNotice] = useState("");
  const [movementFilters, setMovementFilters] = useState(false);
  const [choices, setChoices] = useState<Record<string, { accountId: string; createMovement: boolean }>>({});
  const [version, setVersion] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const today = useMemo(() => new Date().toISOString(), []);
  const todayIso = today.slice(0, 10);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const onglet = params.get("onglet");
    /* eslint-disable react-hooks/set-state-in-effect -- les filtres viennent de l’adresse après l’hydratation */
    if (onglet === "mouvements" || onglet === "echeancier" || onglet === "rapprochement" || onglet === "vue") setTab(onglet);
    if (onglet === "situation") setTab("vue");
    if (params.get("compte")) setAccountId(params.get("compte") ?? "");
    if (params.get("debut") && params.get("fin")) {
      setStart(params.get("debut") ?? "");
      setEnd(params.get("fin") ?? "");
      setPreset("custom");
    }
    setOrigin(params.get("origine") ?? "");
    setStatus(params.get("statut") ?? "");
    setDirection(params.get("sens") ?? "");
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  useEffect(() => {
    let ignore = false;
    const read = (url: string) => fetch(url).then((response) => response.ok ? response.json() : []);
    void Promise.all([read("/api/v1/accounts"), read("/api/v1/movements")]).then(([nextAccounts, nextMovements]) => {
      if (ignore) return;
      setAccounts(nextAccounts);
      setMovements(nextMovements);
      setLoaded(true);
    });
    void read("/api/v1/invoices?vue=liste").then((nextInvoices) => { if (!ignore) setInvoices(nextInvoices); });
    void Promise.all([
      read("/api/v1/payments"),
      read("/api/v1/expenses"),
      fetch("/api/v1/settings").then((response) => response.ok ? response.json() : null),
    ]).then(([payments, nextExpenses, settings]) => {
      if (ignore) return;
      setExpenses(nextExpenses);
      setThreshold(settings?.alertSetting?.minimumCashMillimes ?? 0);
      const collections: OpenItem[] = payments.filter((payment: { status: string; movementId: string | null }) => payment.status === "VALIDATED" && !payment.movementId).map((payment: { id: string; date: string; amountMillimes: number; method: string; reference: string | null; account?: { id: string } | null; invoice?: { id: string; number: string; client?: { name: string } | null } }) => ({
        key: `payment-${payment.id}`, kind: "payment" as const, id: payment.id, date: payment.date, amountMillimes: payment.amountMillimes, method: payment.method, reference: payment.reference, accountId: payment.account?.id ?? null, direction: "IN" as const,
        href: payment.invoice ? `/recouvrement/${payment.invoice.id}` : "/recouvrement",
        title: `${payment.invoice?.client?.name ?? "Client"} · ${payment.invoice?.number ?? "Facture"}`,
      }));
      const settlements: OpenItem[] = nextExpenses.flatMap((expense: ExpenseRow & { settlements?: { id: string; date: string; amountMillimes: number; method: string; status: string; movementId: string | null; reference: string | null; account?: { id: string } | null }[] }) => (expense.settlements ?? []).filter((settlement) => settlement.status === "VALIDATED" && !settlement.movementId).map((settlement) => ({
        key: `settlement-${settlement.id}`, kind: "settlement" as const, id: settlement.id, date: settlement.date, amountMillimes: settlement.amountMillimes, method: settlement.method, reference: settlement.reference, accountId: settlement.account?.id ?? null, direction: "OUT" as const, href: `/depenses/${expense.id}`,
        title: expense.beneficiary ? `${expense.designation} · ${expense.beneficiary}` : expense.designation,
      })));
      setOpenItems([...collections, ...settlements].sort((a, b) => b.date.localeCompare(a.date)));
      setLoaded(true);
    });
    return () => { ignore = true; };
  }, [version]);

  function writeQuery(next: Partial<{ tab: Tab; accountId: string; start: string; end: string; origin: string; status: string; direction: string }>) {
    const params = new URLSearchParams();
    const tabValue = next.tab ?? tab;
    const accountValue = next.accountId ?? accountId;
    const startValue = next.start ?? start;
    const endValue = next.end ?? end;
    const originValue = next.origin ?? origin;
    const statusValue = next.status ?? status;
    const directionValue = next.direction ?? direction;
    if (tabValue !== "vue") params.set("onglet", tabValue);
    if (accountValue) params.set("compte", accountValue);
    if (startValue) params.set("debut", startValue);
    if (endValue) params.set("fin", endValue);
    if (originValue) params.set("origine", originValue);
    if (statusValue) params.set("statut", statusValue);
    if (directionValue) params.set("sens", directionValue);
    const search = params.toString();
    router.replace(search ? `/tresorerie?${search}` : "/tresorerie", { scroll: false });
  }

  function choosePreset(next: Exclude<PeriodPreset, "custom">) {
    const range = periodBounds(next, today);
    setPreset(next);
    setStart(range.start);
    setEnd(range.end);
    setPeriodOpen(false);
    setPage(1);
    writeQuery({ start: range.start, end: range.end });
  }

  const selectable = accounts.filter((account) => account.active && (account.type === "BANK" || account.type === "CASH"));
  const scope = accountId ? accounts.filter((account) => account.id === accountId) : selectable;
  const future = start > todayIso;
  const realizedEnd = future ? todayIso : realizedThrough(end || todayIso, today);
  const rangeInvalid = Boolean(start && end && start > end);
  const view = useMemo(() => buildTreasuryView({
    accounts: accountId ? accounts : accounts.filter((account) => account.type === "BANK" || account.type === "CASH"),
    movements,
    accountId: accountId || null,
    start: rangeInvalid ? null : future ? new Date(Date.parse(`${todayIso}T00:00:00.000Z`) + 86400000).toISOString().slice(0, 10) : start,
    end: rangeInvalid ? null : realizedEnd,
    today,
  }), [accounts, movements, accountId, rangeInvalid, future, start, realizedEnd, today, todayIso]);
  const available = view.availableMillimes;
  const inflow = rangeInvalid ? 0 : view.inflowMillimes;
  const outflow = rangeInvalid ? 0 : view.outflowMillimes;
  const net = inflow - outflow;
  const chart = chartWindow(span, today);
  const series = useMemo(() => balanceSeries(scope, movements, chart.start, chart.end), [scope, movements, chart.start, chart.end]);
  const schedule = useMemo(() => buildSchedule({
    invoices: invoices.map((invoice) => ({ ...invoice, clientName: invoice.client?.name })),
    expenses,
    today,
    horizonDays: customHorizon ? 3660 : horizon,
  }), [invoices, expenses, today, customHorizon, horizon]);
  const monthEnd = endOfMonth(start || todayIso);
  const daysToMonthEnd = Math.max(0, Math.round((Date.parse(`${monthEnd}T00:00:00.000Z`) - Date.parse(`${todayIso}T00:00:00.000Z`)) / 86400000));
  const monthSchedule = useMemo(() => buildSchedule({
    invoices: invoices.map((invoice) => ({ ...invoice, clientName: invoice.client?.name })),
    expenses,
    today,
    horizonDays: daysToMonthEnd,
  }), [invoices, expenses, today, daysToMonthEnd]);
  const forecastItems = accountId ? [] : schedule;
  const unassigned = accountId ? schedule : [];
  const todayBalance = scope.reduce((sum, account) => sum + accountBalanceAt(account, movements, today), 0);
  const closedMonth = monthEnd < todayIso;
  const monthClosing = closedMonth ? scope.reduce((sum, account) => sum + accountBalanceAt(account, movements, monthEnd), 0) : todayBalance;
  const forecast = closedMonth
    ? { currentMillimes: monthClosing, collectMillimes: 0, payMillimes: 0, estimatedMillimes: monthClosing }
    : forecastTotals(accountId ? [] : monthSchedule, todayBalance);
  const limit30 = new Date(Date.parse(`${todayIso}T00:00:00.000Z`) + 30 * 86400000).toISOString().slice(0, 10);
  const upcoming = forecastItems.filter((item) => item.date >= todayIso && item.date <= limit30 && item.countsInForecast).slice(0, 5);
  const balances = useMemo(() => {
    const map: Record<string, number> = {};
    for (const account of accounts) Object.assign(map, balanceAfterById(account, movements));
    return map;
  }, [accounts, movements]);
  const listed = movements.filter((movement) => {
    const id = movement.accountId || movement.account?.id;
    if (!scope.some((account) => account.id === id)) return false;
    const day = movement.date.slice(0, 10);
    if (!rangeInvalid && !future && start && day < start) return false;
    if (!rangeInvalid && !future && realizedEnd && day > realizedEnd) return false;
    if (future) return false;
    if (origin && originOf(movement) !== origin) return false;
    if (status && movement.status !== status) return false;
    const internal = isInternalMovement(movement);
    if ((direction === "IN" || direction === "OUT") && (movement.direction !== direction || internal)) return false;
    if (direction === "externe" && internal) return false;
    const haystack = `${movement.designation} ${movement.account?.name ?? ""} ${movement.reference ?? ""}`.toLowerCase();
    if (query.trim() && !haystack.includes(query.trim().toLowerCase())) return false;
    return true;
  }).sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  const listedIn = listed.filter((movement) => movement.direction === "IN" && !isInternalMovement(movement)).reduce((sum, movement) => sum + movement.amountMillimes, 0);
  const listedOut = listed.filter((movement) => movement.direction === "OUT" && !isInternalMovement(movement)).reduce((sum, movement) => sum + movement.amountMillimes, 0);
  const visibleMovements = listed.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const scheduleRows = schedule.filter((item) => {
    if (!customHorizon) return item.date <= new Date(Date.parse(`${todayIso}T00:00:00.000Z`) + horizon * 86400000).toISOString().slice(0, 10);
    return item.date >= horizonStart && item.date <= horizonEnd;
  });
  const scopedRows = accountId ? scheduleRows.filter((item) => item.accountId === accountId) : scheduleRows;
  const scheduleCollect = scopedRows.filter((item) => item.direction === "IN" && item.countsInForecast).reduce((sum, item) => sum + item.amountMillimes, 0);
  const schedulePay = scopedRows.filter((item) => item.direction === "OUT" && item.countsInForecast).reduce((sum, item) => sum + item.amountMillimes, 0);
  let running = todayBalance;
  const cumulative = new Map<string, number>();
  for (const item of [...scopedRows].filter((item) => item.countsInForecast).sort((a, b) => a.date.localeCompare(b.date))) {
    running += item.direction === "IN" ? item.amountMillimes : -item.amountMillimes;
    cumulative.set(item.id, running);
  }

  async function remove(movement: Movement) {
    const label = movement.transferGroupId ? "ce virement interne" : `« ${movement.designation} »`;
    if (!window.confirm(`Supprimer ${label} ?`)) return;
    const response = await fetch(`/api/v1/movements?id=${movement.id}`, { method: "DELETE" });
    if (!response.ok) { setNotice((await response.json()).error ?? "Suppression impossible."); return; }
    setNotice("");
    setVersion((current) => current + 1);
  }

  async function assign(item: OpenItem) {
    const choice = choices[item.key];
    if (!choice?.accountId) return;
    setNotice("");
    const response = await fetch("/api/v1/reconciliations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ [item.kind === "payment" ? "paymentId" : "settlementId"]: item.id, accountId: choice.accountId, createMovement: choice.createMovement === true }),
    });
    if (!response.ok) { setNotice((await response.json()).error ?? "Affectation impossible."); return; }
    setNotice(choice.createMovement ? "Le mouvement de trésorerie a été créé." : "Le compte a été affecté, sans mouvement.");
    setVersion((current) => current + 1);
  }

  function openMovements(nextDirection: string) {
    setDirection(nextDirection);
    setTab("mouvements");
    setPage(1);
    writeQuery({ tab: "mouvements", direction: nextDirection });
  }

  const balanceTone = toneOf(available, threshold);
  const forecastTone = toneOf(forecast.estimatedMillimes, threshold);
  const cardTone = {
    negative: "border-[#FECACA] bg-[#FEF2F2] text-[#DC2626]",
    warning: "border-[#FED7AA] bg-[#FFF7ED] text-[#C2410C]",
    neutral: "border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]",
    positive: "border-[#BBF7D0] bg-[#F0FDF4] text-[#059669]",
  };
  const movementButton = canWrite ? (
    selectable.length > 0
      ? <Link href="/tresorerie/nouveau-mouvement" className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#059669] px-3 text-[13px] font-semibold text-white"><Plus size={16} /> Mouvement</Link>
      : <button type="button" disabled className="inline-flex h-10 cursor-not-allowed items-center gap-1.5 rounded-lg bg-[#059669]/40 px-3 text-[13px] font-semibold text-white"><Plus size={16} /> Mouvement</button>
  ) : null;

  return (
    <>
      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <h1 className="hidden text-[26px] font-semibold leading-none text-[#1E293B] lg:block">Trésorerie</h1>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <button type="button" onClick={() => setPeriodOpen((open) => !open)} className={`${field} inline-flex items-center gap-2`}><CalendarRange size={15} className="text-[#64748B]" />{periodTitle(preset, start)}<ChevronDown size={14} /></button>
            {periodOpen && (
              <div className="absolute left-0 z-20 mt-1 w-56 rounded-lg border border-[#E2E8F0] bg-white p-1 shadow-lg">
                {PRESETS.map((item) => <button key={item.id} type="button" onClick={() => choosePreset(item.id)} className="block h-9 w-full rounded-md px-3 text-left text-[13px] hover:bg-[#F8FAFC]">{item.label}</button>)}
                <button type="button" onClick={() => { setPreset("custom"); setPeriodOpen(false); }} className="block h-9 w-full rounded-md px-3 text-left text-[13px] hover:bg-[#F8FAFC]">Période personnalisée</button>
              </div>
            )}
          </div>
          <select value={accountId} onChange={(event) => { setAccountId(event.target.value); setPage(1); writeQuery({ accountId: event.target.value }); }} className={field} aria-label="Compte">
            <option value="">Tous les comptes</option>
            {selectable.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}
            {accountId && !selectable.some((account) => account.id === accountId) && accounts.filter((account) => account.id === accountId).map((account) => <option key={account.id} value={account.id}>{account.name} · Inactif</option>)}
          </select>
          {movementButton}
        </div>
      </div>
      {preset === "custom" && (
        <div className="mb-3 flex flex-wrap gap-2">
          <input type="date" value={start} onChange={(event) => { setStart(event.target.value); writeQuery({ start: event.target.value }); }} className={field} aria-label="Début" />
          <input type="date" value={end} onChange={(event) => { setEnd(event.target.value); writeQuery({ end: event.target.value }); }} className={field} aria-label="Fin" />
        </div>
      )}
      <div role="tablist" aria-label="Trésorerie" className="mb-4 flex gap-1 overflow-x-auto border-b border-[#E2E8F0]">
        {([["vue", "Vue d’ensemble"], ["mouvements", "Mouvements"], ["echeancier", "Échéancier"], ["rapprochement", "Rapprochement"]] as [Tab, string][]).map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => { setTab(id); writeQuery({ tab: id }); }} className={`h-10 shrink-0 border-b-2 px-3 text-[14px] ${tab === id ? "border-[#059669] font-semibold text-[#059669]" : "border-transparent text-[#64748B]"}`}>{label}</button>
        ))}
      </div>
      {notice && <p className="mb-3 text-[13px] text-[#1E293B]">{notice}</p>}
      {!loaded ? <p className="text-[13px] text-[#64748B]">Chargement de la trésorerie…</p> : accounts.filter((account) => account.type === "BANK" || account.type === "CASH").length === 0 ? (
        <section className="rounded-xl border border-[#E2E8F0] bg-white px-5 py-8">
          <p className="text-[14px] text-[#1E293B]">Configurez vos comptes bancaires et vos caisses dans les paramètres pour suivre votre trésorerie.</p>
          <Link href="/parametres?section=comptes" className="mt-3 inline-flex text-[13px] font-medium text-[#059669]">Accéder aux paramètres</Link>
        </section>
      ) : scope.length === 0 ? (
        <section className="rounded-xl border border-[#E2E8F0] bg-white px-5 py-6">
          <p className="text-[14px] text-[#1E293B]">Aucun compte actif. Activez un compte bancaire ou une caisse dans les paramètres.</p>
          <Link href="/parametres?section=comptes" className="mt-3 inline-flex text-[13px] font-medium text-[#059669]">Accéder aux paramètres</Link>
        </section>
      ) : tab === "vue" ? (
        <div className="space-y-4">
          {rangeInvalid && <p className="text-[13px] text-[#B91C1C]">La date de début est postérieure à la date de fin.</p>}
          {future && <p className="text-[13px] text-[#64748B]">Cette période est à venir. Les indicateurs réalisés s’arrêtent à aujourd’hui.</p>}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <button type="button" onClick={() => openMovements("")} className={`rounded-xl border p-3 text-left sm:p-4 ${cardTone[balanceTone]}`}>
              <div className="flex items-center gap-2 text-[13px] font-medium"><Wallet size={16} /> Solde disponible</div>
              <div className="mt-3 text-[22px] font-semibold leading-none tabular-nums sm:text-[26px]">{formatDtCompact(available)}</div>
            </button>
            <button type="button" onClick={() => openMovements("IN")} className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] p-3 text-left text-[#059669] sm:p-4">
              <div className="flex items-center gap-2 text-[13px] font-medium"><ArrowDownLeft size={16} /> Encaissements</div>
              <div className="mt-3 text-[22px] font-semibold leading-none tabular-nums sm:text-[26px]">{formatDtCompact(inflow)}</div>
            </button>
            <button type="button" onClick={() => openMovements("OUT")} className="rounded-xl border border-[#FED7AA] bg-[#FFF7ED] p-3 text-left text-[#C2410C] sm:p-4">
              <div className="flex items-center gap-2 text-[13px] font-medium"><ArrowUpRight size={16} /> Décaissements</div>
              <div className="mt-3 text-[22px] font-semibold leading-none tabular-nums sm:text-[26px]">{formatDtCompact(outflow)}</div>
            </button>
            <button type="button" onClick={() => openMovements("externe")} className={`rounded-xl border p-3 text-left sm:p-4 ${cardTone[toneOf(net)]}`}>
              <div className="flex items-center gap-2 text-[13px] font-medium"><ArrowLeftRight size={16} /> Flux net</div>
              <div className="mt-3 text-[22px] font-semibold leading-none tabular-nums sm:text-[26px]">{formatDtCompact(net)}</div>
            </button>
          </div>
          <section className="lg:hidden">
            <h2 className="mb-2.5 text-[16px] font-semibold text-[#1E293B]">Comptes financiers</h2>
            <div className="space-y-2.5">
              {view.rows.map((row) => {
                const account = accounts.find((item) => item.id === row.id);
                return (
                  <RecordCard key={row.id} href={`/tresorerie?onglet=mouvements&compte=${row.id}${start ? `&debut=${start}` : ""}${end ? `&fin=${end}` : ""}`} onNavigate={() => { setAccountId(row.id); setTab("mouvements"); setPage(1); saveListScroll("tresorerie"); }} title={row.name} badge={<StatusBadge label={row.closingMillimes < 0 ? "Déficit" : "Disponible"} tone={row.closingMillimes < 0 ? "red" : "green"} />}>
                    <CardLine>{row.type === "CASH" ? "Caisse" : "Banque"}{account?.bankName ? ` · ${account.bankName}` : ""}</CardLine>
                    <CardLine>Solde de début {formatDtCompact(row.openingMillimes)}</CardLine>
                    <CardLine>Entrées {formatDtCompact(row.inflowMillimes)} · Sorties {formatDtCompact(row.outflowMillimes)}</CardLine>
                    <CardLine emphasize>Solde disponible {formatDtCompact(row.closingMillimes)}</CardLine>
                  </RecordCard>
                );
              })}
            </div>
          </section>
          <section className="hidden rounded-xl border border-[#E2E8F0] bg-white lg:block">
            {view.rows.map((row) => {
              const rowTone = toneOf(row.closingMillimes, threshold);
              return (
                <div key={row.id} className="flex flex-col gap-2 border-b border-[#E2E8F0] px-4 py-3 last:border-b-0 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-[#F8FAFC] text-[#142C3E]">{row.type === "CASH" ? <Banknote size={16} /> : <Landmark size={16} />}</span>
                    <div className="min-w-0">
                      <div className="text-[14px] font-semibold">{row.name}</div>
                      <div className="text-[12px] text-[#64748B]">Solde de début {formatDtCompact(row.openingMillimes)} · Solde de fin {formatDtCompact(row.closingMillimes)}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className={`rounded-full px-2 py-1 text-[12px] font-medium ${rowTone === "negative" ? "bg-[#FEF2F2] text-[#DC2626]" : rowTone === "warning" ? "bg-[#FFF7ED] text-[#C2410C]" : rowTone === "neutral" ? "bg-[#F8FAFC] text-[#64748B]" : "bg-[#F0FDF4] text-[#059669]"}`}>{rowTone === "negative" ? "Solde négatif" : rowTone === "warning" ? "Sous le seuil" : rowTone === "neutral" ? "Solde nul" : "Solde positif"}</span>
                    <button type="button" onClick={() => { setAccountId(row.id); setTab("mouvements"); setPage(1); writeQuery({ accountId: row.id, tab: "mouvements" }); }} className="text-[13px] font-medium text-[#059669]">Voir les mouvements</button>
                  </div>
                </div>
              );
            })}
            {view.total && <div className="flex items-center justify-between bg-[#F8FAFC] px-4 py-3 text-[13px] font-semibold"><span>Total consolidé</span><span className="tabular-nums">{formatDtCompact(view.total.closingMillimes)}</span></div>}
          </section>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.85fr_1fr]">
            <section className="rounded-xl border border-[#E2E8F0] bg-white">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] px-4 py-3">
                <h2 className="text-[15px] font-semibold">Évolution du solde</h2>
                <div className="flex rounded-lg bg-[#F8FAFC] p-1">
                  {SPANS.map((item) => <button key={item.id} type="button" onClick={() => setSpan(item.id)} className={`h-7 rounded-md px-2 text-[12px] ${span === item.id ? "bg-[#059669] font-semibold text-white" : "text-[#64748B]"}`}>{item.label}</button>)}
                </div>
              </div>
              <StepChart points={series} />
            </section>
            <section className="rounded-xl border border-[#E2E8F0] bg-white">
              <h2 className="border-b border-[#E2E8F0] px-4 py-3 text-[15px] font-semibold">Entrées et sorties</h2>
              <FlowBars inflow={inflow} outflow={outflow} />
            </section>
          </div>
          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[1.5fr_1fr]">
            <section className="rounded-xl border border-[#E2E8F0] bg-white">
              <div className="flex items-center justify-between border-b border-[#E2E8F0] px-4 py-3">
                <h2 className="text-[15px] font-semibold">Échéances à 30 jours</h2>
                <button type="button" onClick={() => { setTab("echeancier"); setHorizon(30); setCustomHorizon(false); writeQuery({ tab: "echeancier" }); }} className="inline-flex items-center gap-0.5 text-[13px] font-medium text-[#059669]">Voir tout <ChevronRight className="h-4 w-4" aria-hidden="true" /></button>
              </div>
              {upcoming.length === 0 ? <p className="px-4 py-8 text-[13px] text-[#64748B]">Aucune échéance enregistrée sur les 30 prochains jours.</p> : (
                <div>
                  {upcoming.map((item) => <ScheduleLine key={item.id} item={item} />)}
                </div>
              )}
              {accountId && unassigned.length > 0 && <p className="border-t border-[#E2E8F0] px-4 py-3 text-[12px] text-[#C2410C]">{unassigned.length} échéance(s) sans compte affecté, non incluses dans l’estimation de ce compte.</p>}
            </section>
            <section className="rounded-xl bg-[#142C3E] p-5 text-white">
              <div className="text-[13px] text-white/70">Solde fin de mois</div>
              <div className={`mt-2 text-[32px] font-semibold leading-none tabular-nums ${forecastTone === "negative" ? "text-[#FCA5A5]" : forecastTone === "warning" ? "text-[#FDBA74]" : "text-[#6EE7B7]"}`}>{formatDtCompact(forecast.estimatedMillimes)}</div>
              <div className="my-4 h-px bg-white/15" />
              <dl className="space-y-2 text-[13px]">
                <div className="flex justify-between gap-3"><dt>Solde actuel</dt><dd className="tabular-nums">{formatDtCompact(forecast.currentMillimes)}</dd></div>
                <div className="flex justify-between gap-3"><dt>À encaisser</dt><dd className="tabular-nums text-[#6EE7B7]">{formatSignedDt(forecast.collectMillimes)}</dd></div>
                <div className="flex justify-between gap-3"><dt>À décaisser</dt><dd className="tabular-nums text-[#FCA5A5]">{formatSignedDt(-forecast.payMillimes)}</dd></div>
              </dl>
              <p className="mt-5 text-[12px] text-white/55">Estimation au {formatDate(monthEnd)} selon les échéances enregistrées.</p>
              {accountId && unassigned.length > 0 && <p className="mt-2 text-[12px] text-[#FDBA74]">Estimation incomplète : des échéances ne sont affectées à aucun compte.</p>}
            </section>
          </div>
        </div>
      ) : tab === "mouvements" ? (
        <section className="rounded-xl border border-[#E2E8F0] bg-white">
          <div className="grid grid-cols-1 gap-2 border-b border-[#E2E8F0] p-3 sm:grid-cols-2 xl:grid-cols-4">
            <input value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder="Rechercher" className={field} aria-label="Recherche" />
            <button type="button" onClick={() => setMovementFilters(true)} className="h-11 rounded-xl border border-[#E2E8F0] bg-white px-3 text-[14px] lg:hidden">Filtres{[origin, status, direction].filter(Boolean).length ? ` (${[origin, status, direction].filter(Boolean).length})` : ""}</button>
            <select value={origin} onChange={(event) => { setOrigin(event.target.value); setPage(1); writeQuery({ origin: event.target.value }); }} className={`${field} hidden lg:block`} aria-label="Origine">
              <option value="">Toutes les origines</option>
              <option value="recouvrement">Recouvrement</option>
              <option value="depense">Dépense</option>
              <option value="virement">Virement interne</option>
              <option value="manuel">Manuel</option>
            </select>
            <select value={direction} onChange={(event) => { setDirection(event.target.value); setPage(1); writeQuery({ direction: event.target.value }); }} className={`${field} hidden lg:block`} aria-label="Type">
              <option value="">Tous les types</option>
              <option value="IN">Entrées</option>
              <option value="OUT">Sorties</option>
              <option value="externe">Hors virements internes</option>
            </select>
            <select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); writeQuery({ status: event.target.value }); }} className={`${field} hidden lg:block`} aria-label="Statut">
              <option value="">Tous les statuts</option>
              <option value="VALIDATED">Validé</option>
              <option value="PENDING">En attente</option>
              <option value="CANCELLED">Annulé</option>
            </select>
          </div>
          <FilterSheet open={movementFilters} onClose={() => setMovementFilters(false)} onReset={() => { setOrigin(""); setStatus(""); setDirection(""); setQuery(""); setPage(1); writeQuery({ origin: "", status: "", direction: "" }); setMovementFilters(false); }}>
            <label className="block text-[13px] font-medium text-[#64748B]">Origine
              <select value={origin} onChange={(event) => { setOrigin(event.target.value); setPage(1); writeQuery({ origin: event.target.value }); }} className="mt-1 h-11 w-full rounded-xl border border-[#E2E8F0] px-3">
                <option value="">Toutes les origines</option>
                <option value="recouvrement">Recouvrement</option>
                <option value="depense">Dépense</option>
                <option value="virement">Virement interne</option>
                <option value="manuel">Manuel</option>
              </select>
            </label>
            <label className="block text-[13px] font-medium text-[#64748B]">Type
              <select value={direction} onChange={(event) => { setDirection(event.target.value); setPage(1); writeQuery({ direction: event.target.value }); }} className="mt-1 h-11 w-full rounded-xl border border-[#E2E8F0] px-3">
                <option value="">Tous les types</option>
                <option value="IN">Entrées</option>
                <option value="OUT">Sorties</option>
                <option value="externe">Hors virements internes</option>
              </select>
            </label>
            <label className="block text-[13px] font-medium text-[#64748B]">Statut
              <select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); writeQuery({ status: event.target.value }); }} className="mt-1 h-11 w-full rounded-xl border border-[#E2E8F0] px-3">
                <option value="">Tous les statuts</option>
                <option value="VALIDATED">Validé</option>
                <option value="PENDING">En attente</option>
                <option value="CANCELLED">Annulé</option>
              </select>
            </label>
          </FilterSheet>
          <div className="flex flex-wrap justify-between gap-2 border-b border-[#E2E8F0] px-4 py-2 text-[12px] text-[#64748B]"><span>Entrées {formatDtCompact(listedIn)}</span><span>Sorties {formatDtCompact(listedOut)}</span></div>
          {listed.length === 0 ? <p className="px-4 py-8 text-[13px] text-[#64748B]">Aucun mouvement sur cette sélection.</p> : (
            <>
            <div className="space-y-2.5 p-3 lg:hidden">
              {visibleMovements.map((movement) => {
                const linked = movement.payment?.invoice?.id ? `/recouvrement/${movement.payment.invoice.id}` : movement.settlement?.expense?.id ? `/depenses/${movement.settlement.expense.id}` : `/tresorerie/mouvements/${movement.id}`;
                const signed = movement.direction === "OUT" ? -movement.amountMillimes : movement.direction === "IN" ? movement.amountMillimes : 0;
                const origin = originOf(movement) === "recouvrement" ? "Recouvrement" : originOf(movement) === "depense" ? "Dépense" : originOf(movement) === "virement" ? "Virement interne" : "Manuel";
                return (
                  <RecordCard key={movement.id} href={canWrite && !movement.payment?.invoice?.id && !movement.settlement?.expense?.id ? `/tresorerie/mouvements/${movement.id}` : linked} onNavigate={() => saveListScroll("tresorerie")} title={movement.designation} badge={<StatusBadge label={movementLabel(movement.status)} tone={statusTone(movement.status)} />}>
                    <CardLine>{formatDate(movement.date)} · {movement.account?.name ?? "Compte non renseigné"}</CardLine>
                    <CardLine>{origin}</CardLine>
                    <CardLine emphasize><span className={signed < 0 ? "text-[#DC2626]" : "text-[#059669]"}>{formatSignedDt(signed)}</span></CardLine>
                  </RecordCard>
                );
              })}
            </div>
            <div className="hidden overflow-x-auto lg:block">
              <div className="grid min-w-[980px] grid-cols-12 border-b border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 text-[12px] font-medium text-[#64748B]"><div className="col-span-1">Date</div><div className="col-span-3">Désignation</div><div className="col-span-2">Compte</div><div className="col-span-1">Origine</div><div className="col-span-1 text-right">Entrée</div><div className="col-span-1 text-right">Sortie</div><div className="col-span-1 text-right">Solde après</div><div className="col-span-1">Statut</div><div className="col-span-1 text-right">Actions</div></div>
              {visibleMovements.map((movement) => {
                const linked = movement.payment?.invoice?.id ? `/recouvrement/${movement.payment.invoice.id}` : movement.settlement?.expense?.id ? `/depenses/${movement.settlement.expense.id}` : "";
                return (
                  <div key={movement.id} className="grid min-w-[980px] grid-cols-12 items-center border-b border-[#E2E8F0] px-4 py-2.5 text-[13px]">
                    <div className="col-span-1">{formatDate(movement.date)}</div>
                    <div className="col-span-3 pr-2">{movement.designation}</div>
                    <div className="col-span-2 pr-2">{movement.account?.name ?? "—"}</div>
                    <div className="col-span-1">{originOf(movement) === "recouvrement" ? "Recouvrement" : originOf(movement) === "depense" ? "Dépense" : originOf(movement) === "virement" ? "Virement interne" : "Manuel"}</div>
                    <div className="col-span-1 text-right tabular-nums">{movement.direction === "IN" ? formatDtCompact(movement.amountMillimes) : "—"}</div>
                    <div className="col-span-1 text-right tabular-nums">{movement.direction === "OUT" ? formatDtCompact(movement.amountMillimes) : "—"}</div>
                    <div className="col-span-1 text-right tabular-nums">{balances[movement.id] === undefined ? "—" : formatDtCompact(balances[movement.id])}</div>
                    <div className="col-span-1"><StatusBadge label={movementLabel(movement.status)} tone={statusTone(movement.status)} /></div>
                    <div className="col-span-1"><RowMenu label={`Actions pour ${movement.designation}`} actions={[...(canWrite ? [{ label: "Modifier", href: `/tresorerie/mouvements/${movement.id}` }] : []), ...(linked ? [{ label: "Voir l’opération", href: linked }] : []), ...(canWrite && !linked ? [{ label: "Supprimer", danger: true, onSelect: () => void remove(movement) }] : [])]} /></div>
                  </div>
                );
              })}
            </div>
            </>
          )}
          {listed.length > PAGE_SIZE && (
            <div className="flex items-center justify-between px-4 py-3 text-[13px]">
              <span className="text-[#64748B]">{listed.length} mouvements</span>
              <div className="flex gap-2">
                <button type="button" disabled={page === 1} onClick={() => setPage((current) => current - 1)} className="h-8 rounded-md border border-[#E2E8F0] px-3 disabled:opacity-40">Précédent</button>
                <button type="button" disabled={page * PAGE_SIZE >= listed.length} onClick={() => setPage((current) => current + 1)} className="h-8 rounded-md border border-[#E2E8F0] px-3 disabled:opacity-40">Suivant</button>
              </div>
            </div>
          )}
        </section>
      ) : tab === "echeancier" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {HORIZONS.map((value) => <button key={value} type="button" onClick={() => { setHorizon(value); setCustomHorizon(false); }} className={`h-9 rounded-lg px-3 text-[13px] ${!customHorizon && horizon === value ? "bg-[#059669] font-semibold text-white" : "border border-[#E2E8F0] bg-white"}`}>{value} jours</button>)}
            <button type="button" onClick={() => setCustomHorizon(true)} className={`h-9 rounded-lg px-3 text-[13px] ${customHorizon ? "bg-[#059669] font-semibold text-white" : "border border-[#E2E8F0] bg-white"}`}>Période personnalisée</button>
            {customHorizon && <><input type="date" value={horizonStart} onChange={(event) => setHorizonStart(event.target.value)} className={field} aria-label="Début de l’échéancier" /><input type="date" value={horizonEnd} onChange={(event) => setHorizonEnd(event.target.value)} className={field} aria-label="Fin de l’échéancier" /></>}
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] p-4 text-[#059669]"><div className="text-[12px]">Total à encaisser</div><div className="mt-1 text-[20px] font-semibold tabular-nums">{formatDtCompact(scheduleCollect)}</div></div>
            <div className="rounded-xl border border-[#FED7AA] bg-[#FFF7ED] p-4 text-[#C2410C]"><div className="text-[12px]">Total à décaisser</div><div className="mt-1 text-[20px] font-semibold tabular-nums">{formatDtCompact(schedulePay)}</div></div>
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-4"><div className="text-[12px] text-[#64748B]">Solde net attendu</div><div className="mt-1 text-[20px] font-semibold tabular-nums">{formatSignedDt(scheduleCollect - schedulePay)}</div></div>
          </div>
          {accountId && unassigned.length > 0 && <p className="text-[12px] text-[#C2410C]">Les échéances sans compte ne sont pas additionnées au compte sélectionné. Elles restent listées ci-dessous.</p>}
          <MobileCardList title="Échéancier" empty={(accountId ? scheduleRows : scopedRows).length === 0 ? <p className="py-8 text-center text-[13px] text-[#64748B]">Aucune échéance sur cette fenêtre.</p> : null}>
            {(accountId ? scheduleRows : scopedRows).map((item) => (
              <RecordCard key={item.id} href={item.href} onNavigate={() => saveListScroll("tresorerie")} title={item.party || item.label} badge={<StatusBadge label={STATUS_LABEL[item.status]} tone={item.status === "retard" ? "red" : item.status === "partielle" || item.status === "reprogrammer" ? "orange" : "blue"} />}>
                <CardLine>{formatDate(item.date)} · {item.label}</CardLine>
                <CardLine>{item.origin}</CardLine>
                <CardLine emphasize><span className={item.direction === "OUT" ? "text-[#DC2626]" : "text-[#059669]"}>{formatSignedDt(item.direction === "IN" ? item.amountMillimes : -item.amountMillimes)}</span></CardLine>
              </RecordCard>
            ))}
          </MobileCardList>
          <section className="hidden overflow-x-auto rounded-xl border border-[#E2E8F0] bg-white lg:block">
            <div className="grid min-w-[920px] grid-cols-12 border-b border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 text-[12px] font-medium text-[#64748B]"><div className="col-span-2">Date prévue</div><div className="col-span-2">Client ou fournisseur</div><div className="col-span-2">Désignation</div><div className="col-span-1">Origine</div><div className="col-span-1 text-right">Encaissement</div><div className="col-span-1 text-right">Décaissement</div><div className="col-span-2 text-right">Solde prévisionnel</div><div className="col-span-1">Statut</div></div>
            {(accountId ? scheduleRows : scopedRows).length === 0 ? <p className="px-4 py-8 text-[13px] text-[#64748B]">Aucune échéance sur cette fenêtre.</p> : (accountId ? scheduleRows : scopedRows).map((item) => (
              <Link key={item.id} href={item.href} className="grid min-w-[920px] grid-cols-12 items-center border-b border-[#E2E8F0] px-4 py-2.5 text-[13px] hover:bg-[#F8FAFC]">
                <div className="col-span-2">{formatDate(item.date)}</div>
                <div className="col-span-2 pr-2">{item.party}</div>
                <div className="col-span-2 pr-2">{item.label}</div>
                <div className="col-span-1">{item.origin}</div>
                <div className="col-span-1 text-right tabular-nums text-[#059669]">{item.direction === "IN" ? formatDtCompact(item.amountMillimes) : "—"}</div>
                <div className="col-span-1 text-right tabular-nums text-[#C2410C]">{item.direction === "OUT" ? formatDtCompact(item.amountMillimes) : "—"}</div>
                <div className="col-span-2 text-right tabular-nums">{cumulative.has(item.id) ? formatDtCompact(cumulative.get(item.id) ?? 0) : "—"}</div>
                <div className="col-span-1">{STATUS_LABEL[item.status]}</div>
              </Link>
            ))}
          </section>
        </div>
      ) : (
        <section className="rounded-xl border border-[#E2E8F0] bg-white">
          {selectable.length === 0 ? <p className="px-5 py-6 text-[13px] text-[#64748B]">Aucun compte actif. <Link href="/parametres?section=comptes" className="font-medium text-[#059669]">Accéder aux paramètres</Link></p> : openItems.length === 0 ? <p className="px-5 py-6 text-[13px] text-[#64748B]">Aucun règlement ni paiement en attente d’affectation.</p> : openItems.map((item) => {
            const selected = accounts.find((account) => account.id === choices[item.key]?.accountId);
            const blocked = selected ? openingBlocksMovement(item.date, selected.referenceDate) : false;
            const duplicate = movements.some((movement) => sameMovement(item, movement));
            return (
              <form key={item.key} onSubmit={(event) => { event.preventDefault(); void assign(item); }} className="mx-3 my-2.5 grid grid-cols-1 gap-3 rounded-xl border border-[#E2E8F0] px-3.5 py-3 last:border-b lg:mx-0 lg:my-0 lg:grid-cols-[1.3fr_1fr_auto] lg:items-start lg:rounded-none lg:border-0 lg:border-b lg:px-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-[13px] font-medium"><Link href={item.href} className="text-[#059669]">{item.kind === "payment" ? "Règlement client" : "Paiement fournisseur"} · {item.title}</Link>{!item.accountId && <span className="rounded-full bg-[#F8FAFC] px-2 py-0.5 text-[11px] text-[#64748B]">Sans compte</span>}{duplicate && <span className="rounded-full bg-[#FEF2F2] px-2 py-0.5 text-[11px] text-[#B91C1C]">Risque de doublon</span>}</div>
                  <div className="mt-1 text-[12px] text-[#64748B]">{formatDate(item.date)} · {formatDtCompact(item.amountMillimes)} · {item.method}</div>
                </div>
                <div>
                  <select required value={choices[item.key]?.accountId ?? ""} onChange={(event) => setChoices((current) => ({ ...current, [item.key]: { accountId: event.target.value, createMovement: false } }))} className={`w-full ${field}`}>
                    <option value="">Choisir un compte</option>
                    {selectable.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}
                  </select>
                  <label className="mt-2 flex items-start gap-2 text-[12px] text-[#64748B]">
                    <input type="checkbox" className="mt-0.5" disabled={!selected || blocked} checked={!blocked && (choices[item.key]?.createMovement ?? false)} onChange={(event) => setChoices((current) => ({ ...current, [item.key]: { accountId: current[item.key]?.accountId ?? "", createMovement: event.target.checked } }))} />
                    <span>{blocked ? "Cette date est antérieure ou égale au solde initial. Le compte est affecté sans mouvement." : "Créer le mouvement : cette opération n’est pas déjà comprise dans le solde initial."}</span>
                  </label>
                </div>
                {canWrite ? <button className="h-10 rounded-lg bg-[#059669] px-4 text-[13px] font-medium text-white">Affecter</button> : <p className="text-[13px] text-[#64748B]">Votre rôle ne permet pas d’affecter un compte.</p>}
              </form>
            );
          })}
        </section>
      )}
    </>
  );
}

function ScheduleLine({ item }: { item: ScheduleItem }) {
  return (
    <Link href={item.href} className="grid grid-cols-[72px_1fr_auto] items-center gap-2 border-b border-[#E2E8F0] px-4 py-2.5 text-[13px] last:border-b-0 hover:bg-[#F8FAFC]">
      <span className="text-[#64748B]">{dayLabel(item.date, true)}</span>
      <span className="min-w-0"><span className="block break-words font-medium">{item.label}</span><span className="block break-words text-[12px] text-[#64748B]">{item.party} · {item.origin}</span></span>
      <span className={`font-semibold tabular-nums ${item.direction === "IN" ? "text-[#059669]" : "text-[#DC2626]"}`}>{formatSignedDt(item.direction === "IN" ? item.amountMillimes : -item.amountMillimes)}</span>
    </Link>
  );
}
