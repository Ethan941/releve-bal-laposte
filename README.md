# Relevé BAL

Appli mobile (web) pour les facteurs : on prend en photo les boîtes aux lettres, les noms sont lus automatiquement,
on vérifie, on enregistre. Tout va dans une base Postgres et s'exporte en Excel (format habituel : une ligne d'adresse
par immeuble, une ligne par nom, lignes douteuses en jaune).

Règles appliquées automatiquement :
- une ligne par nom (deux noms sur une boîte = deux lignes, même numéro, même étage) ;
- pas de traits d'union ni d'apostrophes (`N'DIAYE` → `NDIAYE`, `BOUNY-KARAQUILLO` → `BOUNY KARAQUILLO`) ;
- la ville et l'adresse sont saisies à la main par le facteur (gardées en mémoire entre deux photos).

## 1. Ouvrir en local (VS Code)

Il faut Node.js 20 ou plus.

```bash
npm install
cp .env.example .env.local   # puis remplis les valeurs
npm run dev
```

Ouvre http://localhost:3000.

## 2. Ce qu'il te faut

| Variable | Où la trouver |
|---|---|
| `ANTHROPIC_API_KEY` | https://console.anthropic.com → API Keys (compte payant à l'usage, quelques centimes par photo) |
| `DATABASE_URL` | Vercel → ton projet → **Storage** → **Create Database** → **Neon (Postgres)** : la variable est ajoutée toute seule |
| `APP_CODE` | Un code que tu choisis et que tu donnes aux facteurs (protège ta clé API) |
| `ANTHROPIC_MODEL` | Facultatif, par défaut `claude-sonnet-5-5` |

La table `lignes` est créée automatiquement au premier enregistrement.

## 3. Déployer sur Vercel

1. Pousse le dossier sur GitHub (`git init`, `git add .`, `git commit -m "Relevé BAL"`, puis crée le dépôt et `git push`).
2. Sur https://vercel.com → **Add New… → Project** → importe le dépôt (Vercel détecte Next.js tout seul).
3. Dans **Settings → Environment Variables**, ajoute `ANTHROPIC_API_KEY` et `APP_CODE`.
4. Dans **Storage**, crée une base **Neon** et relie-la au projet (ça ajoute `DATABASE_URL`).
5. **Redeploy**. Tu as une adresse du type `https://releve-bal.vercel.app`.

Pour récupérer ensuite `DATABASE_URL` en local : `npx vercel env pull .env.local`.

## 4. Sur le téléphone

Ouvre l'adresse Vercel, puis :
- **iPhone (Safari)** : bouton Partager → **Sur l'écran d'accueil** ;
- **Android (Chrome)** : menu ⋮ → **Ajouter à l'écran d'accueil** / **Installer l'application**.

L'appli s'ouvre alors en plein écran comme une vraie appli. Le bouton « Prendre une photo » ouvre directement l'appareil photo.

## Structure

```
app/page.js              écran du facteur (Relever / Données)
app/api/lire/route.js    envoie la photo à Claude et renvoie les lignes
app/api/releves/route.js lire / enregistrer / supprimer des relevés
app/api/export/route.js  génère le fichier Excel
lib/excel.js             mise en forme Excel (en-tête bleu, adresses, jaune = à vérifier)
lib/clean.js             nettoyage des noms (tirets, apostrophes, majuscules)
lib/db.js                connexion Postgres (Neon) + création de la table
```
