import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { PublicFooter, PublicHeader } from "@/components/landing/public-chrome";

export const metadata: Metadata = {
  title: "Mentions légales — FinBât",
  description: "Éditeur, contact et hébergement du site FinBât.",
};

export default function MentionsLegalesPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-white" />}>
      <MentionsBody />
    </Suspense>
  );
}

async function MentionsBody() {
  await connection();
  const year = new Date().getFullYear();
  return (
    <div className="trezo-public min-h-screen bg-white text-[#163042]">
      <PublicHeader />
      <main className="mx-auto w-full max-w-[760px] px-5 py-14 sm:px-8">
        <h1 className="text-[36px] font-semibold tracking-tight">Mentions légales</h1>
        <div className="mt-8 space-y-6 text-[15px] leading-7 text-[#3E5248]">
          <section>
            <h2 className="text-[18px] font-semibold text-[#163042]">Éditeur</h2>
            <p className="mt-2">FinBât est une solution présentée par Archibat. Le site officiel d’Archibat est <a className="text-[#0E7A3C] underline" href="https://archibat.info">archibat.info</a>.</p>
          </section>
          <section>
            <h2 className="text-[18px] font-semibold text-[#163042]">Contact</h2>
            <p className="mt-2">Espace Tunis, immeuble H, bureau B3-1, Montplaisir, Tunis 1073.</p>
            <p>E-mail : <a className="text-[#0E7A3C] underline" href="mailto:contact@archibat.info">contact@archibat.info</a></p>
            <p>Téléphone : <a className="text-[#0E7A3C] underline" href="tel:+21626042962">+216 26 042 962</a></p>
          </section>
          <section>
            <h2 className="text-[18px] font-semibold text-[#163042]">Hébergement</h2>
            <p className="mt-2">L’application est hébergée sur une infrastructure professionnelle. Les données de démonstration commerciale sont conservées séparément des données financières des organisations.</p>
          </section>
        </div>
      </main>
      <PublicFooter year={year} />
    </div>
  );
}
