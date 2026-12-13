import { describe, expect, it } from "vitest";
import { splitReceipt } from "./echeance-split";
import { applyEcheanceOps, postponeDate } from "./echeance-sync";

describe("répartition des encaissements", () => {
  it("garde un paiement unique", () => {
    expect(splitReceipt({ label: "Situation n°1", amountMillimes: 100_000, plannedDate: "2027-01-15", mode: "unique" })).toEqual([
      { label: "Situation n°1", amountMillimes: 100_000, plannedDate: "2027-01-15" },
    ]);
  });

  it("découpe 30 % puis le solde trente jours plus tard", () => {
    expect(splitReceipt({ label: "Villa", amountMillimes: 100_000, plannedDate: "2027-01-15", mode: "thirty" })).toEqual([
      { label: "Villa — Acompte 30 %", amountMillimes: 30_000, plannedDate: "2027-01-15" },
      { label: "Villa — Solde 70 %", amountMillimes: 70_000, plannedDate: "2027-02-14" },
    ]);
  });

  it("refuse une répartition personnalisée dont la somme diffère", () => {
    expect(() => splitReceipt({
      label: "Pose",
      amountMillimes: 100_000,
      plannedDate: "2027-01-15",
      mode: "custom",
      custom: [
        { amountMillimes: 40_000, plannedDate: "2027-01-15" },
        { amountMillimes: 50_000, plannedDate: "2027-02-15" },
      ],
    })).toThrow("somme");
  });
});

describe("file hors-ligne", () => {
  const base = { id: "a", label: "Acompte", projectId: null, projectName: null, clientId: null, clientName: null, amountMillimes: 1000, plannedDate: "2027-01-15", status: "PLANNED" as const, collectedAt: null };

  it("applique création, report et suppression dans l’ordre", () => {
    const next = applyEcheanceOps([], [
      { type: "create", item: base },
      { type: "update", id: "a", patch: { plannedDate: postponeDate("2027-01-15"), status: "COLLECTED", collectedAt: "2027-01-20" } },
    ]);
    expect(next[0]).toMatchObject({ plannedDate: "2027-02-15", status: "COLLECTED", collectedAt: "2027-01-20" });
    expect(applyEcheanceOps(next, [{ type: "delete", id: "a" }])).toEqual([]);
  });
});
