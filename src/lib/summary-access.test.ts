import { describe, expect, it } from "vitest";
import { roleAccess } from "./access";
import { visibleSummary, type PublicSummary } from "./summary-access";

const full: PublicSummary = {
  exerciseName: "2026",
  objectiveMillimes: 1000,
  salesHtMillimes: 2000,
  salesMonthHtMillimes: 300,
  realizationRate: 2,
  invoicedTtcMillimes: 4000,
  effectiveCollectionsMillimes: 500,
  pendingCollectionsMillimes: 50,
  unreconciledMillimes: 700,
  openReceivablesMillimes: 800,
  overdueMillimes: 900,
  expensesEngagedMillimes: 1100,
  expensesPaidMillimes: 1200,
  treasuryMillimes: -2938,
  accountsConfigured: true,
  exerciseStart: "2026-01-01",
  exerciseEnd: "2026-12-31",
};

describe("résumé visible", () => {
  it("retire les montants des pages que le commercial ne consulte pas", () => {
    const visible = visibleSummary(full, roleAccess("COMMERCIAL"));
    expect(visible.salesHtMillimes).toBe(2000);
    expect(visible.openReceivablesMillimes).toBe(800);
    expect(visible.expensesEngagedMillimes).toBe(0);
    expect(visible.expensesPaidMillimes).toBe(0);
    expect(visible.treasuryMillimes).toBeNull();
    expect(visible.accountsConfigured).toBe(false);
    expect(visible.unreconciledMillimes).toBe(0);
  });

  it("laisse la vente en consultation seule pour la finance et masque son objectif d’édition des paramètres", () => {
    const visible = visibleSummary(full, roleAccess("FINANCE"));
    expect(visible.salesHtMillimes).toBe(2000);
    expect(visible.treasuryMillimes).toBe(-2938);
    expect(visible.expensesPaidMillimes).toBe(1200);
  });
});
