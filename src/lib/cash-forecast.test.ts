import { describe, expect, it } from "vitest";
import { bankBalanceAt, buildCashForecast, parseDtToMillimes, splitBalanceLine } from "./cash-forecast";

const today = "2026-12-13T00:00:00.000Z";

describe("prévision de trésorerie", () => {
  it("fait rouler le solde de banque avec les ventes et les charges", () => {
    const forecast = buildCashForecast({
      today,
      horizon: 6,
      bankMillimes: 1_000_000,
      invoices: [
        { dueDate: "2026-11-01", ttcMillimes: 400_000, receivedMillimes: 0, withholdingMillimes: 0, status: "OVERDUE" },
        { dueDate: "2027-01-20", ttcMillimes: 250_000, receivedMillimes: 50_000, withholdingMillimes: 0, status: "PARTIALLY_PAID" },
        { dueDate: "2026-12-01", ttcMillimes: 100_000, receivedMillimes: 100_000, withholdingMillimes: 0, status: "PAID" },
      ],
      expenses: [
        { toPayMillimes: 300_000, paidMillimes: 0, commitmentDate: "2026-12-20", status: "COMMITTED", projectId: null },
        { toPayMillimes: 80_000, paidMillimes: 0, commitmentDate: "2027-01-05", status: "PLANNED", projectId: "chantier" },
      ],
    });
    expect(forecast.months).toHaveLength(6);
    expect(forecast.months[0]).toMatchObject({ openingMillimes: 1_000_000, salesMillimes: 400_000, chargesMillimes: 300_000, closingMillimes: 1_100_000 });
    expect(forecast.months[1]).toMatchObject({ openingMillimes: 1_100_000, salesMillimes: 200_000, projectMillimes: 80_000, closingMillimes: 1_220_000 });
    expect(forecast.healthy).toBe(true);
    expect(forecast.deficitName).toBeNull();
  });

  it("signale le premier mois dont le solde finit négatif", () => {
    const forecast = buildCashForecast({
      today,
      horizon: 6,
      bankMillimes: 100_000,
      invoices: [],
      expenses: [{ toPayMillimes: 250_000, paidMillimes: 0, commitmentDate: "2027-02-01", status: "COMMITTED", projectId: "chantier" }],
    });
    expect(forecast.healthy).toBe(false);
    expect(forecast.deficitName).toBe("février");
    expect(forecast.months[2].closingMillimes).toBe(-150_000);
  });

  it("ajoute une charge fixe récurrente tant qu’elle n’est pas déjà saisie", () => {
    const forecast = buildCashForecast({
      today,
      horizon: 6,
      bankMillimes: 0,
      invoices: [],
      expenses: [{ toPayMillimes: 90_000, paidMillimes: 90_000, commitmentDate: "2026-12-05", status: "PAID", recurringExpenseId: "loyer" }],
      series: [{ id: "loyer", frequency: "MONTHLY", startDate: "2026-12-05", amountMillimes: 90_000, active: true }],
    });
    expect(forecast.months[0].fixedMillimes).toBe(0);
    expect(forecast.months[1].fixedMillimes).toBe(90_000);
    expect(forecast.months[1].chargesMillimes).toBe(90_000);
  });

  it("lit un montant en dinars avec trois décimales", () => {
    expect(parseDtToMillimes("1 250,500")).toBe(1_250_500);
    expect(parseDtToMillimes("-192")).toBe(-192_000);
    expect(parseDtToMillimes("12,5 DT")).toBe(12_500);
    expect(parseDtToMillimes("abc")).toBeNull();
  });

  it("relie la courbe verte et la courbe rouge au passage sous zéro", () => {
    const line = splitBalanceLine([10, -5, -2, 4]);
    expect(line.map((point) => point.positive)).toEqual([10, null, -2, 4]);
    expect(line.map((point) => point.negative)).toEqual([10, -5, -2, null]);
    expect(splitBalanceLine([10, 20]).every((point) => point.negative === null)).toBe(true);
    expect(splitBalanceLine([-1, -2]).every((point) => point.positive === null)).toBe(true);
  });

  it("ajoute une échéance prévue au mois de sa date et ignore une échéance encaissée", () => {
    const forecast = buildCashForecast({
      today,
      horizon: 6,
      bankMillimes: 0,
      invoices: [],
      expenses: [],
      receipts: [
        { plannedDate: "2027-01-15", amountMillimes: 300_000, status: "PLANNED" },
        { plannedDate: "2026-11-01", amountMillimes: 50_000, status: "PLANNED" },
        { plannedDate: "2027-01-20", amountMillimes: 80_000, status: "COLLECTED" },
      ],
    });
    expect(forecast.months[0].salesMillimes).toBe(50_000);
    expect(forecast.months[1].salesMillimes).toBe(300_000);
  });

  it("additionne les comptes bancaires actifs après leur solde initial", () => {
    const balance = bankBalanceAt([
      { id: "biat", name: "BIAT", type: "BANK", active: true, initialMillimes: -192_000, referenceDate: "2026-12-12" },
      { id: "caisse", name: "Caisse", type: "CASH", active: true, initialMillimes: 500_000, referenceDate: "2026-01-01" },
    ], [
      { id: "m", accountId: "biat", date: "2026-12-13", amountMillimes: 50_000, direction: "IN", status: "VALIDATED" },
    ], today);
    expect(balance).toBe(-142_000);
  });
});
