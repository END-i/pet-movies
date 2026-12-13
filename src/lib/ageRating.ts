export interface Certification {
  country: string;
  rating: string;
}

/** Age steps shown to users; the same scale as Ukrainian cinema ratings. */
export const AGE_STEPS = ['0', '6', '12', '16', '18'] as const;
export type AgeStep = (typeof AGE_STEPS)[number];

// Letter ratings mapped onto the age scale (rounded to the nearest step).
const LETTER_RATINGS: Record<string, Record<string, AgeStep>> = {
  US: {
    G: '0',
    PG: '6',
    'PG-13': '12',
    R: '16',
    'NC-17': '18',
    'TV-Y': '0',
    'TV-G': '0',
    'TV-Y7': '6',
    'TV-PG': '6',
    'TV-14': '16',
    'TV-MA': '18'
  },
  GB: { U: '0', UC: '0', PG: '6', '12': '12', '12A': '12', '15': '16', '18': '18', R18: '18' }
};

// Countries whose ratings are most familiar to a Ukrainian audience, in order of preference.
const PREFERRED_COUNTRIES = ['UA', 'DE', 'GB', 'US'];

/** Smallest age step that is not below `age` (e.g. 7 → 12, 15 → 16). */
function snapAge(age: number): AgeStep {
  return AGE_STEPS.find((step) => Number(step) >= age) ?? '18';
}

/** Converts one certification to the age scale, e.g. US "PG-13" → "12", DE "16" → "16". */
export function certificationToAge(country: string, rating: string): AgeStep | null {
  const value = rating.trim().toUpperCase();
  if (!value) return null;

  const letter = LETTER_RATINGS[country]?.[value];
  if (letter) return letter;

  const numeric = /^(\d{1,2})\s*\+?$/.exec(value);
  return numeric ? snapAge(Number(numeric[1])) : null;
}

/** Age label for the details page ("12+"); '' when nothing is known. */
export function pickAgeRating(certifications: Certification[], adult = false): string {
  const usable = certifications.filter((entry) => entry.rating.trim());
  const ordered = [
    ...PREFERRED_COUNTRIES.flatMap((country) =>
      usable.filter((entry) => entry.country === country)
    ),
    ...usable.filter((entry) => !PREFERRED_COUNTRIES.includes(entry.country))
  ];

  for (const entry of ordered) {
    const age = certificationToAge(entry.country, entry.rating);
    if (age) return `${age}+`;
  }

  return adult ? '18+' : '';
}

/** Normalises a filter value from the URL to an age step ('' for any). */
export function normalizeAgeFilter(value: string | null | undefined): AgeStep | '' {
  const trimmed = (value ?? '').trim();
  if ((AGE_STEPS as readonly string[]).includes(trimmed)) return trimmed as AgeStep;
  return certificationToAge('US', trimmed) ?? '';
}

/** Catalog filter value → German FSK rating for `certification.lte` (DE uses the age steps). */
export function germanCertificationForFilter(value: string): AgeStep | undefined {
  return normalizeAgeFilter(value) || undefined;
}

interface TmdbRatings {
  release_dates?: {
    results?: Array<{ iso_3166_1?: string; release_dates?: Array<{ certification?: string }> }>;
  };
  content_ratings?: { results?: Array<{ iso_3166_1: string; rating?: string }> };
}

/** Per-country ratings from a TMDB movie (`release_dates`) or series (`content_ratings`). */
export function certificationsFromTmdb(
  mediaType: 'movie' | 'tv',
  data: TmdbRatings
): Certification[] {
  return mediaType === 'movie'
    ? (data.release_dates?.results ?? []).map((entry) => ({
        country: entry.iso_3166_1 ?? '',
        rating:
          (entry.release_dates ?? []).map((date) => date.certification ?? '').find(Boolean) ?? ''
      }))
    : (data.content_ratings?.results ?? []).map((entry) => ({
        country: entry.iso_3166_1,
        rating: entry.rating ?? ''
      }));
}

/**
 * Is the shown label ("12+") above the age filter? TMDB filters by US ratings only, while the
 * label prefers Ukrainian, German and British ones: a US 6+ title can be labelled 12+.
 */
export function ageAboveFilter(label: string | undefined, filter: string): boolean {
  const limit = normalizeAgeFilter(filter);
  const age = /^(\d+)\+$/.exec(label ?? '');
  return Boolean(limit && age && Number(age[1]) > Number(limit));
}
