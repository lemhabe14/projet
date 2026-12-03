// Compte les visites dans la table « visits » : une ligne par visiteur et par jour,
// avec l'appareil (téléphone / tablette / ordinateur), le système (Android, iPhone…) et le navigateur.
import { createMiddleware } from 'hono/factory';
import { getCookie } from 'hono/cookie';
import type { Env } from '../types';

const COOKIE = 'visiteur';

type Appareil = { device: string; os: string; browser: string };

/** Reconnaît l'appareil à partir du User-Agent (et des indices envoyés par Chrome / Edge). */
export function reconnaitre(ua: string, plateforme = '', mobile = ''): Appareil {
    plateforme = plateforme.replace(/"/g, '');

    let os = 'Autre';
    if (/iPhone|iPod/.test(ua)) os = 'iPhone';
    else if (/iPad/.test(ua)) os = 'iPad';
    else if (/Android/i.test(ua) || plateforme === 'Android') os = 'Android';
    else if (/Windows/.test(ua) || plateforme === 'Windows') os = 'Windows';
    else if (/CrOS/.test(ua) || plateforme === 'Chrome OS') os = 'ChromeOS';
    else if (/Macintosh|Mac OS X/.test(ua) || plateforme === 'macOS') os = 'macOS';
    else if (/Linux/.test(ua) || plateforme === 'Linux') os = 'Linux';

    let device = 'Ordinateur';
    if (os === 'iPhone') device = 'Téléphone';
    else if (os === 'iPad') device = 'Tablette';
    else if (os === 'Android') device = /Mobile/.test(ua) || mobile === '?1' ? 'Téléphone' : 'Tablette';
    else if (mobile === '?1' || /Mobile|Windows Phone/.test(ua)) device = 'Téléphone';

    // L'ordre compte : Edge, Opera et Samsung se présentent aussi comme « Chrome » / « Safari »
    const navigateurs: [RegExp, string][] = [
        [/WhatsApp/, 'WhatsApp'],
        [/FBAN|FBAV|FB_IAB/, 'Facebook'],
        [/Instagram/, 'Instagram'],
        [/EdgA?\/|EdgiOS\//, 'Edge'],
        [/OPR\/|Opera|OPiOS/, 'Opera'],
        [/SamsungBrowser/, 'Samsung Internet'],
        [/Firefox\/|FxiOS\//, 'Firefox'],
        [/CriOS\/|Chrome\//, 'Chrome'],
        [/Safari\//, 'Safari'],
    ];
    const browser = navigateurs.find(([motif]) => motif.test(ua))?.[1] ?? 'Autre';

    return { device, os, browser };
}

function nouvelId(): string {
    return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Après chaque page HTML affichée, ajoute ou met à jour la visite du jour (sans ralentir la réponse). */
export const compterVisites = createMiddleware<Env>(async (c, next) => {
    await next();

    if (c.req.method !== 'GET' || c.res.status !== 200) return;
    if (!(c.res.headers.get('content-type') ?? '').includes('text/html')) return;
    const ua = c.req.header('user-agent') ?? '';
    if (/bot|crawl|spider|preview|curl|wget|python|headless/i.test(ua)) return; // robots et aperçus de liens

    let visiteur = getCookie(c, COOKIE);
    if (!visiteur || !/^[0-9a-f]{32}$/.test(visiteur)) {
        visiteur = nouvelId();
        const https = new URL(c.req.url).protocol === 'https:';
        c.res.headers.append('Set-Cookie', `${COOKIE}=${visiteur}; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000${https ? '; Secure' : ''}`);
    }

    const { device, os, browser } = reconnaitre(ua, c.req.header('sec-ch-ua-platform') ?? '', c.req.header('sec-ch-ua-mobile') ?? '');
    const pays = (c.req.raw as { cf?: { country?: string } }).cf?.country ?? null;
    const user = c.var.user;
    const maintenant = Date.now();
    const jour = new Date(maintenant).toISOString().slice(0, 10);

    const ecrire = c.env.DB.prepare(
        `INSERT INTO visits (visitor, day, device, os, browser, country, page_views, logged_in, user_name, first_at, last_at)
         VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)
         ON CONFLICT(visitor, day) DO UPDATE SET
             page_views = page_views + 1,
             last_at = excluded.last_at,
             logged_in = MAX(logged_in, excluded.logged_in),
             user_name = COALESCE(excluded.user_name, user_name),
             device = excluded.device, os = excluded.os, browser = excluded.browser,
             country = COALESCE(excluded.country, country)`,
    )
        .bind(visiteur, jour, device, os, browser, pays, user ? 1 : 0, user?.name ?? null, maintenant, maintenant)
        .run()
        .catch((e) => console.error('visite non enregistrée', e));

    // Enregistré en arrière-plan : la page part tout de suite
    try {
        c.executionCtx.waitUntil(ecrire);
    } catch {
        await ecrire;
    }
});
