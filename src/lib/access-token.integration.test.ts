import { config } from "dotenv";
import bcrypt from "bcryptjs";
import { afterAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { consumeAccessToken, hashAccessToken, issueAccessToken, revokeAccessTokens } from "./access-token";

config();
const prisma = new PrismaClient();

describe("liens de mot de passe", () => {
  it("sont à usage unique et révocables", async () => {
    const stamp = Date.now();
    let organizationId = "";
    let userId = "";
    try {
      const organization = await prisma.organization.create({ data: { name: "Test jetons", slug: `jeton-${stamp}` } });
      organizationId = organization.id;
      const user = await prisma.user.create({ data: { organizationId, name: "Essai", email: `jeton-${stamp}@example.com`, passwordHash: "pending", role: "COMMERCIAL", mustSetPassword: true } });
      userId = user.id;
      const first = await issueAccessToken(user.id, "setup");
      const second = await issueAccessToken(user.id, "setup");
      expect(await consumeAccessToken(first, await bcrypt.hash("temporaire", 4))).toBeNull();
      expect(await consumeAccessToken(second, await bcrypt.hash("temporaire", 4))).toBe(user.email);
      expect(await consumeAccessToken(second, await bcrypt.hash("autre", 4))).toBeNull();
      const reusable = await issueAccessToken(user.id, "reset");
      expect(await revokeAccessTokens(user.id, "reset")).toBe(1);
      expect(await consumeAccessToken(reusable, await bcrypt.hash("encore", 4))).toBeNull();
      expect(hashAccessToken(reusable)).toHaveLength(64);
    } finally {
      if (userId) {
        await prisma.accessToken.deleteMany({ where: { userId } });
        await prisma.user.delete({ where: { id: userId } }).catch(() => undefined);
      }
      if (organizationId) await prisma.organization.delete({ where: { id: organizationId } }).catch(() => undefined);
    }
  });
});

afterAll(async () => {
  await prisma.$disconnect();
});
