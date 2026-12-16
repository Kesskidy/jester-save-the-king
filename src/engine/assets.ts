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

let fontsInjected = false;

/**
 * Injecte une seule fois les déclarations @font-face auto-hébergées en passant par `asset()`
 * (compatible dev, preview et GitHub Pages avec base './').
 */
export function ensureGameFonts(): void {
  if (fontsInjected || typeof document === 'undefined') return;
  fontsInjected = true;
  const style = document.createElement('style');
  style.dataset.gameFonts = 'true';
  style.textContent = `
    @font-face {
      font-family: 'Reenie Beanie';
      font-style: normal;
      font-weight: 400;
      font-display: swap;
      src: url('${asset('common/fonts/reenie-beanie.woff2')}') format('woff2');
    }
    @font-face {
      font-family: 'Bad Script';
      font-style: normal;
      font-weight: 400;
      font-display: swap;
      src: url('${asset('common/fonts/bad-script.woff2')}') format('woff2');
    }
    :root {
      --ui-frame-url: url('${asset('common/common_ui_cadre-bois.webp')}');
    }
  `;
  document.head.appendChild(style);
}
