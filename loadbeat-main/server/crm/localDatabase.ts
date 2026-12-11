// Node.js development/test adapter. Production uses the native Cloudflare D1 binding.
import { DatabaseSync } from 'node:sqlite';
import type { D1Database, D1PreparedStatement, D1Result } from '@cloudflare/workers-types';
export function localCRMDatabase(filename: string, migrations: { name: string; sql: string }[]) {
  const sqlite = new DatabaseSync(filename);
  sqlite.exec('PRAGMA foreign_keys=ON;CREATE TABLE IF NOT EXISTS d1_migrations(id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT UNIQUE,applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP);');
  for (const migration of migrations) {
    if (!sqlite.prepare('SELECT id FROM d1_migrations WHERE name=?').get(migration.name)) {
      sqlite.exec('BEGIN');
      try {
        sqlite.exec(migration.sql);
        sqlite.prepare('INSERT INTO d1_migrations(name) VALUES(?)').run(migration.name);
        sqlite.exec('COMMIT');
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    }
  }
  const prepare = (sql: string, args: unknown[] = []): D1PreparedStatement => {
    const execute = () => {
      const statement = sqlite.prepare(sql);
      if (statement.columns().length) return { results: statement.all(...(args as any[])), changes: 0 };
      const info = statement.run(...(args as any[]));
      return { results: [], changes: Number(info.changes) };
    };
    const statement: D1PreparedStatement = {
      bind: (...values: unknown[]) => prepare(sql, values),
      async first<T>(column?: string): Promise<T | null> {
        const row = execute().results[0];
        return (row ? (column ? row[column] : row) : null) as T | null;
      },
      async all<T>(): Promise<D1Result<T>> {
        const result = execute();
        return {
          success: true,
          results: result.results as T[],
          meta: { duration: 0, changes: result.changes, last_row_id: 0, changed_db: result.changes > 0, size_after: 0, rows_read: result.results.length, rows_written: result.changes },
        };
      },
      async run<T>(): Promise<D1Result<T>> {
        return statement.all<T>();
      },
      async raw(options?: { columnNames?: boolean }): Promise<any> {
        const rows = execute().results;
        const values = rows.map((row) => Object.values(row));
        return options?.columnNames ? [Object.keys(rows[0] || {}), ...values] : values;
      },
    };
    return statement;
  };
  const database: D1Database = {
    prepare,
    async batch<T>(statements: D1PreparedStatement[]) {
      sqlite.exec('BEGIN');
      try {
        const results: D1Result<T>[] = [];
        for (const statement of statements) results.push(await statement.all<T>());
        sqlite.exec('COMMIT');
        return results;
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    },
    async exec(sql) {
      sqlite.exec(sql);
      return { count: 1, duration: 0 };
    },
    withSession() {
      throw Error('D1 sessions are provided by the production D1 binding.');
    },
    async dump() {
      throw Error('Use a database export for backups.');
    },
  };
  return { database, close: () => sqlite.close() };
}
