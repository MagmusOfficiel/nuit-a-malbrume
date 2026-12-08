// Contenu JSON de L'Imposteur (paires de mots, T-47). Lu une seule fois au chargement du module ;
// le moteur reste pur.
import { readFileSync } from 'node:fs';

export const CONTENT = JSON.parse(readFileSync(new URL('./content/mots.json', import.meta.url), 'utf8'));
