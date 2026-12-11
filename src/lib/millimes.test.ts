import { describe, expect, it } from "vitest";
import { formatMillimes, remainingInvoiceMillimes, subtractMillimes } from "./millimes";
import { hasPermission } from "./permissions";

describe("millimes financiers", () => {
  it("conserve trois décimales", () => {
    expect(formatMillimes(1250125)).toBe("1250.125 DT");
  });

  it("calcule un règlement partiel sans rendre la facture soldée", () => {
    expect(remainingInvoiceMillimes(1000000, 400000)).toBe(600000);
  });

  it("distingue retenue et encaissement bancaire", () => {
    expect(remainingInvoiceMillimes(1000000, 700000, 100000)).toBe(200000);
  });

  it("ne modifie pas la valeur lors d'une soustraction normale", () => {
    expect(subtractMillimes(1000000, 400000)).toBe(600000);
  });
});

describe("permissions", () => {
  it("autorise l'administrateur sur les soldes bancaires", () => {
    expect(hasPermission("ADMIN", "treasury:read")).toBe(true);
  });

  it("ne donne pas accès à la trésorerie au commercial", () => {
    expect(hasPermission("COMMERCIAL", "treasury:read")).toBe(false);
  });
});
