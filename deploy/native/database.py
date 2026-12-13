#!/usr/bin/env python3
"""Manage FinBat credentials without printing secrets or placing them in argv."""
import json
import os
import pathlib
import secrets
import re
import subprocess
import sys
from urllib.parse import urlsplit, unquote

BASE = pathlib.Path('/var/www/finbat/shared')

def inspect(name):
    return json.loads(subprocess.check_output(['docker', 'inspect', name]))[0]

def target():
    config = json.loads((BASE / 'database-admin.json').read_text())
    name = unquote(urlsplit(config['original_url']).path.lstrip('/'))
    if not re.fullmatch(r'[A-Za-z0-9_]+', name):
        raise SystemExit('Unsupported production database name: review required')
    return name

def psql(sql, database=None):
    database = database or target()
    subprocess.run(['docker', 'exec', '-i', 'deploy-db-1', 'psql', '-X', '-v', 'ON_ERROR_STOP=1', '-U', 'archibat', '-d', database], input=sql.encode(), check=True, stdout=subprocess.DEVNULL)

def write_env(path, values, owner=None):
    path = pathlib.Path(path)
    # Replace atomically so resuming a failed preparation cannot follow a user-created symlink.
    temporary = path.with_suffix(path.suffix + '.new')
    fd = os.open(temporary, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, 'w') as handle:
        handle.write(''.join(f'{key}={json.dumps(value)}\n' for key, value in values.items()))
    os.replace(temporary, path)
    os.chmod(path, 0o640)
    if owner:
        import pwd
        user = pwd.getpwnam(owner)
        os.chown(path, 0, user.pw_gid)

def source_env():
    return dict(item.split('=', 1) for item in inspect('deploy-app-1')['Config']['Env'] if '=' in item)

def db_address():
    networks = inspect('deploy-db-1')['NetworkSettings']['Networks']
    return networks['deploy_internal']['IPAddress']

def grants(database):
    psql('GRANT CONNECT ON DATABASE "' + database + '" TO finbat_runtime;', database)
    psql('GRANT USAGE ON SCHEMA public TO finbat_runtime; GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO finbat_runtime; GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO finbat_runtime; ALTER DEFAULT PRIVILEGES FOR ROLE archibat IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO finbat_runtime; ALTER DEFAULT PRIVILEGES FOR ROLE archibat IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO finbat_runtime;', database)

mode = sys.argv[1]
if mode == 'setup':
    credentials = BASE / 'database-admin.json'
    if not credentials.exists():
        env = source_env()
        credentials.write_text(json.dumps({'original_url': env['DATABASE_URL'], 'runtime_password': secrets.token_hex(32)}))
        os.chmod(credentials, 0o600)
    config = json.loads(credentials.read_text())
    password = config['runtime_password']  # hexadecimal only, safe for the SQL literal
    psql("DO $$ BEGIN IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='finbat_runtime') THEN CREATE ROLE finbat_runtime LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION; END IF; END $$; ALTER ROLE finbat_runtime PASSWORD '" + password + "';")
    database = target()
    (BASE / 'database-name').write_text(database + '\n')
    os.chmod(BASE / 'database-name', 0o600)
    grants(database)
    env = {k: v for k, v in source_env().items() if k.startswith(('AUTH_', 'NEXTAUTH_', 'FINBAT_', 'SMTP_', 'MAIL_')) or k in ('RESEND_API_KEY',)}
    env.update(DATABASE_URL=f'postgresql://finbat_runtime:{password}@{db_address()}:5432/{database}?schema=public', AUTH_URL='https://finbat.archibat.info', NEXTAUTH_URL='https://finbat.archibat.info', AUTH_TRUST_HOST='true', NODE_ENV='production')
    write_env(BASE / 'runtime.env', env, 'finbat')
elif mode == 'test-env':
    name, destination = sys.argv[2:4]
    if not name.startswith('finbat_check_') or not name.replace('_', '').isalnum():
        raise SystemExit('Invalid isolated database name')
    password = secrets.token_hex(32)
    psql(f"CREATE ROLE {name} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION PASSWORD '{password}'; GRANT CONNECT ON DATABASE {name} TO {name};", name)
    psql(f'GRANT USAGE ON SCHEMA public TO {name}; GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO {name}; GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO {name};', name)
    url = f'postgresql://{name}:{password}@{db_address()}:5432/{name}?schema=public'
    write_env(destination, {'DATABASE_URL': url, 'AUTH_SECRET': secrets.token_hex(32), 'AUTH_URL': 'https://finbat.archibat.info', 'AUTH_TRUST_HOST': 'true'}, 'finbatbuild')
elif mode == 'grants':
    grants(target())
elif mode == 'validate-target':
    assert (BASE / 'database-name').read_text().strip() == target(), 'Database target mismatch'
    active = unquote(urlsplit(source_env()['DATABASE_URL']).path.lstrip('/'))
    assert active == target(), 'Active Docker database has changed: review required'
else:
    raise SystemExit('Unknown operation')
