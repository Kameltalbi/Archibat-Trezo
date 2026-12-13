"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";

type Company = { id: string; name: string; active: boolean; subscriptionPlan: string; subscriptionStatus: string; users: { name: string; email: string; active: boolean }[] };

export default function PlateformePage() {
  const [state, setState] = useState<{ ready: boolean; isSuperAdmin: boolean; needsInit: boolean; organizations: Company[] }>({ ready: false, isSuperAdmin: false, needsInit: false, organizations: [] });
  const [message, setMessage] = useState("");

  async function reload() {
    const response = await fetch("/api/platform");
    if (response.status === 401) { window.location.href = "/connexion"; return; }
    const data = await response.json();
    setState({ ready: true, isSuperAdmin: Boolean(data.isSuperAdmin), needsInit: Boolean(data.needsInit), organizations: data.organizations ?? [] });
  }
  useEffect(() => { void reload(); }, []);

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
        <div className="mb-6 flex items-center justify-between">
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
          <div className="overflow-hidden rounded-md border border-[#E2E8F0] bg-white">
            {state.organizations.map((company) => (
              <div key={company.id} className="grid gap-3 border-b border-[#E2E8F0] px-4 py-4 md:grid-cols-[1.2fr_.8fr_auto] md:items-center">
                <div>
                  <div className="font-medium">{company.name}</div>
                  <div className="text-[13px] text-[#64748B]">{company.users.map((user) => user.email).join(", ") || "Aucun admin"}</div>
                </div>
                <div className="text-[13px]">{company.subscriptionPlan} · {company.subscriptionStatus} · {company.active ? "Active" : "Suspendue"}</div>
                <button type="button" onClick={() => void update(company.id, { action: "active", active: !company.active })} className="h-9 rounded-md border border-[#E2E8F0] px-3 text-[13px]">{company.active ? "Suspendre" : "Activer"}</button>
              </div>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
