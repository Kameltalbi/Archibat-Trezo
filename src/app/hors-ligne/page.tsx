import Link from "next/link";

export default function HorsLignePage() {
  return (
    <main className="fixed inset-0 z-50 grid place-items-center bg-[#F4F6F9] px-4">
      <section className="w-full max-w-[420px] rounded-md border border-[#E2E8F0] bg-white p-7">
        <h1 className="text-[24px] font-semibold text-[#1E293B]">Vous êtes hors connexion</h1>
        <p className="mt-3 text-[14px] leading-6 text-[#64748B]">Archibat Treso ne synchronise aucune donnée financière hors connexion pour le moment.</p>
        <Link href="/tableau-de-bord" className="mt-5 inline-flex h-10 items-center rounded-md bg-[#059669] px-4 text-[13px] font-medium text-white">Réessayer</Link>
      </section>
    </main>
  );
}
