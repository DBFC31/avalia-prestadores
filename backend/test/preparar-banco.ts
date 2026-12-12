// Executado uma vez antes dos testes: cria o banco de teste (se preciso) e aplica as migrações.
import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";

export default async function () {
  const url = new URL(process.env.DATABASE_URL!);
  const nomeBanco = url.pathname.slice(1);

  const admin = new URL(url);
  admin.pathname = "/postgres";
  const cliente = new pg.Client({ connectionString: admin.toString() });
  try {
    await cliente.connect();
  } catch (e) {
    throw new Error(`Não foi possível conectar ao PostgreSQL (${(e as Error).message}). Suba o banco antes dos testes: npm run db:up`);
  }
  const existe = await cliente.query("select 1 from pg_database where datname = $1", [nomeBanco]);
  if (existe.rowCount === 0) {
    try {
      await cliente.query(`create database "${nomeBanco}"`);
    } catch (e) {
      throw new Error(
        `Não foi possível criar o banco de teste "${nomeBanco}" (${(e as Error).message}). ` +
          `Crie-o manualmente: CREATE DATABASE ${nomeBanco} OWNER ${url.username};`,
      );
    }
  }
  await cliente.end();

  const pool = new pg.Pool({ connectionString: url.toString() });
  await migrate(drizzle(pool), { migrationsFolder: fileURLToPath(new URL("../drizzle", import.meta.url)) });
  await pool.end();
}
