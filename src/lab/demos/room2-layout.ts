// Généré depuis les calques plein format de la salle 2 (positions en % de la scène 16:9).
import type { LayerBox } from './room1-layout';

export const ROOM2_LAYOUT = {
  salle2_obj_tonneau: { x: 0.55, y: 69.41, w: 16.69, h: 30.59 },
  // Bouffon accroupi derrière le tonneau : seuls la tête et les épaules dépassent
  salle2_perso_bouffon_cache: { x: 3.4, y: 51, w: 11.8, h: 34 },
  // Bouffon qui détale vers l'entrée de service quand il est repéré
  salle2_perso_bouffon_fuite: { x: 40, y: 52, w: 19.2, h: 46 },
  salle2_obj_livre: { x: 71.03, y: 44.25, w: 13.49, h: 13.33 },
  salle2_obj_coffre: { x: 84.82, y: 57.25, w: 10.85, h: 17.71 }, // descendu de 1,5 % pour poser sur le banc du nouveau fond
  salle2_obj_porte: { x: 26.62, y: 33.07, w: 5.18, h: 24.18 },
  salle2_obj_meubles: { x: 14.3, y: 49.15, w: 85.11, h: 50.85 },
  salle2_obj_mortier: { x: 91.43, y: 67.06, w: 6.29, h: 8.5 },
  salle2_obj_affiche: { x: 86.84, y: 25.1, w: 7.32, h: 22.42 },
  /** cadre commun aux deux poses (salle2_perso_chef-dos / -surpris) */
  salle2_perso_chef: { x: 9.38, y: 27.45, w: 19.93, h: 45.49 },
} satisfies Record<string, LayerBox>;
