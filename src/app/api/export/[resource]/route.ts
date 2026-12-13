import { NextRequest, NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { prisma } from "@/lib/prisma";
import { canView, type PageId } from "@/lib/access";
import { getTenantContext } from "@/lib/tenant";

async function excel(rows: Array<Record<string, unknown>>, filename: string) {
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet(filename);
  if (rows.length === 0) {
    worksheet.addRow(["Aucune donnée"]);
  } else {
    worksheet.columns = Object.keys(rows[0]).map((key) => ({ header: key, key, width: Math.max(12, key.length + 4) }));
    rows.forEach((row) => worksheet.addRow(row));
  }
  const buffer = await workbook.xlsx.writeBuffer();
  return new NextResponse(buffer, { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename="${filename}.xlsx"` } });
}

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
  const pageByResource: Record<string, PageId> = { clients: "clients", sales: "sales", invoices: "collections", payments: "collections", expenses: "expenses", treasury: "treasury" };
  const page = pageByResource[resource];
  if (!page || !canView(tenant.access, page)) return NextResponse.json({ error: "Action non autorisée" }, { status: 403 });
  const format = request.nextUrl.searchParams.get("format") === "xlsx" ? "xlsx" : "csv";
  const start = request.nextUrl.searchParams.get("start");
  const end = request.nextUrl.searchParams.get("end");
  const dateFilter = (field: "saleDate" | "issueDate" | "commitmentDate") => {
    const filter: Record<string, Date> = {};
    if (start) filter.gte = new Date(`${start}T00:00:00.000Z`);
    if (end) filter.lte = new Date(`${end}T23:59:59.999Z`);
    return Object.keys(filter).length ? { [field]: filter } : {};
  };
  const output = (rows: Array<Record<string, unknown>>, filename: string) => format === "xlsx" ? excel(rows, filename) : Promise.resolve(csv(rows, filename));

  if (resource === "sales") {
    const rows = await prisma.sale.findMany({ where: { organizationId: tenant.organizationId, ...dateFilter("saleDate") }, include: { client: true, project: true } });
    return output(rows.map((row) => ({ id: row.id, date: row.saleDate.toISOString().slice(0, 10), designation: row.designation, client: row.client?.name ?? "—", projet: row.project?.name ?? "—", ht_millimes: row.htMillimes, ttc_millimes: row.ttcMillimes, statut: row.status })), "ventes");
  }
  if (resource === "invoices") {
    const rows = await prisma.invoice.findMany({ where: { organizationId: tenant.organizationId, ...dateFilter("issueDate") }, include: { client: true } });
    return output(rows.map((row) => ({ id: row.id, numero: row.number, date: row.issueDate.toISOString().slice(0, 10), echeance: row.dueDate.toISOString().slice(0, 10), client: row.client?.name ?? "—", ttc_millimes: row.ttcMillimes, encaisse_millimes: row.receivedMillimes, statut: row.status })), "creances");
  }
  if (resource === "clients") {
    const rows = await prisma.client.findMany({ where: { organizationId: tenant.organizationId }, orderBy: { name: "asc" } });
    return output(rows.map((row) => ({ id: row.id, nom: row.name, matricule_fiscal: row.taxId ?? "", email: row.email ?? "", telephone: row.phone ?? "", actif: row.active })), "clients");
  }
  if (resource === "payments") {
    const rows = await prisma.payment.findMany({ where: { invoice: { organizationId: tenant.organizationId } }, include: { invoice: true, account: true }, orderBy: { date: "desc" } });
    const filtered = rows.filter((row) => (!start || row.date >= new Date(`${start}T00:00:00.000Z`)) && (!end || row.date <= new Date(`${end}T23:59:59.999Z`)));
    return output(filtered.map((row) => ({ id: row.id, date: row.date.toISOString().slice(0, 10), facture: row.invoice.number, montant_millimes: row.amountMillimes, mode: row.method, compte: row.account?.name ?? "", reference: row.reference ?? "", statut: row.status })), "encaissements");
  }
  if (resource === "treasury") {
    const accounts = await prisma.financialAccount.findMany({ where: { organizationId: tenant.organizationId }, include: { movements: true } });
    const filteredAccounts = accounts.map((account) => ({ id: account.id, compte: account.name, type: account.type, solde_initial_millimes: account.initialMillimes, date_reference: account.referenceDate.toISOString().slice(0, 10), actif: account.active }));
    const movements = await prisma.financialMovement.findMany({ where: { account: { organizationId: tenant.organizationId } }, include: { account: true }, orderBy: { date: "desc" } });
    const filteredMovements = movements.filter((row) => (!start || row.date >= new Date(`${start}T00:00:00.000Z`)) && (!end || row.date <= new Date(`${end}T23:59:59.999Z`))).map((row) => ({ id: row.id, compte: row.account.name, date: row.date.toISOString().slice(0, 10), designation: row.designation, montant_millimes: row.amountMillimes, sens: row.direction, statut: row.status }));
    return output([...filteredAccounts, { separator: "MOUVEMENTS" }, ...filteredMovements], "tresorerie");
  }
  if (resource === "expenses") {
    const rows = await prisma.expense.findMany({ where: { organizationId: tenant.organizationId, ...dateFilter("commitmentDate") }, include: { category: true, project: true } });
    return output(rows.map((row) => ({ id: row.id, designation: row.designation, categorie: row.category.name, projet: row.project?.name ?? "", a_decaisser_millimes: row.toPayMillimes, paye_millimes: row.paidMillimes, statut: row.status })), "depenses");
  }
  return NextResponse.json({ error: "Ressource inconnue" }, { status: 404 });
}
