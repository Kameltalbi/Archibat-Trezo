import { describe, expect, it } from "vitest";
import { parseDemoRequest } from "./demo-request";

const now = 1_700_000_000_000;

const valid = {
  fullName: "Amel Ben Salah",
  company: "Bâtiment El Medina",
  jobTitle: "Gérante",
  phone: "+216 98 000 000",
  email: "Amel@ElMedina.tn",
  sector: "construction",
  message: "Souhait de voir le suivi des créances.",
  consent: true,
  openedAt: now - 20_000,
  website: "",
};

describe("parseDemoRequest", () => {
  it("accepte une demande complète", () => {
    const result = parseDemoRequest(valid, now);
    expect(result.status).toBe("ok");
    if (result.status !== "ok") return;
    expect(result.value.email).toBe("amel@elmedina.tn");
  });

  it("écarte un envoi automatique sans erreur visible", () => {
    expect(parseDemoRequest({ ...valid, website: "https://spam.test" }, now).status).toBe("spam");
  });

  it("refuse un envoi trop rapide, un secteur inconnu et un téléphone trop court", () => {
    expect(parseDemoRequest({ ...valid, openedAt: now - 200 }, now).status).toBe("invalid");
    expect(parseDemoRequest({ ...valid, sector: "banque" }, now).status).toBe("invalid");
    expect(parseDemoRequest({ ...valid, phone: "12" }, now).status).toBe("invalid");
  });
});
