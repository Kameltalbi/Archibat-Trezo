// Final read-only production checks for the dependency security update.
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
const release = process.argv[2];
const require = createRequire(`${release}/package.json`);
const { PrismaClient } = require('@prisma/client');
const ExcelJS = require('exceljs');
const { encode } = await import(pathToFileURL(require.resolve('next-auth/jwt')).href);
const prisma = new PrismaClient();
function assert(value, message) { if (!value) throw new Error(message); }
try {
  const user = await prisma.user.findFirst({ where: { active: true, role: 'ADMIN', organization: { active: true } }, select: { id: true, email: true, organizationId: true } });
  assert(user, 'Active administrator required');
  const cookieName = '__Secure-authjs.session-token';
  const token = await encode({ token: { sub: user.id, email: user.email, role: 'ADMIN', organizationId: user.organizationId }, secret: process.env.AUTH_SECRET, salt: cookieName, maxAge: 300 });
  const headers = { Cookie: `${cookieName}=${token}` };
  const get = path => fetch(`https://finbat.archibat.info${path}`, { headers, signal: AbortSignal.timeout(20000) });
  const session = await get('/api/auth/session');
  assert(session.ok && (await session.json())?.user?.email === user.email, 'Authenticated session failed');
  const summary = await get('/api/v1/summary');
  assert(summary.ok, 'Financial summary failed');
  await summary.arrayBuffer();
  const clientsBefore = await prisma.client.count({ where: { organizationId: user.organizationId } });
  const exported = await get('/api/export/clients?format=xlsx');
  assert(exported.ok, `XLSX export failed: ${exported.status}`);
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(await exported.arrayBuffer());
  assert(workbook.worksheets.length === 1 && workbook.worksheets[0].rowCount > 0, 'Invalid exported workbook');
  const preview = new ExcelJS.Workbook();
  preview.addWorksheet('Clients').addRows([['nom'], ['Contrôle de compatibilité FinBât']]);
  const form = new FormData();
  form.set('file', new Blob([await preview.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), 'controle.xlsx');
  form.set('type', 'clients');
  form.set('action', 'preview'); // Never validate/import rows into production.
  const response = await fetch('https://finbat.archibat.info/api/import', { method: 'POST', headers, body: form, signal: AbortSignal.timeout(20000) });
  assert(response.ok, `XLSX preview failed: ${response.status}`);
  const body = await response.json();
  assert(body.total === 1 && body.errors.length === 0, 'Unexpected import preview');
  assert(await prisma.client.count({ where: { organizationId: user.organizationId } }) === clientsBefore, 'Preview changed client count');
  console.log('PASS: HTTPS, authenticated session, financial summary, XLSX export and preview; no client created');
  console.log(`Deployed lock SHA256: ${createHash('sha256').update(readFileSync(`${release}/package-lock.json`)).digest('hex')}`);
} finally {
  await prisma.$disconnect();
}
