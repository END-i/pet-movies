import { describe, expect, it } from 'vitest';
import {
  ageAboveFilter,
  certificationsFromTmdb,
  certificationToAge,
  normalizeAgeFilter,
  pickAgeRating,
  germanCertificationForFilter
} from '../../src/lib/ageRating';

describe('certificationToAge', () => {
  it('maps letter ratings onto the age scale', () => {
    expect(certificationToAge('US', 'G')).toBe('0');
    expect(certificationToAge('US', 'PG-13')).toBe('12');
    expect(certificationToAge('US', 'R')).toBe('16');
    expect(certificationToAge('US', 'TV-MA')).toBe('18');
    expect(certificationToAge('GB', '12A')).toBe('12');
    expect(certificationToAge('GB', '15')).toBe('16');
  });

  it('rounds numeric ratings up to the next step', () => {
    expect(certificationToAge('DE', '0')).toBe('0');
    expect(certificationToAge('UA', '16+')).toBe('16');
    expect(certificationToAge('FR', '10')).toBe('12');
    expect(certificationToAge('NL', '14')).toBe('16');
  });

  it('ignores unknown ratings', () => {
    expect(certificationToAge('US', 'NR')).toBeNull();
    expect(certificationToAge('US', '')).toBeNull();
  });
});

describe('pickAgeRating', () => {
  it('prefers UA, then DE, GB, US and shows ages', () => {
    expect(
      pickAgeRating([
        { country: 'US', rating: 'PG-13' },
        { country: 'UA', rating: '16+' }
      ])
    ).toBe('16+');
    expect(
      pickAgeRating([
        { country: 'US', rating: 'R' },
        { country: 'DE', rating: '12' }
      ])
    ).toBe('12+');
    expect(pickAgeRating([{ country: 'US', rating: 'PG-13' }])).toBe('12+');
  });

  it('skips empty and unknown ratings, then uses other countries', () => {
    expect(
      pickAgeRating([
        { country: 'US', rating: 'NR' },
        { country: 'UA', rating: '' },
        { country: 'FR', rating: '12' }
      ])
    ).toBe('12+');
  });

  it('falls back to 18+ for adult titles and empty otherwise', () => {
    expect(pickAgeRating([], true)).toBe('18+');
    expect(pickAgeRating([])).toBe('');
  });
});

describe('age filter', () => {
  it('gives TMDB the German rating for the selected age', () => {
    expect(germanCertificationForFilter('6')).toBe('6');
    expect(germanCertificationForFilter('PG-13')).toBe('12');
    expect(germanCertificationForFilter('')).toBeUndefined();
    expect(germanCertificationForFilter('bogus')).toBeUndefined();
  });

  it('keeps old links with US letters working', () => {
    expect(normalizeAgeFilter('PG-13')).toBe('12');
    expect(normalizeAgeFilter('R')).toBe('16');
    expect(normalizeAgeFilter('16')).toBe('16');
    expect(normalizeAgeFilter(null)).toBe('');
  });
});

describe('age label vs filter', () => {
  it('reads ratings from movie release dates and series content ratings', () => {
    expect(
      certificationsFromTmdb('movie', {
        release_dates: {
          results: [
            { iso_3166_1: 'DE', release_dates: [{ certification: '' }, { certification: '12' }] }
          ]
        }
      })
    ).toEqual([{ country: 'DE', rating: '12' }]);
    expect(
      certificationsFromTmdb('tv', {
        content_ratings: { results: [{ iso_3166_1: 'US', rating: 'TV-Y7' }, { iso_3166_1: 'DE' }] }
      })
    ).toEqual([
      { country: 'US', rating: 'TV-Y7' },
      { country: 'DE', rating: '' }
    ]);
    expect(certificationsFromTmdb('tv', {})).toEqual([]);
  });

  it('drops a title whose shown label is above the selected age', () => {
    expect(ageAboveFilter('12+', '6')).toBe(true);
    expect(ageAboveFilter('6+', '6')).toBe(false);
    expect(ageAboveFilter('0+', '6')).toBe(false);
    expect(ageAboveFilter('', '6')).toBe(false);
    expect(ageAboveFilter(undefined, '6')).toBe(false);
    expect(ageAboveFilter('18+', '')).toBe(false);
    expect(ageAboveFilter('16+', 'PG-13')).toBe(true);
  });
});
