import { describe, expect, it } from "vitest";
import { accountBalanceAt, balanceAfterById, balanceSeries, buildSchedule, buildTreasuryView, chartWindow, endOfMonth, forecastTotals, openingBlocksMovement, periodBounds } from "./treasury";

const bank = { id: "bank", name: "BIAT", type: "BANK", initialMillimes: 1000000, referenceDate: "2026-01-01", active: true };
const cash = { id: "cash", name: "Caisse", type: "CASH", initialMillimes: 200000, referenceDate: "2026-01-01", active: true };
const today = "2026-12-12T00:00:00.000Z";

describe("trésorerie réelle", () => {
  it("refuse un mouvement antérieur ou égal au solde initial", () => {
    expect(openingBlocksMovement("2026-01-01", "2026-01-01")).toBe(true);
    expect(openingBlocksMovement("2025-12-31", "2026-01-01")).toBe(true);
    expect(openingBlocksMovement("2026-01-02", "2026-01-01")).toBe(false);
  });

  it("laisse un virement interne neutre pour le total et le solde après opération", () => {
    const movements = [
      { id: "out", accountId: "bank", date: "2026-02-01", amountMillimes: 300000, direction: "OUT", status: "VALIDATED", transferGroupId: "pair" },
      { id: "in", accountId: "cash", date: "2026-02-01", amountMillimes: 300000, direction: "IN", status: "VALIDATED", transferGroupId: "pair" },
      { id: "receipt", accountId: "bank", date: "2026-02-10", amountMillimes: 100000, direction: "IN", status: "VALIDATED", transferGroupId: null },
    ];
    const view = buildTreasuryView({ accounts: [bank, cash], movements, start: "2026-02-01", end: "2026-02-28", today });
    expect(view.inflowMillimes).toBe(100000);
    expect(view.outflowMillimes).toBe(0);
    expect(view.netMillimes).toBe(100000);
    expect(view.availableMillimes).toBe(1300000);
    expect(view.rows.map((row) => row.closingMillimes)).toEqual([800000, 500000]);
    expect(view.total).toMatchObject({ openingMillimes: 1200000, inflowMillimes: 100000, outflowMillimes: 0, closingMillimes: 1300000 });
    expect(balanceAfterById(bank, movements).out).toBe(700000);
    expect(balanceAfterById(bank, movements).receipt).toBe(800000);
  });

  it("prend le solde initial comme début lorsqu’aucune période n’est choisie", () => {
    const view = buildTreasuryView({
      accounts: [bank],
      movements: [{ id: "m", accountId: "bank", date: "2026-03-01", amountMillimes: 50000, direction: "OUT", status: "VALIDATED" }],
      today,
    });
    expect(view.rows[0]).toMatchObject({ openingMillimes: 1000000, inflowMillimes: 0, outflowMillimes: 50000, closingMillimes: 950000 });
    expect(view.availableMillimes).toBe(950000);
  });

  it("ignore les mouvements déjà compris dans le solde initial et les comptes inactifs du total", () => {
    const inactive = { ...cash, active: false };
    const movements = [
      { id: "old", accountId: "bank", date: "2026-01-01", amountMillimes: 999000, direction: "IN", status: "VALIDATED" },
      { id: "later", accountId: "cash", date: "2026-04-01", amountMillimes: 10000, direction: "IN", status: "VALIDATED" },
    ];
    expect(accountBalanceAt(bank, movements, today)).toBe(1000000);
    const view = buildTreasuryView({ accounts: [bank, inactive], movements, today });
    expect(view.availableMillimes).toBe(1000000);
    expect(view.rows).toHaveLength(1);
  });

  it("ajoute le solde initial aux entrées si le compte s’ouvre pendant la période", () => {
    const view = buildTreasuryView({
      accounts: [bank],
      movements: [],
      start: "2025-12-01",
      end: "2026-01-31",
      today,
    });
    expect(view.rows[0]).toMatchObject({ openingMillimes: 0, inflowMillimes: 1000000, outflowMillimes: 0, closingMillimes: 1000000 });
  });

  it("aligne le dernier point de la courbe sur le solde du jour, sans passé antérieur au compte", () => {
    const window = chartWindow("30d", today);
    const series = balanceSeries([bank], [
      { id: "m", accountId: "bank", date: "2026-12-10", amountMillimes: 100000, direction: "IN", status: "VALIDATED" },
      { id: "future", accountId: "bank", date: "2026-12-20", amountMillimes: 500000, direction: "OUT", status: "VALIDATED" },
    ], window.start, window.end);
    expect(series[0].stamp).toBeGreaterThanOrEqual(Date.parse("2026-01-01T00:00:00.000Z"));
    expect(series.at(-1)?.millimes).toBe(accountBalanceAt(bank, [
      { id: "m", accountId: "bank", date: "2026-12-10", amountMillimes: 100000, direction: "IN", status: "VALIDATED" },
    ], today));
    expect(series.filter((point) => point.stamp < Date.parse("2026-12-10T00:00:00.000Z")).every((point) => point.millimes === 1000000)).toBe(true);
    expect(series.find((point) => point.stamp === Date.parse("2026-12-10T00:00:00.000Z"))?.millimes).toBe(1100000);
  });

  it("place le mois en cours par défaut et n’anticipe pas une créance échue", () => {
    expect(periodBounds("month", today)).toEqual({ start: "2026-12-01", end: "2026-12-31" });
    const items = buildSchedule({
      today,
      horizonDays: 30,
      invoices: [
        { id: "late", number: "A", dueDate: "2026-12-01", ttcMillimes: 5000000, receivedMillimes: 0, withholdingMillimes: 0, status: "OVERDUE", clientName: "Client A" },
        { id: "soon", number: "B", dueDate: "2026-12-20", ttcMillimes: 9000000, receivedMillimes: 3000000, withholdingMillimes: 0, status: "PARTIALLY_PAID", clientName: "Client B", predictedDate: null, relaunches: [] },
        { id: "promised", number: "C", dueDate: "2026-11-01", ttcMillimes: 2000000, receivedMillimes: 0, withholdingMillimes: 0, status: "PROMISE_TO_PAY", clientName: "Client C", relaunches: [{ promisedDate: "2026-12-18", promiseMillimes: 2000000 }] },
      ],
      expenses: [
        { id: "due", designation: "Fournisseur", beneficiary: "Fournisseur", toPayMillimes: 8000000, paidMillimes: 5000000, commitmentDate: "2026-12-01", status: "PARTIALLY_PAID" },
        { id: "later", designation: "Loyer", toPayMillimes: 1000000, paidMillimes: 0, commitmentDate: "2027-02-01", predictedPaymentDate: "2027-02-01", status: "COMMITTED" },
      ],
    });
    const forecast = forecastTotals(items, -2746000);
    expect(items.find((item) => item.id === "invoice-late")?.countsInForecast).toBe(false);
    expect(items.find((item) => item.id === "invoice-late")?.status).toBe("reprogrammer");
    expect(items.find((item) => item.id === "invoice-soon")).toMatchObject({ amountMillimes: 6000000, countsInForecast: true, status: "partielle" });
    expect(items.find((item) => item.id === "invoice-promised")).toMatchObject({ date: "2026-12-18", countsInForecast: true });
    expect(items.find((item) => item.id === "expense-due")).toMatchObject({ amountMillimes: 3000000, countsInForecast: true });
    expect(items.find((item) => item.id === "expense-later")?.countsInForecast).toBe(false);
    expect(forecast).toMatchObject({ collectMillimes: 8000000, payMillimes: 3000000, estimatedMillimes: 2254000 });
  });

  it("arrête l’estimation à la fin du mois affiché", () => {
    expect(endOfMonth("2026-12-12")).toBe("2026-12-31");
    const monthEnd = endOfMonth(today);
    const horizonDays = Math.round((Date.parse(`${monthEnd}T00:00:00.000Z`) - Date.parse("2026-12-12T00:00:00.000Z")) / 86400000);
    const items = buildSchedule({
      today,
      horizonDays,
      invoices: [
        { id: "dec", number: "D", dueDate: "2026-12-20", ttcMillimes: 2000000, receivedMillimes: 0, withholdingMillimes: 0, status: "ISSUED", clientName: "Y" },
        { id: "jan", number: "J", dueDate: "2027-01-05", ttcMillimes: 1000000, receivedMillimes: 0, withholdingMillimes: 0, status: "ISSUED", clientName: "X" },
      ],
      expenses: [
        { id: "dec-exp", designation: "Décembre", toPayMillimes: 4000000, paidMillimes: 0, commitmentDate: "2026-12-28", status: "COMMITTED" },
        { id: "jan-exp", designation: "Janvier", toPayMillimes: 3000000, paidMillimes: 0, commitmentDate: "2027-01-08", status: "COMMITTED" },
      ],
    });
    expect(items.find((item) => item.id === "invoice-jan")?.countsInForecast).toBe(false);
    expect(items.find((item) => item.id === "expense-jan-exp")?.countsInForecast).toBe(false);
    expect(forecastTotals(items, 1000000)).toMatchObject({ collectMillimes: 2000000, payMillimes: 4000000, estimatedMillimes: -1000000 });
  });
});
