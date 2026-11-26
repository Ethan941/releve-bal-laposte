import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { checkCode, unauthorized } from "@/lib/auth";
import { clean, cleanNom, cleanPrenom } from "@/lib/clean";

export const runtime = "nodejs";

// Liste de toutes les lignes (filtre facultatif ?q=ville ou adresse)
export async function GET(req) {
  if (!checkCode(req)) return unauthorized();
  try {
    const sql = await db();
    const q = new URL(req.url).searchParams.get("q")?.trim() || "";
    const like = `%${q}%`;
    const rows = q
      ? await sql`SELECT * FROM lignes WHERE ville ILIKE ${like} OR adresse ILIKE ${like} OR batiment ILIKE ${like} ORDER BY created_at DESC LIMIT 20000`
      : await sql`SELECT * FROM lignes ORDER BY created_at DESC LIMIT 20000`;
    return Response.json({ rows });
  } catch (e) {
    console.error(e);
    return Response.json({ error: e.message || "Base inaccessible." }, { status: 500 });
  }
}

// Enregistre un relevé (une photo ou une saisie) = plusieurs lignes
export async function POST(req) {
  if (!checkCode(req)) return unauthorized();
  const body = await req.json().catch(() => ({}));
  const ville = clean(body.ville);
  const adresse = String(body.adresse ?? "").replace(/\s+/g, " ").trim();
  const batiment = String(body.batiment ?? "").replace(/\s+/g, " ").trim();
  const facteur = String(body.facteur ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
  const origine = body.origine === "Saisie manuelle" ? "Saisie manuelle" : "Photo";
  if (!ville || !adresse) return Response.json({ error: "Ville et adresse obligatoires." }, { status: 400 });

  const lignes = (Array.isArray(body.lignes) ? body.lignes : [])
    .map((l) => ({
      nom: cleanNom(l.nom),
      prenom: cleanPrenom(l.prenom),
      porte: clean(l.porte),
      etage: clean(l.etage),
      remarque: clean(l.remarque),
      doute: !!l.doute,
    }))
    .filter((l) => l.nom || l.porte)
    .slice(0, 300);
  if (!lignes.length) return Response.json({ error: "Aucune ligne à enregistrer." }, { status: 400 });

  try {
    const sql = await db();
    const releveId = randomUUID();
    await sql.transaction(
      lignes.map(
        (l) => sql`INSERT INTO lignes (releve_id, ville, adresse, batiment, porte, etage, nom, prenom, remarque, doute, origine, facteur)
                   VALUES (${releveId}, ${ville}, ${adresse}, ${batiment}, ${l.porte}, ${l.etage}, ${l.nom}, ${l.prenom}, ${l.remarque}, ${l.doute}, ${origine}, ${facteur})`
      )
    );
    return Response.json({ ok: true, releveId, count: lignes.length });
  } catch (e) {
    console.error(e);
    return Response.json({ error: e.message || "Enregistrement impossible." }, { status: 500 });
  }
}

// Supprime un relevé entier (?releve=...) ou une ligne (?id=...)
export async function DELETE(req) {
  if (!checkCode(req)) return unauthorized();
  const p = new URL(req.url).searchParams;
  try {
    const sql = await db();
    if (p.get("releve")) await sql`DELETE FROM lignes WHERE releve_id = ${p.get("releve")}`;
    else if (p.get("id")) await sql`DELETE FROM lignes WHERE id = ${Number(p.get("id"))}`;
    else return Response.json({ error: "Rien à supprimer." }, { status: 400 });
    return Response.json({ ok: true });
  } catch (e) {
    console.error(e);
    return Response.json({ error: e.message || "Suppression impossible." }, { status: 500 });
  }
}
