<?php

if (! function_exists('nombre')) {
    /**
     * En arabe (écriture de droite à gauche), isole un nombre pour que
     * « 12 500 » ne soit pas lu « 500 12 ». En français, ne change rien.
     */
    function nombre(string $texte): string
    {
        return app()->isLocale('ar') ? "\u{2066}{$texte}\u{2069}" : $texte;
    }
}

if (! function_exists('mru')) {
    /**
     * Affiche un montant en ouguiyas : 12 500 MRU (12 500 أوقية en arabe).
     */
    function mru(?int $montant): string
    {
        return nombre(number_format($montant ?? 0, 0, ',', ' ')).' '.__('MRU');
    }
}

if (! function_exists('qte')) {
    /**
     * Affiche une quantité sans zéros inutiles : 12, 2,5, 0,125.
     */
    function qte(int|float|null $quantite): string
    {
        $texte = number_format((float) $quantite, 3, ',', ' ');

        return nombre(rtrim(rtrim($texte, '0'), ','));
    }
}
