/**
 * Résout un chemin d'asset relatif à `public/assets/` en passant par `import.meta.env.BASE_URL`
 * pour éviter les 404 lors du déploiement sur GitHub Pages.
 * Exemple : `asset('salle3/salle3_fond.webp')` -> `./assets/salle3/salle3_fond.webp`
 */
export function asset(relativePath: string): string {
  const base = import.meta.env.BASE_URL.endsWith('/')
    ? import.meta.env.BASE_URL
    : `${import.meta.env.BASE_URL}/`;
  const clean = relativePath.replace(/^\/+/, '');
  return `${base}assets/${clean}`;
}
