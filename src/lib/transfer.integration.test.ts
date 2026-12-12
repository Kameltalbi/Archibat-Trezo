import { config } from "dotenv";
import { describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { deleteMovementRecord, registerInternalTransfer } from "./settlements";
import { buildTreasuryView } from "./treasury";

config();
const prisma = new PrismaClient();
const stamp = Date.now();

describe("virement interne", () => {
  it("débite un compte et crédite l’autre sans changer la trésorerie globale", async () => {
    await expect(prisma.$transaction(async (tx) => {
      const organization = await tx.organization.create({ data: { name: "Test trésorerie", slug: `treso-${stamp}` } });
      const bank = await tx.financialAccount.create({ data: { organizationId: organization.id, name: "Banque", type: "BANK", bankName: "BIAT", initialMillimes: 1000000, referenceDate: new Date("2026-01-01T00:00:00.000Z") } });
      const cash = await tx.financialAccount.create({ data: { organizationId: organization.id, name: "Caisse", type: "CASH", initialMillimes: 200000, referenceDate: new Date("2026-01-01T00:00:00.000Z") } });
      await registerInternalTransfer(tx, { organizationId: organization.id, fromAccountId: bank.id, toAccountId: cash.id, date: new Date("2026-02-01T00:00:00.000Z"), amountMillimes: 300000, designation: "Alimentation caisse", status: "VALIDATED" });
      const movements = await tx.financialMovement.findMany({ where: { account: { organizationId: organization.id } } });
      expect(movements).toHaveLength(2);
      expect(new Set(movements.map((item) => item.transferGroupId)).size).toBe(1);
      const view = buildTreasuryView({
        accounts: [
          { id: bank.id, name: "Banque", type: "BANK", initialMillimes: 1000000, referenceDate: bank.referenceDate, active: true },
          { id: cash.id, name: "Caisse", type: "CASH", initialMillimes: 200000, referenceDate: cash.referenceDate, active: true },
        ],
        movements,
        today: "2026-12-12T00:00:00.000Z",
      });
      expect(view.availableMillimes).toBe(1200000);
      expect(view.inflowMillimes).toBe(0);
      expect(view.outflowMillimes).toBe(0);
      await expect(registerInternalTransfer(tx, { organizationId: organization.id, fromAccountId: bank.id, toAccountId: cash.id, date: new Date("2026-01-01T00:00:00.000Z"), amountMillimes: 1000, designation: "Trop tôt", status: "VALIDATED" })).rejects.toThrow("solde initial");
      await deleteMovementRecord(tx, organization.id, movements[0].id);
      expect(await tx.financialMovement.count({ where: { account: { organizationId: organization.id } } })).toBe(0);
      throw new Error("ROLLBACK");
    })).rejects.toThrow("ROLLBACK");
    await prisma.$disconnect();
  });
});
