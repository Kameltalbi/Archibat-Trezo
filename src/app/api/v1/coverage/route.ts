import { NextRequest, NextResponse } from "next/server";
import { canView } from "@/lib/access";
import { buildCoverage } from "@/lib/coverage";
import { prisma } from "@/lib/prisma";
import { getTenantContext } from "@/lib/tenant";

export async function GET(request: NextRequest) {
  const tenant = await getTenantContext(request);
  if (!tenant) return NextResponse.json({ error: "Authentification requise" }, { status: 401 });
  if (!canView(tenant.access, "dashboard") || !canView(tenant.access, "treasury") || !canView(tenant.access, "collections") || !canView(tenant.access, "expenses")) {
    return NextResponse.json({ error: "Action non autorisée" }, { status: 403 });
  }

  const [movements, invoices, expenses, series, fiscal] = await Promise.all([
    prisma.financialMovement.findMany({
      where: { status: "VALIDATED", direction: { in: ["IN", "OUT"] }, transferGroupId: null, account: { organizationId: tenant.organizationId } },
      select: { id: true, accountId: true, date: true, amountMillimes: true, direction: true, status: true, designation: true, reference: true, transferGroupId: true },
    }),
    prisma.invoice.findMany({
      where: { organizationId: tenant.organizationId, status: { not: "PAID" } },
      select: { id: true, number: true, dueDate: true, predictedDate: true, ttcMillimes: true, receivedMillimes: true, withholdingMillimes: true, status: true, client: { select: { name: true } } },
    }),
    prisma.expense.findMany({
      where: { organizationId: tenant.organizationId, status: { not: "CANCELLED" } },
      select: { id: true, designation: true, toPayMillimes: true, paidMillimes: true, commitmentDate: true, contractDueDate: true, predictedPaymentDate: true, status: true, recurringExpenseId: true },
    }),
    prisma.recurringExpense.findMany({
      where: { organizationId: tenant.organizationId, active: true },
      select: { id: true, expenseTemplate: true, frequency: true, startDate: true, endDate: true, amountMillimes: true, active: true },
    }),
    prisma.fiscalSetting.findUnique({ where: { organizationId: tenant.organizationId }, select: { name: true, startDate: true, endDate: true } }),
  ]);

  return NextResponse.json(buildCoverage({
    today: new Date(),
    exercise: fiscal,
    movements,
    invoices: invoices.map((invoice) => ({ ...invoice, clientName: invoice.client?.name })),
    expenses,
    series,
  }));
}
