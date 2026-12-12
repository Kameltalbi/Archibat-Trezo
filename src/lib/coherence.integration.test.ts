import { config } from "dotenv";
import { afterAll, describe, expect, it } from "vitest";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";
import { cancelCollection, cancelExpenseSettlement, registerCollection, registerExpenseSettlement } from "./settlements";

config();
const prisma = new PrismaClient();
const stamp = Date.now();

describe("cohérence des règlements", () => {
  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("enchaîne vente, règlements, annulation, dépense et un seul mouvement", async () => {
    await expect(prisma.$transaction(async (tx) => {
      const organization = await tx.organization.create({ data: { name: "Test cohérence", slug: `coherence-${stamp}` } });
      const user = await tx.user.create({ data: { organizationId: organization.id, name: "Test", email: `coherence-${stamp}@example.com`, passwordHash: await bcrypt.hash("Test1234", 4), role: "ADMIN" } });
      const activity = await tx.activity.create({ data: { organizationId: organization.id, name: `Activité ${stamp}` } });
      const client = await tx.client.create({ data: { organizationId: organization.id, name: `Client ${stamp}` } });
      const account = await tx.financialAccount.create({ data: { organizationId: organization.id, name: "Banque test", type: "BANK", initialMillimes: 0, referenceDate: new Date("2026-01-01") } });
      const category = await tx.expenseCategory.create({ data: { organizationId: organization.id, name: `Charges ${stamp}` } });
      const sale = await tx.sale.create({ data: { organizationId: organization.id, clientId: client.id, activityId: activity.id, designation: "Prestation test", responsibleId: user.id, saleDate: new Date("2026-12-01"), htMillimes: 1000000, vatRateBasisPoints: 1900, vatMillimes: 190000, ttcMillimes: 1190000, status: "INVOICED" } });
      const invoice = await tx.invoice.create({ data: { organizationId: organization.id, saleId: sale.id, clientId: client.id, number: `TEST-${stamp}`, issueDate: new Date("2026-12-01"), dueDate: new Date("2026-12-31"), ttcMillimes: 1190000 } });

      await registerCollection(tx, { organizationId: organization.id, invoiceId: invoice.id, date: new Date("2026-12-10"), amountMillimes: 400000, method: "Chèque", status: "PENDING" });
      const partial = await tx.invoice.findUniqueOrThrow({ where: { id: invoice.id } });
      expect(partial.receivedMillimes).toBe(0);
      expect(partial.status).toBe("TO_COLLECT");

      await registerCollection(tx, { organizationId: organization.id, invoiceId: invoice.id, date: new Date("2026-12-11"), amountMillimes: 400000, method: "Virement bancaire", accountId: account.id, status: "VALIDATED" });
      const afterPartial = await tx.invoice.findUniqueOrThrow({ where: { id: invoice.id }, include: { payments: true } });
      expect(afterPartial.receivedMillimes).toBe(400000);
      expect(afterPartial.status).toBe("PARTIALLY_PAID");
      expect(afterPartial.payments.filter((payment) => payment.movementId).length).toBe(1);

      const pending = await tx.payment.findFirstOrThrow({ where: { invoiceId: invoice.id, status: "PENDING" } });
      await cancelCollection(tx, organization.id, pending.id);
      await registerCollection(tx, { organizationId: organization.id, invoiceId: invoice.id, date: new Date("2026-12-12"), amountMillimes: 790000, method: "Virement bancaire", accountId: account.id, status: "VALIDATED" });
      const paid = await tx.invoice.findUniqueOrThrow({ where: { id: invoice.id } });
      expect(paid.status).toBe("PAID");
      expect(await tx.financialMovement.count({ where: { accountId: account.id, status: "VALIDATED", direction: "IN" } })).toBe(2);

      const validated = await tx.payment.findFirstOrThrow({ where: { invoiceId: invoice.id, status: "VALIDATED", amountMillimes: 400000 } });
      await cancelCollection(tx, organization.id, validated.id);
      const reopened = await tx.invoice.findUniqueOrThrow({ where: { id: invoice.id } });
      expect(reopened.receivedMillimes).toBe(790000);
      expect(reopened.status).toBe("PARTIALLY_PAID");
      expect(await tx.financialMovement.count({ where: { accountId: account.id, status: "VALIDATED", direction: "IN" } })).toBe(1);

      const expense = await tx.expense.create({ data: { organizationId: organization.id, designation: "Fournisseur test", categoryId: category.id, toPayMillimes: 500000, commitmentDate: new Date("2026-12-02"), status: "COMMITTED" } });
      await registerExpenseSettlement(tx, { organizationId: organization.id, expenseId: expense.id, date: new Date("2026-12-12"), amountMillimes: 200000, method: "Virement bancaire", accountId: account.id, status: "VALIDATED" });
      await registerExpenseSettlement(tx, { organizationId: organization.id, expenseId: expense.id, date: new Date("2026-12-13"), amountMillimes: 300000, method: "Virement bancaire", accountId: account.id, status: "VALIDATED" });
      const settled = await tx.expense.findUniqueOrThrow({ where: { id: expense.id }, include: { settlements: true } });
      expect(settled.paidMillimes).toBe(500000);
      expect(settled.status).toBe("PAID");
      expect(settled.settlements.filter((item) => item.movementId).length).toBe(2);
      const first = settled.settlements[0];
      await cancelExpenseSettlement(tx, organization.id, first.id);
      const reopenedExpense = await tx.expense.findUniqueOrThrow({ where: { id: expense.id } });
      expect(reopenedExpense.paidMillimes).toBe(300000);
      expect(reopenedExpense.status).toBe("PARTIALLY_PAID");
      expect(await tx.financialMovement.count({ where: { accountId: account.id, direction: "OUT", status: "VALIDATED" } })).toBe(1);

      const other = await tx.organization.create({ data: { name: "Autre", slug: `autre-${stamp}` } });
      expect(await tx.invoice.findFirst({ where: { id: invoice.id, organizationId: other.id } })).toBeNull();

      throw new Error("ROLLBACK");
    })).rejects.toThrow("ROLLBACK");
  });
});
