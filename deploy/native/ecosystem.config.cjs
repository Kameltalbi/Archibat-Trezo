const release = process.env.FINBAT_RELEASE;
const port = Number(process.env.FINBAT_PORT);
if (!/^\/var\/www\/finbat\/releases\/[a-zA-Z0-9._-]+$/.test(release || '') || ![3101, 3102].includes(port)) throw new Error('Invalid deployment');
module.exports = { apps: [{
  name: `finbat-${port}`,
  cwd: release,
  script: `${release}/node_modules/next/dist/bin/next`,
  args: ['start', '-H', '127.0.0.1', '-p', String(port)],
  interpreter: '/usr/local/bin/node',
  node_args: ['--env-file=/var/www/finbat/shared/runtime.env'],
  env: { NODE_ENV: 'production', NEXT_TELEMETRY_DISABLED: '1' },
  exec_mode: 'fork', instances: 1,
  max_memory_restart: '512M', restart_delay: 3000, kill_timeout: 15000,
  out_file: '/var/www/finbat/shared/logs/app.log',
  error_file: '/var/www/finbat/shared/logs/error.log',
  merge_logs: true, time: true,
}] };
