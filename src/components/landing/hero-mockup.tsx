import { TreasuryChart, formatDt } from "./treasury-chart";

const NAV = ["Tableau de bord", "Ventes", "Recouvrement", "Dépenses", "Trésorerie"];

export function HeroMockup() {
  return (
    <div className="relative mx-auto w-full max-w-[680px]">
      <ArchitecturalSketch />
      <p className="sr-only">
        Illustration de l’application FinBât sur ordinateur et téléphone, avec un solde réel fictif de 42 500 dinars.
      </p>
      <div className="relative px-2 pt-10 sm:px-6 sm:pt-16" aria-hidden="true">
        <div className="rounded-[1.35rem] bg-[#12181d] p-1.5 shadow-[0_30px_60px_-28px_rgba(10,24,32,0.55)] ring-1 ring-black/10 sm:p-2">
          <div className="overflow-hidden rounded-[1rem] bg-[#F6F8F6]">
            <div className="flex h-[250px] sm:h-[330px]">
              <aside className="hidden w-[132px] shrink-0 flex-col bg-[#10242F] px-3 py-4 text-white sm:flex">
                <img src="/brand/finbat.png" alt="" className="h-4 w-auto rounded-sm bg-white px-1" />
                <div className="mt-4 space-y-1 text-[10px] text-white/70">
                  {NAV.map((item) => (
                    <div key={item} className={`rounded-md px-2 py-1.5 ${item === "Trésorerie" ? "bg-white/10 font-medium text-white" : ""}`}>{item}</div>
                  ))}
                </div>
              </aside>
              <div className="flex min-w-0 flex-1 flex-col px-3 py-3 sm:px-4">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-[11px] font-semibold text-[#163042] sm:text-[13px]">Trésorerie</div>
                    <div className="text-[9px] text-[#7B8B84] sm:text-[10px]">Solde réel · exemple fictif</div>
                  </div>
                  <span className="rounded-full bg-[#E8F6EE] px-2 py-0.5 text-[9px] font-medium text-[#0E7A3C]">Données fictives</span>
                </div>
                <div className="mt-2 grid grid-cols-3 gap-1.5 sm:mt-3 sm:gap-2">
                  <Kpi label="Solde réel" value="42 500" />
                  <Kpi label="Encaissements" value="48 200" />
                  <Kpi label="Dépenses" value="45 800" />
                </div>
                <div className="mt-2 min-h-0 flex-1">
                  <TreasuryChart compact id="laptop" />
                </div>
              </div>
            </div>
          </div>
        </div>
        <div className="mx-auto h-2.5 w-[72%] rounded-b-xl bg-gradient-to-b from-[#d5dde3] to-[#b7c2cb]" />
        <div className="mx-auto h-1 w-16 rounded-b-md bg-[#c5ced6]" />

        <div className="absolute -right-1 bottom-6 w-[118px] rounded-[1.35rem] border-[5px] border-[#12181d] bg-white shadow-xl sm:right-2 sm:bottom-8 sm:w-[148px]">
          <div className="px-2.5 pb-3 pt-2">
            <div className="mx-auto mb-2 h-1 w-8 rounded-full bg-[#E5EAE7]" />
            <img src="/brand/finbat.png" alt="" className="h-3 w-auto" />
            <div className="mt-2 text-[8px] text-[#7B8B84]">Solde réel</div>
            <div className="text-[13px] font-semibold tabular-nums text-[#163042] sm:text-[15px]">{formatDt(42500)}</div>
            <div className="mt-2 h-8">
              <TreasuryChart compact id="phone" className="h-10 w-full" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-[#E6EEE8] bg-white px-1.5 py-1.5 sm:px-2">
      <div className="truncate text-[8px] text-[#7B8B84] sm:text-[9px]">{label}</div>
      <div className="mt-0.5 text-[10px] font-semibold tabular-nums text-[#163042] sm:text-[12px]">{value} <span className="font-medium text-[#7B8B84]">DT</span></div>
    </div>
  );
}

function ArchitecturalSketch() {
  return (
    <svg className="pointer-events-none absolute -right-6 -top-6 hidden w-[92%] text-[#C5DDD0] sm:block" viewBox="0 0 720 460" fill="none" aria-hidden="true">
      <path d="M80 300h560M120 300V150h180l70-48 70 48h160v150" stroke="currentColor" strokeWidth="1.4" />
      <path d="M150 300V190h90v110M270 300V168h70v132M430 300V190h80v110M540 300V210h90v90" stroke="currentColor" strokeWidth="1.2" />
      <path d="M168 230h54M168 255h54M288 210h36M288 240h36M448 230h46M448 255h46M558 240h54" stroke="currentColor" strokeWidth="1" />
      <path d="M600 150c18-28 28-28 46 0M612 150c8 16 22 28 22 46" stroke="currentColor" strokeWidth="1.2" />
      <path d="M40 300c30-10 40-50 70-58 18 20 10 48-8 58" stroke="currentColor" strokeWidth="1.2" />
      <path d="M90 250c20-36 48-36 62 0" stroke="currentColor" strokeWidth="1.1" />
    </svg>
  );
}
