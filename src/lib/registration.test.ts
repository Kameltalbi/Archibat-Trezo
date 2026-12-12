import { describe, expect, it } from "vitest";
import { organizationSlug, parseRegistration } from "./registration";

const valid = {
  name: "Amel Ben Salah",
  email: "Amel@ElMedina.tn",
  password: "motdepasse",
  organizationName: "Bâtiment El Medina",
  website: "",
};

describe("inscription", () => {
  it("accepte un compte et met l’e-mail en minuscules", () => {
    const result = parseRegistration(valid);
    expect(result.status).toBe("ok");
    if (result.status !== "ok") return;
    expect(result.value.email).toBe("amel@elmedina.tn");
  });

  it("écarte un envoi automatique et un mot de passe trop court", () => {
    expect(parseRegistration({ ...valid, website: "https://spam.test" }).status).toBe("spam");
    const result = parseRegistration({ ...valid, password: "court" });
    expect(result.status).toBe("invalid");
  });

  it("fabrique un identifiant d’organisation lisible", () => {
    expect(organizationSlug("Bâtiment El Medina")).toBe("batiment-el-medina");
    expect(organizationSlug("***")).toBe("organisation");
  });
});
