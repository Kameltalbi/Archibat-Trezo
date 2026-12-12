import { describe, expect, it } from "vitest";
import { buildSummary, expenseStatusFromAmounts, formatDt, formatDtCompact, formatSignedDt, invoiceStatusFromAmounts, remainingMillimes } from "./finance";

const today = "2026-12-12T00:00:00.000Z";

describe("règles financières communes", () => {
  it("affiche le dinar avec trois décimales", () => {
    expect(formatDt(42358050)).toBe("42\u202f358,050 DT");
  });

  it("masque les décimales nulles et signe les échéances", () => {
    expect(formatDtCompact(-2746000)).toBe("-2\u202f746 DT");
    expect(formatDtCompact(1500500)).toBe("1\u202f500,500 DT");
    expect(formatSignedDt(9000000)).toBe("+9\u202f000 DT");
  });

  it("calcule le chiffre d’affaires en HT et non en TTC", () => {
    const summary = buildSummary({
      today,
      exercise: null,
      sales: [{ saleDate: "2026-11-30", htMillimes: 35595000, ttcMillimes: 42358050 }],
      invoices: [{ issueDate: "2026-11-30", dueDate: "2026-12-24", ttcMillimes: 42358050, receivedMillimes: 7282196, withholdingMillimes: 0 }],
      payments: [{ date: "2026-12-10", amountMillimes: 7282196, status: "VALIDATED", movementId: null }],
      expenses: [],
      accounts: [],
      movements: [],
    });
    expect(summary.salesHtMillimes).toBe(35595000);
    expect(summary.salesHtMillimes).not.toBe(summary.invoicedTtcMillimes);
    expect(summary.invoicedTtcMillimes).toBe(42358050);
    expect(summary.effectiveCollectionsMillimes).toBe(0);
    expect(summary.unreconciledMillimes).toBe(7282196);
    expect(summary.treasuryMillimes).toBeNull();
  });

  it("ne compte un encaissement effectif qu’une fois, lorsqu’un mouvement existe", () => {
    const summary = buildSummary({
      today,
      exercise: null,
      sales: [],
      invoices: [],
      payments: [{ date: today, amountMillimes: 1000000, status: "VALIDATED", movementId: "mov-1" }],
      expenses: [],
      accounts: [{ initialMillimes: 5000000 }],
      movements: [{ date: today, amountMillimes: 1000000, direction: "IN", status: "VALIDATED" }],
    });
    expect(summary.effectiveCollectionsMillimes).toBe(1000000);
    expect(summary.treasuryMillimes).toBe(6000000);
  });

  it("laisse un virement interne neutre pour la trésorerie globale", () => {
    const summary = buildSummary({
      today,
      exercise: null,
      sales: [],
      invoices: [],
      payments: [],
      expenses: [],
      accounts: [{ initialMillimes: 1000000 }],
      movements: [
        { date: today, amountMillimes: 300000, direction: "OUT", status: "VALIDATED" },
        { date: today, amountMillimes: 300000, direction: "IN", status: "VALIDATED" },
        { date: today, amountMillimes: 500000, direction: "INTERNAL", status: "VALIDATED" },
      ],
    });
    expect(summary.treasuryMillimes).toBe(1000000);
  });

  it("laisse un chèque non encaissé hors de la trésorerie et hors du solde réglé", () => {
    expect(invoiceStatusFromAmounts({ ttcMillimes: 1000000, receivedMillimes: 0, withholdingMillimes: 0, dueDate: "2026-12-24", today })).toBe("TO_COLLECT");
    const summary = buildSummary({
      today,
      exercise: null,
      sales: [],
      invoices: [{ issueDate: today, dueDate: "2026-12-24", ttcMillimes: 1000000, receivedMillimes: 0, withholdingMillimes: 0 }],
      payments: [{ date: today, amountMillimes: 400000, status: "PENDING", movementId: null }],
      expenses: [],
      accounts: [{ initialMillimes: 0 }],
      movements: [],
    });
    expect(summary.pendingCollectionsMillimes).toBe(400000);
    expect(summary.effectiveCollectionsMillimes).toBe(0);
    expect(summary.openReceivablesMillimes).toBe(1000000);
    expect(summary.treasuryMillimes).toBe(0);
  });

  it("distingue une créance échue d’un règlement partiel", () => {
    expect(remainingMillimes(1000000, 400000)).toBe(600000);
    expect(invoiceStatusFromAmounts({ ttcMillimes: 1000000, receivedMillimes: 400000, withholdingMillimes: 0, dueDate: "2026-11-30", today })).toBe("PARTIALLY_PAID");
    expect(expenseStatusFromAmounts(1000000, 250000)).toBe("PARTIALLY_PAID");
    expect(expenseStatusFromAmounts(1000000, 1000000)).toBe("PAID");
  });
});
