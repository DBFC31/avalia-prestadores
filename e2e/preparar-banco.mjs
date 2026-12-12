// Cria o banco dos testes ponta a ponta, se ainda não existir. Uso: node e2e/preparar-banco.mjs
import pg from "pg";

const url = new URL(process.env.DATABASE_URL);
const nome = url.pathname.slice(1);
const admin = new URL(url);
admin.pathname = "/postgres";
const cliente = new pg.Client({ connectionString: admin.toString() });
await cliente.connect();
const existe = await cliente.query("select 1 from pg_database where datname = $1", [nome]);
if (existe.rowCount === 0) await cliente.query(`create database "${nome}"`);
await cliente.end();
