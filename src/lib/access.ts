export const COMPANY_ROLES = ["ADMIN", "FINANCE", "COMMERCIAL"] as const;
export type Role = (typeof COMPANY_ROLES)[number];

export const PAGES = [
  { id: "dashboard", label: "Tableau de bord", editable: false },
  { id: "sales", label: "Ventes", editable: true },
  { id: "collections", label: "Recouvrement", editable: true },
  { id: "expenses", label: "Dépenses", editable: true },
  { id: "treasury", label: "Trésorerie", editable: true },
  { id: "clients", label: "Clients", editable: true },
  { id: "settings", label: "Paramètres", editable: true },
] as const;

export type PageId = (typeof PAGES)[number]["id"];
export type PageAccess = { view: boolean; edit: boolean };
export type AccessMap = Record<PageId, PageAccess>;
export type CheckState = "on" | "off" | "mixed";

const empty = (): AccessMap => ({
  dashboard: { view: false, edit: false },
  sales: { view: false, edit: false },
  collections: { view: false, edit: false },
  expenses: { view: false, edit: false },
  treasury: { view: false, edit: false },
  clients: { view: false, edit: false },
  settings: { view: false, edit: false },
});

function fill(partial: Partial<Record<PageId, PageAccess>>): AccessMap {
  const access = empty();
  for (const page of PAGES) {
    const value = partial[page.id];
    if (!value) continue;
    access[page.id] = normalizeCell(page.id, value.view, value.edit);
  }
  return access;
}

function normalizeCell(page: PageId, view: boolean, edit: boolean): PageAccess {
  const editable = PAGES.find((item) => item.id === page)?.editable ?? false;
  const nextEdit = editable && edit;
  return { view: view || nextEdit, edit: nextEdit };
}

export function roleAccess(role: Role): AccessMap {
  if (role === "ADMIN") {
    return fill({
      dashboard: { view: true, edit: false },
      sales: { view: true, edit: true },
      collections: { view: true, edit: true },
      expenses: { view: true, edit: true },
      treasury: { view: true, edit: true },
      clients: { view: true, edit: true },
      settings: { view: true, edit: true },
    });
  }
  if (role === "COMMERCIAL") {
    return fill({
      dashboard: { view: true, edit: false },
      sales: { view: true, edit: true },
      collections: { view: true, edit: true },
      clients: { view: true, edit: true },
    });
  }
  return fill({
    dashboard: { view: true, edit: false },
    sales: { view: true, edit: false },
    collections: { view: true, edit: true },
    expenses: { view: true, edit: true },
    treasury: { view: true, edit: true },
    clients: { view: true, edit: false },
  });
}

export function isRole(value: unknown): value is Role {
  return value === "ADMIN" || value === "FINANCE" || value === "COMMERCIAL";
}

export function resolveAccess(role: Role, stored: unknown): AccessMap {
  if (role === "ADMIN") return roleAccess("ADMIN");
  if (!stored || typeof stored !== "object") return roleAccess(role);
  const source = stored as Partial<Record<PageId, { view?: boolean; edit?: boolean }>>;
  const access = empty();
  for (const page of PAGES) {
    const value = source[page.id];
    if (!value || typeof value !== "object") continue;
    access[page.id] = normalizeCell(page.id, Boolean(value.view), Boolean(value.edit));
  }
  return access;
}

export function canView(access: AccessMap, page: PageId) {
  return access[page].view;
}

export function canEdit(access: AccessMap, page: PageId) {
  return access[page].edit;
}

export function setView(access: AccessMap, page: PageId, checked: boolean): AccessMap {
  const next = structuredClone(access);
  next[page] = normalizeCell(page, checked, checked ? next[page].edit : false);
  return next;
}

export function setEdit(access: AccessMap, page: PageId, checked: boolean): AccessMap {
  const next = structuredClone(access);
  next[page] = normalizeCell(page, checked ? true : next[page].view, checked);
  return next;
}

export function columnState(access: AccessMap, column: "view" | "edit"): CheckState {
  const pages = PAGES.filter((page) => column === "view" || page.editable);
  const checked = pages.filter((page) => access[page.id][column]).length;
  if (checked === 0) return "off";
  if (checked === pages.length) return "on";
  return "mixed";
}

export function setColumn(access: AccessMap, column: "view" | "edit", checked: boolean): AccessMap {
  return PAGES.reduce((next, page) => {
    if (column === "view") return setView(next, page.id, checked);
    if (!page.editable) return next;
    return setEdit(next, page.id, checked);
  }, access);
}

export function firstAllowedPath(access: AccessMap) {
  const paths: Record<PageId, string> = {
    dashboard: "/tableau-de-bord",
    sales: "/ventes",
    collections: "/recouvrement",
    expenses: "/depenses",
    treasury: "/tresorerie",
    clients: "/clients",
    settings: "/parametres",
  };
  const page = PAGES.find((item) => access[item.id].view);
  return page ? paths[page.id] : "/acces-refuse";
}

export function pageFromPath(pathname: string): PageId | null {
  if (pathname.startsWith("/tableau-de-bord")) return "dashboard";
  if (pathname.startsWith("/ventes")) return "sales";
  if (pathname.startsWith("/recouvrement")) return "collections";
  if (pathname.startsWith("/depenses")) return "expenses";
  if (pathname.startsWith("/tresorerie")) return "treasury";
  if (pathname.startsWith("/clients")) return "clients";
  if (pathname.startsWith("/parametres")) return "settings";
  return null;
}

export const ROLE_LABELS: Record<Role, string> = {
  ADMIN: "Admin",
  COMMERCIAL: "Responsable commercial",
  FINANCE: "Responsable finance",
};
