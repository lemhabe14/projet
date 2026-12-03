<?php

if (! function_exists('mru')) {
    /**
     * Affiche un montant en ouguiyas : 12 500 MRU.
     */
    function mru(?int $montant): string
    {
        return number_format($montant ?? 0, 0, ',', ' ').' MRU';
    }
}

if (! function_exists('qte')) {
    /**
     * Affiche une quantité sans zéros inutiles : 12, 2,5, 0,125.
     */
    function qte(int|float|null $quantite): string
    {
        $texte = number_format((float) $quantite, 3, ',', ' ');

        return rtrim(rtrim($texte, '0'), ',');
    }
}
