import { describe, expect, it } from 'vitest';
import { getRoomDebugPreset, parseBootParams, parseRoomParam } from './debug';

describe('Raccourcis URL & presets ?salle=N (debug.ts)', () => {
  it('parse proprement les paramètres salle, debug, lab et demo', () => {
    expect(parseBootParams('')).toEqual({ lab: false, demo: null, salle: null, debug: false });
    expect(parseBootParams('?salle=5&debug=1')).toEqual({ lab: false, demo: null, salle: 'room5', debug: true });
    expect(parseBootParams('?lab=1')).toEqual({ lab: true, demo: null, salle: null, debug: false });
    expect(parseBootParams('?demo=ui-kit')).toEqual({ lab: true, demo: 'ui-kit', salle: null, debug: false });
  });

  it('rejette les numéros de salle hors 1..7', () => {
    expect(parseRoomParam('0')).toBeNull();
    expect(parseRoomParam('8')).toBeNull();
    expect(parseRoomParam('abc')).toBeNull();
    expect(parseRoomParam('room4')).toBe('room4');
  });

  it('fournit les objets et preuves attendus par la matrice ?salle=N', () => {
    const s5 = getRoomDebugPreset('room5');
    expect(s5.inventory).toContain('manivelle');
    expect(s5.inventory).toContain('billet-chiffre');
    expect(s5.notebook).toContain('message-decode');
    expect(s5.evidence).toEqual(['flacon-vide', 'registre-reserve', 'registre-rondes']);

    const s7 = getRoomDebugPreset('room7');
    expect(s7.evidence?.length).toBe(8);
  });
});
