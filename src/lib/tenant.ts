import type { NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";
import { auth } from "@/auth";

export async function getTenantContext(request?: NextRequest) {
  if (request) {
    const token = await getToken({ req: request, secret: process.env.AUTH_SECRET });
    if (token?.organizationId && token?.sub) {
      return {
        organizationId: String(token.organizationId),
        role: String(token.role ?? "COMMERCIAL"),
        userId: String(token.sub),
      };
    }
  }

  const session = await auth();
  const organizationId = (session?.user as { organizationId?: string } | undefined)?.organizationId;
  const userId = session?.user?.id;

  if (!session?.user || !organizationId || !userId) return null;

  return {
    organizationId,
    role: (session.user as { role?: string }).role ?? "COMMERCIAL",
    userId,
  };
}
