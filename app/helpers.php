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
