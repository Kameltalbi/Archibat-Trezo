import { NextRequest, NextResponse } from "next/server";
import { canView, isRole } from "@/lib/access";
import { permissionAllowed } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { getTenantContext } from "@/lib/tenant";
import { openingBlocksMovement } from "@/lib/treasury";

function day(value: unknown) {
  const text = String(value ?? "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) throw new Error("Date invalide.");
  return new Date(`${text}T00:00:00.000Z`);
}

function iso(value: Date) {
  return value.toISOString().slice(0, 10);
}

function tunisToday() {
  const text = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Tunis", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  return new Date(`${text}T00:00:00.000Z`);
}

function canWriteSales(tenant: { role: string; access: Parameters<typeof permissionAllowed>[1] }) {
  return isRole(tenant.role) && permissionAllowed(tenant.role, tenant.access, "sales:write");
}

const include = { project: { select: { name: true } }, client: { select: { name: true } } } as const;

function present(row: { id: string; label: string; projectId: string | null; clientId: string | null; amountMillimes: number; plannedDate: Date; status: "PLANNED" | "COLLECTED"; collectedAt: Date | null; project: { name: string } | null; client: { name: string } | null }) {
  return {
    id: row.id,
    label: row.label,
    projectId: row.projectId,
    projectName: row.project?.name ?? null,
    clientId: row.clientId,
    clientName: row.client?.name ?? null,
    amountMillimes: row.amountMillimes,
    plannedDate: iso(row.plannedDate),
    status: row.status,
    collectedAt: row.collectedAt ? iso(row.collectedAt) : null,
  };
}

async function ownedClient(organizationId: string, clientId: string | null) {
  if (!clientId) return null;
  const client = await prisma.client.findFirst({ where: { id: clientId, organizationId }, select: { id: true, name: true } });
  if (!client) throw new Error("Client introuvable.");
  return client;
}

async function ownedProject(organizationId: string, projectId: string | null) {
  if (!projectId) return null;
  const project = await prisma.project.findFirst({ where: { id: projectId, organizationId }, select: { id: true, name: true } });
  if (!project) throw new Error("Projet introuvable.");
  return project;
}

export async function GET(request: NextRequest) {
  const tenant = await getTenantContext(request);
  if (!tenant) return NextResponse.json({ error: "Authentification requise" }, { status: 401 });
  if (!canView(tenant.access, "sales")) return NextResponse.json({ error: "Action non autorisée" }, { status: 403 });
  const [rows, preferences] = await Promise.all([
    prisma.expectedReceipt.findMany({ where: { organizationId: tenant.organizationId }, include, orderBy: { plannedDate: "asc" } }),
    prisma.organizationPreferences.findUnique({ where: { organizationId: tenant.organizationId }, select: { currency: true } }),
  ]);
  return NextResponse.json({ currency: preferences?.currency || "TND", items: rows.map(present) });
}

export async function POST(request: NextRequest) {
  const tenant = await getTenantContext(request);
  if (!tenant) return NextResponse.json({ error: "Authentification requise" }, { status: 401 });
  if (!canWriteSales(tenant)) return NextResponse.json({ error: "Action non autorisée" }, { status: 403 });
  const body = await request.json() as { items?: Record<string, unknown>[] };
  const items = Array.isArray(body.items) ? body.items : [];
  if (items.length < 1 || items.length > 4) return NextResponse.json({ error: "Enregistrez entre 1 et 4 échéances." }, { status: 400 });
  try {
    const created = [];
    for (const item of items) {
      const label = String(item.label ?? "").trim();
      const amountMillimes = Math.round(Number(item.amountMillimes));
      if (label.length < 2 || !Number.isInteger(amountMillimes) || amountMillimes <= 0) throw new Error("Indiquez un libellé et un montant TTC.");
      const id = typeof item.id === "string" && /^[A-Za-z0-9-]{8,80}$/.test(item.id) ? item.id : undefined;
      const plannedDate = day(item.plannedDate);
      const client = await ownedClient(tenant.organizationId, item.clientId ? String(item.clientId) : null);
      const project = await ownedProject(tenant.organizationId, item.projectId ? String(item.projectId) : null);
      if (id) {
        const existing = await prisma.expectedReceipt.findFirst({ where: { id, organizationId: tenant.organizationId }, include });
        if (existing) { created.push(present(existing)); continue; }
      }
      const row = await prisma.expectedReceipt.create({
        data: { id, organizationId: tenant.organizationId, label, amountMillimes, plannedDate, projectId: project?.id ?? null, clientId: client?.id ?? null },
        include,
      });
      created.push(present(row));
    }
    return NextResponse.json({ items: created }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Enregistrement impossible." }, { status: 400 });
  }
}

export async function PUT(request: NextRequest) {
  const tenant = await getTenantContext(request);
  if (!tenant) return NextResponse.json({ error: "Authentification requise" }, { status: 401 });
  if (!canWriteSales(tenant)) return NextResponse.json({ error: "Action non autorisée" }, { status: 403 });
  const body = await request.json() as Record<string, unknown>;
  const id = String(body.id ?? "");
  if (!id) return NextResponse.json({ error: "Identifiant requis." }, { status: 400 });
  try {
    const current = await prisma.expectedReceipt.findFirst({ where: { id, organizationId: tenant.organizationId }, include: { movement: true } });
    if (!current) return NextResponse.json({ error: "Échéance introuvable." }, { status: 404 });
    const label = body.label !== undefined ? String(body.label).trim() : current.label;
    const amountMillimes = body.amountMillimes !== undefined ? Math.round(Number(body.amountMillimes)) : current.amountMillimes;
    if (label.length < 2 || !Number.isInteger(amountMillimes) || amountMillimes <= 0) throw new Error("Indiquez un libellé et un montant TTC.");
    const plannedDate = body.plannedDate !== undefined ? day(body.plannedDate) : current.plannedDate;
    const client = body.clientId !== undefined ? await ownedClient(tenant.organizationId, body.clientId ? String(body.clientId) : null) : undefined;
    const project = body.projectId !== undefined ? await ownedProject(tenant.organizationId, body.projectId ? String(body.projectId) : null) : undefined;
    const collect = body.status === "COLLECTED" || current.status === "COLLECTED";
    const collectedAt = !collect ? null : body.collectedAt ? day(body.collectedAt) : current.collectedAt ?? tunisToday();
    const row = await prisma.$transaction(async (tx) => {
      let movementId = current.movementId;
      if (collect && collectedAt) {
        if (movementId) {
          await tx.financialMovement.update({ where: { id: movementId }, data: { amountMillimes, date: collectedAt, designation: `Encaissement ${label}`, status: "VALIDATED" } });
        } else {
          const accounts = await tx.financialAccount.findMany({ where: { organizationId: tenant.organizationId, active: true, type: "BANK" } });
          const eligible = accounts.filter((account) => !openingBlocksMovement(collectedAt, account.referenceDate));
          const account = eligible.find((item) => item.name === "BIAT") ?? eligible[0];
          if (account) {
            const movement = await tx.financialMovement.create({
              data: { accountId: account.id, date: collectedAt, amountMillimes, direction: "IN", status: "VALIDATED", designation: `Encaissement ${label}`, reference: current.id },
            });
            movementId = movement.id;
          }
        }
      }
      return tx.expectedReceipt.update({
        where: { id: current.id },
        data: {
          label,
          amountMillimes,
          plannedDate,
          clientId: client === undefined ? current.clientId : client?.id ?? null,
          projectId: project === undefined ? current.projectId : project?.id ?? null,
          status: collect ? "COLLECTED" : "PLANNED",
          collectedAt: collect ? collectedAt : null,
          movementId,
        },
        include,
      });
    });
    return NextResponse.json(present(row));
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Modification impossible." }, { status: 400 });
  }
}

export async function DELETE(request: NextRequest) {
  const tenant = await getTenantContext(request);
  if (!tenant) return NextResponse.json({ error: "Authentification requise" }, { status: 401 });
  if (!canWriteSales(tenant)) return NextResponse.json({ error: "Action non autorisée" }, { status: 403 });
  const id = request.nextUrl.searchParams.get("id") ?? "";
  if (!id) return NextResponse.json({ error: "Identifiant requis." }, { status: 400 });
  const current = await prisma.expectedReceipt.findFirst({ where: { id, organizationId: tenant.organizationId }, select: { id: true, movementId: true } });
  if (!current) return NextResponse.json({ ok: true });
  await prisma.$transaction(async (tx) => {
    await tx.expectedReceipt.delete({ where: { id: current.id } });
    if (current.movementId) await tx.financialMovement.delete({ where: { id: current.movementId } });
  });
  return NextResponse.json({ ok: true });
}
