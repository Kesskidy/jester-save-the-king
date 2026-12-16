// Salle 4 : texte du dialogue avec l'Apothicaire (contenu seul, sans DOM).
export type Speaker = 'apothicaire' | 'bouffon';
export type ApoMood = 'prostre' | 'amuse' | 'rieur';
export type DialogueNodeId = 'intro' | 'hub' | 'why' | 'flask' | 'steps' | 'riddle';

export interface DialogueNode {
  /** humeur affichée pendant ce passage */
  mood?: ApoMood;
  /** répliques ; *texte* = didascalie en italique */
  lines: ReadonlyArray<readonly [Speaker, string]>;
  /** choix du Bouffon, proposés après les répliques (un choix déjà fait disparaît) */
  choices?: ReadonlyArray<{ label: string; next: DialogueNodeId }>;
  next?: DialogueNodeId;
}

export const SPEAKER_NAMES: Record<Speaker, string> = { apothicaire: 'L’Apothicaire', bouffon: 'Le Bouffon' };

// L'énigme poétique en rimes : Roi (coupe qui déborde) → Reine (bague d'argent/lune) → Prince (épée nue).
export const RIDDLE = [
  'L’ivresse déborde et rit de la soif vaine,',
  'Un pâle anneau de lune éclipse l’or hautain,',
  'L’acier sans fourreau ouvre la pierre ancienne.',
].join('\n');

/** Ce qu'il marmonne tant qu'il est prostré (avant le numéro de marionnette). */
export const SULK_LINES = [
  '…',
  'Laisse-moi. Deux jours que je pourris ici pour un crime que je n’ai pas commis.',
  'Va faire tes pitreries ailleurs, bouffon. Je n’ai plus le cœur à rire.',
];

export const AFTER_LINE = 'Va, bouffon. Et que le Roi ne boive pas une goutte de cet hypocras !';

export const APOTHECARY_DIALOGUE: Record<DialogueNodeId, DialogueNode> = {
  intro: {
    mood: 'rieur',
    lines: [
      ['apothicaire', 'Ha… Ha ha ha ! Un crâne coiffé d’un chapeau de garde… On dirait le Connétable un lendemain de fête !'],
      ['apothicaire', '*Il s’essuie les yeux.* Deux jours que je n’avais pas ri. Bon. Qu’est-ce que tu me veux, bouffon ?'],
    ],
    next: 'hub',
  },
  hub: {
    mood: 'amuse',
    lines: [],
    choices: [
      { label: 'Pourquoi t’a-t-on enfermé ?', next: 'why' },
      { label: 'Montrer le flacon vide', next: 'flask' },
    ],
  },
  why: {
    lines: [
      ['bouffon', 'Pourquoi t’a-t-on jeté ici ?'],
      ['apothicaire', '« Complot d’empoisonnement contre le Roi. » On m’a arrêté il y a deux jours, les mains encore dans mes onguents.'],
      ['apothicaire', 'Le banquet, c’est ce soir. J’étais déjà sous les verrous quand on a versé le poison. Fais le compte.'],
    ],
    next: 'hub',
  },
  flask: {
    lines: [
      ['bouffon', 'Le rat du goûteur a léché ce flacon. Il est mort avant d’avoir fini.'],
      ['apothicaire', 'Fais voir… *Il renifle le goulot, longuement.* Rien. Pas la moindre odeur. Et ce dépôt noir, au fond…'],
      ['apothicaire', 'De la belladone noire. Pure, elle foudroie au premier contact : ton rat n’a pas eu le temps de couiner.'],
      ['apothicaire', 'Mais diluée dans un vin chaud épicé, l’hypocras, elle n’a ni goût, ni odeur, ni couleur. Le Roi ne sentirait rien.'],
    ],
    next: 'steps',
  },
  steps: {
    lines: [
      ['bouffon', 'Qui aurait pu se procurer ça ?'],
      ['apothicaire', 'Avant qu’on m’arrête, j’ai entendu des pas. Derrière le mur de mon atelier… là où il n’y a que de la pierre.'],
      ['apothicaire', 'Un ancien passage de service, j’en mettrais ma main au feu. Les portraits royaux des couloirs en cachent l’entrée.'],
      ['apothicaire', '*Des pas lourds résonnent en haut de l’escalier.* Chut… le garde descend ! Je ne peux pas en dire plus à voix haute.'],
    ],
    next: 'riddle',
  },
  riddle: {
    lines: [
      ['apothicaire', '*Il froisse un bout de parchemin et le glisse vivement sous les barreaux.* Prends ce billet chiffré !'],
      ['apothicaire', 'Pour le déchiffrer, croise le poinçon sous ton flacon avec mes lunes à la craie sur le mur du fond. Fais vite !'],
    ],
  },
};
