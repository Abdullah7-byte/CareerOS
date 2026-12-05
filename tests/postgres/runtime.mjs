import EmbeddedPostgres from "embedded-postgres";
import { createServer } from "node:net";
import { mkdtemp, readdir, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";

export const migrations = new URL("../../supabase/migrations/", import.meta.url);
export const versions = (await readdir(migrations)).filter((name) => name.endsWith(".sql")).sort();
export const sqlFile = (name) => readFile(new URL(name, migrations), "utf8");
export const historical = (ref, name) =>
  execFileSync("git", ["show", ref + ":supabase/migrations/" + name], { encoding: "utf8" });
export const august = versions.filter((name) => name.startsWith("202608"));
export const november = "20261122000000_application_reliability_and_auditability.sql";

export async function availablePort() {
  const socket = createServer();
  await new Promise((resolve, reject) => socket.once("error", reject).listen(0, "127.0.0.1", resolve));
  const { port } = socket.address();
  await new Promise((resolve) => socket.close(resolve));
  return port;
}

export async function cluster() {
  const port = await availablePort();
  const password = randomBytes(24).toString("hex");
  const directory = await mkdtemp(join(tmpdir(), "careeros-pg-"));
  const pg = new EmbeddedPostgres({
    databaseDir: directory,
    user: "postgres",
    password,
    port,
    persistent: false,
    postgresFlags: ["-h", "127.0.0.1", "-k", directory],
    onLog() {},
  });
  await pg.initialise();
  await pg.start();
  const connect = async (db = "postgres") => {
    const client = pg.getPgClient(db, "127.0.0.1");
    await client.connect();
    return client;
  };
  const admin = await connect();
  try {
    await admin.query("create role anon; create role authenticated; create role service_role bypassrls");
  } finally {
    await admin.end();
  }
  return { pg, port, password, connect };
}

// The database-only suite supplies the small Supabase Auth surface used by the
// migrations. PostgreSQL itself enforces grants, RLS, transactions and locking.
export const authFixture = `
    create schema auth;
    create table auth.users(id uuid primary key, raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    grant usage on schema auth to authenticated, anon;
`;

export async function migrate(client, names) {
  for (const name of names) {
    try {
      await client.query(await sqlFile(name));
    } catch (error) {
      throw new Error("Migration failed: " + name, { cause: error });
    }
  }
}
