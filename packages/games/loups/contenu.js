// Contenu JSON des Loups de Malbrume (rôles, répartitions, durées fixes, narration).
// Lu une seule fois au chargement du module ; le moteur reste pur.
import { readFileSync } from 'node:fs';

export const CONTENT = JSON.parse(readFileSync(new URL('./content/loups.json', import.meta.url), 'utf8'));
