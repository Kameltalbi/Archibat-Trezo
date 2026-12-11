export type Role = "ADMIN" | "FINANCE" | "COMMERCIAL";

export type Permission =
  | "sales:read"
  | "sales:write"
  | "collections:read"
  | "collections:write"
  | "expenses:read"
  | "expenses:write"
  | "treasury:read"
  | "treasury:write"
  | "users:manage"
  | "audit:read";

const permissions: Record<Role, readonly Permission[]> = {
  ADMIN: [
    "sales:read", "sales:write", "collections:read", "collections:write",
    "expenses:read", "expenses:write", "treasury:read", "treasury:write",
    "users:manage", "audit:read",
  ],
  FINANCE: [
    "sales:read", "collections:read", "collections:write", "expenses:read",
    "expenses:write", "treasury:read", "treasury:write", "audit:read",
  ],
  COMMERCIAL: ["sales:read", "sales:write", "collections:read", "collections:write"],
};

export function hasPermission(role: Role, permission: Permission): boolean {
  return permissions[role].includes(permission);
}
