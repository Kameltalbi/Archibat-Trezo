import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { PublicFooter, PublicHeader } from "@/components/landing/public-chrome";

export const metadata: Metadata = {
  title: "Confidentialité — FinBât",
  description: "Comment FinBât traite les demandes de démonstration.",
};

export default function ConfidentialitePage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-white" />}>
      <ConfidentialiteBody />
    </Suspense>
  );
}

async function ConfidentialiteBody() {
  await connection();
  const year = new Date().getFullYear();
  return (
    <div className="trezo-public min-h-screen bg-white text-[#163042]">
      <PublicHeader />
      <main className="mx-auto w-full max-w-[760px] px-5 py-14 sm:px-8">
        <h1 className="text-[36px] font-semibold tracking-tight">Politique de confidentialité</h1>
        <div className="mt-8 space-y-6 text-[15px] leading-7 text-[#3E5248]">
          <section>
            <h2 className="text-[18px] font-semibold text-[#163042]">Demandes de démonstration</h2>
            <p className="mt-2">Le formulaire public enregistre le nom, l’entreprise, la fonction, le téléphone, l’adresse e-mail, le secteur et, le cas échéant, le message. Ces informations servent uniquement à organiser une démonstration. Aucun e-mail automatique n’est envoyé. Aucune donnée financière n’est demandée, et l’adresse IP n’est pas conservée.</p>
          </section>
          <section>
            <h2 className="text-[18px] font-semibold text-[#163042]">Durée et droits</h2>
            <p className="mt-2">Les demandes sont conservées le temps du suivi commercial. Vous pouvez demander l’accès, la rectification ou la suppression en écrivant à <a className="text-[#0E7A3C] underline" href="mailto:contact@archibat.info">contact@archibat.info</a>.</p>
          </section>
          <section>
            <h2 className="text-[18px] font-semibold text-[#163042]">Espace connecté</h2>
            <p className="mt-2">Les données financières saisies par une organisation connectée restent dans son espace. Elles ne sont pas affichées sur cette page publique.</p>
          </section>
        </div>
      </main>
      <PublicFooter year={year} />
    </div>
  );
}
