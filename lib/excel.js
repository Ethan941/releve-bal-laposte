import ExcelJS from "exceljs";
import { natural } from "./clean";

const BLEU = "FF1F4E78";
const ADRESSE = "FFD9E2F3";
const JAUNE = "FFFFF2CC";
const GRIS = "FFBBBBBB";

const fmtDate = (d) =>
  new Date(d).toLocaleString("fr-FR", { timeZone: "Europe/Paris", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

const border = {
  top: { style: "thin", color: { argb: GRIS } },
  bottom: { style: "thin", color: { argb: GRIS } },
  left: { style: "thin", color: { argb: GRIS } },
  right: { style: "thin", color: { argb: GRIS } },
};

/**
 * Découpe une adresse saisie par le facteur en N° / Ext / Libellé de voie.
 *   "22 rue de l'Orge"            -> 22 | ""  | rue de l'Orge
 *   "4-6 rue de Seine"            -> 4-6 | "" | rue de Seine
 *   "12 bis avenue Foch"          -> 12 | bis | avenue Foch
 *   "Résidence Orphée, 56 rue X"  -> 56 | ""  | rue X   (avant = "Résidence Orphée")
 */
export function splitAdresse(adresse) {
  const s = String(adresse || "").trim();
  const m = s.match(/(^|[\s,])(\d+(?:\s*[-\/]\s*\d+)?)\s*(bis|ter|quater|[a-d](?=\s))?\s*,?\s+(\D.*)$/i);
  if (!m) return { numero: "", ext: "", voie: s, avant: "" };
  const avant = s.slice(0, m.index + m[1].length).replace(/[\s,]+$/, "").trim();
  const e = m[3] || "";
  const ext = e.length === 1 ? e.toUpperCase() : e.toLowerCase();
  return { numero: m[2].replace(/\s+/g, ""), ext, voie: m[4].trim(), avant };
}

/* ---------- Feuille 1 : format demandé (Exemple_fichier_ImpressionPli) ---------- */
const COLS_PLI = [
  { header: "ID CEA", width: 12 },
  { header: "N°", width: 8 },
  { header: "Ext", width: 8 },
  { header: "Libellé de voie", width: 30 },
  { header: "Complément d'identification", width: 26 },
  { header: "Civilité", width: 10 },
  { header: "Client Nom", width: 26 },
  { header: "Client Prénom", width: 18 },
  { header: "Complément L3 (20 caractères)", width: 26 },
  { header: "N° BAL (4 caractères) L2", width: 14 },
  { header: "N° ordre ou ordre de tri (3 caractères)", width: 14 },
  { header: "typage du PRE ?", width: 14 },
];

function feuillePli(wb, rows) {
  const ws = wb.addWorksheet("Impression Pli", { views: [{ state: "frozen", ySplit: 1 }] });
  ws.columns = COLS_PLI;
  ws.getRow(1).font = { bold: true };

  const sorted = [...rows].sort(
    (a, b) =>
      natural(a.ville, b.ville) ||
      natural(a.adresse, b.adresse) ||
      natural(a.batiment, b.batiment) ||
      natural(a.nom, b.nom) ||
      natural(a.porte, b.porte)
  );

  for (const l of sorted) {
    const { numero, ext, voie, avant } = splitAdresse(l.adresse);
    const l3 = [l.batiment, avant].filter(Boolean).join(" ").slice(0, 20);
    const r = ws.addRow([
      "",                                   // ID CEA
      numero,                               // N°
      ext,                                  // Ext
      voie,                                 // Libellé de voie
      l.etage ? (/[ée]tage|rdc/i.test(l.etage) ? l.etage : `Etage ${l.etage}`) : "", // Complément d'identification
      "",                                   // Civilité
      l.nom || "",                          // Client Nom
      l.prenom || "",                       // Client Prénom
      l3,                                   // Complément L3
      l.porte || "",                        // N° BAL
      "",                                   // N° ordre de tri
      "",                                   // typage du PRE
    ]);
    if (/^\d+$/.test(numero)) r.getCell(2).value = Number(numero);
    r.getCell(10).numFmt = "@";
    r.getCell(10).alignment = { horizontal: "right" };
  }
}

/* ---------- Feuille 2 : contrôle (ancienne présentation, avec ville, étage, doutes) ---------- */
function feuilleControle(wb, rows) {
  const groups = new Map();
  for (const r of rows) {
    const key = [r.ville, r.adresse, r.batiment].map((s) => String(s || "").toLowerCase()).join("|");
    if (!groups.has(key)) groups.set(key, { ville: r.ville, adresse: r.adresse, batiment: r.batiment || "", rows: [] });
    groups.get(key).rows.push(r);
  }
  const ordered = [...groups.values()].sort(
    (a, b) => natural(a.ville, b.ville) || natural(a.adresse, b.adresse) || natural(a.batiment, b.batiment)
  );

  const ws = wb.addWorksheet("Contrôle", { views: [{ state: "frozen", ySplit: 1 }] });
  ws.columns = [
    { header: "Bâtiment", width: 26 },
    { header: "N° porte", width: 10 },
    { header: "Étage", width: 14 },
    { header: "Nom", width: 30 },
    { header: "Prénom", width: 18 },
    { header: "Origine du nom", width: 18 },
    { header: "Relevé par / le", width: 28 },
    { header: "Fiabilité / remarque", width: 40 },
  ];
  ws.getRow(1).eachCell((c) => {
    c.font = { bold: true, color: { argb: "FFFFFFFF" } };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: BLEU } };
    c.alignment = { horizontal: "center", vertical: "middle" };
    c.border = border;
  });

  for (const g of ordered) {
    const label = g.batiment ? `${g.adresse} – ${g.batiment}` : g.adresse;
    const a = ws.addRow([label, `Adresse : ${g.adresse}${g.batiment ? " (" + g.batiment + ")" : ""}, ${g.ville}`]);
    ws.mergeCells(a.number, 2, a.number, 8);
    for (let col = 1; col <= 8; col++) {
      const c = a.getCell(col);
      c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: ADRESSE } };
      c.font = { bold: true };
      c.border = border;
      c.alignment = { vertical: "middle" };
    }
    const lines = [...g.rows].sort((x, y) => natural(x.porte, y.porte) || natural(x.nom, y.nom));
    for (const l of lines) {
      const rem = [l.doute ? "À vérifier" : "", l.remarque || ""].filter(Boolean).join(" – ") || "OK";
      const r = ws.addRow([
        label,
        l.porte || "",
        l.etage || "Non indiqué",
        l.nom || "",
        l.prenom || "",
        l.origine || "Photo",
        [l.facteur, fmtDate(l.created_at)].filter(Boolean).join(" – "),
        rem,
      ]);
      r.getCell(2).numFmt = "@";
      for (let col = 1; col <= 8; col++) {
        const c = r.getCell(col);
        c.border = border;
        c.alignment = { vertical: "top", wrapText: true };
        if (rem !== "OK") c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: JAUNE } };
      }
    }
  }
}

export async function buildWorkbook(rows) {
  const wb = new ExcelJS.Workbook();
  feuillePli(wb, rows);
  feuilleControle(wb, rows);
  return wb.xlsx.writeBuffer();
}
