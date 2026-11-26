import { neon } from "@neondatabase/serverless";

let sql = null;
let ready = null;

export async function db() {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL manquant : ajoute une base Neon dans Vercel (Storage).");
  }
  sql ??= neon(process.env.DATABASE_URL);
  ready ??= (async () => {
    await sql`CREATE TABLE IF NOT EXISTS lignes (
      id          SERIAL PRIMARY KEY,
      releve_id   TEXT NOT NULL,
      ville       TEXT NOT NULL,
      adresse     TEXT NOT NULL,
      batiment    TEXT NOT NULL DEFAULT '',
      porte       TEXT NOT NULL DEFAULT '',
      etage       TEXT NOT NULL DEFAULT '',
      nom         TEXT NOT NULL DEFAULT '',
      prenom      TEXT NOT NULL DEFAULT '',
      remarque    TEXT NOT NULL DEFAULT '',
      doute       BOOLEAN NOT NULL DEFAULT FALSE,
      origine     TEXT NOT NULL DEFAULT 'Photo',
      facteur     TEXT NOT NULL DEFAULT '',
      created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`;
    await sql`CREATE INDEX IF NOT EXISTS lignes_adresse_idx ON lignes (ville, adresse, batiment)`;
  })().catch((e) => {
    ready = null;
    throw e;
  });
  await ready;
  return sql;
}
