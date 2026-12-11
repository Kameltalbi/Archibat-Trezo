import { NextRequest, NextResponse } from "next/server";
import { parse } from "csv-parse/sync";
import { prisma } from "@/lib/prisma";
import { getTenantContext } from "@/lib/tenant";

export async function POST(request: NextRequest) {
  const tenant = await getTenantContext(request);
  if (!tenant) return NextResponse.json({ error: "Authentification requise" }, { status: 401 });
  const form = await request.formData();
  const file = form.get("file");
  const type = String(form.get("type") ?? "clients");
  if (!(file instanceof File)) return NextResponse.json({ error: "Fichier requis" }, { status: 400 });

  const text = await file.text();
  const rows = parse(text, { columns: true, skip_empty_lines: true, trim: true }) as Record<string, string>[];
  let imported = 0;
  const errors: string[] = [];

  for (const [index, row] of rows.entries()) {
    try {
      if (type === "clients") {
        await prisma.client.create({ data: { organizationId: tenant.organizationId, name: String(row.name ?? row.nom), taxId: row.taxId ? String(row.taxId) : null, email: row.email ? String(row.email) : null, phone: row.phone ? String(row.phone) : null } });
      } else if (type === "activities") {
        await prisma.activity.create({ data: { organizationId: tenant.organizationId, name: String(row.name ?? row.nom) } });
      } else {
        errors.push(`Ligne ${index + 2}: type d'import non pris en charge`);
        break;
      }
      imported += 1;
    } catch (error) {
      errors.push(`Ligne ${index + 2}: ${error instanceof Error ? error.message : "Erreur d'import"}`);
    }
  }

  await prisma.auditLog.create({ data: { organizationId: tenant.organizationId, userId: tenant.userId, operation: "IMPORT", entityType: type, entityId: "batch", newValue: { imported, errors } } });
  return NextResponse.json({ imported, errors });
}
