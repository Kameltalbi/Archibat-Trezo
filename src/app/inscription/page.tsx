"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";

export default function InscriptionPage() {
  const [name, setName] = useState("");
  const [organizationName, setOrganizationName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    if (password !== confirmation) {
      setError("Les deux mots de passe ne correspondent pas.");
      return;
    }
    setLoading(true);
    const response = await fetch("/api/inscription", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, organizationName, email, password, website: "" }),
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      setError(payload?.error || "L’inscription n’a pas abouti.");
      setLoading(false);
      return;
    }
    const result = await signIn("credentials", { email, password, redirect: false, callbackUrl: "/tableau-de-bord" });
    if (result?.error) {
      router.push("/connexion");
      return;
    }
    router.push("/tableau-de-bord");
  }

  return (
    <main className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-[#F4F6F9] py-8">
      <form onSubmit={submit} className="mx-4 w-[calc(100%-2rem)] max-w-[420px] rounded-md border border-[#E2E8F0] bg-white p-5 sm:p-7">
        <div className="mb-6">
          <img src="/brand/finbat.png" alt="FinBât" className="h-11 w-auto" />
          <div className="mt-1 text-[13px] text-[#64748B]">Créer l’espace de votre entreprise</div>
        </div>
        <label className="block text-[13px] font-medium text-[#1E293B]">Nom
          <input value={name} onChange={(event) => setName(event.target.value)} required autoComplete="name" className="mt-2 h-10 w-full rounded-md border border-[#E2E8F0] px-3 text-[14px] outline-none focus:border-[#10B981]" />
        </label>
        <label className="mt-4 block text-[13px] font-medium text-[#1E293B]">Entreprise
          <input value={organizationName} onChange={(event) => setOrganizationName(event.target.value)} required autoComplete="organization" className="mt-2 h-10 w-full rounded-md border border-[#E2E8F0] px-3 text-[14px] outline-none focus:border-[#10B981]" />
        </label>
        <label className="mt-4 block text-[13px] font-medium text-[#1E293B]">Email
          <input value={email} onChange={(event) => setEmail(event.target.value)} type="email" required autoComplete="email" className="mt-2 h-10 w-full rounded-md border border-[#E2E8F0] px-3 text-[14px] outline-none focus:border-[#10B981]" />
        </label>
        <label className="mt-4 block text-[13px] font-medium text-[#1E293B]">Mot de passe
          <input value={password} onChange={(event) => setPassword(event.target.value)} type="password" required minLength={8} autoComplete="new-password" className="mt-2 h-10 w-full rounded-md border border-[#E2E8F0] px-3 text-[14px] outline-none focus:border-[#10B981]" />
        </label>
        <label className="mt-4 block text-[13px] font-medium text-[#1E293B]">Confirmation
          <input value={confirmation} onChange={(event) => setConfirmation(event.target.value)} type="password" required minLength={8} autoComplete="new-password" className="mt-2 h-10 w-full rounded-md border border-[#E2E8F0] px-3 text-[14px] outline-none focus:border-[#10B981]" />
        </label>
        {error && <p className="mt-3 text-[13px] text-[#DC3545]">{error}</p>}
        <button disabled={loading} className="mt-5 h-10 w-full rounded-md bg-[#059669] text-[14px] font-semibold text-white disabled:opacity-60">{loading ? "Création..." : "Créer mon espace"}</button>
        <Link href="/connexion" className="mt-4 flex h-10 items-center justify-center text-[13px] font-medium text-[#64748B] hover:text-[#059669]">J’ai déjà un compte</Link>
      </form>
    </main>
  );
}
