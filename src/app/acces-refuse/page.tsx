import Link from "next/link";

export default function AccesRefusePage() {
  return (
    <main className="grid min-h-screen place-items-center bg-[#F4F6F9] px-4">
      <div className="max-w-md rounded-md border border-[#E2E8F0] bg-white p-6 text-center">
        <h1 className="text-[20px] font-semibold text-[#1E293B]">Accès non autorisé</h1>
        <p className="mt-3 text-[14px] text-[#475569]">Aucune page ne vous est ouverte. Contactez l’administrateur de votre entreprise.</p>
        <Link href="/connexion" className="mt-5 inline-flex h-10 items-center rounded-md bg-[#059669] px-4 text-[13px] font-medium text-white">Retour à la connexion</Link>
      </div>
    </main>
  );
}
