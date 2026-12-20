import { describe, expect, it } from 'vitest';
import { ageRange, shelfHeading } from '../../src/ui/StartScreen.tsx';

describe('start screen shelf heading', () => {
  it('names two, three and four tracks in words', () => {
    expect(shelfHeading(2)).toBe('Dve trasy');
    expect(shelfHeading(3)).toBe('Tri trasy');
    expect(shelfHeading(4)).toBe('Štyri trasy');
  });

  it('falls back to plain „Trasy“ for any other count', () => {
    for (const n of [0, 1, 5, 7, -1, 2.5]) expect(shelfHeading(n)).toBe('Trasy');
  });

  it('reads the age range from a track age line', () => {
    expect(ageRange('odporúčame 9 – 11 rokov, s rodičom')).toBe('9 – 11');
    expect(ageRange('pre všetkých')).toBeNull();
  });
});
