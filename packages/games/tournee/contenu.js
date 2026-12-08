// Contenu JSON de Tournée générale (cartes, T-48). Lu une seule fois au chargement du module ;
// le moteur reste pur.
import { readFileSync } from 'node:fs';

export const CONTENT = JSON.parse(readFileSync(new URL('./content/cartes.json', import.meta.url), 'utf8'));
