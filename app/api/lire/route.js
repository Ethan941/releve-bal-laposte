import { checkCode, unauthorized } from "@/lib/auth";
import { clean, cleanNom, cleanPrenom, natural } from "@/lib/clean";

export const runtime = "nodejs";
export const maxDuration = 60;

const PROMPT = `Tu lis la photo d'une ou plusieurs boîtes aux lettres d'un immeuble en France (ou une liste de locataires, ou un interphone).
Relève chaque NOM écrit, avec le numéro de la boîte (ou de l'appartement / du logement) et l'étage s'ils sont écrits.

Règles :
- Une entrée par personne ou par nom de famille. Si une boîte porte plusieurs noms différents (ex. "DUPONT / MARTIN", "DUPONT et MARTIN", deux lignes), fais une entrée par nom, avec le même numéro et le même étage.
- "M. et Mme DUPONT" = une seule entrée DUPONT.
- "nom" = nom de famille en MAJUSCULES, sans civilité (M., Mme, Mlle). "prenom" seulement s'il est écrit (une initiale est acceptée), sinon "".
- "porte" = numéro de boîte, d'appartement ou de logement exactement comme écrit (ex. "12", "0601", "B 204"), sinon "".
- "etage" = seulement s'il est écrit (ex. "RDC", "2e", "4ème étage"), sinon "". N'invente rien.
- Boîte avec un numéro mais sans nom : une entrée avec "nom": "" et "remarque": "boîte sans nom".
- Si un nom est difficile à lire, donne ta meilleure lecture et mets "doute": true.
- Ignore les autocollants publicitaires (ex. "Stop pub").

Réponds uniquement avec ce JSON, sans texte autour :
{"lignes":[{"nom":"","prenom":"","porte":"","etage":"","remarque":"","doute":false}]}`;

/* ---- appels API selon le provider ---- */

async function callAnthropic(image, mediaType) {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": process.env.ANTHROPIC_API_KEY,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: process.env.AI_MODEL || "claude-sonnet-5-5",
      max_tokens: 4000,
      messages: [
        {
          role: "user",
          content: [
            { type: "image", source: { type: "base64", media_type: mediaType || "image/jpeg", data: image } },
            { type: "text", text: PROMPT },
          ],
        },
      ],
    }),
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    console.error("Erreur API Anthropic", res.status, detail);
    const msg =
      res.status === 401 ? "Clé API invalide." :
      res.status === 429 ? "Trop de photos d'un coup, attends une minute." :
      "La lecture de la photo a échoué.";
    return { error: msg, status: 502 };
  }

  const out = await res.json();
  return { text: (out.content || []).filter((c) => c.type === "text").map((c) => c.text).join("") };
}

async function callGroq(image, mediaType) {
  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "authorization": `Bearer ${process.env.GROQ_API_KEY}`,
    },
    body: JSON.stringify({
      model: process.env.AI_MODEL || "qwen/qwen3.8-27b",
      max_tokens: 4000,
      temperature: 0,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "image_url",
              image_url: { url: `data:${mediaType || "image/jpeg"};base64,${image}` },
            },
            { type: "text", text: PROMPT },
          ],
        },
      ],
    }),
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    console.error("Erreur API Groq", res.status, detail);
    const msg =
      res.status === 401 ? "Clé API Groq invalide." :
      res.status === 429 ? "Limite Groq atteinte, attends une minute." :
      "La lecture de la photo a échoué.";
    return { error: msg, status: 502 };
  }

  const out = await res.json();
  const text = out.choices?.[0]?.message?.content || "";
  return { text };
}

/* ---- route ---- */

export async function POST(req) {
  if (!checkCode(req)) return unauthorized();

  const provider = (process.env.API_PROVIDER || "groq").toLowerCase();

  if (provider === "anthropic" && !process.env.ANTHROPIC_API_KEY) {
    return Response.json({ error: "ANTHROPIC_API_KEY manquant dans les variables Vercel." }, { status: 500 });
  }
  if (provider === "groq" && !process.env.GROQ_API_KEY) {
    return Response.json({ error: "GROQ_API_KEY manquant dans les variables Vercel." }, { status: 500 });
  }

  const { image, mediaType } = await req.json().catch(() => ({}));
  if (!image || typeof image !== "string") {
    return Response.json({ error: "Aucune photo reçue." }, { status: 400 });
  }

  const result = provider === "anthropic"
    ? await callAnthropic(image, mediaType)
    : await callGroq(image, mediaType);

  if (result.error) {
    return Response.json({ error: result.error }, { status: result.status });
  }

  let parsed;
  try {
    const a = result.text.indexOf("{");
    const b = result.text.lastIndexOf("}");
    parsed = JSON.parse(result.text.slice(a, b + 1));
  } catch {
    return Response.json({ error: "La réponse n'a pas pu être lue. Reprends la photo." }, { status: 502 });
  }

  const lignes = (Array.isArray(parsed.lignes) ? parsed.lignes : [])
    .map((l) => ({
      nom: cleanNom(l.nom),
      prenom: cleanPrenom(l.prenom),
      porte: clean(l.porte),
      etage: clean(l.etage),
      remarque: clean(l.remarque),
      doute: !!l.doute,
    }))
    .filter((l) => l.nom || l.porte)
    .sort((x, y) => natural(x.porte, y.porte));

  return Response.json({ lignes });
}
