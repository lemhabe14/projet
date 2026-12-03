# Boulangerie ERP : fonctionnalités

ERP **simple** pour gérer une boulangerie : seulement ce qui sert vraiment au quotidien.
Pas de SSO, pas de Keycloak, pas de rôles ni de permissions.

Technique : Cloudflare Workers + Hono + D1 (voir le [README](../README.md)).

## Version 1

1. **Connexion** : email + mot de passe. Tous les utilisateurs ont accès à tout.
2. **Produits et prix** : catalogue (pain, viennoiseries, gâteaux…), catégorie, prix, actif / inactif.
3. **Caisse (ventes)** : vente rapide, monnaie à rendre, paiement espèces ou mobile money (Bankily, Masrvi, Sedad…), ticket, clôture de caisse.
4. **Production du jour** : quantités prévues et produites, invendus et pertes de fin de journée.
5. **Stock matières premières** : farine, sucre, levure, beurre, gaz… entrées, sorties, alerte stock bas.
6. **Achats et fournisseurs** : achat, fournisseur, montant payé et reste dû.
7. **Commandes clients** : gâteaux sur commande (client, téléphone, date de retrait, acompte, statut).
8. **Dépenses** : loyer, électricité, salaires, transport…
9. **Tableau de bord** : chiffre d'affaires jour / semaine / mois, bénéfice simple, meilleures ventes, pertes.

## Avancement

- [x] Connexion
- [x] Produits et catégories
- [x] Caisse : vente, monnaie à rendre, espèces / Bankily / Masrvi / Sedad, ticket imprimable, annulation d'une vente
- [x] Ventes du jour et clôture de caisse (totaux par mode de paiement, impression)
- [x] Tableau de bord : chiffre d'affaires jour / semaine / mois, comparaison avec hier, 7 derniers jours, meilleures ventes, paiements du jour, dernières ventes
- [x] Production du jour : prévu, produit, vendu (depuis la caisse), invendus, pertes, écart à vérifier ; production et pertes du mois sur le tableau de bord
- [x] Stock matières premières : entrées, sorties, inventaire, historique, seuil d'alerte ; alerte « Stock bas » sur le tableau de bord
- [x] Achats et fournisseurs : achat sur plusieurs lignes, matières entrées automatiquement en stock, paiement en plusieurs fois, reste à payer par fournisseur ; achats du mois et dettes sur le tableau de bord
- [x] Commandes clients : client, téléphone, date et heure de retrait, acompte et solde encaissés dans la caisse, à préparer / prête / retirée / annulée ; commandes du jour et de demain (et en retard) sur le tableau de bord
- [x] Dépenses par mois et par catégorie ; bénéfice simple du mois (ventes − achats − dépenses) sur le tableau de bord

- [x] Interface en français et en arabe (bouton Français · العربية dans le menu et sur la page de connexion, écriture de droite à gauche)

- [x] Affichage adapté au téléphone (menu, listes en cartes, formulaires sur une colonne)
- [x] Recettes : chaque produit indique les matières pour 1 pièce, retirées du stock quand la production est enregistrée

La version 1 est complète.

## Plus tard (version 2)

- Clients à crédit (livraison aux boutiques et restaurants, payée plus tard).
- Coût de revient des produits (à partir des recettes et des prix d'achat).

## Hors périmètre

SSO / Keycloak, rôles et permissions, comptabilité complète, paie et RH, plusieurs boutiques, fidélité / CRM, boutique en ligne, suivi des lots et péremptions, TVA à plusieurs taux, prévisions automatiques.
