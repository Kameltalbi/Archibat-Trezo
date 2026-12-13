"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bar, BarChart, CartesianGrid, Cell, LabelList, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatDtCompact, formatSignedDt } from "@/lib/finance";
import { coverageColor, formatCoverageRate, type CoverageHeadline, type CoverageMonth, type CoverageMonthFigures, type CoverageRate } from "@/lib/coverage";

type Report = { exerciseLabel: string; months: CoverageMonth[]; realized: CoverageHeadline; forecast: CoverageHeadline };

function amount(value: number | null) {
  if (value === null) return "—";
  return formatDtCompact(value);
}

export function CoveragePanel({ month, year }: { month?: number; year?: number }) {
  const [report, setReport] = useState<Report | null>(null);
  const [mode, setMode] = useState<"realized" | "forecast">("realized");
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const focusKey = month && year ? `${year}-${String(month).padStart(2, "0")}` : null;

  useEffect(() => {
    let cancel = false;
    const load = () => {
      void fetch("/api/v1/coverage").then((response) => (response.ok ? response.json() : null)).then((data) => {
        if (!cancel && data?.months) setReport(data);
      });
    };
    load();
    const onFocus = () => load();
    window.addEventListener("focus", onFocus);
    return () => { cancel = true; window.removeEventListener("focus", onFocus); };
  }, []);

  const headline = report ? report[mode] : null;
  const rows = (report?.months ?? []).map((month) => {
    const figures = month[mode];
    const percent = typeof figures.rate === "number" ? figures.rate : 0;
    return { ...month, figures, percent, display: formatCoverageRate(figures.rate), fill: typeof figures.rate === "number" ? coverageColor(figures.rate) : "#E2E8F0" };
  });
  const chosen = rows.find((month) => month.key === selected) ?? null;
  const focus = focusKey ? rows.find((month) => month.key === focusKey) ?? null : null;
  const shownRate = focus ? focus.figures.rate : headline?.currentRate;
  const shownShortfall = focus ? focus.figures.shortfallMillimes : headline?.currentShortfallMillimes ?? null;

  return (
    <section className="rounded-xl border border-[#E2E8F0] bg-white">
      <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-5">
        <div>
          <h2 className="text-[16px] font-semibold text-[#0F172A]">Taux de couverture des dépenses</h2>
          <p className="mt-1 text-[13px] text-[#64748B]">{report?.exerciseLabel ?? "Chargement…"}</p>
          {focusKey && report ? <p className={`mt-2 text-[14px] font-medium ${focus ? verdictTone(focus.figures.rate) : "text-[#64748B]"}`}>{focus ? monthVerdict(focus.title, focus.figures) : "Ce mois n’est pas dans l’exercice."}</p> : null}
        </div>
        <div className="flex rounded-lg border border-[#E2E8F0] p-0.5 text-[13px]">
          <button type="button" onClick={() => setMode("realized")} className={`h-8 rounded-md px-3 ${mode === "realized" ? "bg-[#059669] text-white" : "text-[#475569]"}`}>Réalisé</button>
          <button type="button" onClick={() => setMode("forecast")} className={`h-8 rounded-md px-3 ${mode === "forecast" ? "bg-[#059669] text-white" : "text-[#475569]"}`}>Prévisionnel</button>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 px-5 pt-4 lg:grid-cols-4">
        <Indicator label={focus?.title ?? "Mois en cours"} value={headline ? formatCoverageRate(shownRate ?? "empty") : "…"} />
        <Indicator label="Cumulé" value={headline ? formatCoverageRate(headline.cumulativeRate) : "…"} />
        <Indicator label="Mois déficitaires" value={headline ? String(headline.deficitMonths) : "…"} />
        <Indicator label={focus ? "Manque à encaisser" : "Manque à encaisser ce mois"} value={headline ? amount(shownShortfall) : "…"} />
      </div>
      <div className="h-[220px] px-1 pt-4 lg:h-[280px] lg:px-2">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 24, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid stroke="#E2E8F0" vertical={false} />
            <XAxis dataKey="label" tick={{ fontSize: 12, fill: "#64748B" }} axisLine={false} tickLine={false} />
            <YAxis tick={{ fontSize: 12, fill: "#64748B" }} axisLine={false} tickLine={false} width={36} domain={[0, (max: number) => Math.max(120, Math.ceil(max || 0))]} />
            <ReferenceLine y={100} stroke="#64748B" strokeDasharray="4 4" />
            <Tooltip trigger="click" content={<CoverageTooltip />} />
            <Bar dataKey="percent" radius={[6, 6, 0, 0]} maxBarSize={36} onClick={(row) => setSelected(String(row.key))}>
              {rows.map((row) => <Cell key={row.key} fill={row.fill} stroke={row.key === focusKey ? "#0F172A" : "none"} strokeWidth={row.key === focusKey ? 2 : 0} />)}
              <LabelList dataKey="display" position="top" style={{ fontSize: 10, fill: "#475569" }} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      {chosen && (
        <div className="mx-5 mb-2 rounded-md border border-[#E2E8F0] p-3">
          <div className="text-[13px] font-medium text-[#0F172A]">{chosen.title}{chosen.figures.basis === "realise" && mode === "forecast" ? " · réalisé" : ""}</div>
          <div className="mt-2 space-y-2">
            {chosen.figures.lines.length === 0 ? <p className="text-[13px] text-[#64748B]">Aucune opération ce mois.</p> : chosen.figures.lines.map((line) => (
              <Link key={line.id} href={line.href} className="flex items-center justify-between gap-3 text-[13px]">
                <span className="min-w-0 break-words text-[#475569]">{line.label}</span>
                <span className="font-medium tabular-nums text-[#0F172A]">{line.direction === "IN" ? formatDtCompact(line.amountMillimes) : formatSignedDt(-line.amountMillimes)}</span>
              </Link>
            ))}
          </div>
        </div>
      )}
      <div className="px-5 py-4">
        <button type="button" onClick={() => setOpen((value) => !value)} className="text-[13px] font-medium text-[#059669]">{open ? "Masquer le détail mensuel" : "Afficher le détail mensuel"}</button>
        {open && headline && (
          <>
          <div className="mt-3 space-y-2 lg:hidden">
            {rows.map((month) => (
              <article key={month.key} className={`rounded-xl border border-[#E2E8F0] px-3 py-3 text-[13px] ${(focusKey ? month.key === focusKey : month.current) ? "bg-[#F0FDF4]" : "bg-white"}`}>
                <div className="font-semibold text-[#0F172A]">{month.title}</div>
                <p className="mt-1 break-words text-[#475569]">Encaissements {formatDtCompact(month.figures.inflowMillimes)}</p>
                <p className="break-words text-[#475569]">Décaissements {formatDtCompact(month.figures.outflowMillimes)}</p>
                <p className="break-words text-[#475569]">Solde {formatSignedDt(month.figures.balanceMillimes)} · Taux {formatCoverageRate(month.figures.rate)}</p>
                <p className="font-medium text-[#0F172A]">Manque à encaisser {amount(month.figures.shortfallMillimes)}</p>
              </article>
            ))}
          </div>
          <div className="mt-3 hidden overflow-x-auto lg:block">
            <table className="w-full min-w-[640px] text-left text-[13px]">
              <thead className="text-[12px] text-[#64748B]">
                <tr><th className="py-2 font-medium">Mois</th><th className="py-2 font-medium">Encaissements</th><th className="py-2 font-medium">Décaissements</th><th className="py-2 font-medium">Solde mensuel</th><th className="py-2 font-medium">Taux</th><th className="py-2 font-medium">Manque à encaisser</th></tr>
              </thead>
              <tbody>
                {rows.map((month) => (
                  <tr key={month.key} className={(focusKey ? month.key === focusKey : month.current) ? "bg-[#F0FDF4]" : undefined}>
                    <td className="py-2">{month.title}</td>
                    <td className="py-2 tabular-nums">{formatDtCompact(month.figures.inflowMillimes)}</td>
                    <td className="py-2 tabular-nums">{formatDtCompact(month.figures.outflowMillimes)}</td>
                    <td className="py-2 tabular-nums">{formatSignedDt(month.figures.balanceMillimes)}</td>
                    <td className="py-2">{formatCoverageRate(month.figures.rate)}</td>
                    <td className="py-2 tabular-nums">{amount(month.figures.shortfallMillimes)}</td>
                  </tr>
                ))}
                <tr className="border-t border-[#E2E8F0] font-semibold">
                  <td className="py-2">Total annuel</td>
                  <td className="py-2 tabular-nums">{formatDtCompact(headline.annualInflowMillimes)}</td>
                  <td className="py-2 tabular-nums">{formatDtCompact(headline.annualOutflowMillimes)}</td>
                  <td className="py-2 tabular-nums">{formatSignedDt(headline.annualInflowMillimes - headline.annualOutflowMillimes)}</td>
                  <td className="py-2">{formatCoverageRate(headline.annualRate)}</td>
                  <td className="py-2 tabular-nums">{amount(headline.annualOutflowMillimes === 0 && headline.annualInflowMillimes === 0 ? null : Math.max(0, headline.annualOutflowMillimes - headline.annualInflowMillimes))}</td>
                </tr>
              </tbody>
            </table>
          </div>
          </>
        )}
      </div>
    </section>
  );
}

function covered(rate: CoverageRate) {
  return rate === "na" || (typeof rate === "number" && rate >= 100);
}

function verdictTone(rate: CoverageRate) {
  if (rate === "empty") return "text-[#64748B]";
  return covered(rate) ? "text-[#047857]" : "text-[#DC2626]";
}

function monthVerdict(title: string, figures: CoverageMonthFigures) {
  const rate = figures.rate;
  if (rate === "empty") return `Aucun encaissement ni dépense en ${title}.`;
  if (rate === "na") return `Pas de dépense en ${title}. Les encaissements n’ont rien à couvrir.`;
  if (rate >= 100) return `Les encaissements de ${title} couvrent les dépenses (${formatCoverageRate(rate)}).`;
  return `Les encaissements de ${title} ne couvrent pas les dépenses (${formatCoverageRate(rate)}). Manque ${amount(figures.shortfallMillimes)}.`;
}

function Indicator({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-[#F8FAFC] px-3 py-2">
      <div className="text-[12px] text-[#64748B]">{label}</div>
      <div className="mt-1 text-[16px] font-semibold tabular-nums text-[#0F172A]">{value}</div>
    </div>
  );
}

function CoverageTooltip({ active, payload }: { active?: boolean; payload?: Array<{ payload: { title: string; figures: CoverageMonthFigures; future: boolean } }> }) {
  if (!active || !payload?.[0]) return null;
  const month = payload[0].payload;
  const figures = month.figures;
  return (
    <div className="rounded-md border border-[#E2E8F0] bg-white px-3 py-2 text-[12px] text-[#0F172A] shadow-sm">
      <div className="font-semibold">{month.title}{month.future ? "" : figures.basis === "realise" ? "" : ""}</div>
      {figures.basis === "realise" && <div className="text-[#64748B]">Réalisé</div>}
      <div>Encaissements : {formatDtCompact(figures.inflowMillimes)}</div>
      <div>Décaissements : {formatDtCompact(figures.outflowMillimes)}</div>
      <div>Solde mensuel : {formatSignedDt(figures.balanceMillimes)}</div>
      <div>Taux de couverture : {formatCoverageRate(figures.rate as CoverageRate)}</div>
      <div>Manque à encaisser : {figures.shortfallMillimes === null ? "—" : formatDtCompact(figures.shortfallMillimes)}</div>
    </div>
  );
}
