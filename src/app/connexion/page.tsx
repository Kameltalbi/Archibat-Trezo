"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";

export default function ConnexionPage() {
  const [email, setEmail] = useState("kameltalbi.tn@gmail.com");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  async function submit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError("");
    const result = await signIn("credentials", { email, password, redirect: false, callbackUrl: "/tableau-de-bord" });
    if (result?.error) setError("Email ou mot de passe incorrect.");
    else router.push("/tableau-de-bord");
    setLoading(false);
  }

  return (
    <main className="fixed inset-0 z-50 grid place-items-center bg-[#F4F6F9]">
      <form onSubmit={submit} className="mx-4 w-[calc(100%-2rem)] max-w-[380px] border border-[#E2E8F0] bg-white p-5 sm:p-7 rounded-md">
        <div className="mb-6">
          <img src="/brand/finbat.png" alt="FinBât" className="h-11 w-auto" />
          <div className="mt-1 text-[13px] text-[#64748B]">Connexion à l’organisation</div>
        </div>
        <label className="block text-[13px] font-medium text-[#1E293B]">Email
          <input value={email} onChange={(event) => setEmail(event.target.value)} type="email" required className="mt-2 h-10 w-full rounded-md border border-[#E2E8F0] px-3 text-[14px] outline-none focus:border-[#10B981]" />
        </label>
        <label className="mt-4 block text-[13px] font-medium text-[#1E293B]">Mot de passe
          <input value={password} onChange={(event) => setPassword(event.target.value)} type="password" required className="mt-2 h-10 w-full rounded-md border border-[#E2E8F0] px-3 text-[14px] outline-none focus:border-[#10B981]" />
        </label>
        {error && <p className="mt-3 text-[13px] text-[#DC3545]">{error}</p>}
        <button disabled={loading} className="mt-5 h-10 w-full rounded-md bg-[#059669] text-[14px] font-semibold text-white disabled:opacity-60">{loading ? "Connexion..." : "Se connecter"}</button>
        <Link href="/inscription" className="mt-4 flex h-10 items-center justify-center text-[13px] font-medium text-[#059669]">Créer un compte</Link>
        <Link href="/" className="flex h-8 items-center justify-center text-[13px] font-medium text-[#64748B] hover:text-[#059669]">Retour à l’accueil</Link>
      </form>
    </main>
  );
}
