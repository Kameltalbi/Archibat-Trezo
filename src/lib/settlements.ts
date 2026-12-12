import { randomUUID } from "crypto";
import type { ExpenseStatus, InvoiceStatus, Prisma } from "@prisma/client";
import { dayStamp, expenseStatusFromAmounts, invoiceStatusFromAmounts } from "./finance";
import { openingBlocksMovement } from "./treasury";

type Tx = Prisma.TransactionClient;

function assertPositive(amountMillimes: number) {
  if (!Number.isInteger(amountMillimes) || amountMillimes <= 0) {
    throw new Error("Le montant doit être un nombre positif en millimes.");
  }
}

async function refreshInvoice(tx: Tx, invoiceId: string, withholdingMillimes?: number) {
  const invoice = await tx.invoice.findUniqueOrThrow({ where: { id: invoiceId }, include: { payments: true } });
  const receivedMillimes = invoice.payments.filter((payment) => payment.status === "VALIDATED").reduce((sum, payment) => sum + payment.amountMillimes, 0);
  const withholding = withholdingMillimes ?? invoice.withholdingMillimes;
  const status = invoiceStatusFromAmounts({
    ttcMillimes: invoice.ttcMillimes,
    receivedMillimes,
    withholdingMillimes: withholding,
    dueDate: invoice.dueDate,
    today: new Date(),
  }) as InvoiceStatus;
  await tx.invoice.update({ where: { id: invoiceId }, data: { receivedMillimes, withholdingMillimes: withholding, status } });
}

async function refreshExpense(tx: Tx, expenseId: string) {
  const expense = await tx.expense.findUniqueOrThrow({ where: { id: expenseId }, include: { settlements: true } });
  const paidMillimes = expense.settlements.filter((settlement) => settlement.status === "VALIDATED").reduce((sum, settlement) => sum + settlement.amountMillimes, 0);
  const status = expenseStatusFromAmounts(expense.toPayMillimes, paidMillimes, expense.status) as ExpenseStatus;
  await tx.expense.update({ where: { id: expenseId }, data: { paidMillimes, status } });
}

export async function registerCollection(tx: Tx, input: {
  organizationId: string;
  invoiceId: string;
  date: Date;
  amountMillimes: number;
  method: string;
  accountId?: string | null;
  reference?: string | null;
  withholdingMillimes?: number;
  status: "PENDING" | "VALIDATED";
}) {
  assertPositive(input.amountMillimes);
  const invoice = await tx.invoice.findFirst({ where: { id: input.invoiceId, organizationId: input.organizationId }, include: { payments: true, client: true } });
  if (!invoice) throw new Error("Facture introuvable.");
  const validated = invoice.payments.filter((payment) => payment.status === "VALIDATED").reduce((sum, payment) => sum + payment.amountMillimes, 0);
  const pending = invoice.payments.filter((payment) => payment.status === "PENDING").reduce((sum, payment) => sum + payment.amountMillimes, 0);
  const open = invoice.ttcMillimes - validated - invoice.withholdingMillimes;
  if (input.amountMillimes > open - pending) {
    throw new Error("Le montant dépasse le solde restant de la facture.");
  }
  if (input.status === "VALIDATED" && !input.accountId) {
    throw new Error("Un encaissement effectif doit être affecté à un compte bancaire ou à une caisse.");
  }
  if (input.accountId) {
    const account = await tx.financialAccount.findFirst({ where: { id: input.accountId, organizationId: input.organizationId, active: true } });
    if (!account) throw new Error("Compte introuvable.");
  }
  const payment = await tx.payment.create({
    data: {
      invoiceId: invoice.id,
      date: input.date,
      amountMillimes: input.amountMillimes,
      method: input.method,
      accountId: input.accountId || null,
      reference: input.reference || null,
      status: input.status,
    },
  });
  if (input.status === "VALIDATED" && input.accountId) {
    const movement = await tx.financialMovement.create({
      data: {
        accountId: input.accountId,
        date: input.date,
        amountMillimes: input.amountMillimes,
        direction: "IN",
        status: "VALIDATED",
        designation: `Encaissement ${invoice.number}${invoice.client ? ` — ${invoice.client.name}` : ""}`,
        reference: input.reference || invoice.number,
      },
    });
    await tx.payment.update({ where: { id: payment.id }, data: { movementId: movement.id } });
  }
  const withholding = invoice.withholdingMillimes + Math.max(0, input.withholdingMillimes ?? 0);
  await refreshInvoice(tx, invoice.id, withholding);
  return payment.id;
}

export async function cancelCollection(tx: Tx, organizationId: string, paymentId: string) {
  const payment = await tx.payment.findFirst({ where: { id: paymentId, invoice: { organizationId } }, include: { movement: true } });
  if (!payment) throw new Error("Règlement introuvable.");
  if (payment.status === "CANCELLED") throw new Error("Ce règlement est déjà annulé.");
  await tx.payment.update({ where: { id: payment.id }, data: { status: "CANCELLED" } });
  if (payment.movement && payment.movement.status !== "CANCELLED") {
    await tx.financialMovement.update({ where: { id: payment.movement.id }, data: { status: "CANCELLED" } });
  }
  await refreshInvoice(tx, payment.invoiceId);
}

export async function reconcileCollection(tx: Tx, input: {
  organizationId: string;
  paymentId: string;
  accountId: string;
  createMovement: boolean;
}) {
  const payment = await tx.payment.findFirst({ where: { id: input.paymentId, invoice: { organizationId: input.organizationId } }, include: { invoice: { include: { client: true } }, movement: true } });
  if (!payment) throw new Error("Règlement introuvable.");
  if (payment.status !== "VALIDATED") throw new Error("Seul un règlement déjà validé peut être rapproché.");
  if (payment.movementId) throw new Error("Ce règlement est déjà lié à un mouvement de trésorerie.");
  const account = await tx.financialAccount.findFirst({ where: { id: input.accountId, organizationId: input.organizationId, active: true } });
  if (!account) throw new Error("Compte introuvable.");
  await tx.payment.update({ where: { id: payment.id }, data: { accountId: account.id } });
  if (!input.createMovement) return payment.id;
  if (openingBlocksMovement(payment.date, account.referenceDate)) {
    throw new Error("Cette date est antérieure ou égale au solde initial. Affectez le compte sans créer de mouvement.");
  }
  await assertNoDuplicateMovement(tx, { accountId: account.id, date: payment.date, amountMillimes: payment.amountMillimes, direction: "IN", reference: payment.reference || payment.invoice.number });
  const movement = await tx.financialMovement.create({
    data: {
      accountId: account.id,
      date: payment.date,
      amountMillimes: payment.amountMillimes,
      direction: "IN",
      status: "VALIDATED",
      designation: `Rapprochement ${payment.invoice.number}${payment.invoice.client ? ` — ${payment.invoice.client.name}` : ""}`,
      reference: payment.reference || payment.invoice.number,
    },
  });
  await tx.payment.update({ where: { id: payment.id }, data: { movementId: movement.id } });
  return payment.id;
}

export async function reconcileExpenseSettlement(tx: Tx, input: {
  organizationId: string;
  settlementId: string;
  accountId: string;
  createMovement: boolean;
}) {
  const settlement = await tx.expenseSettlement.findFirst({ where: { id: input.settlementId, expense: { organizationId: input.organizationId } }, include: { expense: true, movement: true } });
  if (!settlement) throw new Error("Paiement introuvable.");
  if (settlement.status !== "VALIDATED") throw new Error("Seul un paiement déjà validé peut être rapproché.");
  if (settlement.movementId) throw new Error("Ce paiement est déjà lié à un mouvement de trésorerie.");
  const account = await tx.financialAccount.findFirst({ where: { id: input.accountId, organizationId: input.organizationId, active: true } });
  if (!account) throw new Error("Compte introuvable.");
  await tx.expenseSettlement.update({ where: { id: settlement.id }, data: { accountId: account.id } });
  if (!input.createMovement) return settlement.id;
  if (openingBlocksMovement(settlement.date, account.referenceDate)) {
    throw new Error("Cette date est antérieure ou égale au solde initial. Affectez le compte sans créer de mouvement.");
  }
  await assertNoDuplicateMovement(tx, { accountId: account.id, date: settlement.date, amountMillimes: settlement.amountMillimes, direction: "OUT", reference: settlement.reference || settlement.expense.designation });
  const movement = await tx.financialMovement.create({
    data: {
      accountId: account.id,
      date: settlement.date,
      amountMillimes: settlement.amountMillimes,
      direction: "OUT",
      status: "VALIDATED",
      designation: `Rapprochement ${settlement.expense.designation}`,
      reference: settlement.reference || settlement.expense.designation,
    },
  });
  await tx.expenseSettlement.update({ where: { id: settlement.id }, data: { movementId: movement.id } });
  return settlement.id;
}

export async function registerInternalTransfer(tx: Tx, input: {
  organizationId: string;
  fromAccountId: string;
  toAccountId: string;
  date: Date;
  amountMillimes: number;
  designation: string;
  status: "PENDING" | "VALIDATED";
}) {
  assertPositive(input.amountMillimes);
  if (input.fromAccountId === input.toAccountId) throw new Error("Choisissez deux comptes différents.");
  const from = await tx.financialAccount.findFirst({ where: { id: input.fromAccountId, organizationId: input.organizationId, active: true } });
  const to = await tx.financialAccount.findFirst({ where: { id: input.toAccountId, organizationId: input.organizationId, active: true } });
  if (!from || !to) throw new Error("Compte introuvable.");
  if (openingBlocksMovement(input.date, from.referenceDate) || openingBlocksMovement(input.date, to.referenceDate)) {
    throw new Error("La date du virement doit être postérieure au solde initial des deux comptes.");
  }
  const transferGroupId = randomUUID();
  const designation = input.designation.trim() || "Virement interne";
  await tx.financialMovement.create({ data: { accountId: from.id, date: input.date, amountMillimes: input.amountMillimes, direction: "OUT", status: input.status, designation, reference: to.name, transferGroupId } });
  await tx.financialMovement.create({ data: { accountId: to.id, date: input.date, amountMillimes: input.amountMillimes, direction: "IN", status: input.status, designation, reference: from.name, transferGroupId } });
  return transferGroupId;
}

export async function registerExpenseSettlement(tx: Tx, input: {
  organizationId: string;
  expenseId: string;
  date: Date;
  amountMillimes: number;
  method: string;
  accountId?: string | null;
  reference?: string | null;
  status: "PENDING" | "VALIDATED";
}) {
  assertPositive(input.amountMillimes);
  const expense = await tx.expense.findFirst({ where: { id: input.expenseId, organizationId: input.organizationId }, include: { settlements: true } });
  if (!expense || expense.status === "CANCELLED") throw new Error("Dépense introuvable.");
  const validated = expense.settlements.filter((item) => item.status === "VALIDATED").reduce((sum, item) => sum + item.amountMillimes, 0);
  const pending = expense.settlements.filter((item) => item.status === "PENDING").reduce((sum, item) => sum + item.amountMillimes, 0);
  const open = expense.toPayMillimes - validated;
  if (input.amountMillimes > open - pending) {
    throw new Error("Le montant dépasse le solde restant de la dépense.");
  }
  if (input.status === "VALIDATED" && !input.accountId) {
    throw new Error("Un paiement effectif doit être affecté à un compte bancaire ou à une caisse.");
  }
  if (input.accountId) {
    const account = await tx.financialAccount.findFirst({ where: { id: input.accountId, organizationId: input.organizationId, active: true } });
    if (!account) throw new Error("Compte introuvable.");
  }
  const settlement = await tx.expenseSettlement.create({
    data: {
      expenseId: expense.id,
      date: input.date,
      amountMillimes: input.amountMillimes,
      method: input.method,
      accountId: input.accountId || null,
      reference: input.reference || null,
      status: input.status,
    },
  });
  if (input.status === "VALIDATED" && input.accountId) {
    const movement = await tx.financialMovement.create({
      data: {
        accountId: input.accountId,
        date: input.date,
        amountMillimes: input.amountMillimes,
        direction: "OUT",
        status: "VALIDATED",
        designation: `Paiement ${expense.designation}`,
        reference: input.reference || expense.designation,
      },
    });
    await tx.expenseSettlement.update({ where: { id: settlement.id }, data: { movementId: movement.id } });
  }
  await refreshExpense(tx, expense.id);
  return settlement.id;
}

export async function cancelExpenseSettlement(tx: Tx, organizationId: string, settlementId: string) {
  const settlement = await tx.expenseSettlement.findFirst({ where: { id: settlementId, expense: { organizationId } }, include: { movement: true } });
  if (!settlement) throw new Error("Paiement introuvable.");
  if (settlement.status === "CANCELLED") throw new Error("Ce paiement est déjà annulé.");
  await tx.expenseSettlement.update({ where: { id: settlement.id }, data: { status: "CANCELLED" } });
  if (settlement.movement && settlement.movement.status !== "CANCELLED") {
    await tx.financialMovement.update({ where: { id: settlement.movement.id }, data: { status: "CANCELLED" } });
  }
  await refreshExpense(tx, settlement.expenseId);
}

async function removePayments(tx: Tx, payments: { id: string; movementId: string | null }[]) {
  for (const payment of payments) {
    const movementId = payment.movementId;
    await tx.payment.delete({ where: { id: payment.id } });
    if (movementId) await tx.financialMovement.delete({ where: { id: movementId } });
  }
}

export async function deleteSaleRecord(tx: Tx, organizationId: string, saleId: string) {
  const sale = await tx.sale.findFirst({ where: { id: saleId, organizationId }, include: { invoices: { include: { payments: true } } } });
  if (!sale) throw new Error("Vente introuvable.");
  for (const invoice of sale.invoices) {
    await tx.relaunch.deleteMany({ where: { invoiceId: invoice.id } });
    await removePayments(tx, invoice.payments);
    await tx.invoice.delete({ where: { id: invoice.id } });
  }
  await tx.sale.delete({ where: { id: sale.id } });
}

export async function deleteInvoiceRecord(tx: Tx, organizationId: string, invoiceId: string) {
  const invoice = await tx.invoice.findFirst({ where: { id: invoiceId, organizationId }, include: { payments: true, sale: true } });
  if (!invoice) throw new Error("Facture introuvable.");
  await tx.relaunch.deleteMany({ where: { invoiceId: invoice.id } });
  await removePayments(tx, invoice.payments);
  await tx.invoice.delete({ where: { id: invoice.id } });
  const remaining = await tx.invoice.count({ where: { saleId: invoice.saleId } });
  if (remaining === 0 && invoice.sale.status === "INVOICED") {
    await tx.sale.update({ where: { id: invoice.saleId }, data: { status: "CONFIRMED" } });
  }
}

export async function deleteExpenseRecord(tx: Tx, organizationId: string, expenseId: string) {
  const expense = await tx.expense.findFirst({ where: { id: expenseId, organizationId }, include: { settlements: true } });
  if (!expense) throw new Error("Dépense introuvable.");
  for (const settlement of expense.settlements) {
    const movementId = settlement.movementId;
    await tx.expenseSettlement.delete({ where: { id: settlement.id } });
    if (movementId) await tx.financialMovement.delete({ where: { id: movementId } });
  }
  await tx.expense.delete({ where: { id: expense.id } });
}

export async function deleteMovementRecord(tx: Tx, organizationId: string, movementId: string) {
  const movement = await tx.financialMovement.findFirst({ where: { id: movementId, account: { organizationId } }, include: { payment: true, settlement: true } });
  if (!movement) throw new Error("Mouvement introuvable.");
  if (movement.payment || movement.settlement) {
    throw new Error("Ce mouvement est lié à un règlement. Supprimez-le depuis le recouvrement ou la dépense.");
  }
  if (movement.transferGroupId) {
    const pair = await tx.financialMovement.findMany({ where: { transferGroupId: movement.transferGroupId }, include: { payment: true, settlement: true } });
    if (pair.some((item) => item.payment || item.settlement)) {
      throw new Error("Ce mouvement est lié à un règlement. Supprimez-le depuis le recouvrement ou la dépense.");
    }
    await tx.financialMovement.deleteMany({ where: { transferGroupId: movement.transferGroupId } });
    return;
  }
  await tx.financialMovement.delete({ where: { id: movement.id } });
}

async function assertNoDuplicateMovement(tx: Tx, input: {
  accountId: string;
  date: Date;
  amountMillimes: number;
  direction: "IN" | "OUT";
  reference: string | null;
}) {
  const day = dayStamp(input.date);
  const existing = await tx.financialMovement.findFirst({
    where: {
      accountId: input.accountId,
      amountMillimes: input.amountMillimes,
      direction: input.direction,
      status: "VALIDATED",
      reference: input.reference,
      date: { gte: new Date(day), lt: new Date(day + 86400000) },
    },
  });
  if (existing) throw new Error("Un mouvement identique existe déjà à cette date sur ce compte.");
}
