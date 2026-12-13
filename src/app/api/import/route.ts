import { NextRequest, NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { parse } from "csv-parse/sync";
import { prisma } from "@/lib/prisma";
import { canEdit } from "@/lib/access";
import { getTenantContext } from "@/lib/tenant";

function normalize(value: unknown) {
  return String(value ?? "").trim().toLowerCase();
}

export async function POST(request: NextRequest) {
  const tenant = await getTenantContext(request);
  if (!tenant) return NextResponse.json({ error: "Authentification requise" }, { status: 401 });
  if (!canEdit(tenant.access, "settings")) return NextResponse.json({ error: "Action non autorisée" }, { status: 403 });

  const form = await request.formData();
  const file = form.get("file");
  const type = String(form.get("type") ?? "clients");
  const action = String(form.get("action") ?? "preview");
  if (type === "softfacture-invoices") {
    return NextResponse.json({ error: "L’import des factures SoftFacture sera disponible après adaptation de son format réel." }, { status: 501 });
  }
  if (!(file instanceof File)) return NextResponse.json({ error: "Fichier requis" }, { status: 400 });

  const name = file.name.toLowerCase();
  let rows: Record<string, unknown>[] = [];

  try {
    if (name.endsWith(".csv")) {
      rows = parse(await file.text(), { columns: true, skip_empty_lines: true, trim: true }) as Record<string, unknown>[];
    } else if (name.endsWith(".xlsx") || name.endsWith(".xlsm")) {
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(await file.arrayBuffer());
      const worksheet = workbook.worksheets[0];
      if (!worksheet) return NextResponse.json({ error: "La feuille Excel ne contient aucune donnée" }, { status: 400 });
      const headers = (worksheet.getRow(1).values as unknown[]).slice(1).map((value) => String(value ?? "").trim());
      rows = worksheet.getSheetValues().slice(2).filter(Array.isArray).map((values: unknown) => {
        const row: Record<string, unknown> = {};
        headers.forEach((header, index) => { row[header] = (values as unknown[])[index + 1] ?? ""; });
        return row;
      });
    } else {
      return NextResponse.json({ error: "Format non pris en charge. Utilisez CSV, XLS ou XLSX." }, { status: 400 });
    }
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Impossible de lire le fichier" }, { status: 400 });
  }

  const normalizedRows = rows.map((row) => ({
    name: String(row.name ?? row.nom ?? row.Name ?? row.Nom ?? "").trim(),
    taxId: row.taxId ? String(row.taxId) : row.matricule ? String(row.matricule) : null,
    email: row.email ? String(row.email) : row.Email ? String(row.Email) : null,
    phone: row.phone ? String(row.phone) : row.telephone ? String(row.telephone) : null,
  })).filter((row) => row.name);

  const existing = type === "clients"
    ? await prisma.client.findMany({ where: { organizationId: tenant.organizationId }, select: { name: true } })
    : await prisma.activity.findMany({ where: { organizationId: tenant.organizationId }, select: { name: true } });
  const existingNames = new Set(existing.map((item) => normalize(item.name)));
  const duplicates = normalizedRows.filter((row) => existingNames.has(normalize(row.name))).length;
  const errors = normalizedRows.length === 0 ? ["Aucune ligne valide détectée"] : [];

  if (action !== "validate") {
    return NextResponse.json({ preview: normalizedRows.slice(0, 20), duplicates, errors, total: normalizedRows.length });
  }

  let imported = 0;
  for (const [index, row] of normalizedRows.entries()) {
    if (existingNames.has(normalize(row.name))) continue;
    try {
      if (type === "clients") {
        await prisma.client.create({ data: { organizationId: tenant.organizationId, name: row.name, taxId: row.taxId, email: row.email, phone: row.phone } });
      } else if (type === "activities") {
        await prisma.activity.create({ data: { organizationId: tenant.organizationId, name: row.name } });
      } else {
        errors.push(`Ligne ${index + 2}: type d'import non pris en charge`);
        continue;
      }
      existingNames.add(normalize(row.name));
      imported += 1;
    } catch (error) {
      errors.push(`Ligne ${index + 2}: ${error instanceof Error ? error.message : "Erreur d'import"}`);
    }
  }

  await prisma.auditLog.create({ data: { organizationId: tenant.organizationId, userId: tenant.userId, operation: "IMPORT", entityType: type, entityId: "batch", newValue: { imported, duplicates, errors } } });
  return NextResponse.json({ imported, duplicates, errors, preview: normalizedRows.slice(0, 20) });
}
