import { config } from "dotenv";
import { describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { createQuickExpense } from "./expense-entry";

config();
const prisma = new PrismaClient();
const stamp = Date.now();

describe("saisie rapide d’une dépense", () => {
  it("crée les échéances impayées et un seul mouvement si la saisie est payée", async () => {
    await expect(prisma.$transaction(async (tx) => {
      const organization = await tx.organization.create({ data: { name: "Test dépense", slug: `depense-${stamp}` } });
      const category = await tx.expenseCategory.create({ data: { organizationId: organization.id, name: `Loyer ${stamp}` } });
      const account = await tx.financialAccount.create({ data: { organizationId: organization.id, name: "Banque", type: "BANK", initialMillimes: 0, referenceDate: new Date("2026-01-01") } });
      const input = {
        organizationId: organization.id,
        categoryId: category.id,
        designation: "Loyer",
        toPayMillimes: 500000,
        paymentDate: new Date("2026-01-15T00:00:00.000Z"),
        accountId: account.id,
        method: "Virement bancaire",
        recurring: { frequency: "MONTHLY" as const, startDate: new Date("2026-01-15T00:00:00.000Z"), endDate: new Date("2026-03-15T00:00:00.000Z") },
      };

      const paid = await createQuickExpense(tx, { ...input, paid: true });
      expect(paid.created).toBe(3);
      const expenses = await tx.expense.findMany({ where: { organizationId: organization.id }, include: { settlements: true }, orderBy: { predictedPaymentDate: "asc" } });
      expect(expenses.map((item) => item.status)).toEqual(["PAID", "COMMITTED", "COMMITTED"]);
      expect(expenses.every((item) => item.htMillimes === 0 && item.vatMillimes === 0)).toBe(true);
      expect(expenses[0].settlements).toHaveLength(1);
      expect(await tx.financialMovement.count({ where: { accountId: account.id, status: "VALIDATED" } })).toBe(1);

      const again = await createQuickExpense(tx, { ...input, paid: true });
      expect(again.created).toBe(0);
      expect(await tx.expense.count({ where: { organizationId: organization.id } })).toBe(3);
      expect(await tx.financialMovement.count({ where: { accountId: account.id, status: "VALIDATED" } })).toBe(1);

      const open = await createQuickExpense(tx, { ...input, designation: "Loyer 2", paid: false, paymentDate: new Date("2026-04-15T00:00:00.000Z"), recurring: { frequency: "MONTHLY", startDate: new Date("2026-04-15T00:00:00.000Z"), endDate: new Date("2026-05-15T00:00:00.000Z") } });
      expect(open.created).toBe(2);
      expect(await tx.financialMovement.count({ where: { accountId: account.id } })).toBe(1);

      throw new Error("ROLLBACK");
    })).rejects.toThrow("ROLLBACK");
    await prisma.$disconnect();
  });
});
