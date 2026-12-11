import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import bcrypt from "bcryptjs";
import { getTenantContext } from "@/lib/tenant";

function jsonError(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

export async function GET(request: NextRequest, context: { params: Promise<{ resource: string }> }) {
  const tenant = await getTenantContext(request);
  if (!tenant) return jsonError("Authentification requise", 401);

  const { resource } = await context.params;
  switch (resource) {
    case "clients": return NextResponse.json(await prisma.client.findMany({ where: { organizationId: tenant.organizationId }, orderBy: { name: "asc" } }));
    case "activities": return NextResponse.json(await prisma.activity.findMany({ where: { organizationId: tenant.organizationId }, orderBy: { name: "asc" } }));
    case "projects": return NextResponse.json(await prisma.project.findMany({ where: { organizationId: tenant.organizationId }, include: { activity: true, responsible: true }, orderBy: { name: "asc" } }));
    case "sales": return NextResponse.json(await prisma.sale.findMany({ where: { organizationId: tenant.organizationId }, include: { client: true, activity: true, project: true, responsible: true, invoices: true }, orderBy: { saleDate: "desc" } }));
    case "invoices": return NextResponse.json(await prisma.invoice.findMany({ where: { organizationId: tenant.organizationId }, include: { client: true, sale: true, payments: true }, orderBy: { dueDate: "asc" } }));
    case "payments": return NextResponse.json(await prisma.payment.findMany({ where: { invoice: { organizationId: tenant.organizationId } }, include: { invoice: true }, orderBy: { date: "desc" } }));
    case "expenses": return NextResponse.json(await prisma.expense.findMany({ where: { organizationId: tenant.organizationId }, include: { category: true, project: true }, orderBy: { commitmentDate: "desc" } }));
    case "categories": return NextResponse.json(await prisma.expenseCategory.findMany({ where: { organizationId: tenant.organizationId }, orderBy: { name: "asc" } }));
    case "revenue-categories": return NextResponse.json(await prisma.revenueCategory.findMany({ where: { organizationId: tenant.organizationId }, orderBy: { name: "asc" } }));
    case "payment-methods": return NextResponse.json(await prisma.paymentMethod.findMany({ where: { organizationId: tenant.organizationId }, orderBy: { name: "asc" } }));
    case "accounts": return NextResponse.json(await prisma.financialAccount.findMany({ where: { organizationId: tenant.organizationId }, orderBy: { name: "asc" } }));
    case "movements": return NextResponse.json(await prisma.financialMovement.findMany({ where: { account: { organizationId: tenant.organizationId } }, include: { account: true }, orderBy: { date: "desc" } }));
    case "relaunches": return NextResponse.json(await prisma.relaunch.findMany({ where: { invoice: { organizationId: tenant.organizationId } }, include: { invoice: true, user: true }, orderBy: { date: "desc" } }));
    case "users": return NextResponse.json(await prisma.user.findMany({ where: { organizationId: tenant.organizationId }, select: { id: true, name: true, email: true, role: true, active: true }, orderBy: { name: "asc" } }));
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
        const result = await prisma.client.create({ data: { organizationId: tenant.organizationId, name: String(body.name), taxId: body.taxId ? String(body.taxId) : null, email: body.email ? String(body.email) : null, phone: body.phone ? String(body.phone) : null } });
        return NextResponse.json(result, { status: 201 });
      }
      case "activities": {
        const result = await prisma.activity.create({ data: { organizationId: tenant.organizationId, name: String(body.name) } });
        return NextResponse.json(result, { status: 201 });
      }
      case "projects": {
        const result = await prisma.project.create({ data: { organizationId: tenant.organizationId, name: String(body.name), activityId: String(body.activityId), startDate: new Date(String(body.startDate)), endDateExpected: body.endDateExpected ? new Date(String(body.endDateExpected)) : null, objectiveMillimes: Number(body.objectiveMillimes ?? 0), responsibleId: body.responsibleId ? String(body.responsibleId) : null, status: body.status ? String(body.status) as "DRAFT" | "ACTIVE" | "COMPLETED" | "CANCELLED" : "DRAFT" } });
        return NextResponse.json(result, { status: 201 });
      }
      case "sales": {
        const activity = await prisma.activity.findFirst({ where: { organizationId: tenant.organizationId } }) ?? await prisma.activity.create({ data: { organizationId: tenant.organizationId, name: "Activité générale" } });
        const ht = Number(body.htMillimes);
        const vatRate = Number(body.vatRateBasisPoints ?? 0);
        const vat = Math.round(ht * vatRate / 10000);
        const other = Number(body.otherTaxMillimes ?? 0);
        const result = await prisma.sale.create({ data: { organizationId: tenant.organizationId, clientId: body.clientId ? String(body.clientId) : null, activityId: activity.id, projectId: body.projectId ? String(body.projectId) : null, designation: String(body.designation), responsibleId: tenant.userId, saleDate: new Date(String(body.saleDate)), htMillimes: ht, vatRateBasisPoints: vatRate, vatMillimes: vat, otherTaxMillimes: other, ttcMillimes: ht + vat + other, comments: body.comments ? String(body.comments) : null } });
        return NextResponse.json(result, { status: 201 });
      }
      case "invoices": {
        const sale = await prisma.sale.findFirst({ where: { id: String(body.saleId), organizationId: tenant.organizationId } });
        if (!sale) return jsonError("Vente introuvable", 404);
        const result = await prisma.invoice.create({ data: { organizationId: tenant.organizationId, saleId: sale.id, clientId: sale.clientId, number: String(body.number), issueDate: new Date(String(body.issueDate)), dueDate: new Date(String(body.dueDate)), ttcMillimes: Number(body.ttcMillimes), status: "TO_COLLECT" } });
        await prisma.sale.updateMany({ where: { id: String(body.saleId), organizationId: tenant.organizationId }, data: { status: "INVOICED" } });
        return NextResponse.json(result, { status: 201 });
      }
      case "payments": {
        const invoice = await prisma.invoice.findFirst({ where: { id: String(body.invoiceId), organizationId: tenant.organizationId } });
        if (!invoice) return jsonError("Facture introuvable", 404);
        const amount = Number(body.amountMillimes);
        const result = await prisma.payment.create({ data: { invoiceId: invoice.id, date: new Date(String(body.date)), amountMillimes: amount, method: String(body.method), accountId: body.accountId ? String(body.accountId) : null, reference: body.reference ? String(body.reference) : null, status: body.status === "VALIDATED" ? "VALIDATED" : "PENDING" } });
        if (body.status === "VALIDATED") {
          const received = invoice.receivedMillimes + amount;
          await prisma.invoice.update({ where: { id: invoice.id }, data: { receivedMillimes: received, status: received + invoice.withholdingMillimes >= invoice.ttcMillimes ? "PAID" : "PARTIALLY_PAID" } });
        }
        if (Number(body.withholdingMillimes ?? 0) > 0) {
          const withholding = invoice.withholdingMillimes + Number(body.withholdingMillimes);
          await prisma.invoice.update({ where: { id: invoice.id }, data: { withholdingMillimes: withholding, status: invoice.receivedMillimes + withholding >= invoice.ttcMillimes ? "PAID" : "PARTIALLY_PAID" } });
        }
        return NextResponse.json(result, { status: 201 });
      }
      case "expenses": {
        const result = await prisma.expense.create({ data: { organizationId: tenant.organizationId, designation: String(body.designation), beneficiary: body.beneficiary ? String(body.beneficiary) : null, categoryId: String(body.categoryId), projectId: body.projectId ? String(body.projectId) : null, htMillimes: Number(body.htMillimes ?? 0), vatMillimes: Number(body.vatMillimes ?? 0), toPayMillimes: Number(body.toPayMillimes), commitmentDate: new Date(String(body.commitmentDate)), contractDueDate: body.contractDueDate ? new Date(String(body.contractDueDate)) : null, predictedPaymentDate: body.predictedPaymentDate ? new Date(String(body.predictedPaymentDate)) : null, comments: body.comments ? String(body.comments) : null } });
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
        const result = await prisma.financialAccount.create({ data: { organizationId: tenant.organizationId, name: String(body.name), type: String(body.type) as "BANK" | "CASH" | "OTHER", initialMillimes: Number(body.initialMillimes ?? 0), referenceDate: new Date(String(body.referenceDate)) } });
        return NextResponse.json(result, { status: 201 });
      }
      case "movements": {
        const result = await prisma.financialMovement.create({ data: { accountId: String(body.accountId), date: new Date(String(body.date)), amountMillimes: Number(body.amountMillimes), direction: String(body.direction) as "IN" | "OUT" | "INTERNAL", status: body.status === "VALIDATED" ? "VALIDATED" : "PENDING", designation: String(body.designation), reference: body.reference ? String(body.reference) : null } });
        return NextResponse.json(result, { status: 201 });
      }
      case "users": {
        const password = String(body.password ?? "Utilisateur123");
        const result = await prisma.user.create({ data: { organizationId: tenant.organizationId, name: String(body.name), email: String(body.email), passwordHash: await bcrypt.hash(password, 12), role: String(body.role ?? "COMMERCIAL") as "ADMIN" | "FINANCE" | "COMMERCIAL", active: body.active !== false } });
        await prisma.auditLog.create({ data: { organizationId: tenant.organizationId, userId: tenant.userId, operation: "CREATE", entityType: "USER", entityId: result.id, newValue: { name: result.name, email: result.email, role: result.role } } });
        return NextResponse.json({ id: result.id, name: result.name, email: result.email, role: result.role, active: result.active }, { status: 201 });
      }
      case "relaunches": {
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
      const result = await prisma.financialAccount.updateMany({ where: { id, organizationId: tenant.organizationId }, data: { name: body.name ? String(body.name) : undefined, type: body.type ? String(body.type) as "BANK" | "CASH" | "OTHER" : undefined, initialMillimes: body.initialMillimes !== undefined ? Number(body.initialMillimes) : undefined, referenceDate: body.referenceDate ? new Date(String(body.referenceDate)) : undefined, active: body.active !== undefined ? Boolean(body.active) : undefined } });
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
    if (resource === "users") {
      const data: Record<string, unknown> = { name: body.name ? String(body.name) : undefined, email: body.email ? String(body.email) : undefined, role: body.role ? String(body.role) as "ADMIN" | "FINANCE" | "COMMERCIAL" : undefined, active: body.active !== undefined ? Boolean(body.active) : undefined };
      if (body.password) data.passwordHash = await bcrypt.hash(String(body.password), 12);
      const result = await prisma.user.updateMany({ where: { id, organizationId: tenant.organizationId }, data });
      return NextResponse.json({ updated: result.count });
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

  switch (resource) {
    case "clients": await prisma.client.deleteMany({ where: { id, organizationId: tenant.organizationId } }); break;
    case "activities": await prisma.activity.deleteMany({ where: { id, organizationId: tenant.organizationId } }); break;
    case "projects": await prisma.project.deleteMany({ where: { id, organizationId: tenant.organizationId } }); break;
    case "expenses": await prisma.expense.deleteMany({ where: { id, organizationId: tenant.organizationId } }); break;
    case "accounts": await prisma.financialAccount.deleteMany({ where: { id, organizationId: tenant.organizationId } }); break;
    default: return jsonError("Suppression non prise en charge", 404);
  }
  return NextResponse.json({ success: true });
}
