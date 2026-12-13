import type { NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { isRole, resolveAccess, type AccessMap, type Role } from "@/lib/access";

export type TenantContext = {
  organizationId: string;
  role: Role;
  userId: string;
  name: string;
  access: AccessMap;
  isSuperAdmin: boolean;
};

async function tenantFromUser(userId: string): Promise<TenantContext | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { organization: { select: { active: true } } },
  });
  if (!user || !user.active || !user.organization.active || !isRole(user.role)) return null;
  return {
    organizationId: user.organizationId,
    role: user.role,
    userId: user.id,
    name: user.name,
    access: resolveAccess(user.role, user.pagePermissions),
    isSuperAdmin: user.isSuperAdmin,
  };
}

export async function getTenantContext(request?: NextRequest) {
  let userId = "";
  if (request) {
    const forwarded = request.headers.get("x-forwarded-proto") ?? "";
    const secureCookie = forwarded.split(",")[0].trim() === "https" || request.nextUrl.protocol === "https:";
    const token = await getToken({ req: request, secret: process.env.AUTH_SECRET, secureCookie });
    if (token?.sub) userId = String(token.sub);
  }
  if (!userId) {
    const session = await auth();
    userId = session?.user?.id ?? "";
  }
  if (!userId) return null;
  return tenantFromUser(userId);
}

export async function getActor(request: NextRequest) {
  const forwarded = request.headers.get("x-forwarded-proto") ?? "";
  const secureCookie = forwarded.split(",")[0].trim() === "https" || request.nextUrl.protocol === "https:";
  const token = await getToken({ req: request, secret: process.env.AUTH_SECRET, secureCookie });
  const userId = token?.sub ? String(token.sub) : (await auth())?.user?.id ?? "";
  if (!userId) return null;
  const user = await prisma.user.findUnique({ where: { id: userId }, include: { organization: { select: { id: true, name: true, active: true } } } });
  if (!user?.active || !isRole(user.role)) return null;
  return user;
}
