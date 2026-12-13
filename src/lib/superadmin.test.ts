import { afterEach, describe, expect, it } from "vitest";
import { canInitializeSuperadmin } from "./superadmin";

const original = process.env.FINBAT_SUPERADMIN_EMAIL;

afterEach(() => {
  if (original === undefined) delete process.env.FINBAT_SUPERADMIN_EMAIL;
  else process.env.FINBAT_SUPERADMIN_EMAIL = original;
});

describe("premier superadmin", () => {
  it("n’autorise que l’adresse désignée par la variable d’environnement", () => {
    process.env.FINBAT_SUPERADMIN_EMAIL = "kameltalbi.tn@gmail.com";
    expect(canInitializeSuperadmin("Kameltalbi.tn@gmail.com")).toBe(true);
    expect(canInitializeSuperadmin("autre.admin@client.tn")).toBe(false);
    expect(canInitializeSuperadmin("direction@archibat.local")).toBe(false);
  });

  it("refuse tout le monde si la variable est absente", () => {
    delete process.env.FINBAT_SUPERADMIN_EMAIL;
    expect(canInitializeSuperadmin("kameltalbi.tn@gmail.com")).toBe(false);
  });
});
