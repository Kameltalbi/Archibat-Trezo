"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { parseDtToMillimes } from "@/lib/cash-forecast";
import { splitReceipt } from "@/lib/echeance-split";
import { applyEcheanceOps, postponeDate, type Echeance, type EcheanceOp } from "@/lib/echeance-sync";
import { formatDate, formatDtCompact } from "@/lib/finance";
import { useCan } from "@/lib/use-access";

type Project = { id: string; name: string };
type Client = { id: string; name: string };
type Period = "all" | "month" | "next" | "custom";
type StatusFilter = "all" | "planned" | "collected" | "late";
type Mode = "unique" | "thirty" | "custom";
type DraftLine = { key: string; label: string; amount: string; date: string };

const QUEUE_KEY = "finbat-echeances-queue";
const CACHE_KEY = "finbat-echeances-cache";
const field = "h-10 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-[14px] text-[#0F172A]";

function readJson<T>(key: string, fallback: T): T {
  try {
    const value = localStorage.getItem(key);
    return value ? JSON.parse(value) as T : fallback;
  } catch {
    return fallback;
  }
}

function todayIso() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function monthKey(iso: string, offset = 0) {
  const date = new Date(`${iso.slice(0, 10)}T00:00:00.000Z`);
  date.setUTCMonth(date.getUTCMonth() + offset);
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

function monthTitle(key: string) {
  const [year, month] = key.split("-").map(Number);
  const name = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"][month - 1];
  return `${name} ${year}`;
}

function money(millimes: number, currency: string) {
  return formatDtCompact(millimes).replace(/ DT$/, ` ${currency}`);
}

function dtField(millimes: number) {
  const negative = millimes < 0;
  const absolute = Math.abs(millimes);
  return `${negative ? "-" : ""}${Math.trunc(absolute / 1000)},${String(absolute % 1000).padStart(3, "0")}`;
}

function viewStatus(item: Echeance, today: string) {
  if (item.status === "COLLECTED") return "collected" as const;
  return item.plannedDate < today ? "late" as const : "planned" as const;
}

export default function VentesPage() {
  const router = useRouter();
  const canWrite = useCan("sales:write");
  const today = todayIso();
  const [items, setItems] = useState<Echeance[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [currency, setCurrency] = useState("TND");
  const [period, setPeriod] = useState<Period>("all");
  const [customMonth, setCustomMonth] = useState(today.slice(0, 7));
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [projectFilter, setProjectFilter] = useState("");
  const [pending, setPending] = useState(0);
  const [notice, setNotice] = useState("");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Echeance | null>(null);
  const [deferId, setDeferId] = useState("");
  const [deferDate, setDeferDate] = useState("");
  const [label, setLabel] = useState("");
  const [projectId, setProjectId] = useState("");
  const [clientId, setClientId] = useState("");
  const [amount, setAmount] = useState("");
  const [plannedDate, setPlannedDate] = useState(today);
  const [mode, setMode] = useState<Mode>("unique");
  const [lines, setLines] = useState<DraftLine[]>([]);

  function remember(next: EcheanceOp[]) {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(next));
    setPending(next.length);
  }

  async function flush(queue = readJson<EcheanceOp[]>(QUEUE_KEY, [])) {
    const left = [...queue];
    while (left.length > 0) {
      const op = left[0];
      try {
        const response = op.type === "delete"
          ? await fetch(`/api/v1/echeances?id=${op.id}`, { method: "DELETE" })
          : await fetch("/api/v1/echeances", {
            method: op.type === "create" ? "POST" : "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(op.type === "create" ? { items: [op.item] } : { id: op.id, ...op.patch }),
          });
        if (!response.ok && response.status !== 404) {
          if (response.status >= 500 || response.status === 401) break;
          left.shift();
          continue;
        }
        left.shift();
      } catch {
        break;
      }
    }
    remember(left);
    return left;
  }

  async function load() {
    const queue = await flush();
    try {
      const response = await fetch("/api/v1/echeances");
      if (!response.ok) throw new Error("offline");
      const data = await response.json() as { currency?: string; items: Echeance[] };
      localStorage.setItem(CACHE_KEY, JSON.stringify(data.items));
      setCurrency(data.currency || "TND");
      setItems(applyEcheanceOps(data.items, queue));
      setNotice(queue.length ? "Certaines modifications seront envoyées dès le retour de la connexion." : "");
    } catch {
      setItems(applyEcheanceOps(readJson<Echeance[]>(CACHE_KEY, []), queue));
      setNotice("Hors connexion : les changements restent sur cet appareil jusqu’à la synchronisation.");
    }
  }

  useEffect(() => {
    const projet = new URLSearchParams(window.location.search).get("projet");
    if (projet) {
      // L’adresse n’est connue qu’après l’hydratation.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setProjectFilter(projet);
    }
    void load();
    void Promise.all([
      fetch("/api/v1/projects").then((response) => response.ok ? response.json() : []),
      fetch("/api/v1/clients").then((response) => response.ok ? response.json() : []),
    ]).then(([nextProjects, nextClients]: [Project[], Client[]]) => {
      setProjects(nextProjects);
      setClients(nextClients);
    });
    const onOnline = () => { void load(); };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
    // Le chargement initial et le retour réseau relancent la synchronisation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function commit(op: EcheanceOp) {
    setItems((current) => applyEcheanceOps(current, [op]));
    const queue = [...readJson<EcheanceOp[]>(QUEUE_KEY, []), op];
    remember(queue);
    if (navigator.onLine) await flush(queue);
  }

  function openCreate() {
    setEditing(null);
    setLabel("");
    setProjectId(projectFilter && projectFilter !== "none" ? projectFilter : "");
    setClientId("");
    setAmount("");
    setPlannedDate(today);
    setMode("unique");
    setLines([]);
    setOpen(true);
    setNotice("");
  }

  function openEdit(item: Echeance) {
    setEditing(item);
    setLabel(item.label);
    setProjectId(item.projectId ?? "");
    setClientId(item.clientId ?? "");
    setAmount(dtField(item.amountMillimes));
    setPlannedDate(item.plannedDate);
    setMode("unique");
    setLines([]);
    setOpen(true);
  }

  function chooseProject(next: string) {
    setProjectId(next);
    const known = items.find((item) => item.projectId === next && item.clientId);
    if (known?.clientId) setClientId(known.clientId);
  }

  function applyMode(next: Mode, totalText = amount, date = plannedDate, title = label) {
    setMode(next);
    const total = parseDtToMillimes(totalText) ?? 0;
    const base = date || today;
    if (next === "unique") { setLines([]); return; }
    if (next === "thirty") {
      const slices = splitReceipt({ label: title || "Échéance", amountMillimes: Math.max(total, 0), plannedDate: base, mode: "thirty" });
      setLines(slices.map((slice, index) => ({ key: `${index}`, label: slice.label, amount: dtField(slice.amountMillimes), date: slice.plannedDate })));
      return;
    }
    const half = Math.floor(total / 2);
    setLines([
      { key: "1", label: "", amount: dtField(half), date: base },
      { key: "2", label: "", amount: dtField(total - half), date: postponeDate(base) },
    ]);
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    const total = parseDtToMillimes(amount);
    if (!label.trim() || total === null || total <= 0) { setNotice("Indiquez un libellé et un montant TTC."); return; }
    const projectName = projects.find((project) => project.id === projectId)?.name ?? null;
    const clientName = clients.find((client) => client.id === clientId)?.name ?? null;
    if (editing) {
      await commit({ type: "update", id: editing.id, patch: { label: label.trim(), amountMillimes: total, plannedDate, projectId: projectId || null, projectName, clientId: clientId || null, clientName } });
      setOpen(false);
      return;
    }
    const slices = mode === "unique"
      ? splitReceipt({ label, amountMillimes: total, plannedDate, mode: "unique" })
      : splitReceipt({
        label,
        amountMillimes: total,
        plannedDate,
        mode: "custom",
        custom: lines.map((line) => ({ amountMillimes: parseDtToMillimes(line.amount) ?? -1, plannedDate: line.date, label: line.label })),
      });
    for (const slice of slices) {
      await commit({
        type: "create",
        item: { id: crypto.randomUUID(), label: slice.label, amountMillimes: slice.amountMillimes, plannedDate: slice.plannedDate, projectId: projectId || null, projectName, clientId: clientId || null, clientName, status: "PLANNED", collectedAt: null },
      });
    }
    setOpen(false);
  }

  const visible = useMemo(() => items.filter((item) => {
    const status = viewStatus(item, today);
    if (statusFilter !== "all" && status !== statusFilter) return false;
    if (projectFilter === "none" && item.projectId) return false;
    if (projectFilter && projectFilter !== "none" && item.projectId !== projectFilter) return false;
    const key = item.plannedDate.slice(0, 7);
    if (period === "month") return key === today.slice(0, 7);
    if (period === "next") return key === monthKey(today, 1);
    if (period === "custom") return key === customMonth;
    return true;
  }), [items, statusFilter, projectFilter, period, customMonth, today]);

  const planned = visible.filter((item) => viewStatus(item, today) === "planned").reduce((sum, item) => sum + item.amountMillimes, 0);
  const collected = visible.filter((item) => item.status === "COLLECTED").reduce((sum, item) => sum + item.amountMillimes, 0);
  const late = visible.filter((item) => viewStatus(item, today) === "late").reduce((sum, item) => sum + item.amountMillimes, 0);
  const groups = new Map<string, Echeance[]>();
  for (const item of [...visible].sort((a, b) => a.plannedDate.localeCompare(b.plannedDate))) {
    const key = item.plannedDate.slice(0, 7);
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }

  return (
    <div className="-m-4 min-h-[calc(100vh-3.5rem)] bg-white p-4 md:-m-6 md:p-6 xl:-m-7 xl:p-7 lg:min-h-[calc(100vh-76px)]">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[22px] font-semibold text-[#0F172A] lg:text-[28px]">Ventes & Encaissements</h2>
          <p className="mt-1 text-[13px] text-[#64748B]">Montants en {currency}</p>
        </div>
        {canWrite && <button type="button" onClick={openCreate} className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#016AEB] px-4 text-[14px] font-medium text-white"><Plus size={16} /> Ajouter un encaissement</button>}
      </div>
      {notice && <p className="mt-3 text-[13px] text-[#64748B]">{notice}{pending > 0 ? ` ${pending} en attente.` : ""}</p>}

      <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
        <select aria-label="Période" value={period} onChange={(event) => setPeriod(event.target.value as Period)} className={`${field} w-auto shrink-0`}>
          <option value="all">Tous les mois</option>
          <option value="month">Ce mois</option>
          <option value="next">Mois prochain</option>
          <option value="custom">Choisir un mois</option>
        </select>
        {period === "custom" && <input aria-label="Mois" type="month" value={customMonth} onChange={(event) => setCustomMonth(event.target.value)} className={`${field} w-auto shrink-0`} />}
        <select aria-label="Statut" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as StatusFilter)} className={`${field} w-auto shrink-0`}>
          <option value="all">Tous</option>
          <option value="planned">Prévu</option>
          <option value="collected">Encaissé</option>
          <option value="late">En retard</option>
        </select>
        <select aria-label="Projet" value={projectFilter} onChange={(event) => { setProjectFilter(event.target.value); router.replace(event.target.value && event.target.value !== "none" ? `/ventes?projet=${event.target.value}` : "/ventes"); }} className={`${field} w-auto shrink-0`}>
          <option value="">Tous les projets</option>
          <option value="none">Hors projet</option>
          {projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
        </select>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <article className="rounded-xl border border-[#E2E8F0] bg-white p-4"><p className="text-[12px] text-[#64748B]">Total prévu</p><p className="mt-1 text-[20px] font-semibold tabular-nums text-[#016AEB]">{money(planned, currency)}</p></article>
        <article className="rounded-xl border border-[#E2E8F0] bg-white p-4"><p className="text-[12px] text-[#64748B]">Déjà encaissé</p><p className="mt-1 text-[20px] font-semibold tabular-nums text-[#16A34A]">{money(collected, currency)}</p></article>
        <article className={`rounded-xl border p-4 ${late > 0 ? "border-[#FECACA] bg-[#FEF2F2]" : "border-[#E2E8F0] bg-white"}`}><p className="text-[12px] text-[#64748B]">En retard</p><p className={`mt-1 text-[20px] font-semibold tabular-nums ${late > 0 ? "text-[#DC2626]" : "text-[#0F172A]"}`}>{money(late, currency)}</p></article>
      </div>

      <div className="mt-6 space-y-6">
        {[...groups.entries()].map(([key, rows]) => {
          const monthPlanned = rows.filter((item) => item.status !== "COLLECTED").reduce((sum, item) => sum + item.amountMillimes, 0);
          return (
            <section key={key}>
              <h3 className="text-[15px] font-semibold text-[#0F172A]">{monthTitle(key)} — {money(monthPlanned, currency)} prévus</h3>
              <div className="mt-2 divide-y divide-[#E2E8F0] overflow-hidden rounded-xl border border-[#E2E8F0]">
                {rows.map((item) => {
                  const status = viewStatus(item, today);
                  return (
                    <article key={item.id} className="bg-white px-3 py-3 sm:px-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          {item.projectId ? <button type="button" onClick={() => { setProjectFilter(item.projectId ?? ""); router.replace(`/ventes?projet=${item.projectId}`); }} className="block text-left text-[14px] font-medium text-[#016AEB]">{item.projectName || "Chantier"} — {item.label}</button> : <p className="text-[14px] font-medium text-[#0F172A]">{item.label}</p>}
                          <p className="mt-0.5 text-[13px] text-[#64748B]">{item.clientName || "Client non renseigné"}</p>
                          <p className="mt-1 flex flex-wrap items-center gap-2 text-[13px] text-[#475569]">{formatDate(item.plannedDate)}{status === "late" && <span className="rounded-full bg-[#FEF2F2] px-2 py-0.5 text-[11px] font-medium text-[#DC2626]">En retard</span>}{status === "collected" && <span className="rounded-full bg-[#F0FDF4] px-2 py-0.5 text-[11px] font-medium text-[#16A34A]">Encaissé{item.collectedAt ? ` le ${formatDate(item.collectedAt)}` : ""}</span>}</p>
                        </div>
                        <p className={`shrink-0 text-[16px] font-semibold tabular-nums ${status === "collected" ? "text-[#16A34A]" : "text-[#0F172A]"}`}>{money(item.amountMillimes, currency)}</p>
                      </div>
                      {canWrite && (
                        <div className="mt-3 flex flex-wrap gap-2">
                          {status !== "collected" && <button type="button" onClick={() => void commit({ type: "update", id: item.id, patch: { status: "COLLECTED", collectedAt: today } })} className="h-9 rounded-lg border border-[#16A34A] px-3 text-[13px] font-medium text-[#16A34A]">Encaissé</button>}
                          {status !== "collected" && <button type="button" onClick={() => { setDeferId(item.id); setDeferDate(postponeDate(item.plannedDate)); }} className="h-9 rounded-lg border border-[#E2E8F0] px-3 text-[13px] text-[#475569]">Décaler</button>}
                          <button type="button" onClick={() => openEdit(item)} className="h-9 rounded-lg border border-[#E2E8F0] px-3 text-[13px] text-[#475569]">Modifier</button>
                          <button type="button" onClick={() => { if (window.confirm(`Supprimer « ${item.label} » ?`)) void commit({ type: "delete", id: item.id }); }} className="h-9 rounded-lg px-3 text-[13px] text-[#DC2626]">Supprimer</button>
                        </div>
                      )}
                      {deferId === item.id && (
                        <form className="mt-2 flex flex-wrap items-center gap-2" onSubmit={(event) => { event.preventDefault(); void commit({ type: "update", id: item.id, patch: { plannedDate: deferDate } }); setDeferId(""); }}>
                          <input type="date" required value={deferDate} onChange={(event) => setDeferDate(event.target.value)} className={field + " w-auto"} aria-label="Nouvelle date prévue" />
                          <button className="h-10 rounded-lg bg-[#016AEB] px-3 text-[13px] font-medium text-white">Reporter</button>
                        </form>
                      )}
                    </article>
                  );
                })}
              </div>
            </section>
          );
        })}
        {visible.length === 0 && <p className="py-12 text-center text-[14px] text-[#64748B]">Aucune échéance pour ces filtres.</p>}
      </div>

      {open && (
        <div className="fixed inset-0 z-50 flex items-end bg-slate-950/40 sm:items-center sm:justify-center" role="dialog" aria-modal="true" aria-labelledby="echeance-title">
          <form onSubmit={(event) => void save(event).catch((error: unknown) => setNotice(error instanceof Error ? error.message : "Enregistrement impossible."))} className="max-h-[92vh] w-full overflow-y-auto rounded-t-2xl bg-white p-5 sm:max-w-lg sm:rounded-2xl">
            <h2 id="echeance-title" className="text-[18px] font-semibold text-[#0F172A]">{editing ? "Modifier l’échéance" : "Ajouter un encaissement"}</h2>
            <div className="mt-4 space-y-3">
              <label className="block text-[13px] font-medium text-[#475569]">Projet / chantier
                <select value={projectId} onChange={(event) => chooseProject(event.target.value)} className={`${field} mt-1`}><option value="">Hors projet</option>{projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select>
              </label>
              <label className="block text-[13px] font-medium text-[#475569]">Libellé
                <input value={label} onChange={(event) => setLabel(event.target.value)} placeholder="Situation n°1, acompte signature…" className={`${field} mt-1`} />
              </label>
              <label className="block text-[13px] font-medium text-[#475569]">Client
                <select value={clientId} onChange={(event) => setClientId(event.target.value)} className={`${field} mt-1`}><option value="">Choisir</option>{clients.map((client) => <option key={client.id} value={client.id}>{client.name}</option>)}</select>
              </label>
              <label className="block text-[13px] font-medium text-[#475569]">Montant TTC
                <input value={amount} onChange={(event) => setAmount(event.target.value)} inputMode="decimal" className={`${field} mt-1`} />
              </label>
              {!editing && (
                <label className="block text-[13px] font-medium text-[#475569]">Répartition
                  <select value={mode} onChange={(event) => applyMode(event.target.value as Mode)} className={`${field} mt-1`}>
                    <option value="unique">Paiement unique</option>
                    <option value="thirty">Échelonné 30 % / 70 %</option>
                    <option value="custom">Échelonné personnalisé</option>
                  </select>
                </label>
              )}
              {(editing || mode === "unique") && <label className="block text-[13px] font-medium text-[#475569]">Date prévue<input type="date" required value={plannedDate} onChange={(event) => setPlannedDate(event.target.value)} className={`${field} mt-1`} /></label>}
              {!editing && mode !== "unique" && lines.map((line, index) => (
                <div key={line.key} className="grid grid-cols-1 gap-2 rounded-lg border border-[#E2E8F0] p-3 sm:grid-cols-2">
                  <p className="text-[12px] font-medium text-[#64748B] sm:col-span-2">{mode === "thirty" ? line.label : `Tranche ${index + 1}`}</p>
                  {mode === "custom" && <input value={line.label} onChange={(event) => setLines((current) => current.map((item) => item.key === line.key ? { ...item, label: event.target.value } : item))} placeholder="Libellé de la tranche" className={`${field} sm:col-span-2`} />}
                  <input value={line.amount} onChange={(event) => setLines((current) => current.map((item) => item.key === line.key ? { ...item, amount: event.target.value } : item))} aria-label={`Montant tranche ${index + 1}`} inputMode="decimal" className={field} />
                  <input type="date" required value={line.date} onChange={(event) => setLines((current) => current.map((item) => item.key === line.key ? { ...item, date: event.target.value } : item))} aria-label={`Date tranche ${index + 1}`} className={field} />
                </div>
              ))}
              {!editing && mode === "custom" && lines.length < 4 && <button type="button" onClick={() => setLines((current) => [...current, { key: crypto.randomUUID(), label: "", amount: "0,000", date: plannedDate || today }])} className="text-[13px] font-medium text-[#016AEB]">Ajouter une tranche</button>}
            </div>
            <div className="mt-5 flex flex-wrap gap-2">
              <button className="h-11 rounded-lg bg-[#016AEB] px-4 text-[14px] font-medium text-white">{editing ? "Enregistrer l’échéance" : mode === "unique" ? "Enregistrer l’échéance" : `Enregistrer les ${lines.length} échéances`}</button>
              <button type="button" onClick={() => setOpen(false)} className="h-11 rounded-lg px-4 text-[14px] text-[#64748B]">Annuler</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
