import { createHash, randomBytes } from "node:crypto";
import { prisma } from "./prisma";

const HOURS = 48;

export function hashAccessToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function issueAccessToken(userId: string, purpose: "setup" | "reset") {
  const token = randomBytes(32).toString("base64url");
  await prisma.accessToken.deleteMany({ where: { userId, purpose, usedAt: null } });
  await prisma.accessToken.create({
    data: {
      userId,
      purpose,
      tokenHash: hashAccessToken(token),
      expiresAt: new Date(Date.now() + HOURS * 60 * 60 * 1000),
    },
  });
  return token;
}

export async function revokeAccessTokens(userId: string, purpose?: "setup" | "reset") {
  const result = await prisma.accessToken.deleteMany({ where: { userId, usedAt: null, ...(purpose ? { purpose } : {}) } });
  return result.count;
}

export async function consumeAccessToken(token: string, passwordHash: string) {
  const row = await prisma.accessToken.findUnique({ where: { tokenHash: hashAccessToken(token) }, include: { user: true } });
  if (!row || row.usedAt || row.expiresAt.getTime() < Date.now()) return null;
  const claimed = await prisma.accessToken.updateMany({ where: { id: row.id, usedAt: null }, data: { usedAt: new Date() } });
  if (claimed.count !== 1) return null;
  await prisma.user.update({ where: { id: row.userId }, data: { passwordHash, mustSetPassword: false } });
  return row.user.email;
}
