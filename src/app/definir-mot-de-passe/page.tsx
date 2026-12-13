"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";

function PasswordForm() {
  const token = useSearchParams().get("token") ?? "";
  const [message, setMessage] = useState("");
  const [done, setDone] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password") ?? "");
    const confirm = String(form.get("confirm") ?? "");
    if (password.length < 8) { setMessage("Le mot de passe doit contenir au moins 8 caractères."); return; }
    if (password !== confirm) { setMessage("Les deux mots de passe ne correspondent pas."); return; }
    const response = await fetch("/api/mot-de-passe", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, password }) });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) { setMessage(result.error || "Lien invalide."); return; }
    setDone(true);
  }

  return (
    <main className="grid min-h-screen place-items-center bg-[#F4F6F9] px-4">
      <form onSubmit={submit} className="w-full max-w-md rounded-md border border-[#E2E8F0] bg-white p-6">
        <h1 className="text-[20px] font-semibold text-[#1E293B]">Définir le mot de passe</h1>
        <p className="mt-2 text-[13px] text-[#64748B]">Ce lien est personnel et expire après 48 heures.</p>
        {done ? <p className="mt-5 text-[14px] text-[#1E293B]">Mot de passe enregistré. <Link href="/connexion" className="text-[#059669]">Se connecter</Link></p> : (
          <div className="mt-5 space-y-3">
            <input name="password" type="password" required minLength={8} autoComplete="new-password" placeholder="Nouveau mot de passe" className="h-10 w-full rounded-md border border-[#E2E8F0] px-3 text-[14px]" />
            <input name="confirm" type="password" required minLength={8} autoComplete="new-password" placeholder="Confirmation" className="h-10 w-full rounded-md border border-[#E2E8F0] px-3 text-[14px]" />
            {message && <p className="text-[13px] text-[#B91C1C]">{message}</p>}
            <button className="h-10 w-full rounded-md bg-[#059669] text-[14px] font-medium text-white">Enregistrer</button>
          </div>
        )}
      </form>
    </main>
  );
}

export default function DefinirMotDePassePage() {
  return <Suspense fallback={<main className="grid min-h-screen place-items-center text-[13px] text-[#64748B]">Chargement…</main>}><PasswordForm /></Suspense>;
}
