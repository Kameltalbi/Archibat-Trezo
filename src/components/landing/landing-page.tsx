"use client";

import Image from "next/image";
import { Suspense, useCallback, useState } from "react";
import { useSearchParams } from "next/navigation";
import { BadgeDollarSign, HardHat, ReceiptText, Wallet } from "lucide-react";
import { DemoControl, PublicFooter, PublicHeader } from "./public-chrome";
import { DemoDialog } from "./demo-dialog";
import { HeroMockup } from "./hero-mockup";
import { TreasuryChart, formatDt } from "./treasury-chart";

const ADVANTAGES = [
  { icon: Wallet, title: "Suivez vos encaissements.", text: "Enregistrez les règlements clients et retrouvez les montants déjà encaissés." },
  { icon: ReceiptText, title: "Maîtrisez vos dépenses.", text: "Saisissez vos engagements et distinguez le montant payé du reste à décaisser." },
  { icon: BadgeDollarSign, title: "Optimisez votre recouvrement.", text: "Visualisez les créances ouvertes, les échéances échues et l’historique des relances." },
];

const FEATURES = [
  "Suivi des ventes.",
  "Encaissements et règlements.",
  "Gestion des dépenses.",
  "Soldes bancaires et caisse.",
  "Suivi des créances et impayés.",
  "Suivi des activités et projets.",
];

const AUDIENCE = [
  "Entreprises de construction",
  "Industriels et fabricants",
  "Distributeurs de matériaux",
  "Architectes",
  "Bureaux d’études",
];

const FAQ = [
  { q: "À qui s’adresse FinBât ?", a: "Aux entreprises de construction, aux industriels, aux distributeurs de matériaux, aux architectes et aux bureaux d’études qui veulent suivre leurs ventes, leurs dépenses, leurs créances et leur trésorerie." },
  { q: "Faut-il des connaissances en comptabilité ?", a: "Non. Vous enregistrez vos ventes, vos factures, vos règlements et vos dépenses. Le solde disponible est calculé à partir de vos comptes et de vos mouvements validés." },
  { q: "Quelle est la différence entre la trésorerie et la rentabilité ?", a: "La rentabilité mesure le résultat de l’activité. La trésorerie mesure l’argent disponible en banque et en caisse. FinBât suit cette disponibilité, ainsi que les créances et les dépenses." },
  { q: "Puis-je importer mes données ?", a: "Oui pour les clients et les activités, depuis un fichier CSV ou Excel. L’import des factures SoftFacture n’est pas encore disponible." },
  { q: "Puis-je suivre les factures impayées ?", a: "Oui. L’écran Recouvrement affiche les créances ouvertes, les échéances échues, les règlements et les relances." },
  { q: "Puis-je consulter l’application sur mon téléphone ?", a: "Oui. Les écrans s’adaptent au smartphone, et l’application peut être installée sur l’écran d’accueil." },
  { q: "Comment bénéficier d’une démonstration ?", a: "Remplissez le formulaire. La demande est enregistrée et un conseiller Archibat vous recontacte. Aucun e-mail automatique n’est envoyé." },
  { q: "Comment obtenir un accès ?", a: "Créez l’espace de votre entreprise depuis la page d’inscription. Un conseiller Archibat peut aussi vous accompagner après une demande de démonstration." },
];

export function LandingPage({ year }: { year: number }) {
  return (
    <Suspense fallback={<div className="trezo-public min-h-screen bg-white" />}>
      <LandingContent year={year} />
    </Suspense>
  );
}

function LandingContent({ year }: { year: number }) {
  const params = useSearchParams();
  const [open, setOpen] = useState(params.get("demo") === "1");
  const close = useCallback(() => {
    setOpen(false);
    if (window.location.search.includes("demo=1")) {
      window.history.replaceState(null, "", "/");
    }
  }, []);

  return (
    <div className="trezo-public min-h-screen bg-white text-[#163042]">
      <a href="#contenu" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[90] focus:rounded-md focus:bg-white focus:px-3 focus:py-2">Aller au contenu</a>
      <PublicHeader onDemo={() => setOpen(true)} />
      <main id="contenu">
        <section className="relative overflow-hidden">
          <div className="mx-auto grid w-full max-w-[1180px] items-center gap-10 px-5 py-14 sm:px-8 lg:grid-cols-[1.05fr_0.95fr] lg:py-20">
            <div>
              <p className="text-[12px] font-semibold tracking-[0.16em] text-[#149447]">UNE SOLUTION ARCHIBAT</p>
              <h1 className="mt-4 max-w-[14ch] text-[40px] font-semibold leading-[1.05] tracking-tight sm:text-[56px]">
                <span className="block text-[#10283A]">Maîtrisez votre trésorerie.</span>
                <span className="mt-1 block text-[#149447]">Pilotez votre activité.</span>
              </h1>
              <p className="mt-5 max-w-[46ch] text-[17px] leading-7 text-[#4E6158]">
                Centralisez vos encaissements, vos dépenses et vos règlements pour garder une vision claire de votre situation financière.
              </p>
              <DemoControl onDemo={() => setOpen(true)} className="mt-8 inline-flex h-12 items-center rounded-full bg-[#149447] px-6 text-[15px] font-semibold text-white hover:bg-[#0F7A3A]">
                Demander une démonstration
              </DemoControl>
            </div>
            <HeroMockup />
          </div>
        </section>

        <section id="avantages" className="scroll-mt-24 border-t border-[#E7EEE9] bg-white">
          <div className="mx-auto w-full max-w-[1180px] px-5 py-16 sm:px-8 lg:py-20">
            <h2 className="text-center text-[30px] font-semibold tracking-tight text-[#10283A] sm:text-[36px]">Gardez le contrôle de votre activité financière.</h2>
            <div className="mt-12 grid gap-8 md:grid-cols-3">
              {ADVANTAGES.map((item) => {
                const Icon = item.icon;
                return (
                  <div key={item.title} className="text-center md:text-left">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#E8F6EE] text-[#149447] md:mx-0">
                      <Icon size={22} strokeWidth={1.8} />
                    </div>
                    <h3 className="mt-4 text-[18px] font-semibold">{item.title}</h3>
                    <p className="mt-2 text-[15px] leading-6 text-[#5E7068]">{item.text}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        <section id="fonctionnalites" className="scroll-mt-24 bg-[#F3FAF6]">
          <div className="mx-auto grid w-full max-w-[1180px] items-center gap-10 px-5 py-16 sm:px-8 lg:grid-cols-2 lg:py-20">
            <div className="rounded-2xl border border-[#E1EFE6] bg-white p-4 shadow-[0_16px_40px_-28px_rgba(16,40,32,0.45)] sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[16px] font-semibold text-[#163042]">Évolution du solde réel</p>
                <span className="rounded-full bg-[#E8F6EE] px-2.5 py-1 text-[12px] font-medium text-[#0E7A3C]">Données fictives</span>
              </div>
              <p className="mt-1 text-[13px] text-[#7B8B84]">Exemple d’une année de mouvements enregistrés. Dernier solde : {formatDt(42500)}.</p>
              <div className="mt-4">
                <TreasuryChart />
              </div>
            </div>
            <div>
              <h2 className="text-[32px] font-semibold leading-tight tracking-tight text-[#10283A] sm:text-[40px]">Votre trésorerie en un coup d’œil.</h2>
              <ul className="mt-6 space-y-3">
                {FEATURES.map((feature) => (
                  <li key={feature} className="flex items-start gap-3 text-[16px]">
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#149447] text-[13px] text-white" aria-hidden="true">✓</span>
                    {feature}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <section className="bg-white">
          <div className="mx-auto grid w-full max-w-[1180px] items-center gap-8 px-5 py-16 sm:px-8 lg:grid-cols-2 lg:py-20">
            <Image
              src="/landing/chantier.jpg"
              alt="Un architecte et un responsable de chantier examinent des plans devant un bâtiment en construction."
              width={1600}
              height={900}
              className="h-full max-h-[420px] w-full rounded-2xl object-cover"
            />
            <div>
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#E8F6EE] text-[#149447]">
                <HardHat size={20} />
              </div>
              <h2 className="mt-4 text-[32px] font-semibold leading-tight tracking-tight text-[#10283A] sm:text-[40px]">Pensé pour les professionnels du bâtiment.</h2>
              <p className="mt-4 text-[16px] leading-7 text-[#4E6158]">
                FinBât aide les entreprises de construction, les industriels, les distributeurs, les architectes et les bureaux d’études à suivre leurs ventes, leurs règlements, leurs dépenses et le solde de leurs comptes.
              </p>
              <ul className="mt-5 flex flex-wrap gap-2">
                {AUDIENCE.map((item) => (
                  <li key={item} className="rounded-full border border-[#E1EAE4] bg-[#F7FBF8] px-3 py-1.5 text-[13px] text-[#24503A]">{item}</li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <section id="faq" className="scroll-mt-24 border-t border-[#E7EEE9] bg-[#F7F8F7]">
          <div className="mx-auto w-full max-w-[800px] px-5 py-16 sm:px-8 lg:py-20">
            <h2 className="text-center text-[32px] font-semibold tracking-tight text-[#10283A]">Questions fréquentes</h2>
            <div className="mt-8 divide-y divide-[#E1EAE4] rounded-2xl border border-[#E1EAE4] bg-white">
              {FAQ.map((item) => (
                <details key={item.q} className="group px-5 py-1">
                  <summary className="cursor-pointer list-none py-4 text-[16px] font-semibold text-[#163042] outline-none marker:content-none [&::-webkit-details-marker]:hidden focus-visible:text-[#0E7A3C]">
                    <span className="flex items-center justify-between gap-4">
                      {item.q}
                      <span className="text-[20px] font-normal text-[#149447] group-open:hidden" aria-hidden="true">+</span>
                      <span className="hidden text-[20px] font-normal text-[#149447] group-open:inline" aria-hidden="true">–</span>
                    </span>
                  </summary>
                  <p className="pb-4 text-[15px] leading-6 text-[#5E7068]">{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="bg-[#07182C] text-white">
          <div className="mx-auto w-full max-w-[1180px] px-5 py-16 text-center sm:px-8 lg:py-20">
            <h2 className="text-[34px] font-semibold tracking-tight sm:text-[44px]">Découvrez FinBât</h2>
            <p className="mx-auto mt-3 max-w-[46ch] text-[16px] leading-7 text-white/75">Voyez comment suivre vos encaissements, vos dépenses et vos créances dans une même application.</p>
            <DemoControl onDemo={() => setOpen(true)} className="mt-8 inline-flex h-12 items-center rounded-full bg-[#149447] px-6 text-[15px] font-semibold text-white hover:bg-[#18a854]">
              Demander une démonstration
            </DemoControl>
          </div>
        </section>
      </main>
      <PublicFooter year={year} />
      <DemoDialog open={open} onClose={close} />
    </div>
  );
}
