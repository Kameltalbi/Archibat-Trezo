import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import bcrypt from "bcryptjs";
import { getTenantContext } from "@/lib/tenant";
import { canView, isRole, resolveAccess, type PageId } from "@/lib/access";
import { permissionAllowed, type Permission } from "@/lib/permissions";
import { issueAccessToken, revokeAccessTokens } from "@/lib/access-token";
import { buildSummary, expenseStatusFromAmounts, invoiceStatusFromAmounts } from "@/lib/finance";
import { visibleSummary } from "@/lib/summary-access";
import { createQuickExpense } from "@/lib/expense-entry";
import type { RecurrenceFrequency } from "@/lib/recurrence";
import { openingBlocksMovement } from "@/lib/treasury";
import { cancelCollection, cancelExpenseSettlement, deleteExpenseRecord, deleteInvoiceRecord, deleteMovementRecord, deleteSaleRecord, reconcileCollection, reconcileExpenseSettlement, registerCollection, registerExpenseSettlement, registerInternalTransfer } from "@/lib/settlements";

function jsonError(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

function utcDay(value: unknown) {
  const day = String(value ?? "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error("Date invalide.");
  return new Date(`${day}T00:00:00.000Z`);
}

function denied(tenant: { role: string; access: Parameters<typeof permissionAllowed>[1] }, permission: Permission) {
  if (!isRole(tenant.role)) return true;
  return !permissionAllowed(tenant.role, tenant.access, permission);
}

const resourcePage: Record<string, PageId> = {
  clients: "clients",
  activities: "sales",
  projects: "sales",
  sales: "sales",
  invoices: "collections",
  payments: "collections",
  relaunches: "collections",
  expenses: "expenses",
  categories: "expenses",
  "revenue-categories": "sales",
  accounts: "treasury",
  movements: "treasury",
};

function canReadResource(tenant: { role: string; access: Parameters<typeof permissionAllowed>[1] }, resource: string) {
  if (resource === "users") return tenant.role === "ADMIN";
  if (resource === "payment-methods") {
    return canView(tenant.access, "settings") || canView(tenant.access, "sales") || canView(tenant.access, "collections") || canView(tenant.access, "expenses");
  }
  const page = resourcePage[resource];
  return page ? canView(tenant.access, page) : false;
}

export async function GET(request: NextRequest, context: { params: Promise<{ resource: string }> }) {
  const tenant = await getTenantContext(request);
  if (!tenant) return jsonError("Authentification requise", 401);

  const { resource } = await context.params;
  if (resource === "access") {
    return NextResponse.json({ role: tenant.role, name: tenant.name, isSuperAdmin: tenant.isSuperAdmin, access: tenant.access, canManageUsers: tenant.role === "ADMIN" });
  }
  if (resource !== "summary" && !canReadResource(tenant, resource)) return jsonError("Action non autorisée", 403);
  switch (resource) {
    case "clients": return NextResponse.json(await prisma.client.findMany({ where: { organizationId: tenant.organizationId }, orderBy: { name: "asc" } }));
    case "activities": return NextResponse.json(await prisma.activity.findMany({ where: { organizationId: tenant.organizationId }, orderBy: { name: "asc" } }));
    case "projects": return NextResponse.json(await prisma.project.findMany({ where: { organizationId: tenant.organizationId }, include: { activity: true, responsible: true }, orderBy: { name: "asc" } }));
    case "sales": {
      const id = request.nextUrl.searchParams.get("id");
      const light = request.nextUrl.searchParams.get("vue") === "liste";
      const include = light
        ? { client: { select: { id: true, name: true } }, invoices: { select: { id: true, number: true } } }
        : { client: true, activity: true, project: true, responsible: true, invoices: { include: { payments: { include: { account: true, movement: true } }, relaunches: true } } };
      const clientId = request.nextUrl.searchParams.get("client");
      const where = { organizationId: tenant.organizationId, ...(id ? { id } : {}), ...(clientId ? { clientId } : {}) };
      if (id) {
        const sale = await prisma.sale.findFirst({ where, include });
        return NextResponse.json(sale ? [sale] : []);
      }
      return NextResponse.json(await prisma.sale.findMany({ where, include, orderBy: { saleDate: "desc" } }));
    }
    case "invoices": {
      const id = request.nextUrl.searchParams.get("id");
      const light = request.nextUrl.searchParams.get("vue") === "liste";
      const include = light
        ? { client: { select: { name: true } }, payments: { select: { status: true } } }
        : { client: true, sale: { include: { activity: true, project: true } }, payments: { include: { account: true, movement: true }, orderBy: { date: "asc" as const } }, relaunches: { include: { user: true }, orderBy: { date: "desc" as const } } };
      if (id) {
        const invoice = await prisma.invoice.findFirst({ where: { id, organizationId: tenant.organizationId }, include });
        return NextResponse.json(invoice ? [invoice] : []);
      }
      return NextResponse.json(await prisma.invoice.findMany({ where: { organizationId: tenant.organizationId }, include, orderBy: { dueDate: "asc" } }));
    }
    case "payments": return NextResponse.json(await prisma.payment.findMany({ where: { invoice: { organizationId: tenant.organizationId } }, include: { invoice: { include: { client: true } }, account: true, movement: true }, orderBy: { date: "desc" } }));
    case "expenses": {
      const id = request.nextUrl.searchParams.get("id");
      const light = request.nextUrl.searchParams.get("vue") === "liste";
      const include = light
        ? { category: { select: { name: true } } }
        : { category: true, project: true, settlements: { include: { account: true, movement: true }, orderBy: { date: "asc" as const } } };
      if (id) {
        const expense = await prisma.expense.findFirst({ where: { id, organizationId: tenant.organizationId }, include });
        return NextResponse.json(expense ? [expense] : []);
      }
      return NextResponse.json(await prisma.expense.findMany({ where: { organizationId: tenant.organizationId }, include, orderBy: { commitmentDate: "desc" } }));
    }
    case "categories": return NextResponse.json(await prisma.expenseCategory.findMany({ where: { organizationId: tenant.organizationId }, orderBy: { name: "asc" } }));
    case "revenue-categories": return NextResponse.json(await prisma.revenueCategory.findMany({ where: { organizationId: tenant.organizationId }, orderBy: { name: "asc" } }));
    case "payment-methods": return NextResponse.json(await prisma.paymentMethod.findMany({ where: { organizationId: tenant.organizationId }, orderBy: { name: "asc" } }));
    case "accounts": return NextResponse.json(await prisma.financialAccount.findMany({ where: { organizationId: tenant.organizationId }, include: { _count: { select: { movements: true, payments: true, settlements: true } } }, orderBy: { name: "asc" } }));
    case "movements": {
      const id = request.nextUrl.searchParams.get("id");
      const light = request.nextUrl.searchParams.get("vue") === "liste";
      const include = light
        ? { account: { select: { id: true, name: true } } }
        : { account: true, payment: { include: { invoice: true } }, settlement: { include: { expense: true } } };
      if (id) {
        const movement = await prisma.financialMovement.findFirst({ where: { id, account: { organizationId: tenant.organizationId } }, include });
        return NextResponse.json(movement ? [movement] : []);
      }
      return NextResponse.json(await prisma.financialMovement.findMany({ where: { account: { organizationId: tenant.organizationId } }, include, orderBy: { date: "desc" } }));
    }
    case "relaunches": return NextResponse.json(await prisma.relaunch.findMany({ where: { invoice: { organizationId: tenant.organizationId } }, include: { invoice: true, user: true }, orderBy: { date: "desc" } }));
    case "users": {
      const users = await prisma.user.findMany({ where: { organizationId: tenant.organizationId }, select: { id: true, name: true, email: true, phone: true, role: true, active: true, lastLoginAt: true, pagePermissions: true }, orderBy: { name: "asc" } });
      return NextResponse.json(users.map((user) => ({ id: user.id, name: user.name, email: user.email, phone: user.phone, role: user.role, active: user.active, lastLoginAt: user.lastLoginAt, access: isRole(user.role) ? resolveAccess(user.role, user.pagePermissions) : null })));
    }
    case "summary": {
      if (!canView(tenant.access, "dashboard")) return jsonError("Action non autorisée", 403);
      const viewSales = canView(tenant.access, "sales");
      const viewCollections = canView(tenant.access, "collections");
      const viewExpenses = canView(tenant.access, "expenses");
      const viewTreasury = canView(tenant.access, "treasury");
      const [sales, invoices, payments, expenses, accounts, movements, fiscal] = await Promise.all([
        viewSales ? prisma.sale.findMany({ where: { organizationId: tenant.organizationId } }) : [],
        viewCollections ? prisma.invoice.findMany({ where: { organizationId: tenant.organizationId } }) : [],
        viewCollections ? prisma.payment.findMany({ where: { invoice: { organizationId: tenant.organizationId } } }) : [],
        viewExpenses ? prisma.expense.findMany({ where: { organizationId: tenant.organizationId } }) : [],
        viewTreasury ? prisma.financialAccount.findMany({ where: { organizationId: tenant.organizationId, active: true } }) : [],
        viewTreasury ? prisma.financialMovement.findMany({ where: { account: { organizationId: tenant.organizationId } } }) : [],
        prisma.fiscalSetting.findUnique({ where: { organizationId: tenant.organizationId } }),
      ]);
      const summary = buildSummary({
        today: new Date(),
        exercise: fiscal,
        sales: canView(tenant.access, "sales") ? sales : [],
        invoices: canView(tenant.access, "collections") ? invoices : [],
        payments: canView(tenant.access, "collections") ? payments : [],
        expenses: canView(tenant.access, "expenses") ? expenses : [],
        accounts: canView(tenant.access, "treasury") ? accounts : [],
        movements: canView(tenant.access, "treasury") ? movements : [],
      });
      return NextResponse.json(visibleSummary(summary, tenant.access));
    }
    default: return jsonError("Ressource inconnue", 404);
  }
}

export async function POST(request: NextRequest, context: { params: Promise<{ resource: string }> }) {
  const tenant = await getTenantContext(request);
  if (!tenant) return jsonError("Authentification requise", 401);
  const { resource } = await context.params;
  const body = (await request.json()) as Record<string, unknown>;

  try {
    switch (resource) {
      case "clients": {
        if (denied(tenant, "sales:write")) return jsonError("Action non autorisée", 403);
        const result = await prisma.client.create({ data: { organizationId: tenant.organizationId, name: String(body.name), taxId: body.taxId ? String(body.taxId) : null, email: body.email ? String(body.email) : null, phone: body.phone ? String(body.phone) : null } });
        return NextResponse.json(result, { status: 201 });
      }
      case "activities": {
        if (denied(tenant, "sales:write")) return jsonError("Action non autorisée", 403);
        const result = await prisma.activity.create({ data: { organizationId: tenant.organizationId, name: String(body.name) } });
        return NextResponse.json(result, { status: 201 });
      }
      case "projects": {
        if (denied(tenant, "sales:write")) return jsonError("Action non autorisée", 403);
        const result = await prisma.project.create({ data: { organizationId: tenant.organizationId, name: String(body.name), activityId: String(body.activityId), startDate: new Date(String(body.startDate)), endDateExpected: body.endDateExpected ? new Date(String(body.endDateExpected)) : null, objectiveMillimes: Number(body.objectiveMillimes ?? 0), responsibleId: body.responsibleId ? String(body.responsibleId) : null, status: body.status ? String(body.status) as "DRAFT" | "ACTIVE" | "COMPLETED" | "CANCELLED" : "DRAFT" } });
        return NextResponse.json(result, { status: 201 });
      }
      case "sales": {
        if (denied(tenant, "sales:write")) return jsonError("Action non autorisée", 403);
        const activity = await prisma.activity.findFirst({ where: { organizationId: tenant.organizationId } }) ?? await prisma.activity.create({ data: { organizationId: tenant.organizationId, name: "Activité générale" } });
        const ht = Number(body.htMillimes);
        const vatRate = Number(body.vatRateBasisPoints ?? 0);
        const vat = Math.round(ht * vatRate / 10000);
        const other = Number(body.otherTaxMillimes ?? 0);
        const result = await prisma.sale.create({ data: { organizationId: tenant.organizationId, clientId: body.clientId ? String(body.clientId) : null, activityId: activity.id, projectId: body.projectId ? String(body.projectId) : null, designation: String(body.designation), responsibleId: tenant.userId, saleDate: new Date(String(body.saleDate)), htMillimes: ht, vatRateBasisPoints: vatRate, vatMillimes: vat, otherTaxMillimes: other, ttcMillimes: ht + vat + other, comments: body.comments ? String(body.comments) : null } });
        return NextResponse.json(result, { status: 201 });
      }
      case "invoices": {
        if (denied(tenant, "sales:write")) return jsonError("Action non autorisée", 403);
        const sale = await prisma.sale.findFirst({ where: { id: String(body.saleId), organizationId: tenant.organizationId }, include: { invoices: true } });
        if (!sale) return jsonError("Vente introuvable", 404);
        if (sale.invoices.length > 0) return jsonError("Cette vente a déjà une facture.");
        const result = await prisma.$transaction(async (tx) => {
          const invoice = await tx.invoice.create({ data: { organizationId: tenant.organizationId, saleId: sale.id, clientId: sale.clientId, number: String(body.number), issueDate: new Date(String(body.issueDate)), dueDate: new Date(String(body.dueDate)), ttcMillimes: Number(body.ttcMillimes), status: "TO_COLLECT" } });
          await tx.sale.update({ where: { id: sale.id }, data: { status: "INVOICED" } });
          return invoice;
        });
        return NextResponse.json(result, { status: 201 });
      }
      case "payments": {
        if (denied(tenant, "collections:write")) return jsonError("Action non autorisée", 403);
        const id = await prisma.$transaction((tx) => registerCollection(tx, {
          organizationId: tenant.organizationId,
          invoiceId: String(body.invoiceId),
          date: new Date(String(body.date)),
          amountMillimes: Math.round(Number(body.amountMillimes)),
          method: String(body.method),
          accountId: body.accountId ? String(body.accountId) : null,
          reference: body.reference ? String(body.reference) : null,
          withholdingMillimes: Math.round(Number(body.withholdingMillimes ?? 0)),
          status: body.status === "VALIDATED" ? "VALIDATED" : "PENDING",
        }));
        return NextResponse.json({ id }, { status: 201 });
      }
      case "expense-settlements": {
        if (denied(tenant, "expenses:write")) return jsonError("Action non autorisée", 403);
        const id = await prisma.$transaction((tx) => registerExpenseSettlement(tx, {
          organizationId: tenant.organizationId,
          expenseId: String(body.expenseId),
          date: new Date(String(body.date)),
          amountMillimes: Math.round(Number(body.amountMillimes)),
          method: String(body.method),
          accountId: body.accountId ? String(body.accountId) : null,
          reference: body.reference ? String(body.reference) : null,
          status: body.status === "VALIDATED" ? "VALIDATED" : "PENDING",
        }));
        return NextResponse.json({ id }, { status: 201 });
      }
      case "reconciliations": {
        if (denied(tenant, "treasury:write")) return jsonError("Action non autorisée", 403);
        const id = await prisma.$transaction((tx) => body.settlementId
          ? reconcileExpenseSettlement(tx, { organizationId: tenant.organizationId, settlementId: String(body.settlementId), accountId: String(body.accountId), createMovement: body.createMovement === true })
          : reconcileCollection(tx, { organizationId: tenant.organizationId, paymentId: String(body.paymentId), accountId: String(body.accountId), createMovement: body.createMovement === true }));
        return NextResponse.json({ id });
      }
      case "expenses": {
        if (denied(tenant, "expenses:write")) return jsonError("Action non autorisée", 403);
        if (body.paymentDate) {
          const frequencies = ["WEEKLY", "MONTHLY", "QUARTERLY", "SEMIANNUAL", "ANNUAL"];
          const recurring = body.recurring && typeof body.recurring === "object" ? body.recurring as Record<string, unknown> : null;
          if (recurring && !frequencies.includes(String(recurring.frequency))) return jsonError("Fréquence invalide.");
          const day = (value: unknown) => {
            const text = String(value ?? "");
            if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) throw new Error("Date invalide.");
            return new Date(`${text}T00:00:00.000Z`);
          };
          const optionalMillimes = (value: unknown) => value === undefined || value === null || value === "" ? null : Math.round(Number(value));
          const result = await prisma.$transaction((tx) => createQuickExpense(tx, {
            organizationId: tenant.organizationId,
            categoryId: String(body.categoryId),
            designation: String(body.designation ?? ""),
            toPayMillimes: Math.round(Number(body.toPayMillimes)),
            paymentDate: day(body.paymentDate),
            paid: body.paid === true,
            accountId: body.accountId ? String(body.accountId) : null,
            method: body.method ? String(body.method) : null,
            beneficiary: body.beneficiary ? String(body.beneficiary) : null,
            projectId: body.projectId ? String(body.projectId) : null,
            htMillimes: optionalMillimes(body.htMillimes),
            vatMillimes: optionalMillimes(body.vatMillimes),
            commitmentDate: body.commitmentDate ? day(body.commitmentDate) : null,
            contractDueDate: body.contractDueDate ? day(body.contractDueDate) : null,
            comments: body.comments ? String(body.comments) : null,
            recurring: recurring ? { frequency: String(recurring.frequency) as RecurrenceFrequency, startDate: day(recurring.startDate), endDate: recurring.endDate ? day(recurring.endDate) : null } : null,
          }));
          return NextResponse.json(result, { status: 201 });
        }
        const result = await prisma.expense.create({ data: { organizationId: tenant.organizationId, designation: String(body.designation), beneficiary: body.beneficiary ? String(body.beneficiary) : null, categoryId: String(body.categoryId), projectId: body.projectId ? String(body.projectId) : null, htMillimes: Number(body.htMillimes ?? 0), vatMillimes: Number(body.vatMillimes ?? 0), toPayMillimes: Number(body.toPayMillimes), commitmentDate: new Date(String(body.commitmentDate)), contractDueDate: body.contractDueDate ? new Date(String(body.contractDueDate)) : null, predictedPaymentDate: body.predictedPaymentDate ? new Date(String(body.predictedPaymentDate)) : null, comments: body.comments ? String(body.comments) : null, status: "COMMITTED" } });
        return NextResponse.json(result, { status: 201 });
      }
      case "categories": {
        const result = await prisma.expenseCategory.create({ data: { organizationId: tenant.organizationId, name: String(body.name) } });
        return NextResponse.json(result, { status: 201 });
      }
      case "revenue-categories": {
        const result = await prisma.revenueCategory.create({ data: { organizationId: tenant.organizationId, name: String(body.name) } });
        return NextResponse.json(result, { status: 201 });
      }
      case "payment-methods": {
        const result = await prisma.paymentMethod.create({ data: { organizationId: tenant.organizationId, name: String(body.name) } });
        return NextResponse.json(result, { status: 201 });
      }
      case "accounts": {
        if (denied(tenant, "treasury:write")) return jsonError("Action non autorisée", 403);
        const type = String(body.type);
        if (type !== "BANK" && type !== "CASH") return jsonError("Le type doit être Banque ou Caisse.");
        const bankName = type === "BANK" ? String(body.bankName ?? "").trim() : "";
        if (type === "BANK" && !bankName) return jsonError("Indiquez la banque.");
        const initialMillimes = Math.round(Number(body.initialMillimes ?? 0));
        if (!Number.isFinite(initialMillimes)) return jsonError("Solde initial invalide.");
        const result = await prisma.financialAccount.create({ data: { organizationId: tenant.organizationId, name: String(body.name).trim(), type, bankName: bankName || null, accountNumber: String(body.accountNumber ?? "").trim() || null, initialMillimes, referenceDate: utcDay(body.referenceDate), active: body.active !== false } });
        return NextResponse.json(result, { status: 201 });
      }
      case "movements": {
        if (denied(tenant, "treasury:write")) return jsonError("Action non autorisée", 403);
        const amountMillimes = Math.round(Number(body.amountMillimes));
        const date = utcDay(body.date);
        const status = body.status === "PENDING" ? "PENDING" : "VALIDATED";
        if (body.kind === "transfer") {
          const id = await prisma.$transaction((tx) => registerInternalTransfer(tx, { organizationId: tenant.organizationId, fromAccountId: String(body.fromAccountId), toAccountId: String(body.toAccountId), date, amountMillimes, designation: String(body.designation ?? ""), status }));
          return NextResponse.json({ id }, { status: 201 });
        }
        const account = await prisma.financialAccount.findFirst({ where: { id: String(body.accountId), organizationId: tenant.organizationId, active: true } });
        if (!account) return jsonError("Compte introuvable", 404);
        const direction = String(body.direction);
        if (direction !== "IN" && direction !== "OUT") return jsonError("Choisissez une entrée ou une sortie. Un virement interne concerne deux comptes.");
        if (openingBlocksMovement(date, account.referenceDate)) return jsonError("La date doit être postérieure au solde initial du compte.");
        const result = await prisma.financialMovement.create({ data: { accountId: account.id, date, amountMillimes, direction, status, designation: String(body.designation), reference: body.reference ? String(body.reference) : null } });
        return NextResponse.json(result, { status: 201 });
      }
      case "users": {
        if (denied(tenant, "users:manage")) return jsonError("Action non autorisée", 403);
        const role = String(body.role ?? "COMMERCIAL");
        if (!isRole(role) || role === "ADMIN" && tenant.role !== "ADMIN") return jsonError("Rôle inconnu", 400);
        const email = String(body.email ?? "").trim().toLowerCase();
        const name = String(body.name ?? "").trim();
        if (name.length < 2 || !email.includes("@")) return jsonError("Indiquez le nom et une adresse e-mail valide.", 400);
        const existing = await prisma.user.findFirst({ where: { email }, select: { id: true } });
        if (existing) return jsonError("Un compte existe déjà avec cette adresse.", 409);
        const access = role === "ADMIN" ? resolveAccess("ADMIN", null) : resolveAccess(role, body.access);
        const result = await prisma.user.create({ data: { organizationId: tenant.organizationId, name, email, phone: body.phone ? String(body.phone) : null, passwordHash: await bcrypt.hash(crypto.randomUUID(), 12), role, active: body.active !== false, mustSetPassword: true, pagePermissions: role === "ADMIN" ? undefined : access } });
        const token = await issueAccessToken(result.id, "setup");
        await prisma.auditLog.create({ data: { organizationId: tenant.organizationId, userId: tenant.userId, operation: "CREATE", entityType: "USER", entityId: result.id, newValue: { name, email, role, active: result.active, access } } });
        return NextResponse.json({ id: result.id, setupPath: `/definir-mot-de-passe?token=${token}` }, { status: 201 });
      }
      case "relaunches": {
        if (denied(tenant, "collections:write")) return jsonError("Action non autorisée", 403);
        const invoice = await prisma.invoice.findFirst({ where: { id: String(body.invoiceId), organizationId: tenant.organizationId } });
        if (!invoice) return jsonError("Facture introuvable", 404);
        const result = await prisma.relaunch.create({ data: { invoiceId: invoice.id, userId: tenant.userId, date: new Date(String(body.date)), method: String(body.method), response: body.response ? String(body.response) : null, promiseMillimes: body.promiseMillimes ? Number(body.promiseMillimes) : null, promisedDate: body.promisedDate ? new Date(String(body.promisedDate)) : null, nextDate: body.nextDate ? new Date(String(body.nextDate)) : null, comments: body.comments ? String(body.comments) : null } });
        return NextResponse.json(result, { status: 201 });
      }
      default: return jsonError("Ressource inconnue", 404);
    }
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Erreur de validation");
  }
}

export async function PUT(request: NextRequest, context: { params: Promise<{ resource: string }> }) {
  const tenant = await getTenantContext(request);
  if (!tenant) return jsonError("Authentification requise", 401);
  const { resource } = await context.params;
  const body = await request.json() as Record<string, unknown>;
  const id = String(body.id ?? "");
  if (!id) return jsonError("Identifiant requis");

  try {
    if (resource === "accounts") {
      if (denied(tenant, "treasury:write")) return jsonError("Action non autorisée", 403);
      const current = await prisma.financialAccount.findFirst({ where: { id, organizationId: tenant.organizationId } });
      if (!current) return jsonError("Compte introuvable", 404);
      const type = body.type ? String(body.type) : current.type;
      if (type !== "BANK" && type !== "CASH" && type !== "OTHER") return jsonError("Type de compte invalide.");
      if (type === "OTHER" && current.type !== "OTHER") return jsonError("Le type doit être Banque ou Caisse.");
      const bankName = type === "BANK" ? (body.bankName !== undefined ? String(body.bankName).trim() : (current.bankName ?? "")) : "";
      if (type === "BANK" && body.bankName !== undefined && !bankName) return jsonError("Indiquez la banque.");
      if (type === "BANK" && current.type !== "BANK" && !bankName) return jsonError("Indiquez la banque.");
      const initialMillimes = body.initialMillimes !== undefined ? Math.round(Number(body.initialMillimes)) : current.initialMillimes;
      if (!Number.isFinite(initialMillimes)) return jsonError("Solde initial invalide.");
      const referenceDate = body.referenceDate ? utcDay(body.referenceDate) : current.referenceDate;
      if (body.referenceDate) {
        const covered = await prisma.financialMovement.findFirst({ where: { accountId: current.id, status: "VALIDATED", date: { lte: referenceDate } } });
        if (covered) return jsonError("Des mouvements validés existent à cette date ou avant. Le solde initial ne doit pas les recouvrir.");
      }
      const result = await prisma.financialAccount.updateMany({ where: { id: current.id, organizationId: tenant.organizationId }, data: { name: body.name ? String(body.name).trim() : current.name, type, bankName: bankName || null, accountNumber: body.accountNumber !== undefined ? String(body.accountNumber).trim() || null : current.accountNumber, initialMillimes, referenceDate, active: body.active !== undefined ? Boolean(body.active) : current.active } });
      return NextResponse.json({ updated: result.count });
    }
    if (resource === "activities") {
      const result = await prisma.activity.updateMany({ where: { id, organizationId: tenant.organizationId }, data: { name: body.name ? String(body.name) : undefined, active: body.active !== undefined ? Boolean(body.active) : undefined } });
      return NextResponse.json({ updated: result.count });
    }
    if (resource === "categories") {
      const result = await prisma.expenseCategory.updateMany({ where: { id, organizationId: tenant.organizationId }, data: { name: body.name ? String(body.name) : undefined, active: body.active !== undefined ? Boolean(body.active) : undefined } });
      return NextResponse.json({ updated: result.count });
    }
    if (resource === "revenue-categories") {
      const result = await prisma.revenueCategory.updateMany({ where: { id, organizationId: tenant.organizationId }, data: { name: body.name ? String(body.name) : undefined, active: body.active !== undefined ? Boolean(body.active) : undefined } });
      return NextResponse.json({ updated: result.count });
    }
    if (resource === "payment-methods") {
      const result = await prisma.paymentMethod.updateMany({ where: { id, organizationId: tenant.organizationId }, data: { name: body.name ? String(body.name) : undefined, active: body.active !== undefined ? Boolean(body.active) : undefined } });
      return NextResponse.json({ updated: result.count });
    }
    if (resource === "payments" && body.status === "CANCELLED") {
      if (denied(tenant, "collections:write")) return jsonError("Action non autorisée", 403);
      await prisma.$transaction((tx) => cancelCollection(tx, tenant.organizationId, id));
      return NextResponse.json({ ok: true });
    }
    if (resource === "expense-settlements" && body.status === "CANCELLED") {
      if (denied(tenant, "expenses:write")) return jsonError("Action non autorisée", 403);
      await prisma.$transaction((tx) => cancelExpenseSettlement(tx, tenant.organizationId, id));
      return NextResponse.json({ ok: true });
    }
    if (resource === "sales") {
      if (denied(tenant, "sales:write")) return jsonError("Action non autorisée", 403);
      const sale = await prisma.sale.findFirst({ where: { id, organizationId: tenant.organizationId }, include: { invoices: true } });
      if (!sale) return jsonError("Vente introuvable", 404);
      const ht = body.htMillimes !== undefined ? Math.round(Number(body.htMillimes)) : sale.htMillimes;
      const vatRate = body.vatRateBasisPoints !== undefined ? Math.round(Number(body.vatRateBasisPoints)) : sale.vatRateBasisPoints;
      const vat = Math.round(ht * vatRate / 10000);
      const ttc = ht + vat + sale.otherTaxMillimes;
      const invoice = sale.invoices[0];
      if (invoice && ttc < invoice.receivedMillimes + invoice.withholdingMillimes) return jsonError("Le montant TTC ne peut pas passer sous le montant déjà réglé.");
      const clientId = body.clientId === "" || body.clientId === null ? null : body.clientId ? String(body.clientId) : sale.clientId;
      const projectId = body.projectId === "" || body.projectId === null ? null : body.projectId ? String(body.projectId) : sale.projectId;
      await prisma.$transaction(async (tx) => {
        await tx.sale.update({ where: { id: sale.id }, data: { clientId, projectId, designation: body.designation ? String(body.designation) : sale.designation, saleDate: body.saleDate ? new Date(String(body.saleDate)) : sale.saleDate, htMillimes: ht, vatRateBasisPoints: vatRate, vatMillimes: vat, ttcMillimes: ttc, comments: body.comments !== undefined ? String(body.comments) : sale.comments } });
        if (invoice) {
          const status = invoiceStatusFromAmounts({ ttcMillimes: ttc, receivedMillimes: invoice.receivedMillimes, withholdingMillimes: invoice.withholdingMillimes, dueDate: invoice.dueDate, today: new Date() });
          await tx.invoice.update({ where: { id: invoice.id }, data: { clientId, ttcMillimes: ttc, status } });
        }
      });
      return NextResponse.json({ ok: true });
    }
    if (resource === "invoices") {
      if (denied(tenant, "collections:write")) return jsonError("Action non autorisée", 403);
      const invoice = await prisma.invoice.findFirst({ where: { id, organizationId: tenant.organizationId } });
      if (!invoice) return jsonError("Facture introuvable", 404);
      const number = body.number ? String(body.number) : invoice.number;
      const duplicate = await prisma.invoice.findFirst({ where: { organizationId: tenant.organizationId, number, NOT: { id: invoice.id } } });
      if (duplicate) return jsonError("Ce numéro de facture existe déjà.");
      const dueDate = body.dueDate ? new Date(String(body.dueDate)) : invoice.dueDate;
      const status = invoiceStatusFromAmounts({ ttcMillimes: invoice.ttcMillimes, receivedMillimes: invoice.receivedMillimes, withholdingMillimes: invoice.withholdingMillimes, dueDate, today: new Date() });
      await prisma.invoice.update({ where: { id: invoice.id }, data: { number, dueDate, predictedDate: body.predictedDate === "" ? null : body.predictedDate ? new Date(String(body.predictedDate)) : invoice.predictedDate, status } });
      return NextResponse.json({ ok: true });
    }
    if (resource === "expenses") {
      if (denied(tenant, "expenses:write")) return jsonError("Action non autorisée", 403);
      const expense = await prisma.expense.findFirst({ where: { id, organizationId: tenant.organizationId } });
      if (!expense) return jsonError("Dépense introuvable", 404);
      const toPay = body.toPayMillimes !== undefined ? Math.round(Number(body.toPayMillimes)) : expense.toPayMillimes;
      if (toPay < expense.paidMillimes) return jsonError("Le montant à décaisser ne peut pas passer sous le montant déjà payé.");
      const status = expenseStatusFromAmounts(toPay, expense.paidMillimes, expense.status);
      await prisma.expense.update({ where: { id: expense.id }, data: { designation: body.designation ? String(body.designation) : expense.designation, beneficiary: body.beneficiary !== undefined ? String(body.beneficiary) || null : expense.beneficiary, categoryId: body.categoryId ? String(body.categoryId) : expense.categoryId, projectId: body.projectId === "" || body.projectId === null ? null : body.projectId ? String(body.projectId) : expense.projectId, htMillimes: body.htMillimes !== undefined ? Math.round(Number(body.htMillimes)) : expense.htMillimes, vatMillimes: body.vatMillimes !== undefined ? Math.round(Number(body.vatMillimes)) : expense.vatMillimes, toPayMillimes: toPay, commitmentDate: body.commitmentDate ? new Date(String(body.commitmentDate)) : expense.commitmentDate, contractDueDate: body.contractDueDate === "" ? null : body.contractDueDate ? new Date(String(body.contractDueDate)) : expense.contractDueDate, predictedPaymentDate: body.predictedPaymentDate === "" ? null : body.predictedPaymentDate ? new Date(String(body.predictedPaymentDate)) : expense.predictedPaymentDate, comments: body.comments !== undefined ? String(body.comments) : expense.comments, status } });
      return NextResponse.json({ ok: true });
    }
    if (resource === "movements") {
      if (denied(tenant, "treasury:write")) return jsonError("Action non autorisée", 403);
      const movement = await prisma.financialMovement.findFirst({ where: { id, account: { organizationId: tenant.organizationId } }, include: { payment: true, settlement: true, account: true } });
      if (!movement) return jsonError("Mouvement introuvable", 404);
      const linked = Boolean(movement.payment || movement.settlement);
      if (linked && (body.amountMillimes !== undefined || body.direction || body.status)) return jsonError("Le montant d’un mouvement lié se modifie depuis le règlement.");
      if (movement.transferGroupId && body.direction) return jsonError("Le sens d’un virement interne ne se modifie pas.");
      const date = body.date ? utcDay(body.date) : undefined;
      if (date) {
        const accounts = movement.transferGroupId
          ? await prisma.financialAccount.findMany({ where: { movements: { some: { transferGroupId: movement.transferGroupId } } } })
          : [movement.account];
        if (accounts.some((account) => openingBlocksMovement(date, account.referenceDate))) return jsonError("La date doit être postérieure au solde initial du compte.");
      }
      const data = { date, designation: body.designation ? String(body.designation) : undefined, reference: body.reference !== undefined ? String(body.reference) : undefined, amountMillimes: !linked && body.amountMillimes !== undefined ? Math.round(Number(body.amountMillimes)) : undefined, direction: !linked && !movement.transferGroupId && body.direction ? String(body.direction) as "IN" | "OUT" : undefined, status: !linked && body.status ? String(body.status) as "PENDING" | "VALIDATED" | "CANCELLED" : undefined };
      if (movement.transferGroupId) await prisma.financialMovement.updateMany({ where: { transferGroupId: movement.transferGroupId }, data });
      else await prisma.financialMovement.update({ where: { id: movement.id }, data });
      return NextResponse.json({ ok: true });
    }
    if (resource === "users") {
      if (denied(tenant, "users:manage")) return jsonError("Action non autorisée", 403);
      const current = await prisma.user.findFirst({ where: { id, organizationId: tenant.organizationId } });
      if (!current || !isRole(current.role)) return jsonError("Utilisateur introuvable", 404);
      if (body.action === "reset-password") {
        const token = await issueAccessToken(current.id, "reset");
        await prisma.auditLog.create({ data: { organizationId: tenant.organizationId, userId: tenant.userId, operation: "PASSWORD_RESET", entityType: "USER", entityId: current.id, oldValue: { email: current.email }, newValue: { email: current.email } } });
        return NextResponse.json({ setupPath: `/definir-mot-de-passe?token=${token}` });
      }
      if (body.action === "revoke-password") {
        const revoked = await revokeAccessTokens(current.id);
        await prisma.auditLog.create({ data: { organizationId: tenant.organizationId, userId: tenant.userId, operation: "PASSWORD_LINK_REVOKE", entityType: "USER", entityId: current.id, oldValue: { email: current.email }, newValue: { email: current.email, revoked } } });
        return NextResponse.json({ revoked });
      }
      const nextRole = body.role ? String(body.role) : current.role;
      if (!isRole(nextRole)) return jsonError("Rôle inconnu", 400);
      const nextActive = body.active !== undefined ? Boolean(body.active) : current.active;
      if (current.role === "ADMIN" && current.active && (nextRole !== "ADMIN" || !nextActive)) {
        const others = await prisma.user.count({ where: { organizationId: tenant.organizationId, role: "ADMIN", active: true, NOT: { id: current.id } } });
        if (others === 0) return jsonError("L’entreprise doit conserver un administrateur actif.", 403);
      }
      const access = nextRole === "ADMIN" ? null : body.access ? resolveAccess(nextRole, body.access) : resolveAccess(nextRole, current.pagePermissions);
      await prisma.user.update({ where: { id: current.id }, data: { name: body.name ? String(body.name).trim() : current.name, email: body.email ? String(body.email).trim().toLowerCase() : current.email, phone: body.phone !== undefined ? String(body.phone) || null : current.phone, role: nextRole, active: nextActive, pagePermissions: nextRole === "ADMIN" || !access ? Prisma.DbNull : access } });
      await prisma.auditLog.create({ data: { organizationId: tenant.organizationId, userId: tenant.userId, operation: "UPDATE", entityType: "USER", entityId: current.id, oldValue: { name: current.name, email: current.email, role: current.role, active: current.active, access: resolveAccess(current.role, current.pagePermissions) }, newValue: { name: body.name ? String(body.name) : current.name, email: body.email ? String(body.email) : current.email, role: nextRole, active: nextActive, access: nextRole === "ADMIN" ? resolveAccess("ADMIN", null) : access } } });
      return NextResponse.json({ ok: true });
    }
    return jsonError("Modification non prise en charge", 404);
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Erreur de modification");
  }
}

export async function DELETE(request: NextRequest, context: { params: Promise<{ resource: string }> }) {
  const tenant = await getTenantContext(request);
  if (!tenant) return jsonError("Authentification requise", 401);
  const { resource } = await context.params;
  const id = new URL(request.url).searchParams.get("id");
  if (!id) return jsonError("Identifiant requis");

  try {
    switch (resource) {
      case "clients":
        if (denied(tenant, "sales:write")) return jsonError("Action non autorisée", 403);
        await prisma.client.deleteMany({ where: { id, organizationId: tenant.organizationId } });
        break;
      case "activities":
        if (denied(tenant, "sales:write")) return jsonError("Action non autorisée", 403);
        await prisma.activity.deleteMany({ where: { id, organizationId: tenant.organizationId } });
        break;
      case "projects":
        if (denied(tenant, "sales:write")) return jsonError("Action non autorisée", 403);
        await prisma.project.deleteMany({ where: { id, organizationId: tenant.organizationId } });
        break;
      case "sales":
        if (denied(tenant, "sales:write")) return jsonError("Action non autorisée", 403);
        await prisma.$transaction((tx) => deleteSaleRecord(tx, tenant.organizationId, id));
        break;
      case "invoices":
        if (denied(tenant, "collections:write")) return jsonError("Action non autorisée", 403);
        await prisma.$transaction((tx) => deleteInvoiceRecord(tx, tenant.organizationId, id));
        break;
      case "expenses":
        if (denied(tenant, "expenses:write")) return jsonError("Action non autorisée", 403);
        await prisma.$transaction((tx) => deleteExpenseRecord(tx, tenant.organizationId, id));
        break;
      case "movements":
        if (denied(tenant, "treasury:write")) return jsonError("Action non autorisée", 403);
        await prisma.$transaction((tx) => deleteMovementRecord(tx, tenant.organizationId, id));
        break;
      case "accounts": {
        if (denied(tenant, "treasury:write")) return jsonError("Action non autorisée", 403);
        const account = await prisma.financialAccount.findFirst({ where: { id, organizationId: tenant.organizationId }, include: { _count: { select: { movements: true, payments: true, settlements: true } } } });
        if (!account) return jsonError("Compte introuvable", 404);
        if (account._count.movements + account._count.payments + account._count.settlements > 0) return jsonError("Ce compte possède des mouvements. Désactivez-le : l’historique est conservé.");
        await prisma.financialAccount.delete({ where: { id: account.id } });
        break;
      }
      default: return jsonError("Suppression non prise en charge", 404);
    }
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Suppression impossible");
  }
  return NextResponse.json({ success: true });
}
