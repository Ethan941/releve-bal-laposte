// Petit code d'accès partagé pour que personne d'autre n'utilise l'appli (et ta clé API).
export function checkCode(req) {
  const need = process.env.APP_CODE;
  if (!need) return true;
  return req.headers.get("x-app-code") === need;
}

export function unauthorized() {
  return Response.json({ error: "Code d'accès incorrect." }, { status: 401 });
}
