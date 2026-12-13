import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { canEdit, canView } from "@/lib/access";
import { getTenantContext } from "@/lib/tenant";

export async function GET(request: NextRequest) {
  const tenant = await getTenantContext(request);
  if (!tenant) return NextResponse.json({ error: "Authentification requise" }, { status: 401 });
  if (!canView(tenant.access, "settings") && !canView(tenant.access, "treasury")) return NextResponse.json({ error: "Action non autorisée" }, { status: 403 });

  const alertSetting = await prisma.alertSetting.findUnique({ where: { organizationId: tenant.organizationId } });
  if (!canView(tenant.access, "settings")) return NextResponse.json({ alertSetting });

  const [profile, fiscalSetting, preferences] = await Promise.all([
    prisma.organizationProfile.findUnique({ where: { organizationId: tenant.organizationId } }),
    prisma.fiscalSetting.findUnique({ where: { organizationId: tenant.organizationId } }),
    prisma.organizationPreferences.findUnique({ where: { organizationId: tenant.organizationId } }),
  ]);

  return NextResponse.json({ profile, fiscalSetting, alertSetting, preferences: preferences ?? { language: "fr", currency: "TND", decimalPlaces: 3, dateFormat: "JJ/MM/AAAA", timezone: "Africa/Tunis" } });
}

export async function PUT(request: NextRequest) {
  const tenant = await getTenantContext(request);
  if (!tenant) return NextResponse.json({ error: "Authentification requise" }, { status: 401 });
  if (!canEdit(tenant.access, "settings")) return NextResponse.json({ error: "Action non autorisée" }, { status: 403 });
  const body = await request.json() as Record<string, unknown>;
  const section = String(body.section);

  try {
    if (section === "entreprise") {
      const legalName = String(body.legalName ?? "").trim();
      if (!legalName) return NextResponse.json({ error: "La raison sociale est obligatoire." }, { status: 400 });
      await prisma.organization.update({ where: { id: tenant.organizationId }, data: { name: legalName } });
      const profile = await prisma.organizationProfile.upsert({
        where: { organizationId: tenant.organizationId },
        update: { legalName, taxId: body.taxId ? String(body.taxId) : null, address: body.address ? String(body.address) : null, city: body.city ? String(body.city) : null, postalCode: body.postalCode ? String(body.postalCode) : null, phone: body.phone ? String(body.phone) : null, email: body.email ? String(body.email) : null, website: body.website ? String(body.website) : null, logoUrl: body.logoUrl ? String(body.logoUrl) : null },
        create: { organizationId: tenant.organizationId, legalName, taxId: body.taxId ? String(body.taxId) : null, address: body.address ? String(body.address) : null, city: body.city ? String(body.city) : null, postalCode: body.postalCode ? String(body.postalCode) : null, phone: body.phone ? String(body.phone) : null, email: body.email ? String(body.email) : null, website: body.website ? String(body.website) : null, logoUrl: body.logoUrl ? String(body.logoUrl) : null },
      });
      await prisma.auditLog.create({ data: { organizationId: tenant.organizationId, userId: tenant.userId, operation: "UPDATE", entityType: "ORGANIZATION_PROFILE", entityId: profile.id, newValue: profile } });
      return NextResponse.json(profile);
    }

    if (section === "exercice") {
      if (!body.startDate || !body.endDate || !body.name) return NextResponse.json({ error: "L’exercice, les dates de début et de fin sont obligatoires." }, { status: 400 });
      const setting = await prisma.fiscalSetting.upsert({
        where: { organizationId: tenant.organizationId },
        update: { name: String(body.name), startDate: new Date(String(body.startDate)), endDate: new Date(String(body.endDate)), annualSalesObjective: Number(body.annualSalesObjective ?? 0), annualExpenseBudget: Number(body.annualExpenseBudget ?? 0), monthlySalesObjectives: body.monthlySalesObjectives ?? {}, monthlyExpenseBudgets: body.monthlyExpenseBudgets ?? {} },
        create: { organizationId: tenant.organizationId, name: String(body.name), startDate: new Date(String(body.startDate)), endDate: new Date(String(body.endDate)), annualSalesObjective: Number(body.annualSalesObjective ?? 0), annualExpenseBudget: Number(body.annualExpenseBudget ?? 0), monthlySalesObjectives: body.monthlySalesObjectives ?? {}, monthlyExpenseBudgets: body.monthlyExpenseBudgets ?? {} },
      });
      await prisma.auditLog.create({ data: { organizationId: tenant.organizationId, userId: tenant.userId, operation: "UPDATE", entityType: "FISCAL_SETTING", entityId: setting.id, newValue: setting } });
      return NextResponse.json(setting);
    }

    if (section === "alertes") {
      const setting = await prisma.alertSetting.upsert({
        where: { organizationId: tenant.organizationId },
        update: { minimumCashMillimes: Number(body.minimumCashMillimes ?? 0), alertOverdueInvoices: Boolean(body.alertOverdueInvoices), alertExpensesDue: Boolean(body.alertExpensesDue), daysBeforeDeadline: Number(body.daysBeforeDeadline ?? 7), alertForecastDeficits: Boolean(body.alertForecastDeficits) },
        create: { organizationId: tenant.organizationId, minimumCashMillimes: Number(body.minimumCashMillimes ?? 0), alertOverdueInvoices: Boolean(body.alertOverdueInvoices), alertExpensesDue: Boolean(body.alertExpensesDue), daysBeforeDeadline: Number(body.daysBeforeDeadline ?? 7), alertForecastDeficits: Boolean(body.alertForecastDeficits) },
      });
      await prisma.auditLog.create({ data: { organizationId: tenant.organizationId, userId: tenant.userId, operation: "UPDATE", entityType: "ALERT_SETTING", entityId: setting.id, newValue: setting } });
      return NextResponse.json(setting);
    }

    if (section === "preferences") {
      const setting = await prisma.organizationPreferences.upsert({
        where: { organizationId: tenant.organizationId },
        update: { language: "fr", currency: "TND", decimalPlaces: 3, dateFormat: "JJ/MM/AAAA", timezone: "Africa/Tunis" },
        create: { organizationId: tenant.organizationId, language: "fr", currency: "TND", decimalPlaces: 3, dateFormat: "JJ/MM/AAAA", timezone: "Africa/Tunis" },
      });
      return NextResponse.json(setting);
    }

    return NextResponse.json({ error: "Section inconnue" }, { status: 404 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Erreur d’enregistrement" }, { status: 400 });
  }
}
