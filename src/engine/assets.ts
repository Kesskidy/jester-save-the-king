/** asset('salle3/salle3_fond.webp') : chemin valable en local et sur GitHub Pages. */
export const asset = (path: string): string => `${import.meta.env.BASE_URL}assets/${path}`;
