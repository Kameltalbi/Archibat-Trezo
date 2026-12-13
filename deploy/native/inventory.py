#!/usr/bin/env python3
"""Read-only row counts and numeric totals. Output contains no user identifiers."""
import json
import subprocess
import pathlib
import re

database = pathlib.Path('/var/www/finbat/shared/database-name').read_text().strip()
assert re.fullmatch(r'[A-Za-z0-9_]+', database)

def query(sql):
    return subprocess.check_output(['docker', 'exec', '-i', 'deploy-db-1', 'psql', '-X', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-U', 'archibat', '-d', database], input=sql.encode()).decode().strip()

columns = json.loads(query("SELECT json_agg(t) FROM (SELECT table_name,column_name,data_type FROM information_schema.columns WHERE table_schema='public' ORDER BY table_name,ordinal_position) t"))
tables = {}
for c in columns:
    tables.setdefault(c['table_name'], []).append(c)
result = {}
for table, cols in tables.items():
    fields = ["'count',count(*)"]
    for col in cols:
        if col['data_type'] in ('integer', 'bigint', 'smallint', 'numeric'):
            name = col['column_name']
            fields.append(f"'{name}',coalesce(sum(\"{name}\"),0)")
    result[table] = json.loads(query('SELECT json_build_object(' + ','.join(fields) + f') FROM "{table}"'))
print(json.dumps(result, sort_keys=True, indent=2))
