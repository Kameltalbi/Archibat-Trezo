import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getTenantContext } from "@/lib/tenant";

function csv(rows: Array<Record<string, unknown>>, filename: string) {
  if (rows.length === 0) return new NextResponse("", { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${filename}.csv"` } });
  const headers = Object.keys(rows[0]);
  const escape = (value: unknown) => `"${String(value ?? "").replaceAll('"', '""')}"`;
  const text = [headers.join(","), ...rows.map((row) => headers.map((header) => escape(row[header])).join(","))].join("\n");
  return new NextResponse(text, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${filename}.csv"` } });
}

export async function GET(request: NextRequest, context: { params: Promise<{ resource: string }> }) {
  const tenant = await getTenantContext(request);
  if (!tenant) return NextResponse.json({ error: "Authentification requise" }, { status: 401 });
  const { resource } = await context.params;

  if (resource === "sales") {
    const rows = await prisma.sale.findMany({ where: { organizationId: tenant.organizationId }, include: { client: true, project: true } });
    return csv(rows.map((row) => ({ id: row.id, date: row.saleDate.toISOString().slice(0, 10), designation: row.designation, client: row.client.name, projet: row.project?.name ?? "", ht_millimes: row.htMillimes, ttc_millimes: row.ttcMillimes, statut: row.status })), "ventes");
  }
  if (resource === "invoices") {
    const rows = await prisma.invoice.findMany({ where: { organizationId: tenant.organizationId }, include: { client: true } });
    return csv(rows.map((row) => ({ id: row.id, numero: row.number, date: row.issueDate.toISOString().slice(0, 10), echeance: row.dueDate.toISOString().slice(0, 10), client: row.client.name, ttc_millimes: row.ttcMillimes, encaisse_millimes: row.receivedMillimes, statut: row.status })), "creances");
  }
  if (resource === "expenses") {
    const rows = await prisma.expense.findMany({ where: { organizationId: tenant.organizationId }, include: { category: true, project: true } });
    return csv(rows.map((row) => ({ id: row.id, designation: row.designation, categorie: row.category.name, projet: row.project?.name ?? "", a_decaisser_millimes: row.toPayMillimes, paye_millimes: row.paidMillimes, statut: row.status })), "depenses");
  }
  return NextResponse.json({ error: "Ressource inconnue" }, { status: 404 });
}
