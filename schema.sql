-- Boulangerie ERP — schéma de la base Cloudflare D1 (SQLite)
-- Peut être relancé sans danger : les tables existantes et les données déjà présentes sont gardées.
-- Montants : entiers en MRU. Dates : texte AAAA-MM-JJ. Horodatages : texte « AAAA-MM-JJ HH:MM:SS » (UTC).

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password TEXT NOT NULL,              -- pbkdf2$itérations$sel$empreinte
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    data TEXT NOT NULL DEFAULT '{}',
    expires_at INTEGER NOT NULL          -- secondes depuis 1970
);
CREATE INDEX IF NOT EXISTS sessions_expires_at ON sessions(expires_at);

-- Limite des essais de connexion (5 par minute)
CREATE TABLE IF NOT EXISTS tentatives_connexion (
    cle TEXT PRIMARY KEY,
    essais INTEGER NOT NULL,
    fin INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nom TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS produits (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    categorie_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
    nom TEXT NOT NULL,
    prix INTEGER NOT NULL,               -- MRU
    actif INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS commandes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    client TEXT NOT NULL,
    telephone TEXT,
    date_retrait TEXT NOT NULL,          -- AAAA-MM-JJ
    heure_retrait TEXT,                  -- HH:MM
    description TEXT NOT NULL,
    prix INTEGER NOT NULL,               -- MRU
    statut TEXT NOT NULL DEFAULT 'a_preparer', -- a_preparer, prete, retiree, annulee
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS commandes_statut_date ON commandes(statut, date_retrait);

CREATE TABLE IF NOT EXISTS ventes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    commande_id INTEGER REFERENCES commandes(id) ON DELETE SET NULL, -- acompte ou solde d'une commande
    total INTEGER NOT NULL,
    mode_paiement TEXT NOT NULL,         -- especes, bankily, masrvi, sedad
    montant_recu INTEGER,                -- espèces seulement
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS ventes_created_at ON ventes(created_at);
CREATE INDEX IF NOT EXISTS ventes_commande_id ON ventes(commande_id);

CREATE TABLE IF NOT EXISTS vente_lignes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    vente_id INTEGER NOT NULL REFERENCES ventes(id) ON DELETE CASCADE,
    produit_id INTEGER REFERENCES produits(id) ON DELETE SET NULL,
    nom TEXT NOT NULL,                   -- copie du nom au moment de la vente
    prix_unitaire INTEGER NOT NULL,
    quantite INTEGER NOT NULL,
    total INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS vente_lignes_vente_id ON vente_lignes(vente_id);

CREATE TABLE IF NOT EXISTS productions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT NOT NULL,                  -- AAAA-MM-JJ
    produit_id INTEGER REFERENCES produits(id) ON DELETE SET NULL,
    nom TEXT NOT NULL,                   -- copie du nom du produit
    prix_unitaire INTEGER NOT NULL,      -- copie du prix, pour chiffrer les pertes
    quantite_prevue INTEGER,
    quantite_produite INTEGER NOT NULL DEFAULT 0,
    invendus INTEGER,                    -- restés en fin de journée
    pertes INTEGER,                      -- jetés ou abîmés
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (date, produit_id)
);
CREATE INDEX IF NOT EXISTS productions_date ON productions(date);

CREATE TABLE IF NOT EXISTS matieres (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nom TEXT NOT NULL UNIQUE,
    unite TEXT NOT NULL,                 -- kg, L, sac, bouteille…
    stock REAL NOT NULL DEFAULT 0,
    seuil_alerte REAL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS mouvements_stock (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    matiere_id INTEGER NOT NULL REFERENCES matieres(id) ON DELETE CASCADE,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    type TEXT NOT NULL,                  -- entree, sortie, inventaire, production
    quantite REAL NOT NULL,              -- variation : + pour une entrée, − pour une sortie
    stock_apres REAL NOT NULL,
    note TEXT,
    production_id INTEGER,               -- ligne de production qui a utilisé la matière
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS mouvements_stock_matiere ON mouvements_stock(matiere_id, created_at);
CREATE INDEX IF NOT EXISTS mouvements_stock_production ON mouvements_stock(production_id);

-- Recette d'un produit : les matières nécessaires pour fabriquer 1 pièce
CREATE TABLE IF NOT EXISTS recettes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    produit_id INTEGER NOT NULL REFERENCES produits(id) ON DELETE CASCADE,
    matiere_id INTEGER NOT NULL REFERENCES matieres(id) ON DELETE CASCADE,
    quantite REAL NOT NULL,              -- dans l'unité de la matière (kg, L…)
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (produit_id, matiere_id)
);

CREATE TABLE IF NOT EXISTS fournisseurs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nom TEXT NOT NULL UNIQUE,
    telephone TEXT,
    note TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS achats (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    fournisseur_id INTEGER NOT NULL REFERENCES fournisseurs(id) ON DELETE RESTRICT,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    date TEXT NOT NULL,                  -- AAAA-MM-JJ
    total INTEGER NOT NULL,              -- MRU
    note TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS achats_date ON achats(date);

CREATE TABLE IF NOT EXISTS achat_lignes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    achat_id INTEGER NOT NULL REFERENCES achats(id) ON DELETE CASCADE,
    matiere_id INTEGER REFERENCES matieres(id) ON DELETE SET NULL,
    designation TEXT NOT NULL,
    quantite REAL,
    montant INTEGER NOT NULL,            -- MRU, prix de la ligne
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS paiements_achat (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    achat_id INTEGER NOT NULL REFERENCES achats(id) ON DELETE CASCADE,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    date TEXT NOT NULL,
    montant INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS depenses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    date TEXT NOT NULL,                  -- AAAA-MM-JJ
    categorie TEXT NOT NULL,
    libelle TEXT,
    montant INTEGER NOT NULL,            -- MRU
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS depenses_date ON depenses(date);

-- Visites : une ligne par visiteur et par jour (à consulter dans la console D1 de Cloudflare).
-- Exemple :
--   select day as jour, device as appareil, os as systeme, browser as navigateur,
--          page_views as ecrans, logged_in as connecte,
--          time(first_at / 1000, 'unixepoch') as premiere_heure,
--          time(last_at / 1000, 'unixepoch') as derniere_heure
--   from visits order by last_at desc;
CREATE TABLE IF NOT EXISTS visits (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    visitor TEXT NOT NULL,               -- identifiant anonyme gardé dans un cookie (1 an)
    day TEXT NOT NULL,                   -- AAAA-MM-JJ (UTC = heure de Mauritanie)
    device TEXT NOT NULL,                -- Téléphone, Tablette, Ordinateur
    os TEXT NOT NULL,                    -- Android, iPhone, iPad, Windows, macOS, Linux…
    browser TEXT NOT NULL,               -- Chrome, Safari, Samsung Internet, Firefox…
    country TEXT,                        -- code pays (MR, FR…)
    page_views INTEGER NOT NULL DEFAULT 1, -- nombre d'écrans ouverts ce jour-là
    logged_in INTEGER NOT NULL DEFAULT 0,  -- 1 si la personne s'est connectée à l'ERP
    user_name TEXT,                      -- nom du compte utilisé
    first_at INTEGER NOT NULL,           -- millisecondes depuis 1970
    last_at INTEGER NOT NULL,
    UNIQUE (visitor, day)
);
CREATE INDEX IF NOT EXISTS visits_last_at ON visits(last_at);

-- ---------- Données d'exemple (prix fictifs, à remplacer par les vrais) ----------
INSERT OR IGNORE INTO categories (id, nom) VALUES
    (1, 'Pains'), (2, 'Viennoiseries'), (3, 'Gâteaux'), (4, 'Boissons');

INSERT OR IGNORE INTO produits (id, categorie_id, nom, prix) VALUES
    (1, 1, 'Baguette', 10),
    (2, 1, 'Pain de mie', 60),
    (3, 1, 'Pain complet', 20),
    (4, 2, 'Croissant', 30),
    (5, 2, 'Pain au chocolat', 35),
    (6, 2, 'Pain aux raisins', 35),
    (7, 3, 'Gâteau au chocolat', 1500),
    (8, 3, 'Tarte aux fruits', 1200),
    (9, 3, 'Part de cake', 50),
    (10, 4, 'Eau 1,5 L', 30),
    (11, 4, 'Jus', 50);

-- Compte administrateur par défaut : admin@boulangerie.local / boulangerie2026
-- À changer : « npm run admin -- <email> <mot de passe> » puis exécuter admin.sql (voir README).
INSERT OR IGNORE INTO users (id, name, email, password) VALUES
    (1, 'Admin', 'admin@boulangerie.local', 'pbkdf2$100000$jk4nELbnr4T5NeH2HIl6JA==$L2Mq3zBEMDzdxfyYV5M0MjnkuYWftdw5P6I9bFtuMQA=');
