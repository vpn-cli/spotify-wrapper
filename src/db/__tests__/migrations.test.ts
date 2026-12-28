// @vitest-environment node
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { getTableConfig, PgTable } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';
import * as schema from '../schema';

const folder = join(process.cwd(), 'drizzle');
const read = (file: string) => readFileSync(join(folder, file), 'utf8');
const { entries } = JSON.parse(read('meta/_journal.json')) as { entries: { idx: number; tag: string }[] };
const tables = Object.values(schema).flatMap((value) => (value instanceof PgTable ? [value as PgTable] : []));

describe('database files in drizzle/', () => {
  it('describe the same tables and columns as src/db/schema.ts (run "npm run db:generate" after a change)', () => {
    const last = entries.at(-1)!;
    const snapshot = JSON.parse(read(`meta/${String(last.idx).padStart(4, '0')}_snapshot.json`));
    const shape = (columns: { name: string; type: string; notNull: boolean }[]) =>
      columns.map((c) => `${c.name} ${c.type}${c.notNull ? ' not null' : ''}`).sort();

    const inFiles = Object.values<any>(snapshot.tables).map((t) => [t.name, shape(Object.values(t.columns))]);
    const inCode = tables.map(getTableConfig).map((t) => [
      t.name,
      shape(t.columns.map((c) => ({ name: c.name, type: c.getSQLType(), notNull: c.notNull }))),
    ]);
    expect(Object.fromEntries(inFiles)).toEqual(Object.fromEntries(inCode));
  });

  it('the first one can run on a database that has the tables already', () => {
    const creates = read(`${entries[0].tag}.sql`).match(/^CREATE .*/gm)!;
    expect(creates.length).toBeGreaterThan(0);
    for (const line of creates) expect(line).toContain('IF NOT EXISTS');
  });
});
