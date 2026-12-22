# AutoGarage Pro — Gestion de garage automobile

Application web complète de gestion de garage (réparations, rendez-vous, stock, codes-barres, achats, point de vente, clients, fournisseurs, employés, dépenses, caisse, rapports, analyse), en **français** avec bascule **arabe (RTL)**, mode clair avec dégradés et animations Framer Motion.

Les données vivent dans un **projet Supabase (PostgreSQL)** : comptes, permissions, documents et images. Aucune donnée de démonstration — la base démarre vide et se remplit avec vos données réelles.

---

## 1. Mettre en place la base (une seule fois)

> Tant que cette étape n'est pas faite, l'application affiche « Configuration incomplète » sur l'écran de connexion.

1. Ouvrez le projet Supabase : <https://supabase.com/dashboard/project/ysanagyildgsnxrtewdz>
2. **SQL Editor → New query**, collez tout le contenu de [`supabase/schema.sql`](supabase/schema.sql), puis **Run**.
   Le script crée les tables, les relations, les permissions, les vues de reporting et les buckets d'images. Il est **rejouable** sans perte de données.
3. *Facultatif* — pour repartir du stock déjà inventorié plutôt que d'une base vide : **New query**, collez [`supabase/seed-garage.sql`](supabase/seed-garage.sql), puis **Run**.
   Le script reprend 4 catégories, 9 prestations, 1 fournisseur, 30 produits, 3 achats et 1 réparation. Il est rejouable, et ne crée aucun compte — l'administrateur se crée à l'étape suivante.

Vérification rapide, dans le SQL Editor :

```sql
select public.admin_exists();                          -- false sur une base neuve
select tablename from pg_tables where schemaname='public' order by 1;
select id, name, public from storage.buckets;
```

### Créer le compte administrateur

Lancez l'application : tant qu'aucun administrateur n'existe, l'écran de connexion affiche l'onglet **« Créer un compte admin »**. Renseignez nom, identifiant, email et mot de passe.

Le compte apparaît dans **Authentication → Users**, déjà confirmé, et vous êtes connecté aussitôt. Aucun email n'est envoyé : l'option « Confirm email » du projet n'a pas d'effet sur l'application. **Le bouton disparaît ensuite définitivement** — la fonction `create_first_admin()` refuse dès qu'un administrateur existe.

### Créer les comptes employés

**Employés → Nouvel employé → Compte de connexion**. Le compte est créé dans Supabase Auth par la fonction `create_worker_account()`, utilisable immédiatement ; le mot de passe n'est **jamais** stocké dans une table de l'application.

Ensuite, **Permissions** sur la fiche : cochez les interfaces visibles, puis les actions autorisées (créer, modifier, supprimer, payer, finaliser, annuler, imprimer…). L'employé ne voit que ces rubriques dans le menu, et seulement ces boutons dans les pages — et la base refuse de son côté toute écriture non accordée.

Une inscription faite hors de l'application (API publique, Dashboard → Add user) donne un compte **inactif et sans droit**, tant qu'un administrateur ne l'a pas rattaché à une fiche employé.

### Reprendre les données d'un autre projet

**Paramètres → Base de données**, une fois connecté en administrateur :

| Fichier | Bouton | Contenu | Effet |
|---|---|---|---|
| `garage-backup-….json` | Restaurer une sauvegarde | toutes les tables | remplace la base |
| `….backup.gz` / `.sql` (Supabase) | Restaurer un fichier Supabase | toutes les tables | remplace la base |
| `….storage.zip` (Supabase) | Restaurer un fichier Supabase | logos, photos, inventaires **uniquement** | ajoute les fichiers |

Le `.storage.zip` ne contient **ni clients, ni ventes, ni stock**. Les mots de passe ne voyagent pas d'un projet à l'autre : recréez les accès depuis **Employés → Modifier → Compte de connexion**.

---

## 2. Démarrage

### Windows

Double-cliquez sur le raccourci **AutoGarage Pro**, ou sur `AutoGarage.bat`. Le lanceur installe les dépendances, compile, démarre le serveur et ouvre <http://localhost:5180>.

Après une mise à jour du code, le même raccourci recompile l'application tout seul (`tools/needs-build.mjs` compare les sources à la dernière compilation) et relance un serveur d'une version précédente.

Pour (re)créer les raccourcis Bureau et menu Démarrer :

```bash
powershell -ExecutionPolicy Bypass -File tools\create-shortcut.ps1
```

### En ligne de commande

```bash
npm install
npm run serve      # compile puis sert sur http://localhost:5180
npm run dev        # développement, rechargement à chaud, http://localhost:5173
```

| Script | Rôle |
|---|---|
| `npm start` | sert `dist/` (port 5180) |
| `npm run build` | compile l'interface dans `dist/` |
| `npm run serve` | compile puis sert — le plus simple |
| `npm run dev` | serveur de développement Vite (port 5173) |
| `npm test` | vérifie la couche Supabase sans réseau (voir §6) |

Le serveur Node ne fait plus que livrer les fichiers compilés : le navigateur parle directement à Supabase. L'application peut donc aussi être publiée telle quelle sur n'importe quel hébergeur statique (Vercel, Netlify, GitHub Pages) — voir §5.

### Pointer un autre projet Supabase

Les identifiants du projet sont dans `src/lib/supabase.js`. Pour en viser un autre (recette, second garage), copiez `.env.example` en `.env` et renseignez `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`.

La clé **anon** est publique par nature — elle part dans le bundle du navigateur. Ce qui protège les données, ce sont les politiques RLS de `schema.sql`. N'utilisez **jamais** la clé `service_role` dans cette application.

---

## 3. Scanner les codes-barres avec le téléphone

Un bouton **Scanner** ouvre la caméra dans quatre endroits :

- **Réparations & RDV** → assistant de création, étape *Services* → **Produits du stock**
- **Réparations & RDV** → **Finalisation** d'un rendez-vous
- **Point de vente**
- **Gestion de stock** → fiche produit, encadré *Code-barres* (également l'ajout de produit depuis **Achats**)

Aux trois premiers, chaque code reconnu ajoute la pièce au document (ou incrémente sa quantité) et affiche le nom du produit ; le scanner reste ouvert pour enchaîner plusieurs articles.

Sur la **fiche produit**, le geste sert à autre chose : reprendre le code déjà imprimé sur la boîte au lieu d'en générer un. Le code lu remplit le champ, l'aperçu de l'étiquette se met à jour, et la fenêtre se referme. Deux garde-fous :

- un code **déjà attribué** à un autre produit est refusé, en nommant le produit concerné — sans quoi la caisse encaisserait l'un pour l'autre ;
- un code qui n'est **ni EAN-13 ni UPC-A** (Code 39/128 alphanumérique, EAN-8) est refusé plutôt que tronqué en chiffres qui ne correspondraient à rien. Pour ces articles, **Aléatoire** génère un code valide et **Imprimer l'étiquette** produit la vignette à coller.

- Sur Chrome / Android, le décodage utilise `BarcodeDetector`, intégré au système.
- Ailleurs (Safari iOS, Firefox, ordinateurs), ZXing est chargé à la demande — il n'entre dans le bundle que s'il sert.
- Formats lus : EAN-13, EAN-8, UPC-A/E, Code 128, Code 39, ITF, Codabar.
- Un champ de saisie manuelle accepte aussi une **douchette USB** ou un code tapé au clavier.
- Au point de vente, taper un code puis **Entrée** dans la recherche ajoute directement l'article.

> **La caméra exige une origine sécurisée.** `http://localhost` convient ; `http://192.168.x.x` **non** — les navigateurs bloquent `getUserMedia` hors HTTPS. Pour scanner depuis un téléphone, publiez l'application en HTTPS (§5). Le scanner l'explique à l'écran le cas échéant, et la saisie manuelle reste disponible.

### Retrouver un produit

La recherche du stock est insensible aux accents et à la casse, accepte les mots dans n'importe quel ordre, et cherche dans le **nom, la marque, la description et le code-barres**. Un code scanné est également rapproché des étiquettes créées dans **Codes-barres**, et tolère la variante à 12/13 chiffres (UPC-A ↔ EAN-13).

---

## 4. Ce que contient la base

`supabase/schema.sql` est commenté section par section.

| Domaine | Tables |
|---|---|
| Identité | `profiles` (lié à `auth.users`) |
| Employés | `roles`, `workers`, `worker_advances`, `worker_absences`, `worker_payments` |
| Tiers | `clients`, `suppliers` |
| Catalogue | `categories`, `products`, `services`, `barcodes` |
| Achats | `purchases`, `purchase_items`, `purchase_payments` |
| Ventes | `sales`, `sale_items`, `sale_payments` |
| Atelier | `repairs`, `repair_services`, `repair_products`, `repair_workers`, `repair_payments` |
| Trésorerie | `expense_categories`, `expenses`, `caisse_categories`, `caisse_entries` |
| Réglages | `settings`, `counters`, `audit_log` |

Vues de reporting : `v_repair_balances`, `v_sale_balances`, `v_purchase_balances`, `v_low_stock`, `v_daily_revenue`, `v_worker_commissions`.

### Permissions

| Fonction | Rôle |
|---|---|
| `is_admin()` | l'utilisateur courant est administrateur |
| `is_staff()` | compte actif du garage |
| `has_perm(page, action)` | droit sur une action précise d'une interface |
| `has_any_perm(page, actions[])` | un bouton couvert par plusieurs droits |
| `admin_exists()` | utilisée par l'écran de connexion, appelable sans être connecté |
| `login_email(identifiant)` | traduit un nom d'utilisateur en email pour la connexion |
| `garage_branding()` | logo, nom et description du garage pour l'écran de connexion, appelable sans être connecté |

Le modèle retenu : **lecture** ouverte à tout membre du personnel actif (l'application charge le dossier complet en mémoire ; couper la lecture casserait les pages auxquelles l'employé *a* droit), **écriture** strictement pilotée par les permissions accordées, action par action. La paie fait exception : acomptes, absences et paiements ne sont lisibles que par un administrateur, par un employé ayant la page « Employés », ou par l'intéressé pour ses propres lignes.

### Images

| Bucket | Contenu | Accès |
|---|---|---|
| `logos` | logo du garage (entête et factures) | lecture publique |
| `products` | photos d'articles | lecture publique |
| `workers` | photos du personnel | lecture publique |
| `documents` | pièces jointes | personnel connecté |

L'écriture suit la permission de l'interface qui alimente le bucket. Le logo envoyé depuis **Paramètres** est stocké dans `logos` et seule son URL est enregistrée — une facture ou un poste distant l'affiche sans transporter l'image dans chaque lecture.

---

## 5. Publier en HTTPS

Nécessaire pour scanner depuis un téléphone. L'application est un site statique :

```bash
npm run build     # produit dist/
```

Déposez `dist/` sur Vercel, Netlify, Cloudflare Pages ou GitHub Pages. Aucune variable d'environnement n'est requise — les identifiants Supabase sont déjà dans le bundle ; ajoutez `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` seulement pour viser un autre projet.

---

## 6. Comment les données circulent

L'interface travaille sur **un seul document en mémoire** qu'elle mute librement ; la persistance est une lecture au démarrage et une écriture groupée (400 ms) à chaque changement. `src/lib/mapping.js` décrit la traduction document ↔ tables, `src/lib/remote.js` l'exécute.

Une sauvegarde n'envoie **que le delta** : c'est ce qui la rend rapide, et surtout compatible avec des permissions étroites — renvoyer des lignes inchangées ferait échouer l'enregistrement d'un vendeur qui n'a que le point de vente.

```bash
npm test
```

Le test remplace le client Supabase par un faux — un enregistreur d'appels, puis une base en mémoire — et vérifie qu'une nouvelle réparation n'écrit qu'une ligne, qu'une suppression n'en renumérote aucune, qu'un mot de passe employé ne part jamais en base, et qu'un document rechargé depuis les tables est identique à celui qu'avait l'interface.

**Paramètres → Base de données** offre en plus la sauvegarde / restauration JSON et la remise à zéro complète.

---

## 7. Codes-barres et impression

L'interface **Codes-barres** génère des codes **EAN-13 valides** (préfixe GS1 `613`, chiffre de contrôle calculé) et imprime des étiquettes : génération aléatoire ou saisie manuelle corrigée, pré-remplissage depuis un produit du stock, formats 40×20, 30×20, 40×30, 50×25, 50×30, 58×40, 38×25 et 70×40 mm, contenu configurable, impression par lot.

### Impression directe sur l'imprimante d'étiquettes (Xprinter XP-300B…)

Imprimée par la fenêtre de Chrome, une étiquette dépend du format de papier du pilote Windows et des marges, de l'échelle et des en-têtes que Chrome mémorise : dès qu'ils ne correspondent pas à l'étiquette, l'impression déborde sur la suivante et se décale. L'impression **directe** supprime ces intermédiaires :

1. le navigateur dessine chaque étiquette point par point à la résolution de la tête (203 dpi : une étiquette 40×20 mm = 320×160 points), barres EAN-13 calées sur des points entiers (`src/lib/labelPrinter.js`) ;
2. il en fait un travail **TSPL** (`SIZE 40 mm,20 mm`, `GAP 2 mm,0 mm`, `BITMAP`, `PRINT`) ;
3. le serveur local le remet tel quel au spouleur Windows en mode **RAW** (`server/printer.js`, API `winspool.drv` via PowerShell, rien à installer) : l'imprimante mesure elle-même ses étiquettes et démarre chacune au bon endroit.

Aucun réglage Windows n'est nécessaire. Dans **Codes-barres › Imprimante d'étiquettes** : choisir l'imprimante (détectée automatiquement) et le format, puis **Imprimer un test** — un cadre doit apparaître entier sur l'étiquette. **Calibrer les étiquettes** fait mesurer l'espace entre étiquettes par l'imprimante (commande `GAPDETECT`). Les **Réglages avancés** couvrent l'espace entre étiquettes, la résolution (203/300 dpi), la noirceur, la vitesse, un décalage fin en mm, le retournement à 180° et l'inversion noir/blanc de certains modèles compatibles.

L'impression directe passe par le serveur local : l'application doit être ouverte par le raccourci AutoGarage Pro (<http://localhost:5180>) sur le PC relié à l'imprimante. Sinon — ou en mode **Via Chrome** — l'impression passe par la fenêtre de Chrome comme avant. Une version publiée en ligne peut aussi piloter l'imprimante du PC si le serveur local tourne et que son adresse est autorisée : `AUTOGARAGE_ORIGINS=https://mon-garage.example.com` (liste séparée par des virgules) dans l'environnement du serveur.

Le rendu des codes-barres est fait maison (`src/barcode.js`, sans dépendance) : SVG à l'écran, image point par point pour l'imprimante.

Facture, bon de réparation et facture d'achat partagent une même mise en page (`docHead` / `PRINT_CSS` dans `src/store.js`) : identité du garage au-dessus du filet, titre centré sous le filet avec sa référence, encadrés client / véhicule, tableau à en-tête violet, cachet *Payé / Partiel / Impayé*, bloc de totaux. Le sens RTL est géré pour l'arabe.

```bash
node tools/preview-print.mjs   # exemples HTML dans ./preview-print
node tools/make-icon.mjs       # régénère assets/autogarage.ico
```

---

## Stack

- React 18 + Vite
- Supabase (PostgreSQL, Auth, Storage, RLS)
- Tailwind CSS · Framer Motion · Emotion · Lucide React
- `BarcodeDetector` natif, ZXing en repli chargé à la demande
- Serveur : Node `node:http` — fichiers statiques uniquement

**Prérequis :** Node.js 18 ou plus récent.
