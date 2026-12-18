# Import study – plateforme d'arbitrage du niveau d'import

Plateforme web pour arbitrer le niveau d'import de chaque produit (Category LV2) et de chaque entité (EH, France, UK, IR, Spain, EE), selon trois scénarios : S1 2027, S2 2028, S3 2029.

- **Dashboard** : économies par scénario, vision management et vision pays côte à côte.
- **Scenarios (Management vision)** : cible fixée par le management, par produit et par entité.
- **Scenarios (Country vision)** : chaque pays corrige ses données de base (mode d'achat, origine) et fixe sa cible.
- **Assumptions & definitions** : grille de taux, modifiable par type de produit, et définitions.

Developed by Peers Group.

**Adresse de la plateforme : https://damienlongevialle94.github.io/import-study-platform/**

## Architecture et sécurité

| Élément | Où | Contient des données ? |
|---|---|---|
| Code (`index.html`, `app.js`, `styles.css`, `config.js`) | Ce dépôt GitHub (public), publié avec GitHub Pages | Non |
| Données de l'Excel, choix des utilisateurs, taux | Base Supabase (PostgreSQL, région UE) | Oui |
| Fichier `seed.sql` (chargement des données) | Jamais dans GitHub : transmis à part | Oui |

- Comme sur la plateforme Europe Snacks BFP, on entre son **nom** et le **code d'accès** commun. Aucun compte Supabase n'est nécessaire et aucun e-mail n'est envoyé. Supabase ouvre une session anonyme, et la base vérifie le code (stocké uniquement sous forme chiffrée) avant de donner accès aux données.
- Les administrateurs dont l'e-mail figure dans `allowed_users` peuvent aussi se connecter avec un e-mail et un mot de passe (lien « Administrator sign-in »).
- Sans le bon code, la base ne renvoie aucune donnée, même à quelqu'un qui a le lien du site. Ce contrôle est fait par les règles de sécurité de la base (Row Level Security).
- La clé `anon` de `config.js` est prévue pour être publique. Ce sont les règles de la base qui protègent les données, pas cette clé.
- La base enregistre qui a modifié chaque choix, et quand (`updated_by`, `updated_at`).

## Mise en place (environ 15 minutes)

### 1. Créer la base Supabase
1. Crée un compte sur https://supabase.com, puis **New project**. Choisis une région en Europe (Paris ou Frankfurt) et note le mot de passe de la base.
2. **SQL Editor** → New query → colle le contenu de `supabase/schema.sql` → **Run**.
3. **SQL Editor** → New query → colle le contenu de `seed.sql` (fichier transmis à part) → **Run**. Les 83 produits sont chargés.
4. Ajoute les personnes autorisées, une ligne par personne :
   ```sql
   insert into public.allowed_users (email) values
     ('damien@exemple.com'),
     ('prenom.nom@client.com')
   on conflict do nothing;
   ```

### 2. Mettre en place le code d'accès (aucun e-mail n'est envoyé)
1. **SQL Editor** : exécute `supabase/access_code.sql`.
2. **Authentication → Sign In / Providers** : active **Allow anonymous sign-ins**.
3. **SQL Editor** : choisis le code (8 caractères minimum) et exécute `select public.set_access_code('ton-code');`.
4. Transmets aux utilisateurs l'adresse du site et le code, de préférence par deux canaux différents.

### 3. Renseigner `config.js`
Dans **Project Settings → API**, copie la **Project URL** et la clé **anon public** dans `config.js`, puis fais un commit.

### 4. Mettre le site en ligne (Netlify, gratuit, fonctionne avec un dépôt privé)
1. https://app.netlify.com → **Add new site → Import an existing project → GitHub** → choisis ce dépôt.
2. Build command : vide. Publish directory : `/`. **Deploy**.
3. Copie l'adresse obtenue (par exemple `https://import-study.netlify.app`) : c'est le lien à envoyer aux utilisateurs.

Autre possibilité : GitHub Pages. Il demande un dépôt public ou un abonnement GitHub payant. Le code ne contient aucune donnée, donc un dépôt public reste sûr.

## Gestion courante
- **Donner l'accès à quelqu'un** : envoie-lui l'adresse du site et le code d'accès.
- **Changer le code et couper tous les accès en cours** : `select public.set_access_code('nouveau-code', true);`. Chacun devra saisir le nouveau code.
- **Voir qui est entré** : `select name, joined_at from public.members order by joined_at desc;`
- **Voir qui a modifié quoi** : `select * from public.changes_log order by updated_at desc;`
- **Mettre à jour les données de l'Excel** : `python tools/excel_to_seed.py "fichier.xlsx" > seed.sql`, puis exécute `seed.sql` dans le SQL Editor. Garde l'ordre des lignes de l'onglet *Scenario per country* : les choix déjà saisis sont rattachés au numéro de ligne.
- **Exporter les choix** : bouton *Copy table* dans chaque onglet (collage direct dans Excel), ou **Table Editor → overrides → Export CSV** dans Supabase.
- **Revenir à l'Excel** : `delete from public.overrides;` efface tous les choix saisis.

## Règles de calcul
Économie = spend 2025 de l'entité × (− variation de coût), selon la grille « mode d'achat actuel → niveau cible » :

| Actuel → cible | Mixed 80/20 | Mixed 50/50 | Import |
|---|---|---|---|
| Distributor | −2 % | −5 % | −10 % |
| Producer | −2 % | −5 % | −10 % |
| Mixed (50/50) | +3 % | 0 % | −5 % |
| N/A | −1 % | −2,5 % | −5 % |

- *No change* vaut toujours 0 %.
- **Exception Asie** : 0 % pour un achat Producer ou Mixed dont l'origine est déjà en Asie.
- Ces taux se modifient dans l'onglet *Assumptions & definitions*, pour tous les types de produit ou pour un type de produit précis.
