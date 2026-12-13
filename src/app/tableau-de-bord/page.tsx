"use client";

import { useEffect, useState } from "react";
import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { parseDtToMillimes, splitBalanceLine } from "@/lib/cash-forecast";
import { formatDtCompact } from "@/lib/finance";

type Month = {
  key: string;
  label: string;
  name: string;
  title: string;
  openingMillimes: number;
  salesMillimes: number;
  chargesMillimes: number;
  closingMillimes: number;
};

type Forecast = {
  bankMillimes: number | null;
  canRecalibrate: boolean;
  horizon: 6 | 12;
  healthy: boolean;
  deficitName: string | null;
  months: Month[];
};

type ChartRow = {
  name: string;
  title: string;
  ventes: number;
  charges: number;
  soldePos: number | null;
  soldeNeg: number | null;
  salesMillimes: number;
  chargesMillimes: number;
  closingMillimes: number;
};

function axisTick(value: number) {
  const amount = Math.round(Number(value));
  const absolute = Math.abs(amount);
  if (absolute >= 1000) return `${amount < 0 ? "−" : ""}${Math.round(absolute / 1000)}k`;
  return String(amount);
}

function dtField(millimes: number) {
  const negative = millimes < 0;
  const absolute = Math.abs(millimes);
  return `${negative ? "-" : ""}${Math.trunc(absolute / 1000)},${String(absolute % 1000).padStart(3, "0")}`;
}

function ForecastTooltip({ active, payload }: { active?: boolean; payload?: { payload: ChartRow }[] }) {
  const row = payload?.[0]?.payload;
  if (!active || !row) return null;
  return (
    <div className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-[12px] shadow-sm">
      <p className="font-medium text-[#0F172A]">{row.title}</p>
      <p className="mt-1 text-[#016AEB]">Ventes à encaisser {formatDtCompact(row.salesMillimes)}</p>
      <p className="text-[#64748B]">Charges totales {formatDtCompact(row.chargesMillimes)}</p>
      <p className={row.closingMillimes < 0 ? "text-[#DC2626]" : "text-[#16A34A]"}>Solde fin de mois {formatDtCompact(row.closingMillimes)}</p>
    </div>
  );
}

export default function TableauDeBordPage() {
  const [horizon, setHorizon] = useState<6 | 12>(6);
  const [forecast, setForecast] = useState<Forecast | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const saved = sessionStorage.getItem("finbat-dashboard-horizon");
    if (saved === "12") {
      // sessionStorage n'est pas disponible au rendu serveur : la restauration suit l'hydratation.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setHorizon(12);
    }
  }, []);

  useEffect(() => {
    sessionStorage.setItem("finbat-dashboard-horizon", String(horizon));
    let cancel = false;
    void fetch(`/api/v1/forecast?mois=${horizon}`).then(async (response) => {
      if (cancel) return;
      if (!response.ok) {
        setError("Le tableau de bord n’a pas pu être chargé.");
        setForecast(null);
      } else {
        setError("");
        setForecast(await response.json());
      }
      setLoaded(true);
    });
    return () => { cancel = true; };
  }, [horizon]);

  async function recalibrate() {
    if (!forecast) return;
    const bankMillimes = parseDtToMillimes(draft);
    if (bankMillimes === null) {
      setError("Indiquez le solde réel de la banque, par exemple 1 250,500.");
      return;
    }
    setSaving(true);
    setError("");
    const response = await fetch("/api/v1/forecast", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ bankMillimes, horizon: String(horizon) }),
    });
    setSaving(false);
    if (!response.ok) {
      const body = await response.json().catch(() => null);
      setError(body?.error ?? "Le solde n’a pas pu être enregistré.");
      return;
    }
    setForecast(await response.json());
    setEditing(false);
  }

  const chart: ChartRow[] = forecast ? forecast.months.map((month, index) => {
    const line = splitBalanceLine(forecast.months.map((item) => item.closingMillimes / 1000))[index];
    return {
      name: `${month.label.slice(0, 1).toUpperCase()}${month.label.slice(1)}`,
      title: month.title,
      ventes: month.salesMillimes / 1000,
      charges: month.chargesMillimes / 1000,
      soldePos: line.positive,
      soldeNeg: line.negative,
      salesMillimes: month.salesMillimes,
      chargesMillimes: month.chargesMillimes,
      closingMillimes: month.closingMillimes,
    };
  }) : [];

  return (
    <div className="space-y-4">
      <section className="rounded-xl border border-[#E2E8F0] bg-white p-4 lg:p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-[13px] text-[#64748B]">Solde banque actuel</p>
            {editing && forecast?.bankMillimes !== null ? (
              <form className="mt-2 flex flex-wrap items-center gap-2" onSubmit={(event) => { event.preventDefault(); void recalibrate(); }}>
                <input value={draft} onChange={(event) => setDraft(event.target.value)} inputMode="decimal" aria-label="Solde réel de la banque" autoFocus className="h-10 w-40 rounded-lg border border-[#E2E8F0] px-3 text-[18px] font-semibold tabular-nums" />
                <button type="submit" disabled={saving} className="h-10 rounded-lg bg-[#0F172A] px-3 text-[13px] font-medium text-white">{saving ? "Enregistrement…" : "Enregistrer"}</button>
                <button type="button" onClick={() => { setEditing(false); setError(""); }} className="h-10 rounded-lg px-3 text-[13px] text-[#64748B]">Annuler</button>
              </form>
            ) : (
              <button
                type="button"
                disabled={!forecast?.canRecalibrate}
                onClick={() => { if (forecast?.bankMillimes === null || forecast?.bankMillimes === undefined) return; setDraft(dtField(forecast.bankMillimes)); setEditing(true); }}
                className="mt-1 block text-left text-[clamp(28px,6vw,36px)] font-semibold leading-tight tabular-nums text-[#0F172A] disabled:cursor-default"
              >
                {forecast?.bankMillimes === null || forecast?.bankMillimes === undefined ? (loaded ? "Aucun compte" : "…") : formatDtCompact(forecast.bankMillimes)}
              </button>
            )}
            {forecast?.canRecalibrate && !editing && <p className="mt-1 text-[12px] text-[#64748B]">Cliquez sur le solde pour le recalibrer avec la banque.</p>}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex rounded-lg border border-[#E2E8F0] p-0.5" role="radiogroup" aria-label="Horizon">
              {[6, 12].map((value) => (
                <button key={value} type="button" role="radio" aria-checked={horizon === value} onClick={() => setHorizon(value as 6 | 12)} className={`h-9 rounded-md px-3 text-[13px] ${horizon === value ? "bg-[#0F172A] font-medium text-white" : "text-[#64748B]"}`}>{value} mois</button>
              ))}
            </div>
            {forecast && forecast.bankMillimes !== null && (
              <p className={`rounded-full px-3 py-1.5 text-[13px] font-medium ${forecast.healthy ? "bg-[#F0FDF4] text-[#16A34A]" : "bg-[#FEF2F2] text-[#DC2626]"}`}>
                {forecast.healthy ? "Trésorerie saine" : `Déficit prévu en ${forecast.deficitName}`}
              </p>
            )}
          </div>
        </div>
        {error && <p className="mt-3 text-[13px] text-[#DC2626]">{error}</p>}
      </section>

      <section className="rounded-xl border border-[#E2E8F0] bg-white">
        <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-5">
          <h2 className="text-[16px] font-semibold text-[#0F172A]">Ventes et charges</h2>
          <div className="flex flex-wrap gap-4 text-[12px] text-[#64748B]">
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[#016AEB]" /> Ventes à encaisser</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[#94A3B8]" /> Charges totales</span>
            <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 bg-[#16A34A]" /> Solde fin de mois</span>
          </div>
        </div>
        <div className="h-[240px] px-1 pb-3 pt-2 lg:h-[300px]">
          {chart.length > 0 && (
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chart} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} width={48} tickFormatter={axisTick} />
                <Tooltip content={(props) => <ForecastTooltip active={props.active} payload={props.payload as unknown as { payload: ChartRow }[] | undefined} />} />
                <Bar dataKey="ventes" fill="#016AEB" radius={[3, 3, 0, 0]} maxBarSize={28} />
                <Bar dataKey="charges" fill="#94A3B8" radius={[3, 3, 0, 0]} maxBarSize={28} />
                <Line dataKey="soldePos" stroke="#16A34A" strokeWidth={2.5} dot={false} connectNulls={false} />
                <Line dataKey="soldeNeg" stroke="#DC2626" strokeWidth={2.5} dot={false} connectNulls={false} />
              </ComposedChart>
            </ResponsiveContainer>
          )}
        </div>
      </section>

      <div className="-mx-1 flex gap-3 overflow-x-auto px-1 pb-1 snap-x lg:mx-0 lg:grid lg:grid-cols-3 lg:overflow-visible lg:px-0 xl:grid-cols-4">
        {forecast?.months.map((month) => (
          <article key={month.key} className={`min-w-[240px] shrink-0 snap-start rounded-xl border bg-white p-4 lg:min-w-0 ${month.closingMillimes < 0 ? "border-[#FECACA]" : "border-[#E2E8F0]"}`}>
            <h3 className="text-[14px] font-semibold text-[#0F172A]">{month.title}</h3>
            <dl className="mt-3 space-y-2 text-[13px]">
              <div className="flex items-baseline justify-between gap-3"><dt className="text-[#64748B]">Solde début de mois</dt><dd className="whitespace-nowrap font-semibold tabular-nums text-[#0F172A]">{formatDtCompact(month.openingMillimes)}</dd></div>
              <div className="flex items-baseline justify-between gap-3"><dt className="text-[#016AEB]">+ Ventes prévues</dt><dd className="whitespace-nowrap font-semibold tabular-nums text-[#016AEB]">{formatDtCompact(month.salesMillimes)}</dd></div>
              <div className="flex items-baseline justify-between gap-3"><dt className="text-[#64748B]">− Charges <span className="text-[11px]">(Fixes + Chantiers)</span></dt><dd className="whitespace-nowrap font-semibold tabular-nums text-[#475569]">{formatDtCompact(month.chargesMillimes)}</dd></div>
              <div className="flex items-baseline justify-between gap-3 border-t border-[#E2E8F0] pt-2"><dt className="font-medium text-[#0F172A]">= Solde fin de mois</dt><dd className={`whitespace-nowrap font-semibold tabular-nums ${month.closingMillimes < 0 ? "text-[#DC2626]" : "text-[#16A34A]"}`}>{formatDtCompact(month.closingMillimes)}</dd></div>
            </dl>
          </article>
        ))}
      </div>
    </div>
  );
}
