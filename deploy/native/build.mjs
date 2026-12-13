// Executed only as finbatbuild, with an isolated restored database.
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
if (!new URL(process.env.DATABASE_URL).pathname.startsWith('/finbat_check_')) throw new Error('Tests require an isolated database');
for (const args of [['run', 'db:generate'], ['run', 'lint'], ['test'], ['run', 'build']]) {
  const result = spawnSync('/usr/local/bin/npm', args, { stdio: 'inherit', env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1', NODE_OPTIONS: '--max-old-space-size=1024' } });
  if (result.status !== 0) process.exit(result.status || 1);
}
writeFileSync('.build-verified', new URL(process.env.DATABASE_URL).pathname, { mode: 0o600 });
