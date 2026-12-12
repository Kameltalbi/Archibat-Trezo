import type { Prisma } from "@prisma/client";
import { dayStamp } from "./finance";
import { occurrenceDates, utcDay, type RecurrenceFrequency } from "./recurrence";
import { registerExpenseSettlement } from "./settlements";

type Tx = Prisma.TransactionClient;

export type QuickExpenseInput = {
  organizationId: string;
  categoryId: string;
  designation: string;
  toPayMillimes: number;
  paymentDate: Date;
  paid: boolean;
  accountId?: string | null;
  method?: string | null;
  beneficiary?: string | null;
  projectId?: string | null;
  htMillimes?: number | null;
  vatMillimes?: number | null;
  commitmentDate?: Date | null;
  contractDueDate?: Date | null;
  comments?: string | null;
  recurring?: { frequency: RecurrenceFrequency; startDate: Date; endDate?: Date | null } | null;
};

function millimes(value: number | null | undefined) {
  if (value === null || value === undefined) return 0;
  if (!Number.isInteger(value) || value < 0) throw new Error("Les montants doivent être des millimes entiers positifs.");
  return value;
}

export async function createQuickExpense(tx: Tx, input: QuickExpenseInput) {
  const toPayMillimes = millimes(input.toPayMillimes);
  if (toPayMillimes <= 0) throw new Error("Le montant à décaisser est requis.");
  const designation = input.designation.trim();
  if (!designation) throw new Error("La désignation est requise.");
  const category = await tx.expenseCategory.findFirst({ where: { id: input.categoryId, organizationId: input.organizationId, active: true } });
  if (!category) throw new Error("Catégorie introuvable.");
  if (input.projectId) {
    const project = await tx.project.findFirst({ where: { id: input.projectId, organizationId: input.organizationId } });
    if (!project) throw new Error("Projet introuvable.");
  }
  if (input.paid && !input.accountId) throw new Error("Un paiement effectif doit être affecté à un compte bancaire ou à une caisse.");
  if (input.paid && !input.method?.trim()) throw new Error("Le mode de paiement est requis.");

  const paymentDay = dayStamp(input.paymentDate);
  const dates = input.recurring
    ? occurrenceDates({ start: input.recurring.startDate, end: input.recurring.endDate, frequency: input.recurring.frequency, today: input.paymentDate })
    : [utcDay(input.paymentDate)];
  if (input.recurring && !dates.some((date) => dayStamp(date) === paymentDay)) dates.unshift(utcDay(input.paymentDate));

  const series = input.recurring
    ? await tx.recurringExpense.create({
      data: {
        organizationId: input.organizationId,
        expenseTemplate: JSON.stringify({ designation, beneficiary: input.beneficiary || null, projectId: input.projectId || null }),
        frequency: input.recurring.frequency,
        startDate: utcDay(input.recurring.startDate),
        endDate: input.recurring.endDate ? utcDay(input.recurring.endDate) : null,
        nextDueDate: dates.find((date) => dayStamp(date) >= paymentDay) ?? dates[dates.length - 1],
        amountMillimes: toPayMillimes,
        categoryId: category.id,
      },
    })
    : null;

  let currentId = "";
  let created = 0;
  for (const date of dates) {
    const sameDay = dayStamp(date) === paymentDay;
    if (series) {
      const duplicate = await tx.expense.findFirst({
        where: { organizationId: input.organizationId, categoryId: category.id, designation, toPayMillimes, predictedPaymentDate: date, status: { not: "CANCELLED" } },
      });
      if (duplicate) {
        if (sameDay) currentId = duplicate.id;
        continue;
      }
    }
    const expense = await tx.expense.create({
      data: {
        organizationId: input.organizationId,
        designation,
        beneficiary: input.beneficiary || null,
        categoryId: category.id,
        projectId: input.projectId || null,
        htMillimes: millimes(input.htMillimes),
        vatMillimes: millimes(input.vatMillimes),
        toPayMillimes,
        commitmentDate: sameDay && input.commitmentDate ? input.commitmentDate : date,
        contractDueDate: sameDay ? input.contractDueDate ?? null : null,
        predictedPaymentDate: date,
        comments: input.comments || null,
        status: "COMMITTED",
        recurringExpenseId: series?.id,
      },
    });
    created += 1;
    if (sameDay) currentId = expense.id;
  }

  if (input.paid && currentId) {
    const current = await tx.expense.findFirst({ where: { id: currentId, organizationId: input.organizationId }, include: { settlements: true } });
    const alreadyPaid = current?.settlements.some((item) => item.status === "VALIDATED" && item.amountMillimes === toPayMillimes);
    if (current && !alreadyPaid && current.paidMillimes < toPayMillimes) {
      await registerExpenseSettlement(tx, {
        organizationId: input.organizationId,
        expenseId: current.id,
        date: utcDay(input.paymentDate),
        amountMillimes: toPayMillimes - current.paidMillimes,
        method: input.method!.trim(),
        accountId: input.accountId,
        status: "VALIDATED",
      });
    }
  }

  if (!currentId) throw new Error("Impossible d’enregistrer la dépense.");
  return { id: currentId, created };
}
