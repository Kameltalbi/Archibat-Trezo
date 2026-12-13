"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Download, Share, X } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function PwaInstall() {
  const pathname = usePathname();
  const [promptEvent, setPromptEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIosHelp, setShowIosHelp] = useState(false);
  const [isIos] = useState(() => typeof navigator !== "undefined" && /iphone|ipad|ipod/i.test(navigator.userAgent));
  const [isStandalone] = useState(() => typeof window !== "undefined" && (window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true));

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      void navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).catch(() => undefined);
    }


    const handlePrompt = (event: Event) => {
      event.preventDefault();
      setPromptEvent(event as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", handlePrompt);
    return () => window.removeEventListener("beforeinstallprompt", handlePrompt);
  }, []);

  if (isStandalone || pathname === "/" || pathname === "/mentions-legales" || pathname === "/confidentialite") return null;

  async function install() {
    if (!promptEvent) return;
    await promptEvent.prompt();
    await promptEvent.userChoice;
    setPromptEvent(null);
  }

  if (!promptEvent && !isIos) return null;

  return (
    <>
      <button
        type="button"
        onClick={isIos ? () => setShowIosHelp(true) : install}
        className="fixed bottom-[calc(12px+env(safe-area-inset-bottom))] right-[calc(12px+env(safe-area-inset-right))] z-[45] flex h-10 items-center gap-2 rounded-md border border-[#E2E8F0] bg-white px-3 text-[12px] font-medium text-[#1E293B] shadow-sm"
      >
        <Download size={15} />
        Installer l’application
      </button>

      {showIosHelp && (
        <div className="fixed inset-0 z-[60] flex items-end bg-slate-950/30 p-4 sm:items-center sm:justify-center" role="dialog" aria-modal="true" aria-label="Installation sur iOS">
          <div className="w-full max-w-[420px] rounded-md border border-[#E2E8F0] bg-white p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-[16px] font-semibold text-[#1E293B]">Installer sur iOS</h2>
              <button type="button" onClick={() => setShowIosHelp(false)} className="flex h-9 w-9 items-center justify-center rounded-md text-[#64748B]" aria-label="Fermer"><X size={18} /></button>
            </div>
            <ol className="mt-4 space-y-3 text-[13px] text-[#64748B]">
              <li>1. Ouvrez cette page dans Safari.</li>
              <li className="flex items-center gap-2">2. Appuyez sur <Share size={16} /> Partager.</li>
              <li>3. Sélectionnez « Sur l’écran d’accueil ».</li>
            </ol>
          </div>
        </div>
      )}
    </>
  );
}
