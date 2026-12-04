import { PGlite } from "@electric-sql/pglite";

/**
 * The database the access tests run against.
 *
 * - Default: PGlite, an in-memory Postgres, so `npm run check` needs nothing installed.
 * - With TEST_DATABASE_URL set (CI does this): a real Postgres server. This proves the
 *   migration and rules behave the same on the engine Supabase actually runs, and lets us
 *   test things PGlite can't, such as two requests racing for the last free seat.
 *
 * The URL must point at a throwaway database: the tests drop and recreate its schemas.
 */
export interface TestDb {
  query<T extends object = Record<string, unknown>>(
    sql: string,
    params?: unknown[],
  ): Promise<{ rows: T[] }>;
  exec(sql: string): Promise<unknown>;
  close(): Promise<void>;
}

export const REAL_POSTGRES_URL = process.env.TEST_DATABASE_URL;

export async function openTestDb(): Promise<TestDb> {
  if (!REAL_POSTGRES_URL) {
    const db = new PGlite();
    return {
      query: (sql, params) => db.query(sql, params),
      exec: (sql) => db.exec(sql),
      close: () => db.close(),
    };
  }
  const client = await connect(REAL_POSTGRES_URL);
  await client.exec(`
    drop schema if exists public cascade;
    drop schema if exists auth cascade;
    drop schema if exists app_hidden cascade;
    create schema public;`);
  return client;
}

/** A plain connection to the real Postgres server (for tests that need two at once). */
export async function connect(url: string): Promise<TestDb> {
  const { default: pg } = await import("pg");
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  return {
    query: async (sql, params) => {
      const result = await client.query(sql, params);
      return { rows: result.rows };
    },
    exec: (sql) => client.query(sql),
    close: () => client.end(),
  };
}

/** Stand-ins for what Supabase provides: its API roles (anon, authenticated, and the
 * server's service_role, which bypasses RLS) and auth.uid() / auth.jwt(). */
export const AUTH_STUB = `
  do $$
  begin
    if not exists (select 1 from pg_roles where rolname = 'anon') then
      create role anon nologin;
    end if;
    if not exists (select 1 from pg_roles where rolname = 'authenticated') then
      create role authenticated nologin;
    end if;
    if not exists (select 1 from pg_roles where rolname = 'service_role') then
      create role service_role nologin bypassrls;
    end if;
  end $$;
  create schema auth;
  create function auth.jwt() returns jsonb language sql stable as
    $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(auth.jwt() ->> 'sub', '')::uuid $$;
  grant usage on schema auth to anon, authenticated;
  -- Like hosted Supabase: every new function in public is executable by the API roles
  -- unless the migration takes that away. The tests prove ours does.
  alter default privileges in schema public grant execute on functions to anon, authenticated;`;

/** Supabase grants table access to its API roles; RLS then decides which rows. */
export const API_GRANTS = `
  grant usage on schema public to anon, authenticated, service_role;
  grant select on all tables in schema public to anon, authenticated;
  grant all on all tables in schema public to service_role;`;
