// Crée (ou met à jour) le compte administrateur.
// Utilisation : npm run admin -- <email> <mot de passe> [nom]
// Écrit admin.sql, à exécuter ensuite avec wrangler (voir README).
import { pbkdf2Sync, randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';

const [email, motDePasse, nom = 'Admin'] = process.argv.slice(2);
if (!email || !motDePasse) {
    console.error('Utilisation : npm run admin -- <email> <mot de passe> [nom]');
    process.exit(1);
}
if (motDePasse.length < 8) {
    console.error('Le mot de passe doit faire au moins 8 caractères.');
    process.exit(1);
}

// Mêmes réglages que src/lib/motdepasse.ts : PBKDF2-SHA256, 100 000 itérations, sel de 16 octets
const iterations = 100000;
const sel = randomBytes(16);
const empreinte = pbkdf2Sync(motDePasse, sel, iterations, 32, 'sha256');
const hash = `pbkdf2$${iterations}$${sel.toString('base64')}$${empreinte.toString('base64')}`;

const q = (s) => `'${String(s).replaceAll("'", "''")}'`;
const adresse = q(email.trim().toLowerCase());
const sql = [
    `INSERT INTO users (name, email, password) VALUES (${q(nom)}, ${adresse}, ${q(hash)})`,
    `ON CONFLICT(email) DO UPDATE SET name = excluded.name, password = excluded.password, updated_at = datetime('now');`,
    // Déconnecte les sessions ouvertes avec l'ancien mot de passe
    `DELETE FROM sessions WHERE user_id = (SELECT id FROM users WHERE email = ${adresse});`,
    '',
].join('\n');

writeFileSync('admin.sql', sql);
console.log('admin.sql écrit. Exécutez maintenant :');
console.log('  npx wrangler d1 execute boulangerie --remote --file=admin.sql   (en ligne)');
console.log('  npx wrangler d1 execute boulangerie --local --file=admin.sql    (en local)');
