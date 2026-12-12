import { describe, expect, it } from "vitest";
import { occurrenceDates } from "./recurrence";

const day = (value: Date) => value.toISOString().slice(0, 10);

describe("échéances récurrentes", () => {
  it("génère un mois sur quatre, borné par la date de fin", () => {
    const dates = occurrenceDates({ start: "2026-01-15", end: "2026-04-15", frequency: "MONTHLY", today: "2026-01-15" });
    expect(dates.map(day)).toEqual(["2026-01-15", "2026-02-15", "2026-03-15", "2026-04-15"]);
  });

  it("avance d’une semaine", () => {
    const dates = occurrenceDates({ start: "2026-03-02", end: "2026-03-16", frequency: "WEEKLY", today: "2026-03-02" });
    expect(dates.map(day)).toEqual(["2026-03-02", "2026-03-09", "2026-03-16"]);
  });

  it("sans date de fin, couvre douze mois à partir de l’échéance saisie", () => {
    const dates = occurrenceDates({ start: "2026-12-12", frequency: "MONTHLY", today: "2026-12-12" });
    expect(dates).toHaveLength(13);
    expect(day(dates[0])).toBe("2026-12-12");
    expect(day(dates.at(-1)!)).toBe("2027-12-12");
  });

  it("refuse une fin antérieure au début", () => {
    expect(() => occurrenceDates({ start: "2026-06-01", end: "2026-05-01", frequency: "MONTHLY", today: "2026-06-01" })).toThrow("date de fin");
  });
});
