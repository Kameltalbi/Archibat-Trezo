"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { CardLine, FilterSheet, MobileCardList, RecordCard, SearchRow, primaryButtonClass, saveListScroll, useQueryMemory, useRestoreScroll, useSessionValue } from "@/components/responsive";
import { canView } from "@/lib/access";
import { useAccess, useCan } from "@/lib/use-access";
import { Section, StatusBadge } from "@/components/ui";
import { formatDt, remainingMillimes } from "@/lib/finance";

type Client = { id: string; name: string; taxId?: string | null; email?: string | null; phone?: string | null; active: boolean };
type Invoice = { client?: { name: string } | null; ttcMillimes: number; receivedMillimes: number; withholdingMillimes: number; status: string };

export default function ClientsPage() {
  const canWrite = useCan("clients:write");
  const gate = useAccess();
  const showReceivables = gate.ready && canView(gate.access, "collections");
  const [clients, setClients] = useState<Client[]>([]);
  const [openByName, setOpenByName] = useState<Record<string, number>>({});
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [query, setQuery] = useQueryMemory("finbat-query:clients");
  const [statusFilter, setStatusFilter] = useSessionValue("finbat-filter:clients");
  useRestoreScroll("clients");

  useEffect(() => {
    void fetch("/api/v1/clients").then((response) => response.ok ? response.json() : []).then(setClients);
  }, []);

  useEffect(() => {
    if (!showReceivables) return;
    void fetch("/api/v1/invoices?vue=liste").then((response) => response.ok ? response.json() : []).then((invoices: Invoice[]) => {
      const totals: Record<string, number> = {};
      for (const invoice of invoices) {
        if (invoice.status === "PAID" || !invoice.client?.name) continue;
        const remaining = remainingMillimes(invoice.ttcMillimes, invoice.receivedMillimes, invoice.withholdingMillimes);
        if (remaining <= 0) continue;
        totals[invoice.client.name] = (totals[invoice.client.name] ?? 0) + remaining;
      }
      setOpenByName(totals);
    });
  }, [showReceivables]);

  const selected = clients.filter((client) => statusFilter === "inactif" ? !client.active : statusFilter === "actif" ? client.active : true);
  const needle = query.trim().toLowerCase();
  const visible = needle ? selected.filter((client) => `${client.name} ${client.phone ?? ""} ${client.email ?? ""}`.toLowerCase().includes(needle)) : selected;

  return (
    <>
      <PageHeader mobile="none" title="Clients" description="Référentiel des clients de l’organisation" action={canWrite ? <Link href="/clients/nouveau" className="flex h-9 items-center gap-2 rounded-md bg-[#059669] px-3 text-[13px] font-medium text-white"><Plus size={16} /> Nouveau client</Link> : undefined} />
      {canWrite ? <div className="mb-3 lg:hidden"><Link href="/clients/nouveau" className={primaryButtonClass}><Plus size={16} /> Nouveau client</Link></div> : null}
      <SearchRow value={query} onChange={setQuery} placeholder="Client ou téléphone" activeFilters={statusFilter ? 1 : 0} onFilter={() => setFiltersOpen(true)} />
      <FilterSheet open={filtersOpen} onClose={() => setFiltersOpen(false)} onReset={() => { setStatusFilter(""); setQuery(""); setFiltersOpen(false); }}>
        <label className="block text-[13px] font-medium text-[#64748B]">Statut
          <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="mt-1 h-11 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-[15px]">
            <option value="">Tous les clients</option>
            <option value="actif">Actifs</option>
            <option value="inactif">Inactifs</option>
          </select>
        </label>
      </FilterSheet>
      <MobileCardList title="Clients" empty={visible.length === 0 ? <p className="py-8 text-center text-[13px] text-[#64748B]">Aucun client enregistré</p> : null}>
        {visible.map((client) => (
          <RecordCard
            key={client.id}
            href={`/clients/${client.id}`}
            onNavigate={() => saveListScroll("clients")}
            title={client.name}
            badge={<StatusBadge label={client.active ? "Actif" : "Inactif"} tone={client.active ? "green" : "slate"} />}
            extra={client.phone ? <a href={`tel:${client.phone}`} className="inline-flex text-[13px] font-medium text-[#059669]">{client.phone}</a> : undefined}
          >
            {client.email ? <CardLine>{client.email}</CardLine> : null}
            {showReceivables ? <CardLine emphasize>Créances ouvertes {formatDt(openByName[client.name] ?? 0)}</CardLine> : null}
          </RecordCard>
        ))}
      </MobileCardList>
      <Section title="Liste des clients" className="hidden lg:block">
        <div className="grid min-w-[760px] grid-cols-12 border-b border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3 text-[12px] font-medium text-[#64748B]">
          <div className="col-span-4">Nom</div><div className="col-span-2">Matricule fiscal</div><div className="col-span-3">Email</div><div className="col-span-2">Téléphone</div><div className="col-span-1">Statut</div>
        </div>
        {clients.length === 0 ? <div className="flex h-44 items-center justify-center text-[13px] text-[#64748B]">Aucun client enregistré</div> : clients.map((client) => (
          <Link key={client.id} href={`/clients/${client.id}`} className="grid min-w-[760px] grid-cols-12 border-b border-[#E2E8F0] px-5 py-3 text-[13px] text-[#1E293B] hover:bg-[#F8FAFC]">
            <div className="col-span-4 font-medium">{client.name}</div>
            <div className="col-span-2">{client.taxId || "—"}</div>
            <div className="col-span-3 break-all">{client.email || "—"}</div>
            <div className="col-span-2">{client.phone || "—"}</div>
            <div className="col-span-1">{client.active ? "Actif" : "Inactif"}</div>
          </Link>
        ))}
      </Section>
    </>
  );
}
