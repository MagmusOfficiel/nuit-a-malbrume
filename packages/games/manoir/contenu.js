// Contenu JSON de Meurtre au manoir (suspects, armes, pièces, plan).
// Lu une seule fois au chargement du module ; le moteur reste pur.
import { readFileSync } from 'node:fs';

export const CONTENT = JSON.parse(readFileSync(new URL('./content/manoir.json', import.meta.url), 'utf8'));
