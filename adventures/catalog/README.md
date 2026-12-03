# Catalogue des aventures

Chaque fichier `*.json` de ce dossier est une aventure jouable, proposée à l'hôte avant la partie.

- Format : `../schema.json` (voir `docs/architecture.md`, section « Format des aventures »).
- Nommage : `<id>.json` (ex. `nuit-a-malbrume.json`), l'`id` du fichier doit être unique.
- Validation : `npm run validate:adventures` ; `npm test` valide aussi tout le catalogue.
- Une aventure invalide fait échouer les tests et n'est jamais chargée par le serveur.

L'exemple de référence du format est `../examples/mini-aventure.json` (hors catalogue).
