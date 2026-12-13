import { describe, expect, it } from "vitest";
import { buildCoverage, coverageColor, coverageRate, formatCoverageRate } from "./coverage";

const today = "2026-12-13T00:00:00.000Z";

describe("taux de couverture", () => {
  it("affiche N/A, 0 % ou un tiret selon les flux du mois", () => {
    expect(coverageRate(0, 0)).toBe("empty");
    expect(coverageRate(5000, 0)).toBe("na");
    expect(coverageRate(0, 4000)).toBe(0);
    expect(coverageRate(14000, 16000)).toBe(87.5);
    expect(formatCoverageRate(87.5)).toBe("87,5 %");
    expect(formatCoverageRate("na")).toBe("N/A");
    expect(formatCoverageRate("empty")).toBe("—");
  });

  it("colore les barres selon les seuils", () => {
    expect(coverageColor(120)).toBe("#047857");
    expect(coverageColor(100)).toBe("#34D399");
    expect(coverageColor(85)).toBe("#F97316");
    expect(coverageColor(84.9)).toBe("#DC2626");
  });

  it("calcule le réalisé sur les mouvements validés et le taux annuel sur les totaux", () => {
    const report = buildCoverage({
      today,
      exercise: { name: "2026", startDate: "2026-01-01", endDate: "2026-12-31" },
      movements: [
        { id: "in", accountId: "bank", date: "2026-03-10", amountMillimes: 14000000, direction: "IN", status: "VALIDATED", designation: "Encaissement" },
        { id: "out", accountId: "bank", date: "2026-03-12", amountMillimes: 16000000, direction: "OUT", status: "VALIDATED", designation: "Dépense" },
        { id: "copy", accountId: "bank", date: "2026-03-12", amountMillimes: 16000000, direction: "OUT", status: "VALIDATED", designation: "Dépense" },
        { id: "pending", accountId: "bank", date: "2026-03-15", amountMillimes: 5000000, direction: "IN", status: "PENDING", designation: "Chèque" },
        { id: "cancelled", accountId: "bank", date: "2026-03-16", amountMillimes: 5000000, direction: "OUT", status: "CANCELLED", designation: "Annulé" },
        { id: "transfer-out", accountId: "bank", date: "2026-03-18", amountMillimes: 1000000, direction: "OUT", status: "VALIDATED", designation: "Virement", transferGroupId: "pair" },
        { id: "transfer-in", accountId: "cash", date: "2026-03-18", amountMillimes: 1000000, direction: "IN", status: "VALIDATED", designation: "Virement", transferGroupId: "pair" },
        { id: "future", accountId: "bank", date: "2026-12-20", amountMillimes: 1000000, direction: "IN", status: "VALIDATED", designation: "Acompte" },
      ],
      invoices: [],
      expenses: [],
      series: [],
    });
    const march = report.months[2];
    expect(march.realized.inflowMillimes).toBe(14000000);
    expect(march.realized.outflowMillimes).toBe(16000000);
    expect(march.realized.rate).toBe(87.5);
    expect(march.realized.balanceMillimes).toBe(-2000000);
    expect(march.realized.shortfallMillimes).toBe(2000000);
    expect(report.realized.deficitMonths).toBe(1);
    expect(report.realized.annualRate).toBe(coverageRate(15000000, 16000000));
    expect(report.months[11].future).toBe(false);
    expect(report.months[11].current).toBe(true);
  });

  it("ne compte pas un mois futur vide comme déficitaire en réalisé et évite le double compte prévisionnel", () => {
    const report = buildCoverage({
      today,
      exercise: null,
      movements: [
        { id: "paid", accountId: "bank", date: "2026-12-05", amountMillimes: 3000000, direction: "OUT", status: "VALIDATED", designation: "Loyer payé" },
      ],
      invoices: [
        { id: "due", number: "F-1", dueDate: "2026-12-20", ttcMillimes: 5000000, receivedMillimes: 0, withholdingMillimes: 0, status: "TO_COLLECT", clientName: "Client" },
        { id: "settled", number: "F-2", dueDate: "2026-12-22", ttcMillimes: 2000000, receivedMillimes: 2000000, withholdingMillimes: 0, status: "PAID" },
      ],
      expenses: [
        { id: "rent", designation: "Loyer", toPayMillimes: 4000000, paidMillimes: 3000000, commitmentDate: "2026-12-05", status: "PARTIALLY_PAID", recurringExpenseId: "series" },
        { id: "future-bill", designation: "Honoraire", toPayMillimes: 1000000, paidMillimes: 0, commitmentDate: "2027-01-15", status: "PLANNED" },
      ],
      series: [
        { id: "series", expenseTemplate: "Loyer", frequency: "MONTHLY", startDate: "2026-12-05", endDate: "2027-02-05", amountMillimes: 4000000, active: true },
      ],
    });
    const december = report.months[11];
    expect(december.realized.rate).toBe(0);
    expect(december.forecast.inflowMillimes).toBe(5000000);
    expect(december.forecast.outflowMillimes).toBe(4000000);
    expect(december.forecast.basis).toBe("mixte");
    expect(report.realized.deficitMonths).toBe(1);
    const january = report.months.find((month) => month.key === "2027-01");
    expect(january).toBeUndefined();
    const calendarJanuary = report.months[0];
    expect(calendarJanuary.future || calendarJanuary.closed).toBe(true);
    expect(calendarJanuary.realized.rate).toBe("empty");
    expect(report.realized.deficitMonths).toBe(1);
  });
});
