# Yobu — vitrine e-commerce

Code source : <https://github.com/Salim220/yobu>

Site vitrine pour **Yobu** (bazar, électroménager, audio, maison) avec catalogue filtrable,
commande via WhatsApp et espace d’administration du catalogue.

- Front : React 19 + Vite 8 + React Router
- API : Express 5 + stockage JSON + upload d’images (multer)
- Synchronisation : lecture des chaînes WhatsApp fournisseurs **PLAZA STORE GROSSISTE CHINE**,
  **AKUESLEY STORE UNIQUE** et **MARTISTORE OFFICIEL** tous les 3 jours

## Démarrage

```bash
npm install
npm run dev        # API (3001) + front (5173) en parallèle
```

Ouvrir <http://localhost:5173>.

Production :

```bash
npm run build
npm start          # sert l’API et le site compilé sur http://localhost:3001
```

## Mise en ligne

Le site complet (API, admin, synchronisation WhatsApp) a besoin d’un serveur **Node.js** :
GitHub Pages ne peut pas exécuter l’API. Sur un service Node ou un VPS :

```bash
npm install
npm run build
ADMIN_PASSWORD="un-mot-de-passe-solide" npm start
```

## Administration

- URL : `/admin`
- Mot de passe par défaut : `yobu2026`
- Personnalisation : variable d’environnement `ADMIN_PASSWORD` (et `ADMIN_SECRET` si besoin).

```powershell
$env:ADMIN_PASSWORD = "un-mot-de-passe-solide"
npm start
```

L’espace admin permet d’ajouter, modifier, supprimer ou masquer un produit, d’importer une image
(JPEG/PNG/WebP, 6 Mo max), de mettre un article en avant, de le passer en rupture, de restaurer le
catalogue de départ et de lancer une synchronisation.

## Synchronisation WhatsApp

L’automatisation lit les annonces des chaînes fournisseurs suivies par le compte WhatsApp du PC
(`PLAZA STORE GROSSISTE CHINE`, `AKUESLEY STORE UNIQUE` et `MARTISTORE OFFICIEL`) et importe les nouveaux produits
(nom, prix, catégorie, image). Elle s’exécute automatiquement **tous les 3 jours** lorsque le
serveur tourne.

Prérequis :

1. **WhatsApp Desktop** ouvert et connecté sur le PC qui héberge le serveur, avec les trois chaînes
   suivies.
2. Le port de débogage WebView2 doit être actif. Sur ce PC, la variable d’environnement
   `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS` est positionnée à
   `--remote-debugging-port=0 --force-renderer-accessibility`. Le port `0` laisse Windows choisir
   un port libre et WhatsApp l’écrit dans son fichier `DevToolsActivePort` ; le serveur le lit
   automatiquement. Cela évite le conflit avec Microsoft Teams, qui utilise aussi WebView2.
   Si besoin :

   ```powershell
   [Environment]::SetEnvironmentVariable(
     'WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS',
     '--remote-debugging-port=0 --force-renderer-accessibility',
     'User'
   )
   ```

   Fermer puis rouvrir WhatsApp Desktop après modification.
3. Le serveur ouvre chaque chaîne (liste des discussions ou recherche par nom), fait défiler les
   messages et récupère les photos.

Chaînes par défaut (modifiables avec la variable `WA_CHANNELS`, tableau JSON
`[{"name":"…","id":"…"}]`) :

- `PLAZA STORE GROSSISTE CHINE` — `120363406934305288@newsletter`
- `AKUESLEY STORE UNIQUE` — `120363402230228831@newsletter`
- `MARTISTORE OFFICIEL` — `120363400006807838@newsletter`

Dans l’admin :

- **Synchroniser** : importe uniquement les messages non encore vus, sur toutes les chaînes.
- **Tout relire** : relit tout l’historique (les doublons sont fusionnés par code modèle / nom).

Si une chaîne est inaccessible, l’import continue avec les autres et l’admin affiche un
avertissement avec le détail par chaîne.

État conservé dans `server/data/sync-state.json` (messages déjà vus + dernier résultat).
Désactiver le planificateur : `AUTO_SYNC=0`.

> La lecture se fait dans l’application WhatsApp réelle : pendant la synchronisation, la fenêtre
> peut basculer d’une chaîne à l’autre. Ne pas fermer WhatsApp ni changer de conversation.

## Catalogue

- 28 produits de départ dans `server/data/seed-products.json`, photos dans
  `public/images/products/`.
- `npm run seed` réinitialise le catalogue à partir de ce fichier et demande une relecture complète
  des chaînes à la prochaine synchronisation.
- Les produits importés depuis WhatsApp portent `source: "whatsapp-channel"` et sont reconnaissables
  dans l’admin. Les fiches existantes gardent leur nom, photo et description ; seul le prix est mis à
  jour lorsqu’un code modèle ou un nom exact correspond.

## API

| Méthode | Route | Auth | Rôle |
| --- | --- | --- | --- |
| `POST` | `/api/login` | — | Connexion admin, renvoie un jeton 12 h |
| `GET` | `/api/products` | — | Liste (`q`, `category`, `featured`, `sort`) |
| `GET` | `/api/products/:idOrSlug` | — | Fiche produit |
| `POST` | `/api/products` | Bearer | Créer |
| `PUT` | `/api/products/:id` | Bearer | Modifier |
| `DELETE` | `/api/products/:id` | Bearer | Supprimer |
| `POST` | `/api/products/reset` | Bearer | Restaurer le catalogue de départ |
| `POST` | `/api/upload` | Bearer | Importer une image (`image`) |
| `GET` | `/api/sync/status` | Bearer | État de la synchronisation |
| `POST` | `/api/sync` | Bearer | Lancer (`{ "full": true }` pour tout relire) |
| `GET` | `/api/health` | — | Santé + nombre de produits |

Authentification : `Authorization: Bearer <jeton>`.

## Structure

```text
server/
  index.js        API, auth, upload, planificateur, SPA
  store.js        stockage JSON, CRUD, fusion WhatsApp
  sync.js         lecture des chaînes WhatsApp (CDP), analyse des annonces
  seed.js         réinitialisation du catalogue
  data/           produits, catalogue de départ, état de synchronisation
src/
  pages/          Accueil, Catalogue, Produit, Boutiques, Contact, Admin
  components/     en-tête, pied de page, logo, cartes produit
  lib/            API, constantes (numéros, boutiques), formatage
public/
  brand/          logo et favicon provisoires
  images/         photos produits
```

## Notes

- Contact uniquement via les numéros WhatsApp affichés : **+229 01 51 22 12 22** (principal),
  **+229 01 90 10 53 78**, **+229 01 97 66 98 61**.
- Aucune information de livraison, de paiement mobile ou d’horaires n’est inventée : le site renvoie
  vers WhatsApp pour confirmation.
- Le logo et la charte actuels sont des **placeholders** en attendant les fichiers officiels.
