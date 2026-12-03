-- Mise à jour d'une base créée avant les recettes (à lancer une seule fois).
-- Une base neuve n'en a pas besoin : schema.sql contient déjà ces changements.
ALTER TABLE mouvements_stock ADD COLUMN production_id INTEGER;
CREATE INDEX IF NOT EXISTS mouvements_stock_production ON mouvements_stock(production_id);

CREATE TABLE IF NOT EXISTS recettes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    produit_id INTEGER NOT NULL REFERENCES produits(id) ON DELETE CASCADE,
    matiere_id INTEGER NOT NULL REFERENCES matieres(id) ON DELETE CASCADE,
    quantite REAL NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (produit_id, matiere_id)
);
