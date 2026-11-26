import { db } from "@/lib/db";
import { checkCode, unauthorized } from "@/lib/auth";
import { buildWorkbook } from "@/lib/excel";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(req) {
  if (!checkCode(req)) return unauthorized();
  try {
    const sql = await db();
    const q = new URL(req.url).searchParams.get("q")?.trim() || "";
    const like = `%${q}%`;
    const rows = q
      ? await sql`SELECT * FROM lignes WHERE ville ILIKE ${like} OR adresse ILIKE ${like} OR batiment ILIKE ${like}`
      : await sql`SELECT * FROM lignes`;
    const buf = await buildWorkbook(rows);
    const d = new Date().toISOString().slice(0, 10);
    return new Response(buf, {
      headers: {
        "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "content-disposition": `attachment; filename="boites_aux_lettres_${d}.xlsx"`,
      },
    });
  } catch (e) {
    console.error(e);
    return Response.json({ error: e.message || "Export impossible." }, { status: 500 });
  }
}
