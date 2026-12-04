# Boulangerie Aacloud : fonctionnalités

ERP **simple** pour gérer une boulangerie : seulement ce qui sert vraiment au quotidien.
Pas de rôles ni de permissions : tous les comptes ont accès à tout.

Technique : Cloudflare Workers + Hono + D1 (voir le [README](../README.md)).

## L'application

Une seule fenêtre avec des onglets en haut :

1. **Caisse** : vente rapide, monnaie à rendre, paiement espèces ou mobile money (Bankily, Masrvi, Sedad), ticket imprimable.
2. **Produits** : catalogue, prix, actif / inactif, rangés par catégorie (bouton « Catégories »).
3. **Stock** : matières premières (farine, sucre, levure…), entrées, sorties, inventaire, historique, alerte « Stock bas ».
4. **Ventes** : ventes du jour, clôture de caisse par mode de paiement, annulation d'une vente.
5. **Dépenses** : loyer, électricité, salaires, transport, matières premières… par mois et par catégorie.

Interface en français et en arabe, adaptée au téléphone (les 5 onglets tiennent sur une seule ligne). Le menu ☰ en haut à droite contient la langue et la déconnexion.

## Retiré pour rester simple

Le 4 décembre 2026 : tableau de bord, production du jour, commandes clients, recettes (lien produits ↔ stock), achats et fournisseurs.
Un achat de farine ou de sucre se note maintenant comme une dépense (catégorie « Matières premières ») et la quantité comme une entrée dans Stock.
Les anciennes données restent dans la base ; l'ancienne version est dans Git (tag `avant-simplification`).

## Hors périmètre

Rôles et permissions, comptabilité complète, paie et RH, plusieurs boutiques, fidélité / CRM, boutique en ligne, TVA, prévisions automatiques.
