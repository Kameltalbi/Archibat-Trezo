// Read-only checks. The short-lived test session is never printed or written to disk.
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
const release = process.argv[2];
const base = process.argv[3] || 'https://finbat.archibat.info';
const require = createRequire(`${release}/package.json`);
const { PrismaClient } = require('@prisma/client');
const { encode, getToken } = await import(pathToFileURL(require.resolve('next-auth/jwt')).href);
const prisma = new PrismaClient();
const cookieName = '__Secure-authjs.session-token';
function assert(value, message) { if (!value) throw new Error(message); }
async function request(path, cookie) {
  return fetch(base + path, { headers: { Host: 'finbat.archibat.info', 'X-Forwarded-Proto': 'https', ...(cookie ? { Cookie: cookie } : {}) }, signal: AbortSignal.timeout(20000), redirect: 'manual' });
}
try {
  for (const path of ['/connexion', '/', '/manifest.webmanifest', '/sw.js', '/icons/icon-192.png']) {
    const response = await request(path);
    assert(response.ok, `${path}: ${response.status}`);
    await response.arrayBuffer();
    console.log(`Public ${path}: ${response.status}`);
  }
  assert((await request('/api/v1/summary')).status === 401, 'Anonymous summary must be denied');
  const csrf = await request('/api/auth/csrf');
  const cookies = csrf.headers.getSetCookie();
  assert(cookies.some(c => c.startsWith('__Host-authjs.csrf-token=') && /HttpOnly/i.test(c) && /Secure/i.test(c) && /SameSite=Lax/i.test(c)), 'Secure CSRF cookie expected');
  console.log('Anonymous access denied; Secure/HttpOnly/SameSite cookies verified');
  const user = await prisma.user.findFirst({ where: { active: true, role: 'ADMIN', organization: { active: true } }, select: { id: true, name: true, email: true, role: true, organizationId: true } });
  assert(user, 'Active administrator required for read-only verification');
  const token = await encode({ token: { sub: user.id, name: user.name, email: user.email, role: user.role, organizationId: user.organizationId }, secret: process.env.AUTH_SECRET, salt: cookieName, maxAge: 300 });
  const cookie = `${cookieName}=${token}`;
  assert((await getToken({ req: { headers: new Headers({ cookie }) }, secret: process.env.AUTH_SECRET, secureCookie: true }))?.sub === user.id, 'Local session token round-trip failed');
  const session = await request('/api/auth/session', cookie);
  assert(session.ok && (await session.json())?.user?.email === user.email, 'Auth.js session validation failed');
  assert(session.headers.getSetCookie().some(c => c.startsWith(`${cookieName}=`) && /HttpOnly/i.test(c) && /Secure/i.test(c) && /SameSite=Lax/i.test(c)), 'Secure session cookie expected');
  console.log('Auth.js session validated; Secure/HttpOnly/SameSite session cookie verified');
  const accessResponse = await request('/api/v1/access', cookie);
  assert(accessResponse.ok, `Authenticated access failed (${accessResponse.status})`);
  const access = await accessResponse.json();
  for (const [resource, page] of [['summary', 'dashboard'], ['sales?vue=liste', 'sales'], ['invoices?vue=liste', 'collections'], ['expenses?vue=liste', 'expenses'], ['movements?vue=liste', 'treasury'], ['clients', 'clients'], ['users', null]]) {
    const response = await request(`/api/v1/${resource}`, cookie);
    const allowed = page === null || access.access[page]?.view;
    assert(response.status === (allowed ? 200 : 403), `${resource}: unexpected ${response.status}`);
    const body = await response.json();
    if (resource === 'summary' && response.ok) console.log(`Summary SHA256: ${createHash('sha256').update(JSON.stringify(body)).digest('hex')}`);
    console.log(`Authenticated ${resource}: ${response.status}`);
  }
  for (const path of ['/tableau-de-bord', '/ventes', '/recouvrement', '/depenses', '/tresorerie', '/clients', '/parametres', '/plateforme']) {
    const response = await request(path, cookie);
    assert(response.ok, `${path}: ${response.status}`);
    await response.arrayBuffer();
    console.log(`Page ${path}: ${response.status}`);
  }
  console.log('Read-only smoke checks passed. Password login and visual browser interactions require separate verification.');
} finally {
  await prisma.$disconnect();
}
