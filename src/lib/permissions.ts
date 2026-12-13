import { canEdit, canView, roleAccess, type AccessMap, type Role } from "./access";

export type { Role } from "./access";

export type Permission =
  | "sales:read"
  | "sales:write"
  | "collections:read"
  | "collections:write"
  | "expenses:read"
  | "expenses:write"
  | "treasury:read"
  | "treasury:write"
  | "clients:read"
  | "clients:write"
  | "settings:read"
  | "settings:write"
  | "users:manage"
  | "audit:read";

const pagePermission: Partial<Record<Permission, { page: "sales" | "collections" | "expenses" | "treasury" | "clients" | "settings"; edit: boolean }>> = {
  "sales:read": { page: "sales", edit: false },
  "sales:write": { page: "sales", edit: true },
  "collections:read": { page: "collections", edit: false },
  "collections:write": { page: "collections", edit: true },
  "expenses:read": { page: "expenses", edit: false },
  "expenses:write": { page: "expenses", edit: true },
  "treasury:read": { page: "treasury", edit: false },
  "treasury:write": { page: "treasury", edit: true },
  "clients:read": { page: "clients", edit: false },
  "clients:write": { page: "clients", edit: true },
  "settings:read": { page: "settings", edit: false },
  "settings:write": { page: "settings", edit: true },
};

export function permissionAllowed(role: Role, access: AccessMap, permission: Permission): boolean {
  if (permission === "users:manage") return role === "ADMIN";
  if (permission === "audit:read") return role === "ADMIN" || role === "FINANCE";
  const rule = pagePermission[permission];
  if (!rule) return false;
  return rule.edit ? canEdit(access, rule.page) : canView(access, rule.page);
}

export function hasPermission(role: Role, permission: Permission): boolean {
  return permissionAllowed(role, roleAccess(role), permission);
}
