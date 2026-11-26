"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { clean, cleanNom, cleanPrenom, natural } from "@/lib/clean";

const LS = {
  get: (k) => { try { return localStorage.getItem(k) || ""; } catch { return ""; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch {} },
};

const emptyLine = () => ({ nom: "", prenom: "", porte: "", etage: "", remarque: "", doute: false });

// Réduit la photo (≈1600 px) pour l'envoi
function shrink(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const max = 1600;
      const s = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * s);
      c.height = Math.round(img.height * s);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      const dataUrl = c.toDataURL("image/jpeg", 0.85);
      resolve({ base64: dataUrl.split(",")[1], thumb: c.toDataURL("image/jpeg", 0.4) });
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Photo illisible")); };
    img.src = url;
  });
}

const fmtDate = (s) => {
  try { return new Date(s).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }); }
  catch { return ""; }
};

export default function Page() {
  const [tab, setTab] = useState("releve");
  const [code, setCode] = useState("");
  const [needCode, setNeedCode] = useState(false);
  const [codeInput, setCodeInput] = useState("");

  const [ville, setVille] = useState("");
  const [adresse, setAdresse] = useState("");
  const [batiment, setBatiment] = useState("");
  const [facteur, setFacteur] = useState("");

  const [lines, setLines] = useState([]);
  const [origine, setOrigine] = useState("Photo");
  const [thumb, setThumb] = useState(null);
  const [status, setStatus] = useState({ msg: "", busy: false, err: false });
  const [saveErr, setSaveErr] = useState("");
  const [saveOk, setSaveOk] = useState("");
  const [saving, setSaving] = useState(false);

  const [rows, setRows] = useState(null);
  const [dataErr, setDataErr] = useState("");
  const [filtre, setFiltre] = useState("");
  const [xlErr, setXlErr] = useState("");
  const [xlBusy, setXlBusy] = useState(false);
  const [confirmDel, setConfirmDel] = useState(null);

  const camRef = useRef(null);
  const libRef = useRef(null);

  useEffect(() => {
    setVille(LS.get("bal_ville")); setAdresse(LS.get("bal_adresse"));
    setBatiment(LS.get("bal_batiment")); setFacteur(LS.get("bal_facteur"));
    setCode(LS.get("bal_code"));
  }, []);

  const api = useCallback(async (path, opts = {}) => {
    const res = await fetch(path, { ...opts, headers: { ...(opts.headers || {}), "x-app-code": code } });
    if (res.status === 401) { setNeedCode(true); throw new Error("Code d'accès incorrect."); }
    return res;
  }, [code]);

  const loadRows = useCallback(async () => {
    setDataErr("");
    try {
      const res = await api("/api/releves");
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "Base inaccessible.");
      setRows(j.rows);
    } catch (e) { setDataErr(e.message); }
  }, [api]);

  useEffect(() => { if (tab === "donnees") loadRows(); }, [tab, loadRows]);

  const remember = (k, v, set) => { set(v); LS.set("bal_" + k, v); };

  // ---------- photo ----------
  async function onFile(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || status.busy) return;
    setSaveOk("");
    let shot;
    try { shot = await shrink(file); } catch { setStatus({ msg: "Cette photo n'a pas pu être ouverte.", err: true }); return; }
    setThumb(shot.thumb);
    setStatus({ msg: "Lecture de la photo… (10 à 30 secondes)", busy: true });
    try {
      const res = await api("/api/lire", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ image: shot.base64, mediaType: "image/jpeg" }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "La lecture a échoué.");
      const got = j.lignes || [];
      setLines((prev) => [...prev, ...got]);
      setOrigine("Photo");
      setStatus({ msg: got.length ? `${got.length} nom${got.length > 1 ? "s" : ""} lu${got.length > 1 ? "s" : ""}. Vérifie, corrige si besoin, puis enregistre.` : "Aucun nom trouvé. Reprends la photo plus près ou saisis à la main." });
    } catch (err) {
      setStatus({ msg: err.message + " Tu peux aussi saisir à la main.", err: true });
    }
  }

  const update = (i, key, val) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, [key]: val } : l)));
  const tidy = (i, key) => setLines((ls) => ls.map((l, j) => {
    if (j !== i) return l;
    const v = key === "nom" ? cleanNom(l[key]) : key === "prenom" ? cleanPrenom(l[key]) : clean(l[key]);
    return { ...l, [key]: v };
  }));
  const addLine = () => { setLines((ls) => [...ls, emptyLine()]); if (!thumb) setOrigine("Saisie manuelle"); };

  async function save() {
    setSaveErr("");
    const v = ville.trim(), a = adresse.trim();
    const ls = lines.map((l) => ({ ...l, nom: cleanNom(l.nom), prenom: cleanPrenom(l.prenom), porte: clean(l.porte), etage: clean(l.etage), remarque: clean(l.remarque) }))
      .filter((l) => l.nom || l.porte);
    if (!v || !a) { setSaveErr("Indique la ville et l'adresse avant d'enregistrer."); return; }
    if (!ls.length) { setSaveErr("Il n'y a aucune ligne à enregistrer."); return; }
    setSaving(true);
    try {
      const res = await api("/api/releves", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ville: v, adresse: a, batiment: batiment.trim(), facteur: facteur.trim(), origine, lignes: ls }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "Enregistrement impossible.");
      setLines([]); setThumb(null); setStatus({ msg: "" });
      setSaveOk(`${j.count} ligne${j.count > 1 ? "s" : ""} enregistrée${j.count > 1 ? "s" : ""} pour ${a}, ${v}. Photo suivante !`);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) { setSaveErr(e.message); }
    finally { setSaving(false); }
  }

  // ---------- données ----------
  const groups = useMemo(() => {
    if (!rows) return [];
    const f = filtre.trim().toLowerCase();
    const g = new Map();
    for (const r of rows) {
      if (f && !`${r.ville} ${r.adresse} ${r.batiment}`.toLowerCase().includes(f)) continue;
      const key = [r.ville, r.adresse, r.batiment].map((s) => String(s || "").toLowerCase()).join("|");
      if (!g.has(key)) g.set(key, { key, ville: r.ville, adresse: r.adresse, batiment: r.batiment, rows: [] });
      g.get(key).rows.push(r);
    }
    return [...g.values()].sort((a, b) => natural(a.ville, b.ville) || natural(a.adresse, b.adresse) || natural(a.batiment, b.batiment));
  }, [rows, filtre]);

  const nbReleves = useMemo(() => new Set(groups.flatMap((g) => g.rows.map((r) => r.releve_id))).size, [groups]);

  async function downloadExcel() {
    setXlErr(""); setXlBusy(true);
    try {
      const q = filtre.trim();
      const res = await api("/api/export" + (q ? "?q=" + encodeURIComponent(q) : ""));
      if (!res.ok) { const j = await res.json().catch(() => ({})); throw new Error(j.error || "Export impossible."); }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `boites_aux_lettres_${new Date().toISOString().slice(0, 10)}.xlsx`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (e) { setXlErr(e.message); }
    finally { setXlBusy(false); }
  }

  async function deleteReleve(id) {
    try {
      const res = await api("/api/releves?releve=" + encodeURIComponent(id), { method: "DELETE" });
      if (!res.ok) throw new Error("Suppression impossible.");
      setConfirmDel(null); loadRows();
    } catch (e) { setDataErr(e.message); }
  }

  // ---------- écran code d'accès ----------
  if (needCode) {
    return (
      <>
        <Header tab={tab} setTab={setTab} hideTabs />
        <main className="wrap">
          <form className="card" onSubmit={(e) => { e.preventDefault(); LS.set("bal_code", codeInput.trim()); setCode(codeInput.trim()); setNeedCode(false); }}>
            <h2>Code d'accès</h2>
            <p className="note">Tape le code donné par ton responsable. Il n'est demandé qu'une fois sur ce téléphone.</p>
            <label htmlFor="code">Code
              <input id="code" type="password" value={codeInput} onChange={(e) => setCodeInput(e.target.value)} autoFocus />
            </label>
            <button className="btn big primary" type="submit">Valider</button>
          </form>
        </main>
      </>
    );
  }

  return (
    <>
      <Header tab={tab} setTab={setTab} count={rows?.length} />

      {tab === "releve" && (
        <main className="wrap">
          <section className="card">
            <h2>1 · Adresse</h2>
            <label htmlFor="ville">Ville
              <input id="ville" type="text" value={ville} placeholder="ex. Évry-Courcouronnes" onChange={(e) => remember("ville", e.target.value, setVille)} />
            </label>
            <label htmlFor="adresse">Adresse
              <input id="adresse" type="text" value={adresse} placeholder="ex. 22 rue de l'Orge" onChange={(e) => remember("adresse", e.target.value, setAdresse)} />
            </label>
            <label htmlFor="batiment">Bâtiment / escalier (facultatif)
              <input id="batiment" type="text" value={batiment} placeholder="ex. Bât. B" onChange={(e) => remember("batiment", e.target.value, setBatiment)} />
            </label>
            <label htmlFor="facteur">Ton nom (facultatif)
              <input id="facteur" type="text" value={facteur} placeholder="ex. Ethan" onChange={(e) => remember("facteur", e.target.value, setFacteur)} />
            </label>
          </section>

          <section className="card">
            <h2>2 · Photo des boîtes</h2>
            <input ref={camRef} type="file" accept="image/*" capture="environment" hidden onChange={onFile} />
            <input ref={libRef} type="file" accept="image/*" hidden onChange={onFile} />
            <button className="btn big primary" disabled={status.busy} onClick={() => camRef.current?.click()}>
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /><circle cx="12" cy="13" r="3.5" stroke="currentColor" strokeWidth="2" /></svg>
              Prendre une photo
            </button>
            <div className="row">
              <button className="btn small ghost" disabled={status.busy} onClick={() => libRef.current?.click()}>Choisir dans la galerie</button>
              <button className="btn small ghost" onClick={addLine}>Saisir à la main</button>
            </div>
            {status.msg && (
              <div className="status">
                {thumb && <img src={thumb} alt="Photo prise" />}
                {status.busy && <span className="spin" />}
                <span style={status.err ? { color: "var(--bad)" } : undefined}>{status.msg}</span>
              </div>
            )}
            <p className="note">Une ligne par nom. Les traits d'union et les apostrophes sont retirés automatiquement.</p>
          </section>

          {lines.length > 0 && (
            <section className="card">
              <h2>3 · Vérifier et enregistrer</h2>
              {lines.map((l, i) => (
                <div key={i} className={"line" + (l.doute ? " doubt" : "")}>
                  <Field cls="full" label="Nom de famille" id={`n${i}`} value={l.nom} ph="NOM" onChange={(v) => update(i, "nom", v)} onBlur={() => tidy(i, "nom")} />
                  <Field label="Prénom" id={`p${i}`} value={l.prenom} ph="(si indiqué)" onChange={(v) => update(i, "prenom", v)} onBlur={() => tidy(i, "prenom")} />
                  <Field label="N° porte / boîte" id={`d${i}`} value={l.porte} ph="ex. 12" onChange={(v) => update(i, "porte", v)} onBlur={() => tidy(i, "porte")} />
                  <Field label="Étage" id={`e${i}`} value={l.etage} ph="(si indiqué)" onChange={(v) => update(i, "etage", v)} onBlur={() => tidy(i, "etage")} />
                  <Field label="Remarque" id={`r${i}`} value={l.remarque} ph="(facultatif)" onChange={(v) => update(i, "remarque", v)} onBlur={() => tidy(i, "remarque")} />
                  <div className="full row" style={{ justifyContent: "space-between" }}>
                    <label className="chk"><input type="checkbox" checked={l.doute} onChange={(e) => update(i, "doute", e.target.checked)} />À vérifier</label>
                    <button className="btn small ghost" onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))}>Supprimer</button>
                  </div>
                </div>
              ))}
              <div className="row">
                <button className="btn small" onClick={addLine}>+ Ajouter une ligne</button>
                <button className="btn small ghost" onClick={() => { setLines([]); setThumb(null); setStatus({ msg: "" }); }}>Tout effacer</button>
              </div>
              {saveErr && <p className="err">{saveErr}</p>}
              <button className="btn big tag" disabled={saving} onClick={save}>
                {saving ? "Enregistrement…" : `Enregistrer ${lines.length} ligne${lines.length > 1 ? "s" : ""}`}
              </button>
            </section>
          )}
          {saveOk && <p className="ok">{saveOk}</p>}
        </main>
      )}

      {tab === "donnees" && (
        <main className="wrap">
          <section className="card">
            <h2>Base des relevés</h2>
            <div className="stats">
              <div className="stat"><b>{groups.reduce((s, g) => s + g.rows.length, 0)}</b><span>noms relevés</span></div>
              <div className="stat"><b>{groups.length}</b><span>adresses</span></div>
              <div className="stat"><b>{nbReleves}</b><span>photos / saisies</span></div>
            </div>
            <label htmlFor="filtre">Filtrer par ville ou adresse
              <input id="filtre" type="search" value={filtre} placeholder="ex. Évry" onChange={(e) => setFiltre(e.target.value)} />
            </label>
            <button className="btn big primary" disabled={xlBusy} onClick={downloadExcel}>{xlBusy ? "Préparation…" : "Télécharger le fichier Excel"}</button>
            {xlErr && <p className="err">{xlErr}</p>}
            <p className="note">Même format que d'habitude : une ligne d'adresse par immeuble, une ligne par nom, les lignes à vérifier en jaune.</p>
          </section>

          <section className="card">
            <div className="row" style={{ justifyContent: "space-between" }}>
              <h2>Par adresse</h2>
              <button className="btn small ghost" onClick={loadRows}>Actualiser</button>
            </div>
            {dataErr && <p className="err">{dataErr}</p>}
            {!rows && !dataErr && <div className="empty">Chargement…</div>}
            {rows && rows.length === 0 && <div className="empty">Aucun relevé pour l'instant. Le premier apparaîtra ici dès qu'une photo est enregistrée.</div>}
            {rows && rows.length > 0 && groups.length === 0 && <div className="empty">Aucune adresse ne correspond à ce filtre.</div>}
            {groups.map((g) => {
              const releves = [...new Map(g.rows.map((r) => [r.releve_id, r])).values()];
              const sorted = [...g.rows].sort((x, y) => natural(x.porte, y.porte) || natural(x.nom, y.nom));
              return (
                <div key={g.key} className="addr">
                  <div className="addr-h">
                    <b>{g.adresse}{g.batiment ? " – " + g.batiment : ""}, {g.ville}</b>
                    <span className="count">{g.rows.length} nom{g.rows.length > 1 ? "s" : ""}</span>
                  </div>
                  <details>
                    <summary>Voir les noms</summary>
                    <div className="tbl"><table><tbody>
                      {sorted.map((l) => (
                        <tr key={l.id}><td>{l.porte}</td><td>{l.etage}</td><td>{l.nom}</td><td>{l.prenom}</td><td>{l.doute ? "à vérifier" : ""}</td></tr>
                      ))}
                    </tbody></table></div>
                    {releves.map((r) => (
                      <div key={r.releve_id} className="releve">
                        <span>{fmtDate(r.created_at)}{r.facteur ? " · " + r.facteur : ""} · {g.rows.filter((x) => x.releve_id === r.releve_id).length} ligne(s)</span>
                        {confirmDel === r.releve_id ? (
                          <span className="row">Supprimer ce relevé ?
                            <button className="btn small" onClick={() => deleteReleve(r.releve_id)}>Oui</button>
                            <button className="btn small ghost" onClick={() => setConfirmDel(null)}>Non</button>
                          </span>
                        ) : (
                          <button className="btn small ghost" onClick={() => setConfirmDel(r.releve_id)}>Supprimer</button>
                        )}
                      </div>
                    ))}
                  </details>
                </div>
              );
            })}
          </section>
        </main>
      )}
    </>
  );
}

function Header({ tab, setTab, count, hideTabs }) {
  return (
    <header className="top">
      <div className="in">
        <div className="brand"><span className="slot" aria-hidden="true" />Relevé BAL</div>
        {!hideTabs && (
          <nav className="tabs">
            <button className={tab === "releve" ? "on" : ""} onClick={() => setTab("releve")}>Relever</button>
            <button className={tab === "donnees" ? "on" : ""} onClick={() => setTab("donnees")}>Données{count ? ` (${count})` : ""}</button>
          </nav>
        )}
      </div>
    </header>
  );
}

function Field({ label, id, value, ph, onChange, onBlur, cls }) {
  return (
    <label htmlFor={id} className={cls}>
      {label}
      <input id={id} type="text" value={value} placeholder={ph} onChange={(e) => onChange(e.target.value)} onBlur={onBlur} />
    </label>
  );
}
