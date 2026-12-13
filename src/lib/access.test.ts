import { describe, expect, it } from "vitest";
import { columnState, resolveAccess, roleAccess, setColumn, setEdit, setView } from "./access";

describe("permissions par page", () => {
  it("préremplit les quatre profils sans donner la trésorerie au commercial", () => {
    expect(roleAccess("ADMIN").settings).toEqual({ view: true, edit: true });
    expect(roleAccess("COMMERCIAL").expenses).toEqual({ view: false, edit: false });
    expect(roleAccess("COMMERCIAL").treasury).toEqual({ view: false, edit: false });
    expect(roleAccess("FINANCE").sales).toEqual({ view: true, edit: false });
    expect(roleAccess("FINANCE").settings.view).toBe(false);
    expect(roleAccess("ADMIN").dashboard).toEqual({ view: true, edit: false });
  });

  it("coche Consulter quand Éditer est coché et retire Éditer si Consulter disparaît", () => {
    const commercial = roleAccess("COMMERCIAL");
    const edited = setEdit(commercial, "expenses", true);
    expect(edited.expenses).toEqual({ view: true, edit: true });
    expect(setView(edited, "expenses", false).expenses).toEqual({ view: false, edit: false });
    expect(setEdit(edited, "expenses", false).expenses).toEqual({ view: true, edit: false });
  });

  it("signale un état intermédiaire et protège les permissions d’admin", () => {
    const custom = setView(roleAccess("FINANCE"), "sales", false);
    expect(columnState(custom, "view")).toBe("mixed");
    expect(setColumn(custom, "edit", true).treasury.edit).toBe(true);
    expect(setColumn(custom, "view", false).dashboard.view).toBe(false);
    const stored = { sales: { view: false, edit: false } };
    expect(resolveAccess("ADMIN", stored).sales.edit).toBe(true);
    expect(resolveAccess("COMMERCIAL", stored).sales.view).toBe(false);
    expect(resolveAccess("FINANCE", stored).collections.edit).toBe(false);
  });
});
