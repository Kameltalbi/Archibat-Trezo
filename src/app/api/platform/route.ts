import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { canInitializeSuperadmin } from "@/lib/superadmin";
import { getActor } from "@/lib/tenant";

export async function GET(request: NextRequest) {
  const actor = await getActor(request);
  if (!actor) return NextResponse.json({ error: "Authentification requise" }, { status: 401 });
  const superadmins = await prisma.user.count({ where: { isSuperAdmin: true } });
  if (!actor.isSuperAdmin) return NextResponse.json({ isSuperAdmin: false, needsInit: superadmins === 0 && actor.role === "ADMIN" && canInitializeSuperadmin(actor.email) });
  const organizations = await prisma.organization.findMany({
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      active: true,
      subscriptionPlan: true,
      subscriptionStatus: true,
      users: { where: { role: "ADMIN" }, select: { name: true, email: true, active: true } },
    },
  });
  return NextResponse.json({ isSuperAdmin: true, needsInit: false, organizations });
}

export async function POST(request: NextRequest) {
  const actor = await getActor(request);
  if (!actor) return NextResponse.json({ error: "Authentification requise" }, { status: 401 });
  const body = await request.json().catch(() => ({})) as Record<string, unknown>;

  if (body.action === "init") {
    const existing = await prisma.user.count({ where: { isSuperAdmin: true } });
    if (existing > 0 || actor.role !== "ADMIN" || !canInitializeSuperadmin(actor.email)) return NextResponse.json({ error: "Initialisation impossible." }, { status: 403 });
    const passwordOk = await bcrypt.compare(String(body.password ?? ""), actor.passwordHash);
    if (!passwordOk) return NextResponse.json({ error: "Mot de passe incorrect." }, { status: 403 });
    await prisma.user.update({ where: { id: actor.id }, data: { isSuperAdmin: true } });
    await prisma.auditLog.create({ data: { organizationId: actor.organizationId, userId: actor.id, operation: "SUPERADMIN_INIT", entityType: "USER", entityId: actor.id, oldValue: { isSuperAdmin: false, role: actor.role }, newValue: { isSuperAdmin: true, role: actor.role } } });
    return NextResponse.json({ ok: true });
  }

  if (!actor.isSuperAdmin) return NextResponse.json({ error: "Action non autorisée" }, { status: 403 });
  const organizationId = String(body.organizationId ?? "");
  const organization = await prisma.organization.findUnique({ where: { id: organizationId } });
  if (!organization) return NextResponse.json({ error: "Entreprise introuvable" }, { status: 404 });

  if (body.action === "active") {
    const active = Boolean(body.active);
    await prisma.organization.update({ where: { id: organization.id }, data: { active } });
    await prisma.auditLog.create({ data: { organizationId: organization.id, userId: actor.id, operation: active ? "ACTIVATE" : "SUSPEND", entityType: "ORGANIZATION", entityId: organization.id, oldValue: { active: organization.active }, newValue: { active } } });
    return NextResponse.json({ ok: true });
  }

  if (body.action === "subscription") {
    const subscriptionPlan = String(body.subscriptionPlan ?? organization.subscriptionPlan).slice(0, 40);
    const subscriptionStatus = String(body.subscriptionStatus ?? organization.subscriptionStatus).slice(0, 40);
    await prisma.organization.update({ where: { id: organization.id }, data: { subscriptionPlan, subscriptionStatus } });
    await prisma.auditLog.create({ data: { organizationId: organization.id, userId: actor.id, operation: "SUBSCRIPTION", entityType: "ORGANIZATION", entityId: organization.id, oldValue: { subscriptionPlan: organization.subscriptionPlan, subscriptionStatus: organization.subscriptionStatus }, newValue: { subscriptionPlan, subscriptionStatus } } });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Action inconnue" }, { status: 400 });
}
