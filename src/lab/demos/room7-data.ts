import type { EvidenceId } from '../../engine/types';
import type { InnocentId, RankId, SuspectId } from '../../puzzles/verdict';
import type { LayerBox } from './room1-layout';

/** Boîtes en % de la scène 16:9. Les persos sont derrière la tablée (pieds cachés par la nappe). */
export const ROOM7_LAYOUT = {
  tablee: { x: 12.65, y: 50.39, w: 74.71, h: 35.16 },
  carafe: { x: 40.92, y: 40.33, w: 4.63, h: 26.99 },
  roi: { x: 42.55, y: 20, w: 14.9, h: 44 },
  coupe: { x: 55.2, y: 41, w: 2.6, h: 7.5 },
  queux: { x: 9.5, y: 25, w: 17.5, h: 40 },
  echanson: { x: 28.4, y: 18, w: 9.5, h: 46 },
  connetable: { x: 59.5, y: 19, w: 18.9, h: 46 },
  chambellan: { x: 77.5, y: 17, w: 12.5, h: 48 },
  // premier plan, de dos face à la cour, cadré à mi-corps (jambes hors champ), tête sous celles des suspects
  bouffon: { x: 14, y: 47, w: 32, h: 60 },
  flaque: { x: 33, y: 86, w: 22, h: 9 },
} satisfies Record<string, LayerBox>;

/** Point de la déchirure sur la cape du Chambellan (en % de sa boîte) : cible du raccord du lambeau. */
export const CAPE_TEAR = { x: 19, y: 84 };

/** Zone verte de la jauge (fraction de la piste) et vitesse de l'aiguille (aller simple en s). */
export const PIROUETTE_ZONE = { from: 0.33, to: 0.67 };
export const PIROUETTE_SWEEP_S = 1.3;
/** Temps pendant lequel l’aiguille reste figée pour montrer où le coup est tombé (ms). */
export const PIROUETTE_FREEZE_MS = 650;

/** Temps restant sur la bougie à l'entrée en salle 7 (démo). */
export const START_SECONDS = 8 * 60;

/** Toutes les preuves (matrice ?salle=7). */
export const START_EVIDENCE: readonly EvidenceId[] = [
  'flacon-vide',
  'registre-reserve',
  'registre-rondes',
  'lambeau-bleu',
  'livre-comptes',
  'sceau-or',
  'ordre-requisition',
  'flacon-belladone-2',
];

export interface SuspectData {
  name: string;
  /** Détail trompeur visible sur le perso */
  detail: string;
  deposition: string;
  /** Visage avant / après disculpation (ou démasqué pour le Chambellan) */
  face: string;
  faceAfter: string;
}

export const SUSPECTS: Readonly<Record<SuspectId, SuspectData>> = {
  queux: {
    name: 'Maître Queux',
    detail: 'Un mortier plein d’herbes pilées dépasse de son tablier.',
    deposition: '« Cette cuisine est mon royaume, je n’ai jamais touché au vin du Roi ! »',
    face: 'salle2/salle2_perso_chef-surpris.webp',
    faceAfter: 'salle2/salle2_perso_chef-surpris.webp',
  },
  connetable: {
    name: 'Le Connétable',
    detail: 'Un anneau de clé vide pend à sa ceinture.',
    deposition: '« J’ai le trousseau d’un homme qui garde ce château, qui m’accuse ? »',
    face: 'salle7/salle7_perso_connetable-visage-bougon.webp',
    faceAfter: 'salle7/salle7_perso_connetable-visage-penaud.webp',
  },
  echanson: {
    name: 'Le Grand Échanson',
    detail: 'Une tache de vin rouge sur la manche.',
    // renvoie à l’ordre de réquisition : la carafe est passée par l’office « à l’insu du Grand Échanson »
    deposition:
      '« Je sers la carafe, donc c’est forcément moi ! Mais je le jure : on me l’a prise à la cave avant le banquet, sur ordre écrit… et rendue déjà pleine ! »',
    face: 'salle7/salle7_perso_echanson-visage-panique.webp',
    faceAfter: 'salle7/salle7_perso_echanson-visage-soulage.webp',
  },
  chambellan: {
    name: 'Le Chambellan',
    detail: 'Sa cape bleu roi est déchirée au bas du pan droit.',
    deposition: '« Où sont les preuves de ce bouffon ? »',
    face: 'salle7/salle7_perso_chambellan-visage-sur.webp',
    faceAfter: 'salle7/salle7_perso_chambellan-visage-demasque.webp',
  },
};

/** Objection du Bouffon quand la bonne preuve disculpe un innocent. */
export const CLEARED_LINES: Readonly<Record<InnocentId, string>> = {
  queux:
    'Le registre de la réserve, Majesté : le vin du toast en est sorti scellé, et le sceau n’a été brisé qu’hors de la cuisine. Ses herbes ? Du persil. Le crime le plus grave de Maître Queux, c’est sa sauce.',
  connetable:
    'Le registre des rondes : à l’heure du crime, le Connétable faisait le tour des remparts, et la clé manquante de son anneau ouvre… les cachots, où elle est restée. Il garde le château, pas la cave.',
  echanson:
    'Cet ordre de réquisition « signé » de l’Échanson a fait passer la carafe par l’office. Mais regardez le cachet : celui du Chambellan, encore poudré d’or. La signature est imitée. Sa tache ? Il sert le vin, Majesté, il ne le boit pas.',
};

/** Les trois coups portés au Chambellan. */
export const ACCUSATION_LINES: Readonly<Record<string, { bouffon: string; reply: string }>> = {
  'lambeau-bleu': {
    bouffon: 'Ce lambeau bleu roi, arraché dans le passage secret… va parfaitement à votre cape, Monseigneur.',
    reply: '« N’importe qui porte du bleu ! … Enfin, presque. »',
  },
  'livre-comptes': {
    bouffon: 'Le livre de comptes de l’intendance, gratté et réécrit. L’audit du Trésor avait lieu demain à l’aube : un Roi mort, et plus personne ne pèse les pièces.',
    reply: '« Ce sont… des approximations comptables ! »',
  },
  'sceau-or': {
    bouffon: 'Et votre sceau, taché de la même poudre d’or que les pages du livre… et que le cachet de l’ordre falsifié. Vous signez tous vos crimes, Monseigneur.',
    reply: '« … Le Roi n’aurait jamais dû compter son or. »',
  },
};

export const KING_LINES = {
  pour: 'L’Échanson remplit la coupe royale d’hypocras fumant. Le Roi la lève : « À ma santé ! »',
  firstMiss: 'Raté ! Le Bouffon trébuche dans ses grelots… Le Roi, amusé, hausse la coupe vers ses lèvres. Dernière chance !',
  saved: 'PIROUETTE ! La coupe vole, la carafe se fracasse sur les dalles. Le Roi, trempé : « BOUFFON ! Explique-toi, ou c’est le cachot ! »',
  objection: 'Le Roi désigne la cour : « Quatre de mes gens servaient ce banquet. Si l’un d’eux a voulu m’empoisonner, prouve-le ! »',
  twins:
    'Le Bouffon brandit deux flacons identiques : le vide, trouvé dans l’office, et son jumeau plein de belladone, caché dans le cabinet. La cour retient son souffle. Le Roi : « Continue… »',
  locked: 'Le Roi : « Tu accuses mon Chambellan ? Innocente d’abord les autres, ou tais-toi. »',
  already: 'Le Roi : « Tu l’as déjà dit, bouffon. Avance. »',
  wrong: [
    'Le Roi : « Ça ? Tu te moques de moi ? » Sa patience s’effrite.',
    'Murmures dans la cour. Le Roi tapote l’accoudoir : « Mauvaise pioche, bouffon. »',
    'Le Roi soupire : « Encore une ânerie et c’est le cachot. »',
  ],
  allCleared: 'Les trois serviteurs sont lavés de tout soupçon. Il ne reste qu’un nom… et il recule d’un pas.',
} as const;

export const RAT_HINTS = {
  pirouette: [
    'Le rat couine : clique quand l’aiguille est dans la bande verte. Elle s’arrête net là où tu as cliqué.',
    'Pas besoin de viser le centre : toute la bande verte compte. Barre d’espace possible.',
    'Attends que l’aiguille entre dans le vert par la gauche, puis clique tout de suite.',
  ],
  verdict: [
    'Le rat te regarde : chacun des trois serviteurs a un alibi écrit quelque part dans ton sac.',
    'Cuisine → registre de la réserve ; remparts → registre des rondes ; carafe → ordre de réquisition.',
    'Disculpe Queux, Connétable et Échanson avec ces trois documents, puis : lambeau, livre de comptes et sceau contre le Chambellan.',
  ],
} as const;

/** Coût des paliers d'indice (s) : gratuit, −20 s, −40 s. */
export const HINT_COSTS = [0, 20, 40] as const;

export type EndingId = 'victoire' | 'roi-effondre' | 'cachot' | 'temps-ecoule';

export const ENDINGS: Readonly<Record<EndingId, { title: string; text: string; art: string }>> = {
  victoire: {
    title: 'Le Chambellan est démasqué !',
    text: 'Le Connétable, ravi d’avoir été innocenté, passe lui-même les fers au Chambellan. L’Apothicaire est libéré des cachots, le banquet reprend… avec de l’eau. Le Bouffon garde sa place, et sa tête.',
    art: 'salle7_fin_victoire',
  },
  'roi-effondre': {
    title: 'Le Roi boit…',
    text: 'Une gorgée, un sourire, un hoquet. Le Roi s’affale dans la sauce. La cour, prudente, repose ses coupes. On cherche déjà un nouveau bouffon.',
    art: 'salle7_fin_roi-effondre',
  },
  cachot: {
    title: 'La patience royale est épuisée',
    text: 'Trop d’accusations farfelues. Le Bouffon rejoint l’Apothicaire au cachot, où ils montent un numéro de marionnettes pour les rats. Le Chambellan, lui, lève sa coupe.',
    art: 'salle7_fin_cachot',
  },
  'temps-ecoule': {
    title: 'La bougie s’est éteinte',
    text: 'Pendant que le Bouffon cherchait ses mots, le Chambellan a proposé un second toast. Personne ne l’a vu verser quoi que ce soit. Personne, sauf le rat.',
    art: 'salle7_fin_temps-ecoule',
  },
};

export const RANK_LABELS: Readonly<Record<RankId, { title: string; text: string }>> = {
  'bouffon-du-roi': { title: 'Bouffon du Roi', text: 'Parfait : vif, précis, et à peine aidé par le rat.' },
  'fou-de-la-cour': { title: 'Fou de la cour', text: 'L’essentiel y est. La cour rit avec toi, pas de toi.' },
  'fou-tout-court': { title: 'Fou tout court', text: 'Tu as sauvé le Roi… à force d’essais. On en rira longtemps.' },
};
