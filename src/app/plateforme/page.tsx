"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";

type Company = { id: string; name: string; active: boolean; subscriptionPlan: string; subscriptionStatus: string; users: { name: string; email: string; active: boolean }[] };

export default function PlateformePage() {
  const router = useRouter();
  const [state, setState] = useState<{ ready: boolean; isSuperAdmin: boolean; needsInit: boolean; organizations: Company[] }>({ ready: false, isSuperAdmin: false, needsInit: false, organizations: [] });
  const [message, setMessage] = useState("");

  async function reload() {
    const response = await fetch("/api/platform");
    if (response.status === 401) { router.replace("/connexion"); return; }
    const data = await response.json();
    setState({ ready: true, isSuperAdmin: Boolean(data.isSuperAdmin), needsInit: Boolean(data.needsInit), organizations: data.organizations ?? [] });
  }
  useEffect(() => {
    let cancelled = false;
    void fetch("/api/platform").then(async (response) => {
      if (response.status === 401) { router.replace("/connexion"); return; }
      const data = await response.json();
      if (!cancelled) setState({ ready: true, isSuperAdmin: Boolean(data.isSuperAdmin), needsInit: Boolean(data.needsInit), organizations: data.organizations ?? [] });
    });
    return () => { cancelled = true; };
  }, [router]);

  async function init(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const password = String(new FormData(event.currentTarget).get("password") ?? "");
    const response = await fetch("/api/platform", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "init", password }) });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) { setMessage(result.error || "Initialisation impossible."); return; }
    setMessage("Espace plateforme activé pour ce compte.");
    await reload();
  }

  async function update(organizationId: string, body: Record<string, unknown>) {
    const response = await fetch("/api/platform", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ organizationId, ...body }) });
    if (!response.ok) { setMessage("Modification impossible."); return; }
    setMessage("Entreprise mise à jour.");
    await reload();
  }

  if (!state.ready) return <main className="grid min-h-screen place-items-center text-[13px] text-[#64748B]">Chargement…</main>;

  return (
    <main className="min-h-screen bg-[#F4F6F9] px-4 py-8">
      <div className="mx-auto max-w-4xl">
        <div className="mb-4 flex h-14 items-center lg:hidden">
          <Link href="/tableau-de-bord" aria-label="Retour à l’entreprise" className="flex h-11 w-11 items-center justify-center text-[#142C3E]"><ArrowLeft size={18} /></Link>
          <h1 className="min-w-0 flex-1 text-center text-[16px] font-semibold text-[#142C3E]">Espace plateforme</h1>
          <span className="w-11" />
        </div>
        <div className="mb-6 hidden items-center justify-between lg:flex">
          <h1 className="text-[24px] font-semibold text-[#142C3E]">Espace plateforme</h1>
          <Link href="/tableau-de-bord" className="text-[13px] text-[#059669]">Retour à l’entreprise</Link>
        </div>
        {message && <p className="mb-4 rounded-md border border-[#E2E8F0] bg-white px-4 py-3 text-[13px]">{message}</p>}
        {state.needsInit && (
          <form onSubmit={init} className="max-w-md rounded-md border border-[#E2E8F0] bg-white p-5">
            <h2 className="text-[16px] font-semibold">Premier superadmin</h2>
            <p className="mt-2 text-[13px] text-[#64748B]">Confirmez votre mot de passe pour ouvrir l’espace plateforme sur ce compte. Aucun accès automatique n’est accordé.</p>
            <input name="password" type="password" required autoComplete="current-password" className="mt-4 h-10 w-full rounded-md border border-[#E2E8F0] px-3" />
            <button className="mt-3 h-10 rounded-md bg-[#059669] px-4 text-[13px] font-medium text-white">Activer</button>
          </form>
        )}
        {!state.needsInit && !state.isSuperAdmin && <p className="rounded-md border border-[#E2E8F0] bg-white p-5 text-[14px]">Cet espace est réservé au superadmin.</p>}
        {state.isSuperAdmin && (
          <div className="space-y-2.5 lg:space-y-0 lg:overflow-hidden lg:rounded-md lg:border lg:border-[#E2E8F0] lg:bg-white">
            {state.organizations.map((company) => (
              <article key={company.id} className="rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-3 lg:grid lg:grid-cols-[1.2fr_.8fr_auto] lg:items-center lg:gap-3 lg:rounded-none lg:border-0 lg:border-b lg:px-4 lg:py-4">
                <div className="min-w-0">
                  <div className="break-words font-semibold">{company.name}</div>
                  <div className="mt-1 break-words text-[13px] text-[#64748B]">{company.users.map((user) => user.email).join(", ") || "Aucun admin"}</div>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-[13px] lg:mt-0">
                  <span>{company.subscriptionPlan}</span>
                  <span className="rounded-full bg-[#EFF6FF] px-2 py-0.5 text-[11px] font-medium text-[#1D4ED8]">{company.subscriptionStatus}</span>
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${company.active ? "bg-[#E8F7F1] text-[#047857]" : "bg-[#F1F5F9] text-[#475569]"}`}>{company.active ? "Active" : "Suspendue"}</span>
                </div>
                <button type="button" onClick={() => void update(company.id, { action: "active", active: !company.active })} className="mt-3 h-11 w-full rounded-lg border border-[#E2E8F0] px-3 text-[13px] lg:mt-0 lg:h-9 lg:w-auto">{company.active ? "Suspendre" : "Activer"}</button>
              </article>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
