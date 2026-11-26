// Nettoyage des noms : pas de traits d'union ni d'apostrophes.
// "N'DIAYE" -> "NDIAYE" ; "BOUNY-KARAQUILLO" -> "BOUNY KARAQUILLO"
export const clean = (s) =>
  String(s ?? "")
    .replace(/['’‘`´ʼ]/g, "")
    .replace(/[-‐‑‒–—_]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

export const cleanNom = (s) => clean(s).toUpperCase();

export const cleanPrenom = (s) =>
  clean(s)
    .toLowerCase()
    .replace(/(^|\s)(\S)/g, (_, a, b) => a + b.toUpperCase());

export const natural = (a, b) =>
  String(a || "").localeCompare(String(b || ""), "fr", { numeric: true, sensitivity: "base" });
