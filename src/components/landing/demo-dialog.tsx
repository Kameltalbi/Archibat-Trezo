"use client";

import { FormEvent, useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { DEMO_SECTORS } from "@/lib/demo-request";

type Props = {
  open: boolean;
  onClose: () => void;
};

const inputClass = "mt-1.5 h-11 w-full rounded-lg border border-[#E1EAE4] bg-white px-3 text-[14px] text-[#163042] outline-none focus:border-[#149447] focus:ring-2 focus:ring-[#149447]/20";

export function DemoDialog({ open, onClose }: Props) {
  if (!open) return null;
  return <DemoForm onClose={onClose} />;
}

function DemoForm({ onClose }: { onClose: () => void }) {
  const titleId = useId();
  const firstField = useRef<HTMLInputElement>(null);
  const openedAt = useRef(0);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [pending, setPending] = useState(false);
  const [website, setWebsite] = useState("");

  useEffect(() => {
    openedAt.current = Date.now();
    const previous = document.activeElement as HTMLElement | null;
    const timer = window.setTimeout(() => firstField.current?.focus(), 30);
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      previous?.focus();
    };
  }, [onClose]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const payload = {
      fullName: String(form.get("fullName") ?? ""),
      company: String(form.get("company") ?? ""),
      jobTitle: String(form.get("jobTitle") ?? ""),
      phone: String(form.get("phone") ?? ""),
      email: String(form.get("email") ?? ""),
      sector: String(form.get("sector") ?? ""),
      message: String(form.get("message") ?? ""),
      consent: form.get("consent") === "on",
      openedAt: openedAt.current,
      website,
    };
    try {
      const response = await fetch("/api/demo-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(typeof body.error === "string" ? body.error : "Impossible d’enregistrer la demande.");
        setPending(false);
        return;
      }
      setDone(true);
    } catch {
      setError("La connexion a échoué. Réessayez dans un instant.");
    }
    setPending(false);
  }

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-[#071525]/55 p-3 sm:items-center" role="presentation" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="max-h-[92dvh] w-full max-w-[560px] overflow-y-auto rounded-2xl bg-white shadow-2xl"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#E7EEE9] px-5 py-4 sm:px-6">
          <div>
            <h2 id={titleId} className="text-[20px] font-semibold text-[#163042]">Demander une démonstration</h2>
            <p className="mt-1 text-[13px] text-[#5E7068]">Un conseiller Archibat vous recontacte. Aucun message automatique n’est envoyé.</p>
          </div>
          <button type="button" onClick={onClose} className="flex h-10 w-10 items-center justify-center rounded-full text-[#5E7068] hover:bg-[#F4F7F5]" aria-label="Fermer">
            <X size={18} />
          </button>
        </div>

        {done ? (
          <div className="px-5 py-8 sm:px-6" role="status">
            <p className="text-[16px] font-semibold text-[#163042]">Votre demande est enregistrée.</p>
            <p className="mt-2 text-[14px] leading-6 text-[#5E7068]">Nous la conservons de façon sécurisée. Un conseiller Archibat vous contactera pour organiser la démonstration.</p>
            <button type="button" onClick={onClose} className="mt-6 h-11 rounded-full bg-[#149447] px-5 text-[14px] font-semibold text-white">Fermer</button>
          </div>
        ) : (
          <form onSubmit={submit} className="grid gap-3 px-5 py-5 sm:grid-cols-2 sm:px-6" noValidate>
            <label className="text-[13px] font-medium text-[#163042] sm:col-span-2">Nom et prénom
              <input ref={firstField} name="fullName" autoComplete="name" required className={inputClass} />
            </label>
            <label className="text-[13px] font-medium text-[#163042]">Entreprise
              <input name="company" autoComplete="organization" required className={inputClass} />
            </label>
            <label className="text-[13px] font-medium text-[#163042]">Fonction
              <input name="jobTitle" autoComplete="organization-title" required className={inputClass} />
            </label>
            <label className="text-[13px] font-medium text-[#163042]">Téléphone
              <input name="phone" autoComplete="tel" inputMode="tel" required className={inputClass} />
            </label>
            <label className="text-[13px] font-medium text-[#163042]">E-mail professionnel
              <input name="email" type="email" autoComplete="email" required className={inputClass} />
            </label>
            <label className="text-[13px] font-medium text-[#163042] sm:col-span-2">Secteur d’activité
              <select name="sector" required defaultValue="" className={inputClass}>
                <option value="" disabled>Choisir un secteur</option>
                {DEMO_SECTORS.map((sector) => <option key={sector.id} value={sector.id}>{sector.label}</option>)}
              </select>
            </label>
            <label className="text-[13px] font-medium text-[#163042] sm:col-span-2">Message <span className="font-normal text-[#7B8B84]">(facultatif)</span>
              <textarea name="message" rows={3} className={`${inputClass} h-auto py-2`} />
            </label>
            <label className="flex items-start gap-2 text-[13px] leading-5 text-[#3E5248] sm:col-span-2">
              <input name="consent" type="checkbox" required className="mt-1 h-4 w-4 accent-[#149447]" />
              <span>J’accepte que Archibat enregistre ces informations pour répondre à ma demande, conformément à la <Link href="/confidentialite" className="font-medium text-[#0E7A3C] underline">politique de confidentialité</Link>.</span>
            </label>
            <div className="hidden" aria-hidden="true">
              <label>Site web<input tabIndex={-1} autoComplete="off" value={website} onChange={(event) => setWebsite(event.target.value)} /></label>
            </div>
            {error && <p className="text-[13px] text-[#B42318] sm:col-span-2" role="alert">{error}</p>}
            <div className="sm:col-span-2">
              <button disabled={pending} className="h-11 rounded-full bg-[#149447] px-5 text-[14px] font-semibold text-white hover:bg-[#0F7A3A] disabled:opacity-60">
                {pending ? "Envoi..." : "Envoyer la demande"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
