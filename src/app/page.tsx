import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { LandingPage } from "@/components/landing/landing-page";

const title = "FinBât — Pilotage de trésorerie pour le bâtiment";
const description = "Centralisez vos encaissements, vos dépenses et vos règlements. FinBât aide les entreprises du bâtiment à suivre leur situation financière. Demandez une démonstration.";

export const metadata: Metadata = {
  title,
  description,
  keywords: ["trésorerie", "bâtiment", "construction", "encaissements", "dépenses", "créances", "FinBât"],
  openGraph: {
    title,
    description,
    locale: "fr_TN",
    type: "website",
    siteName: "FinBât",
  },
  twitter: { card: "summary_large_image", title, description },
};

const softwareSchema = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "FinBât",
  applicationCategory: "BusinessApplication",
  operatingSystem: "Web",
  inLanguage: "fr",
  description,
  publisher: {
    "@type": "Organization",
    name: "Archibat",
    url: "https://archibat.info",
    email: "contact@archibat.info",
    address: {
      "@type": "PostalAddress",
      streetAddress: "Espace Tunis, immeuble H, bureau B3-1",
      addressLocality: "Montplaisir",
      postalCode: "1073",
      addressCountry: "TN",
    },
  },
};

export default function Home() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-white" />}>
      <HomeGate />
    </Suspense>
  );
}

async function HomeGate() {
  await connection();
  const session = await auth();
  if (session?.user) redirect("/tableau-de-bord");
  const year = new Date().getFullYear();

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(softwareSchema) }} />
      <LandingPage year={year} />
    </>
  );
}
