import type { LayerBox } from './types';

/**
 * Retourne true si la cible d'un événement clavier est un champ de saisie
 * (ex. textarea du carnet libre) afin d'éviter de déclencher des raccourcis de salle.
 */
export function isEditableTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') return false;
  const el = target as { tagName?: string; isContentEditable?: boolean };
  if (el.isContentEditable) return true;
  const tag = el.tagName?.toUpperCase();
  return tag === 'TEXTAREA' || tag === 'INPUT' || tag === 'SELECT';
}

export function boxStyle(b: LayerBox): string {
  return `left:${b.x}%;top:${b.y}%;width:${b.w}%;height:${b.h}%`;
}
