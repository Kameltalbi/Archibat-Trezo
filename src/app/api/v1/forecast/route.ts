import { NextRequest, NextResponse } from "next/server";
import { canView, isRole } from "@/lib/access";
import { bankBalanceAt, buildCashForecast } from "@/lib/cash-forecast";
import { permissionAllowed } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { openingBlocksMovement } from "@/lib/treasury";
import { getTenantContext } from "@/lib/tenant";

function tunisToday() {
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Tunis", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  return new Date(`${day}T00:00:00.000Z`);
}

function horizonOf(value: string | null) {
  return value === "12" ? 12 : 6;
}

async function forecastFor(organizationId: string, horizon: 6 | 12, today: Date, permissions: { treasury: boolean; collections: boolean; expenses: boolean; sales: boolean }) {
  const [accounts, movements, invoices, expenses, series, receipts] = await Promise.all([
    permissions.treasury ? prisma.financialAccount.findMany({ where: { organizationId } }) : [],
    permissions.treasury ? prisma.financialMovement.findMany({ where: { account: { organizationId } } }) : [],
    permissions.collections ? prisma.invoice.findMany({ where: { organizationId }, select: { dueDate: true, predictedDate: true, ttcMillimes: true, receivedMillimes: true, withholdingMillimes: true, status: true } }) : [],
    permissions.expenses ? prisma.expense.findMany({ where: { organizationId }, select: { toPayMillimes: true, paidMillimes: true, commitmentDate: true, contractDueDate: true, predictedPaymentDate: true, status: true, projectId: true, recurringExpenseId: true } }) : [],
    permissions.expenses ? prisma.recurringExpense.findMany({ where: { organizationId, active: true }, select: { id: true, frequency: true, startDate: true, endDate: true, amountMillimes: true, active: true } }) : [],
    permissions.sales ? prisma.expectedReceipt.findMany({ where: { organizationId, status: "PLANNED" }, select: { plannedDate: true, amountMillimes: true, status: true } }) : [],
  ]);
  const bankMillimes = permissions.treasury ? bankBalanceAt(accounts, movements, today) : null;
  const forecast = buildCashForecast({ today, horizon, bankMillimes: bankMillimes ?? 0, invoices, expenses, series, receipts });
  return { bankMillimes, ...forecast };
}

export async function GET(request: NextRequest) {
  const tenant = await getTenantContext(request);
  if (!tenant) return NextResponse.json({ error: "Authentification requise" }, { status: 401 });
  if (!canView(tenant.access, "dashboard")) return NextResponse.json({ error: "Action non autorisée" }, { status: 403 });
  const horizon = horizonOf(request.nextUrl.searchParams.get("mois"));
  const permissions = {
    treasury: canView(tenant.access, "treasury"),
    collections: canView(tenant.access, "collections"),
    expenses: canView(tenant.access, "expenses"),
    sales: canView(tenant.access, "sales"),
  };
  const forecast = await forecastFor(tenant.organizationId, horizon, tunisToday(), permissions);
  const canRecalibrate = isRole(tenant.role) && permissionAllowed(tenant.role, tenant.access, "treasury:write") && forecast.bankMillimes !== null;
  return NextResponse.json({ ...forecast, horizon, canRecalibrate });
}

export async function POST(request: NextRequest) {
  const tenant = await getTenantContext(request);
  if (!tenant) return NextResponse.json({ error: "Authentification requise" }, { status: 401 });
  if (!canView(tenant.access, "dashboard") || !isRole(tenant.role) || !permissionAllowed(tenant.role, tenant.access, "treasury:write")) {
    return NextResponse.json({ error: "Action non autorisée" }, { status: 403 });
  }
  const body = await request.json() as { bankMillimes?: unknown; horizon?: unknown };
  const target = body.bankMillimes;
  if (typeof target !== "number" || !Number.isInteger(target)) return NextResponse.json({ error: "Indiquez le solde réel de la banque." }, { status: 400 });
  const today = tunisToday();
  const accounts = await prisma.financialAccount.findMany({ where: { organizationId: tenant.organizationId, active: true, type: "BANK" } });
  const movements = await prisma.financialMovement.findMany({ where: { account: { organizationId: tenant.organizationId } } });
  const current = bankBalanceAt(accounts, movements, today);
  const delta = target - current;
  if (delta !== 0) {
    const eligible = accounts.filter((account) => !openingBlocksMovement(today, account.referenceDate));
    const account = eligible.find((item) => item.name === "BIAT") ?? eligible[0];
    if (!account) return NextResponse.json({ error: "Aucun compte bancaire ne peut être recalibré à la date du jour." }, { status: 400 });
    await prisma.financialMovement.create({
      data: {
        accountId: account.id,
        date: today,
        amountMillimes: Math.abs(delta),
        direction: delta > 0 ? "IN" : "OUT",
        status: "VALIDATED",
        designation: "Recalibrage solde banque",
      },
    });
  }
  const horizon = horizonOf(typeof body.horizon === "string" ? body.horizon : null);
  const forecast = await forecastFor(tenant.organizationId, horizon, today, { treasury: true, collections: canView(tenant.access, "collections"), expenses: canView(tenant.access, "expenses"), sales: canView(tenant.access, "sales") });
  return NextResponse.json({ ...forecast, horizon, canRecalibrate: true });
}
