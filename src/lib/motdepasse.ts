// Hachage des mots de passe avec PBKDF2-SHA256 (Web Crypto, disponible dans Workers).
// Format : pbkdf2$<itérations>$<sel base64>$<empreinte base64> — identique à scripts/creer-admin.mjs.

const ITERATIONS = 100_000; // maximum accepté par Cloudflare Workers

const enBase64 = (o: Uint8Array) => btoa(String.fromCharCode(...o));
const deBase64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function deriver(motDePasse: string, sel: Uint8Array, iterations: number): Promise<Uint8Array> {
    const cle = await crypto.subtle.importKey('raw', new TextEncoder().encode(motDePasse), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: sel, iterations }, cle, 256);
    return new Uint8Array(bits);
}

export async function hacher(motDePasse: string): Promise<string> {
    const sel = crypto.getRandomValues(new Uint8Array(16));
    const empreinte = await deriver(motDePasse, sel, ITERATIONS);
    return `pbkdf2$${ITERATIONS}$${enBase64(sel)}$${enBase64(empreinte)}`;
}

export async function verifier(motDePasse: string, stocke: string): Promise<boolean> {
    const [algo, iter, sel, attendu] = stocke.split('$');
    if (algo !== 'pbkdf2' || !iter || !sel || !attendu) return false;
    const calcule = await deriver(motDePasse, deBase64(sel), Number(iter));
    const ref = deBase64(attendu);
    if (calcule.length !== ref.length) return false;
    let diff = 0; // comparaison à temps constant
    for (let i = 0; i < ref.length; i++) diff |= calcule[i] ^ ref[i];
    return diff === 0;
}
